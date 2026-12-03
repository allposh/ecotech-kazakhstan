/** Жасыл технологиялар парақшасы: карточкалар, LCA диаграммасы, динамикалық кесте */
import { initLayout } from '../components/layout.js';
import { initTechTable } from '../components/tech-table.js';
import { $, esc } from '../lib/dom.js';
import { TECHNOLOGIES, LIFECYCLE } from '../data/technologies.js';
import { renderChart } from '../lib/charts.js';
import { createTabs } from '../components/tabs.js';

const SECTOR_ACCENT = { 'Энергетика': 'amber', 'Көлік': 'sky', 'Урбанистика': 'violet', 'Қалдықтар': 'lime', 'Мониторинг': 'teal', 'Су ресурстары': 'sky', 'Экономика': 'emerald' };

const li = (arr) => `<ul style="margin:4px 0 0;padding-left:1.1em">${arr.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;

$('#tech-cards').innerHTML = TECHNOLOGIES.map((t, i) => `
  <article class="card hoverable tech-card reveal" id="${t.id}" data-sector="${esc(t.sector)}" data-accent="${SECTOR_ACCENT[t.sector] || 'emerald'}" style="--i:${i % 2}">
    <div class="tech-top">
      <div class="icon-chip"><i data-lucide="${t.icon}"></i></div>
      <div><span class="tag">${String(i + 1).padStart(2, '0')} · ${esc(t.sector)}</span><h3 style="margin:6px 0 0">${esc(t.name)}</h3></div>
    </div>
    <p style="margin:0">${esc(t.description)}</p>
    <dl>
      <div><dt>Жұмыс істеу қағидасы</dt><dd>${esc(t.principle)}</dd></div>
      <div><dt>Экологияға әсері</dt><dd>${esc(t.impact)}</dd></div>
    </dl>
    <details>
      <summary>Артықшылықтары мен шектеулері <i data-lucide="chevron-down"></i></summary>
      <div class="grid-2" style="margin-top:8px;gap:12px">
        <div><p style="margin:0;font-weight:700;font-size:.8rem;color:var(--brand-ink)">Артықшылықтары</p>${li(t.pros)}</div>
        <div><p style="margin:0;font-weight:700;font-size:.8rem;color:#b45309">Шектеулері</p>${li(t.cons)}</div>
      </div>
    </details>
    <p class="source" style="margin-top:auto">${esc(t.table.metric)} — <i>${esc(t.table.source)}</i> <span class="tag ${t.table.kind === 'fact' ? 'fact' : 'estimate'}">${t.table.kind === 'fact' ? 'Нақты дерек' : 'Шартты бағалау'}</span></p>
  </article>`).join('');

initLayout();

/* Санат табтары: карточкаларды сала бойынша сүзу */
const sectors = [...new Set(TECHNOLOGIES.map((t) => t.sector))];
createTabs($('#tech-tabs'), [{ id: 'all', label: 'Барлығы', count: TECHNOLOGIES.length }, ...sectors.map((x) => ({ id: x, label: x, count: TECHNOLOGIES.filter((t) => t.sector === x).length }))], {
  label: 'Технология санаттары',
  onChange: (id) => {
    let k = 0;
    document.querySelectorAll('#tech-cards .tech-card').forEach((c) => {
      const show = id === 'all' || c.dataset.sector === id;
      c.classList.toggle('is-hidden', !show);
      c.classList.remove('filter-anim');
      if (show) { void c.offsetWidth; c.style.setProperty('--i', k); k += 1; c.classList.add('filter-anim', 'in'); }
    });
  },
});
initTechTable($('#tech-table'));

const drawLca = () => renderChart($('#lca-chart'), {
  type: 'bar', horizontal: true, unit: 'г/кВт·сағ', yTitle: 'г CO₂-экв/кВт·сағ',
  labels: LIFECYCLE.map((x) => x[0]),
  datasets: [{ label: 'г CO₂-экв/кВт·сағ', data: LIFECYCLE.map((x) => x[1]), colors: LIFECYCLE.map((x) => (x[1] > 400 ? '#7c2d12' : x[1] > 100 ? '#b45309' : '#10b981')) }],
  ariaLabel: LIFECYCLE.map((x) => `${x[0]}: ${x[1]}`).join(', '),
});
drawLca();
document.addEventListener('themechange', drawLca);
