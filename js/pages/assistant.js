/** AI экологиялық көмекшісі парақшасы: AI-агент + EcoBot */
import { initLayout } from '../components/layout.js';
import { initAgent } from '../components/agent.js';
import { initChatbot } from '../components/chatbot.js';
import { $ } from '../lib/dom.js';

initLayout();
initAgent($('#agent'));
initChatbot($('#chat'));
