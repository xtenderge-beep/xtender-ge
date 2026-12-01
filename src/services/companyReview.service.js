// Отзывы со страницы подтверждённой компании (docs/company-pages.md): вопросы вместо одной звезды, один отзыв с номера,
// публикует модератор кнопкой в Telegram (lr:ok:<id> / lr:hide:<id>). Право на отзыв проверяет companyPage.submitReview.
const pool = require('../config/db');
const COPY = require('../config/company-review-copy');
const LANGS = ['ka', 'ru', 'en'];
const pick = (v, list) => (list.includes(v) ? v : '');

async function save(row, master, { phone, lang, rating, price_paid, price_match, on_time, comment } = {}) {
  const stars = Number(rating);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { error: 'invalid' };
  const text = String(comment || '').replace(/\s+/g, ' ').trim().slice(0, 1000);
  if (require('../config/phoneInText').hasPhone(text)) return { error: 'phone_in_text' };
  const n = Number(price_paid), paid = Number.isInteger(n) && n > 0 && n < 100000 ? n : null;
  const match = pick(price_match, ['yes', 'higher', 'lower']), onTime = pick(on_time, ['yes', 'no']);
  if ((await pool.query('SELECT id FROM listing_reviews WHERE prospect_id = $1 AND phone = $2', [row.id, phone])).rows.length) return { error: 'already' };
  let saved;
  try {
    saved = (await pool.query(`INSERT INTO listing_reviews (prospect_id, phone, rating, price_paid, price_match, on_time, comment, lang)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`, [row.id, phone, stars, paid, match, onTime, text, LANGS.includes(lang) ? lang : 'ka'])).rows[0];
  } catch (e) {
    if (e.code === '23505') return { error: 'already' };
    throw e;
  }
  const bits = [match && COPY.ru.priceMatch[match], onTime && COPY.ru.onTime[onTime], paid && `заплатили ${paid} ₾`].filter(Boolean);
  await require('./telegram.service').notifyModeratorText(
    `⭐ Отзыв о компании ${master.name} (/company/${row.slug}): ${[stars + '/5', ...bits].join(', ')}${text ? '\n' + text : ''}`,
    { inline_keyboard: [[{ text: '✅ Опубликовать', callback_data: 'lr:ok:' + saved.id }, { text: '🚫 Скрыть', callback_data: 'lr:hide:' + saved.id }]] });
  return { ok: true };
}

async function moderate(id, action) {
  if (!/^\d{1,9}$/.test(String(id)) || !['ok', 'hide'].includes(action)) return null;
  const row = (await pool.query('SELECT id FROM listing_reviews WHERE id = $1', [Number(id)])).rows[0];
  if (!row) return null;
  const status = action === 'ok' ? 'approved' : 'hidden';
  await pool.query('UPDATE listing_reviews SET status = $2, moderated_at = NOW() WHERE id = $1', [row.id, status]);
  return status;
}

module.exports = { save, moderate };
