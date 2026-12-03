/**
 * Қазақстанның интерактивті картасы.
 * Негізгі қозғалтқыш — Leaflet.js + OpenStreetMap/CARTO тайлдары.
 * Leaflet жүктелмесе — қалалар нақты координаталары бойынша орналасқан
 * схемалық SVG-карта (шекарасы жеңілдетілген) көрсетіледі.
 */
import { esc, fmt } from '../lib/dom.js';
import { aqiLevel } from '../lib/aqi.js';

/* ҚР шекарасының жеңілдетілген контуры (бойлық, ендік) — тек схемалық көрсету үшін */
const KZ_OUTLINE = [[46.5, 48.4], [47.2, 49.9], [48.6, 50.6], [50.8, 51.6], [52.5, 51.5], [55.0, 50.9], [57.5, 51.1], [59.5, 50.6], [61.4, 50.8], [61.6, 52.0], [60.0, 52.6], [61.0, 53.6], [62.5, 54.0], [65.2, 54.6], [68.2, 55.4], [70.8, 55.3], [73.4, 54.0], [76.5, 54.2], [77.9, 53.3], [80.1, 51.0], [81.4, 50.8], [83.5, 51.0], [85.0, 50.0], [87.3, 49.2], [85.6, 47.1], [83.0, 47.2], [82.3, 45.5], [79.9, 44.9], [80.3, 42.9], [79.0, 42.8], [76.9, 43.0], [74.8, 43.2], [73.5, 42.5], [71.0, 42.3], [70.0, 41.5], [68.3, 40.7], [66.6, 41.2], [66.0, 42.9], [64.0, 43.6], [62.0, 43.5], [58.5, 45.6], [56.0, 45.0], [56.0, 41.3], [54.8, 41.2], [52.8, 42.0], [52.6, 42.9], [51.3, 43.2], [50.8, 44.5], [51.3, 45.3], [53.0, 45.3], [53.0, 46.8], [51.2, 47.1], [49.2, 46.4], [48.6, 46.8], [48.5, 47.9], [46.5, 48.4]];

export class AqiMap {
  constructor(el, { onSelect } = {}) {
    this.el = el;
    this.onSelect = onSelect;
    this.markers = new Map();
    this.engine = window.L ? 'leaflet' : 'svg';
    this.items = [];
    if (this.engine === 'leaflet') this.initLeaflet();
  }

  initLeaflet() {
    const L = window.L;
    this.map = L.map(this.el, { scrollWheelZoom: false, zoomControl: true, attributionControl: true }).setView([48.2, 67.5], 4);
    /* Leaflet-тің әдепкі префиксін (жалау белгісімен) қарапайым мәтінмен ауыстыру */
    this.map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    this.setTiles();
    setTimeout(() => this.map.invalidateSize(), 200);
  }

  /**
   * Негізгі тайлдар — 2ГИС картасы (Қазақстан қалалары қазақ/орыс атауларымен).
   * 2ГИС тайлдары жүктелмесе, автоматты түрде OpenStreetMap-ке ауысады.
   * Қараңғы режимде карта CSS сүзгісімен күңгірттеледі (design-v2.css).
   */
  setTiles(provider = this.provider || '2gis') {
    if (this.engine !== 'leaflet') { this.render(this.items, this.selected); return; }
    const L = window.L;
    this.provider = provider;
    if (this.tiles) this.map.removeLayer(this.tiles);
    const P = {
      '2gis': ['https://tile{s}.maps.2gis.com/tiles?x={x}&y={y}&z={z}&v=1', { subdomains: '0123', maxZoom: 18, attribution: '&copy; <a href="https://2gis.kz" target="_blank" rel="noopener">2ГИС</a>' }],
      osm: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }],
    };
    const [url, opts] = P[provider];
    this.tiles = L.tileLayer(url, opts).addTo(this.map);
    let errors = 0;
    this.tiles.on('tileerror', () => { errors += 1; if (errors === 3 && provider === '2gis') this.setTiles('osm'); });
  }

  /** items: [{ city, aqi|null, pm25|null }] */
  render(items, selectedId) {
    this.items = items;
    this.selected = selectedId;
    if (this.engine === 'leaflet') return this.renderLeaflet(items, selectedId);
    return this.renderSvg(items, selectedId);
  }

  renderLeaflet(items, selectedId) {
    const L = window.L;
    this.markers.forEach((m) => m.remove());
    this.markers.clear();
    items.forEach(({ city, aqi, pm25 }) => {
      const lvl = aqiLevel(aqi);
      const color = lvl ? lvl.color : '#64748b';
      const txt = lvl?.dark ? '#1f2937' : '#fff';
      const size = city.id === selectedId ? 44 : 34;
      const icon = L.divIcon({
        className: '',
        html: `<div class="map-marker" style="background:${color};color:${txt};width:${size}px;height:${size}px">${aqi ?? '?'}</div>`,
        iconSize: [size, size], iconAnchor: [size / 2, size / 2],
      });
      const m = L.marker([city.lat, city.lon], { icon, title: city.name, keyboard: true }).addTo(this.map);
      m.bindPopup(`<b>${esc(city.name)}</b><br>AQI: ${aqi ?? 'қолжетімсіз'}${lvl ? ` — ${esc(lvl.name)}` : ''}<br>PM2.5: ${pm25 != null ? fmt(pm25) + ' мкг/м³' : '—'}`);
      m.on('click', () => this.onSelect?.(city.id));
      this.markers.set(city.id, m);
    });
  }

  renderSvg(items, selectedId) {
    const W = 800; const H = 440;
    const lon0 = 45.5; const lon1 = 88; const lat0 = 40; const lat1 = 56;
    const px = (lon) => ((lon - lon0) / (lon1 - lon0)) * W;
    const py = (lat) => H - ((lat - lat0) / (lat1 - lat0)) * H;
    const path = KZ_OUTLINE.map(([lo, la], i) => `${i ? 'L' : 'M'}${px(lo).toFixed(1)} ${py(la).toFixed(1)}`).join(' ') + 'Z';
    const dots = items.map(({ city, aqi }) => {
      const lvl = aqiLevel(aqi);
      const color = lvl ? lvl.color : '#64748b';
      const r = city.id === selectedId ? 20 : 15;
      const x = px(city.lon); const y = py(city.lat);
      return `<g class="svg-city" tabindex="0" role="button" data-id="${city.id}" aria-label="${esc(city.name)}, AQI ${aqi ?? 'белгісіз'}" style="cursor:pointer">
        <circle cx="${x}" cy="${y}" r="${r}" fill="${color}" stroke="#fff" stroke-width="3"/>
        <text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" font-weight="800" fill="${lvl?.dark ? '#1f2937' : '#fff'}">${aqi ?? '?'}</text>
        <text x="${x}" y="${y + r + 14}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--ink)">${esc(city.name)}</text></g>`;
    }).join('');
    this.el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="Inter, sans-serif">
      <path d="${path}" fill="color-mix(in srgb, var(--brand) 12%, var(--surface))" stroke="var(--brand)" stroke-width="2" stroke-linejoin="round"/>
      ${dots}
      <text x="12" y="${H - 12}" font-size="11" fill="var(--ink-2)">Схемалық карта (Leaflet жүктелмеді — офлайн режим). Шекара жеңілдетілген.</text></svg>`;
    this.el.querySelectorAll('.svg-city').forEach((g) => {
      const pick = () => this.onSelect?.(g.dataset.id);
      g.addEventListener('click', pick);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    });
  }

  focus(city) {
    if (this.engine === 'leaflet' && city) this.map.flyTo([city.lat, city.lon], 6, { duration: 0.8 });
  }
}
