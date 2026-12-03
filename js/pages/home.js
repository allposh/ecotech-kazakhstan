/** Басты бет: жедел ауа сапасын тексеру, ЖЭК диаграммасы, күннің кеңесі */
import { initLayout } from '../components/layout.js';
import { initTip } from '../components/tip.js';
import { $, esc, fmt, fmtDate } from '../lib/dom.js';
import { CITIES, cityById } from '../data/cities.js';
import { fetchCity, parseLocal, SOURCE } from '../lib/api.js';
import { aqiLevel, AQI_STANDARD } from '../lib/aqi.js';
import { renderChart } from '../lib/charts.js';

initLayout();
initTip($('#tip-card'));

/* ЖЭК үлесі (ірі ГЭС-сіз) — нақты статистика */
const RES = { labels: ['2015', '2022', '2023', '2024', '2025'], data: [0.6, 4.5, 5.92, 6.2, 7.0] };
const drawRes = () => renderChart($('#res-chart'), {
  type: 'bar', labels: RES.labels, unit: '%', yTitle: '%',
  datasets: [{ label: 'ЖЭК үлесі, %', data: RES.data, color: '#10b981' }],
  refLines: [{ value: 15, label: '2030 жылғы мақсат — 15%', color: '#f59e0b' }],
  ariaLabel: 'ЖЭК үлесі: 2015 — 0,6%, 2022 — 4,5%, 2023 — 5,92%, 2024 — 6,2%, 2025 — 7%. 2030 жылғы мақсат 15%.',
});
drawRes();
document.addEventListener('themechange', drawRes);

/* Жедел тексеру */
const sel = $('#quick-city');
sel.innerHTML = CITIES.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
const out = $('#quick-result');
const btn = $('#quick-check');

btn.addEventListener('click', async () => {
  const city = cityById(sel.value);
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Тексерілуде…';
  out.innerHTML = '<div class="skeleton" style="height:84px"></div>';
  try {
    const d = await fetchCity(city, { force: true });
    const aqi = Math.round(d.current.us_aqi);
    const lvl = aqiLevel(aqi);
    const t = parseLocal(d.current.time);
    out.innerHTML = `
      <div class="aqi-hero">
        <div class="aqi-dial" style="--aqi:${lvl.color};--pct:${Math.min(100, aqi / 3)};width:110px;height:110px"><div><b style="font-size:1.8rem">${aqi}</b><span>AQI</span></div></div>
        <div>
          <span class="aqi-badge ${lvl.dark ? 'dark-text' : ''}" style="--aqi:${lvl.color}">${esc(lvl.name)}</span>
          <p style="margin:8px 0 4px"><b>${esc(city.name)}</b> · PM2.5: ${fmt(d.current.pm2_5)} мкг/м³${d.weather ? ` · ${fmt(d.weather.temperature_2m)} °C` : ''}</p>
          <p class="small muted" style="margin:0">${esc(lvl.advice)}</p>
        </div>
      </div>
      <span class="source">Жаңартылды: ${t ? esc(fmtDate(t)) : '—'} (${esc(d.tz)}) · ${esc(AQI_STANDARD)} · <a href="${SOURCE.url}" target="_blank" rel="noopener">${esc(SOURCE.name)}</a></span>
      <a class="btn btn-ghost btn-sm" style="margin-top:10px" href="monitoring.html?city=${city.id}">Толық мониторинг →</a>`;
  } catch (err) {
    out.innerHTML = `<div class="alert alert-error" role="alert"><strong>Деректерді алу мүмкін болмады.</strong>&nbsp;${esc(err.message)} Интернет байланысын тексеріп, қайталап көріңіз. Демонстрациялық сандар көрсетілмейді.</div>`;
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Ауа сапасын тексеру';
  }
});
