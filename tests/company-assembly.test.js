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


// Сборка мебели (владелец 2026-12-07: приоритет по спросу — 19 запросов на русском при 10 мастерах): 2 компании «мастер на час» из выдачи Google.
(async () => {
  const seed = require('../src/config/company-listings-seed');
  for (const n of ['CityHandyman', 'Profi Masters']) {
    const item = seed.find(x => x.name === n);
    assert.ok(item, n + ' в начальной загрузке');
    assert.ok(item.facts.extras.includes('assembly'), n + ': сборка мебели');
    assert.match(item.phone, /^5\d{8}$/, n + ': номер');
  }
  const phones = seed.map(x => x.phone).filter(Boolean);
  assert.equal(new Set(phones).size, phones.length, 'номера не повторяются');
  await listings.ensureSeed();
  const asm = await listings.forCategory('assembly', 'ru');
  for (const n of ['CityHandyman', 'Profi Masters']) assert.ok(asm.some(f => f.name === n), n + ' в «Сборке мебели»');
  const price = n => (asm.find(f => f.name === n).facts.find(x => x.label === 'Цена') || {}).value;
  assert.equal(price('Profi Masters'), 'от 35 ₾');
  assert.equal(price('CityHandyman'), 'от 100 ₾');
  assert.equal(asm.find(f => f.name === 'CityHandyman').rating, 'Google Карты: 4,9 · отзывов: 183 (07.12.2026)', 'оценка Карт сверена по телефону 558 49 24 64');
  assert.ok(asm.findIndex(f => f.name === 'CityHandyman') < asm.findIndex(f => f.name === 'Profi Masters'), 'с оценкой Карт — выше без оценки');
  assert.ok((await listings.forCategory('electric', 'ru')).some(f => f.name === 'CityHandyman'), 'CityHandyman и в «Электриках»');
  assert.ok((await listings.forCategory('plumbing', 'ru')).some(f => f.name === 'CityHandyman'), 'и в «Сантехниках»');
  assert.ok((await listings.forCategory('aircon', 'ru')).some(f => f.name === 'CityHandyman'), 'и в «Кондиционерах»');
  console.log('ok company-assembly', asm.length);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
