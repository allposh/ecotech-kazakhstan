/**
 * Экологиялық із (көміртек ізі) калькуляторы — жылдық шамамен бағалау, т CO₂-экв.
 * Коэффициенттер дереккөздерімен FACTORS объектісінде. «estimate» белгісі бар мәндер — шартты бағалау.
 */
import { $, $$, fmt, store } from '../lib/dom.js';

export const FACTORS = {
  car: { petrol: 0.163, diesel: 0.173, hybrid: 0.128, lpg: 0.199, ev: 0.18 * 0.603, none: 0 }, // кг CO₂-экв/км
  bus: 0.108,          // кг/жолаушы-км
  flightPerHour: 800 * 0.117, // ≈ 800 км/сағ × 0,117 кг/жолаушы-км
  grid: 0.603,         // кг CO₂-экв/кВт·сағ (ҚР желісі)
  heating: { central: 2.0, gas: 1.6, coal: 4.5, heatpump: 0.7, none: 0 }, // т/үй шаруашылығы/жыл — шартты бағалау
  diet: { high: 7.19, medium: 5.63, low: 4.67, veg: 3.81, vegan: 2.89 }, // кг/күн
  consumption: { high: 1.5, medium: 1.0, low: 0.6 }, // т/жыл — шартты бағалау
  waste: { sorted: 0.1, unsorted: 0.25 }, // т/жыл — шартты бағалау
};

export function compute(v) {
  const transport = ((v.carKm * 52 * FACTORS.car[v.carType]) + (v.busKm * 52 * FACTORS.bus) + (v.flightHours * FACTORS.flightPerHour)) / 1000;
  const energy = (v.kwh * 12 * FACTORS.grid) / 1000 / Math.max(1, v.people) + FACTORS.heating[v.heating] / Math.max(1, v.people);
  const food = (FACTORS.diet[v.diet] * 365) / 1000;
  const goods = FACTORS.consumption[v.consumption] + (v.sorts ? FACTORS.waste.sorted : FACTORS.waste.unsorted);
  const total = transport + energy + food + goods;
  return { transport, energy, food, goods, total };
}

const TIPS = {
  transport: 'Ең үлкен үлес — көлік. Қысқа сапарларды жаяу немесе велосипедпен жүріп, қоғамдық көлікті жиірек пайдаланыңыз; ұшақпен ұшуды азайтыңыз.',
  energy: 'Ең үлкен үлес — энергия. LED шамдар, құрылғыларды толық өшіру және үйді жылу оқшаулау тиімді. Қазақстан желісінде әр кВт·сағ ≈ 0,6 кг CO₂ береді.',
  food: 'Ең үлкен үлес — тамақтану. Аптасына бірнеше күн етсіз мәзір мен жергілікті маусымдық өнімдер ізді айтарлықтай азайтады.',
  goods: 'Ең үлкен үлес — тұтыну. Аз сатып алу, жөндеу, екінші қолдан алу және қалдықтарды сұрыптау көмектеседі.',
};

export function initCalculator(root) {
  const form = $('#calc-form', root);
  const saved = store.get('ecotech-calc', null);
  if (saved) Object.entries(saved).forEach(([k, val]) => { const el = form.elements[k]; if (el) { if (el.type === 'checkbox') el.checked = val; else el.value = val; } });

  function read() {
    const f = form.elements;
    const num = (el, min, max) => Math.min(max, Math.max(min, Number(el.value) || 0));
    return {
      carKm: num(f.carKm, 0, 3000), carType: f.carType.value, busKm: num(f.busKm, 0, 2000), flightHours: num(f.flightHours, 0, 300),
      kwh: num(f.kwh, 0, 3000), people: num(f.people, 1, 15), heating: f.heating.value,
      diet: f.diet.value, consumption: f.consumption.value, sorts: f.sorts.checked,
    };
  }

  function update() {
    const v = read();
    $$('output[data-for]', form).forEach((o) => { o.textContent = form.elements[o.dataset.for].value; });
    const r = compute(v);
    store.set('ecotech-calc', v);
    const totalEl = $('#calc-total', root);
    const newTotal = fmt(r.total, 1);
    if (totalEl.textContent !== newTotal) { totalEl.textContent = newTotal; totalEl.classList.remove('bump'); void totalEl.offsetWidth; totalEl.classList.add('bump'); }
    const parts = [['transport', 'Көлік', r.transport, '#38BDF8'], ['energy', 'Энергия', r.energy, '#F59E0B'], ['food', 'Тамақ', r.food, '#10B981'], ['goods', 'Тұтыну', r.goods, '#8B5CF6']];
    const donut = $('#calc-donut', root);
    if (donut && r.total > 0) { const pc = (x) => ((x / r.total) * 100).toFixed(1); donut.style.setProperty('--a', pc(r.transport)); donut.style.setProperty('--b', pc(r.energy)); donut.style.setProperty('--c', pc(r.food)); }
    const max = Math.max(...parts.map((p) => p[2]), 0.01);
    $('#calc-split', root).innerHTML = parts.map(([, label, val, color]) => `<div class="split-row" style="--sc:${color}"><span>${label}</span><div class="bar-mini"><i style="width:${(val / max) * 100}%"></i></div><span>${fmt(val, 2)} т</span></div>`).join('');
    const top = parts.reduce((a, b) => (b[2] > a[2] ? b : a));
    $('#calc-tip', root).textContent = TIPS[top[0]];
    const world = 4.7;
    $('#calc-compare', root).innerHTML = r.total <= 2.5
      ? 'Сіздің бағаланған ізіңіз төмен — керемет! 🌱'
      : r.total <= world ? `Сіздің ізіңіз шамамен әлемдік жан басына шаққандағы CO₂ деңгейіне (≈ ${world} т) жақын немесе одан төмен.`
        : `Сіздің ізіңіз әлемдік жан басына шаққандағы CO₂ деңгейінен (≈ ${world} т) шамамен ${fmt(r.total / world, 1)} есе жоғары.`;
  }

  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('submit', (e) => e.preventDefault());
  $('#calc-reset', root).addEventListener('click', () => { form.reset(); store.remove('ecotech-calc'); update(); });
  update();
}
