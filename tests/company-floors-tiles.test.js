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


// Полы и плитка (владелец 2026-12-07): в списки идут только исполнители (метки floor_work / tile_work), магазины материалов — нет.
(async () => {
  const seed = require('../src/config/company-listings-seed');
  const want = { Woodman: 'floor_work', Kafelimetlaxi: 'tile_work', Euroremonti: 'floor_work' };
  for (const [n, extra] of Object.entries(want)) {
    const item = seed.find(x => x.name === n);
    assert.ok(item, n + ' в начальной загрузке');
    assert.ok(item.facts.extras.includes(extra), n + ': ' + extra);
  }
  const phones = seed.map(x => x.phone).filter(Boolean);
  assert.equal(new Set(phones).size, phones.length, 'номера не повторяются');
  await listings.ensureSeed();
  const floors = await listings.forCategory('floors', 'ru');
  const tiles = await listings.forCategory('tiles', 'ru');
  console.log('FLOORS', floors.map(f => f.slug + ':' + f.name).join(', '));
  console.log('TILES', tiles.map(f => f.slug + ':' + f.name).join(', '));
  for (const n of ['Woodman', 'Euroremonti']) assert.ok(floors.some(f => f.name === n), n + ' в «Полах»');
  assert.ok(tiles.some(f => f.name === 'Kafelimetlaxi'), 'Kafelimetlaxi в «Плитке»');
  for (const shop of ['Parketi 4', 'Parketi N1', 'Bona Georgia']) {
    assert.ok(!floors.some(f => f.name === shop) && !tiles.some(f => f.name === shop), shop + ': магазин, в списки исполнителей не идёт');
  }
  for (const n of ['Metrix', 'Remonta.ge', 'TrueHomeBuild']) assert.ok(floors.some(f => f.name === n), n + ' в «Полах» по допуслугам с сайта');
  for (const n of ['Remonta.ge', 'TrueHomeBuild']) assert.ok(tiles.some(f => f.name === n), n + ' в «Плитке»');
  assert.ok(!tiles.some(f => f.name === 'Metrix') && !floors.some(f => f.name === 'Remontali'), 'без слов на сайте — не добавляем');
  const w = floors.find(f => f.name === 'Woodman');
  assert.equal((w.facts.find(x => x.label === 'Цена') || {}).value, 'от 15 ₾');
  console.log('ok company-floors-tiles');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
