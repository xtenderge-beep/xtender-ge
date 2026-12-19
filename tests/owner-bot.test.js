// Бот для владельцев карточек: подписка по ссылке own_<slug>, номер совпал/не совпал, правка уходит модераторам, заявки — по
// желанию и «стоп», удаление, ответ модератора; чужой и неизвестная карточка ничего не получают.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
process.env.DOMAIN = 'xtender.ge';
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
const stub = (p, exports) => { require.cache[require.resolve(p)] = { exports }; };
stub('../src/config/db', pool);
const sent = [], mods = [], copies = [], out = [], asked = [];
let blocked = false; // владелец остановил бота: Telegram не принимает сообщения
stub('../src/services/telegram.service', { sendToChat: async (id, t, m) => { sent.push({ id: String(id), t, m }); return !(blocked && String(id) === '50'); }, notifyModeratorText: async (t, m) => mods.push({ t, m }),
  copyToModerators: async (c, m, k) => copies.push([c, m, k]), copyToChat: async (to, from, m) => { out.push([String(to), from, m]); return true; }, askModerator: async (id, t) => asked.push(t), answerCallback: async () => {}, contactKeyboard: l => ({ l }) });
stub('../src/config/redis', new (require('ioredis-mock'))());
const COPY = require('../src/config/owner-bot-copy');
const bot = require('../src/services/ownerBot.service');
const msg = (text, extra = {}) => ({ message_id: 7, text, chat: { id: 50 }, from: { id: 50, first_name: 'Nino', language_code: 'ru' }, ...extra });
(async () => {
  await pool.query("INSERT INTO outreach_prospects (name, phone, phones_extra, website, slug, preview_token) VALUES ('Gorgia', '+995555000001', '+995555000002', 'https://gorgia.ge', 'gorgia', 'abc')");
  assert.ok(bot.isStart('/start own_gorgia') && !bot.isStart('/start abc'));
  assert.equal(await bot.onMessage(msg('привет')), false, 'чужой');
  await bot.start(msg('/start own_net')); assert.equal(sent.at(-1).t, COPY.ka.unknown);
  await bot.start(msg('/start own_gorgia'));
  assert.ok(sent.some(s => s.t.includes('https://xtender.ge/company/gorgia')) && sent.at(-1).m.l && mods.length === 1, 'по умолчанию по-грузински');
  await bot.onButton({ id: 1, data: 'ow:lang:ru', from: { id: 50 }, message: { chat: { id: 50 } } });
  assert.ok(sent.some(s => s.t.includes('/ru/company/gorgia')), 'выбрали русский');
  await bot.start(msg('/start own_gorgia')); assert.equal((await pool.query('SELECT * FROM listing_owners')).rows.length, 1);
  assert.equal(await bot.onContact(msg(''), '+995599999999'), true); assert.ok(mods.at(-1).t.includes('позвоните компании'));
  await bot.onContact(msg(''), '+995555000002'); assert.equal((await pool.query('SELECT verified FROM listing_owners')).rows[0].verified, true);
  assert.equal(await bot.onMessage(msg('Работаем с 9 до 7')), true);
  assert.ok(mods.at(-1).t.includes('Работаем с 9 до 7') && mods.at(-1).t.includes('номер совпал') && mods.at(-1).m.inline_keyboard[0][0].callback_data.startsWith('ow:reply:'));
  assert.equal(sent.at(-1).t, COPY.ru.got);
  const acks = () => sent.filter(x => x.t === COPY.ru.got).length;
  await bot.onMessage(msg('и по воскресеньям')); assert.equal(acks(), 1, '«получили» не на каждое сообщение');
  await bot.onMessage(msg(undefined, { photo: [{}], caption: 'логотип' })); assert.equal(copies.length, 1);
  assert.ok(mods.at(-1).t.includes('Прислали вложение') && mods.at(-1).t.includes('логотип'));
  await bot.onMessage(msg(undefined, { voice: {} })); assert.equal(copies.length, 2, 'голосовое тоже доходит');
  assert.ok(copies[1][2].inline_keyboard[0][0].callback_data.startsWith('ow:reply:'), 'под копией — кнопка ответа');
  const lines = mods.length;
  await bot.onMessage(msg(undefined, { photo: [{}], media_group_id: 'a1' })); await bot.onMessage(msg(undefined, { photo: [{}], media_group_id: 'a1' }));
  assert.equal(copies.length, 4); assert.equal(mods.length, lines + 1, 'альбом — одна строка');
  await bot.onMessage(msg('прайс '.repeat(700))); assert.equal(copies.length, 5); assert.ok(mods.at(-1).t.includes('целиком выше'), 'длинный прайс не обрезается');
  const tap = a => bot.onButton({ id: 1, data: 'ow:' + a, from: { id: 50 }, message: { chat: { id: 50 } } });
  await tap('leads'); assert.equal((await pool.query('SELECT wants_leads FROM listing_owners')).rows[0].wants_leads, true);
  await bot.onMessage(msg('СТОП')); assert.equal((await pool.query('SELECT wants_leads FROM listing_owners')).rows[0].wants_leads, false);
  await tap('remove'); assert.equal((await pool.query("SELECT kind FROM listing_requests")).rows[0].kind, 'remove');
  const id = (await pool.query('SELECT id FROM listing_owners')).rows[0].id;
  assert.deepEqual(await bot.reply(id, msg('Исправили')), { sent: true, company: 'Gorgia' }); assert.equal(sent.at(-1).t, 'Исправили'); assert.equal(await bot.reply(999, msg('x')), null);
  // Подтверждение модератором (2026-12-19): кнопка под сообщением, пометка уходит, компании — сообщение, повтор — ничего.
  const row = (await pool.query('SELECT id, prospect_id FROM listing_owners')).rows[0];
  const confirmedAt = async () => (await pool.query('SELECT owner_confirmed_at FROM outreach_prospects')).rows[0].owner_confirmed_at;
  assert.equal(mods.at(-1).m.inline_keyboard[1][0].callback_data, `ow:confirm:${row.prospect_id}:${row.id}`);
  // Через настоящий вебхук: нажать может только модератор.
  process.env.TELEGRAM_MODERATOR_CHAT_ID = '1000';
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
  // Переписка из чата модератора: свайп «Ответить» или кнопка; текстом и голосом; ничего не теряется молча.
  const card = mods.filter(x => x.m?.inline_keyboard[0][0].callback_data === 'ow:reply:' + row.id).at(-1);
  const write = (extra, from = 1000) => telegramWebhook({ headers: {}, body: { message: { message_id: 21, chat: { id: from, type: 'private' }, from: { id: from }, ...extra } } }, { sendStatus() {} });
  const toOwner = () => sent.filter(x => x.id === '50');
  await write({ text: 'Добавили цену', reply_to_message: { text: card.t, reply_markup: card.m } });
  assert.equal(toOwner().at(-1).t, 'Добавили цену'); assert.equal(sent.at(-1).t, '✅ Отправлено: Gorgia');
  await write({ voice: {}, reply_to_message: { reply_markup: copies[1][2] } });
  assert.deepEqual(out.at(-1), ['50', 1000, 21]); assert.equal(sent.at(-1).t, '✅ Отправлено: Gorgia');
  await press(`ow:reply:${row.id}`, 1000); assert.equal(asked.at(-1), 'Ответ для Gorgia:');
  await write({ text: 'Что ещё добавить?' }); assert.equal(toOwner().at(-1).t, 'Что ещё добавить?');
  const count = toOwner().length;
  await write({ text: 'и ещё одно' });
  assert.equal(toOwner().length, count); assert.ok(sent.at(-1).t.includes('никому не отправлено'), 'модератор узнаёт, что текст не ушёл');
  await write({ photo: [{}] }); assert.ok(sent.at(-1).t.includes('никому не отправлено'));
  await write({ text: 'привет', reply_to_message: { reply_markup: { inline_keyboard: [[bot.confirmButton(row.prospect_id, 0, true)]] } } });
  assert.ok(sent.at(-1).t.includes('нет чата с ботом')); assert.equal(toOwner().length, count);
  blocked = true;
  await write({ text: 'алло', reply_to_message: { reply_markup: card.m } }); assert.ok(sent.at(-1).t.includes('Не доставлено: Gorgia'), 'не пишем «отправлено», если не ушло');
  blocked = false;
  // Не модератор свайпом ничего никому не отправит: его сообщение идёт модераторам.
  const before2 = mods.length;
  await write({ text: 'чужой свайп', reply_to_message: { reply_markup: card.m } }, 50);
  assert.ok(mods.length === before2 + 1 && mods.at(-1).t.includes('чужой свайп'));
  console.log('owner-bot: ok');
})().catch(e => { console.error(e); process.exit(1); });
