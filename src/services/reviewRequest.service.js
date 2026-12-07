// Просьба об отзыве через 2 дня после обращения к компании (владелец 2026-12-07: «да, с предупреждением и выключателем»).
// Когда клиент открыл номер компании по коду из SMS (POST /company/:slug/contact), его подтверждённый номер записывается
// сюда на 2 дня вперёд; почасовая задача шлёт одно SMS со ссылкой /company/<slug>?k=<token>. Ссылка — личная: по ней форма
// отзыва знает, кто и кому звонил, и второй код из SMS не просит. Выключатель — /admin/settings («review_request_sms»),
// по умолчанию выключено; выключение останавливает и уже запланированные. Пока выключено, номера не записываются.
const crypto = require('crypto');
const pool = require('../config/db');
const settings = require('./settings.service');

const DELAY_MS = 2 * 24 * 3600 * 1000;
const STALE_MS = 7 * 24 * 3600 * 1000;      // не отправленное за 7 дней после срока уже не нужно
const PER_PHONE_MS = 30 * 24 * 3600 * 1000; // одному номеру — не чаще раза в 30 дней
const FROM_HOUR = 10, TO_HOUR = 20;         // время Тбилиси (UTC+4): людям пишем только в рабочее время
const TOKEN_RE = /^[a-f0-9]{36}$/;

const tbilisiHour = (now = new Date()) => new Date(now.getTime() + 4 * 3600 * 1000).getUTCHours();
const inSendWindow = now => { const h = tbilisiHour(now); return h >= FROM_HOUR && h < TO_HOUR; };

// Записывает просьбу после открытия контакта. Нет выключателя, компании, номера или метки браузера — ничего не делает.
async function schedule({ slug, phone, visitor, lang, now = new Date() }) {
  if (!phone || !visitor || !/^[a-f0-9]{32}$/.test(visitor)) return null;
  if (!await settings.getReviewRequestSms()) return null;
  const prospect = (await pool.query('SELECT id FROM outreach_prospects WHERE slug = $1 AND listed_at IS NOT NULL AND removed_at IS NULL', [slug])).rows[0];
  if (!prospect) return null;
  if ((await pool.query('SELECT id FROM listing_reviews WHERE prospect_id = $1 AND phone = $2', [prospect.id, phone])).rows.length) return null;
  const token = crypto.randomBytes(18).toString('hex');
  try {
    await pool.query(`INSERT INTO listing_review_requests (prospect_id, phone, visitor, lang, token, due_at) VALUES ($1, $2, $3, $4, $5, $6)`,
      [prospect.id, phone, visitor, ['ka', 'ru', 'en'].includes(lang) ? lang : 'ka', token, new Date(now.getTime() + DELAY_MS)]);
    return token;
  } catch (err) {
    if (err.code === '23505') return null; // уже есть просьба на эту пару компания+номер
    throw err;
  }
}

// Личная ссылка из SMS: кто это, если токен относится именно к этой компании. Нет такой — null.
async function byToken(slug, token) {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null;
  const row = (await pool.query(`SELECT r.id, r.phone, r.visitor, r.status FROM listing_review_requests r
    JOIN outreach_prospects p ON p.id = r.prospect_id WHERE r.token = $1 AND p.slug = $2`, [token, String(slug)])).rows[0];
  return row || null;
}

async function markDone(id) {
  await pool.query("UPDATE listing_review_requests SET status = 'done' WHERE id = $1", [id]);
}

const linkFor = (r, slug) => `${require('../config/url').getBaseUrl()}${r.lang === 'ka' ? '' : '/' + r.lang}/company/${slug}?k=${r.token}#reviews`;

// Отправляет всё, чей срок пришёл. Возвращает счётчики (для тестов и журнала).
async function runDue({ now = new Date(), send = null } = {}) {
  const out = { sent: 0, skipped: 0, waiting: 0 };
  if (!await settings.getReviewRequestSms()) return out;
  if (!inSendWindow(now)) return out;
  const sms = send || ((phone, text) => require('./sms.service').sendOrderNotification(phone, text, { kind: 'transactional', purpose: 'company_review_request' }));
  const due = (await pool.query(`SELECT r.*, p.slug, p.listed_at, p.removed_at FROM listing_review_requests r JOIN outreach_prospects p ON p.id = r.prospect_id
    WHERE r.status = 'waiting' AND r.due_at <= $1 ORDER BY r.due_at LIMIT 50`, [now])).rows;
  for (const r of due) {
    const skip = async () => { await pool.query("UPDATE listing_review_requests SET status = 'skipped' WHERE id = $1", [r.id]); out.skipped++; };
    if (now.getTime() - new Date(r.due_at).getTime() > STALE_MS || !r.listed_at || r.removed_at) { await skip(); continue; }
    if ((await pool.query('SELECT id FROM listing_reviews WHERE prospect_id = $1 AND phone = $2', [r.prospect_id, r.phone])).rows.length) { await markDone(r.id); continue; }
    const recent = (await pool.query("SELECT id FROM listing_review_requests WHERE phone = $1 AND status = 'sent' AND sent_at > $2 LIMIT 1", [r.phone, new Date(now.getTime() - PER_PHONE_MS)])).rows;
    if (recent.length) { await skip(); continue; }
    try {
      await sms(r.phone, require('../config/service-message-copy').sms('companyReviewInvite', { link: linkFor(r, r.slug) }));
      await pool.query("UPDATE listing_review_requests SET status = 'sent', sent_at = $2 WHERE id = $1", [r.id, now]);
      out.sent++;
    } catch (err) {
      console.error('[review-request] send failed:', err.message);
      out.waiting++; // останется в очереди до следующего часа
    }
  }
  return out;
}

let timer = null;
function start() {
  if (timer) return;
  const run = () => runDue().catch(err => console.error('[review-request]', err.message));
  setTimeout(run, 2 * 60 * 1000).unref();
  timer = setInterval(run, 3600 * 1000);
  timer.unref();
}

module.exports = { schedule, byToken, markDone, runDue, start, inSendWindow, DELAY_MS, FROM_HOUR, TO_HOUR };
