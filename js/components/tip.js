/** «Күнделікті экологиялық кеңес» виджеті */
import { TIPS, tipOfDay } from '../data/tips.js';
import { $ } from '../lib/dom.js';

export function initTip(root) {
  if (!root) return;
  const text = $('[data-tip-text]', root);
  const num = $('[data-tip-num]', root);
  let current = tipOfDay().index;
  const show = (i) => {
    current = i;
    text.textContent = TIPS[i];
    num.textContent = `${i + 1} / ${TIPS.length}`;
  };
  show(current);
  $('[data-tip-next]', root).addEventListener('click', () => {
    let next = current;
    while (next === current) next = Math.floor(Math.random() * TIPS.length);
    show(next);
  });
}
