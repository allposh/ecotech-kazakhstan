/**
 * Барлық парақшаларға ортақ Header және Footer компоненті (Design System v2).
 * Шыны навигация, жылжымалы белсенді индикатор, hover-индикатор, белгішелердің
 * микроанимациялары, мобильді мәзір, жарық/қараңғы режим, айналдыру прогресі,
 * парақшалар арасындағы ауысу (View Transitions + резерв), «Жоғарыға» батырмасы.
 */
import { CONFIG } from '../config.js';
import { $, $$, esc, store, initReveal } from '../lib/dom.js';
import { svgIcon, refreshIcons } from '../lib/icons.js';
import { initMotion, initParallax } from '../lib/motion.js';

export const PAGES = [
  { href: 'index.html', label: 'Басты бет', icon: 'house', anim: 'house', page: 'home' },
  { href: 'monitoring.html', label: 'Мониторинг', icon: 'activity', anim: 'activity', page: 'monitoring' },
  { href: 'technologies.html', label: 'Жасыл технологиялар', icon: 'cpu', anim: 'cpu', page: 'technologies' },
  { href: 'assistant.html', label: 'AI көмекші', icon: 'bot', anim: 'bot', page: 'assistant' },
  { href: 'eco-lab.html', label: 'Эко-зертхана', icon: 'flask-conical', anim: 'flask', page: 'eco-lab' },
  { href: 'media.html', label: 'Мультимедиа', icon: 'clapperboard', anim: 'clapper', page: 'media' },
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
  const links = PAGES.map((p, i) => `<a href="${p.href}" data-anim="${p.anim}" style="--i:${i}"${p.href === active ? ' aria-current="page"' : ''}>${svgIcon(p.icon)}<span>${esc(p.label)}</span></a>`).join('');
  return `
  <a class="skip-link" href="#main">Негізгі мазмұнға өту</a>
  <div class="scroll-progress" aria-hidden="true"></div>
  <div class="page-curtain" aria-hidden="true"></div>
  <header class="site-header">
    <div class="container">
      <a class="brand" href="index.html" aria-label="${esc(CONFIG.site.name)} — басты бет">
        <img src="assets/img/ui/logo.svg" alt="" width="40" height="40">
        <span>${esc(CONFIG.site.name)}<small>Экология және цифрлық шешімдер</small></span>
      </a>
      <nav class="nav" id="site-nav" aria-label="Негізгі мәзір"><span class="nav-hover" aria-hidden="true"></span><span class="nav-pill" aria-hidden="true"></span>${links}</nav>
      <div class="header-actions">
        <button class="icon-btn" id="theme-toggle" type="button"></button>
        <button class="icon-btn menu-btn" id="menu-toggle" type="button" aria-controls="site-nav" aria-expanded="false" aria-label="Мәзірді ашу">${svgIcon('menu')}</button>
      </div>
    </div>
  </header>
  <div class="nav-backdrop" aria-hidden="true"></div>`;
}

const LEAF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10Z"/><path d="M2 21c0-3 1.9-5.4 5.1-6"/></svg>';

function footerHtml() {
  const c = CONFIG;
  const nav = PAGES.map((p) => `<li><a href="${p.href}">${esc(p.label)}</a></li>`).join('');
  return `
  <footer class="site-footer">
    <span class="footer-leaf" style="width:120px;left:6%;top:30%" aria-hidden="true">${LEAF}</span>
    <span class="footer-leaf" style="width:70px;left:46%;top:12%;animation-delay:-4s" aria-hidden="true">${LEAF}</span>
    <div class="container">
      <div class="footer-cta reveal">
        <div><h3>Таза ауа — ортақ жауапкершілік</h3><p>Өз қалаңыздың ауа сапасын тексеріп, көміртек ізіңізді есептеңіз.</p></div>
        <div class="btn-row"><a class="btn btn-light" href="monitoring.html">${svgIcon('activity')} Мониторинг</a><a class="btn btn-outline-light" href="eco-lab.html">${svgIcon('flask-conical')} Калькулятор</a></div>
      </div>
    </div>
    <div class="container footer-grid">
      <div class="footer-meta">
        <a class="brand" href="index.html"><img src="assets/img/ui/logo.svg" alt="" width="40" height="40"><span>${esc(c.site.name)}<small>Таза болашақ — ақылды технологиялардан басталады</small></span></a>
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
      <div><h4>Жоба</h4><ul>
        <li><a href="media.html#about">Жоба туралы</a></li>
        <li><a href="assistant.html#agent">AI-агент</a></li>
        <li><a href="assistant.html#ecobot">EcoBot</a></li>
        <li><a href="technologies.html#table">Салыстыру кестесі</a></li>
      </ul></div>
    </div>
    <div class="footer-wordmark" aria-hidden="true">EcoTech</div>
    <div class="footer-bottom"><div class="container">
      <span>© ${c.site.year} ${esc(c.site.name)}. Оқу жобасы · Тақырып №20.</span>
      <a href="#top" id="footer-top">${svgIcon('arrow-up')} Жоғарыға оралу</a>
    </div></div>
  </footer>
  <button class="to-top" id="to-top" type="button" aria-label="Жоғарыға оралу">${svgIcon('arrow-up')}</button>`;
}

/* ---------- Hero безендіру: аврора, тор, толқын ---------- */
const WAVE = '<svg class="wave" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true"><path fill="currentColor" d="M0 60C180 20 360 0 540 18s360 70 540 64 270-50 360-60v68H0Z"/><path fill="currentColor" opacity=".45" d="M0 74c220-30 420-38 640-16s420 40 800-6v38H0Z"/></svg>';
function decorateHeroes() {
  $$('.hero, .page-hero').forEach((h) => {
    if (!$('.aurora', h)) h.insertAdjacentHTML('afterbegin', '<div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="grid-overlay" aria-hidden="true"></div>');
    if (!h.nextElementSibling?.classList.contains('wave')) h.insertAdjacentHTML('afterend', WAVE);
  });
  initParallax($('.hero-art'));
}

/* ---------- Жылжымалы навигация индикаторы ---------- */
function initNavIndicator(nav) {
  const pill = $('.nav-pill', nav);
  const hover = $('.nav-hover', nav);
  const place = (el, a) => {
    if (!a) { el.style.width = '0'; return; }
    el.style.width = `${a.offsetWidth}px`;
    el.style.transform = `translateX(${a.offsetLeft}px)`;
  };
  const active = () => $('a[aria-current="page"]', nav);
  const sync = () => place(pill, active());
  sync();
  $$('a', nav).forEach((a) => {
    a.addEventListener('pointerenter', () => { if (a !== active()) { hover.classList.add('on'); place(hover, a); } else hover.classList.remove('on'); });
    a.addEventListener('focus', () => { if (a !== active()) { hover.classList.add('on'); place(hover, a); } });
  });
  nav.addEventListener('pointerleave', () => hover.classList.remove('on'));
  new ResizeObserver(sync).observe(nav);
  document.fonts?.ready.then(sync);
}

export function initLayout() {
  const active = currentPage();
  document.body.id = 'top';
  document.body.dataset.page = PAGES.find((p) => p.href === active)?.page || 'home';
  document.body.insertAdjacentHTML('afterbegin', headerHtml(active));
  document.body.insertAdjacentHTML('beforeend', footerHtml());

  applyTheme(getTheme());
  $('#theme-toggle').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    store.set('ecotech-theme', next);
    document.documentElement.classList.add('theme-anim');
    applyTheme(next);
    setTimeout(() => document.documentElement.classList.remove('theme-anim'), 500);
  });

  /* Мобильді мәзір */
  const nav = $('#site-nav');
  const menuBtn = $('#menu-toggle');
  const backdrop = $('.nav-backdrop');
  const setMenu = (open) => {
    nav.classList.toggle('open', open);
    backdrop.classList.toggle('show', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.innerHTML = svgIcon(open ? 'x' : 'menu');
    menuBtn.setAttribute('aria-label', open ? 'Мәзірді жабу' : 'Мәзірді ашу');
  };
  menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  backdrop.addEventListener('click', () => setMenu(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  $$('a', nav).forEach((a) => a.addEventListener('click', () => setMenu(false)));
  initNavIndicator(nav);

  /* Айналдыру: header күйі, прогресс, «Жоғарыға» */
  const header = $('.site-header');
  const toTop = $('#to-top');
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? Math.min(1, scrollY / max) : 0;
    document.documentElement.style.setProperty('--sp', p.toFixed(4));
    header.classList.toggle('scrolled', scrollY > 12);
    toTop.classList.toggle('show', scrollY > 600);
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  const goTop = (e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); $('.brand')?.focus({ preventScroll: true }); };
  toTop.addEventListener('click', goTop);
  $('#footer-top').addEventListener('click', goTop);

  /* Парақшалар арасындағы ауысу: браузер View Transitions қолдаса — CSS, әйтпесе «перде» анимациясы */
  const crossDocVT = 'PageRevealEvent' in window;
  $$('a[href$=".html"], a[href*=".html#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (crossDocVT || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
      const href = a.getAttribute('href');
      if (!href || href.startsWith('#')) return;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      e.preventDefault();
      document.body.classList.add('leaving');
      setTimeout(() => { location.href = href; }, 260);
    });
  });
  addEventListener('pageshow', () => document.body.classList.remove('leaving'));

  decorateHeroes();
  refreshIcons();
  initMotion();
  initReveal();
}
