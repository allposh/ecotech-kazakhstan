# Хостингке орналастыру нұсқаулығы

Сайт — статикалық (сервер қажет емес). Open-Meteo API браузерден тікелей шақырылады, кілт керек емес.

## 1-нұсқа. GitHub Pages (ұсынылады, тегін)

1. github.com сайтында жаңа **public** репозиторий ашыңыз, мысалы `ecotech-kazakhstan`.
2. Жоба папкасының ішіндегі барлық файлдарды жүктеңіз (`Add file → Upload files`) немесе терминалда:
   ```bash
   git init
   git add .
   git commit -m "EcoTech Kazakhstan"
   git branch -M main
   git remote add origin https://github.com/<логин>/ecotech-kazakhstan.git
   git push -u origin main
   ```
3. Репозиторийде **Settings → Pages → Build and deployment → Source: Deploy from a branch**, Branch: `main`, папка: `/ (root)` → **Save**.
4. 1–2 минуттан кейін сайт мына мекенжайда ашылады: `https://<логин>.github.io/ecotech-kazakhstan/`
5. Осы сілтемені Canvas-қа тапсырыңыз.

> Құрастыру (build) қажет емес: жоба түбіріндегі `index.html` және басқа парақшалар тікелей жұмыс істейді.
> `.env` файлдары `.gitignore` арқылы GitHub-қа жүктелмейді.

## 2-нұсқа. Netlify / Vercel

* **Netlify Drop:** app.netlify.com/drop бетіне жоба папкасын сүйреп апарыңыз — бірден сілтеме береді.
* **Vite жинағымен:** `npm install` → `npm run build` → `dist/` папкасын жүктеңіз.

## 3. Жергілікті іске қосу (емтиханда интернетсіз резерв ретінде)

```bash
cd ecotech-kazakhstan
python3 -m http.server 5173      # немесе: npm install && npm run dev
```
Браузерде: http://localhost:5173

`index.html` файлын тікелей екі рет басу (file://) **жеткіліксіз** — ES-модульдер үшін веб-сервер керек.

## 4. Тілдік модель серверін бөлек орналастыру (міндетті емес)

Сервер (`server/server.js`) API кілтін жасырын сақтайды. Render.com мысалы:

1. Render → New → Web Service → репозиторийді таңдаңыз.
2. Build command: *(бос)*, Start command: `node server/server.js`.
3. Environment: `AI_PROVIDER=anthropic`, `ANTHROPIC_API_KEY=<кілт>` (немесе `AI_PROVIDER=openai`, `OPENAI_API_KEY=<кілт>`), `ALLOWED_ORIGIN=https://<логин>.github.io`.
4. Берілген мекенжайды (мысалы `https://ecotech-ai.onrender.com`) `js/config.js` → `ai.proxyUrl` өрісіне жазып, сайтты қайта жариялаңыз.
5. «AI көмекші» бетінде режим белгісі «Тілдік модель режимі» болып өзгереді.

**Ешқашан** API кілтін `js/config.js` немесе басқа frontend файлына жазбаңыз.
