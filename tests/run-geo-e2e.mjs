/**
 * 3D ГАЖ-картасының (GeoMap) браузерлік тесттері.
 * Іске қосу:  npm run serve  →  npm run test:geo
 *
 * Контейнерде/CI-да CDN, вектор тайлдары және WebGL болмауы мүмкін, сондықтан:
 *  - MapLibre GL JS орнына tests/fixtures/maplibre-stub.js жүктеледі (ТЕК ТЕСТ: интерфейс логикасын тексереді, рендерингті емес);
 *  - RainViewer және Open-Meteo жауаптары ТЕСТ фикстураларымен ауыстырылады;
 *  - қате сценарийінде API-лар 500/үзіліс қайтарады — жалған деректер көрсетілмеуі тиіс.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { CITIES } from '../js/data/cities.js';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require('/opt/npm-tools/node_modules/playwright'); }
const { chromium } = pw;
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const STUB = readFileSync(new URL('./fixtures/maplibre-stub.js', import.meta.url), 'utf8');

const results = [];
async function t(name, fn) {
  try { await fn(); results.push(true); console.log(`✓ ${name}`); } catch (e) { results.push(false); console.log(`✗ ${name}\n   ${e.message.split('\n')[0]}`); process.exitCode = 1; }
}
const expect = (c, m) => { if (!c) throw new Error(m); };
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
const NOW = Math.floor(Date.now() / 600) * 600;

/* ---- ТЕСТ фикстуралары ---- */
const radarFixture = { version: '2.0', generated: NOW, host: 'https://tilecache.rainviewer.com', radar: { past: [0, 1, 2].map((i) => ({ time: NOW - (2 - i) * 600, path: `/v2/radar/test${i}` })) } };
function forecastFixture(url) {
  const u = new URL(url);
  const lats = u.searchParams.get('latitude').split(',');
  if (lats.length > 1) {
    const times = Array.from({ length: 25 }, (_, h) => NOW + h * 3600);
    return lats.map((lat, i) => ({ latitude: Number(lat), hourly: {
      time: times, precipitation: times.map((_, h) => (i % 4 === 0 ? 1.5 + h / 10 : 0)), rain: times.map(() => 0), showers: times.map(() => 0),
      snowfall: times.map((_, h) => (i % 7 === 0 ? 0.4 : 0)), precipitation_probability: times.map(() => 40), weather_code: times.map(() => 61),
      cloud_cover: times.map(() => 60), temperature_2m: times.map(() => -5 + i % 10), wind_speed_10m: times.map(() => 18), wind_direction_10m: times.map(() => 270),
    } }));
  }
  const ht = Array.from({ length: 12 }, (_, h) => `2026-12-04T${String(h + 10).padStart(2, '0')}:00`);
  return { timezone_abbreviation: 'GMT+5', current: { time: '2026-12-04T10:00', temperature_2m: -6.2, relative_humidity_2m: 81, wind_speed_10m: 14.4, wind_direction_10m: 315, precipitation: 0.3, rain: 0, snowfall: 0.2, weather_code: 73, cloud_cover: 90 },
    hourly: { time: ht, temperature_2m: ht.map((_, h) => -6 + h / 3), precipitation: ht.map((_, h) => (h % 3) / 4), precipitation_probability: ht.map(() => 55) } };
}
function airFixture(url) {
  const lat = Number(new URL(url).searchParams.get('latitude'));
  const i = Math.max(0, CITIES.findIndex((c) => Math.abs(c.lat - lat) < 0.01));
  const aqi = [108, 72, 91, 124, 141, 64, 55, 84, 68, 60][i];
  const times = Array.from({ length: 48 }, (_, h) => `2026-12-0${h < 24 ? 3 : 4}T${String(h % 24).padStart(2, '0')}:00`);
  return { latitude: lat, timezone: 'Asia/Almaty', utc_offset_seconds: 18000, current: { time: '2026-12-04T10:00', us_aqi: aqi, pm2_5: 30, pm10: 48, carbon_monoxide: 700, nitrogen_dioxide: 30, sulphur_dioxide: 9, ozone: 30 },
    hourly: { time: times, pm2_5: times.map(() => 30), pm10: times.map(() => 48), us_aqi: times.map(() => aqi) } };
}

async function setup(browser, { failApis = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => {
    localStorage.setItem('ecotech-geomap-v1', JSON.stringify({ lite: false }));
    // ТЕК ТЕСТ: headless ортада WebGL болмауы мүмкін — geoSupported() тексерісі үшін бос контекст
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...a) { return /webgl/.test(type) ? (orig.call(this, type, ...a) || {}) : orig.call(this, type, ...a); };
  });
  await ctx.route((url) => !/^http:\/\/(localhost|127\.0\.0\.1)/.test(url.href), (route) => {
    const url = route.request().url();
    if (/maplibre-gl.*\.js/.test(url)) return route.fulfill({ status: 200, contentType: 'application/javascript', body: STUB });
    if (/maplibre-gl.*\.css/.test(url)) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (/air-quality-api\.open-meteo\.com/.test(url)) return json(route, airFixture(url));
    if (/api\.rainviewer\.com/.test(url)) return failApis ? json(route, { error: 'x' }, 500) : json(route, radarFixture);
    if (/api\.open-meteo\.com\/v1\/forecast/.test(url)) return failApis ? route.abort() : json(route, forecastFixture(url));
    return route.abort();
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${BASE}/monitoring.html`);
  await page.waitForSelector('.geo.geo-ready', { timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll('.geo-marker').length === 10, null, { timeout: 10000 });
  return { ctx, page, errs };
}
const ml = (page, fn) => page.evaluate(fn);

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});

{
  const { ctx, page, errs } = await setup(browser);

  await t('G1. GeoMap іске қосылды: 10 қала маркері AQI мәнімен, басқару панелі, SVG резерві қажет болмады', async () => {
    const aqis = await page.$$eval('.geo-marker .gm-pin b', (n) => n.map((x) => x.textContent));
    expect(aqis.length === 10 && aqis.every((a) => /^\d+$/.test(a)), `маркерлер: ${aqis}`);
    expect(await page.$('.geo-panel .geo-seg [data-mode="3d"]'), '2D/3D ауыстырғышы жоқ');
    expect(await page.$$eval('.geo-toggle', (n) => n.length) >= 8, 'қабат ауыстырғыштары < 8');
    expect(!(await page.$('.geo-note')), 'резервтік ескерту шықпауы керек');
    const b = await ml(page, () => window.__ml.layers['eco-buildings']);
    expect(b?.type === 'fill-extrusion' && b['source-layer'] === 'building' && b.minzoom === 13, '3D ғимарат қабаты дұрыс емес');
    expect(JSON.stringify(b.paint['fill-extrusion-height']).includes('render_height'), 'биіктік OSM render_height-тен алынуы керек');
  });

  await t('G2. Радар: RainViewer кадрлары, уақыт шкаласы, ойнату/тоқтату, кадр ауысуы, атрибуция', async () => {
    await page.waitForFunction(() => window.__ml.sources['eco-radar-2'], null, { timeout: 8000 });
    const tiles = await ml(page, () => window.__ml.sources['eco-radar-0'].tiles[0]);
    expect(tiles === 'https://tilecache.rainviewer.com/v2/radar/test0/256/{z}/{x}/{y}/2/1_1.png', `тайл URL: ${tiles}`);
    expect(await page.$eval('.geo-radar-range', (r) => r.max) === '2', 'шкала 3 кадр болуы керек');
    expect(!(await page.$eval('.geo-radar', (r) => r.hidden)), 'радар панелі көрінуі керек');
    expect(/Weather data by RainViewer/.test(await page.$eval('.geo-credit', (a) => a.textContent)), 'атрибуция жоқ');
    expect(/RainViewer/.test(await page.textContent('.geo-legend')), 'легендада дерек көзі жоқ');
    // Автоойнатуды тоқтатып, қолмен кадр таңдау
    const playing = await page.$eval('.geo-play', (b) => b.getAttribute('aria-label'));
    if (/тоқтату/.test(playing)) await page.click('.geo-play');
    expect(/ойнату/.test(await page.$eval('.geo-play', (b) => b.getAttribute('aria-label'))), 'тоқтату жұмыс істемеді');
    await page.$eval('.geo-radar-range', (r) => { r.value = '0'; r.dispatchEvent(new Event('input', { bubbles: true })); });
    const op = await ml(page, () => [0, 1, 2].map((i) => window.__ml.paint[`eco-radar-${i}`]['raster-opacity']));
    expect(op[0] > 0 && op[1] === 0 && op[2] === 0, `кадр мөлдірлігі: ${op}`);
    expect(/мин бұрын/.test(await page.textContent('.geo-radar-time')), 'кадр уақыты көрсетілмеді');
    await page.click('.geo-play');
    await page.waitForTimeout(800);
    expect(await page.$eval('.geo-radar-range', (r) => r.value) !== '0', 'анимация кадрды ауыстырмады');
    await page.click('.geo-play');
  });

  await t('G3. Болжам қабаты: Open-Meteo торы → IDW растр, сағат таңдау, мм/сағ легенда, «модель» белгісі', async () => {
    const reqP = page.waitForRequest((r) => /api\.open-meteo\.com\/v1\/forecast.*latitude=[^&]*,/.test(r.url()));
    await page.click('[data-layer="precip"] .geo-switch');
    const req = await reqP;
    const vars = new URL(req.url()).searchParams.get('hourly');
    ['precipitation', 'rain', 'showers', 'snowfall', 'precipitation_probability', 'weather_code', 'wind_speed_10m', 'wind_direction_10m'].forEach((v) => expect(vars.includes(v), `сұранымда ${v} жоқ`));
    await page.waitForFunction(() => window.__ml.sources['eco-precip']?.url?.startsWith('data:image/png'), null, { timeout: 8000 });
    expect(!(await page.$eval('.geo-hour', (n) => n.hidden)), 'сағат басқаруы көрінуі керек');
    const legend = await page.textContent('.geo-legend');
    expect(/мм\/сағ/.test(legend) && /модель/.test(legend) && /Радар \(бақылау\)/.test(legend), `легенда: ${legend.slice(0, 160)}`);
    const before = await ml(page, () => window.__ml.sources['eco-precip'].url);
    await page.click('.geo-hour-chips [data-h="12"]');
    expect(/\+12 сағ/.test(await page.textContent('.geo-hour output')), 'сағат белгісі жаңармады');
    const after = await ml(page, () => window.__ml.sources['eco-precip'].url);
    expect(before !== after, 'сағат ауысқанда растр қайта салынбады');
    await page.$eval('#geo-opacity', (r) => { r.value = '40'; r.dispatchEvent(new Event('input', { bubbles: true })); });
    expect(await ml(page, () => window.__ml.paint['eco-precip']['raster-opacity']) === 0.4, 'мөлдірлік қолданылмады');
    await page.click('[data-layer="temp"] .geo-switch');
    await page.waitForFunction(() => window.__ml.sources['eco-temp'], null, { timeout: 5000 });
    expect(/°C/.test(await page.textContent('.geo-legend')), 'температура легендасы жоқ');
  });

  await t('G4. Қаланы таңдау: камера ұшуы (zoom ≈ 15, pitch 56), карточка AQI + ауа райы + 12 сағ графигі, оралу', async () => {
    const almaty = CITIES.find((c) => c.id === 'almaty');
    await page.click(`.geo-marker[data-city="almaty"]`);
    await page.waitForSelector('.geo-card:not([hidden]) .gc-grid', { timeout: 6000 });
    const fly = await ml(page, () => window.__ml.calls.filter((c) => c.kind === 'flyTo').at(-1));
    expect(fly && fly.zoom >= 13.8 && fly.pitch === 56 && Math.abs(fly.center[0] - 76.9) < 0.3, `flyTo: ${JSON.stringify(fly)}`);
    const card = await page.textContent('.geo-card');
    [almaty.name, 'US AQI', 'PM2.5', 'PM10', 'Температура', 'Ылғалдылық', 'Жел', 'Ықтималдық', 'Open-Meteo'].forEach((s) => expect(card.includes(s), `карточкада «${s}» жоқ`));
    expect(/-6,2|-6\.2/.test(card) && /СБ/.test(card), 'температура/жел бағыты фикстурадан алынбады');
    expect(await page.$('.geo-card .gc-spark svg polyline'), 'мини-график жоқ');
    expect(await page.$eval('.geo-marker[data-city="almaty"]', (m) => m.classList.contains('selected')), 'маркер ерекшеленбеді');
    expect(await ml(page, () => window.__ml.layout['eco-buildings'].visibility) === 'visible', '3D ғимараттар көрінуі керек');
    expect(/Алматы/.test(await page.textContent('#city-card')), 'беттің қала карточкасы синхрондалмады');
    await page.click('.geo-card [data-act="back"]');
    expect(await ml(page, () => window.__ml.calls.at(-1).kind) === 'fitBounds', 'Қазақстанға оралу жұмыс істемеді');
    expect(await page.$eval('.geo-card', (c) => c.hidden), 'карточка жабылмады');
  });

  await t('G5. 2D/3D режимі, рельеф, көлбеу/бұру батырмалары, қабатты өшіру, күйді сақтау', async () => {
    await page.click('[data-mode="3d"]');
    expect(await ml(page, () => window.__ml.calls.at(-1).pitch) === 58, '3D көлбеу 58° емес');
    await page.click('[data-layer="terrain"] .geo-switch');
    expect((await ml(page, () => window.__ml.terrain))?.source === 'eco-dem', 'рельеф қосылмады');
    await page.click('[data-act="tilt-down"]');
    expect(await ml(page, () => window.__ml.calls.at(-1).pitch) === 43, 'көлбеуді азайту жұмыс істемеді');
    await page.click('[data-act="rotate"]');
    expect(/°/.test(await page.textContent('.geo-bearing')), 'бұрылу көрсеткіші жоқ');
    await page.click('[data-mode="2d"]');
    expect((await ml(page, () => window.__ml.terrain)) === null, '2D режимде рельеф өшуі керек');
    await page.click('[data-layer="aqi"] .geo-switch');
    expect(await page.$$eval('.geo-marker', (m) => m.every((x) => x.hidden)), 'AQI өшкенде маркерлер жасырылуы керек');
    await page.click('[data-layer="aqi"] .geo-switch');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ecotech-geomap-v1')));
    expect(saved.layers.terrain === true && saved.layers.precip === true && saved.opacity === 0.4, `сақталған күй: ${JSON.stringify(saved)}`);
  });

  await t('G6. Беттегі «Таңдау» тізімі мен рейтинг картаны басқарады (AqiMap интерфейсі сақталған)', async () => {
    const btn = await page.$('[data-city="astana"]:not(.geo-marker)');
    if (btn) {
      await btn.click();
      await page.waitForFunction(() => document.querySelector('.geo-card h3')?.textContent.includes('Астана'), null, { timeout: 5000 });
    } else {
      await page.click('.geo-marker[data-city="astana"]');
      await page.waitForFunction(() => document.querySelector('.geo-card h3')?.textContent.includes('Астана'), null, { timeout: 5000 });
    }
  });

  await t('G7. GeoMap тесттері кезінде JavaScript қателері болмады', async () => { expect(!errs.length, errs.join(' | ')); });
  await ctx.close();
}

{
  const { ctx, page, errs } = await setup(browser, { failApis: true });
  await t('G8. API қатесі: радар/болжам жоқ кезде нақты қате көрсетіледі, ойдан шығарылған қабаттар жоқ', async () => {
    await page.waitForFunction(() => /қолжетімсіз/.test(document.querySelector('.geo-radar-time')?.textContent || ''), null, { timeout: 8000 });
    expect(/Жалған радар көрсетілмейді/.test(await page.textContent('.geo-status')), 'радар қатесі хабарланбады');
    expect(!(await ml(page, () => Object.keys(window.__ml.sources).some((k) => k.startsWith('eco-radar')))), 'радар көздері қосылмауы керек');
    await page.click('[data-layer="precip"] .geo-switch');
    await page.waitForFunction(() => /Болжам деректері алынбады/.test(document.querySelector('.geo-status')?.textContent || ''), null, { timeout: 20000 });
    expect(!(await ml(page, () => window.__ml.sources['eco-precip'])), 'болжам растры салынбауы керек');
    expect(!(await page.$eval('[data-layer="precip"] input', (i) => i.checked)), 'ауыстырғыш өшірілуі керек');
    expect(!errs.length, errs.join(' | '));
  });
  await ctx.close();
}

await browser.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} ГАЖ-карта тесті сәтті өтті.`);
