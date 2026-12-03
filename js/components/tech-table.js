/**
 * Жасыл технологиялардың динамикалық салыстыру кестесі.
 * Функциялары: іздеу, сұрыптау, сүзгілеу, жол қосу, өзгерту, жою,
 * бастапқы күйге қайтару, CSV экспорты. Деректер localStorage-те сақталады.
 */
import { $, $$, esc, store, toast } from '../lib/dom.js';
import { svgIcon } from '../lib/icons.js';
import { TECHNOLOGIES } from '../data/technologies.js';

const KEY = 'ecotech-tech-table-v1';
const COSTS = ['Төмен', 'Орташа', 'Жоғары'];
const COST_RANK = { 'Төмен': 1, 'Орташа': 2, 'Жоғары': 3 };

const defaults = () => TECHNOLOGIES.map((t) => ({
  id: t.id, name: t.name, sector: t.sector, benefits: t.table.benefits, impact: t.table.impact,
  cost: t.table.cost, effScore: t.table.effScore, metric: t.table.metric, source: t.table.source, kind: t.table.kind, user: false,
}));

export function initTechTable(root) {
  let rows = store.get(KEY) || defaults();
  let sortKey = 'effScore';
  let dir = -1;
  let editingId = null;

  const tbody = $('tbody', root);
  const search = $('#tt-search', root);
  const fSector = $('#tt-sector', root);
  const fCost = $('#tt-cost', root);
  const count = $('#tt-count', root);
  const modal = $('#tt-modal');
  const form = $('#tt-form');

  const save = () => { if (!store.set(KEY, rows)) toast('Браузер деректерді сақтауға рұқсат бермеді (localStorage).', 'error'); };

  function fillSectors() {
    const sectors = [...new Set(rows.map((r) => r.sector))].sort((a, b) => a.localeCompare(b, 'kk'));
    const cur = fSector.value;
    fSector.innerHTML = '<option value="">Барлық салалар</option>' + sectors.map((s) => `<option>${esc(s)}</option>`).join('');
    fSector.value = sectors.includes(cur) ? cur : '';
    $('#tt-sector-list').innerHTML = sectors.map((s) => `<option value="${esc(s)}">`).join('');
  }

  function visible() {
    const q = search.value.trim().toLocaleLowerCase('kk');
    return rows
      .filter((r) => !fSector.value || r.sector === fSector.value)
      .filter((r) => !fCost.value || r.cost === fCost.value)
      .filter((r) => !q || [r.name, r.sector, r.benefits, r.impact, r.metric].join(' ').toLocaleLowerCase('kk').includes(q))
      .sort((a, b) => {
        let x = a[sortKey]; let y = b[sortKey];
        if (sortKey === 'cost') { x = COST_RANK[x]; y = COST_RANK[y]; }
        if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
        return String(x).localeCompare(String(y), 'kk') * dir;
      });
  }

  function render() {
    const list = visible();
    count.textContent = `Көрсетілді: ${list.length} / ${rows.length}`;
    $$('th button[data-sort]', root).forEach((b) => {
      const on = b.dataset.sort === sortKey;
      b.closest('th').setAttribute('aria-sort', on ? (dir === 1 ? 'ascending' : 'descending') : 'none');
      b.querySelector('span').textContent = on ? (dir === 1 ? '▲' : '▼') : '↕';
    });
    if (!list.length) { tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:28px">Сұранысқа сәйкес технология табылмады. Сүзгілерді өзгертіп көріңіз.</td></tr>'; return; }
    tbody.innerHTML = list.map((r) => `
      <tr>
        <td data-l="Технология"><b>${esc(r.name)}</b>${r.user ? ' <span class="tag">Қолданушы қосқан</span>' : ''}</td>
        <td data-l="Саласы">${esc(r.sector)}</td>
        <td data-l="Артықшылықтары">${esc(r.benefits)}</td>
        <td data-l="Экологиялық әсері">${esc(r.impact)}</td>
        <td data-l="Шығын деңгейі"><span class="tag ${r.cost === 'Төмен' ? 'fact' : r.cost === 'Жоғары' ? 'estimate' : ''}">${esc(r.cost)}</span></td>
        <td data-l="Тиімділік" class="num"><b>${Number(r.effScore)}</b>/100<div class="bar-mini"><i style="width:${Math.max(0, Math.min(100, r.effScore))}%"></i></div></td>
        <td data-l="Нақты көрсеткіш" class="small">${esc(r.metric)}<br><span class="tag ${r.kind === 'fact' ? 'fact' : 'estimate'}" style="margin-top:6px">${r.kind === 'fact' ? 'Нақты дерек' : 'Шартты бағалау'}</span> <span class="muted">${esc(r.source)}</span></td>
        <td data-l="Әрекеттер"><div class="row-actions">
          <button type="button" data-edit="${esc(r.id)}" aria-label="${esc(r.name)} жолын өзгерту" title="Өзгерту">${svgIcon('pencil')}</button>
          <button type="button" data-del="${esc(r.id)}" aria-label="${esc(r.name)} жолын жою" title="Жою">${svgIcon('trash')}</button>
        </div></td>
      </tr>`).join('');
  }

  /* Модаль терезе */
  function openForm(id = null) {
    editingId = id;
    const r = id ? rows.find((x) => x.id === id) : { name: '', sector: '', benefits: '', impact: '', cost: 'Орташа', effScore: 70, metric: '', source: '', kind: 'estimate' };
    $('#tt-modal-title').textContent = id ? 'Жолды өзгерту' : 'Жаңа технология қосу';
    ['name', 'sector', 'benefits', 'impact', 'cost', 'effScore', 'metric', 'source', 'kind'].forEach((k) => { form.elements[k].value = r[k]; });
    $('#tt-error').textContent = '';
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    setTimeout(() => form.elements.name.focus(), 50);
  }
  function closeForm() { modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); $('#tt-add').focus(); }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = form.elements;
    const data = {
      name: f.name.value.trim(), sector: f.sector.value.trim(), benefits: f.benefits.value.trim(), impact: f.impact.value.trim(),
      cost: f.cost.value, effScore: Number(f.effScore.value), metric: f.metric.value.trim(), source: f.source.value.trim() || 'Қолданушы енгізген', kind: f.kind.value,
    };
    const err = !data.name || data.name.length < 2 ? 'Технология атауын енгізіңіз (кемінде 2 таңба).'
      : !data.sector ? 'Қолданылу саласын көрсетіңіз.'
        : !COSTS.includes(data.cost) ? 'Шығын деңгейін таңдаңыз.'
          : !(data.effScore >= 0 && data.effScore <= 100) ? 'Тиімділік көрсеткіші 0 мен 100 аралығында болуы керек.'
            : rows.some((r) => r.name.toLocaleLowerCase('kk') === data.name.toLocaleLowerCase('kk') && r.id !== editingId) ? 'Мұндай атаумен технология бар.' : '';
    if (err) { $('#tt-error').textContent = err; return; }
    if (editingId) {
      Object.assign(rows.find((r) => r.id === editingId), data);
      toast('Жол сәтті өзгертілді.');
    } else {
      rows.push({ ...data, id: `u${Date.now().toString(36)}`, user: true });
      toast('Жаңа технология кестеге қосылды.');
    }
    save(); fillSectors(); render(); closeForm();
  });

  tbody.addEventListener('click', (e) => {
    const ed = e.target.closest('[data-edit]');
    const del = e.target.closest('[data-del]');
    if (ed) openForm(ed.dataset.edit);
    if (del) {
      const r = rows.find((x) => x.id === del.dataset.del);
      $('#tt-confirm-text').textContent = `«${r.name}» жолын кестеден жоясыз ба?`;
      const cm = $('#tt-confirm');
      cm.classList.add('open');
      cm.dataset.id = r.id;
      $('#tt-confirm-yes').focus();
    }
  });
  $('#tt-confirm-yes').addEventListener('click', () => {
    const cm = $('#tt-confirm');
    const r = rows.find((x) => x.id === cm.dataset.id);
    rows = rows.filter((x) => x.id !== cm.dataset.id);
    save(); fillSectors(); render();
    cm.classList.remove('open');
    toast(`«${r?.name}» жойылды.`);
  });
  $$('[data-close-confirm]').forEach((b) => b.addEventListener('click', () => $('#tt-confirm').classList.remove('open')));

  $('#tt-add').addEventListener('click', () => openForm());
  $$('[data-close-modal]').forEach((b) => b.addEventListener('click', closeForm));
  [modal, $('#tt-confirm')].forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) m.classList.remove('open'); }));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { modal.classList.remove('open'); $('#tt-confirm').classList.remove('open'); } });

  $('#tt-reset').addEventListener('click', () => {
    rows = defaults();
    store.remove(KEY);
    search.value = ''; fSector.value = ''; fCost.value = '';
    fillSectors(); render();
    toast('Кесте бастапқы күйге қайтарылды.');
  });

  $('#tt-export').addEventListener('click', () => {
    const head = ['Технология', 'Саласы', 'Артықшылықтары', 'Экологиялық әсері', 'Шығын деңгейі', 'Тиімділік (0-100, шартты)', 'Нақты көрсеткіш', 'Дереккөз', 'Түрі'];
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [head, ...visible().map((r) => [r.name, r.sector, r.benefits, r.impact, r.cost, r.effScore, r.metric, r.source, r.kind === 'fact' ? 'Нақты дерек' : 'Шартты бағалау'])].map((row) => row.map(q).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'ecotech-technologies.csv' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  $$('th button[data-sort]', root).forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.sort;
    dir = sortKey === k ? -dir : (k === 'name' || k === 'sector' ? 1 : -1);
    sortKey = k;
    render();
  }));
  [search, fSector, fCost].forEach((el) => el.addEventListener('input', render));

  fillSectors();
  render();
}
