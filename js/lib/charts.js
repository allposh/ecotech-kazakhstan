/**
 * Диаграммалар: негізгі кітапхана — Chart.js (CDN).
 * Chart.js жүктелмесе (мысалы, интернет шектеулі болса), осы модульдегі
 * жеңіл SVG-рендерер сол деректерді көрсетеді — диаграмма бос қалмайды.
 * Бірыңғай конфигурация: { type: 'bar'|'line', labels, datasets:[{label,data,color|colors}], yTitle, horizontal, refLines:[{value,label}] }
 */
import { esc, fmt } from './dom.js';

const registry = new WeakMap();

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function renderChart(box, cfg) {
  const prev = registry.get(box);
  if (prev?.chart) prev.chart.destroy();
  if (prev?.ro) prev.ro.disconnect();
  box.innerHTML = '';
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', cfg.ariaLabel || cfg.datasets.map((d) => d.label).join(', '));

  if (window.Chart) {
    const canvas = document.createElement('canvas');
    box.append(canvas);
    const ink = cssVar('--ink-2') || '#44564f';
    const grid = cssVar('--line') || '#dbe5df';
    const font = { family: 'Inter, Segoe UI, sans-serif' };
    const refPlugin = {
      id: 'refLines',
      afterDraw(chart) {
        if (!cfg.refLines?.length) return;
        const { ctx, chartArea: a } = chart;
        const scale = cfg.horizontal ? chart.scales.x : chart.scales.y;
        ctx.save();
        cfg.refLines.forEach((r) => {
          const p = scale.getPixelForValue(r.value);
          ctx.strokeStyle = r.color || '#dc2626';
          ctx.setLineDash([6, 4]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          if (cfg.horizontal) { ctx.moveTo(p, a.top); ctx.lineTo(p, a.bottom); } else { ctx.moveTo(a.left, p); ctx.lineTo(a.right, p); }
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = r.color || '#dc2626';
          ctx.font = '600 11px Inter, sans-serif';
          if (cfg.horizontal) ctx.fillText(r.label, p + 4, a.top + 12); else ctx.fillText(r.label, a.left + 6, p - 5);
        });
        ctx.restore();
      },
    };
    const chart = new window.Chart(canvas, {
      type: cfg.type,
      data: {
        labels: cfg.labels,
        datasets: cfg.datasets.map((d) => ({
          label: d.label,
          data: d.data,
          backgroundColor: d.colors || (cfg.type === 'line' ? `${d.color}22` : d.color),
          borderColor: d.colors || d.color,
          borderWidth: cfg.type === 'line' ? 2.5 : 0,
          borderRadius: 8,
          fill: cfg.type === 'line' && d.fill !== false,
          tension: 0.35,
          pointRadius: cfg.type === 'line' ? 0 : undefined,
          pointHoverRadius: 5,
          yAxisID: d.yAxisID,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: cfg.horizontal ? 'y' : 'x',
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: cfg.datasets.length > 1, labels: { color: ink, font, boxWidth: 12, usePointStyle: true } },
          tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${fmt(c.parsed[cfg.horizontal ? 'x' : 'y'])}${cfg.unit ? ' ' + cfg.unit : ''}` } },
        },
        scales: {
          x: { ticks: { color: ink, font, maxRotation: 0, autoSkip: true, maxTicksLimit: cfg.horizontal ? 8 : 12 }, grid: { color: cfg.horizontal ? grid : 'transparent' }, title: { display: !!(cfg.horizontal && cfg.yTitle), text: cfg.yTitle, color: ink } },
          y: { beginAtZero: true, ticks: { color: ink, font }, grid: { color: cfg.horizontal ? 'transparent' : grid }, title: { display: !!(!cfg.horizontal && cfg.yTitle), text: cfg.yTitle, color: ink, font } },
        },
      },
      plugins: [refPlugin],
    });
    registry.set(box, { chart });
    return { engine: 'chartjs' };
  }

  /* ---------- SVG резерві ---------- */
  const draw = () => {
    const W = box.clientWidth || 600;
    const H = box.clientHeight || 300;
    box.innerHTML = svgChart(cfg, W, H);
  };
  draw();
  const ro = new ResizeObserver(draw);
  ro.observe(box);
  registry.set(box, { ro });
  return { engine: 'svg' };
}

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

function svgChart(cfg, W, H) {
  const ink = cssVar('--ink-2') || '#44564f';
  const grid = cssVar('--line') || '#dbe5df';
  const narrow = W < 520;
  const legendH = cfg.datasets.length > 1 ? 24 : 0;
  const pad = { l: cfg.horizontal ? Math.min(120, W * 0.28) : 44, r: 16, t: 14 + legendH, b: cfg.horizontal ? 26 : 34 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const all = cfg.datasets.flatMap((d) => d.data).concat((cfg.refLines || []).map((r) => r.value)).filter((v) => typeof v === 'number');
  const max = niceMax(Math.max(...all, 1) * 1.05);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  let out = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="Inter, Segoe UI, sans-serif" font-size="11">`;

  if (legendH) {
    let x = pad.l;
    cfg.datasets.forEach((d) => {
      out += `<rect x="${x}" y="6" width="10" height="10" rx="3" fill="${d.color}"/><text x="${x + 14}" y="15" fill="${ink}">${esc(d.label)}</text>`;
      x += 24 + d.label.length * 6.4;
    });
  }

  const n = cfg.labels.length;
  if (cfg.horizontal) {
    ticks.forEach((t) => { const x = pad.l + (t / max) * iw; out += `<line x1="${x}" x2="${x}" y1="${pad.t}" y2="${pad.t + ih}" stroke="${grid}"/><text x="${x}" y="${H - 8}" text-anchor="middle" fill="${ink}">${fmt(t, 0)}</text>`; });
    const bh = ih / n;
    cfg.labels.forEach((lab, i) => {
      const y = pad.t + i * bh;
      const d = cfg.datasets[0];
      const v = d.data[i] ?? 0;
      const w = (v / max) * iw;
      const color = d.colors ? d.colors[i] : d.color;
      out += `<text x="${pad.l - 8}" y="${y + bh / 2 + 4}" text-anchor="end" fill="${ink}">${esc(lab)}</text>`;
      out += `<rect x="${pad.l}" y="${y + bh * 0.18}" width="${Math.max(w, 1)}" height="${bh * 0.64}" rx="6" fill="${color}"><title>${esc(lab)}: ${fmt(v)}</title></rect>`;
      if (!narrow || w > 40) out += `<text x="${pad.l + w + 6}" y="${y + bh / 2 + 4}" fill="${ink}" font-weight="700">${fmt(v)}</text>`;
    });
    (cfg.refLines || []).forEach((r) => { const x = pad.l + (r.value / max) * iw; out += `<line x1="${x}" x2="${x}" y1="${pad.t}" y2="${pad.t + ih}" stroke="${r.color || '#dc2626'}" stroke-dasharray="6 4"/><text x="${x + 4}" y="${pad.t + 10}" fill="${r.color || '#dc2626'}" font-weight="600">${esc(r.label)}</text>`; });
  } else {
    ticks.forEach((t) => { const y = pad.t + ih - (t / max) * ih; out += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}" stroke="${grid}"/><text x="${pad.l - 6}" y="${y + 4}" text-anchor="end" fill="${ink}">${fmt(t, 0)}</text>`; });
    const step = Math.ceil(n / (narrow ? 4 : 8));
    cfg.labels.forEach((lab, i) => {
      if (i % step) return;
      const x = cfg.type === 'line' ? pad.l + (i / Math.max(n - 1, 1)) * iw : pad.l + (i + 0.5) * (iw / n);
      out += `<text x="${x}" y="${H - 12}" text-anchor="middle" fill="${ink}">${esc(narrow ? String(lab).slice(0, 6) : lab)}</text>`;
    });
    cfg.datasets.forEach((d, di) => {
      if (cfg.type === 'line') {
        const pts = d.data.map((v, i) => `${pad.l + (i / Math.max(n - 1, 1)) * iw},${pad.t + ih - ((v ?? 0) / max) * ih}`);
        out += `<polygon points="${pad.l},${pad.t + ih} ${pts.join(' ')} ${pad.l + iw},${pad.t + ih}" fill="${d.color}" opacity=".12"/>`;
        out += `<polyline points="${pts.join(' ')}" fill="none" stroke="${d.color}" stroke-width="2.5" stroke-linejoin="round"/>`;
      } else {
        const groupW = iw / n;
        const bw = (groupW * 0.7) / cfg.datasets.length;
        d.data.forEach((v, i) => {
          const h = ((v ?? 0) / max) * ih;
          const x = pad.l + i * groupW + groupW * 0.15 + di * bw;
          const color = d.colors ? d.colors[i] : d.color;
          out += `<rect x="${x}" y="${pad.t + ih - h}" width="${bw - 2}" height="${h}" rx="5" fill="${color}"><title>${esc(cfg.labels[i])}: ${fmt(v)}</title></rect>`;
        });
      }
    });
    (cfg.refLines || []).forEach((r) => { const y = pad.t + ih - (r.value / max) * ih; out += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}" stroke="${r.color || '#dc2626'}" stroke-dasharray="6 4"/><text x="${pad.l + 6}" y="${y - 5}" fill="${r.color || '#dc2626'}" font-weight="600">${esc(r.label)}</text>`; });
  }
  out += '</svg>';
  return out;
}
