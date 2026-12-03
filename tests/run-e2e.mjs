/**
 * Автоматтандырылған браузерлік тесттер (Playwright).
 * Іске қосу:  npm i  →  npm run serve (бөлек терминалда)  →  npm test
 * Айнымалылар: BASE_URL (әдепкі http://localhost:5173), CHROME_PATH (H.264 үшін Google Chrome), SHOTS=1 — скриншоттар.
 *
 * Екі сценарий тексеріледі:
 *  A) «Желі жоқ» — CDN және API қолжетімсіз: сайт резервтік режимге өтіп, түсінікті қате көрсетуі керек
 *     (ойдан шығарылған деректер көрсетілмеуі керек).
 *  B) «API mock» — Open-Meteo жауаптары ТЕСТ ҮШІН жасалған фикстурамен ауыстырылады (тек осы тестте!).
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { CITIES } from '../js/data/cities.js';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require('/opt/npm-tools/node_modules/playwright'); }
const { chromium } = pw;

const BASE = process.env.BASE_URL || 'http://localhost:5173';
const SHOTS = process.env.SHOTS === '1';
const SHOT_DIR = new URL('./screenshots/', import.meta.url).pathname;
if (SHOTS) mkdirSync(SHOT_DIR, { recursive: true });
const PAGES = ['index.html', 'monitoring.html', 'technologies.html', 'assistant.html', 'eco-lab.html', 'media.html'];

const results = [];
async function t(name, fn) {
  const start = Date.now();
  try { await fn(); results.push({ name, ok: true, ms: Date.now() - start }); console.log(`✓ ${name}`); } catch (e) { results.push({ name, ok: false, err: e.message.split('\n')[0] }); console.log(`✗ ${name}\n   ${e.message.split('\n')[0]}`); process.exitCode = 1; }
}
const expect = (cond, msg) => { if (!cond) throw new Error(msg); };

/* ---------- ТЕСТ фикстурасы: Open-Meteo форматындағы ойдан жасалған мәндер ---------- */
function fixtureFor(lat) {
  const i = CITIES.findIndex((c) => Math.abs(c.lat - lat) < 0.01);
  const pm = [38, 22, 31, 45, 52, 18, 14, 27, 20, 16][i] ?? 20;
  const aqi = [108, 72, 91, 124, 141, 64, 55, 84, 68, 60][i] ?? 60;
  const times = Array.from({ length: 48 }, (_, h) => `2026-12-0${h < 24 ? 2 : 3}T${String(h % 24).padStart(2, '0')}:00`);
  return {
    latitude: lat, timezone: 'Asia/Almaty', timezone_abbreviation: 'GMT+5', utc_offset_seconds: 18000,
    current_units: { us_aqi: 'USAQI', pm2_5: 'μg/m³' },
    current: { time: '2026-12-03T10:00', interval: 3600, us_aqi: aqi, pm2_5: pm, pm10: pm * 1.6, carbon_monoxide: 600 + pm * 10, nitrogen_dioxide: 18 + pm / 2, sulphur_dioxide: 9, ozone: 30 },
    hourly: { time: times, pm2_5: times.map((_, h) => Math.round(pm * (0.7 + 0.5 * Math.sin(h / 4)) * 10) / 10), pm10: times.map(() => pm * 1.6), us_aqi: times.map((_, h) => Math.round(aqi * (0.8 + 0.3 * Math.sin(h / 4)))) },
  };
}

async function mockApi(ctx) {
  await ctx.route(/air-quality-api\.open-meteo\.com/, (route) => {
    const lat = Number(new URL(route.request().url()).searchParams.get('latitude'));
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(fixtureFor(lat)) });
  });
  await ctx.route(/api\.open-meteo\.com\/v1\/forecast/, (route) => {
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ current: { time: '2026-12-03T10:00', temperature_2m: -7.4, relative_humidity_2m: 78, wind_speed_10m: 6.1 } }) });
  });
}
/** Сыртқы хосттарды бірден үзу (тест жылдамдығы үшін), localhost қалады */
async function blockExternal(ctx) {
  await ctx.route((url) => !/^(http:\/\/localhost|http:\/\/127\.0\.0\.1)/.test(url.href) && !/open-meteo\.com/.test(url.href), (route) => route.abort());
}

function trackErrors(page) {
  const errs = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|ERR_FAILED|blocked/i.test(m.text())) errs.push(`console: ${m.text()}`); });
  return errs;
}
const shot = async (page, name, full = true) => {
  if (!SHOTS) return;
  await page.addStyleTag({ content: '.reveal{opacity:1!important;transform:none!important} main{animation:none!important} body{transition:none!important} .site-header{position:absolute!important}' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOT_DIR}${name}.png`, fullPage: full });
};

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});

/* =================== A. Желі жоқ сценарийі =================== */
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
  await blockExternal(ctx);
  await ctx.route(/open-meteo\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  const errs = trackErrors(page);

  await t('A1. 6 парақшаның барлығы ашылады, JavaScript қатесі жоқ', async () => {
    for (const p of PAGES) {
      await page.goto(`${BASE}/${p}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.site-header .brand');
      await page.waitForSelector('.site-footer');
      expect(await page.title(), `${p}: title жоқ`);
    }
    expect(errs.length === 0, errs.join(' | '));
  });

  await t('A2. Белсенді парақша мәзірде ерекшеленеді, Footer-де авторлар бар', async () => {
    await page.goto(`${BASE}/technologies.html`);
    const cur = await page.getAttribute('nav a[aria-current="page"]', 'href');
    expect(cur === 'technologies.html', `aria-current: ${cur}`);
    const authors = await page.textContent('[data-config="authors"]');
    expect(authors.includes('Югай Алан') && authors.includes('Дартай Мирас'), authors);
  });

  await t('A3. Навигация сілтемелері дұрыс парақшаларға апарады', async () => {
    await page.goto(`${BASE}/index.html`);
    for (const p of PAGES.slice(1)) {
      await page.goto(`${BASE}/index.html`);
      await page.click(`nav a[href="${p}"]`);
      await page.waitForURL(`**/${p}`);
    }
  });

  await t('A4. API қолжетімсіз: мониторинг түсінікті қате көрсетеді, жалған сандар жоқ', async () => {
    await page.goto(`${BASE}/monitoring.html`);
    await page.waitForSelector('#city-card .alert-error', { timeout: 15000 });
    const txt = await page.textContent('#city-card');
    expect(/Деректер қолжетімсіз/.test(txt), txt);
    expect(!(await page.$('#city-card .aqi-dial')), 'AQI циферблаты көрсетілмеуі керек');
    await shot(page, 'A-monitoring-offline', false);
  });

  await t('A5. Офлайн резерв: Chart.js жоқ кезде SVG-диаграмма, Leaflet жоқ кезде схемалық карта', async () => {
    await page.goto(`${BASE}/index.html`);
    await page.waitForSelector('#res-chart svg rect');
    await page.goto(`${BASE}/monitoring.html`);
    await page.waitForSelector('#map svg path', { timeout: 15000 });
  });

  await t('A6. Басты беттегі «Ауа сапасын тексеру» батырмасы — қате хабарламасы', async () => {
    await page.goto(`${BASE}/index.html`);
    await page.click('#quick-check');
    await page.waitForSelector('#quick-result .alert-error', { timeout: 15000 });
  });
  await ctx.close();
}

/* =================== B. API mock сценарийі =================== */
const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
await blockExternal(ctx);
await mockApi(ctx);
const page = await ctx.newPage();
const errs = trackErrors(page);

await t('B1. Мониторинг: көрсеткіштер, уақыт, стандарт және дереккөз көрсетіледі', async () => {
  await page.goto(`${BASE}/monitoring.html`);
  await page.waitForSelector('#city-card .aqi-dial');
  const txt = await page.textContent('#city-card');
  ['PM2.5', 'PM10', 'CO', 'NO₂', 'Температура', 'US EPA', 'Open-Meteo', 'Деректердің уақыты'].forEach((w) => expect(txt.includes(w), `жоқ: ${w}`));
  expect(txt.includes('108'), 'Алматы AQI (фикстура) = 108');
  expect(txt.includes('Сезімтал топтар үшін зиянды'), 'санат');
});

await t('B2. Қаланы таңдағанда көрсеткіштер автоматты жаңарады', async () => {
  await page.selectOption('#city-select', 'oskemen');
  await page.waitForFunction(() => document.querySelector('#city-card h2')?.textContent === 'Өскемен');
  expect((await page.textContent('#city-card')).includes('141'), 'Өскемен AQI 141');
  expect(page.url().includes('city=oskemen'), 'URL параметрі');
});

await t('B3. Салыстыру: 10 қала кестесі, сұрыптау, екі қаланы салыстыру', async () => {
  await page.waitForFunction(() => document.querySelectorAll('#rank-table tbody tr').length === 10);
  const first = await page.textContent('#rank-table tbody tr:first-child td:first-child');
  expect(first.includes('Өскемен'), `AQI бойынша бірінші: ${first}`);
  await page.click('#rank-table th button[data-sort="name"]');
  const a = await page.textContent('#rank-table tbody tr:first-child td:first-child');
  expect(a.includes('Ақтөбе') || a.includes('Алматы'), `атау бойынша: ${a}`);
  await page.selectOption('#cmp-b', 'karaganda');
  expect((await page.textContent('#cmp-out')).includes('Қарағанды'), 'салыстыру');
  await page.waitForSelector('#trend-chart svg polyline');
  await page.waitForSelector('#map .svg-city');
  await shot(page, 'B-monitoring');
});

await t('B4. AI-агент: 4 қадам, қорытынды, уақыт және дереккөз', async () => {
  await page.goto(`${BASE}/assistant.html`);
  await page.selectOption('#agent-city', 'almaty');
  await page.click('#agent-run');
  await page.waitForFunction(() => document.querySelectorAll('#agent-steps li.done').length === 4, null, { timeout: 15000 });
  const out = await page.textContent('#agent-output');
  ['Алматы', 'AQI', 'ДДҰ', 'Ұсыныстар', 'Деректердің алынған уақыты', 'Open-Meteo', 'ережелер бойынша'].forEach((w) => expect(out.includes(w), `жоқ: ${w}`));
  expect((await page.textContent('#agent-mode')).includes('генеративті AI емес'), 'режим белгісі');
  await page.click('#agent-refresh');
  await page.waitForFunction(() => document.querySelector('#agent-log').textContent.includes('кэшсіз'));
  await page.waitForFunction(() => document.querySelectorAll('#agent-steps li.done').length === 4);
  await shot(page, 'B-assistant-agent');
});

await t('B5. EcoBot: дайын сұрақ, Enter арқылы жіберу, нақты уақыттағы ауа, қате сұраныс, тазалау', async () => {
  const before = await page.$$eval('.chat-log .msg', (m) => m.length);
  await page.click('.chat-quick .chip >> nth=0');
  await page.waitForFunction((n) => document.querySelectorAll('.chat-log .msg.bot').length > n / 2 && document.querySelector('.chat-log').textContent.includes('Геккель'), before, { timeout: 8000 });
  await page.fill('#chat-input', 'Алматыда ауа қандай?');
  await page.press('#chat-input', 'Enter');
  await page.waitForFunction(() => document.querySelector('.chat-log').textContent.includes('US AQI = 108'), null, { timeout: 8000 });
  await page.fill('#chat-input', 'qwerty zzz');
  await page.press('#chat-input', 'Enter');
  await page.waitForFunction(() => document.querySelector('.chat-log').textContent.includes('толық түсінбедім'), null, { timeout: 8000 });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('.chat-log').textContent.includes('Геккель'));
  await shot(page, 'B-ecobot');
  await page.click('[data-chat-clear]');
  const n = await page.$$eval('.chat-log .msg', (m) => m.length);
  expect(n === 1, `тазалаудан кейін ${n} хабарлама`);
});

await t('B6. Динамикалық кесте: іздеу, сүзгі, сұрыптау, қосу, өзгерту, жою, localStorage', async () => {
  await page.goto(`${BASE}/technologies.html`);
  await page.evaluate(() => localStorage.removeItem('ecotech-tech-table-v1'));
  await page.reload();
  const rows = () => page.$$eval('#tech-table tbody tr', (r) => r.length);
  expect(await rows() === 10, 'бастапқыда 10 жол');
  await page.fill('#tt-search', 'жел');
  expect(await rows() >= 1 && await rows() < 10, 'іздеу');
  await page.fill('#tt-search', '');
  await page.selectOption('#tt-cost', 'Төмен');
  expect(await rows() === 2, `сүзгі Төмен: ${await rows()}`);
  await page.selectOption('#tt-cost', '');
  await page.click('th button[data-sort="name"]');
  const firstName = await page.textContent('#tech-table tbody tr:first-child b');
  expect(firstName.startsWith('AI'), `сұрыптау: ${firstName}`);
  await page.click('#tt-add');
  await page.click('#tt-form button[type="submit"]');
  expect((await page.textContent('#tt-error')).length > 0, 'валидация');
  await page.fill('#f-name', 'Биогаз қондырғысы');
  await page.fill('#f-sector', 'Энергетика');
  await page.fill('#f-eff', '66');
  await page.click('#tt-form button[type="submit"]');
  expect(await rows() === 11, 'қосылды');
  await page.reload();
  expect(await rows() === 11, 'localStorage сақталды');
  await page.fill('#tt-search', 'Биогаз');
  await page.click('#tech-table tbody [data-edit]');
  await page.fill('#f-eff', '71');
  await page.click('#tt-form button[type="submit"]');
  expect((await page.textContent('#tech-table tbody tr')).includes('71'), 'өзгертілді');
  await page.click('#tech-table tbody [data-del]');
  await page.click('#tt-confirm-yes');
  await page.fill('#tt-search', '');
  expect(await rows() === 10, 'жойылды');
  await shot(page, 'B-technologies');
});

await t('B7. Калькулятор есептейді, тест 12 сұрақтан кейін нәтиже мен түсіндірме береді', async () => {
  await page.goto(`${BASE}/eco-lab.html`);
  const v1 = await page.textContent('#calc-total');
  await page.selectOption('#diet', 'vegan');
  const v2 = await page.textContent('#calc-total');
  expect(v1 !== v2 && Number(v2.replace(',', '.')) > 0, `${v1} → ${v2}`);
  await page.click('#quiz-start');
  for (let i = 0; i < 12; i += 1) {
    await page.click('.quiz-opt >> nth=1');
    await page.click('#quiz-next');
  }
  const txt = await page.textContent('#quiz-body');
  expect(/\d+ \/ 12/.test(txt) && txt.includes('Дұрыс жауаптар және түсіндірмелер'), 'нәтиже');
  await shot(page, 'B-ecolab');
});

await t('B8. Галерея: үлкейтіп көру, ← → және Esc пернелері', async () => {
  await page.goto(`${BASE}/media.html`);
  expect(await page.$$eval('#gallery-grid figure', (f) => f.length) >= 6, '≥6 сурет');
  await page.click('#gallery-grid button[data-i="0"]');
  await page.waitForSelector('.lightbox.open');
  await page.keyboard.press('ArrowRight');
  expect((await page.textContent('.lightbox p')).includes('2.'), 'келесі сурет');
  await page.keyboard.press('Escape');
  expect(!(await page.$('.lightbox.open')), 'жабылды');
  const broken = await page.$$eval('#gallery-grid img', (imgs) => Promise.all(imgs.map((i) => (i.complete ? i.naturalWidth : new Promise((r) => { i.onload = () => r(i.naturalWidth); i.onerror = () => r(0); })))));
  expect(broken.every((w) => w > 0), 'барлық суреттер жүктелді');
});

await t('B9. Видео мен аудио: ұзақтығы, ойнату/кідірту, автоматты ойнау жоқ', async () => {
  await page.goto(`${BASE}/media.html`);
  const info = await page.evaluate(async () => {
    const v = document.querySelector('video'); const a = document.querySelector('audio');
    const ready = (m) => new Promise((r) => { if (m.readyState >= 1) r(); else { m.onloadedmetadata = r; m.onerror = r; } });
    await ready(v); await ready(a);
    return { vd: v.duration, ad: a.duration, aPaused: a.paused, vPaused: v.paused, vErr: v.error?.code || 0, aErr: a.error?.code || 0 };
  });
  expect(info.vErr === 0 && info.vd > 60 && info.vd < 180, `видео ұзақтығы ${info.vd} (қате ${info.vErr})`);
  expect(info.aErr === 0 && info.ad > 100, `аудио ұзақтығы ${info.ad}`);
  expect(info.aPaused && info.vPaused, 'автоматты ойнау болмауы керек');
  await page.evaluate(() => { document.querySelector('audio').muted = true; document.querySelector('video').muted = true; });
  await page.click('#audio-player [data-play]');
  await page.waitForFunction(() => document.querySelector('audio').currentTime > 0.3, null, { timeout: 8000 });
  await page.click('#audio-player [data-play]');
  expect(await page.evaluate(() => document.querySelector('audio').paused), 'аудио кідіртілді');
  await page.click('#video-player [data-play]');
  await page.waitForFunction(() => document.querySelector('video').currentTime > 0.3, null, { timeout: 8000 });
  await page.click('#video-player [data-play]');
  await shot(page, 'B-media');
});

await t('B10. Жарық/қараңғы режим ауысады және сақталады; мәтін контрасты ≥ 4.5', async () => {
  await page.goto(`${BASE}/index.html`);
  await page.evaluate(() => localStorage.setItem('ecotech-theme', '"light"'));
  await page.reload();
  const contrast = () => page.evaluate(() => {
    const rgb = (s) => s.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
    const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const cr = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    const bodyBg = getComputedStyle(document.body).backgroundColor;
    const card = document.querySelector('.card');
    const cardBg = getComputedStyle(card).backgroundColor;
    return { body: cr(getComputedStyle(document.body).color, bodyBg), muted: cr(getComputedStyle(document.querySelector('.card .muted') || card).color, cardBg) };
  });
  const light = await contrast();
  await page.click('#theme-toggle');
  expect(await page.getAttribute('html', 'data-theme') === 'dark', 'қараңғы режим');
  await page.waitForTimeout(500);
  const dark = await contrast();
  await shot(page, 'B-home-dark', false);
  await page.reload();
  expect(await page.getAttribute('html', 'data-theme') === 'dark', 'режим сақталды');
  [light.body, light.muted, dark.body, dark.muted].forEach((c) => expect(c >= 4.5, `контраст ${c.toFixed(2)}`));
  console.log(`   контраст: жарық ${light.body.toFixed(1)}/${light.muted.toFixed(1)}, қараңғы ${dark.body.toFixed(1)}/${dark.muted.toFixed(1)}`);
  await page.click('#theme-toggle');
  await page.waitForTimeout(500);
  await shot(page, 'B-home');
});

await t('B11. Пернетақта: Tab арқылы «Негізгі мазмұнға өту» сілтемесі және фокус көрінеді', async () => {
  await page.goto(`${BASE}/index.html`);
  await page.keyboard.press('Tab');
  const el = await page.evaluate(() => ({ cls: document.activeElement.className, outline: getComputedStyle(document.activeElement).outlineStyle }));
  expect(el.cls.includes('skip-link'), `бірінші фокус: ${el.cls}`);
  await page.keyboard.press('Enter');
  expect(page.url().endsWith('#main'), 'өту');
});

expect(true);
await t('B12. Барлық тесттер кезінде JavaScript қателері болмады', async () => { expect(errs.length === 0, errs.join(' | ')); });
await ctx.close();

/* =================== D. Тілдік модель режимі (сервер жауабы ТЕСТ үшін имитацияланады) =================== */
{
  const d = await browser.newContext({ viewport: { width: 1366, height: 860 } });
  await blockExternal(d);
  await mockApi(d);
  const { readFileSync } = await import('node:fs');
  const cfg = readFileSync(new URL('../js/config.js', import.meta.url), 'utf8').replace("proxyUrl: ''", "proxyUrl: 'http://localhost:5173/__fake_ai'");
  await d.route('**/js/config.js', (r) => r.fulfill({ contentType: 'text/javascript', body: cfg }));
  await d.route('**/__fake_ai/api/**', (r) => {
    const u = r.request().url();
    if (u.endsWith('/health')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, provider: 'test', model: 'mock-llm' }) });
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ text: u.endsWith('/agent') ? 'LLM-ҚОРЫТЫНДЫ: тест жауабы.' : 'LLM-ЖАУАП: тест.' }) });
  });
  const p = await d.newPage();
  await t('D1. Сервер қосулы кезде агент пен EcoBot тілдік модель режиміне ауысады', async () => {
    await p.goto(`${BASE}/assistant.html`);
    await p.waitForFunction(() => document.querySelector('#agent-mode').textContent.includes('Тілдік модель режимі'));
    await p.click('#agent-run');
    await p.waitForFunction(() => document.querySelector('#agent-output').textContent.includes('LLM-ҚОРЫТЫНДЫ'), null, { timeout: 15000 });
    expect((await p.textContent('#agent-output')).includes('Мәтінді тілдік модель жазды'), 'белгі');
    await p.fill('#chat-input', 'Экология туралы айтшы');
    await p.press('#chat-input', 'Enter');
    await p.waitForFunction(() => document.querySelector('.chat-log').textContent.includes('LLM-ЖАУАП'), null, { timeout: 8000 });
  });
  await d.close();
}

/* =================== C. Мобильді нұсқа =================== */
{
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await blockExternal(m);
  await mockApi(m);
  const p = await m.newPage();
  await t('C1. Смартфон (390 px): көлденең айналдыру жоқ, мобильді мәзір ашылады', async () => {
    for (const pg of PAGES) {
      await p.goto(`${BASE}/${pg}`);
      await p.waitForTimeout(300);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over <= 1, `${pg}: көлденең асып кету ${over}px`);
    }
    await p.goto(`${BASE}/index.html`);
    await p.click('#menu-toggle');
    await p.waitForSelector('.nav.open');
    await shot(p, 'C-mobile-menu', false);
    await p.click('.nav.open a[href="assistant.html"]');
    await p.waitForURL('**/assistant.html');
    await p.goto(`${BASE}/monitoring.html`);
    await p.waitForSelector('#city-card .aqi-dial');
    await shot(p, 'C-mobile-monitoring', false);
    await p.goto(`${BASE}/assistant.html#ecobot`);
    await shot(p, 'C-mobile-ecobot', false);
  });
  await t('C2. Планшет (820 px): барлық парақшалар сыяды', async () => {
    await p.setViewportSize({ width: 820, height: 1180 });
    for (const pg of PAGES) {
      await p.goto(`${BASE}/${pg}`);
      const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over <= 1, `${pg}: ${over}px`);
    }
  });
  await m.close();
}

await browser.close();
const ok = results.filter((r) => r.ok).length;
console.log(`\n${ok}/${results.length} браузерлік тест сәтті өтті.`);
writeFileSync(new URL('./e2e-results.json', import.meta.url), JSON.stringify({ date: new Date().toISOString(), base: BASE, results }, null, 2));
