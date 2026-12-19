// Бот для владельцев карточек: подписка по ссылке own_<slug>, номер совпал/не совпал, правка уходит модераторам, заявки — по
// желанию и «стоп», удаление, ответ модератора; чужой и неизвестная карточка ничего не получают.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
process.env.DOMAIN = 'xtender.ge';
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
const stub = (p, exports) => { require.cache[require.resolve(p)] = { exports }; };
stub('../src/config/db', pool);
const sent = [], mods = [], copies = [];
stub('../src/services/telegram.service', { sendToChat: async (id, t, m) => sent.push({ id: String(id), t, m }), notifyModeratorText: async (t, m) => mods.push({ t, m }), copyToModerators: async (c, m) => copies.push([c, m]), answerCallback: async () => {}, contactKeyboard: l => ({ l }) });
const bot = require('../src/services/ownerBot.service');
const msg = (text, extra = {}) => ({ message_id: 7, text, chat: { id: 50 }, from: { id: 50, first_name: 'Nino', language_code: 'ru' }, ...extra });
(async () => {
  await pool.query("INSERT INTO outreach_prospects (name, phone, phones_extra, website, slug, preview_token) VALUES ('Gorgia', '+995555000001', '+995555000002', 'https://gorgia.ge', 'gorgia', 'abc')");
  assert.ok(bot.isStart('/start own_gorgia') && !bot.isStart('/start abc'));
  assert.equal(await bot.onMessage(msg('привет')), false, 'чужой');
  await bot.start(msg('/start own_net')); assert.ok(sent.at(-1).t.includes('Не нашли'));
  await bot.start(msg('/start own_gorgia'));
  assert.ok(sent.some(s => s.t.includes('/ru/company/gorgia')) && sent.at(-1).m.l && mods.length === 1);
  await bot.start(msg('/start own_gorgia')); assert.equal((await pool.query('SELECT * FROM listing_owners')).rows.length, 1);
  assert.equal(await bot.onContact(msg(''), '+995599999999'), true); assert.ok(mods.at(-1).t.includes('позвоните компании'));
  await bot.onContact(msg(''), '+995555000002'); assert.equal((await pool.query('SELECT verified FROM listing_owners')).rows[0].verified, true);
  assert.equal(await bot.onMessage(msg('Работаем с 9 до 7')), true);
  assert.ok(mods.at(-1).t.includes('Работаем с 9 до 7') && mods.at(-1).t.includes('номер совпал') && mods.at(-1).m.inline_keyboard[0][0].callback_data.startsWith('ow:reply:'));
  await bot.onMessage(msg(undefined, { photo: [{}], caption: 'логотип' })); assert.equal(copies.length, 1);
  const tap = a => bot.onButton({ id: 1, data: 'ow:' + a, from: { id: 50 }, message: { chat: { id: 50 } } });
  await tap('leads'); assert.equal((await pool.query('SELECT wants_leads FROM listing_owners')).rows[0].wants_leads, true);
  await bot.onMessage(msg('СТОП')); assert.equal((await pool.query('SELECT wants_leads FROM listing_owners')).rows[0].wants_leads, false);
  await tap('remove'); assert.equal((await pool.query("SELECT kind FROM listing_requests")).rows[0].kind, 'remove');
  const id = (await pool.query('SELECT id FROM listing_owners')).rows[0].id;
  assert.equal(await bot.reply(id, 'Исправили'), true); assert.equal(sent.at(-1).t, 'Исправили'); assert.equal(await bot.reply(999, 'x'), false);
  // Подтверждение модератором (2026-12-19): кнопка под сообщением, пометка уходит, компании — сообщение, повтор — ничего.
  const row = (await pool.query('SELECT id, prospect_id FROM listing_owners')).rows[0];
  const confirmedAt = async () => (await pool.query('SELECT owner_confirmed_at FROM outreach_prospects')).rows[0].owner_confirmed_at;
  assert.equal(mods.at(-1).m.inline_keyboard[1][0].callback_data, `ow:confirm:${row.prospect_id}:${row.id}`);
  // Через настоящий вебхук: нажать может только модератор.
  process.env.TELEGRAM_MODERATOR_CHAT_ID = '1000';
  stub('../src/config/redis', new (require('ioredis-mock'))());
  const { telegramWebhook } = require('../src/controllers/order.controller');
  const press = async (data, chat) => telegramWebhook({ headers: {}, body: { callback_query: { id: 'cb', data, from: { id: chat }, message: { chat: { id: chat } } } } }, { sendStatus() {} });
  await press(`ow:confirm:${row.prospect_id}:${row.id}`, 50);
  assert.equal(await confirmedAt(), null, 'владелец сам себя не подтверждает');
  const before = sent.length;
  await press(`ow:confirm:${row.prospect_id}:${row.id}`, 1000);
  assert.ok(await confirmedAt());
  assert.ok(sent.slice(before).some(s => s.id === '50' && s.t.includes('подтверждена') && s.t.includes('/ru/company/gorgia')), 'компании — сообщение');
  assert.ok(mods.at(-1).t.includes('Страница подтверждена'));
  assert.equal(mods.at(-1).m.inline_keyboard[0][0].callback_data, `ow:unconfirm:${row.prospect_id}:${row.id}`);
  assert.equal(await bot.setConfirmed(row.prospect_id, row.id, true), null, 'повтор ничего не делает');
  await press(`ow:unconfirm:${row.prospect_id}:${row.id}`, 1000);
  assert.equal(await confirmedAt(), null);
  // Без Telegram (форма «мы позвоним»): подтверждается страница, писать некому.
  const sentNow = sent.length;
  assert.ok(await bot.setConfirmed(row.prospect_id, 0, true));
  assert.equal(sent.length, sentNow);
  console.log('owner-bot: ok');
})().catch(e => { console.error(e); process.exit(1); });
