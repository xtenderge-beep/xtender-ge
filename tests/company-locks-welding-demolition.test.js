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


// Замки, сварка, демонтаж (владелец 2026-12-08): исполнители по меткам locksmith / welding / demolition.
(async () => {
  const seed = require('../src/config/company-listings-seed');
  const phones = seed.map(x => x.phone).filter(Boolean);
  assert.equal(new Set(phones).size, phones.length, 'номера не повторяются');
  await listings.ensureSeed();
  const names = async code => (await listings.forCategory(code, 'ru')).map(f => f.name);
  const locks = await names('locks'), welding = await names('welding'), demolition = await names('demolition');
  console.log({ locks, welding, demolition });
  for (const n of ['Topmaster', 'Mr Ostati', 'Mesakete', 'Solomaster', 'Unlock24', 'Karisgageba', 'Openadoor']) assert.ok(locks.includes(n), n + ' в «Замках»');
  for (const n of ['CityWelder', 'Shemdughebeli', 'Stroydom']) assert.ok(welding.includes(n), n + ' в «Сварке»');
  for (const n of ['Lord', 'Stroydom']) assert.ok(demolition.includes(n), n + ' в «Демонтаже»');
  const top = (await listings.forCategory('locks', 'ru')).find(f => f.name === 'Topmaster');
  assert.equal((top.facts.find(x => x.label === 'Цена') || {}).value, 'от 50 ₾');
  console.log('ok company-locks-welding-demolition');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
