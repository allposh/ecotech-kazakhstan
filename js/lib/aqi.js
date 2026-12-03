/**
 * Ауа сапасының индексі (AQI) — АҚШ Қоршаған ортаны қорғау агенттігінің (US EPA) шкаласы.
 * Санаттардың шектері: 0–50, 51–100, 101–150, 151–200, 201–300, 301+.
 * PM2.5 үшін 2024 жылғы 6 мамырдан бастап күшіне енген жаңартылған шектер қолданылады.
 * Дереккөз: US EPA (2024). Final Updates to the AQI for Particulate Matter.
 */
export const AQI_STANDARD = 'US EPA AQI (0–500)';

export const AQI_LEVELS = [
  { max: 50, key: 'good', name: 'Жақсы', color: '#00e400', dark: true, advice: 'Ауа сапасы қанағаттанарлық. Сыртта серуендеуге және спортпен айналысуға болады.' },
  { max: 100, key: 'moderate', name: 'Орташа', color: '#ffd500', dark: true, advice: 'Көпшілік үшін қолайлы. Ластануға аса сезімтал адамдар ұзақ ауыр жүктемені азайтқаны жөн.' },
  { max: 150, key: 'usg', name: 'Сезімтал топтар үшін зиянды', color: '#ff7e00', dark: false, advice: 'Балалар, қарттар, демікпе және жүрек ауруы бар адамдар сыртта ұзақ болуды шектеуі керек.' },
  { max: 200, key: 'unhealthy', name: 'Зиянды', color: '#ff0000', dark: false, advice: 'Барлық адамдарға сыртқы белсенділікті азайту ұсынылады; сезімтал топтар үйде болғаны дұрыс.' },
  { max: 300, key: 'very', name: 'Өте зиянды', color: '#8f3f97', dark: false, advice: 'Денсаулыққа ескерту: сыртта болуды барынша шектеңіз, бөлмеде ауа тазартқыш қолданыңыз.' },
  { max: Infinity, key: 'hazard', name: 'Қауіпті', color: '#7e0023', dark: false, advice: 'Төтенше жағдай деңгейі: барлық адамдарға сыртқа шықпау және терезелерді жабу ұсынылады.' },
];

export function aqiLevel(aqi) {
  if (aqi === null || aqi === undefined || Number.isNaN(aqi)) return null;
  return AQI_LEVELS.find((l) => aqi <= l.max);
}

/** AQI мәнінің шкаладағы пайыздық орны (сақина диаграммасы үшін, 0–300 → 0–100%) */
export const aqiPercent = (aqi) => Math.max(0, Math.min(100, (aqi / 300) * 100));

/* Концентрацияны AQI-ға айналдыру шектері: [C_low, C_high, I_low, I_high] */
const BP = {
  pm25: [[0, 9.0, 0, 50], [9.1, 35.4, 51, 100], [35.5, 55.4, 101, 150], [55.5, 125.4, 151, 200], [125.5, 225.4, 201, 300], [225.5, 325.4, 301, 500]],
  pm10: [[0, 54, 0, 50], [55, 154, 51, 100], [155, 254, 101, 150], [255, 354, 151, 200], [355, 424, 201, 300], [425, 604, 301, 500]],
};

/** EPA сызықтық интерполяция формуласы: I = (Ih−Il)/(Ch−Cl)·(C−Cl)+Il */
export function concToAqi(pollutant, conc) {
  const table = BP[pollutant];
  if (!table || conc === null || conc === undefined || Number.isNaN(conc)) return null;
  const c = pollutant === 'pm25' ? Math.floor(conc * 10) / 10 : Math.floor(conc);
  const row = table.find(([lo, hi]) => c >= lo && c <= hi) || (c > table.at(-1)[1] ? table.at(-1) : table.find(([, hi]) => c <= hi));
  if (!row) return null;
  const [cl, ch, il, ih] = row;
  return Math.min(500, Math.round(((ih - il) / (ch - cl)) * (Math.min(c, ch) - cl) + il));
}

/** ДДҰ (WHO) 2021 жылғы ауа сапасы бойынша нұсқаулығының тәуліктік мәндері, мкг/м³ */
export const WHO_24H = { pm2_5: 15, pm10: 45, nitrogen_dioxide: 25, carbon_monoxide: 4000 };
export const WHO_ANNUAL = { pm2_5: 5, pm10: 15, nitrogen_dioxide: 10 };

export const POLLUTANTS = {
  pm2_5: { label: 'PM2.5', unit: 'мкг/м³', desc: 'Диаметрі 2,5 мкм-ден кіші ұсақ бөлшектер — өкпенің терең бөліктеріне және қанға өтеді.' },
  pm10: { label: 'PM10', unit: 'мкг/м³', desc: 'Диаметрі 10 мкм-ден кіші бөлшектер: шаң, күйе, құрылыс шаңы.' },
  carbon_monoxide: { label: 'CO (көміртек тотығы)', unit: 'мкг/м³', desc: 'Отынның толық жанбауынан пайда болатын түссіз, иіссіз газ.' },
  nitrogen_dioxide: { label: 'NO₂ (азот диоксиді)', unit: 'мкг/м³', desc: 'Негізінен автокөлік пен жылу станцияларының түтінінен шығады.' },
  ozone: { label: 'O₃ (озон)', unit: 'мкг/м³', desc: 'Жерге жақын озон — күн сәулесі әсерінен түзілетін екінші реттік ластағыш.' },
  sulphur_dioxide: { label: 'SO₂ (күкірт диоксиді)', unit: 'мкг/м³', desc: 'Көмір мен мазут жағудан және металлургиядан бөлінеді.' },
};
