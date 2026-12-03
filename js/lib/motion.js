/**
 * Motion v2 — жеңіл анимациялар модулі (кітапханасыз).
 * Stagger, сандар санағышы, 3D-қисайту, курсор жарығы, ripple,
 * hero параллаксы, айналдыру прогресі, ползунок толтыруы.
 * prefers-reduced-motion қосулы болса — анимациялар өшіріледі.
 */
export const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = () => window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;

/** data-stagger контейнерінің балаларына реттік индекс (--i) береді */
export function stagger(root = document) {
  root.querySelectorAll('[data-stagger]').forEach((box) => {
    [...box.children].forEach((el, i) => { el.style.setProperty('--i', i); if (!el.classList.contains('reveal')) el.classList.add('reveal'); });
  });
}

/** Санды мәтіннен оқу: «25,8» → 25.8, «≈603» → 603 */
function parseNum(text) {
  const m = String(text).replace(/\s/g, '').match(/-?\d+(?:[.,]\d+)?/);
  return m ? { value: parseFloat(m[0].replace(',', '.')), raw: m[0], decimals: (m[0].split(/[.,]/)[1] || '').length, comma: m[0].includes(',') } : null;
}

/**
 * Санағыш: элементтің нақты мәтіні DOM-да сақталады (экран оқу құралдары мен тесттер үшін),
 * ал анимация уақытша «елес» қабатта көрсетіледі.
 */
export function countUp(el, { duration = 1100 } = {}) {
  if (!el || reduced() || el.dataset.counted === '1') return;
  const text = el.textContent;
  const n = parseNum(text);
  if (!n || !Number.isFinite(n.value)) return;
  el.dataset.counted = '1';
  const ghost = document.createElement('span');
  ghost.className = 'count-ghost';
  ghost.setAttribute('aria-hidden', 'true');
  const real = document.createElement('span');
  real.className = 'count-real';
  while (el.firstChild) real.append(el.firstChild);
  el.append(real, ghost);
  el.style.position = el.style.position || 'relative';
  real.style.opacity = '0';
  ghost.style.cssText = 'position:absolute;inset:0;text-align:inherit;white-space:nowrap';
  const fmt = (v) => { const s = v.toFixed(n.decimals); return text.replace(n.raw, n.comma ? s.replace('.', ',') : s); };
  const t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / duration);
    const e = 1 - (1 - p) ** 4;
    ghost.textContent = fmt(n.value * e);
    if (p < 1) requestAnimationFrame(step);
    else { real.style.opacity = ''; ghost.remove(); while (real.firstChild) el.insertBefore(real.firstChild, real); real.remove(); }
  };
  requestAnimationFrame(step);
}

/** Экранға шыққанда санағышты іске қосу */
export function initCounters(root = document) {
  const els = [...root.querySelectorAll('[data-count]')];
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { countUp(e.target); io.unobserve(e.target); } }), { threshold: 0.5 });
  els.forEach((el) => io.observe(el));
}

/** Карточкалардағы курсор жарығы (--mx/--my) және 3D-қисайту (.tilt) */
export function initPointerFx(root = document) {
  if (!fine()) return;
  root.addEventListener('pointermove', (e) => {
    const card = e.target.closest?.('.card');
    if (!card) return;
    const r = card.getBoundingClientRect();
    const x = e.clientX - r.left; const y = e.clientY - r.top;
    card.style.setProperty('--mx', `${x}px`);
    card.style.setProperty('--my', `${y}px`);
    if (card.classList.contains('tilt') && !reduced()) {
      card.style.setProperty('--ry', `${((x / r.width) - 0.5) * 6}deg`);
      card.style.setProperty('--rx', `${(0.5 - (y / r.height)) * 6}deg`);
    }
  }, { passive: true });
  root.addEventListener('pointermove', (e) => {
    const b = e.target.closest?.('.btn');
    if (!b) return;
    const r = b.getBoundingClientRect();
    b.style.setProperty('--bx', `${e.clientX - r.left}px`);
    b.style.setProperty('--by', `${e.clientY - r.top}px`);
  }, { passive: true });
}

/** Батырмаларды басқандағы «толқын» (ripple) */
export function initRipple() {
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest?.('.btn, .chip, [role="tab"]');
    if (!b || reduced()) return;
    const r = b.getBoundingClientRect();
    const s = Math.max(r.width, r.height);
    const span = document.createElement('span');
    span.className = 'ripple';
    span.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    if (getComputedStyle(b).position === 'static') b.style.position = 'relative';
    b.style.overflow = 'hidden';
    b.append(span);
    setTimeout(() => span.remove(), 650);
  });
}

/** Hero иллюстрациясының параллаксы */
export function initParallax(el) {
  if (!el || !fine() || reduced()) return;
  const host = el.closest('section') || document;
  host.addEventListener('pointermove', (e) => {
    const x = e.clientX / innerWidth - 0.5; const y = e.clientY / innerHeight - 0.5;
    el.style.setProperty('--py', `${x * 10 - 4}deg`);
    el.style.setProperty('--px', `${-y * 8 + 2}deg`);
  }, { passive: true });
}

/** Ползунок толтыру түсі (--fill) */
export function initRanges(root = document) {
  const set = (r) => r.style.setProperty('--fill', `${((r.value - r.min) / (r.max - r.min)) * 100}%`);
  root.querySelectorAll('input[type="range"]').forEach((r) => { set(r); r.addEventListener('input', () => set(r)); });
  root.addEventListener('reset', () => setTimeout(() => root.querySelectorAll('input[type="range"]').forEach(set)), true);
}

export function initMotion() {
  stagger();
  initCounters();
  initPointerFx();
  initRipple();
  initRanges();
}
