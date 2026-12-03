/** Видео және аудио ойнатқыштар: іске қосу/тоқтату, дыбыс, қайта ойнату, уақыт, толық экран */
import { $ } from '../lib/dom.js';
import { svgIcon } from '../lib/icons.js';

const mmss = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');

function bindCommon(media, root, { onState } = {}) {
  const play = $('[data-play]', root);
  const seek = $('[data-seek]', root);
  const vol = $('[data-vol]', root);
  const mute = $('[data-mute]', root);
  const time = $('[data-time]', root);
  const restart = $('[data-restart]', root);

  const setPlayIcon = () => {
    const paused = media.paused;
    play.innerHTML = svgIcon(paused ? 'play' : 'pause') + `<span>${paused ? 'Ойнату' : 'Кідірту'}</span>`;
    play.setAttribute('aria-label', paused ? 'Ойнату' : 'Кідірту');
    onState?.(!paused);
  };
  const tick = () => {
    time.textContent = `${mmss(media.currentTime)} / ${mmss(media.duration)}`;
    if (!seek.matches(':active')) seek.value = media.duration ? (media.currentTime / media.duration) * 1000 : 0;
  };

  play.addEventListener('click', () => { if (media.paused) media.play().catch(() => {}); else media.pause(); });
  media.addEventListener('play', setPlayIcon);
  media.addEventListener('pause', setPlayIcon);
  media.addEventListener('ended', setPlayIcon);
  media.addEventListener('timeupdate', tick);
  media.addEventListener('loadedmetadata', tick);
  media.addEventListener('error', () => { time.textContent = 'Файлды жүктеу мүмкін болмады'; });
  seek.addEventListener('input', () => { if (media.duration) media.currentTime = (seek.value / 1000) * media.duration; });
  vol.addEventListener('input', () => { media.volume = vol.value / 100; media.muted = media.volume === 0; mute.innerHTML = svgIcon(media.muted ? 'volume-x' : 'volume-2'); });
  if (mute) mute.addEventListener('click', () => { media.muted = !media.muted; mute.innerHTML = svgIcon(media.muted ? 'volume-x' : 'volume-2'); mute.setAttribute('aria-label', media.muted ? 'Дыбысты қосу' : 'Дыбысты өшіру'); });
  if (restart) restart.addEventListener('click', () => { media.currentTime = 0; media.play().catch(() => {}); });
  media.volume = vol.value / 100;
  if (mute) mute.innerHTML = svgIcon('volume-2');
  if (restart) restart.innerHTML = svgIcon('rotate-ccw');
  setPlayIcon();
  tick();
}

export function initVideo(root) {
  const v = $('video', root);
  bindCommon(v, root);
  v.addEventListener('click', () => { if (v.paused) v.play().catch(() => {}); else v.pause(); });
  $('[data-fs]', root).addEventListener('click', () => {
    const el = root.querySelector('.player-media') || v;
    const req = el.requestFullscreen || el.webkitRequestFullscreen || v.webkitEnterFullscreen;
    if (document.fullscreenElement) document.exitFullscreen();
    else if (req) req.call(el)?.catch?.(() => {});
  });
}

export function initAudio(root) {
  const a = $('audio', root);
  bindCommon(a, root, { onState: (playing) => root.classList.toggle('playing', playing) });
}
