// Владелец карточки компании в Telegram (владелец сайта 2026-12-02): по ссылке из письма t.me/<бот>?start=own_<slug> человек
// подписывается, проверяет данные, пишет, что исправить, и может попросить заявки. Правят модераторы; ответ идёт сюда же.
// Хозяином считаем того, чей номер (кнопкой «поделиться») есть на карточке; иначе модератор звонит компании.
const pool = require('../config/db');
const COPY = require('../config/owner-bot-copy');
const { localizedPath } = require('../config/seo');
const { getBaseUrl } = require('../config/url');
const telegram = require('./telegram.service');
// Журнал шагов владельца (ownerEvents): здесь без отдельной строки модератору — tell() ниже и так ему пишет.
const events = require('./ownerEvents.service');

const langOf = from => { const l = String(from && from.language_code || '').slice(0, 2); return COPY[l] ? l : 'ka'; };
const digits = v => String(v || '').replace(/\D/g, '').slice(-9);
const STOP = /^\s*(стоп|stop|სტოპ)\s*$/i;

async function prospectBySlug(slug) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? (await pool.query('SELECT * FROM outreach_prospects WHERE slug = $1 AND removed_at IS NULL', [slug])).rows[0] : null;
}
const ownerOf = async id => (await pool.query(`SELECT o.*, p.slug, p.phone AS company_phone, p.phones_extra, p.owner_confirmed_at, COALESCE(p.display_name, p.name) AS company FROM listing_owners o
  JOIN outreach_prospects p ON p.id = o.prospect_id WHERE o.telegram_id = $1 ORDER BY o.updated_at DESC LIMIT 1`, [String(id)])).rows[0] || null;
const ownerById = async id => (await pool.query('SELECT * FROM listing_owners WHERE id = $1', [Number(id)])).rows[0] || null;

// Кнопка модератора под сообщением о компании: подтвердить страницу или снять подтверждение.
// ownerId 0 — компания пришла без бота (форма «мы позвоним» на странице).
const confirmButton = (prospectId, ownerId, confirmed) => confirmed
  ? { text: '↩️ Снять подтверждение', callback_data: `ow:unconfirm:${prospectId}:${ownerId}` }
  : { text: '✅ Подтвердить страницу', callback_data: `ow:confirm:${prospectId}:${ownerId}` };

const isStart = text => /^\/start own_/.test(text || '');
const replyButton = ownerId => ({ text: '✍️ Ответить', callback_data: 'ow:reply:' + ownerId });
async function tell(owner, text) {
  await telegram.notifyModeratorText(`🏢 ${owner.company} (/company/${owner.slug})${owner.verified ? ' · номер совпал' : ''}\n${text}`,
    { inline_keyboard: [[replyButton(owner.id)], [confirmButton(owner.prospect_id, owner.id, owner.owner_confirmed_at)]] });
}
// Кому модератор отвечает свайпом: по кнопкам того сообщения, на которое он отвечает (под каждым сообщением о компании они
// есть). null — сообщение не о компании; 0 — компания без чата с ботом.
function ownerIdFromReply(replied) {
  for (const button of (replied?.reply_markup?.inline_keyboard || []).flat()) {
    const found = /^ow:(?:reply|(?:un)?confirm:\d+):(\d+)$/.exec(button.callback_data || '');
    if (found) return Number(found[1]);
  }
  return null;
}
const companyOf = async ownerId => (await pool.query(`SELECT COALESCE(p.display_name, p.name) AS company FROM listing_owners o
  JOIN outreach_prospects p ON p.id = o.prospect_id WHERE o.id = $1`, [Number(ownerId)])).rows[0]?.company || null;
// true — первый раз по этому ключу за seconds секунд.
const once = async (key, seconds) => Boolean(await require('../config/redis').set(key, '1', 'EX', seconds, 'NX'));

// Модератор подтверждает страницу (on = true) или снимает подтверждение. С подтверждённой страницы уходит пометка
// «не подтверждена», компании приходит сообщение в бот. Повторное нажатие ничего не меняет и никому не пишет (null).
async function setConfirmed(prospectId, ownerId, on) {
  if (!/^\d{1,9}$/.test(String(prospectId))) return null;
  const p = (await pool.query(`UPDATE outreach_prospects SET owner_confirmed_at = ${on ? 'NOW()' : 'NULL'}
    WHERE id = $1 AND removed_at IS NULL AND owner_confirmed_at IS ${on ? '' : 'NOT '}NULL RETURNING id, slug, name, display_name`, [Number(prospectId)])).rows[0];
  if (!p) return null;
  const found = /^[1-9]\d{0,8}$/.test(String(ownerId)) ? await ownerById(ownerId) : null;
  const owner = found && found.prospect_id === p.id ? found : null;
  if (on) {
    await events.record(p.id, 'page_confirmed');
    if (owner && owner.chat_id) await telegram.sendToChat(owner.chat_id, COPY[owner.lang].pageConfirmed(getBaseUrl() + localizedPath(owner.lang, '/company/' + p.slug)));
  }
  await telegram.notifyModeratorText(`${on ? '✅ Страница подтверждена' : '↩️ Подтверждение снято'}: ${p.display_name || p.name} (/company/${p.slug})`,
    { inline_keyboard: [[confirmButton(p.id, owner ? owner.id : 0, on)]] });
  return p;
}

async function start(message) {
  const slug = message.text.trim().split(/\s+/)[1].replace(/^own_/, ''), from = message.from || {}, lang = langOf(from), k = COPY[lang];
  const p = await prospectBySlug(slug);
  if (!p) { await telegram.sendToChat(message.chat.id, k.unknown); return; }
  const had = (await pool.query('SELECT id FROM listing_owners WHERE prospect_id = $1 AND telegram_id = $2', [p.id, String(from.id)])).rows[0];
  if (had) await pool.query('UPDATE listing_owners SET updated_at = NOW(), lang = $2 WHERE id = $1', [had.id, lang]);
  else await pool.query('INSERT INTO listing_owners (prospect_id, telegram_id, chat_id, person, lang) VALUES ($1, $2, $3, $4, $5)', [p.id, String(from.id), String(message.chat.id), String([from.first_name, from.username && '@' + from.username].filter(Boolean).join(' ')).slice(0, 80), lang]);
  await telegram.sendToChat(message.chat.id, k.hello(p.display_name || p.name, getBaseUrl() + localizedPath(lang, '/company/' + p.slug)),
    { inline_keyboard: [[{ text: k.ok, callback_data: 'ow:ok' }], [{ text: k.leads, callback_data: 'ow:leads' }], [{ text: k.remove, callback_data: 'ow:remove' }]] });
  await telegram.sendToChat(message.chat.id, k.askPhone, telegram.contactKeyboard(k.contact));
  if (!had) await tell(await ownerOf(from.id), 'Пришли в бот по своей ссылке.');
  await events.record(p.id, 'bot_start');
}

// Номер, которым поделились кнопкой (свой — проверяет order.controller). true — это владелец карточки.
async function onContact(message, phone) {
  const o = await ownerOf(message.from.id);
  if (!o) return false;
  const known = [o.company_phone, ...String(o.phones_extra || '').split(',')].map(digits).filter(Boolean), match = known.includes(digits(phone));
  await pool.query('UPDATE listing_owners SET phone = $2, verified = $3, updated_at = NOW() WHERE id = $1', [o.id, phone, match]);
  await telegram.sendToChat(message.chat.id, match ? COPY[o.lang].matched : COPY[o.lang].notMatched, { remove_keyboard: true });
  await tell({ ...o, verified: match }, match ? 'Поделились номером, он есть на карточке.' : `Поделились номером ${phone}, на карточке его нет: позвоните компании.`);
  await events.record(o.prospect_id, 'phone_shared', { detail: match ? 'matched' : 'not_matched' });
  return true;
}

// Всё, что пишет владелец, — модераторам: текст строкой о компании; фото, файл, голосовое, видео, место — ещё и копией с
// кнопкой ответа. true — обработано.
async function onMessage(message) {
  const o = await ownerOf((message.from || {}).id);
  if (!o) return false;
  const k = COPY[o.lang], text = String(message.text || message.caption || '').trim();
  if (STOP.test(text)) {
    await pool.query('UPDATE listing_owners SET wants_leads = false, updated_at = NOW() WHERE telegram_id = $1', [String(message.from.id)]);
    await telegram.sendToChat(message.chat.id, k.stop);
    await tell(o, 'Отключили заявки.');
    return true;
  }
  // Длинный текст (прайс) в строку о компании не влезает — он тоже уходит копией целиком.
  const long = text.length > 3500, copy = !message.text || long;
  if (copy) await telegram.copyToModerators(message.chat.id, message.message_id, { inline_keyboard: [[replyButton(o.id)]] });
  // Альбом приходит по сообщению на фото: строка о компании — одна на альбом.
  if (!message.media_group_id || await once('ow_album:' + message.media_group_id, 600)) {
    await tell(o, [copy && (long ? 'Длинное сообщение, целиком выше.' : 'Прислали вложение (выше).'), text.slice(0, 3500)].filter(Boolean).join('\n'));
  }
  // «Получили» — не чаще раза в 12 часов: в живой переписке автоответ на каждую фразу мешает.
  if (await once('ow_ack:' + o.id, 12 * 60 * 60)) await telegram.sendToChat(message.chat.id, k.got);
  return true;
}

async function onButton(callback) {
  const o = await ownerOf(callback.from && callback.from.id), action = callback.data.split(':')[1];
  await telegram.answerCallback(callback.id, '');
  if (!o) return;
  const k = COPY[o.lang], chat = callback.message.chat.id;
  if (action === 'ok') { await pool.query('UPDATE listing_owners SET confirmed_at = NOW(), updated_at = NOW() WHERE id = $1', [o.id]); await telegram.sendToChat(chat, k.okDone); await tell(o, 'Данные верны.'); }
  if (action === 'leads') { await pool.query('UPDATE listing_owners SET wants_leads = true, leads_at = NOW(), updated_at = NOW() WHERE id = $1', [o.id]); await telegram.sendToChat(chat, k.leadsDone); await tell(o, 'Хотят получать заявки.'); }
  const step = { ok: 'confirmed', leads: 'wants_leads', remove: 'remove_request' }[action];
  if (step) await events.record(o.prospect_id, step);
  if (action === 'remove') { await pool.query('INSERT INTO listing_requests (prospect_id, kind, contact, note) VALUES ($1, $2, $3, $4)', [o.prospect_id, 'remove', String(o.phone || ''), 'из бота']); await telegram.sendToChat(chat, k.removeDone); await tell(o, '🗑 Просят удалить страницу.'); }
}
// Ответ модератора компании: текстом или копией его фото, голосового, файла. null — чата нет; sent = false — Telegram не принял.
async function reply(ownerId, message) {
  const o = await ownerById(ownerId);
  if (!o) return null;
  const sent = message.text ? await telegram.sendToChat(o.chat_id, message.text) : await telegram.copyToChat(o.chat_id, message.chat.id, message.message_id);
  return { sent: sent !== false, company: await companyOf(o.id) };
}
module.exports = { isStart, start, onContact, onMessage, onButton, reply, confirmButton, setConfirmed, ownerIdFromReply, companyOf };
