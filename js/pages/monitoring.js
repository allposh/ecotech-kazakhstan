/** Экологиялық мониторинг парақшасы */
import { initLayout } from '../components/layout.js';
import { $, $$, esc, fmt, fmtDate } from '../lib/dom.js';
import { CITIES, cityById } from '../data/cities.js';
import { fetchCity, fetchAllCities, parseLocal, SOURCE } from '../lib/api.js';
import { AQI_LEVELS, AQI_STANDARD, aqiLevel, aqiPercent, POLLUTANTS, WHO_24H } from '../lib/aqi.js';
import { renderChart } from '../lib/charts.js';
import { AqiMap } from '../components/map.js';
import { GeoMap, geoSupported } from '../components/geo-map.js';
import { refreshIcons } from '../lib/icons.js';
import { createTabs } from '../components/tabs.js';
import { countUp } from '../lib/motion.js';

initLayout();

const params = new URLSearchParams(location.search);
let selected = cityById(params.get('city')) ? params.get('city') : 'almaty';
let all = [];            // барлық қалалардың сәтті алынған деректері
let failed = [];
let sortKey = 'aqi';
let sortDir = -1;
let lastCity = null;

const sel = $('#city-select');
const opts = CITIES.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
sel.innerHTML = opts;
sel.value = selected;
$('#cmp-a').innerHTML = opts;
$('#cmp-b').innerHTML = opts;
$('#cmp-a').value = 'almaty';
$('#cmp-b').value = 'astana';

$('#city-chips').innerHTML = CITIES.map((c) => `<button class="chip" type="button" data-city="${c.id}" aria-pressed="${c.id === selected}">${esc(c.name)}</button>`).join('');

/* AQI шкаласы */
let lo = 0;
$('#aqi-scale').innerHTML = AQI_LEVELS.map((l) => {
  const range = l.max === Infinity ? `${lo}+` : `${lo}–${l.max}`;
  lo = l.max + 1;
  return `<div style="background:${l.color};color:${l.dark ? '#1f2937' : '#fff'}"><b>${range}</b>${esc(l.name)}</div>`;
}).join('');

/* 3D ГАЖ-карта (MapLibre); WebGL немесе кітапхана жоқ болса — схемалық SVG-карта */
const map = geoSupported() ? new GeoMap($('#map'), { onSelect: (id) => selectCity(id) }) : new AqiMap($('#map'), { onSelect: (id) => selectCity(id) });

function setLive(state, text) {
  const dot = $('#live-dot');
  dot.className = `status-dot ${state}`;
  $('#live-text').textContent = text;
}

function errorHtml(msg) {
  return `<div class="alert alert-error" role="alert"><i data-lucide="alert-triangle"></i><div><b>Деректер қолжетімсіз.</b> ${esc(msg)}<br>Интернет байланысын тексеріп, «Деректерді жаңарту» батырмасын басыңыз. Демонстрациялық немесе ойдан шығарылған мәндер нақты деректер ретінде көрсетілмейді.</div></div>`;
}

/* ---------- Таңдалған қала ---------- */
async function loadCity(id, force = false) {
  const city = cityById(id);
  const card = $('#city-card');
  card.innerHTML = '<div class="skeleton" style="height:320px"></div>';
  $('#trend-title').textContent = `${city.name}: соңғы 48 сағаттағы өзгеріс`;
  try {
    const d = await fetchCity(city, { force });
    lastCity = d;
    renderCityCard(d);
    renderTrend(d);
    renderWho(d);
    setLive('live', `Нақты уақыт деректері · ${fmtDate(new Date(d.fetchedAt))}`);
  } catch (err) {
    card.innerHTML = `<h3>${esc(city.name)}</h3>${errorHtml(err.message)}`;
    $('#trend-chart').innerHTML = '<p class="muted small">Диаграмма үшін деректер жоқ.</p>';
    $('#who-chart').innerHTML = '<p class="muted small">Диаграмма үшін деректер жоқ.</p>';
    setLive('off', 'Деректер жүктелмеді');
    refreshIcons(card);
  }
}

function renderCityCard(d) {
  requestAnimationFrame(() => {
    const card = $('#city-card');
    card.style.setProperty('--aqi', aqiLevel(d.current.us_aqi).color);
    card.querySelectorAll('.aqi-dial b, .metric .num').forEach((el) => countUp(el, { duration: 900 }));
  });
  const c = d.current;
  const aqi = Math.round(c.us_aqi);
  const lvl = aqiLevel(aqi);
  const t = parseLocal(c.time);
  const w = d.weather;
  /* Көрсеткіш карточкасы: түсті нүкте және ДДҰ нормасына қатынас жолағы (бар болса) */
  const metric = (label, val, unit, digits = 1, whoKey = null, color = '#10B981') => {
    const has = val !== null && val !== undefined;
    let pct = 0; let c = color; let who = '';
    if (has && whoKey && WHO_24H[whoKey]) {
      const r = val / WHO_24H[whoKey];
      pct = Math.min(100, r * 100);
      c = r > 1 ? '#F43F5E' : r > 0.5 ? '#F59E0B' : '#10B981';
      who = `<span class="who">ДДҰ нормасының ${Math.round(r * 100)}%</span>`;
    }
    return `<div class="metric" style="--m-c:${c};--m-p:${pct}%"><div class="label"><i class="mdot"></i>${label}</div><div class="num">${has ? fmt(val, digits) : '—'}<small>${unit}</small></div>${who}</div>`;
  };
  $('#city-card').innerHTML = `
    <div class="section-head" style="margin-bottom:14px;align-items:center">
      <h2 style="margin:0;font-size:1.6rem">${esc(d.city.name)}</h2>
      <span class="aqi-badge ${lvl.dark ? 'dark-text' : ''}" style="--aqi:${lvl.color}">${esc(lvl.name)}</span>
    </div>
    <div class="aqi-hero">
      <div class="aqi-dial" style="--aqi:${lvl.color};--pct:${aqiPercent(aqi)}"><div><b>${aqi}</b><span>US AQI</span></div></div>
      <div><p style="margin:0 0 6px"><b>Ұсыныс:</b> ${esc(lvl.advice)}</p><p class="small muted" style="margin:0">${esc(d.city.note)}</p></div>
    </div>
    <div class="metric-grid" style="margin-top:18px">
      ${metric('PM2.5', c.pm2_5, 'мкг/м³', 1, 'pm2_5')}
      ${metric('PM10', c.pm10, 'мкг/м³', 1, 'pm10')}
      ${metric('CO — көміртек тотығы', c.carbon_monoxide, 'мкг/м³', 0, 'carbon_monoxide')}
      ${metric('NO₂ — азот диоксиді', c.nitrogen_dioxide, 'мкг/м³', 1, 'nitrogen_dioxide')}
      ${metric('O₃ — озон', c.ozone, 'мкг/м³', 0, null, '#8B5CF6')}
      ${metric('Температура', w ? w.temperature_2m : null, '°C', 1, null, '#38BDF8')}
      ${metric('Ылғалдылық', w ? w.relative_humidity_2m : null, '%', 0, null, '#22D3EE')}
      ${metric('Жел', w ? w.wind_speed_10m : null, 'км/сағ', 1, null, '#84CC16')}
    </div>
    ${d.weatherError ? `<p class="small muted" style="margin-top:8px">Температура деректері қолжетімсіз: ${esc(d.weatherError)}</p>` : ''}
    <span class="source">Деректердің уақыты: <b>${t ? esc(fmtDate(t)) : '—'}</b> (жергілікті, ${esc(d.tz)}) · Стандарт: ${esc(AQI_STANDARD)} · Дереккөз: <a href="${SOURCE.url}" target="_blank" rel="noopener">${esc(SOURCE.name)}</a>, ${SOURCE.license}</span>`;
}

function hourLabel(iso) {
  const t = parseLocal(iso);
  return t ? `${String(t.getDate()).padStart(2, '0')}.${String(t.getMonth() + 1).padStart(2, '0')} ${String(t.getHours()).padStart(2, '0')}:00` : iso;
}

let trendMode = 'both';
function renderTrend(d) {
  const h = d.hourly;
  if (!h || !h.time) { $('#trend-chart').innerHTML = '<p class="muted small">Сағаттық деректер қолжетімсіз.</p>'; return; }
  renderChart($('#trend-chart'), {
    type: 'line',
    labels: h.time.map(hourLabel),
    unit: '',
    datasets: [
      { label: 'US AQI', data: h.us_aqi, color: '#f59e0b' },
      { label: 'PM2.5, мкг/м³', data: h.pm2_5, color: '#059669' },
      { label: 'PM10, мкг/м³', data: h.pm10 || [], color: '#22D3EE' },
    ].filter((ds) => (trendMode === 'both' ? ds.label !== 'PM10, мкг/м³' : trendMode === 'aqi' ? ds.label === 'US AQI' : ds.label !== 'US AQI')),
    refLines: trendMode === 'aqi' ? [{ value: 100, label: '100 — «Орташа» шегі', color: '#b45309' }] : [{ value: 15, label: 'ДДҰ PM2.5 тәуліктік: 15', color: '#dc2626' }],
    ariaLabel: `${d.city.name} қаласындағы AQI және PM2.5 мәндерінің 48 сағаттық графигі`,
  });
}

function renderWho(d) {
  const c = d.current;
  const keys = ['pm2_5', 'pm10', 'nitrogen_dioxide', 'carbon_monoxide'];
  const vals = keys.map((k) => (typeof c[k] === 'number' ? Math.round((c[k] / WHO_24H[k]) * 100) : 0));
  renderChart($('#who-chart'), {
    type: 'bar', horizontal: true, unit: '%',
    labels: keys.map((k) => POLLUTANTS[k].label.split(' ')[0]),
    datasets: [{ label: 'ДДҰ нормасына қатынасы, %', data: vals, colors: vals.map((v) => (v > 100 ? '#dc2626' : v > 50 ? '#f59e0b' : '#10b981')) }],
    refLines: [{ value: 100, label: '100%', color: '#dc2626' }],
    ariaLabel: `ДДҰ нормасына қатынасы: ${keys.map((k, i) => `${POLLUTANTS[k].label} ${vals[i]}%`).join(', ')}`,
  });
}

/* ---------- Барлық қалалар ---------- */
async function loadAll(force = false) {
  const res = await fetchAllCities({ force });
  all = res.ok;
  failed = res.failed;
  const ge = $('#global-error');
  if (!all.length) {
    ge.innerHTML = `<div style="margin-bottom:16px">${errorHtml(failed[0]?.error?.message || 'Белгісіз қате.')}</div>`;
  } else if (failed.length) {
    ge.innerHTML = `<div class="alert alert-warn" style="margin-bottom:16px"><i data-lucide="alert-circle"></i><div>${failed.length} қала бойынша деректер алынбады: ${esc(failed.map((f) => f.city.name).join(', '))}.</div></div>`;
  } else ge.innerHTML = '';
  refreshIcons(ge);
  renderMap();
  renderRanking();
  renderTable();
  renderCompare();
}

function renderMap() {
  const items = CITIES.map((city) => {
    const d = all.find((x) => x.city.id === city.id);
    return { city, aqi: d ? Math.round(d.current.us_aqi) : null, pm25: d ? d.current.pm2_5 : null, pm10: d ? d.current.pm10 : null };
  });
  map.render(items, selected);
}

function renderRanking() {
  if (!all.length) { $('#rank-chart').innerHTML = '<p class="muted small">Деректер жоқ.</p>'; return; }
  const rows = [...all].sort((a, b) => b.current.us_aqi - a.current.us_aqi);
  renderChart($('#rank-chart'), {
    type: 'bar', horizontal: true,
    labels: rows.map((r) => r.city.name),
    datasets: [{ label: 'US AQI', data: rows.map((r) => Math.round(r.current.us_aqi)), colors: rows.map((r) => aqiLevel(r.current.us_aqi).color) }],
    refLines: [{ value: 100, label: '100 — «Орташа» шегі', color: '#b45309' }],
    ariaLabel: `Қалалар AQI бойынша: ${rows.map((r) => `${r.city.name} ${Math.round(r.current.us_aqi)}`).join(', ')}`,
  });
}

function val(r, key) {
  if (key === 'name') return r.city.name;
  if (key === 'aqi') return r.current.us_aqi;
  if (key === 'temp') return r.weather ? r.weather.temperature_2m : -Infinity;
  return r.current[key] ?? -Infinity;
}

function renderTable() {
  const tb = $('#rank-table tbody');
  if (!all.length) { tb.innerHTML = '<tr><td colspan="9">Деректер қолжетімсіз.</td></tr>'; return; }
  const rows = [...all].sort((a, b) => {
    const x = val(a, sortKey); const y = val(b, sortKey);
    return (typeof x === 'string' ? x.localeCompare(y, 'kk') : x - y) * sortDir;
  });
  const rank = new Map([...all].sort((a, b) => b.current.us_aqi - a.current.us_aqi).map((r, i) => [r.city.id, i + 1]));
  tb.innerHTML = rows.map((r) => {
    const lvl = aqiLevel(r.current.us_aqi);
    const t = parseLocal(r.current.time);
    return `<tr>
      <td data-l="Қала"><button class="chip" style="min-height:32px;padding:4px 10px" data-city="${r.city.id}" data-rank="${rank.get(r.city.id)}" type="button">${esc(r.city.name)}</button></td>
      <td class="num" data-l="AQI"><b>${Math.round(r.current.us_aqi)}</b><div class="aqi-bar" style="--aqi:${lvl.color}"><i style="width:${Math.min(100, r.current.us_aqi / 2)}%"></i></div></td>
      <td data-l="Санат"><span class="aqi-badge ${lvl.dark ? 'dark-text' : ''}" style="--aqi:${lvl.color};font-size:.72rem;padding:3px 8px">${esc(lvl.name)}</span></td>
      <td class="num" data-l="PM2.5">${fmt(r.current.pm2_5)}</td>
      <td class="num" data-l="PM10">${fmt(r.current.pm10)}</td>
      <td class="num" data-l="NO₂">${fmt(r.current.nitrogen_dioxide)}</td>
      <td class="num" data-l="CO">${fmt(r.current.carbon_monoxide, 0)}</td>
      <td class="num" data-l="Темп.">${r.weather ? fmt(r.weather.temperature_2m) : '—'}</td>
      <td data-l="Уақыты" class="small">${t ? esc(fmtDate(t)) : '—'}</td></tr>`;
  }).join('');
  $$('button[data-city]', tb).forEach((b) => b.addEventListener('click', () => { selectCity(b.dataset.city); $('#geo-wrap')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
}

$$('#rank-table th button').forEach((b) => b.addEventListener('click', () => {
  const k = b.dataset.sort;
  sortDir = sortKey === k ? -sortDir : (k === 'name' ? 1 : -1);
  sortKey = k;
  renderTable();
}));

function renderCompare() {
  const out = $('#cmp-out');
  const a = all.find((x) => x.city.id === $('#cmp-a').value);
  const b = all.find((x) => x.city.id === $('#cmp-b').value);
  if (!a || !b) { out.innerHTML = '<p class="muted">Таңдалған қалалардың біреуі бойынша деректер жоқ.</p>'; return; }
  const rows = [['US AQI', 'us_aqi', 0], ['PM2.5', 'pm2_5', 1], ['PM10', 'pm10', 1], ['NO₂', 'nitrogen_dioxide', 1], ['CO', 'carbon_monoxide', 0]];
  const body = rows.map(([label, k, dg]) => {
    const x = a.current[k]; const y = b.current[k];
    const worse = x > y ? 'a' : y > x ? 'b' : '';
    return `<tr><td>${label}</td><td class="num" style="${worse === 'a' ? 'color:#dc2626;font-weight:700' : ''}">${fmt(x, dg)}</td><td class="num" style="${worse === 'b' ? 'color:#dc2626;font-weight:700' : ''}">${fmt(y, dg)}</td></tr>`;
  }).join('');
  const diff = Math.round(a.current.us_aqi - b.current.us_aqi);
  const verdict = diff === 0 ? 'Екі қаладағы AQI бірдей.' : `${diff > 0 ? a.city.name : b.city.name} қаласында ауа сапасы нашарлау: AQI айырмасы ${Math.abs(diff)} бірлік.`;
  out.innerHTML = `<div class="table-wrap"><table><thead><tr><th>Көрсеткіш</th><th>${esc(a.city.name)}</th><th>${esc(b.city.name)}</th></tr></thead><tbody>${body}</tbody></table></div><p style="margin:12px 0 0"><b>${esc(verdict)}</b> <span class="small muted">Қызыл түс — нашар мән.</span></p>`;
}
$('#cmp-a').addEventListener('change', renderCompare);
$('#cmp-b').addEventListener('change', renderCompare);

/* ---------- Қаланы ауыстыру ---------- */
function selectCity(id) {
  if (!cityById(id)) return;
  selected = id;
  sel.value = id;
  $$('#city-chips .chip').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.city === id)));
  history.replaceState(null, '', `?city=${id}`);
  loadCity(id);
  renderMap();
  map.focus(cityById(id));
}

sel.addEventListener('change', () => selectCity(sel.value));
$$('#city-chips .chip').forEach((c) => c.addEventListener('click', () => selectCity(c.dataset.city)));

$('#refresh').addEventListener('click', async () => {
  const b = $('#refresh');
  b.disabled = true;
  setLive('', 'Жаңартылуда…');
  await Promise.all([loadCity(selected, true), loadAll(true)]);
  b.disabled = false;
});

document.addEventListener('themechange', () => {
  const d = all.find((x) => x.city.id === selected);
  if (d) { renderTrend(d); renderWho(d); }
  renderRanking();
});

createTabs($('#trend-tabs'), [
  { id: 'both', label: 'AQI + PM2.5' }, { id: 'aqi', label: 'Тек AQI' }, { id: 'pm', label: 'PM2.5 / PM10' },
], { label: 'График түрі', onChange: (m) => { trendMode = m; const d = lastCity; if (d) renderTrend(d); } });

loadCity(selected).then(() => loadAll());
