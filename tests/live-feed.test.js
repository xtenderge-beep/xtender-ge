const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

// Подмена Redis и Telegram: проверяем нити, фильтр сотрудников и отсутствие телефонов.
const store = new Map();
const fakeRedis = { get: async k => store.get(k) ?? null, set: async (k, v) => { store.set(k, v); return 'OK'; } };
const sent = [];
require.cache[require.resolve('../src/config/redis')] = { id: 'r', filename: 'r', loaded: true, exports: fakeRedis };
require.cache[require.resolve('axios')] = { id: 'a', filename: 'a', loaded: true, exports: { post: async (url, body) => { sent.push({ url, body }); return { data: { result: { message_id: 100 + sent.length } } }; } } };
process.env.LIVE_FEED_BOT_TOKEN = '123:TEST';
process.env.LIVE_FEED_CHAT_ID = '42';
const feed = require('../src/services/liveFeed.service');
const wait = async () => { while (feed._queue.length || sent.length === 0) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 50)); };

test('first event opens a thread with source and keyword, next ones reply to it', async () => {
  await feed.pageview({ visitor: 'abcd1234', page: 'landing', path: '/ru/s/gruzchiki-tbilisi', source: 'google', campaign: 'moving', term: 'грузчики <тбилиси>', device: 'mobile', browser: 'Chrome', country: 'GE', lang: 'ru' });
  await wait();
  assert.match(sent[0].url, /bot123:TEST\/sendMessage/);
  assert.equal(sent[0].body.chat_id, '42');
  assert.match(sent[0].body.text, /Гость abcd/);
  assert.match(sent[0].body.text, /Ключ: <b>грузчики &lt;тбилиси&gt;<\/b>/);
  assert.match(sent[0].body.text, /gruzchiki-tbilisi/);
  assert.equal(sent[0].body.reply_to_message_id, undefined);
  await feed.action('abcd1234', '🔥 Нажал ' + feed.channelLabel('whatsapp'), { loud: true });
  await new Promise(r => setTimeout(r, 1600));
  assert.equal(sent.length, 2);
  assert.equal(sent[1].body.reply_to_message_id, 101);
  assert.match(sent[1].body.text, /WhatsApp/);
  assert.equal(sent[1].body.disable_notification, false);
});

test('staff visitors never reach the feed', async () => {
  const before = sent.length;
  await feed.pageview({ visitor: 'staff001', staff: true, page: 'home', path: '/' });
  await feed.pageview({ visitor: 'staff001', page: 'home', path: '/' });
  await feed.action('staff001', 'x');
  await new Promise(r => setTimeout(r, 300));
  assert.equal(sent.length, before);
});

test('without a token the feed is off', async () => {
  delete process.env.LIVE_FEED_BOT_TOKEN;
  assert.equal(feed.isEnabled(), false);
  process.env.LIVE_FEED_BOT_TOKEN = '123:TEST';
});

test('pages and cards are named, tokens never shown', () => {
  assert.match(feed.describePage('/ru/company/megobroba', '', 'x'), /Карточка компании.*href="https:\/\/xtender\.ge\/company\/megobroba"/);
  assert.match(feed.describePage('/khelosani/k123', '', 'x'), /Карточка мастера.*№k123/);
  assert.match(feed.describePage('/catalog/moving', '', 'x'), /Раздел каталога/);
  assert.match(feed.describePage('/search', 'пианино <b>', 'x'), /Поиск: «пианино &lt;b&gt;»/);
  assert.match(feed.describePage('/order/SECRETTOKEN', '', 'Заявка (открыл исполнитель)'), /Заявка \(открыл исполнитель\)$/);
  assert.doesNotMatch(feed.describePage('/master/SECRETTOKEN/topups', '', 'Пополнение баланса'), /SECRET/);
});
