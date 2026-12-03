# AI медиа: не жасалды және қалай ауыстыруға болады

## 1. Осы нұсқада нақты жасалған материалдар

| Материал | Файл | Қалай жасалды |
|---|---|---|
| 9 AI иллюстрация (SVG) | `assets/img/ai/*.svg` | Claude (Anthropic) жазған процедуралық генератор `tools/art.py` |
| Бейнеролик, 97 с, 1280×720, қазақша мәтін + субтитр | `assets/video/ecotech-film.mp4`, `ecotech-film.kk.vtt` | Claude жазған `tools/video.py` (Pillow анимациясы + FFmpeg монтажы) |
| Фондық музыка, 2:06, MP3 | `assets/audio/eco-ambient.mp3` | Claude жазған алгоритмдік композиция `tools/music.py` (NumPy синтезі) |

Барлығын қайта жасау: `npm run media` (Python 3, NumPy, SciPy, Pillow, FFmpeg, rsvg-convert қажет).

**Адалдық ескертпесі:** Midjourney, DALL·E, Sora, Runway, Suno, Udio сияқты растрлық/видео/музыкалық генеративті модельдер бұл нұсқада **қолданылмаған**. Қорғауда «материалдарды Claude AI моделі код арқылы жасады» деп айту дұрыс.

## 2. Қосымша: нейрожелілік генераторларға арналған дайын промпттар

Егер оқытушы растрлық AI суреттерді талап етсе, төмендегі промпттарды қолданып, нәтижені **дәл сол атаумен** (`.webp` немесе `.png`) сақтаңыз да, `js/data/media.js` файлындағы `file` өрісін жаңа кеңейтімге ауыстырыңыз.

| № | Файл атауы | Промпт (ағылшынша — генераторлар жақсы түсінеді) |
|---|---|---|
| 1 | `eco-city-future` | Futuristic eco-friendly city in Kazakhstan, vertical gardens on glass skyscrapers, green rooftops, electric tram, wind turbines on the horizon, clean blue sky, soft morning light, premium editorial illustration, emerald and white palette, 16:10 |
| 2 | `kz-solar-wind` | Vast Kazakh steppe at golden sunset, rows of solar panels, tall wind turbines, distant Tian Shan mountains, a traditional yurt, cinematic wide shot, warm and calm, 16:10 |
| 3 | `smart-recycling` | Smart recycling facility, AI camera scanning waste on a conveyor belt, robotic arm sorting plastic, paper, glass and metal into colour-coded bins, clean modern interior, isometric illustration, 16:10 |
| 4 | `air-monitoring` | City skyline in winter smog, IoT air quality sensors on poles emitting signal waves, a drone measuring air, floating AQI dashboard hologram, digital overlay, 16:10 |
| 5 | `nature-ai-harmony` | A glowing green leaf whose veins turn into circuit board traces, surrounded by a neural network constellation, dark forest background, harmony of nature and artificial intelligence, 16:10 |
| 6 | `green-future-kz` | Green future of Kazakhstan, modern skyline inspired by Astana with parks and rivers, clean air, wind turbines, people walking and cycling, bright optimistic daylight, 16:10 |

**Видео (Sora / Runway / Kling, 1–3 мин):** «Экология және цифрлық технологиялар: Қазақстанның жасыл болашағы» — сахналар: смог басқан қала → AQI датчиктері → еріп жатқан мұздықтар → дала дағы күн және жел станциялары → ақылды қала деректері → жасанды интеллект желісі → жасыл болашақ. Қазақша дикторлық мәтінді `tools/video.py` ішіндегі `SCENES[*].sub` өрістерінен алыңыз (TTS үшін ElevenLabs көптілді моделі қолайлы). Файлды `assets/video/ecotech-film.mp4` атымен ауыстырыңыз.

**Музыка (Suno / Udio / ElevenLabs Music):** `calm ambient instrumental, soft synth pads, gentle plucked arpeggio in A minor pentatonic, light wind of the steppe, hopeful, no vocals, 72 bpm, 2 minutes`. Файлды `assets/audio/eco-ambient.mp3` атымен ауыстырыңыз.

Ауыстырғаннан кейін `media.html` ішіндегі «Жасалу жолы» белгілері мен есептегі AI құралдары кестесін сәйкесінше түзетіңіз.
