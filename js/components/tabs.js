/**
 * Анимацияланған табтар: жылжымалы индикатор, ←/→/Home/End пернелері, ARIA.
 * createTabs(container, items, { onChange, active }) — items: [{ id, label, count? }]
 */
import { esc } from '../lib/dom.js';

export function createTabs(container, items, { onChange, active, label = 'Санаттар' } = {}) {
  container.classList.add('tabs');
  container.setAttribute('role', 'tablist');
  container.setAttribute('aria-label', label);
  container.innerHTML = `<span class="tab-ink" aria-hidden="true"></span>${items.map((t) => `<button type="button" role="tab" data-tab="${esc(t.id)}" aria-selected="false" tabindex="-1">${esc(t.label)}${t.count !== undefined ? ` <span class="count">${t.count}</span>` : ''}</button>`).join('')}`;
  const ink = container.querySelector('.tab-ink');
  const tabs = [...container.querySelectorAll('[role="tab"]')];

  const move = (btn) => {
    ink.style.width = `${btn.offsetWidth}px`;
    ink.style.height = `${btn.offsetHeight}px`;
    ink.style.transform = `translate(${btn.offsetLeft - 5}px, ${btn.offsetTop - 5}px)`;
  };
  const select = (id, fire = true) => {
    const btn = tabs.find((b) => b.dataset.tab === id) || tabs[0];
    tabs.forEach((b) => { const on = b === btn; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    move(btn);
    if (fire) onChange?.(btn.dataset.tab);
  };
  tabs.forEach((b) => b.addEventListener('click', () => select(b.dataset.tab)));
  container.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    let n = null;
    if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
    if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
    if (e.key === 'Home') n = 0;
    if (e.key === 'End') n = tabs.length - 1;
    if (n !== null) { e.preventDefault(); tabs[n].focus(); select(tabs[n].dataset.tab); }
  });
  new ResizeObserver(() => { const cur = tabs.find((b) => b.getAttribute('aria-selected') === 'true'); if (cur) move(cur); }).observe(container);
  select(active || items[0].id, false);
  return { select };
}
