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

// Уборка и химчистка (владелец 2026-12-07, «да, добавляй»): 12 компаний из выдачи Google в начальной загрузке, цены Cleanservice,
// цены за м² не попадают в «от» списка.
(async () => {
  const seed = require('../src/config/company-listings-seed');
  const names = ['Janitor', 'DMProClean', 'Geo Cleaning', 'Greeny', 'Helpers City', 'Helpy', 'Hcleaner', 'Sparkle', 'Metla Cleaning', 'Extra Clean', 'Keep Clean', 'Sofa Clean Expert'];
  for (const n of names) {
    const item = seed.find(x => x.name === n);
    assert.ok(item, n + ' в начальной загрузке');
    assert.match(item.phone, /^5\d{8}$/, n + ': номер');
    assert.ok(item.facts.extras && item.facts.extras.length, n + ': услуги');
    assert.equal(item.checked, '2026-12-07');
  }
  const phones = seed.map(x => x.phone).filter(Boolean);
  assert.equal(new Set(phones).size, phones.length, 'номера в начальной загрузке не повторяются');
  const result = await listings.ensureSeed();
  assert.ok(result.created >= names.length, 'созданы: ' + result.created);

  const cleaning = await listings.forCategory('cleaning', 'ru'), dry = await listings.forCategory('drycleaning', 'ru');
  for (const n of ['Janitor', 'DMProClean', 'Greeny', 'Helpers City', 'Sparkle', 'Keep Clean', 'Cleanservice']) assert.ok(cleaning.some(f => f.name === n), n + ' в «Уборке»');
  for (const n of ['Extra Clean', 'Sofa Clean Expert', 'Keep Clean', 'Metla Cleaning', 'Cleanservice']) assert.ok(dry.some(f => f.name === n), n + ' в «Химчистке»');
  assert.ok(!cleaning.some(f => f.name === 'Extra Clean' || f.name === 'Sofa Clean Expert'), 'чистые химчистки — не в «Уборке»');
  assert.ok(cleaning.length >= 12 && dry.length >= 8, `уборка ${cleaning.length}, химчистка ${dry.length}`);

  const price = (list, n) => (list.find(f => f.name === n).facts.find(x => x.label === 'Цена') || {}).value;
  assert.equal(price(cleaning, 'DMProClean'), 'от 89 ₾');
  assert.equal(price(dry, 'Metla Cleaning'), 'от 120 ₾', 'цена за м² (3 ₾) в «от» не берётся');
  assert.equal(price(dry, 'Extra Clean'), 'от 80 ₾');
  assert.equal(price(cleaning, 'Cleanservice'), 'от 5 ₾', 'у Cleanservice остались только цены за м²: показываем их');
  const hours = (list, n) => (list.find(f => f.name === n).facts.find(x => x.label === 'Часы') || {}).value;
  assert.equal(hours(cleaning, 'Janitor'), undefined, 'круглосуточно показывается строкой «Работает круглосуточно», не фактом');
  assert.ok(cleaning.find(f => f.name === 'Janitor').open.on, 'Janitor круглосуточно');
  assert.ok(/Пн–Сб/.test(hours(dry, 'Keep Clean')), 'Keep Clean: Пн–Сб');
  // Компании из рекламы Facebook (владелец 2026-12-07, «да, добавляй»): 7 штук, данные с их сайтов и страниц.
  const fb = ['Cleaning Rustavi', 'Fresh Space', 'Cleanways', 'Tidy Batumi', 'Clean Corner', 'Cleaning Service', 'Clean House Plus'];
  for (const n of fb) assert.ok(seed.find(x => x.name === n), n + ' в начальной загрузке');
  for (const n of ['Fresh Space', 'Cleanways', 'Clean Corner', 'Cleaning Service', 'Clean House Plus']) assert.ok(cleaning.some(f => f.name === n), n + ' в «Уборке»');
  assert.ok(dry.some(f => f.name === 'Cleanways') && dry.some(f => f.name === 'Fresh Space'), 'химчистка у Cleanways и Fresh Space');
  assert.equal(price(cleaning, 'Cleanways'), 'от 80 ₾', 'у Cleanways: химчистка от 80, генеральная от 150 — берётся меньшая');
  // Списки раздела — про Тбилиси: компании только из Батуми и Рустави в них не идут.
  assert.ok(!cleaning.some(f => f.name === 'Tidy Batumi' || f.name === 'Cleaning Rustavi') && !dry.some(f => f.name === 'Cleaning Rustavi'), 'Батуми и Рустави — не в списках Тбилиси');
  assert.ok(cleaning.some(f => f.name === 'Helpers City'), 'Helpers City (Тбилиси и Батуми) остаётся');
  const tidy = await listings.bySlug('tidycity', 'ru');
  assert.ok(tidy && tidy.hours.includes('09:00–22:00'), 'карточка Tidy Batumi открывается, часы с сайта');
  assert.ok(await listings.bySlug('cleanings', 'ru'), 'карточка Cleaning Rustavi открывается');
  console.log('ok company-cleaning', cleaning.length, dry.length);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
