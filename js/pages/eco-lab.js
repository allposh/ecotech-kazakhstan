/** Эко-зертхана: калькулятор, тест, күнделікті кеңес */
import { initLayout } from '../components/layout.js';
import { initCalculator } from '../components/calculator.js';
import { initQuiz } from '../components/quiz.js';
import { initTip } from '../components/tip.js';
import { $ } from '../lib/dom.js';

initLayout();
initTip($('#tip-card'));
initCalculator($('#calculator'));
initQuiz($('#quiz'));
