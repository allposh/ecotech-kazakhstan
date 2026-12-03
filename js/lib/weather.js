/**
 * Ауа райы деректері қабаты (3D ГИС-карта үшін).
 *
 * Дереккөздер:
 *  - RainViewer Weather Maps API — радар БАҚЫЛАУЛАРЫ (соңғы ≈2 сағат, 10 минуттық кадрлар).
 *    Тегін тариф: жеке және оқу мақсатында; атрибуция міндетті; тайлдардың макс. масштабы — 7.
 *  - Open-Meteo Forecast API — модельдік БОЛЖАМ (жауын-шашын, қар, ықтималдық, бұлттылық,
 *    температура, жел) Қазақстан аумағындағы географиялық тор нүктелері бойынша.
 * Бұл екі дерек түрі ешқашан араластырылмайды: интерфейсте дереккөзі мен уақыты әрдайым көрсетіледі.
 * API қолжетімсіз болса, ойдан шығарылған мән қайтарылмайды — ApiError лақтырылады.
 */
import { KZ_OUTLINE, KZ_BBOX } from '../data/kz-outline.js';

export const RAINVIEWER = { url: 'https://api.rainviewer.com/public/weather-maps.json', site: 'https://www.rainviewer.com', maxZoom: 7, color: 2, options: '1_1' };
export const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast';
const GRID_VARS = 'precipitation,rain,showers,snowfall,precipitation_probability,weather_code,cloud_cover,temperature_2m,wind_speed_10m,wind_direction_10m';

/* ------------------------------------------------------------------ */
/* Таза функциялар (Node-та тестіленеді)                               */
/* ------------------------------------------------------------------ */

/** Нүкте көпбұрыштың ішінде ме (ray casting) */
export function pointInPolygon([x, y], poly = KZ_OUTLINE) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [xi, yi] = poly[i]; const [xj, yj] = poly[j];
    if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

/** Нүктеден көпбұрыш шекарасына дейінгі ең қысқа қашықтық (градуспен, шамамен) */
export function distanceToPolygon([x, y], poly = KZ_OUTLINE) {
  let best = Infinity;
  for (let i = 0; i < poly.length - 1; i += 1) {
    const [x1, y1] = poly[i]; const [x2, y2] = poly[i + 1];
    const dx = x2 - x1; const dy = y2 - y1;
    const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)));
  }
  return best;
}

/** Қазақстан аумағы (+ шекарадан buffer градус) бойынша тұрақты тор нүктелері */
export function buildGrid({ stepLon = 2, stepLat = 1.5, buffer = 1.2, bbox = KZ_BBOX } = {}) {
  const pts = [];
  for (let lat = bbox[1]; lat <= bbox[3] + 1e-9; lat += stepLat) {
    for (let lon = bbox[0]; lon <= bbox[2] + 1e-9; lon += stepLon) {
      const p = [Math.round(lon * 100) / 100, Math.round(lat * 100) / 100];
      if (pointInPolygon(p) || distanceToPolygon(p) <= buffer) pts.push(p);
    }
  }
  return pts;
}

/** Web Mercator: ендік ↔ проекциядағы y (0..1) */
export const latToMercY = (lat) => (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;
export const mercYToLat = (y) => (360 / Math.PI) * Math.atan(Math.exp((1 - 2 * y) * Math.PI)) - 90;

/** Кері қашықтық бойынша салмақталған интерполяция (IDW). points: [{lon,lat,v}] */
export function idw(lon, lat, points, power = 2) {
  let num = 0; let den = 0;
  const cosLat = Math.cos((lat * Math.PI) / 180);
  for (const p of points) {
    if (p.v === null || p.v === undefined || Number.isNaN(p.v)) continue;
    const dx = (lon - p.lon) * cosLat; const dy = lat - p.lat;
    const d2 = dx * dx + dy * dy;
    if (d2 < 1e-10) return p.v;
    const w = 1 / d2 ** (power / 2);
    num += w * p.v; den += w;
  }
  return den ? num / den : null;
}

/** Метеорологиялық жел бағыты (қайдан соғады) → u/v компоненттері (қайда соғады), м/с */
export function windToUV(speedKmh, dirDeg) {
  const s = speedKmh / 3.6;
  const r = (dirDeg * Math.PI) / 180;
  return { u: -s * Math.sin(r), v: -s * Math.cos(r) };
}

/** Градус → 16 румбты қазақша атау */
export function compass(deg) {
  const n = ['С', 'ССШ', 'СШ', 'ШСШ', 'Ш', 'ШОШ', 'ОШ', 'ООШ', 'О', 'ООБ', 'ОБ', 'БОБ', 'Б', 'БСБ', 'СБ', 'ССБ'];
  return n[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
}

/* Түс шкалалары: [мән, [r,g,b,a]] — сызықтық интерполяция */
export const SCALES = {
  precipitation: { unit: 'мм/сағ', stops: [[0, [0, 0, 0, 0]], [0.1, [125, 211, 252, 110]], [0.5, [56, 189, 248, 160]], [2, [37, 99, 235, 190]], [5, [139, 92, 246, 210]], [10, [239, 68, 68, 225]], [20, [190, 18, 60, 235]]] },
  clouds: { unit: '%', stops: [[0, [255, 255, 255, 0]], [30, [226, 232, 240, 50]], [60, [203, 213, 225, 120]], [100, [148, 163, 184, 185]]] },
  temperature: { unit: '°C', stops: [[-30, [49, 46, 129, 170]], [-15, [59, 130, 246, 160]], [0, [34, 211, 238, 150]], [10, [16, 185, 129, 150]], [20, [234, 179, 8, 160]], [30, [249, 115, 22, 170]], [40, [220, 38, 38, 180]]] },
};

export function colorAt(scale, v) {
  const s = SCALES[scale].stops;
  if (v === null || v === undefined || Number.isNaN(v)) return [0, 0, 0, 0];
  if (v <= s[0][0]) return s[0][1];
  for (let i = 1; i < s.length; i += 1) {
    if (v <= s[i][0]) {
      const [a, ca] = s[i - 1]; const [b, cb] = s[i];
      const t = (v - a) / (b - a);
      return ca.map((c, k) => Math.round(c + (cb[k] - c) * t));
    }
  }
  return s.at(-1)[1];
}

/** WMO weather_code → қазақша сипаттама */
export function weatherText(code) {
  if (code === null || code === undefined) return '—';
  if (code === 0) return 'Ашық';
  if (code <= 3) return 'Аздап бұлтты';
  if (code <= 48) return 'Тұман';
  if (code <= 57) return 'Сіркіреме';
  if (code <= 67) return 'Жаңбыр';
  if (code <= 77) return 'Қар';
  if (code <= 82) return 'Нөсер';
  if (code <= 86) return 'Қар жауу';
  return 'Найзағай';
}

/* ------------------------------------------------------------------ */
/* Желілік сұраныстар (кэшпен)                                          */
/* ------------------------------------------------------------------ */
export class WeatherError extends Error {}
const mem = new Map();

async function cachedJson(key, url, ttlMs, { persist = false } = {}) {
  const hit = mem.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return hit.data;
  if (persist) {
    try {
      const s = JSON.parse(sessionStorage.getItem(`ecotech-wx-${key}`) || 'null');
      if (s && Date.now() - s.t < ttlMs) { mem.set(key, s); return s.data; }
    } catch { /* сессия қоймасы жоқ */ }
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  let res;
  try { res = await fetch(url, { signal: ctrl.signal }); } catch (e) {
    throw new WeatherError(e.name === 'AbortError' ? 'Сервер уақытында жауап бермеді.' : 'Ауа райы серверіне қосылу мүмкін болмады.');
  } finally { clearTimeout(timer); }
  if (!res.ok) throw new WeatherError(`Сервер ${res.status} кодымен жауап берді.`);
  const data = await res.json();
  const entry = { t: Date.now(), data };
  mem.set(key, entry);
  if (persist) { try { sessionStorage.setItem(`ecotech-wx-${key}`, JSON.stringify(entry)); } catch { /* толы */ } }
  return data;
}

/** RainViewer радар кадрлары (кэш 5 мин). Қайтарады: { host, frames:[{time,path}] } */
export async function fetchRadarFrames() {
  const j = await cachedJson('radar', RAINVIEWER.url, 5 * 60000);
  const frames = j?.radar?.past;
  if (!j?.host || !Array.isArray(frames) || !frames.length) throw new WeatherError('Радар кадрлары табылмады.');
  return { host: j.host, frames: frames.map((f) => ({ time: f.time, path: f.path })), generated: j.generated };
}
export const radarTileUrl = (host, path) => `${host}${path}/256/{z}/{x}/{y}/${RAINVIEWER.color}/${RAINVIEWER.options}.png`;
export const radarCoverageUrl = (host) => `${host}/v2/coverage/0/256/{z}/{x}/{y}/0/0_0.png`;

/**
 * Тор бойынша 24 сағаттық болжам (кэш 60 мин, сессияда сақталады).
 * Қайтарады: { points:[[lon,lat]], times:[unix], series:[{var:[...]}], fetchedAt }
 */
export async function fetchGridForecast(grid = buildGrid()) {
  const lat = grid.map((p) => p[1]).join(',');
  const lon = grid.map((p) => p[0]).join(',');
  const url = `${OPEN_METEO}?latitude=${lat}&longitude=${lon}&hourly=${GRID_VARS}&forecast_hours=25&timezone=GMT&timeformat=unixtime`;
  const j = await cachedJson(`grid-${grid.length}`, url, 60 * 60000, { persist: true });
  const arr = Array.isArray(j) ? j : [j];
  if (arr.length !== grid.length || !arr[0]?.hourly?.time) throw new WeatherError('Болжам жауабының пішімі күтілгендей емес.');
  return { points: grid, times: arr[0].hourly.time, series: arr.map((r) => r.hourly), fetchedAt: Date.now() };
}

/** Таңдалған қаланың ауа райы: ағымдағы + 12 сағаттық болжам (кэш 15 мин) */
export async function fetchCityWeather(city) {
  const url = `${OPEN_METEO}?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,precipitation,rain,snowfall,weather_code,cloud_cover&hourly=temperature_2m,precipitation,precipitation_probability&forecast_hours=12&timezone=auto`;
  const j = await cachedJson(`city-${city.id}`, url, 15 * 60000);
  if (!j?.current) throw new WeatherError('Қаланың ауа райы деректері табылмады.');
  return j;
}

/** Берілген сағат индексі мен айнымалы бойынша [{lon,lat,v}] */
export function gridValues(fc, varName, hourIndex) {
  return fc.points.map(([lon, lat], i) => ({ lon, lat, v: fc.series[i]?.[varName]?.[hourIndex] ?? null }));
}
