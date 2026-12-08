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


// Штукатурка/покраска и кондиционеры (владелец 2026-12-08): исполнители по меткам plaster_work/paint_work и aircon.
(async () => {
  const seed = require('../src/config/company-listings-seed');
  const phones = seed.map(x => x.phone).filter(Boolean);
  assert.equal(new Set(phones).size, phones.length, 'номера не повторяются');
  await listings.ensureSeed();
  const plaster = await listings.forCategory('plaster', 'ru');
  const aircon = await listings.forCategory('aircon', 'ru');
  console.log('PLASTER', plaster.map(f => f.slug).join(', '));
  console.log('AIRCON', aircon.map(f => f.slug).join(', '));
  for (const n of ['Maliari Pro', 'Giperit Lesva', 'Grand Color', 'Euroremonti']) assert.ok(plaster.some(f => f.name === n), n + ' в «Штукатурке и покраске»');
  for (const n of ['AirFixer', 'VentService', 'Uniserv', 'Kondicionerismontaji', 'Coolness', 'Kondicioneris Sheketeba']) assert.ok(aircon.some(f => f.name === n), n + ' в «Кондиционерах»');
  assert.ok(!plaster.some(f => f.name === 'Rencon'), 'Rencon — ремонт под ключ, не штукатурка');
  assert.ok((await listings.forCategory('renovation', 'ru')).some(f => f.name === 'Rencon'), 'Rencon в «Ремонте под ключ»');
  const find = n => aircon.find(f => f.name === n);
  assert.equal((find('AirFixer').facts.find(x => x.label === 'Цена') || {}).value, 'от 150 ₾');
  assert.ok(find('Uniserv').facts.some(x => /Цена|Часы/.test(x.label)), 'Uniserv: цена/часы из патча');
  console.log('ok company-plaster-aircon');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
