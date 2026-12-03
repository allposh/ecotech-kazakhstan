/**
 * EcoBot — қазақ тіліндегі экологиялық чат-бот.
 * 1) Тілдік модель сервері қосылған болса — генеративті жауап (LLM).
 * 2) Әйтпесе — жергілікті білім базасы бойынша түйінді сөздерді салмақтап сәйкестендіру.
 * 3) Қала атауы + ауа туралы сұрақ — Open-Meteo API-дан нақты деректер.
 */
import { $, esc, store, sleep, fmt } from '../lib/dom.js';
import { KB, QUICK_QUESTIONS } from '../data/knowledge-base.js';
import { CITIES } from '../data/cities.js';
import { fetchCity, parseLocal } from '../lib/api.js';
import { aqiLevel } from '../lib/aqi.js';
import { checkAi, aiChat } from '../lib/ai-client.js';
import { svgIcon } from '../lib/icons.js';

const KEY = 'ecotech-chat-history-v1';
const MAX_LEN = 500;

/* Қазақ әріптерін негізгі кирилл әріптеріне «бүктеу» — пайдаланушы ә, қ, ң т.б. әріптерсіз жазса да түсіну үшін */
const FOLD = { 'ә': 'а', 'ғ': 'г', 'қ': 'к', 'ң': 'н', 'ө': 'о', 'ұ': 'у', 'ү': 'у', 'һ': 'х', 'і': 'и', 'ё': 'е', 'й': 'и' };
export const normalize = (s) => ` ${String(s).toLocaleLowerCase('kk').replace(/[?!,;:()«»"'“”…\-–—/\\]/g, ' ').replace(/[әғқңөұүһіёй]/g, (c) => FOLD[c]).replace(/\s+/g, ' ').trim()} `;

const CITY_STEMS = {
  almaty: ['алматы', 'алмат', 'almaty'], astana: ['астана', 'astana', 'нур султан'], shymkent: ['шымкент', 'чимкент', 'shymkent'],
  karaganda: ['караганды', 'караганд', 'karaganda'], oskemen: ['оскемен', 'усть камен', 'oskemen'], aktobe: ['актобе', 'aktobe'],
  atyrau: ['атырау', 'atyrau'], pavlodar: ['павлодар', 'pavlodar'], taraz: ['тараз', 'taraz'], kostanay: ['костанаи', 'kostanay'],
};
const AIR_WORDS = ['ауа', 'aqi', 'аки', 'ласт', 'pm', 'смог', 'тутин', 'воздух'];

/** Білім базасынан ең сәйкес жауапты табу. Қайтарады: { item, score } немесе null */
export function matchIntent(text) {
  const n = normalize(text);
  let best = null;
  for (const item of KB) {
    let score = 0;
    for (const k of item.keys) {
      const nk = normalize(k).trim();
      if (nk.length < 2) continue;
      const hit = nk.length <= 3 ? n.includes(` ${nk} `) || n.includes(` ${nk}`) : n.includes(nk);
      if (hit) score += nk.length;
    }
    if (score > 0 && (!best || score > best.score)) best = { item, score };
  }
  return best && best.score >= 3 ? best : null;
}

export function detectCity(text) {
  const n = normalize(text);
  if (!AIR_WORDS.some((w) => n.includes(w))) return null;
  const id = Object.keys(CITY_STEMS).find((k) => CITY_STEMS[k].some((s) => n.includes(s)));
  return id ? CITIES.find((c) => c.id === id) : null;
}

/** Жауап мәтінін қауіпсіз HTML-ге айналдыру: абзацтар және «• » тізімдері */
function toHtml(text) {
  return text.split(/\n{2,}/).map((block) => {
    const lines = block.split('\n');
    const items = lines.filter((l) => l.startsWith('• '));
    const rest = lines.filter((l) => !l.startsWith('• '));
    return (rest.length ? `<p>${rest.map(esc).join('<br>')}</p>` : '') + (items.length ? `<ul>${items.map((l) => `<li>${esc(l.slice(2))}</li>`).join('')}</ul>` : '');
  }).join('');
}

export function initChatbot(root) {
  const log = $('.chat-log', root);
  const form = $('.chat-form', root);
  const input = $('textarea', form);
  const status = $('[data-chat-status]', root);
  let history = store.get(KEY, []);
  let busy = false;
  let mode = 'local';

  const time = (ts) => new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

  function bubble(m) {
    const div = document.createElement('div');
    div.className = `msg ${m.role === 'user' ? 'user' : 'bot'}`;
    div.innerHTML = (m.role === 'user' ? `<p>${esc(m.content)}</p>` : toHtml(m.content)) + `<time>${time(m.ts)}</time>`;
    if (m.next?.length) {
      const wrap = document.createElement('div');
      wrap.className = 'chips';
      wrap.style.marginTop = '8px';
      m.next.forEach((q) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'chip'; b.textContent = q;
        b.style.cssText = 'min-height:34px;padding:5px 11px;font-size:.8rem';
        b.addEventListener('click', () => send(q));
        wrap.append(b);
      });
      div.append(wrap);
    }
    log.append(div);
    log.scrollTop = log.scrollHeight;
  }

  function push(role, content, next) {
    const m = { role, content, ts: Date.now(), ...(next ? { next } : {}) };
    history.push(m);
    history = history.slice(-60);
    store.set(KEY, history);
    bubble(m);
  }

  function welcome() {
    push('bot', 'Сәлеметсіз бе! Мен — EcoBot 🌱 Экология, ауа сапасы, қалдықтар, жасыл энергия және климат туралы сұрақтарыңызға қазақ тілінде жауап беремін.\n\nТөмендегі дайын сұрақтарды басыңыз немесе өз сұрағыңызды жазыңыз.', ['Экология дегеніміз не?', 'Алматыда ауа қандай?']);
  }

  async function liveAir(city) {
    try {
      const d = await fetchCity(city);
      const aqi = Math.round(d.current.us_aqi);
      const lvl = aqiLevel(aqi);
      const t = parseLocal(d.current.time);
      return `${city.name} қаласында қазір US AQI = ${aqi} — «${lvl.name}» деңгейі.\n• PM2.5: ${fmt(d.current.pm2_5)} мкг/м³ (ДДҰ тәуліктік нұсқаулығы — 15)\n• PM10: ${fmt(d.current.pm10)} мкг/м³\n• NO₂: ${fmt(d.current.nitrogen_dioxide)} мкг/м³${d.weather ? `\n• Температура: ${fmt(d.weather.temperature_2m)} °C` : ''}\n\nҰсыныс: ${lvl.advice}\n\nДерек уақыты: ${t ? t.toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }) : '—'} (жергілікті). Дереккөз: Open-Meteo Air Quality API (CAMS моделі).`;
    } catch (e) {
      return `Кешіріңіз, ${city.name} бойынша нақты деректерді қазір алу мүмкін болмады: ${e.message} Интернет байланысын тексеріп, кейінірек қайталаңыз. Ойдан шығарылған сандарды көрсетпеймін.`;
    }
  }

  function localAnswer(text) {
    const m = matchIntent(text);
    if (m) return { text: m.item.answer, next: m.item.next };
    return {
      text: 'Кешіріңіз, бұл сұрақты толық түсінбедім. 🤔 Мен экология, ауа сапасы (AQI, PM2.5), қалдықтар, жасыл энергия, электромобильдер, көміртек ізі және Қазақстанның экологиялық мәселелері туралы жауап бере аламын.\n\nСұрағыңызды басқаша тұжырымдап көріңіз немесе төмендегі нұсқалардың бірін таңдаңыз.',
      next: ['Экология дегеніміз не?', 'AQI дегеніміз не?', 'Көміртек ізін қалай азайтуға болады?'],
    };
  }

  async function send(raw) {
    const text = String(raw ?? input.value).trim();
    if (busy) return;
    if (!text) { input.focus(); input.setAttribute('aria-invalid', 'true'); setTimeout(() => input.removeAttribute('aria-invalid'), 1200); return; }
    if (text.length > MAX_LEN) { push('bot', `Хабарлама тым ұзын (${text.length} таңба). Сұрақты ${MAX_LEN} таңбаға дейін қысқартыңыз.`); return; }
    input.value = '';
    autoSize();
    push('user', text);
    busy = true;
    form.querySelector('button[type="submit"]').disabled = true;
    const typing = document.createElement('div');
    typing.className = 'msg bot typing';
    typing.setAttribute('aria-label', 'EcoBot жауап жазып жатыр');
    typing.innerHTML = '<i></i><i></i><i></i>';
    log.append(typing);
    log.scrollTop = log.scrollHeight;

    let reply;
    const city = detectCity(text);
    try {
      if (city) {
        reply = { text: await liveAir(city), next: ['AQI дегеніміз не?', 'Ауа сапасын қалай жақсартуға болады?'] };
      } else if (mode === 'llm') {
        try {
          const msgs = history.filter((m) => m.role === 'user' || m.role === 'bot').map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }));
          reply = { text: await aiChat(msgs) };
        } catch {
          reply = localAnswer(text);
          reply.text += '\n\n(Тілдік модель сервері жауап бермеді — жауап жергілікті білім базасынан берілді.)';
        }
      } else {
        await sleep(450 + Math.random() * 500);
        reply = localAnswer(text);
      }
    } catch {
      reply = { text: 'Ішкі қате орын алды. Бетті жаңартып, қайталап көріңіз.' };
    }
    typing.remove();
    push('bot', reply.text, reply.next);
    busy = false;
    form.querySelector('button[type="submit"]').disabled = false;
    input.focus();
  }

  function autoSize() { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 120)}px`; }

  form.addEventListener('submit', (e) => { e.preventDefault(); send(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
  input.addEventListener('input', autoSize);

  $('.chat-quick', root).innerHTML = QUICK_QUESTIONS.map((q) => `<button type="button" class="chip">${esc(q)}</button>`).join('');
  $('.chat-quick', root).addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) send(b.textContent); });

  $('[data-chat-clear]', root).innerHTML = svgIcon('trash');
  $('[data-chat-clear]', root).addEventListener('click', () => {
    history = [];
    store.remove(KEY);
    log.innerHTML = '';
    welcome();
  });

  if (history.length) history.forEach(bubble); else welcome();

  checkAi().then((h) => {
    mode = h.ok ? 'llm' : 'local';
    status.innerHTML = h.ok
      ? `<span class="status-dot live"></span> Тілдік модель режимі (${esc(h.model || 'LLM')})`
      : '<span class="status-dot off"></span> Жергілікті білім базасы режимі';
  });
}
