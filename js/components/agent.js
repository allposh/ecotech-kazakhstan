/**
 * AI-агент: экологиялық деректерді автоматты түрде жинайды, тексереді, талдайды және қорытынды жасайды.
 * Агент циклі: 1) Деректерді алу → 2) Тексеру → 3) Талдау → 4) Қорытынды және ұсыныстар.
 * Қорытындыны тілдік модель (сервер қосулы болса) немесе ережелерге негізделген
 * автономды модуль жазады. Автономды режим генеративті AI ретінде көрсетілмейді.
 */
import { $, esc, fmt, fmtDate, sleep } from '../lib/dom.js';
import { CITIES, cityById } from '../data/cities.js';
import { fetchAllCities, parseLocal, SOURCE } from '../lib/api.js';
import { aqiLevel, concToAqi, WHO_24H, AQI_STANDARD, POLLUTANTS } from '../lib/aqi.js';
import { checkAi, aiAnalyze } from '../lib/ai-client.js';
import { renderChart } from '../lib/charts.js';

const STEPS = ['Деректерді API арқылы жинау', 'Деректердің толықтығы мен жаңалығын тексеру', 'Көрсеткіштерді талдау және салыстыру', 'Қорытынды мен ұсыныстар жасау'];

/* ---------- Таза талдау функциялары (тестіленеді) ---------- */
export function analyzeCity(d) {
  const c = d.current;
  const aqi = Math.round(c.us_aqi);
  const lvl = aqiLevel(aqi);
  const ratios = Object.keys(WHO_24H).filter((k) => typeof c[k] === 'number').map((k) => ({ key: k, ratio: c[k] / WHO_24H[k] })).sort((a, b) => b.ratio - a.ratio);
  return {
    id: d.city.id, name: d.city.name, aqi, level: lvl.name, levelKey: lvl.key,
    pm25: c.pm2_5, pm10: c.pm10, no2: c.nitrogen_dioxide, co: c.carbon_monoxide,
    pm25Aqi2024: concToAqi('pm25', c.pm2_5),
    pm25WhoRatio: c.pm2_5 / WHO_24H.pm2_5,
    dominant: ratios[0]?.key || 'pm2_5',
    temp: d.weather?.temperature_2m ?? null,
    time: c.time, tz: d.tz,
  };
}

export function analyzeAll(results) {
  const cities = results.map(analyzeCity).sort((a, b) => b.aqi - a.aqi);
  const avgAqi = cities.reduce((s, c) => s + c.aqi, 0) / cities.length;
  const avgPm = cities.reduce((s, c) => s + c.pm25, 0) / cities.length;
  const byLevel = {};
  cities.forEach((c) => { byLevel[c.level] = (byLevel[c.level] || 0) + 1; });
  return {
    cities, avgAqi, avgPm, byLevel,
    worst: cities[0], best: cities.at(-1),
    overWho: cities.filter((c) => c.pm25WhoRatio > 1).length,
    spread: cities[0].aqi - cities.at(-1).aqi,
  };
}

function recommendations(levelKey) {
  const R = {
    good: ['Сыртта серуендеу, спорт және бөлмені желдету үшін қолайлы уақыт.', 'Жеке көліктің орнына жаяу жүру немесе велосипедті таңдап, осы деңгейді сақтауға үлес қосыңыз.'],
    moderate: ['Көпшілік үшін қауіпсіз, бірақ демікпесі немесе жүрек ауруы бар адамдар ұзақ ауыр жүктемені азайтқаны жөн.', 'Желдетуді AQI ең төмен сағаттарға (әдетте күндіз) жоспарлаңыз.'],
    usg: ['Балалар, қарттар және созылмалы аурулары бар адамдар сыртта болуды шектесін.', 'Сыртта ұзақ болсаңыз, FFP2/KN95 респираторын қолданыңыз.', 'Бөлмеде HEPA сүзгісі бар ауа тазартқыш пайдалану ұсынылады.'],
    unhealthy: ['Барлық адамдарға сыртта жүгіру мен ауыр жаттығуды бөлме ішіне ауыстыру ұсынылады.', 'Терезелерді жабық ұстап, ауа тазартқышты қосыңыз.', 'Жергілікті билікке: жеке көлік қозғалысын шектеу және кәсіпорындарға ескерту жасау қажет.'],
    very: ['Сыртқа шығуды барынша шектеңіз, әсіресе сезімтал топтар.', 'Мектептер мен балабақшаларда сыртқы іс-шараларды тоқтату ұсынылады.', 'Билікке: қолайсыз метеожағдай (ҚМЖ) режимін жариялау қажет.'],
    hazard: ['Төтенше деңгей: үйде болыңыз, терезелерді жабыңыз.', 'Денсаулығыңыз нашарласа, дереу дәрігерге хабарласыңыз.'],
  };
  return R[levelKey] || [];
}

/** Ережелерге негізделген қорытынды (тілдік модельсіз) */
export function ruleReport(summary, focus) {
  const s = summary;
  const f = focus;
  const domLabel = POLLUTANTS[f.dominant]?.label || f.dominant;
  const lines = [];
  lines.push(`<p><b>${esc(f.name)}</b> қаласында US AQI = <b>${f.aqi}</b>, бұл «${esc(f.level)}» санатына жатады. PM2.5 концентрациясы ${fmt(f.pm25)} мкг/м³ — ДДҰ тәуліктік нұсқаулығынан (15 мкг/м³) <b>${f.pm25WhoRatio >= 1 ? `${fmt(f.pm25WhoRatio)} есе жоғары` : `${Math.round((1 - f.pm25WhoRatio) * 100)}% төмен`}</b>. ДДҰ нормасына қатысты ең үлкен ауытқу берген ластағыш — ${esc(domLabel)}.</p>`);
  const rank = s.cities.findIndex((c) => c.id === f.id) + 1;
  lines.push(`<p>Салыстыру: 10 қаланың ішінде ${esc(f.name)} ластану деңгейі бойынша <b>${rank}-орында</b> (1 — ең ластанған). Барлық қалалардағы орташа AQI — ${fmt(s.avgAqi, 0)}, орташа PM2.5 — ${fmt(s.avgPm)} мкг/м³. Ең жоғары көрсеткіш — ${esc(s.worst.name)} (AQI ${s.worst.aqi}), ең төмен — ${esc(s.best.name)} (AQI ${s.best.aqi}). PM2.5 бойынша ДДҰ тәуліктік нұсқаулығынан асқан қалалар саны: ${s.overWho} / ${s.cities.length}.</p>`);
  if (f.pm25Aqi2024 !== null && Math.abs(f.pm25Aqi2024 - f.aqi) >= 15) {
    lines.push(`<p class="small muted">Ескерту: ағымдағы PM2.5 бойынша EPA-ның 2024 жылғы шектерімен есептелген лездік индекс ${f.pm25Aqi2024}. Ол API берген AQI-дан (${f.aqi}) өзгеше, себебі Open-Meteo бөлшектер үшін алдыңғы 24 сағаттың жылжымалы орташа мәнін қолданады (ресми EPA әдістемесі бойынша).</p>`);
  }
  const levels = Object.entries(s.byLevel).map(([k, v]) => `${k}: ${v}`).join('; ');
  lines.push(`<h4>Санаттар бойынша бөліну</h4><p>${esc(levels)}.</p>`);
  lines.push(`<h4>Ұсыныстар</h4><ul>${recommendations(f.levelKey).map((r) => `<li>${esc(r)}</li>`).join('')}<li>Ұзақ мерзімді шешімдер: ЖЭО-ларды газға және ЖЭК-ке көшіру, қоғамдық көлікті дамыту, жеке үйлерді газдандыру.</li></ul>`);
  return lines.join('');
}

/* ---------- UI ---------- */
export function initAgent(root) {
  const citySel = $('#agent-city', root);
  const out = $('#agent-output', root);
  const logEl = $('#agent-log', root);
  const stepsEl = $('#agent-steps', root);
  const modeEl = $('#agent-mode', root);
  const runBtn = $('#agent-run', root);
  const refBtn = $('#agent-refresh', root);
  let mode = 'rules';
  let lastResults = null;

  citySel.innerHTML = CITIES.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
  stepsEl.innerHTML = STEPS.map((s) => `<li>${esc(s)}</li>`).join('');

  const log = (msg) => {
    const t = new Date().toLocaleTimeString('ru-RU');
    logEl.textContent += `[${t}] ${msg}\n`;
    logEl.scrollTop = logEl.scrollHeight;
  };
  const step = (i, state) => { const li = stepsEl.children[i]; li.className = state; };
  const resetSteps = () => [...stepsEl.children].forEach((li) => { li.className = ''; });

  checkAi().then((h) => {
    mode = h.ok ? 'llm' : 'rules';
    modeEl.innerHTML = h.ok
      ? `<span class="status-dot live"></span> Тілдік модель режимі: ${esc(h.provider || '')} ${esc(h.model || '')}`
      : '<span class="status-dot off"></span> Автономды режим: ережелерге негізделген талдау (генеративті AI емес)';
  });

  async function run(force) {
    runBtn.disabled = true; refBtn.disabled = true;
    resetSteps();
    logEl.textContent = '';
    out.innerHTML = '<div class="agent-processing" role="progressbar" aria-label="Агент деректерді өңдеп жатыр"></div><div class="skeleton" style="height:180px"></div>';
    const focusId = citySel.value;
    try {
      step(0, 'active');
      log(`Агент іске қосылды. Режим: ${mode === 'llm' ? 'тілдік модель' : 'ережелерге негізделген'}.`);
      log(`${CITIES.length} қала бойынша Open-Meteo API-ға сұраныс жіберілуде${force ? ' (кэшсіз)' : ''}…`);
      const { ok, failed } = (force || !lastResults) ? await fetchAllCities({ force }) : lastResults;
      lastResults = { ok, failed };
      log(`Жауап алынды: ${ok.length} сәтті, ${failed.length} сәтсіз.`);
      failed.forEach((f) => log(`  ✗ ${f.city.name}: ${f.error.message}`));
      if (!ok.length) throw new Error(failed[0]?.error?.message || 'Деректер алынбады.');
      step(0, 'done');

      step(1, 'active'); await sleep(250);
      const focusData = ok.find((r) => r.city.id === focusId);
      if (!focusData) throw new Error(`${cityById(focusId).name} бойынша деректер жоқ — басқа қаланы таңдаңыз немесе деректерді жаңартыңыз.`);
      const times = ok.map((r) => parseLocal(r.current.time)).filter(Boolean);
      log(`Тексеру: барлық жазбаларда us_aqi және pm2_5 өрістері бар. Деректер уақыты: ${fmtDate(times[0])}.`);
      step(1, 'done');

      step(2, 'active'); await sleep(250);
      const summary = analyzeAll(ok);
      const focus = summary.cities.find((c) => c.id === focusId);
      log(`Талдау: орташа AQI = ${fmt(summary.avgAqi, 0)}, ең ластанған — ${summary.worst.name} (${summary.worst.aqi}), ең таза — ${summary.best.name} (${summary.best.aqi}).`);
      log(`${focus.name}: AQI ${focus.aqi} («${focus.level}»), PM2.5/ДДҰ = ${fmt(focus.pm25WhoRatio, 2)}.`);
      step(2, 'done');

      step(3, 'active');
      let body; let usedLlm = false;
      if (mode === 'llm') {
        log('Құрылымдалған деректер тілдік модельге жіберілуде…');
        try {
          const facts = { focus, cities: summary.cities.map(({ name, aqi, level, pm25, no2 }) => ({ name, aqi, level, pm25, no2 })), avgAqi: Math.round(summary.avgAqi), standard: AQI_STANDARD, source: SOURCE.name };
          const text = await aiAnalyze(facts);
          body = text.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
          usedLlm = true;
          log('Тілдік модель қорытынды жазды.');
        } catch (e) {
          log(`Тілдік модель қолжетімсіз (${e.message}) — ережелерге негізделген модульге ауыстым.`);
        }
      }
      if (!body) { body = ruleReport(summary, focus); log('Ережелерге негізделген қорытынды жасалды.'); }
      step(3, 'done');

      const t = parseLocal(focus.time);
      out.innerHTML = `
        <div class="section-head" style="margin-bottom:6px;align-items:center">
          <h3 style="margin:0">Аналитикалық қорытынды: ${esc(focus.name)}</h3>
          <span class="aqi-badge ${aqiLevel(focus.aqi).dark ? 'dark-text' : ''}" style="--aqi:${aqiLevel(focus.aqi).color}">AQI ${focus.aqi} · ${esc(focus.level)}</span>
        </div>
        <p class="small"><span class="tag ${usedLlm ? 'fact' : 'estimate'}">${usedLlm ? 'Мәтінді тілдік модель жазды' : 'Мәтін ережелер бойынша құрастырылды'}</span></p>
        ${body}
        <span class="source">Деректердің алынған уақыты: <b>${t ? esc(fmtDate(t)) : '—'}</b> (${esc(focus.tz)}) · Талдау жасалды: ${esc(fmtDate(new Date()))} · Стандарт: ${esc(AQI_STANDARD)} · Дереккөз: <a href="${SOURCE.url}" target="_blank" rel="noopener">${esc(SOURCE.name)}</a></span>`;

      renderChart($('#agent-chart'), {
        type: 'bar', horizontal: true,
        labels: summary.cities.map((c) => c.name),
        datasets: [{ label: 'PM2.5, мкг/м³', data: summary.cities.map((c) => Math.round(c.pm25 * 10) / 10), colors: summary.cities.map((c) => (c.id === focusId ? '#0b3b2e' : aqiLevel(c.aqi).color)) }],
        refLines: [{ value: 15, label: 'ДДҰ: 15', color: '#dc2626' }],
        ariaLabel: 'Қалалар бойынша PM2.5',
      });
      log('Агент жұмысын аяқтады ✓');
    } catch (err) {
      [...stepsEl.children].forEach((li) => { if (li.className === 'active') li.className = 'fail'; });
      out.innerHTML = `<div class="alert alert-error" role="alert"><div><b>Агент талдауды аяқтай алмады.</b> ${esc(err.message)}<br>Демонстрациялық деректер қолданылмайды — интернет байланысын тексеріп, «Деректерді жаңарту» батырмасын басыңыз.</div></div>`;
      log(`ҚАТЕ: ${err.message}`);
    } finally {
      runBtn.disabled = false; refBtn.disabled = false;
    }
  }

  runBtn.addEventListener('click', () => run(false));
  refBtn.addEventListener('click', () => run(true));
}
