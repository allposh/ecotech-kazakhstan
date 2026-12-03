# EcoTech Kazakhstan 🌱

**Тақырып №20: «Экология және цифрлық шешімдер» ақпараттық сайты**
АКТ пәні бойынша қорытынды жоба · «Нархоз университеті» КЕАҚ, Цифрлық технологиялар мектебі · 1-курс · 2026
Авторлар: **Югай Алан, Дартай Мирас**

Қазақстан қалаларының ауа сапасын нақты уақытта көрсететін, жасыл технологияларды салыстыратын, AI-агент пен қазақша EcoBot чат-боты бар мультимедиалық веб-сайт.

## Мүмкіндіктер

| Парақша | Мазмұны |
|---|---|
| `index.html` — Басты бет | Hero баннер, мақсат, жедел ауа сапасын тексеру, 6 көрсеткіш карточкасы (дереккөздерімен), ЖЭК диаграммасы, аналитикалық мәтін, күннің эко-кеңесі |
| `monitoring.html` — Экологиялық мониторинг | 10 қала: AQI, PM2.5, PM10, CO, NO₂, O₃, температура, ылғалдылық, жел, уақыт; US EPA шкаласы мен 6 түсті индикатор; интерактивті 3D ГАЖ-карта (MapLibre GL JS: 3D ғимараттар, рельеф, RainViewer радары, Open-Meteo жауын/бұлт/температура/жел болжамы — толығырақ [`docs/MAP.md`](docs/MAP.md)); 48 сағаттық график; ДДҰ нормасымен салыстыру; рейтинг кестесі; екі қаланы салыстыру |
| `technologies.html` — Жасыл технологиялар | 10 технология карточкасы; IPCC өмірлік цикл диаграммасы; іздеу/сұрыптау/сүзгі/қосу/өзгерту/жою/CSV экспорты бар динамикалық кесте (localStorage) |
| `assistant.html` — AI көмекші | AI-агент (4 қадамдық цикл, журнал, қорытынды, ұсыныстар); EcoBot (мессенджер интерфейсі, тарих, дайын сұрақтар, Enter, тазалау, нақты уақыттағы ауа сұрағы) |
| `eco-lab.html` — Эко-зертхана | Көміртек ізі калькуляторы (әдістеме мен дереккөздер), 12 сұрақтық тест, күнделікті кеңес |
| `media.html` — Мультимедиа және жоба туралы | 8 AI иллюстрация галереясы + lightbox, 97 с бейнеролик, 2 мин музыка, жоба туралы ақпарат, APA дереккөздері |

Барлық парақшада: бірдей Header (логотип, мәзір, белсенді бет, мобильді мәзір, жарық/қараңғы режим) және Footer (авторлар, пән, оқу орны, мамандық, курс, ©, «Жоғарыға»).

## Іске қосу

```bash
# 1) Ең қарапайым (тәуелділіксіз)
python3 -m http.server 5173
# → http://localhost:5173

# 2) Vite арқылы
npm install
npm run dev        # әзірлеу сервері
npm run build      # dist/ — өндірістік жинақ
```

> Сайт ES-модульдерді қолданады, сондықтан файлды тікелей (file://) ашу жеткіліксіз — кез келген статикалық сервер керек.

## Жеке мәліметтерді өзгерту

Барлығы бір файлда: **`js/config.js`** — авторлар, мамандық (`[Мамандық атауы]`), топ, оқытушы, AI сервер мекенжайы.

## Құрылымы

```
├── index.html, monitoring.html, technologies.html, assistant.html, eco-lab.html, media.html
├── css/style.css                 # базалық тор және компоненттер
├── css/design-v2.css             # Design System v2: түстер, градиенттер, шыны беттер, анимациялар
├── js/
│   ├── config.js                 # ← жалғыз конфигурация файлы
│   ├── lib/                      # dom, api (Open-Meteo), aqi, charts (Chart.js + SVG резерв), icons, ai-client
│   ├── components/               # layout, map, tech-table, agent, chatbot, calculator, quiz, gallery, players, tip
│   ├── data/                     # cities, technologies, knowledge-base, quiz, tips, media
│   └── pages/                    # әр парақшаның кіру нүктесі
├── assets/img/ai/ · assets/video/ · assets/audio/ · assets/img/ui/
├── server/server.js, .env.example   # тілдік модельге қауіпсіз прокси (міндетті емес)
├── tools/art.py, video.py, music.py # AI медиа генераторлары
├── tests/unit.mjs, run-e2e.mjs      # модульдік және Playwright тесттері
├── docs/DEPLOY.md, MEDIA_PROMPTS.md, CANVAS.md
└── README.md, VERIFICATION.md
```

## AI режимдері

* **Автономды (әдепкі):** API кілті болмаса, AI-агент қорытындыны ережелер бойынша жасайды, ал EcoBot 27 тақырыптық қазақша білім базасын қолданады. Интерфейсте бұл «генеративті AI емес» деп анық белгіленген.
* **Тілдік модель:** `server/.env` ішіне `ANTHROPIC_API_KEY` немесе `OPENAI_API_KEY` жазып, `npm run server` іске қосыңыз және `js/config.js` → `ai.proxyUrl` өрісін толтырыңыз. Толығырақ: `docs/DEPLOY.md`.

## Тестілеу

```bash
npm run test:unit                 # 14 модульдік тест
npm run serve & npm test          # 21 Playwright тесті (CHROME_PATH=... видео кодектері үшін)
npm run test:geo                  # 8 тест: 3D ГАЖ-карта интерфейсі (MapLibre stub + API фикстуралары)
```
Нәтижелер: [`VERIFICATION.md`](VERIFICATION.md).

## Деректер көздері

Open-Meteo Air Quality API (Copernicus CAMS, CC BY 4.0), Open-Meteo Forecast API, RainViewer (радар), OpenFreeMap/OpenStreetMap (вектор тайлдары, ғимараттар), AWS Terrain Tiles (рельеф), US EPA AQI, ДДҰ 2021, ҚР Ұлттық статистика бюросы, Ember, IPCC AR5, Our World in Data, DESNZ 2025 т.б. — толық тізім `media.html#sources`.

## Лицензия

Оқу жобасы. Код — MIT. Open-Meteo деректері — CC BY 4.0. Карта — © OpenStreetMap contributors, © CARTO.

## Canvas-қа тапсыру

Реті мен файл атаулары: [`docs/CANVAS.md`](docs/CANVAS.md). Хостинг: [`docs/DEPLOY.md`](docs/DEPLOY.md).
