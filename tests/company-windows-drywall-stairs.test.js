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


// Окна и двери, гипсокартон и потолки, лестницы, стройка (владелец 2026-12-08): исполнители по меткам window_work / drywall_work / stairs_work / construction.
(async () => {
  const seed = require('../src/config/company-listings-seed');
  const phones = seed.map(x => x.phone).filter(Boolean);
  assert.equal(new Set(phones).size, phones.length, 'номера не повторяются');
  await listings.ensureSeed();
  const names = async code => (await listings.forCategory(code, 'ru')).map(f => f.name);
  const windows = await names('windows'), drywall = await names('drywall'), stairs = await names('stairs'), builders = await names('builders');
  console.log({ windows, drywall, stairs, builders });
  for (const n of ['MTL.Ge', 'BatGlass', 'Stroydom', 'CityHandyman']) assert.ok(windows.includes(n), n + ' в «Окнах и дверях»');
  for (const n of ['Lord', 'Stroydom', 'Euroremonti']) assert.ok(drywall.includes(n), n + ' в «Гипсокартоне»');
  for (const n of ['Stroydom', 'Consto Group', 'Alumina']) assert.ok(stairs.includes(n), n + ' в «Лестницах»');
  for (const n of ['Stroydom', 'Consto Group', 'Rencon', 'Lord']) assert.ok(builders.includes(n), n + ' в «Стройке»');
  for (const shop of ['Domino']) assert.ok(![...windows, ...stairs, ...builders].includes(shop));
  const ren = await names('renovation');
  for (const n of ['Etalon Remont', 'GOT-Project']) assert.ok(ren.includes(n), n + ' в «Ремонте под ключ»');
  console.log('ok company-windows-drywall-stairs');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
