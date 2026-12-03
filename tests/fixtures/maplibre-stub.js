/* ТЕК ТЕСТ ҮШІН: MapLibre GL JS API-ының минималды жалғаны (stub).
   Контейнерде CDN/WebGL тайлдары қолжетімсіз болғандықтан, GeoMap интерфейсінің логикасын
   (қабаттар, радар, болжам, карточка, камера) тексеру үшін қолданылады. Нақты рендеринг жасамайды. */
(function () {
  const log = (window.__ml = { calls: [], sources: {}, layers: {}, paint: {}, layout: {}, terrain: null, markers: [] });
  class Evented {
    constructor() { this._h = {}; }
    on(t, f) { (this._h[t] ||= []).push(f); return this; }
    once(t, f) { const w = (e) => { this.off(t, w); f(e); }; return this.on(t, w); }
    off(t, f) { this._h[t] = (this._h[t] || []).filter((x) => x !== f); return this; }
    fire(t, e = {}) { (this._h[t] || []).slice().forEach((f) => f(e)); }
  }
  class Map extends Evented {
    constructor(o) {
      super(); this.o = o; this.c = { center: o.center, zoom: o.zoom, pitch: o.pitch || 0, bearing: 0 };
      window.__mapInstance = this;
      this._style = { layers: [{ id: 'bg', type: 'background' }, { id: 'label', type: 'symbol' }], sources: { openmaptiles: { type: 'vector' } } };
      setTimeout(() => { this._loaded = true; this.fire('style.load'); this.fire('load'); }, 30);
    }
    addControl() { return this; }
    getStyle() { return this._style; }
    isStyleLoaded() { return !!this._loaded; }
    addSource(id, s) { log.sources[id] = s; const self = this; s.updateImage = (u) => { log.sources[id] = { ...s, ...u }; self.fire('sourcedata'); }; }
    getSource(id) { return log.sources[id]; }
    removeSource(id) { delete log.sources[id]; }
    addLayer(l) { log.layers[l.id] = l; log.layout[l.id] = { ...(l.layout || {}) }; log.paint[l.id] = { ...(l.paint || {}) }; }
    getLayer(id) { return log.layers[id]; }
    removeLayer(id) { delete log.layers[id]; }
    setPaintProperty(id, k, v) { (log.paint[id] ||= {})[k] = v; }
    setLayoutProperty(id, k, v) { (log.layout[id] ||= {})[k] = v; }
    setLight() {}
    setTerrain(t) { log.terrain = t; }
    getZoom() { return this.c.zoom; } getPitch() { return this.c.pitch; } getBearing() { return this.c.bearing; }
    _move(o, kind) { log.calls.push({ kind, ...o }); Object.assign(this.c, o.center ? { center: o.center } : {}, 'zoom' in o ? { zoom: o.zoom } : {}, 'pitch' in o ? { pitch: o.pitch } : {}, 'bearing' in o ? { bearing: o.bearing } : {}); this.fire('movestart'); this.fire('zoom'); this.fire('pitch'); this.fire('rotate'); setTimeout(() => this.fire('moveend'), 10); }
    flyTo(o) { this._move(o, 'flyTo'); } easeTo(o) { this._move(o, 'easeTo'); } jumpTo(o) { this._move(o, 'jumpTo'); }
    fitBounds(b, o) { this._move({ ...o, zoom: 4.2, center: [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2] }, 'fitBounds'); }
    unproject([x, y]) { return { lng: 46 + x / 15, lat: 55.6 - y / 40 }; }
    project([lng, lat]) { return { x: (lng - 46) * 15, y: (55.6 - lat) * 40 }; }
    setStyle() { setTimeout(() => this.fire('style.load'), 10); }
    remove() {}
  }
  class Marker { constructor(o) { this.el = o.element; log.markers.push(this); } setLngLat(p) { this.p = p; return this; } addTo(m) { const q = m.project(this.p); Object.assign(this.el.style, { position: 'absolute', left: `${300 + q.x}px`, top: `${q.y}px` }); m.o.container.appendChild(this.el); return this; } getElement() { return this.el; } remove() { this.el.remove(); } }
  class Ctl {}
  window.maplibregl = { Map, Marker, NavigationControl: Ctl, FullscreenControl: Ctl, ScaleControl: Ctl, version: 'stub' };
})();
