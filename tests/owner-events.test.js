// Журнал шагов владельца после нашего SMS (services/ownerEvents.service.js): открытие страницы по своей ссылке —
// один раз, роботы и чужая метка не считаются; клик «Подтвердить» сверху и снизу; бот: /start, номер, «данные верны»,
// «хочу заявки»; форма «перезвоните»; одобрение модератором; строка модератору; выдача ?since= без личных данных.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
pool.withTransaction = async fn => { const backup = db.backup(); try { return await fn(pool); } catch (e) { backup.restore(); throw e; } };
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
const told = [];
stub('../src/services/telegram.service', { notifyModeratorText: async text => { told.push(text); }, sendToChat: async () => {}, answerCallback: async () => {},
  contactKeyboard: () => ({}), copyToModerators: async () => {} });
process.env.DOMAIN = 'xtender.ge';

const events = require('../src/services/ownerEvents.service');
const ownerBot = require('../src/services/ownerBot.service');
const listings = require('../src/services/listing.service');
require('../src/services/listing.service').HIDDEN_SLUGS.clear(); // тест берёт Davitiani как обычную компанию-образец; скрытие проверяет company-hidden.test.js
const PHONE = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';

(async () => {
  await pool.query("INSERT INTO outreach_prospects (name, display_name, phone, website, slug, listed_at) VALUES ('davitiani.ge', 'Davitiani', '+995597060000', 'https://davitiani.ge', 'davitiani', NOW())");
  const id = (await pool.query("SELECT id FROM outreach_prospects WHERE slug = 'davitiani'")).rows[0].id;
  const steps = async () => (await pool.query('SELECT step, channel, detail FROM owner_events ORDER BY id')).rows.map(r => [r.step, r.channel, r.detail].join('|'));

  // Метка: только своя компания и известный канал.
  assert.equal(events.channelOf('sms-own-davitiani', 'davitiani'), 'sms');
  assert.equal(events.channelOf('wa-own-davitiani', 'davitiani'), 'wa');
  assert.equal(events.channelOf('sms-own-other', 'davitiani'), '');
  assert.equal(events.channelOf('google', 'davitiani'), '');

  // Открытие: роботы, превью мессенджеров, без метки — не считаем; второе открытие — тоже.
  assert.equal(await events.fromPage('davitiani', { step: 'page_open', utm: 'sms-own-davitiani', ua: 'WhatsApp/2.23.20 A' }), false);
  assert.equal(await events.fromPage('davitiani', { step: 'page_open', utm: 'sms-own-davitiani', ua: 'Googlebot/2.1' }), false);
  assert.equal(await events.fromPage('davitiani', { step: 'page_open', utm: 'sms-own-davitiani', ua: '' }), false);
  assert.equal(await events.fromPage('davitiani', { step: 'page_open', utm: '', ua: PHONE }), false, 'обычный посетитель');
  assert.equal(await events.fromPage('davitiani', { step: 'page_open', utm: 'sms-own-davitiani', ua: PHONE }), true);
  assert.equal(await events.fromPage('davitiani', { step: 'page_open', utm: 'sms-own-davitiani', ua: PHONE }), false, 'повторное открытие');
  assert.equal(await events.fromPage('nobody', { step: 'page_open', utm: 'sms-own-nobody', ua: PHONE }), false);
  assert.equal(await events.fromPage('davitiani', { step: 'approved', ua: PHONE }), false, 'со страницы нельзя записать шаг модератора');
  assert.equal(await events.fromPage('davitiani', { step: 'claim_click', detail: 'evil', ua: PHONE }), false);
  assert.match(told[0], /^Davitiani: открыл страницу из SMS, \d\d:\d\d$/);

  // Клики «Подтвердить»: сверху и снизу — по разу.
  assert.equal(await events.fromPage('davitiani', { step: 'claim_click', detail: 'top', utm: 'sms-own-davitiani', ua: PHONE }), true);
  assert.equal(await events.fromPage('davitiani', { step: 'claim_click', detail: 'top', utm: 'sms-own-davitiani', ua: PHONE }), false);
  assert.match(told[1], /^Davitiani: нажал на странице кнопку подтверждения \(верхняя кнопка Telegram\) — это ещё не подтверждение, \d\d:\d\d$/);

  // Бот владельцев: /start, номер (совпал), «данные верны», «хочу заявки». Второй /start не пишется.
  const from = { id: 777, first_name: 'Davit', language_code: 'ka' }, chat = { id: 777 };
  await ownerBot.start({ text: '/start own_davitiani', from, chat });
  await ownerBot.start({ text: '/start own_davitiani', from, chat });
  await ownerBot.onContact({ from, chat }, '+995597060000');
  await ownerBot.onButton({ id: 'c1', data: 'ow:ok', from, message: { chat } });
  await ownerBot.onButton({ id: 'c2', data: 'ow:leads', from, message: { chat } });

  // Форма «перезвоните» на странице.
  assert.deepEqual(await listings.request('davitiani', 'claim', { contact: '599 11 22 33' }), { ok: true });

  // Модератор одобрил профиль с тем же номером.
  const masters = require('../src/services/master.service');
  const master = await masters.registerMaster({ name: 'Davitiani', phone: '+995597060000', serviceType: null });
  await masters.updateMasterProfile(master.id, { name: 'Davitiani', phone: master.phone, services: [{ type: 'movers', attributes: { crew_size: 2 } }], cityIds: [1], spokenLanguages: ['ka'] });
  assert.ok(await masters.approveMaster(master.id), 'одобрение прошло');
  assert.ok(await masters.approveMaster(master.id), 'повторное одобрение');

  assert.deepEqual(await steps(), ['page_open|sms|', 'claim_click|sms|top', 'bot_start||', 'phone_shared||matched', 'confirmed||', 'wants_leads||', 'claim_form||', 'approved||']);
  assert.equal(told.filter(t => t.startsWith('Davitiani:')).length, 2, 'строкой — только шаги со страницы; о боте и форме модератор узнаёт из их сообщений');

  // Выдача для скрипта: по порядку, номера шагов, без номеров телефонов и имён.
  const out = await events.since('2000-01-01T00:00:00Z');
  assert.deepEqual(out.map(e => e.step_no), [1, 2, 3, 4, 5, 5, 2, 6]);
  assert.deepEqual(Object.keys(out[0]).sort(), ['at', 'channel', 'company', 'detail', 'id', 'slug', 'step', 'step_no', 'text']);
  assert.equal(out[0].slug, 'davitiani'); assert.equal(out[0].channel, 'sms'); assert.equal(out[2].channel, null);
  assert.ok(!/599|597|Davit\b/.test(JSON.stringify(out)), 'в журнале нет номеров и имён');
  assert.equal((await events.since(new Date(Date.now() + 60000).toISOString())).length, 0);
  await assert.rejects(() => events.since('вчера'), e => e.code === 'invalid_field');
  console.log('owner-events: ok');
})().catch(err => { console.error(err); process.exit(1); });
