/** Мультимедиа және жоба туралы парақшасы */
import { initLayout } from '../components/layout.js';
import { initGallery } from '../components/gallery.js';
import { initVideo, initAudio } from '../components/players.js';
import { GALLERY } from '../data/media.js';
import { CONFIG } from '../config.js';
import { $ } from '../lib/dom.js';

initGallery($('#gallery-grid'), GALLERY);
initLayout();
initVideo($('#video-player'));
initAudio($('#audio-player'));
$('[data-authors]').textContent = `Авторлар: ${CONFIG.authors.join(', ')} · ${CONFIG.university}, ${CONFIG.school} · ${CONFIG.course} · ${CONFIG.site.year}`;
