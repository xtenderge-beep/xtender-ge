const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
pool.withTransaction = async fn => { const backup = db.backup(); try { return await fn(pool); } catch (e) { backup.restore(); throw e; } };
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/sms.service', { sendOtp: async () => ({ providerMessageId: 'x', messageBody: 'c' }), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/translation.service', { translateOrder: async () => null, detectLang: () => 'ru', translateText: async () => null, translateProviderDescription: async () => null });
const told = [];
stub('../src/services/telegram.service', { notifyModeratorText: async text => { told.push(text); }, notifyModeratorNewMaster: async () => {}, notifyModerator: async () => {}, sendToChat: async () => {}, updateMessage: async () => {} });
process.env.DOMAIN = 'xtender.ge';

const ejs = require('ejs');
const prospects = require('../src/services/prospect.service');
const listings = require('../src/services/listing.service');


// Отопление и газ (владелец 2026-12-07: приоритет по потенциальному спросу): 5 компаний ремонта котлов из выдачи Google, данные с их сайтов.
(async () => {
  const seed = require('../src/config/company-listings-seed');
  const names = ['Kvabis Sheketeba', 'HomeService', 'MastersCity', 'Service at Home', 'TboService'];
  for (const n of names) {
    const item = seed.find(x => x.name === n);
    assert.ok(item, n + ' в начальной загрузке');
    assert.ok(item.facts.extras.includes('heating'), n + ': отопление');
    assert.match(item.phone, /^5\d{8}$/, n + ': номер');
    assert.equal(item.checked, '2026-12-07');
  }
  const phones = seed.map(x => x.phone).filter(Boolean);
  assert.equal(new Set(phones).size, phones.length, 'номера не повторяются');
  await listings.ensureSeed();
  const heating = await listings.forCategory('heating', 'ru');
  for (const n of names) assert.ok(heating.some(f => f.name === n), n + ' в «Отоплении»');
  assert.ok(heating.length >= 10, 'было 5, стало 10: ' + heating.length);
  const find = n => heating.find(f => f.name === n);
  assert.equal((find('Kvabis Sheketeba').facts.find(x => x.label === 'Цена') || {}).value, 'от 50 ₾');
  assert.ok(find('TboService').open.on, 'TboService круглосуточно');
  const plumbing = await listings.forCategory('plumbing', 'ru'), aircon = await listings.forCategory('aircon', 'ru');
  assert.ok(plumbing.some(f => f.name === 'HomeService'), 'HomeService и в «Сантехниках»');
  assert.ok(aircon.some(f => f.name === 'MastersCity'), 'MastersCity и в «Кондиционерах»');
  const CC = require('../src/config/company-completion');
  for (const slug of ['kvabis-sheketeba', 'homeservice', 'masterscity', 'servisathome', 'tboservice']) assert.equal(CC.RATING[slug], undefined, slug + ': оценка Карт не сверена — не показываем');
  console.log('ok company-heating', heating.length);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
