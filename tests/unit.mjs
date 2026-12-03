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

console.log(results.join('\n'));
console.log(`\n${passed}/${results.length} тест сәтті өтті.`);
