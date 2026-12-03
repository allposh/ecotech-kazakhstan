/**
 * EcoTech Kazakhstan — тілдік модельге арналған қауіпсіз прокси-сервер (міндетті емес компонент).
 * Тәуелділіксіз: тек Node.js 18+ (ішкі fetch және http модульдері).
 *
 * API кілті тек осы серверде, қоршаған орта айнымалысында сақталады:
 *   AI_PROVIDER=anthropic | openai
 *   ANTHROPIC_API_KEY=...   немесе   OPENAI_API_KEY=...
 *   AI_MODEL=...            (міндетті емес)
 *   ALLOWED_ORIGIN=https://<сіздің-сайт>.github.io   (CORS)
 *   PORT=8787
 * Іске қосу:  cp server/.env.example server/.env  → мәндерді толтыру →  npm run server
 *
 * Эндпоинттер:
 *   GET  /api/health  → { ok, provider, model }
 *   POST /api/chat    { messages:[{role,content}] }  → { text }
 *   POST /api/agent   { facts:{...} }                → { text }
 */
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const envFile = join(here, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const PROVIDER = (process.env.AI_PROVIDER || (process.env.OPENAI_API_KEY ? 'openai' : 'anthropic')).toLowerCase();
const KEY = PROVIDER === 'openai' ? process.env.OPENAI_API_KEY : process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.AI_MODEL || (PROVIDER === 'openai' ? 'gpt-4o-mini' : 'claude-sonnet-5-5');
const ORIGIN = process.env.ALLOWED_ORIGIN || '*';
const PORT = Number(process.env.PORT || 8787);

const SYSTEM_CHAT = 'Сен — EcoBot, EcoTech Kazakhstan сайтының экологиялық көмекшісісің. Тек қазақ тілінде, сауатты, қысқа (6–10 сөйлем) және нақты жауап бер. Тақырыптар: экология, ауа сапасы (AQI, PM2.5), климат, қалдықтар, жасыл энергия, Қазақстанның экологиялық мәселелері, экологиядағы AI. Сенімді емес сандарды ойдан шығарма; білмесең, солай де. Медициналық кеңес бермей, дәрігерге жүгінуді ұсын. Тізімді «• » белгісімен жаз.';
const SYSTEM_AGENT = 'Сен — экологиялық деректерді талдайтын AI-агентсің. Саған JSON түріндегі нақты өлшемдер беріледі (Open-Meteo, US EPA AQI). Тек осы деректерге сүйеніп, қазақ тілінде 3 абзацтан тұратын аналитикалық қорытынды жаз: 1) таңдалған қаланың ауа сапасы және деңгейдің түсіндірмесі (PM2.5-ті ДДҰ-ның 15 мкг/м³ тәуліктік нұсқаулығымен салыстыр); 2) басқа қалалармен салыстыру; 3) тұрғындар мен билікке 3–4 нақты ұсыныс. Деректерде жоқ сандарды қоспа.';

const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now);
  hits.set(ip, arr);
  return arr.length > 20; // минутына 20 сұраныс
}

async function callModel(system, messages) {
  if (!KEY) throw Object.assign(new Error('API кілті бапталмаған'), { status: 503 });
  if (PROVIDER === 'openai') {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({ model: MODEL, temperature: 0.4, max_tokens: 700, messages: [{ role: 'system', content: system }, ...messages] }),
    });
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j.error?.message || `OpenAI ${r.status}`), { status: 502 });
    return j.choices[0].message.content.trim();
  }
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL, max_tokens: 700, temperature: 0.4, system, messages }),
  });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error?.message || `Anthropic ${r.status}`), { status: 502 });
  return j.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim();
}

function send(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 50000) { reject(Object.assign(new Error('Сұраныс тым үлкен'), { status: 413 })); req.destroy(); } });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { reject(Object.assign(new Error('JSON қате'), { status: 400 })); } });
  });
}

const clean = (messages) => (Array.isArray(messages) ? messages : [])
  .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
  .slice(-12)
  .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));

export const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const ip = req.socket.remoteAddress || 'x';
  try {
    if (req.method === 'GET' && req.url === '/api/health') {
      return send(res, 200, KEY ? { ok: true, provider: PROVIDER, model: MODEL } : { ok: false, error: 'API кілті бапталмаған (server/.env)' });
    }
    if (req.method === 'POST' && (req.url === '/api/chat' || req.url === '/api/agent')) {
      if (limited(ip)) return send(res, 429, { error: 'Сұраныстар тым көп. Бір минуттан кейін қайталаңыз.' });
      const body = await readBody(req);
      let text;
      if (req.url === '/api/chat') {
        const msgs = clean(body.messages);
        while (msgs.length && msgs[0].role !== 'user') msgs.shift();
        if (!msgs.length) return send(res, 400, { error: 'Хабарлама бос' });
        text = await callModel(SYSTEM_CHAT, msgs);
      } else {
        const facts = JSON.stringify(body.facts || {}).slice(0, 8000);
        text = await callModel(SYSTEM_AGENT, [{ role: 'user', content: `Деректер (JSON):\n${facts}` }]);
      }
      return send(res, 200, { text });
    }
    return send(res, 404, { error: 'Табылмады' });
  } catch (e) {
    return send(res, e.status || 500, { error: e.message || 'Сервер қатесі' });
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => console.log(`EcoTech AI сервері: http://localhost:${PORT}  (провайдер: ${PROVIDER}, модель: ${MODEL}, кілт: ${KEY ? 'бар' : 'ЖОҚ'})`));
}
