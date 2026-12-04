const pool = require('../config/db');
const translation = require('./translation.service');

// Заголовки объявлений частных мастеров на языке страницы (владелец 2026-12-04: «на русской версии переводы на
// грузинском»). Объявления написаны по-грузински или по-русски; перевод на остальные языки делается в фоне через
// OpenRouter (тот же переводчик, что для описаний исполнителей) и хранится в khelosani_title_tr. Пока перевода нет —
// показывается оригинал. Перевод нужен только для показа: сами карточки и сборка (khelosani_masters) не меняются.
const LANGS = ['ka', 'ru', 'en'];
const BATCH = 40, PER_RUN = 1500, FIRST_RUN_MS = 90 * 1000, EVERY_MS = 60 * 60 * 1000;
let map = new Map();

async function load() {
  try { map = new Map((await pool.query('SELECT text, tr FROM khelosani_title_tr')).rows.map(r => [r.text, typeof r.tr === 'string' ? JSON.parse(r.tr) : r.tr || {}])); } catch (_) { /* нет таблицы в тестовой базе */ }
  return map.size;
}
// Текст на языке страницы: свой язык — как есть, иначе перевод, если он уже есть.
function tr(text, lang) {
  const t = String(text || '');
  if (!t || translation.detectLang(t) === lang) return t;
  const x = (map.get(t) || {})[lang];
  return translation.fits(x, lang) ? x : t;
}
const missing = (text, lang) => translation.detectLang(text) !== lang && !translation.fits((map.get(text) || {})[lang], lang);

async function backfill(limit = PER_RUN) {
  await load();
  const texts = new Set();
  for (const r of (await pool.query('SELECT data FROM khelosani_masters WHERE removed_at IS NULL')).rows) {
    const d = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
    for (const t of (d && d.titles) || []) if (t && t.text) texts.add(String(t.text).slice(0, 200));
  }
  let done = 0;
  for (const lang of LANGS) {
    const todo = [...texts].filter(t => missing(t, lang)).slice(0, limit);
    for (let i = 0; i < todo.length; i += BATCH) {
      const part = todo.slice(i, i + BATCH), out = await translation.translateList(part, lang);
      if (!out) continue;
      for (let n = 0; n < part.length; n++) {
        if (!translation.fits(out[n], lang)) continue;
        const all = { ...(map.get(part[n]) || {}), [lang]: out[n] };
        await pool.query(`INSERT INTO khelosani_title_tr (text, tr) VALUES ($1, $2::jsonb)
          ON CONFLICT (text) DO UPDATE SET tr = EXCLUDED.tr, updated_at = NOW()`, [part[n], JSON.stringify(all)]);
        map.set(part[n], all);
        done++;
      }
    }
  }
  if (done) console.log(`[title-translation] переведено ${done}`);
  return done;
}

function start() {
  if (!process.env.OPENROUTER_API_KEY) return;
  const run = () => backfill().catch(err => console.error('[title-translation] backfill:', err.message));
  setTimeout(run, FIRST_RUN_MS).unref();
  setInterval(run, EVERY_MS).unref();
}

module.exports = { load, tr, backfill, start };
