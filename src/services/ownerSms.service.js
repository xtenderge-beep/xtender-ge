// Подтверждение страницы компании кодом по SMS (владелец сайта 2026-12-02: «два варианта — по SMS и по Telegram»).
// Код уходит на мобильный номер компании с этой же страницы: кто его ввёл, тот держит в руках телефон компании.
// Дальше те же три выбора, что в боте владельцев: «всё верно», «хочу заявки», «удалить страницу».
// Модератору — сообщение в Telegram, в журнал шагов (ownerEvents) — sms_sent, sms_verified и выбор.
const crypto = require('crypto');
const pool = require('../config/db');
const redis = require('../config/redis');
const otp = require('./otp.service');
const events = require('./ownerEvents.service');

// listing_owners.telegram_id у владельцев, подтвердивших по SMS: одна такая строка на компанию.
const SMS_OWNER = 'sms';
// Запросов кода с одного адреса в час. Сверх этого otp.service сам не шлёт больше 3 SMS в час на один номер.
const IP_LIMIT = 6;
const GRANT_TTL = 3600;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Мобильный номер компании (+9955…): основной, иначе первый мобильный из дополнительных. Стационарный SMS не примет.
function mobileOf(row) {
  if (!row) return null;
  for (const raw of [row.phone, ...String(row.phones_extra || '').split(',')]) {
    const d = String(raw || '').replace(/\D/g, '').slice(-9);
    if (/^5\d{8}$/.test(d)) return '+995' + d;
  }
  return null;
}

const prospect = async slug => typeof slug === 'string' && SLUG.test(slug)
  ? (await pool.query('SELECT * FROM outreach_prospects WHERE slug = $1 AND removed_at IS NULL', [slug])).rows[0] || null : null;
const company = p => p.display_name || p.name;
const tell = (p, text) => require('./telegram.service').notifyModeratorText(`🏢 ${company(p)} (/company/${p.slug}) · по SMS, номер компании\n${text}`);

async function send(slug, ip) {
  const p = await prospect(slug);
  if (!p) return { error: 'not_found' };
  const phone = mobileOf(p);
  if (!phone) return { error: 'no_mobile' };
  const key = `owner_sms_ip:${String(ip || '-').slice(0, 64)}`, count = await redis.incr(key);
  if (count === 1) await redis.expire(key, 3600);
  if (count > IP_LIMIT) return { error: 'rate_limited' };
  const sent = await otp.sendCode(phone, 'owner');
  if (!sent.success) return { error: sent.reason === 'rate_limited' ? 'rate_limited' : 'send_failed' };
  await events.record(p.id, 'sms_sent', { notify: true });
  return { ok: true };
}

// Верный код — владелец: строка в listing_owners и пропуск на выбор (token) на час.
async function verify(slug, code, lang) {
  const p = await prospect(slug), phone = mobileOf(p);
  if (!phone) return { error: 'not_found' };
  if (!/^\d{4}$/.test(String(code || '').trim())) return { error: 'wrong_code' };
  if (!await otp.verifyCode(phone, String(code).trim(), 'owner', { recordConsent: false })) return { error: 'wrong_code' };
  await otp.clearVerified(phone, 'owner');
  lang = ['ka', 'ru', 'en'].includes(lang) ? lang : 'ka';
  const had = (await pool.query('SELECT id FROM listing_owners WHERE prospect_id = $1 AND telegram_id = $2', [p.id, SMS_OWNER])).rows[0];
  if (had) await pool.query('UPDATE listing_owners SET phone = $2, verified = true, lang = $3, updated_at = NOW() WHERE id = $1', [had.id, phone, lang]);
  else await pool.query("INSERT INTO listing_owners (prospect_id, telegram_id, chat_id, phone, verified, lang) VALUES ($1, $2, '', $3, true, $4)", [p.id, SMS_OWNER, phone, lang]);
  const token = crypto.randomBytes(24).toString('hex');
  await redis.set(`owner_sms_grant:${token}`, String(p.id), 'EX', GRANT_TTL);
  await events.record(p.id, 'sms_verified');
  await tell(p, 'Подтвердили страницу кодом из SMS. Ждём выбора: «всё верно», «хочу заявки» или «удалить».');
  return { ok: true, token };
}

const CHOICES = {
  ok: { step: 'confirmed', sql: 'confirmed_at = NOW()', text: 'Данные верны.' },
  leads: { step: 'wants_leads', sql: 'wants_leads = true, leads_at = NOW()', text: 'Хотят получать заявки. Telegram нет — связь по номеру компании.' },
  remove: { step: 'remove_request', sql: null, text: '🗑 Просят удалить страницу.' },
};
async function choose(slug, token, action) {
  const c = Object.hasOwn(CHOICES, action) ? CHOICES[action] : null;
  if (!c || typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token)) return { error: 'invalid' };
  const p = await prospect(slug);
  if (!p || await redis.get(`owner_sms_grant:${token}`) !== String(p.id)) return { error: 'expired' };
  const phone = mobileOf(p);
  if (c.sql) await pool.query(`UPDATE listing_owners SET ${c.sql}, updated_at = NOW() WHERE prospect_id = $1 AND telegram_id = $2`, [p.id, SMS_OWNER]);
  else await pool.query('INSERT INTO listing_requests (prospect_id, kind, contact, note) VALUES ($1, $2, $3, $4)', [p.id, 'remove', phone || '', 'по SMS']);
  if (await events.record(p.id, c.step)) await tell(p, c.text);
  return { ok: true };
}

module.exports = { mobileOf, send, verify, choose };
