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


// Электрики (владелец 2026-12-07, приоритет по спросу): 5 компаний из выдачи Google; оценка Карт у Electrik.ge сверена по телефону.
(async () => {
  const seed = require('../src/config/company-listings-seed');
  const names = ['Electrik.ge', 'Elhome', 'Amper', 'GL21', 'Uniserv'];
  for (const n of names) {
    const item = seed.find(x => x.name === n);
    assert.ok(item, n + ' в начальной загрузке');
    assert.ok(item.facts.extras.includes('electrical'), n + ': электрика');
    assert.equal(item.checked, '2026-12-07');
  }
  const phones = seed.map(x => x.phone).filter(Boolean);
  assert.equal(new Set(phones).size, phones.length, 'номера не повторяются');
  await listings.ensureSeed();
  const electric = await listings.forCategory('electric', 'ru');
  for (const n of names) assert.ok(electric.some(f => f.name === n), n + ' в «Электриках»');
  const find = n => electric.find(f => f.name === n);
  assert.equal((find('Electrik.ge').facts.find(x => x.label === 'Цена') || {}).value, 'от 50 ₾');
  assert.equal(find('Electrik.ge').rating, 'Google Карты: 4,9 · отзывов: 369 (07.12.2026)');
  const order = electric.map(f => f.name);
  assert.ok(order.indexOf('Electrik.ge') < order.indexOf('Amper'), 'с оценкой Карт — выше без оценки');
  assert.ok((await listings.forCategory('aircon', 'ru')).some(f => f.name === 'GL21'), 'GL21 и в «Кондиционерах»');
  assert.ok((await listings.forCategory('heating', 'ru')).some(f => f.name === 'Uniserv') && (await listings.forCategory('plumbing', 'ru')).some(f => f.name === 'Uniserv'), 'Uniserv и в отоплении, и в сантехниках');
  const CC = require('../src/config/company-completion');
  for (const slug of ['elhome', 'amper', 'gl21', 'uniserv']) assert.equal(CC.RATING[slug], undefined, slug + ': оценка не сверена');
  console.log('ok company-electric', electric.length);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
