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


// Эвакуаторы (владелец 2026-12-07, «да, проверяй»): 6 компаний из выдачи Google с их сайтов; оценки Карт только сверенные по телефону.
(async () => {
  const seed = require('../src/config/company-listings-seed');
  const names = ['Evakuatori.ge', 'Evakuatorebi.ge', 'Bagrat Motors', 'Momakitxe Evakuatori', 'Juba', 'Malo Group'];
  for (const n of names) {
    const item = seed.find(x => x.name === n);
    assert.ok(item, n + ' в начальной загрузке');
    assert.deepEqual(item.services, ['tow'], n + ': услуга');
    assert.ok(item.facts.extras.includes('evacuator'), n + ': эвакуатор');
    assert.equal(item.checked, '2026-12-07');
  }
  const phones = seed.map(x => x.phone).filter(Boolean);
  assert.equal(new Set(phones).size, phones.length, 'номера не повторяются');
  assert.deepEqual(prospects.phones(seed.find(x => x.name === 'Juba').phone), ['+995322700000'], 'городской номер Juba принимается');

  await listings.ensureSeed();
  const tow = await listings.forCategory('tow', 'ru');
  for (const n of names) assert.ok(tow.some(f => f.name === n), n + ' в «Эвакуаторах»');
  const price = n => (tow.find(f => f.name === n).facts.find(x => x.label === 'Цена') || {}).value;
  assert.equal(price('Evakuatori.ge'), 'от 30 ₾');
  assert.equal(price('Evakuatorebi.ge'), 'от 50 ₾');
  assert.ok(tow.find(f => f.name === 'Juba').open.on, 'Juba круглосуточно');

  const CC = require('../src/config/company-completion');
  assert.equal(CC.RATING.evakuatorebi.count, 55); assert.equal(CC.RATING.juba.value, 4.4); assert.equal(CC.RATING.juba.count, 530);
  for (const slug of ['evakuatori', 'bagratmotors', 'momakitxe', 'malo']) assert.equal(CC.RATING[slug], undefined, slug + ': оценка не сверена — не показываем');
  assert.equal((await listings.bySlug('juba', 'ru')).external.text, 'Google Карты: 4,4 · отзывов: 530 (07.12.2026)');
  const order = tow.map(f => f.name);
  assert.ok(order.indexOf('Evakuatorebi.ge') < order.indexOf('Bagrat Motors'), 'с оценкой Карт — выше без оценки');
  console.log('ok company-tow', tow.length);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
