/**
 * Модульдік тесттер (Node.js 18+, тәуелділіксіз):  node tests/unit.mjs
 * AQI есептеулері, EcoBot-тың сұрақты тануы, калькулятор және AI-агенттің талдау функциялары.
 */
import assert from 'node:assert/strict';
import { aqiLevel, concToAqi } from '../js/lib/aqi.js';
import { matchIntent, detectCity, normalize } from '../js/components/chatbot.js';
import { compute } from '../js/components/calculator.js';
import { analyzeAll, ruleReport } from '../js/components/agent.js';
import { CITIES } from '../js/data/cities.js';
import { KB, QUICK_QUESTIONS } from '../js/data/knowledge-base.js';
import { QUIZ } from '../js/data/quiz.js';
import { TECHNOLOGIES } from '../js/data/technologies.js';
import * as WX from '../js/lib/weather.js';
import { KZ_OUTLINE } from '../js/data/kz-outline.js';

let passed = 0;
const results = [];
function test(name, fn) {
  try { fn(); passed += 1; results.push(`✓ ${name}`); } catch (e) { results.push(`✗ ${name}\n    ${e.message}`); process.exitCode = 1; }
}

test('AQI санаттары: шекаралық мәндер', () => {
  assert.equal(aqiLevel(0).name, 'Жақсы');
  assert.equal(aqiLevel(50).name, 'Жақсы');
  assert.equal(aqiLevel(51).name, 'Орташа');
  assert.equal(aqiLevel(101).name, 'Сезімтал топтар үшін зиянды');
  assert.equal(aqiLevel(151).name, 'Зиянды');
  assert.equal(aqiLevel(250).name, 'Өте зиянды');
  assert.equal(aqiLevel(420).name, 'Қауіпті');
  assert.equal(aqiLevel(null), null);
});

test('PM2.5 → AQI (EPA 2024 шектері)', () => {
  assert.equal(concToAqi('pm25', 9.0), 50);
  assert.equal(concToAqi('pm25', 35.4), 100);
  assert.equal(concToAqi('pm25', 55.4), 150);
  assert.equal(concToAqi('pm25', 12.0), 56);   // (100-51)/(35.4-9.1)*(12-9.1)+51 = 56.4
  assert.equal(concToAqi('pm10', 154), 100);
});

test('EcoBot: 10 міндетті сұрақтың әрқайсысы дұрыс тақырыпқа сәйкес келеді', () => {
  const expected = ['ecology', 'aqi', 'improve', 'waste', 'warming', 'solar', 'ev', 'footprint', 'kzproblems', 'ai'];
  QUICK_QUESTIONS.slice(0, 10).forEach((q, i) => {
    const m = matchIntent(q);
    assert.ok(m, `«${q}» танылмады`);
    assert.equal(m.item.id, expected[i], `«${q}» → ${m.item.id}`);
  });
});

test('EcoBot: қазақ әріптерінсіз және басқаша жазылған сұрақтар', () => {
  assert.equal(matchIntent('калдыктарды калай сурыптаймыз')?.item.id, 'waste');
  assert.equal(matchIntent('Көміртегі ізі деген не?')?.item.id, 'footprint');
  assert.equal(matchIntent('сәлем!')?.item.id, 'greet');
  assert.equal(matchIntent('Арал теңізі туралы айтшы')?.item.id, 'aral');
  assert.equal(matchIntent('asdkjh qwe'), null);
});

test('EcoBot: қала + ауа сұрағы нақты деректерге бағытталады', () => {
  assert.equal(detectCity('Алматыда ауа қандай?')?.id, 'almaty');
  assert.equal(detectCity('Қарағандыдағы AQI қанша?')?.id, 'karaganda');
  assert.equal(detectCity('Өскемен ауасы ластанған ба')?.id, 'oskemen');
  assert.equal(detectCity('Астана туралы айтшы'), null);
  assert.ok(normalize('ӘҒҚҢ').includes('агкн'));
});

test('Калькулятор: формулалар және шекті мәндер', () => {
  const base = { carKm: 0, carType: 'none', busKm: 0, flightHours: 0, kwh: 0, people: 1, heating: 'none', diet: 'vegan', consumption: 'low', sorts: true };
  const r0 = compute(base);
  assert.ok(Math.abs(r0.food - 2.89 * 365 / 1000) < 1e-9);
  assert.ok(Math.abs(r0.total - (1.05485 + 0.6 + 0.1)) < 1e-3);
  const r1 = compute({ ...base, carKm: 100, carType: 'petrol' });
  assert.ok(Math.abs(r1.transport - 100 * 52 * 0.163 / 1000) < 1e-9);
  const r2 = compute({ ...base, kwh: 100, people: 2 });
  assert.ok(Math.abs(r2.energy - 100 * 12 * 0.603 / 1000 / 2) < 1e-9);
});

test('AI-агент: талдау және ережелерге негізделген қорытынды', () => {
  const mk = (city, aqi, pm) => ({ city, current: { us_aqi: aqi, pm2_5: pm, pm10: pm * 1.5, nitrogen_dioxide: 20, carbon_monoxide: 500, time: '2026-12-03T10:00' }, weather: { temperature_2m: -5 }, tz: 'GMT+5' });
  const data = CITIES.map((c, i) => mk(c, 40 + i * 15, 8 + i * 5));
  const s = analyzeAll(data);
  assert.equal(s.cities.length, 10);
  assert.equal(s.worst.name, 'Қостанай');
  assert.equal(s.best.name, 'Алматы');
  assert.ok(s.overWho >= 8);
  const html = ruleReport(s, s.cities.find((c) => c.id === 'almaty'));
  assert.match(html, /Алматы/);
  assert.match(html, /Ұсыныстар/);
});

test('Мазмұн: 10 технология, ≥10 тест сұрағы, білім базасы', () => {
  assert.equal(TECHNOLOGIES.length, 10);
  TECHNOLOGIES.forEach((t) => ['description', 'principle', 'pros', 'cons', 'impact'].forEach((k) => assert.ok(t[k]?.length, `${t.id}.${k}`)));
  assert.ok(QUIZ.length >= 10);
  QUIZ.forEach((q) => assert.ok(q.c >= 0 && q.c < q.a.length && q.e));
  assert.ok(KB.length >= 20);
});


/* ---------------- 3D ГАЖ-карта: weather.js ---------------- */
test('ГАЖ: нүкте Қазақстан шекарасының ішінде/сыртында', () => {
  assert.ok(KZ_OUTLINE.length > 20);
  [[76.9, 43.24], [71.43, 51.13], [69.6, 42.3], [51.9, 47.1], [80.25, 50.41]].forEach((p) => assert.ok(WX.pointInPolygon(p), `ішінде: ${p}`));
  [[37.6, 55.75], [116.4, 39.9], [66.96, 39.65], [87.6, 43.8]].forEach((p) => assert.ok(!WX.pointInPolygon(p), `сыртында: ${p}`));
});

test('ГАЖ: болжам торы шекараны қамтиды, нүктелер саны шектеулі', () => {
  const g = WX.buildGrid();
  assert.ok(g.length >= 40 && g.length <= 200, `нүкте саны ${g.length}`);
  g.forEach(([lon, lat]) => assert.ok(WX.pointInPolygon([lon, lat]) || WX.distanceToPolygon([lon, lat]) <= 1.2 + 1e-9));
});

test('ГАЖ: IDW интерполяциясы және Меркатор түрлендіруі', () => {
  const pts = [{ lon: 70, lat: 45, v: 0 }, { lon: 72, lat: 45, v: 10 }, { lon: 71, lat: 46, v: null }];
  assert.equal(WX.idw(70, 45, pts), 0);
  assert.equal(WX.idw(72, 45, pts), 10);
  assert.ok(Math.abs(WX.idw(71, 45, pts) - 5) < 1e-9, 'ортасында 5');
  assert.equal(WX.idw(71, 45, [{ lon: 1, lat: 1, v: null }]), null, 'деректер жоқ → null, ойдан шығарылмайды');
  [40.5, 48, 55.4].forEach((lat) => assert.ok(Math.abs(WX.mercYToLat(WX.latToMercY(lat)) - lat) < 1e-9));
});

test('ГАЖ: жел векторы, румбтар, түс шкаласы, WMO кодтары', () => {
  const n = WX.windToUV(36, 0); // солтүстіктен 10 м/с → оңтүстікке
  assert.ok(Math.abs(n.u) < 1e-9 && Math.abs(n.v + 10) < 1e-9);
  const w = WX.windToUV(36, 270); // батыстан → шығысқа
  assert.ok(Math.abs(w.u - 10) < 1e-9);
  assert.equal(WX.compass(0), 'С'); assert.equal(WX.compass(90), 'Ш'); assert.equal(WX.compass(180), 'О'); assert.equal(WX.compass(270), 'Б'); assert.equal(WX.compass(-45), 'СБ');
  assert.deepEqual(WX.colorAt('precipitation', 0), [0, 0, 0, 0], 'жауын жоқ → мөлдір');
  assert.equal(WX.colorAt('precipitation', null)[3], 0);
  assert.ok(WX.colorAt('precipitation', 5)[3] > 150);
  assert.equal(WX.weatherText(0), 'Ашық'); assert.equal(WX.weatherText(63), 'Жаңбыр'); assert.equal(WX.weatherText(73), 'Қар'); assert.equal(WX.weatherText(95), 'Найзағай');
  assert.match(WX.radarTileUrl('https://tilecache.rainviewer.com', '/v2/radar/1'), /^https:\/\/tilecache\.rainviewer\.com\/v2\/radar\/1\/256\/\{z\}\/\{x\}\/\{y\}\/2\/1_1\.png$/);
});

/* Асинхронды тесттер: желі сұраныстары жалған fetch арқылы */
const asyncTests = [];
const atest = (name, fn) => asyncTests.push([name, fn]);
atest('ГАЖ: RainViewer кадрлары оқылады, қате жауап — түсінікті қате (жалған дерек жоқ)', async () => {
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ host: 'https://h', generated: 1, radar: { past: [{ time: 10, path: '/a' }, { time: 20, path: '/b' }] } }) });
  const r = await WX.fetchRadarFrames();
  assert.equal(r.frames.length, 2); assert.equal(r.host, 'https://h');
});
atest('ГАЖ: тор болжамы — пішім тексеріледі, сервер қатесі WeatherError береді', async () => {
  const grid = [[70, 45], [72, 46]];
  globalThis.fetch = async () => ({ ok: true, json: async () => grid.map((_, i) => ({ hourly: { time: [0, 3600], precipitation: [i, i + 1] } })) });
  const fc = await WX.fetchGridForecast(grid);
  assert.deepEqual(WX.gridValues(fc, 'precipitation', 1).map((p) => p.v), [1, 2]);
  globalThis.fetch = async () => ({ ok: false, status: 503 });
  await assert.rejects(() => WX.fetchCityWeather({ id: 'x-test', lat: 1, lon: 1 }), WX.WeatherError);
  globalThis.fetch = async () => { throw new TypeError('offline'); };
  await assert.rejects(() => WX.fetchCityWeather({ id: 'y-test', lat: 1, lon: 1 }), /қосылу мүмкін болмады/);
});
for (const [name, fn] of asyncTests) {
  try { await fn(); passed += 1; results.push(`✓ ${name}`); } catch (e) { results.push(`✗ ${name}\n    ${e.message}`); process.exitCode = 1; }
}

console.log(results.join('\n'));
console.log(`\n${passed}/${results.length} тест сәтті өтті.`);
