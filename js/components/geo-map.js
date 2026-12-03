/**
 * EcoTech GeoMap — Қазақстанның интерактивті 3D геоақпараттық картасы.
 *
 * Қозғалтқыш: MapLibre GL JS (WebGL, векторлық тайлдар).
 * Негіз: OpenFreeMap (OpenMapTiles схемасы, OpenStreetMap деректері) — кілтсіз.
 * 3D ғимараттар: OSM «building» қабатының нақты полигондары, биіктігі render_height /
 *   render_min_height өрістерінен (OpenMapTiles оларды height немесе building:levels тегінен есептейді;
 *   екеуі де жоқ болса — әдепкі шартты биіктік).
 * Рельеф: AWS Terrain Tiles (Terrarium кодтауы, Mapzen).
 * Радар: RainViewer (бақылау). Болжам/бұлт/температура/жел: Open-Meteo (модель).
 *
 * AqiMap интерфейсі сақталған: new GeoMap(el, { onSelect }), render(items, selectedId), focus(city).
 * MapLibre немесе WebGL жоқ болса, стиль жүктелмесе — схемалық SVG-картаға (AqiMap) ауысады.
 */
import { esc, fmt, store } from '../lib/dom.js';
import { aqiLevel } from '../lib/aqi.js';
import { svgIcon } from '../lib/icons.js';
import { AqiMap } from './map.js';
import { CITIES } from '../data/cities.js';
import { KZ_OUTLINE, KZ_BBOX } from '../data/kz-outline.js';
import {
  fetchRadarFrames, radarTileUrl, radarCoverageUrl, fetchGridForecast, fetchCityWeather, buildGrid, gridValues,
  idw, colorAt, SCALES, latToMercY, mercYToLat, windToUV, compass, weatherText, pointInPolygon, distanceToPolygon, RAINVIEWER,
} from '../lib/weather.js';

const STYLE = { light: 'https://tiles.openfreemap.org/styles/positron', dark: 'https://tiles.openfreemap.org/styles/dark' };
const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const KEY = 'ecotech-geomap-v1';
const LAYERS = [
  { id: 'aqi', label: 'AQI — ауа сапасы', icon: 'activity', sw: 'linear-gradient(90deg,#00e400,#ffd500,#ff7e00,#ff0000)' },
  { id: 'radar', label: 'Жауын — радар', icon: 'radar', sw: 'linear-gradient(90deg,#7dd3fc,#2563eb,#8b5cf6)' },
  { id: 'precip', label: 'Жауын болжамы', icon: 'cloud-rain', sw: 'linear-gradient(90deg,#7dd3fc,#2563eb,#8b5cf6,#ef4444)' },
  { id: 'clouds', label: 'Бұлттылық', icon: 'cloud', sw: 'linear-gradient(90deg,#e2e8f0,#94a3b8)' },
  { id: 'wind', label: 'Жел', icon: 'wind', sw: 'linear-gradient(90deg,#a7f3d0,#22d3ee)' },
  { id: 'temp', label: 'Температура', icon: 'thermometer', sw: 'linear-gradient(90deg,#3b82f6,#22d3ee,#10b981,#eab308,#dc2626)' },
  { id: 'buildings', label: '3D ғимараттар', icon: 'building-2', sw: 'linear-gradient(90deg,#0f766e,#67e8f9)' },
  { id: 'terrain', label: 'Рельеф', icon: 'mountain', sw: 'linear-gradient(90deg,#a3a3a3,#525252)' },
];
const GRID_KIND = { precip: 'precipitation', clouds: 'cloud_cover', temp: 'temperature_2m' };

export function geoSupported() {
  if (!window.maplibregl) return false;
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const isLowPower = () => (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (navigator.deviceMemory && navigator.deviceMemory <= 4) || matchMedia('(max-width: 640px)').matches;
const almatyTime = (unix) => new Date(unix * 1000).toLocaleString('ru-RU', { timeZone: 'Asia/Almaty', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export class GeoMap {
  constructor(el, { onSelect } = {}) {
    this.el = el;
    this.onSelect = onSelect;
    this.wrap = el.closest('.geo') || el.parentElement;
    this.items = [];
    this.selected = null;
    this.markers = new Map();
    const saved = store.get(KEY, {});
    this.state = {
      layers: { aqi: true, radar: true, precip: false, clouds: false, wind: false, temp: false, buildings: true, terrain: false, ...(saved.layers || {}) },
      opacity: saved.opacity ?? 0.75,
      lite: saved.lite ?? isLowPower(),
      mode3d: false,
      hour: 0,
      coverage: false,
    };
    if (this.state.lite) this.state.layers.terrain = false;
    this.radar = null; this.radarIdx = 0; this.radarTimer = null;
    this.forecast = null; this.grid = buildGrid();
    this.engine = 'maplibre';
    this.buildUi();
    this.initMap();
  }

  /* ================= Карта ================= */
  initMap() {
    const ml = window.maplibregl;
    this.theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    try {
      this.map = new ml.Map({
        container: this.el, style: STYLE[this.theme], center: [67.5, 48.2], zoom: 3.4, minZoom: 2.5, maxZoom: 18.5,
        pitch: 0, maxPitch: 72, attributionControl: { compact: true }, dragRotate: true, touchPitch: true, fadeDuration: this.state.lite ? 0 : 300,
      });
    } catch (e) { this.fallback(`Карта қозғалтқышы іске қосылмады: ${e.message}`); return; }
    const m = this.map;
    m.addControl(new ml.NavigationControl({ visualizePitch: true, showCompass: true, showZoom: true }), 'top-right');
    m.addControl(new ml.FullscreenControl({ container: this.wrap }), 'top-right');
    m.addControl(new ml.ScaleControl({ unit: 'metric', maxWidth: 110 }), 'bottom-right');
    this.loadTimer = setTimeout(() => { if (!this.loaded) this.fallback('Карта стилі 15 секунд ішінде жүктелмеді.'); }, 15000);
    m.on('style.load', () => this.addLayers());
    m.on('load', () => {
      this.loaded = true; clearTimeout(this.loadTimer);
      this.wrap.classList.add('geo-ready');
      this.fitKz(false);
      this.applyLayerVisibility();
      this.renderMarkers();
      this.whenVisible(() => this.loadActiveData());
    });
    m.on('error', (e) => {
      const msg = e?.error?.message || '';
      if (!this.loaded && /style|Failed to fetch|NetworkError/i.test(msg) && !/tile/i.test(msg)) this.fallback('Карта стилін жүктеу мүмкін болмады.');
    });
    m.on('zoom', () => this.onZoom());
    m.on('rotate', () => { this.$('.geo-bearing').textContent = `${Math.round((m.getBearing() + 360) % 360)}°`; });
    m.on('pitch', () => { this.$('.geo-pitch').textContent = `${Math.round(m.getPitch())}°`; });
    m.on('movestart', () => this.windClear());
    document.addEventListener('themechange', (ev) => {
      const t = ev.detail === 'dark' ? 'dark' : 'light';
      if (t !== this.theme && this.map) { this.theme = t; this.map.setStyle(STYLE[t], { diff: false }); }
    });
  }

  /** Схемалық SVG-картаға ауысу (AqiMap интерфейсі арқылы) */
  fallback(reason) {
    if (this.engine === 'svg') return;
    this.engine = 'svg';
    clearTimeout(this.loadTimer);
    this.stopRadar(); this.windStop();
    try { this.map?.remove(); } catch { /* бос */ }
    this.map = null;
    this.wrap.classList.add('geo-fallback');
    this.wrap.querySelectorAll('.geo-ui').forEach((n) => n.remove());
    this.el.innerHTML = '';
    this.svg = new AqiMap(this.el, { onSelect: this.onSelect });
    this.svg.render(this.items, this.selected);
    const note = document.createElement('p');
    note.className = 'small muted geo-note';
    note.textContent = `3D карта қолжетімсіз (${reason}) — схемалық карта көрсетілді. Ауа райы қабаттары интернет пен WebGL қажет етеді.`;
    this.wrap.after(note);
  }

  /** Ауыр деректерді карта экранға шыққанда ғана жүктеу (lazy) */
  whenVisible(fn) {
    if (!('IntersectionObserver' in window)) { fn(); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); } }, { rootMargin: '200px' });
    io.observe(this.wrap);
  }

  /** Сақталған күйде қосулы тұрған қабаттардың деректерін жүктеу */
  loadActiveData() {
    const L = this.state.layers;
    if (L.radar) this.loadRadar();
    const grid = ['precip', 'clouds', 'temp', 'wind'].filter((k) => L[k]);
    if (grid.length) {
      this.loadForecast().then(() => {
        if (!this.forecast) return;
        grid.forEach((k) => { if (k === 'wind') this.windStart(); else this.drawGridLayer(k); });
        this.applyLayerVisibility();
      });
    }
  }

  firstSymbol() { return this.map.getStyle().layers.find((l) => l.type === 'symbol')?.id; }
  vectorSource() { return Object.entries(this.map.getStyle().sources).find(([, s]) => s.type === 'vector')?.[0]; }

  /** Стиль жүктелген сайын (тақырып ауысқанда да) өз қабаттарымызды қайта қосу */
  addLayers() {
    const m = this.map;
    const before = this.firstSymbol();
    const dark = this.theme === 'dark';
    /* Рельеф */
    if (!m.getSource('eco-dem')) m.addSource('eco-dem', { type: 'raster-dem', tiles: [DEM], encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: 'Рельеф: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">AWS Terrain Tiles (Mapzen)</a>' });
    if (!m.getSource('eco-dem-hs')) m.addSource('eco-dem-hs', { type: 'raster-dem', tiles: [DEM], encoding: 'terrarium', tileSize: 256, maxzoom: 12 });
    if (!m.getLayer('eco-hillshade')) m.addLayer({ id: 'eco-hillshade', type: 'hillshade', source: 'eco-dem-hs', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': dark ? '#020a07' : '#3f554d', 'hillshade-highlight-color': dark ? '#1f4d42' : '#ffffff', 'hillshade-accent-color': dark ? '#0b3b2e' : '#94a3b8' } }, before);
    /* 3D ғимараттар — нақты OSM контурлары */
    const vs = this.vectorSource();
    if (vs && !m.getLayer('eco-buildings')) {
      m.addLayer({
        id: 'eco-buildings', type: 'fill-extrusion', source: vs, 'source-layer': 'building', minzoom: 13,
        filter: ['!=', ['get', 'hide_3d'], true],
        paint: {
          'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 6],
            ...(dark ? [0, '#16352c', 20, '#0f5f52', 60, '#0e9488', 150, '#22d3ee', 300, '#a5f3fc'] : [0, '#dfe9e4', 20, '#b8ddd0', 60, '#6ee7b7', 150, '#14b8a6', 300, '#0e7490'])],
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.6, ['coalesce', ['get', 'render_height'], 6]],
          'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.6, ['coalesce', ['get', 'render_min_height'], 0]],
          'fill-extrusion-opacity': 0.92,
          'fill-extrusion-vertical-gradient': true,
        },
      }, before);
    }
    try { m.setLight({ anchor: 'viewport', color: '#ffffff', intensity: dark ? 0.25 : 0.4, position: [1.4, 210, 35] }); } catch { /* ескі нұсқа */ }
    /* Радар мен болжам қабаттарын қалпына келтіру */
    if (this.radar) this.addRadarLayers();
    Object.keys(GRID_KIND).forEach((k) => { if (this.state.layers[k] && this.forecast) this.drawGridLayer(k); });
    if (this.loaded) this.applyLayerVisibility();
  }

  /* ================= UI ================= */
  $(sel) { return this.wrap.querySelector(sel); }

  buildUi() {
    const mobile = matchMedia('(max-width: 640px)').matches;
    const s = this.state;
    const toggles = LAYERS.map((l) => `
      <label class="geo-toggle" data-layer="${l.id}">
        <input type="checkbox" ${s.layers[l.id] ? 'checked' : ''} ${l.id === 'terrain' && s.lite ? 'disabled' : ''}>
        <span class="geo-sw" style="background:${l.sw}"></span>
        <span class="geo-tl">${esc(l.label)}</span>
        <span class="geo-switch" aria-hidden="true"></span>
      </label>`).join('');
    this.wrap.insertAdjacentHTML('beforeend', `
      <aside class="geo-ui geo-panel${mobile ? ' collapsed' : ''}" aria-label="Карта қабаттары">
        <header><b>${svgIcon('layers')} Қабаттар</b><button type="button" class="geo-ibtn" data-act="collapse" aria-label="Панельді жию/ашу" aria-expanded="${!mobile}">${svgIcon('chevron-down')}</button></header>
        <div class="geo-body">
          <div class="geo-seg" role="group" aria-label="Көрініс режимі">
            <button type="button" data-mode="2d" aria-pressed="true">2D</button><button type="button" data-mode="3d" aria-pressed="false">3D</button>
          </div>
          <div class="geo-toggles">${toggles}</div>
          <div class="geo-field"><label for="geo-opacity">Қабаттардың мөлдірлігі <output>${Math.round(s.opacity * 100)}%</output></label><input id="geo-opacity" type="range" min="10" max="100" value="${Math.round(s.opacity * 100)}"></div>
          <div class="geo-field geo-hour" hidden><label for="geo-hour">Болжам уақыты <output>—</output></label><input id="geo-hour" type="range" min="0" max="24" value="0"><div class="geo-hour-chips"><button type="button" data-h="0">Қазір</button><button type="button" data-h="3">+3 сағ</button><button type="button" data-h="6">+6</button><button type="button" data-h="12">+12</button><button type="button" data-h="24">+24</button></div></div>
          <label class="geo-lite"><input type="checkbox" ${s.lite ? 'checked' : ''}> Жеңіл режим (әлсіз құрылғыларға)</label>
          <p class="geo-status" role="status" aria-live="polite"></p>
        </div>
      </aside>
      <div class="geo-ui geo-tools" role="toolbar" aria-label="Камера">
        <button type="button" class="geo-ibtn" data-act="home" title="Бүкіл Қазақстан" aria-label="Бүкіл Қазақстанды көрсету">${svgIcon('maximize')}</button>
        <button type="button" class="geo-ibtn" data-act="tilt-up" title="Көлбеуді арттыру" aria-label="Камераны еңкейту">${svgIcon('chevron-up')}</button>
        <button type="button" class="geo-ibtn" data-act="tilt-down" title="Көлбеуді азайту" aria-label="Камераны тіктеу">${svgIcon('chevron-down')}</button>
        <button type="button" class="geo-ibtn" data-act="rotate" title="45° бұру" aria-label="Картаны 45 градусқа бұру">${svgIcon('refresh')}</button>
        <span class="geo-cam"><span title="Бұрылу">↻ <b class="geo-bearing">0°</b></span><span title="Көлбеу">∠ <b class="geo-pitch">0°</b></span></span>
      </div>
      <div class="geo-ui geo-radar" hidden>
        <button type="button" class="geo-ibtn geo-play" data-act="play" aria-label="Радар анимациясын ойнату">${svgIcon('play')}</button>
        <input type="range" class="geo-radar-range" min="0" max="0" value="0" aria-label="Радар кадры">
        <span class="geo-radar-time">—</span>
        <label class="geo-cov"><input type="checkbox"> Қамту аймағы</label>
        <a class="geo-credit" href="${RAINVIEWER.site}" target="_blank" rel="noopener">Weather data by RainViewer</a>
      </div>
      <div class="geo-ui geo-legend" aria-live="polite"></div>
      <section class="geo-ui geo-card" hidden aria-live="polite"></section>
      <canvas class="geo-ui geo-wind" aria-hidden="true"></canvas>`);

    this.wrap.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'collapse') { const p = this.$('.geo-panel'); const c = p.classList.toggle('collapsed'); e.target.closest('button').setAttribute('aria-expanded', String(!c)); }
      if (act === 'home') this.fitKz(true);
      if (act === 'tilt-up') this.map?.easeTo({ pitch: Math.min(72, this.map.getPitch() + 15), duration: 500 });
      if (act === 'tilt-down') this.map?.easeTo({ pitch: Math.max(0, this.map.getPitch() - 15), duration: 500 });
      if (act === 'rotate') this.map?.easeTo({ bearing: this.map.getBearing() + 45, duration: 700 });
      if (act === 'play') this.toggleRadarPlay();
      if (act === 'close-card') { this.$('.geo-card').hidden = true; }
      if (act === 'back') { this.$('.geo-card').hidden = true; this.fitKz(true); }
      const mode = e.target.closest('[data-mode]')?.dataset.mode;
      if (mode) this.setMode(mode === '3d');
      const h = e.target.closest('[data-h]')?.dataset.h;
      if (h !== undefined) { this.$('#geo-hour').value = h; this.setHour(Number(h)); }
    });
    this.$('.geo-toggles').addEventListener('change', (e) => {
      const id = e.target.closest('[data-layer]')?.dataset.layer;
      if (id) this.setLayer(id, e.target.checked);
    });
    this.$('#geo-opacity').addEventListener('input', (e) => { this.state.opacity = e.target.value / 100; e.target.previousElementSibling.querySelector('output').textContent = `${e.target.value}%`; this.applyOpacity(); this.save(); });
    let ht; this.$('#geo-hour').addEventListener('input', (e) => { clearTimeout(ht); ht = setTimeout(() => this.setHour(Number(e.target.value)), 120); });
    this.$('.geo-radar-range').addEventListener('input', (e) => { this.stopRadar(); this.showRadarFrame(Number(e.target.value)); });
    this.$('.geo-cov input').addEventListener('change', (e) => { this.state.coverage = e.target.checked; this.applyLayerVisibility(); });
    this.$('.geo-lite input').addEventListener('change', (e) => {
      this.state.lite = e.target.checked;
      const t = this.$('[data-layer="terrain"] input'); t.disabled = this.state.lite;
      if (this.state.lite) { t.checked = false; this.state.layers.terrain = false; }
      this.applyLayerVisibility(); this.save(); this.windRestart();
    });
  }

  save() { store.set(KEY, { layers: this.state.layers, opacity: this.state.opacity, lite: this.state.lite }); }
  status(msg, kind = '') { const p = this.$('.geo-status'); if (p) { p.textContent = msg; p.dataset.kind = kind; } }

  /* ================= Камера ================= */
  fitKz(animate) {
    if (!this.map) return;
    const pad = matchMedia('(max-width: 640px)').matches ? 20 : 60;
    this.map.fitBounds([[KZ_BBOX[0], KZ_BBOX[1]], [KZ_BBOX[2], KZ_BBOX[3]]], { padding: pad, pitch: this.state.mode3d ? 35 : 0, bearing: 0, duration: animate && !reduced() ? 1600 : 0 });
  }

  setMode(is3d) {
    this.state.mode3d = is3d;
    this.wrap.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.mode === '3d') === is3d)));
    if (!this.map) return;
    this.map.easeTo({ pitch: is3d ? 58 : 0, bearing: is3d ? -18 : 0, duration: reduced() ? 0 : 1200 });
    this.applyLayerVisibility();
  }

  focus(city) {
    if (this.engine === 'svg') return this.svg?.focus(city);
    if (!city || !this.map) return;
    this.selected = city.id;
    this.renderMarkers();
    this.state.mode3d = true;
    this.wrap.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === '3d')));
    const idx = CITIES.findIndex((c) => c.id === city.id);
    const opts = { center: [city.lon, city.lat], zoom: this.state.lite ? 13.8 : 14.8, pitch: 56, bearing: -30 + idx * 9, essential: true };
    if (reduced()) this.map.jumpTo(opts); else this.map.flyTo({ ...opts, duration: 3200, curve: 1.5 });
    this.map.once('moveend', () => this.applyLayerVisibility());
    this.openCard(city);
    return undefined;
  }

  onZoom() {
    const z = this.map.getZoom();
    this.wrap.classList.toggle('geo-city-zoom', z >= 11);
    const b = this.$('[data-layer="buildings"] .geo-tl');
    if (b) b.textContent = z >= 13 ? '3D ғимараттар' : '3D ғимараттар (z ≥ 13)';
  }

  /* ================= Маркерлер (AQI) ================= */
  render(items, selectedId) {
    this.items = items;
    if (selectedId) this.selected = selectedId;
    if (this.engine === 'svg') { this.svg?.render(items, selectedId); return; }
    this.renderMarkers();
    if (!this.$('.geo-card').hidden && this.cardCity) this.fillCardAir(this.cardCity);
  }

  renderMarkers() {
    if (!this.map || !window.maplibregl) return;
    this.items.forEach(({ city, aqi }) => {
      const lvl = aqiLevel(aqi);
      let mk = this.markers.get(city.id);
      if (!mk) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'geo-marker';
        el.dataset.city = city.id;
        el.addEventListener('click', (e) => { e.stopPropagation(); this.onSelect?.(city.id); });
        mk = new window.maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([city.lon, city.lat]).addTo(this.map);
        this.markers.set(city.id, mk);
      }
      const el = mk.getElement();
      el.style.setProperty('--aqi', lvl ? lvl.color : '#64748b');
      el.classList.toggle('dark-text', !!lvl?.dark);
      el.classList.toggle('selected', city.id === this.selected);
      el.setAttribute('aria-label', `${city.name}: AQI ${aqi ?? 'белгісіз'}${lvl ? `, ${lvl.name}` : ''}`);
      el.innerHTML = `<span class="gm-pin"><b>${aqi ?? '?'}</b></span><span class="gm-name">${esc(city.name)}</span>`;
      el.hidden = !this.state.layers.aqi;
    });
  }

  /* ================= Қабаттар ================= */
  setLayer(id, on) {
    this.state.layers[id] = on;
    this.save();
    if (id === 'radar' && on) this.loadRadar();
    if (GRID_KIND[id] || id === 'wind') {
      if (on) this.loadForecast().then(() => { if (this.forecast) { if (id === 'wind') this.windStart(); else this.drawGridLayer(id); this.applyLayerVisibility(); } });
      else if (id === 'wind') this.windStop();
    }
    if (id === 'buildings' && on && this.map && this.map.getZoom() < 13) this.status('3D ғимараттар қала масштабында (z ≥ 13) көрінеді — қаланы таңдаңыз.');
    if (id === 'terrain' && on && !this.state.mode3d) this.status('Рельеф 3D режимде көрінеді. 2D режимде көлеңкелі рельеф қосылды.');
    this.applyLayerVisibility();
    this.renderMarkers();
  }

  applyLayerVisibility() {
    const m = this.map;
    if (!m || !m.isStyleLoaded?.()) { this.renderLegend(); return; }
    const L = this.state.layers;
    const vis = (id, on) => { if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none'); };
    vis('eco-buildings', L.buildings);
    vis('eco-hillshade', L.terrain && !this.state.lite);
    try { m.setTerrain(L.terrain && this.state.mode3d && !this.state.lite ? { source: 'eco-dem', exaggeration: 1.35 } : null); } catch { /* рельеф қолдауы жоқ */ }
    Object.keys(GRID_KIND).forEach((k) => vis(`eco-${k}`, L[k]));
    if (this.radar) this.radar.frames.forEach((_, i) => vis(`eco-radar-${i}`, L.radar));
    vis('eco-radar-cov', L.radar && this.state.coverage);
    this.$('.geo-radar').hidden = !L.radar;
    this.$('.geo-hour').hidden = !(L.precip || L.clouds || L.temp || L.wind);
    this.applyOpacity();
    this.renderLegend();
    if (!L.radar) this.stopRadar();
  }

  applyOpacity() {
    const m = this.map; if (!m) return;
    const o = this.state.opacity;
    Object.keys(GRID_KIND).forEach((k) => { if (m.getLayer(`eco-${k}`)) m.setPaintProperty(`eco-${k}`, 'raster-opacity', k === 'clouds' ? Math.min(1, o + 0.1) : o); });
    if (this.radar) m.getLayer(`eco-radar-${this.radarIdx}`) && m.setPaintProperty(`eco-radar-${this.radarIdx}`, 'raster-opacity', o);
    if (m.getLayer('eco-radar-cov')) m.setPaintProperty('eco-radar-cov', 'raster-opacity', 0.35);
    const w = this.$('.geo-wind'); if (w) w.style.opacity = String(Math.max(0.35, o));
  }

  renderLegend() {
    const L = this.state.layers;
    const rows = [];
    const bar = (scale, ticks) => `<div class="gl-bar" style="background:linear-gradient(90deg,${SCALES[scale].stops.map(([, c]) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0.25, c[3] / 255)})`).join(',')})"></div><div class="gl-ticks">${ticks.map((t) => `<span>${t}</span>`).join('')}</div>`;
    if (L.aqi) rows.push(`<div class="gl-row"><b>AQI</b> <span class="small">US EPA · Open-Meteo/CAMS</span><div class="gl-bar" style="background:linear-gradient(90deg,#00e400,#ffd500,#ff7e00,#ff0000,#8f3f97,#7e0023)"></div><div class="gl-ticks"><span>0</span><span>100</span><span>200</span><span>300+</span></div></div>`);
    if (L.radar) rows.push(`<div class="gl-row"><b>Радар (бақылау)</b> <span class="small">RainViewer · ${this.radar ? almatyTime(this.radar.frames[this.radarIdx].time) : '…'}</span><div class="gl-bar" style="background:linear-gradient(90deg,#9ecae1,#4292c6,#2171b5,#6a51a3,#cb181d)"></div><div class="gl-ticks"><span>әлсіз</span><span>қатты</span></div></div>`);
    const fcTime = this.forecast ? `${almatyTime(this.forecast.times[this.state.hour])} · модель` : '…';
    if (L.precip) rows.push(`<div class="gl-row"><b>Жауын болжамы, мм/сағ</b> <span class="small">Open-Meteo · ${fcTime}</span>${bar('precipitation', ['0,1', '0,5', '2', '5', '10+'])}<div class="gl-snow"><i></i> қар</div></div>`);
    if (L.clouds) rows.push(`<div class="gl-row"><b>Бұлттылық, %</b> <span class="small">Open-Meteo · ${fcTime}</span>${bar('clouds', ['0', '50', '100'])}</div>`);
    if (L.temp) rows.push(`<div class="gl-row"><b>Температура, °C</b> <span class="small">Open-Meteo · ${fcTime}</span>${bar('temperature', ['−30', '0', '20', '40'])}</div>`);
    if (L.wind) rows.push(`<div class="gl-row"><b>Жел ағыны</b> <span class="small">Open-Meteo 10 м · ${fcTime}</span><div class="gl-ticks"><span>Бөлшектер жел бағытымен қозғалады; жылдамдық — ұзындығы</span></div></div>`);
    if (L.buildings) rows.push('<div class="gl-row"><b>3D ғимараттар</b> <span class="small">OSM контурлары; биіктік — height/building:levels, жоқ болса шартты</span></div>');
    this.$('.geo-legend').innerHTML = rows.join('') || '<div class="gl-row small">Қабаттар өшірулі</div>';
  }

  /* ================= Радар (RainViewer) ================= */
  async loadRadar() {
    if (this.radarLoading) return;
    this.radarLoading = true;
    this.$('.geo-radar-time').textContent = 'Жүктелуде…';
    try {
      const r = await fetchRadarFrames();
      if (this.radar && this.map) this.removeRadarLayers();
      this.radar = r;
      this.radarIdx = r.frames.length - 1;
      if (this.map?.isStyleLoaded()) this.addRadarLayers();
      const range = this.$('.geo-radar-range');
      range.max = String(r.frames.length - 1); range.value = String(this.radarIdx);
      this.showRadarFrame(this.radarIdx);
      this.status(`Радар: ${r.frames.length} кадр, соңғысы ${almatyTime(r.frames.at(-1).time)}. Қазақстанда радар қамтуы шектеулі болуы мүмкін — «Қамту аймағы» белгісін қосыңыз; радар жоқ жерде болжам қабатын қолданыңыз.`);
      clearInterval(this.radarRefresh);
      this.radarRefresh = setInterval(() => { if (this.state.layers.radar && !document.hidden) this.loadRadar(); }, 10 * 60000);
      if (!reduced() && !this.radarTimer) this.toggleRadarPlay();
    } catch (e) {
      this.$('.geo-radar-time').textContent = 'қолжетімсіз';
      this.status(`Радар деректері алынбады: ${e.message} Жалған радар көрсетілмейді.`, 'error');
    } finally { this.radarLoading = false; this.applyLayerVisibility(); }
  }

  addRadarLayers() {
    const m = this.map; const before = this.firstSymbol();
    this.radar.frames.forEach((f, i) => {
      if (!m.getSource(`eco-radar-${i}`)) m.addSource(`eco-radar-${i}`, { type: 'raster', tiles: [radarTileUrl(this.radar.host, f.path)], tileSize: 256, maxzoom: RAINVIEWER.maxZoom, attribution: '<a href="https://www.rainviewer.com" target="_blank" rel="noopener">Weather data by RainViewer</a>' });
      if (!m.getLayer(`eco-radar-${i}`)) m.addLayer({ id: `eco-radar-${i}`, type: 'raster', source: `eco-radar-${i}`, paint: { 'raster-opacity': i === this.radarIdx ? this.state.opacity : 0, 'raster-opacity-transition': { duration: reduced() ? 0 : 450 }, 'raster-fade-duration': 0 } }, before);
    });
    if (!m.getSource('eco-radar-cov')) m.addSource('eco-radar-cov', { type: 'raster', tiles: [radarCoverageUrl(this.radar.host)], tileSize: 256, maxzoom: RAINVIEWER.maxZoom });
    if (!m.getLayer('eco-radar-cov')) m.addLayer({ id: 'eco-radar-cov', type: 'raster', source: 'eco-radar-cov', layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.35 } }, before);
  }

  removeRadarLayers() {
    const m = this.map;
    this.radar?.frames.forEach((_, i) => { if (m.getLayer(`eco-radar-${i}`)) m.removeLayer(`eco-radar-${i}`); if (m.getSource(`eco-radar-${i}`)) m.removeSource(`eco-radar-${i}`); });
  }

  showRadarFrame(i) {
    if (!this.radar) return;
    const m = this.map;
    const prev = this.radarIdx;
    this.radarIdx = i;
    if (m) {
      if (m.getLayer(`eco-radar-${prev}`) && prev !== i) m.setPaintProperty(`eco-radar-${prev}`, 'raster-opacity', 0);
      if (m.getLayer(`eco-radar-${i}`)) m.setPaintProperty(`eco-radar-${i}`, 'raster-opacity', this.state.opacity);
    }
    this.$('.geo-radar-range').value = String(i);
    const f = this.radar.frames[i];
    const ago = Math.round((Date.now() / 1000 - f.time) / 60);
    this.$('.geo-radar-time').textContent = `${almatyTime(f.time)} · ${ago} мин бұрын`;
    this.renderLegend();
  }

  toggleRadarPlay() {
    if (this.radarTimer) { this.stopRadar(); return; }
    if (!this.radar) return;
    this.$('.geo-play').innerHTML = svgIcon('pause');
    this.$('.geo-play').setAttribute('aria-label', 'Радар анимациясын тоқтату');
    this.radarTimer = setInterval(() => {
      const n = this.radarIdx >= this.radar.frames.length - 1 ? 0 : this.radarIdx + 1;
      this.showRadarFrame(n);
    }, 700);
  }

  stopRadar() {
    clearInterval(this.radarTimer); this.radarTimer = null;
    const b = this.$('.geo-play'); if (b) { b.innerHTML = svgIcon('play'); b.setAttribute('aria-label', 'Радар анимациясын ойнату'); }
  }

  /* ================= Болжам торы (Open-Meteo) ================= */
  async loadForecast() {
    if (this.forecast && Date.now() - this.forecast.fetchedAt < 60 * 60000) return;
    if (this.fcPromise) return this.fcPromise;
    this.status('Болжам торы жүктелуде (Open-Meteo)…');
    this.fcPromise = fetchGridForecast(this.grid).then((fc) => {
      this.forecast = fc;
      this.windField = null;
      this.setHour(this.state.hour, true);
      this.status(`Болжам: ${fc.points.length} тор нүктесі, ${almatyTime(fc.times[0])} – ${almatyTime(fc.times.at(-1))} (Алматы уақыты). Бұл — модельдік болжам, бақылау емес.`);
    }).catch((e) => {
      this.status(`Болжам деректері алынбады: ${e.message} Жалған мәндер көрсетілмейді.`, 'error');
      ['precip', 'clouds', 'temp', 'wind'].forEach((k) => { this.state.layers[k] = false; const i = this.$(`[data-layer="${k}"] input`); if (i) i.checked = false; });
      this.windStop();
      this.applyLayerVisibility();
    }).finally(() => { this.fcPromise = null; });
    return this.fcPromise;
  }

  setHour(h, silent = false) {
    this.state.hour = h;
    const out = this.$('.geo-hour output');
    if (this.forecast) out.textContent = `${almatyTime(this.forecast.times[h])} (${h === 0 ? 'қазір' : `+${h} сағ`})`;
    if (!this.forecast) return;
    Object.keys(GRID_KIND).forEach((k) => { if (this.state.layers[k]) this.drawGridLayer(k); });
    this.windField = null;
    if (!silent) this.renderLegend(); else this.renderLegend();
  }

  /** Тор нүктелерінен IDW арқылы тегіс растр салып, картаға сурет-қабат ретінде қою */
  drawGridLayer(kind) {
    const m = this.map; if (!m || !this.forecast) return;
    const [W0, S, E, N] = KZ_BBOX;
    const yN = latToMercY(N); const yS = latToMercY(S);
    const w = this.state.lite ? 180 : 300;
    const h = Math.round(w * ((yS - yN) / ((E - W0) / 360)));
    const varName = GRID_KIND[kind];
    const pts = gridValues(this.forecast, varName, this.state.hour);
    const snow = kind === 'precip' ? gridValues(this.forecast, 'snowfall', this.state.hour).map((p) => ({ ...p, v: p.v > 0 ? 1 : 0 })) : null;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(w, h);
    for (let y = 0; y < h; y += 1) {
      const lat = mercYToLat(yN + ((y + 0.5) / h) * (yS - yN));
      for (let x = 0; x < w; x += 1) {
        const lon = W0 + ((x + 0.5) / w) * (E - W0);
        if (!pointInPolygon([lon, lat]) && distanceToPolygon([lon, lat]) > 0.35) continue;
        const v = idw(lon, lat, pts);
        let c;
        if (kind === 'precip') {
          const isSnow = v > 0.05 && idw(lon, lat, snow) > 0.5;
          c = isSnow ? snowColor(v) : colorAt('precipitation', v);
        } else c = colorAt(kind === 'clouds' ? 'clouds' : 'temperature', v);
        const o = (y * w + x) * 4;
        img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = c[3];
      }
    }
    ctx.putImageData(img, 0, 0);
    const url = cv.toDataURL('image/png');
    const coordinates = [[W0, N], [E, N], [E, S], [W0, S]];
    const id = `eco-${kind}`;
    const src = m.getSource(id);
    if (src) src.updateImage({ url, coordinates });
    else {
      m.addSource(id, { type: 'image', url, coordinates });
      m.addLayer({ id, type: 'raster', source: id, paint: { 'raster-opacity': this.state.opacity, 'raster-opacity-transition': { duration: 400 }, 'raster-resampling': 'linear', 'raster-fade-duration': 0 } }, this.firstSymbol());
    }
  }

  /* ================= Жел бөлшектері ================= */
  buildWindField() {
    const fc = this.forecast; if (!fc) return null;
    const sp = gridValues(fc, 'wind_speed_10m', this.state.hour);
    const dr = gridValues(fc, 'wind_direction_10m', this.state.hour);
    const uv = sp.map((p, i) => ({ lon: p.lon, lat: p.lat, ...windToUV(p.v ?? 0, dr[i].v ?? 0) }));
    const [W0, S, E, N] = KZ_BBOX; const nx = 64; const ny = 30;
    const U = new Float32Array(nx * ny); const V = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        const lon = W0 + (i / (nx - 1)) * (E - W0); const lat = S + (j / (ny - 1)) * (N - S);
        U[j * nx + i] = idw(lon, lat, uv.map((p) => ({ lon: p.lon, lat: p.lat, v: p.u })));
        V[j * nx + i] = idw(lon, lat, uv.map((p) => ({ lon: p.lon, lat: p.lat, v: p.v })));
      }
    }
    return { nx, ny, U, V, sample(lon, lat) {
      if (lon < W0 || lon > E || lat < S || lat > N) return null;
      const fx = ((lon - W0) / (E - W0)) * (nx - 1); const fy = ((lat - S) / (N - S)) * (ny - 1);
      const x0 = Math.floor(fx); const y0 = Math.floor(fy); const x1 = Math.min(nx - 1, x0 + 1); const y1 = Math.min(ny - 1, y0 + 1);
      const tx = fx - x0; const ty = fy - y0;
      const b = (A) => (A[y0 * nx + x0] * (1 - tx) + A[y0 * nx + x1] * tx) * (1 - ty) + (A[y1 * nx + x0] * (1 - tx) + A[y1 * nx + x1] * tx) * ty;
      return { u: b(U), v: b(V) };
    } };
  }

  windStart() {
    if (!this.map || !this.forecast) return;
    const cv = this.$('.geo-wind');
    const ctx = cv.getContext('2d');
    const resize = () => { const r = this.el.getBoundingClientRect(); const d = Math.min(2, devicePixelRatio || 1); cv.width = r.width * d; cv.height = r.height * d; cv.style.width = `${r.width}px`; cv.style.height = `${r.height}px`; ctx.setTransform(d, 0, 0, d, 0, 0); };
    resize();
    if (!this.windRO) { this.windRO = new ResizeObserver(resize); this.windRO.observe(this.el); }
    const n = this.state.lite ? 350 : 1100;
    const spawn = (p) => { const r = this.el.getBoundingClientRect(); p.x = Math.random() * r.width; p.y = Math.random() * r.height; p.age = Math.random() * 80; return p; };
    this.particles = Array.from({ length: n }, () => spawn({}));
    cv.hidden = false;
    cancelAnimationFrame(this.windRaf);
    const step = () => {
      if (!this.state.layers.wind || !this.map) return;
      if (!this.windField) this.windField = this.buildWindField();
      const f = this.windField; const r = this.el.getBoundingClientRect();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,0.09)';
      ctx.fillRect(0, 0, r.width, r.height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = this.theme === 'dark' ? 'rgba(167,243,208,0.85)' : 'rgba(8,80,70,0.75)';
      ctx.beginPath();
      for (const p of this.particles) {
        const ll = this.map.unproject([p.x, p.y]);
        const s = f?.sample(ll.lng, ll.lat);
        if (!s || p.age > 90) { spawn(p); p.age = 0; continue; }
        const k = 0.35;
        const nx = p.x + s.u * k; const ny = p.y - s.v * k;
        ctx.moveTo(p.x, p.y); ctx.lineTo(nx, ny);
        p.x = nx; p.y = ny; p.age += 1;
      }
      ctx.stroke();
      if (!reduced()) this.windRaf = requestAnimationFrame(step);
    };
    step();
  }

  windClear() { const cv = this.$('.geo-wind'); if (cv?.width) cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); }
  windStop() { cancelAnimationFrame(this.windRaf); this.windClear(); const cv = this.$('.geo-wind'); if (cv) cv.hidden = true; }
  windRestart() { if (this.state.layers.wind && this.forecast) { this.windStop(); this.windStart(); } }

  /* ================= Қала карточкасы ================= */
  openCard(city) {
    this.cardCity = city;
    const card = this.$('.geo-card');
    card.hidden = false;
    card.innerHTML = `
      <header><div><span class="small muted">Таңдалған қала</span><h3>${esc(city.name)}</h3></div>
        <button type="button" class="geo-ibtn" data-act="close-card" aria-label="Карточканы жабу">${svgIcon('x')}</button></header>
      <div class="gc-air"></div>
      <div class="gc-wx"><div class="skeleton" style="height:120px"></div></div>
      <button type="button" class="btn btn-ghost btn-sm" data-act="back">${svgIcon('maximize')} Қазақстанға оралу</button>`;
    card.classList.remove('gc-in'); void card.offsetWidth; card.classList.add('gc-in');
    this.fillCardAir(city);
    fetchCityWeather(city).then((w) => { if (this.cardCity?.id === city.id) this.fillCardWeather(w); })
      .catch((e) => { const box = card.querySelector('.gc-wx'); if (box) box.innerHTML = `<p class="small" style="color:var(--danger)">Ауа райы деректері алынбады: ${esc(e.message)}</p>`; });
  }

  fillCardAir(city) {
    const it = this.items.find((x) => x.city.id === city.id);
    const box = this.$('.geo-card .gc-air'); if (!box) return;
    if (!it || it.aqi === null || it.aqi === undefined) { box.innerHTML = '<p class="small muted">Ауа сапасы деректері қолжетімсіз.</p>'; return; }
    const lvl = aqiLevel(it.aqi);
    box.innerHTML = `
      <div class="gc-aqi" style="--aqi:${lvl.color}"><b>${it.aqi}</b><span>US AQI</span></div>
      <div><span class="aqi-badge ${lvl.dark ? 'dark-text' : ''}" style="--aqi:${lvl.color}">${esc(lvl.name)}</span>
        <div class="gc-pm"><span>PM2.5 <b>${fmt(it.pm25)}</b> мкг/м³</span><span>PM10 <b>${fmt(it.pm10)}</b> мкг/м³</span></div></div>`;
  }

  fillCardWeather(w) {
    const c = w.current; const h = w.hourly || {};
    const box = this.$('.geo-card .gc-wx'); if (!box) return;
    const prob = h.precipitation_probability?.[0];
    const temps = h.temperature_2m || []; const pr = h.precipitation || []; const pp = h.precipitation_probability || [];
    const tMin = Math.min(...temps); const tMax = Math.max(...temps);
    const pMax = Math.max(0.5, ...pr);
    const W = 260; const H = 70;
    const xs = (i) => 8 + (i / Math.max(1, temps.length - 1)) * (W - 16);
    const line = temps.map((t, i) => `${xs(i).toFixed(1)},${(H - 14 - ((t - tMin) / Math.max(1, tMax - tMin)) * (H - 30)).toFixed(1)}`).join(' ');
    const bars = pr.map((p, i) => `<rect x="${(xs(i) - 6).toFixed(1)}" y="${(H - 12 - (p / pMax) * (H - 30)).toFixed(1)}" width="12" height="${((p / pMax) * (H - 30)).toFixed(1)}" rx="3" fill="#38BDF8" opacity="${0.35 + (pp[i] || 0) / 160}"><title>${fmt(p)} мм · ${pp[i] ?? '—'}%</title></rect>`).join('');
    const hours = (h.time || []).map((t, i) => (i % 3 === 0 ? `<text x="${xs(i).toFixed(1)}" y="${H}" text-anchor="middle">${String(t).slice(11, 13)}</text>` : '')).join('');
    box.innerHTML = `
      <div class="gc-grid">
        <div><i>${svgIcon('thermometer')}</i><span>Температура</span><b>${fmt(c.temperature_2m)} °C</b></div>
        <div><i>${svgIcon('droplets')}</i><span>Ылғалдылық</span><b>${fmt(c.relative_humidity_2m, 0)}%</b></div>
        <div><i class="gc-arrow" style="--dir:${(c.wind_direction_10m ?? 0) + 180}deg">↑</i><span>Жел</span><b>${fmt(c.wind_speed_10m)} км/сағ ${c.wind_direction_10m !== undefined ? compass(c.wind_direction_10m) : ''}</b></div>
        <div><i>${svgIcon('cloud-rain')}</i><span>Жауын қазір</span><b>${fmt(c.precipitation)} мм</b></div>
        <div><i>${svgIcon('umbrella')}</i><span>Ықтималдық</span><b>${prob ?? '—'}%</b></div>
        <div><i>${svgIcon('cloud')}</i><span>Жағдай</span><b>${esc(weatherText(c.weather_code))}</b></div>
      </div>
      <div class="gc-spark"><span class="small muted">Келесі 12 сағат: температура (сызық) және жауын, мм (бағандар)</span>
        <svg viewBox="0 0 ${W} ${H + 4}" role="img" aria-label="12 сағаттық болжам">${bars}<polyline points="${line}" fill="none" stroke="#F59E0B" stroke-width="2.2" stroke-linejoin="round"/>${hours}</svg>
        <span class="small muted">${fmt(tMin)}…${fmt(tMax)} °C · Open-Meteo болжамы (модель), ${esc(String(c.time).replace('T', ' '))} ${esc(w.timezone_abbreviation || '')}</span></div>`;
  }
}

function snowColor(v) {
  const t = Math.min(1, v / 5);
  return [Math.round(224 - 30 * t), Math.round(242 - 120 * t), Math.round(254 - 30 * t), Math.round(120 + 110 * t)];
}
