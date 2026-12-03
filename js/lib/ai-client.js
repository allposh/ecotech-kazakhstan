/**
 * Тілдік модель серверімен (server/server.js) байланыс.
 * API кілттері тек серверде сақталады; браузер тек прокси-мекенжайға сұраныс жібереді.
 * CONFIG.ai.proxyUrl бос болса немесе сервер жауап бермесе — автономды режим.
 */
import { CONFIG } from '../config.js';

let health = null; // { ok, model, provider } немесе null

export async function checkAi() {
  if (!CONFIG.ai.proxyUrl) return { ok: false, reason: 'not-configured' };
  if (health) return health;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(`${CONFIG.ai.proxyUrl.replace(/\/$/, '')}/api/health`, { signal: ctrl.signal });
    clearTimeout(t);
    const j = await res.json();
    health = j.ok ? { ok: true, model: j.model, provider: j.provider } : { ok: false, reason: j.error || 'no-key' };
  } catch {
    health = { ok: false, reason: 'unreachable' };
  }
  return health;
}

async function post(path, body, timeout = 30000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(`${CONFIG.ai.proxyUrl.replace(/\/$/, '')}${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal,
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.text) throw new Error(j.error || `HTTP ${res.status}`);
    return j.text;
  } finally { clearTimeout(t); }
}

/** messages: [{role:'user'|'assistant', content}] */
export const aiChat = (messages) => post('/api/chat', { messages: messages.slice(-12) });
/** facts: агент жинаған құрылымдалған деректер */
export const aiAnalyze = (facts) => post('/api/agent', { facts }, 45000);
