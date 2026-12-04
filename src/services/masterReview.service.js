// Отзывы о мастерах каталога (владелец 2026-12-04: «явную кнопку оставить отзыв или звёздочки, чтобы пользователи
// мотивировались оставлять отзывы»). Звёзды «Звонили? Оцените» на карточках ведут на страницу мастера (?rate=N#review).
// Честно: отзыв оставляет только тот, кто открыл номер этого мастера на xtender — частник (k<id>) по отметке открытия
// номера с этого браузера (khelosani_events), исполнитель xtender (m<id>) по подтверждённому номеру
// (catalog_contact_access). Один отзыв с номера; публикует модератор кнопкой в Telegram (kr:ok:<id> / kr:hide:<id>).
const pool = require('../config/db');
const LANGS = ['ka', 'ru', 'en'];
const VISITOR_RE = /^[a-f0-9]{32}$/;
const refOf = id => (/^m\d{1,9}$/.test(String(id)) ? String(id) : 'k' + id);

let stats = new Map(), statsAt = 0;
// Средняя и число опубликованных отзывов по всем мастерам (для карточек в списках).
async function load(force = false) {
  if (!force && Date.now() - statsAt < 5 * 60 * 1000) return stats;
  try {
    stats = new Map((await pool.query("SELECT master_ref, AVG(rating)::float AS avg, COUNT(*)::int AS n FROM khelosani_reviews WHERE status = 'approved' GROUP BY master_ref")).rows
      .map(r => [r.master_ref, { avg: Math.round(r.avg * 10) / 10, n: r.n }]));
    statsAt = Date.now();
  } catch (_) { /* нет таблицы в тестовой базе */ }
  return stats;
}
const statOf = ref => stats.get(ref) || null;

async function list(ref) {
  try {
    return (await pool.query("SELECT rating, comment, created_at FROM khelosani_reviews WHERE master_ref = $1 AND status = 'approved' ORDER BY created_at DESC LIMIT 30", [ref])).rows;
  } catch (_) { return []; }
}

async function contacted(ref, { phone, visitor }) {
  if (ref[0] === 'm') return (await pool.query('SELECT 1 FROM catalog_contact_access WHERE master_id = $1 AND caller_phone = $2 LIMIT 1', [Number(ref.slice(1)), phone])).rows.length > 0;
  if (!visitor || !VISITOR_RE.test(visitor)) return false;
  return (await pool.query("SELECT 1 FROM khelosani_events WHERE master_id = $1 AND kind = 'contact' AND visitor = $2 LIMIT 1", [ref.slice(1), visitor])).rows.length > 0;
}

async function save(id, name, { phone, visitor, rating, comment, lang } = {}) {
  const ref = refOf(id);
  const stars = Number(rating);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { error: 'invalid' };
  if (!phone) return { error: 'phone' };
  if (!await contacted(ref, { phone, visitor })) return { error: 'no_contact' };
  const text = String(comment || '').replace(/\s+/g, ' ').trim().slice(0, 1000);
  if (require('../config/phoneInText').hasPhone(text)) return { error: 'phone_in_text' };
  if ((await pool.query('SELECT id FROM khelosani_reviews WHERE master_ref = $1 AND phone = $2', [ref, phone])).rows.length) return { error: 'already' };
  let saved;
  try {
    saved = (await pool.query('INSERT INTO khelosani_reviews (master_ref, phone, rating, comment, lang) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [ref, phone, stars, text, LANGS.includes(lang) ? lang : 'ka'])).rows[0];
  } catch (e) {
    if (e.code === '23505') return { error: 'already' };
    throw e;
  }
  await require('./telegram.service').notifyModeratorText(
    `⭐ Отзыв о мастере ${name} (/khelosani/${id}): ${stars}/5${text ? '\n' + text : ''}`,
    { inline_keyboard: [[{ text: '✅ Опубликовать', callback_data: 'kr:ok:' + saved.id }, { text: '🚫 Скрыть', callback_data: 'kr:hide:' + saved.id }]] });
  return { ok: true };
}

async function moderate(id, action) {
  if (!/^\d{1,9}$/.test(String(id)) || !['ok', 'hide'].includes(action)) return null;
  const row = (await pool.query('SELECT id FROM khelosani_reviews WHERE id = $1', [Number(id)])).rows[0];
  if (!row) return null;
  const status = action === 'ok' ? 'approved' : 'hidden';
  await pool.query('UPDATE khelosani_reviews SET status = $2, moderated_at = NOW() WHERE id = $1', [row.id, status]);
  await load(true);
  return status;
}

module.exports = { refOf, load, statOf, list, save, moderate };
