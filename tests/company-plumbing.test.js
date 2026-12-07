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


// Сантехники (владелец 2026-12-07, приоритет по спросу): 5 компаний из выдачи Google; оценки Карт у NeoFix и Santech Service сверены по телефону.
(async () => {
  const seed = require('../src/config/company-listings-seed');
  const names = ['Santech.ge', 'Santech Service', 'Plumby', 'Plumbers.ge', 'Geopg'];
  for (const n of names) {
    const item = seed.find(x => x.name === n);
    assert.ok(item, n + ' в начальной загрузке');
    assert.ok(item.facts.extras.includes('plumbing'), n + ': сантехника');
    assert.equal(item.checked, '2026-12-07');
  }
  assert.deepEqual(prospects.phones(seed.find(x => x.name === 'Santech.ge').phone), ['+995322151531'], 'городской номер принимается');
  const phones = seed.map(x => x.phone).filter(Boolean);
  assert.equal(new Set(phones).size, phones.length, 'номера не повторяются');
  await listings.ensureSeed();
  const plumbing = await listings.forCategory('plumbing', 'ru');
  for (const n of names) assert.ok(plumbing.some(f => f.name === n), n + ' в «Сантехниках»');
  const find = n => plumbing.find(f => f.name === n);
  assert.equal((find('Santech.ge').facts.find(x => x.label === 'Цена') || {}).value, 'от 50 ₾');
  assert.equal((find('Santech Service').facts.find(x => x.label === 'Цена') || {}).value, 'от 25 ₾');
  assert.equal(find('Santech Service').rating, 'Google Карты: 4,8 · отзывов: 45 (07.12.2026)');
  assert.equal(find('NeoFix').rating, 'Google Карты: 5,0 · отзывов: 410 (07.12.2026)');
  const order = plumbing.map(f => f.name);
  assert.ok(order.indexOf('NeoFix') < order.indexOf('Plumby'), 'с оценкой Карт — выше без оценки');
  const CC = require('../src/config/company-completion');
  for (const slug of ['santech', 'plumby', 'plumbers', 'geopg']) assert.equal(CC.RATING[slug], undefined, slug + ': оценка не сверена');
  console.log('ok company-plumbing', plumbing.length);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
