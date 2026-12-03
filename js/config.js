/**
 * EcoTech Kazakhstan — жобаның жалғыз конфигурациялық файлы.
 * Автор туралы мәліметтерді, API баптауларын осы жерде ғана өзгертіңіз.
 * НАЗАР АУДАРЫҢЫЗ: бұл файлға құпия API кілттерін ЕШҚАШАН жазбаңыз —
 * ол браузерге ашық түрде жүктеледі. Кілттер тек server/.env файлында сақталады.
 */
export const CONFIG = {
  site: {
    name: 'EcoTech Kazakhstan',
    year: 2026,
  },

  /* Жоба авторлары (Footer, «Жоба туралы» бөлімі, есептер) */
  authors: ['Югай Алан', 'Дартай Мирас'],
  /* Белгісіз мәліметтер — өз деректеріңізбен ауыстырыңыз */
  specialty: '[Мамандық атауы]',
  group: '[Топ]',
  supervisor: '[Оқытушының аты-жөні]',
  course: '1-курс',
  discipline: 'Ақпараттық-коммуникациялық технологиялар (АКТ)',
  university: '«Нархоз университеті» КЕАҚ',
  school: 'Цифрлық технологиялар мектебі',

  api: {
    /* Open-Meteo: тегін, кілтсіз, CORS рұқсат етілген */
    airQualityUrl: 'https://air-quality-api.open-meteo.com/v1/air-quality',
    weatherUrl: 'https://api.open-meteo.com/v1/forecast',
    timeoutMs: 12000,
    cacheMinutes: 10,
  },

  ai: {
    /*
     * Тілдік модельге арналған сервер (server/server.js) мекенжайы.
     * Бос болса — AI-агент пен EcoBot автономды (ережеге негізделген) режимде жұмыс істейді.
     * Мысалы: 'http://localhost:8787' немесе 'https://ecotech-ai.onrender.com'
     */
    proxyUrl: '',
  },
};
