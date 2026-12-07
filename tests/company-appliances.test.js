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


// Бытовая техника (владелец 2026-12-07, приоритет по спросу): 8 компаний из выдачи Google; оценки Карт у DrBoService и Tbilisi Service сверены по телефону.
(async () => {
  const seed = require('../src/config/company-listings-seed');
  const names = ['SM Service', 'WasherFix', 'Sarema', 'DrBoService', 'Techno-Doctor', 'Renew', 'Tbilisi Service', 'Moxele'];
  for (const n of names) {
    const item = seed.find(x => x.name === n);
    assert.ok(item, n + ' в начальной загрузке');
    assert.ok(item.facts.extras.includes('appliance_repair'), n + ': ремонт техники');
    assert.equal(item.checked, '2026-12-07');
  }
  const phones = seed.map(x => x.phone).filter(Boolean);
  assert.equal(new Set(phones).size, phones.length, 'номера не повторяются');
  await listings.ensureSeed();
  const list = await listings.forCategory('appliances', 'ru');
  for (const n of names) assert.ok(list.some(f => f.name === n), n + ' в «Ремонте бытовой техники»');
  const find = n => list.find(f => f.name === n);
  assert.equal((find('DrBoService').facts.find(x => x.label === 'Цена') || {}).value, 'от 40 ₾');
  assert.equal((find('SM Service').facts.find(x => x.label === 'Цена') || {}).value, 'от 30 ₾');
  assert.equal(find('DrBoService').rating, 'Google Карты: 5,0 · отзывов: 45 (07.12.2026)');
  assert.equal(find('Tbilisi Service').rating, 'Google Карты: 4,9 · отзывов: 117 (07.12.2026)');
  const order = list.map(f => f.name);
  assert.ok(order.indexOf('DrBoService') < order.indexOf('Sarema'), 'при равной полноте с оценкой Карт — выше без оценки');
  // Мультиуслуги попадают и в свои разделы.
  assert.ok((await listings.forCategory('heating', 'ru')).some(f => f.name === 'Moxele'), 'Moxele и в отоплении');
  assert.ok((await listings.forCategory('plumbing', 'ru')).some(f => f.name === 'Moxele'), 'Moxele и в сантехниках');
  const CC = require('../src/config/company-completion');
  for (const slug of ['sm-service', 'washerfix', 'sarema', 'moxele']) assert.equal(CC.RATING[slug], undefined, slug + ': оценка не сверена');
  console.log('ok company-appliances', list.length);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
