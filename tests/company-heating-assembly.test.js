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


// Отопление и сборка мебели (владелец 2026-12-07, приоритет по спросу): 5 новых компаний, доп. услуги существующим (PATCHES.extras),
// оценка Карт у «თბილისის სახელოსნო» сверена по телефону 032 211 01 11.
(async () => {
  const seed = require('../src/config/company-listings-seed');
  const names = ['Call Master', 'Climat Comfort', 'Tbilisi Sakhelosno', 'MasterHub', 'Kalonkis Xelosani'];
  for (const n of names) {
    const item = seed.find(x => x.name === n);
    assert.ok(item, n + ' в начальной загрузке');
    assert.equal(item.checked, '2026-12-07');
  }
  const phones = seed.map(x => x.phone).filter(Boolean);
  assert.equal(new Set(phones).size, phones.length, 'номера не повторяются');
  await listings.ensureSeed();
  const heating = await listings.forCategory('heating', 'ru');
  for (const n of names) assert.ok(heating.some(f => f.name === n), n + ' в «Отоплении»');
  const find = n => heating.find(f => f.name === n);
  assert.equal((find('Call Master').facts.find(x => x.label === 'Цена') || {}).value, 'от 50 ₾');
  assert.equal(find('Tbilisi Sakhelosno').rating, 'Google Карты: 4,3 · отзывов: 47 (07.12.2026)');
  assert.ok((await listings.forCategory('plumbing', 'ru')).some(f => f.name === 'MasterHub'), 'MasterHub и в сантехниках');
  assert.ok((await listings.forCategory('aircon', 'ru')).some(f => f.name === 'MasterHub'), 'MasterHub и в кондиционерах');
  // Доп. услуги существующим компаниям: сборка мебели и ремонт техники.
  const assembly = (await listings.forCategory('assembly', 'ru')).map(f => f.name);
  for (const n of ['Gadazide-BRM', 'Handymen Georgia', 'CityHandyman']) assert.ok(assembly.includes(n), n + ' в «Сборке мебели»');
  assert.ok((await listings.forCategory('appliances', 'ru')).some(f => f.name === 'CityHandyman'), 'CityHandyman и в ремонте техники');
  assert.ok((await listings.forCategory('electric', 'ru')).some(f => f.name === 'Handymen Georgia'), 'Handymen и в электриках');
  assert.equal(await listings.ensureCompletion(), 0, 'повторный запуск ничего не меняет');
  console.log('ok company-heating-assembly', heating.length, assembly.length);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
