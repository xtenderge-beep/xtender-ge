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


// Второй ряд и хвост (владелец 2026-12-08): мебель на заказ, кровля, спецтехника, прокат, леса, автовышки, альпинисты.
(async () => {
  const seed = require('../src/config/company-listings-seed');
  const phones = seed.map(x => x.phone).filter(Boolean);
  assert.equal(new Set(phones).size, phones.length, 'номера не повторяются');
  await listings.ensureSeed();
  const names = async code => (await listings.forCategory(code, 'ru')).map(f => f.name);
  const r = { furniture: await names('furniture'), roofing: await names('roofing'), machinery: await names('machinery'), rental: await names('rental'), scaffold: await names('scaffold'), lifts: await names('lifts'), climbers: await names('climbers'), windows: await names('windows') };
  console.log(r);
  for (const n of ['Stilo Furniture', 'BauRaum', 'Interier', 'Interna', 'IAM Furniture', 'Allmaster', 'Metrix']) assert.ok(r.furniture.includes(n), n + ' в «Мебели на заказ»');
  for (const n of ['Lord', 'Stroydom', 'Elitehome', 'Allmaster']) assert.ok(r.roofing.includes(n), n + ' в «Кровле»');
  for (const n of ['Walkers Rental Service', 'Contech Service']) assert.ok(r.machinery.includes(n), n + ' в «Спецтехнике»');
  for (const n of ['Tool Rent Group', 'Tools4Rent', 'RentMax']) assert.ok(r.rental.includes(n), n + ' в «Прокате инструмента»');
  for (const n of ['RentMax', 'UrbanRent', 'WE DO']) assert.ok(r.scaffold.includes(n), n + ' в «Лесах»');
  for (const n of ['UrbanRent', 'WE DO', 'Contech Service', 'Kalatarent', 'Amwekalata.ge']) assert.ok(r.lifts.includes(n), n + ' в «Автовышках»');
  for (const n of ['Promalp', 'AlpiGeorgia', 'Alpinistebi.ge']) assert.ok(r.climbers.includes(n), n + ' в «Альпинистах»');
  assert.ok(r.windows.includes('Fanjris Remonti'));
  const locks = await names('locks');
  for (const n of ['Saketi', 'JabaServices']) assert.ok(locks.includes(n), n + ' в «Замках»');
  assert.ok((await names('junk')).includes('Pickup.ge'), 'Pickup.ge в «Вывозе мусора»');
  assert.ok((await names('electric')).includes('Dudu Service') && (await names('plumbing')).includes('Dudu Service'), 'Dudu Service в «Электриках» и «Сантехниках»');
  console.log('ok company-furniture-rental-tail');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
