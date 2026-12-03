/**
 * Экологиялық деректер API қабаты.
 * Дереккөз: Open-Meteo Air Quality API (Copernicus CAMS атмосфералық моделі) және
 * Open-Meteo Forecast API (температура). Кілт қажет емес, CORS рұқсат етілген.
 * Маңызды: бұл — модельдік есептеулер (жерүсті станцияларының тікелей өлшемі емес).
 * Демонстрациялық деректер ЕШҚАШАН нақты деректер ретінде қайтарылмайды:
 * API қолжетімсіз болса, түсінікті қате лақтырылады.
 */
import { CONFIG } from '../config.js';
import { CITIES } from '../data/cities.js';

export const SOURCE = {
  name: 'Open-Meteo Air Quality API (Copernicus CAMS)',
  url: 'https://open-meteo.com/en/docs/air-quality-api',
  license: 'CC BY 4.0',
};

const AQ_CURRENT = 'us_aqi,pm2_5,pm10,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone';
const cache = new Map();

export class ApiError extends Error {
  constructor(message, kind = 'network') { super(message); this.kind = kind; }
}

async function getJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CONFIG.api.timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new ApiError(`Сервер ${res.status} кодымен жауап берді.`, 'http');
    return await res.json();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err.name === 'AbortError') throw new ApiError('Сервер белгіленген уақыт ішінде жауап бермеді.', 'timeout');
    if (!navigator.onLine) throw new ApiError('Интернет байланысы жоқ.', 'offline');
    throw new ApiError('Деректер серверіне қосылу мүмкін болмады.', 'network');
  } finally {
    clearTimeout(timer);
  }
}

/** «2026-12-03T14:00» пішіміндегі жергілікті уақытты Date-ке айналдыру (UTC ретінде оқылмайды) */
export function parseLocal(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso || '');
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
}

/**
 * Бір қаланың ауа сапасы мен ауа райын алу.
 * @returns {{city, current, hourly, weather, fetchedAt, tz, utcOffset}}
 */
export async function fetchCity(city, { force = false } = {}) {
  const key = city.id;
  const hit = cache.get(key);
  if (!force && hit && Date.now() - hit.fetchedAt < CONFIG.api.cacheMinutes * 60000) return hit;

  const q = `latitude=${city.lat}&longitude=${city.lon}`;
  const aqUrl = `${CONFIG.api.airQualityUrl}?${q}&current=${AQ_CURRENT}&hourly=pm2_5,pm10,us_aqi&past_days=1&forecast_days=1&timezone=auto`;
  const wxUrl = `${CONFIG.api.weatherUrl}?${q}&current=temperature_2m,relative_humidity_2m,wind_speed_10m&timezone=auto`;

  const [aq, wx] = await Promise.allSettled([getJson(aqUrl), getJson(wxUrl)]);
  if (aq.status === 'rejected') throw aq.reason;
  const data = aq.value;
  if (!data || !data.current || typeof data.current.us_aqi !== 'number') {
    throw new ApiError('API жауабында ауа сапасының көрсеткіштері табылмады.', 'format');
  }
  const result = {
    city,
    current: data.current,
    units: data.current_units || {},
    hourly: data.hourly || null,
    weather: wx.status === 'fulfilled' && wx.value?.current ? wx.value.current : null,
    weatherError: wx.status === 'rejected' ? wx.reason.message : null,
    tz: data.timezone_abbreviation || data.timezone || '',
    utcOffset: data.utc_offset_seconds ?? null,
    fetchedAt: Date.now(),
  };
  cache.set(key, result);
  return result;
}

/** Барлық қалалар бойынша деректер (қатесі барлары бөлек қайтарылады) */
export async function fetchAllCities({ force = false } = {}) {
  const settled = await Promise.allSettled(CITIES.map((c) => fetchCity(c, { force })));
  const ok = [];
  const failed = [];
  settled.forEach((s, i) => (s.status === 'fulfilled' ? ok.push(s.value) : failed.push({ city: CITIES[i], error: s.reason })));
  return { ok, failed };
}

export const clearCache = () => cache.clear();
