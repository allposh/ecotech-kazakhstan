/** Галерея және үлкейтіп көру (lightbox): пернетақта ←/→/Esc, сенсорлық сырғыту */
import { $, esc } from '../lib/dom.js';
import { svgIcon } from '../lib/icons.js';

export function initGallery(grid, items, base = 'assets/img/ai/') {
  grid.innerHTML = items.map((it, i) => `
    <figure class="reveal" data-cat="${esc(it.cat || '')}" style="--i:${i % 3}">
      <button type="button" data-i="${i}" aria-label="Үлкейтіп көру: ${esc(it.title)}"><img src="${base}${it.file}" alt="${esc(it.title)}" loading="lazy" width="1600" height="1000"></button>
      <figcaption><b>${esc(it.title)}</b><span class="muted">${esc(it.text)}</span></figcaption>
    </figure>`).join('');

  const lb = document.createElement('div');
  lb.className = 'lightbox';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.setAttribute('aria-label', 'Суретті үлкейтіп көру');
  lb.innerHTML = `<button class="icon-btn lb-close" type="button" aria-label="Жабу">${svgIcon('x')}</button>
    <button class="icon-btn lb-prev" type="button" aria-label="Алдыңғы сурет">${svgIcon('chevron-left')}</button>
    <img alt=""><p></p><span class="small" style="color:#9cc2b3"></span>
    <button class="icon-btn lb-next" type="button" aria-label="Келесі сурет">${svgIcon('chevron-right')}</button>`;
  document.body.append(lb);
  const img = $('img', lb);
  const cap = $('p', lb);
  const num = $('span', lb);
  let cur = 0;
  let opener = null;

  const show = (i) => {
    cur = (i + items.length) % items.length;
    img.src = base + items[cur].file;
    img.alt = items[cur].title;
    cap.innerHTML = `<b>${esc(items[cur].title)}</b> — ${esc(items[cur].text)}`;
    num.textContent = `${cur + 1} / ${items.length} · AI иллюстрация (Claude, SVG)`;
  };
  const open = (i, btn) => { opener = btn; show(i); lb.classList.add('open'); document.body.style.overflow = 'hidden'; $('.lb-close', lb).focus(); };
  const close = () => { lb.classList.remove('open'); document.body.style.overflow = ''; opener?.focus(); };

  grid.addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (b) open(Number(b.dataset.i), b); });
  $('.lb-close', lb).addEventListener('click', close);
  $('.lb-prev', lb).addEventListener('click', () => show(cur - 1));
  $('.lb-next', lb).addEventListener('click', () => show(cur + 1));
  lb.addEventListener('click', (e) => { if (e.target === lb) close(); });
  document.addEventListener('keydown', (e) => {
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(cur - 1);
    if (e.key === 'ArrowRight') show(cur + 1);
  });
  let x0 = null;
  lb.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) show(cur + (dx < 0 ? 1 : -1)); x0 = null; });
}
