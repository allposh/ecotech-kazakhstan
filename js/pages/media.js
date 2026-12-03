/** Мультимедиа және жоба туралы парақшасы */
import { initLayout } from '../components/layout.js';
import { initGallery } from '../components/gallery.js';
import { initVideo, initAudio } from '../components/players.js';
import { GALLERY } from '../data/media.js';
import { CONFIG } from '../config.js';
import { $ } from '../lib/dom.js';
import { createTabs } from '../components/tabs.js';

initGallery($('#gallery-grid'), GALLERY);
initLayout();
initVideo($('#video-player'));
initAudio($('#audio-player'));
$('[data-authors]').textContent = `Авторлар: ${CONFIG.authors.join(', ')} · ${CONFIG.university}, ${CONFIG.school} · ${CONFIG.course} · ${CONFIG.site.year}`;

/* Галерея санаттары */
const CATS = [['all', 'Барлығы'], ['city', 'Қала'], ['energy', 'Энергия'], ['tech', 'Технология'], ['problems', 'Мәселелер']];
createTabs($('#gallery-tabs'), CATS.map(([id, label]) => ({ id, label, count: id === 'all' ? GALLERY.length : GALLERY.filter((g) => g.cat === id).length })), {
  label: 'Галерея санаттары',
  onChange: (id) => {
    let k = 0;
    document.querySelectorAll('#gallery-grid figure').forEach((f) => {
      const show = id === 'all' || f.dataset.cat === id;
      f.classList.toggle('is-hidden', !show);
      f.classList.remove('filter-anim');
      if (show) { void f.offsetWidth; f.style.setProperty('--i', k); k += 1; f.classList.add('filter-anim', 'in'); }
    });
  },
});
