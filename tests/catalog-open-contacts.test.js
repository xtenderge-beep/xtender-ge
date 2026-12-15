// Номера каталога без кода из SMS (владелец 2026-12-15: «пока не наберём трафик, люди не хотят авторизовываться»).
// По умолчанию включено: компания, частный мастер и исполнитель xtender отдают номер сразу; платному исполнителю без номера звонящего
// ничего не списывается и «доступ» не пишется; не больше 40 открытий в час с адреса; выключатель возвращает код из SMS;
// подтверждённый кодом идёт прежним путём (со списанием).
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
db.public.none('ALTER TABLE masters ALTER COLUMN paid_mode SET DEFAULT true');
const { Pool } = db.adapters.createPg(), pool = new Pool();
let queue = Promise.resolve(); pool.withTransaction = fn => { const run = queue.then(async () => { const backup = db.backup(); try { return await fn(pool); } catch (e) { backup.restore(); throw e; } }); queue = run.catch(() => {}); return run; };
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/sms.service', { sendOtp: async () => ({ providerMessageId: 'x', messageBody: 'c' }), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/translation.service', { translateOrder: async () => null, detectLang: () => 'ru', translateText: async () => null, translateProviderDescription: async () => null });
stub('../src/services/telegram.service', { notifyModeratorText: async () => {}, notifyModeratorNewMaster: async () => {}, notifyModerator: async () => {}, sendToChat: async () => {}, updateMessage: async () => {} });
process.env.DOMAIN = 'xtender.ge';
const settings = require('../src/services/settings.service'), controller = require('../src/controllers/master.controller'), listings = require('../src/services/listing.service');

(async () => {
  assert.equal(await settings.getCatalogOpenContacts(), true, 'по умолчанию номера открыты без кода');
  const m = (await pool.query("INSERT INTO masters(name,phone,category,is_active,balance_tetri,contact_channels) VALUES('Open Test','+995500000941','movers',true,1000,$1::jsonb) RETURNING *", [JSON.stringify({ whatsapp: '+995500000941' })])).rows[0];
  await pool.query("INSERT INTO master_services(master_id,service_type,attributes,is_primary) VALUES($1,'movers','{}',true)", [m.id]); await require('./billing-fixture')(pool, m.id);
  const response = () => ({ set() {}, status(n) { this.code = n; return this; }, json(d) { this.data = d; return this; }, end() { return this; } });
  const call = async (ip, body = { action: 'show' }) => { const r = response(); await controller.revealPhone({ params: { id: String(m.id) }, cookies: {}, body, lang: 'ru', ip }, r); return r; };
  const balance = async () => Number((await pool.query('SELECT balance_tetri FROM masters WHERE id=$1', [m.id])).rows[0].balance_tetri);

  // Исполнитель xtender: номер сразу, без списания и без записи «доступа» (нет номера звонящего).
  let r = await call('10.0.0.1');
  assert.equal(r.data.success, true); assert.equal(r.data.phone, '+995500000941'); assert.equal(r.data.alreadyOpened, false);
  assert.equal(await balance(), 1000, 'без номера звонящего ничего не списываем');
  assert.equal((await pool.query('SELECT 1 FROM catalog_contact_access WHERE master_id=$1', [m.id])).rows.length, 0);
  const ev = (await pool.query("SELECT event_type, charged, caller_phone FROM catalog_contact_events WHERE master_id=$1", [m.id])).rows;
  assert.ok(ev.some(e => e.event_type === 'reveal' && e.charged === false && e.caller_phone === null), 'открытие записано в статистику');
  // Лимит с одного адреса.
  for (let i = 1; i <= 40; i++) assert.equal((await call("10.0.0.2")).data.success, true);
  assert.equal((await call('10.0.0.2')).code, 429, '41-е открытие с адреса — стоп');
  assert.equal((await call('10.0.0.3')).data.success, true, 'другой адрес не затронут');
  // Неактивного исполнителя не открываем.
  await pool.query('UPDATE masters SET is_banned = true WHERE id=$1', [m.id]);
  assert.equal((await call('10.0.0.4')).data.reason, 'unavailable'); await pool.query('UPDATE masters SET is_banned = false WHERE id=$1', [m.id]);

  // Выключатель: код из SMS возвращается.
  await settings.setCatalogOpenContacts(false);
  assert.equal((await call('10.0.0.5')).data.needsVerification, true, 'выключено — снова нужен код');
  await settings.setCatalogOpenContacts(true);

  // Компания каталога и частный мастер из объявлений: маршруты.
  await require('../src/services/prospect.service').importMany([{ name: 'gadazide-brm.ge', phone: '599111222', website: 'https://gadazide-brm.ge/', services: ['movers', 'transport'] }]);
  await listings.ensureSeed();
  const express = require('express'), app = express();
  app.set('trust proxy', true); app.set('view engine', 'ejs'); app.set('views', path.join(__dirname, '../src/views')); app.use(express.json()); app.use(require('cookie-parser')());
  app.use((req, res, next) => { const i18n = require('../src/config/i18n'); req.lang = 'ru'; res.locals.lang = 'ru'; res.locals.t = i18n.translate('ru'); res.locals.currentPath = req.path; next(); });
  app.use('/', require('../src/routes/public.routes')); app.use('/:locale(ru|en)', require('../src/routes/public.routes'));
  const server = app.listen(0), base = `http://127.0.0.1:${server.address().port}`;
  try {
    const ask = (ip, channel = 'call') => fetch(base + '/ru/company/gadazide-brm/contact', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip }, body: JSON.stringify({ channel }) });
    const res = await (await ask('10.1.0.1')).json();
    assert.equal(res.success, true); assert.equal(res.href, 'tel:+995599111222'); assert.equal(res.phone, '+995 599 11 12 22');
    assert.equal((await (await ask('10.1.0.1', 'whatsapp')).json()).success, true);
    for (let i = 0; i < 38; i++) await ask('10.1.0.9');
    assert.equal((await ask('10.1.0.9')).status, 200); assert.equal((await ask('10.1.0.9')).status, 200); assert.equal((await ask('10.1.0.9')).status, 429, 'лимит по адресу');
    await settings.setCatalogOpenContacts(false);
    assert.deepEqual(await (await ask('10.1.0.7')).json(), { success: false, needsVerification: true }, 'выключено — код из SMS');
  } finally { server.close(); }
  console.log('catalog-open-contacts ok');
  process.exit(0);
})();
