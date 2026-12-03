/**
 * Барлық парақшаларға ортақ Header және Footer компоненті.
 * Мәзір, белсенді парақшаны ерекшелеу, мобильді мәзір,
 * жарық/қараңғы режим және «Жоғарыға» батырмасы осында.
 */
import { CONFIG } from '../config.js';
import { $, $$, esc, store, initReveal } from '../lib/dom.js';
import { svgIcon, refreshIcons } from '../lib/icons.js';

export const PAGES = [
  { href: 'index.html', label: 'Басты бет' },
  { href: 'monitoring.html', label: 'Мониторинг' },
  { href: 'technologies.html', label: 'Жасыл технологиялар' },
  { href: 'assistant.html', label: 'AI көмекші' },
  { href: 'eco-lab.html', label: 'Эко-зертхана' },
  { href: 'media.html', label: 'Мультимедиа' },
];

function currentPage() {
  const file = location.pathname.split('/').pop() || 'index.html';
  return file === '' ? 'index.html' : file;
}

/* ---------- Тақырып режимі ---------- */
function getTheme() {
  const saved = store.get('ecotech-theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const btn = $('#theme-toggle');
  if (btn) {
    btn.innerHTML = svgIcon(theme === 'dark' ? 'sun' : 'moon');
    btn.setAttribute('aria-label', theme === 'dark' ? 'Жарық режимге ауысу' : 'Қараңғы режимге ауысу');
    btn.title = btn.getAttribute('aria-label');
  }
  document.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
}

function headerHtml(active) {
  const links = PAGES.map((p) => `<a href="${p.href}"${p.href === active ? ' aria-current="page"' : ''}>${esc(p.label)}</a>`).join('');
  return `
  <a class="skip-link" href="#main">Негізгі мазмұнға өту</a>
  <header class="site-header">
    <div class="container">
      <a class="brand" href="index.html" aria-label="${esc(CONFIG.site.name)} — басты бет">
        <img src="assets/img/ui/logo.svg" alt="" width="38" height="38">
        <span>${esc(CONFIG.site.name)}<small>Экология және цифрлық шешімдер</small></span>
      </a>
      <nav class="nav" id="site-nav" aria-label="Негізгі мәзір">${links}</nav>
      <div class="header-actions">
        <button class="icon-btn" id="theme-toggle" type="button"></button>
        <button class="icon-btn menu-btn" id="menu-toggle" type="button" aria-controls="site-nav" aria-expanded="false" aria-label="Мәзірді ашу">${svgIcon('menu')}</button>
      </div>
    </div>
  </header>`;
}

function footerHtml() {
  const c = CONFIG;
  const nav = PAGES.map((p) => `<li><a href="${p.href}">${esc(p.label)}</a></li>`).join('');
  return `
  <footer class="site-footer">
    <div class="container">
      <div class="footer-meta">
        <a class="brand" href="index.html"><img src="assets/img/ui/logo.svg" alt="" width="38" height="38"><span>${esc(c.site.name)}<small>Таза болашақ — ақылды технологиялардан басталады</small></span></a>
        <dl>
          <dt>Авторлар:</dt><dd data-config="authors">${esc(c.authors.join(', '))}</dd>
          <dt>Пән:</dt><dd>${esc(c.discipline)}</dd>
          <dt>Оқу орны:</dt><dd>${esc(c.university)}</dd>
          <dt>Мектеп:</dt><dd>${esc(c.school)}</dd>
          <dt>Мамандық:</dt><dd>${esc(c.specialty)}</dd>
          <dt>Курс:</dt><dd>${esc(c.course)}</dd>
        </dl>
      </div>
      <div><h4>Бөлімдер</h4><ul>${nav}</ul></div>
      <div><h4>Деректер көздері</h4><ul>
        <li><a href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noopener">Open-Meteo Air Quality API (CAMS)</a></li>
        <li><a href="https://www.airnow.gov/aqi/aqi-basics/" target="_blank" rel="noopener">US EPA — AQI шкаласы</a></li>
        <li><a href="https://stat.gov.kz" target="_blank" rel="noopener">ҚР Ұлттық статистика бюросы</a></li>
        <li><a href="media.html#sources">Барлық дереккөздер тізімі</a></li>
      </ul></div>
    </div>
    <div class="footer-bottom"><div class="container">
      <span>© ${c.site.year} ${esc(c.site.name)}. Оқу жобасы.</span>
      <a href="#top" id="footer-top">Жоғарыға оралу ↑</a>
    </div></div>
  </footer>
  <button class="to-top" id="to-top" type="button" aria-label="Жоғарыға оралу">${svgIcon('arrow-up')}</button>`;
}

export function initLayout() {
  const active = currentPage();
  document.body.id = 'top';
  document.body.insertAdjacentHTML('afterbegin', headerHtml(active));
  document.body.insertAdjacentHTML('beforeend', footerHtml());

  applyTheme(getTheme());
  $('#theme-toggle').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    store.set('ecotech-theme', next);
    applyTheme(next);
  });

  /* Мобильді мәзір */
  const nav = $('#site-nav');
  const menuBtn = $('#menu-toggle');
  const closeMenu = () => { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); menuBtn.innerHTML = svgIcon('menu'); menuBtn.setAttribute('aria-label', 'Мәзірді ашу'); };
  menuBtn.addEventListener('click', () => {
    const open = !nav.classList.contains('open');
    nav.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.innerHTML = svgIcon(open ? 'x' : 'menu');
    menuBtn.setAttribute('aria-label', open ? 'Мәзірді жабу' : 'Мәзірді ашу');
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  $$('a', nav).forEach((a) => a.addEventListener('click', closeMenu));

  /* Жоғарыға оралу */
  const toTop = $('#to-top');
  const goTop = (e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); $('.brand')?.focus({ preventScroll: true }); };
  toTop.addEventListener('click', goTop);
  $('#footer-top').addEventListener('click', goTop);
  addEventListener('scroll', () => toTop.classList.toggle('show', scrollY > 600), { passive: true });

  /* Парақшалар арасындағы біркелкі ауысу анимациясы */
  $$('a[href$=".html"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
      const href = a.getAttribute('href');
      if (!href || href.startsWith('#')) return;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      e.preventDefault();
      document.body.classList.add('leaving');
      setTimeout(() => { location.href = href; }, 180);
    });
  });
  addEventListener('pageshow', () => document.body.classList.remove('leaving'));

  refreshIcons();
  initReveal();
}
