/** Интерактивті экологиялық тест: сұрақтар, нәтиже, дұрыс жауаптар мен түсіндірмелер */
import { $, esc, store } from '../lib/dom.js';
import { QUIZ } from '../data/quiz.js';

export function initQuiz(root) {
  const body = $('#quiz-body', root);
  let i = 0;
  let answers = [];

  function question() {
    const item = QUIZ[i];
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:8px"><span class="small muted">Сұрақ ${i + 1} / ${QUIZ.length}</span><span class="small muted">Ұпай: ${answers.filter((a, k) => a === QUIZ[k].c).length}</span></div>
      <div class="progress" aria-hidden="true"><i style="width:${(i / QUIZ.length) * 100}%"></i></div>
      <h3 style="margin-top:18px" id="quiz-q">${esc(item.q)}</h3>
      <div class="quiz-opts" role="group" aria-labelledby="quiz-q">${item.a.map((t, k) => `<button type="button" class="quiz-opt" data-k="${k}">${String.fromCharCode(65 + k)}) ${esc(t)}</button>`).join('')}</div>
      <div id="quiz-feedback" aria-live="polite"></div>`;
    body.querySelectorAll('.quiz-opt').forEach((b) => b.addEventListener('click', () => choose(Number(b.dataset.k))));
    body.querySelector('.quiz-opt').focus({ preventScroll: true });
  }

  function choose(k) {
    const item = QUIZ[i];
    answers[i] = k;
    body.querySelectorAll('.quiz-opt').forEach((b) => {
      b.disabled = true;
      const n = Number(b.dataset.k);
      if (n === item.c) b.classList.add('correct');
      else if (n === k) b.classList.add('wrong');
    });
    const ok = k === item.c;
    $('#quiz-feedback', body).innerHTML = `
      <div class="alert ${ok ? 'alert-info' : 'alert-warn'}"><div><b>${ok ? 'Дұрыс! ✓' : 'Қате.'}</b> ${esc(item.e)}</div></div>
      <div class="btn-row" style="margin-top:14px;justify-content:flex-end"><button class="btn btn-primary" type="button" id="quiz-next">${i + 1 < QUIZ.length ? 'Келесі сұрақ →' : 'Нәтижені көру'}</button></div>`;
    $('#quiz-next', body).addEventListener('click', () => { i += 1; if (i < QUIZ.length) question(); else result(); });
    $('#quiz-next', body).focus();
  }

  function result() {
    const score = answers.filter((a, k) => a === QUIZ[k].c).length;
    const pct = Math.round((score / QUIZ.length) * 100);
    const best = Math.max(store.get('ecotech-quiz-best', 0), score);
    store.set('ecotech-quiz-best', best);
    const verdict = pct >= 90 ? 'Керемет! Сіз — нағыз эко-сарапшысыз. 🌍' : pct >= 70 ? 'Жақсы нәтиже! Біліміңіз жоғары.' : pct >= 50 ? 'Жаман емес, бірақ кейбір тақырыптарды қайталаған жөн.' : 'Экология туралы көбірек оқып, тестті қайта тапсырып көріңіз.';
    body.innerHTML = `
      <div class="progress" aria-hidden="true"><i style="width:100%"></i></div>
      <div style="text-align:center;padding:20px 0">
        <div class="score-ring" style="--p:${pct}"><div class="calc-total">${score} / ${QUIZ.length}</div></div>
        <p style="font-size:1.1rem;margin:8px 0 0"><b>${pct}%</b> — ${esc(verdict)}</p>
        <p class="small muted">Үздік нәтижеңіз: ${best} / ${QUIZ.length}</p>
        <button class="btn btn-primary" type="button" id="quiz-restart">Қайта тапсыру</button>
      </div>
      <h3>Дұрыс жауаптар және түсіндірмелер</h3>
      ${QUIZ.map((q, k) => `<div class="review-item"><b>${k + 1}. ${esc(q.q)}</b><br>
        <span style="color:${answers[k] === q.c ? '#16a34a' : 'var(--danger)'}">${answers[k] === q.c ? '✓' : '✗'} Сіздің жауабыңыз: ${esc(q.a[answers[k]] ?? '—')}</span><br>
        ${answers[k] !== q.c ? `<span>Дұрыс жауап: <b>${esc(q.a[q.c])}</b></span><br>` : ''}
        <span class="small muted">${esc(q.e)}</span></div>`).join('')}`;
    $('#quiz-restart', body).addEventListener('click', () => { i = 0; answers = []; question(); });
  }

  $('#quiz-start', root).addEventListener('click', () => { $('#quiz-intro', root).hidden = true; body.hidden = false; i = 0; answers = []; question(); });
}
