// Справочник компаний (docs/directory.md): загрузка только добавляет, карточки закрыты от Google и не раздувают главную,
// список обзвона и выбор моделью; разделы магазинов открыты списками. Данные ненастоящие.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
pool.withTransaction = async fn => { const backup = db.backup(); try { return await fn(pool); } catch (e) { backup.restore(); throw e; } };
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/sms.service', { sendOtp: async () => ({ providerMessageId: 'x', messageBody: 'c' }), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/translation.service', { translateOrder: async () => null, detectLang: () => 'ru', translateText: async () => null, translateProviderDescription: async () => null });
stub('../src/services/telegram.service', { notifyModeratorText: async () => {}, notifyModeratorNewMaster: async () => {}, notifyModerator: async () => {} });
process.env.DOMAIN = 'xtender.ge';
delete process.env.OPENROUTER_API_KEY;

const build = require('../scripts/build-directory');
const prospects = require('../src/services/prospect.service');
const listing = require('../src/services/listing.service');
const catalogPages = require('../src/services/catalogPages.service');
const rank = require('../src/services/rank.service');

(async () => {
  // Сборщик: часы, группы, повторы, лишние сегменты.
  assert.deepEqual(build.parseHours('Пн–Пт: 10:00–19:00, Сб–Вс: Закрыто'), [{ d: 'mon-fri', f: '10:00', t: '19:00' }]);
  assert.deepEqual(build.parseHours('Пн–Пт: 09:00–18:00, Сб: 10:00–15:00'), [{ d: 'mon-fri', f: '09:00', t: '18:00' }, { d: 'sat', f: '10:00', t: '15:00' }]);
  const built = build.build([
    { name: 'Плитка Плюс', segment: 'Поставщики материалов и оборудования', material_groups: ['Плитка и камень'], phones: ['+995 595 11 22 33'], city: 'Тбилиси', hours: 'Пн–Вс: 09:00–19:00', sources: ['yell.ge'] },
    { name: 'Повтор', segment: 'Поставщики материалов и оборудования', material_groups: ['Полы'], phones: ['595112233'], sources: ['yell.ge'] },
    { name: 'Без номера', segment: 'Подрядчики и строительные компании', phones: [] },
    { name: 'Девелопер', segment: 'Девелоперы', phones: ['595000111'] },
    { name: 'Лифты', segment: 'Поставщики материалов и оборудования', material_groups: [], phones: ['595000222'] },
    { name: 'Мебель Дом', segment: 'Мебель, дом, бытовая техника', raw_categories: ['мебель'], phones: ['595000333'] },
    { name: 'Zrobim Architects', segment: 'Подрядчики и строительные компании', phones: ['322999888'] },
    { name: 'New Concept – Design & Renovation', segment: 'Подрядчики и строительные компании', phones: ['322999777'] },
    { name: 'Ремонт Про', segment: 'Подрядчики и строительные компании', phones: ['322123456'], city: 'Батуми' },
  ]);
  assert.equal(built.rows.length, 6); assert.deepEqual(built.rows.map(r => r.extras[0]), ['tiles_goods', 'developer', 'furniture_shop', 'design_arch', 'renovation', 'renovation']); assert.deepEqual(built.rows[0].extras, ['tiles_goods']); assert.deepEqual(built.rows[0].phones, ['+995595112233']);
  assert.deepEqual(built.rows[5].areas, ['batumi']);
  assert.ok(built.skipped.phone_repeat && built.skipped.no_phone && built.skipped.no_known_group);

  // Обычная компания (из списка обзвона): должна остаться как была.
  await prospects.importMany([{ name: 'Своя компания', phone: '+995599000001', services: ['movers'] }], { source: 'test' });
  const own = (await pool.query("SELECT id FROM outreach_prospects WHERE phone = '+995599000001'")).rows[0];
  await pool.query("UPDATE outreach_prospects SET listed_at = NOW(), facts = '{\"extras\":[\"heating\"]}'::jsonb WHERE id = $1", [own.id]);
  await pool.query("INSERT INTO masters (name, phone, is_active) VALUES ('Свой мастер', '+995599000002', true)").catch(() => {});

  // Загрузка: только добавляет, известное пропускает, факты — только коды.
  const batch = [
    ...Array.from({ length: 30 }, (_, i) => i + 1).map(n => ({ name: 'Магазин плитки ' + n, phones: ['+995595' + String(100000 + n)], extras: ['tiles_goods'], areas: ['tbilisi_all'], hours: [{ d: 'mon-sun', f: '09:00', t: '19:00' }], facts_source: 'yell.ge', website: 'https://plitka' + n + '.example.ge' })),
    { name: 'Своя компания (повтор)', phones: ['+995599000001'], extras: ['tiles_goods'] },
    { name: 'Без услуги', phones: ['+995595100099'], extras: ['нет-такой'] },
    { name: 'Без номера', extras: ['tiles_goods'] },
  ];
  const first = await prospects.importDirectory(batch, { source: 'directory_test' });
  assert.equal(first.created, 30, JSON.stringify(first)); assert.deepEqual(first.skipped.map(s => s.reason).sort(), ['already_listed', 'need_name_and_phone', 'no_known_service']);
  const again = await prospects.importDirectory(batch.slice(0, 2), { source: 'directory_test' });
  assert.equal(again.created, 0); assert.ok(again.skipped.every(s => s.reason === 'already_listed'));
  await assert.rejects(() => prospects.importDirectory(batch, { source: 'not-directory' }));
  const ownAfter = (await pool.query('SELECT name, facts FROM outreach_prospects WHERE id = $1', [own.id])).rows[0];
  assert.equal(ownAfter.name, 'Своя компания', 'чужая карточка не изменена');

  // Перенос: строка справочника меняет раздел, чужая карточка и неизвестный номер — нет.
  const mv = await prospects.retagDirectory([{ phone: '+995595100001', extras: ['design_arch'] }, { phone: '+995599000001', extras: ['design_arch'] }, { phone: '+995500000000', extras: ['design_arch'] }, { phone: '+995595100002', extras: ['нет-такой'] }]);
  assert.equal(mv.changed, 1, JSON.stringify(mv)); assert.deepEqual(mv.skipped.map(x => x.reason).sort(), ['need_phone_and_known_service', 'not_in_directory', 'not_in_directory']);
  const moved = (await pool.query("SELECT facts FROM outreach_prospects WHERE phone = '+995595100001'")).rows[0].facts;
  assert.deepEqual(moved.extras, ['design_arch']);
  await prospects.retagDirectory([{ phone: '+995595100001', extras: ['tiles_goods'] }]);
  assert.equal((await pool.query("SELECT facts FROM outreach_prospects WHERE phone = '+995599000001'")).rows[0].facts.extras[0], 'heating', 'чужая карточка не тронута');

  // Видимость: справочник виден странице раздела и карточке по ссылке, не главной, не выбору моделью, не карте сайта, не списку обзвона.
  const row = (await pool.query("SELECT slug FROM outreach_prospects WHERE source = 'directory_test' ORDER BY id LIMIT 1")).rows[0];
  assert.ok(row.slug, 'у загруженной компании есть адрес страницы');
  const card = await listing.bySlug(row.slug, 'ru');
  assert.ok(card, 'карточка открывается по прямой ссылке'); assert.equal(card.indexable, true, 'карточка справочника открыта для Google');
  assert.ok((await listing.published()).includes(row.slug), 'карточка в карте сайта');
  assert.ok(!(await listing.homeCards('ru')).some(c => c.href.endsWith(row.slug)), 'на главной нет');
  const shops = await catalogPages.category('kafel-metlakhi', 'ru');
  assert.ok(shops && shops.rows.length >= 30 && shops.indexable, 'раздел магазинов плитки открыт списком');
  assert.ok(shops.rows.some(c => c.slug === row.slug));
  const listed = await prospects.list({});
  assert.ok(!listed.rows.some(r => String(r.source).startsWith('directory')), 'в списке обзвона справочника нет');
  const again2 = await catalogPages.category('kafel-metlakhi', 'ru');
  assert.equal(again2.rows.length, shops.rows.length, 'повторная сборка (кэш) даёт то же');

  // Страницы: список раздела постранично (24), карточка справочника закрыта от Google.
  const express = require('express'), app = express();
  app.set('view engine', 'ejs'); app.set('views', path.join(__dirname, '../src/views'));
  app.use(express.json()); app.use(require('cookie-parser')());
  app.use((req, res, next) => { const i18n = require('../src/config/i18n'); req.lang = 'ru'; res.locals.lang = 'ru'; res.locals.t = i18n.translate('ru'); res.locals.currentPath = req.path; next(); });
  app.use('/', require('../src/routes/public.routes')); app.use('/:locale(ru|en)', require('../src/routes/public.routes'));
  const server = app.listen(0), base = `http://127.0.0.1:${server.address().port}`;
  try {
    const p1 = await (await fetch(base + '/ru/catalog/kafel-metlakhi')).text(), p2 = await (await fetch(base + '/ru/catalog/kafel-metlakhi?page=2')).text();
    assert.ok(p1.includes('rel="next"') && !p1.includes('rel="prev"') && !/name="robots" content="[^"]*noindex/.test(p1), 'первая страница списка открыта и ведёт дальше');
    assert.ok(p2.includes('rel="prev"') && /noindex/.test(p2), 'вторая страница закрыта от Google');
    const cardPage = await fetch(base + '/ru/company/' + row.slug), html = await cardPage.text();
    assert.equal(cardPage.status, 200); assert.ok(!/name="robots"[^>]*noindex/.test(html), 'карточка справочника без noindex');
    const sitemap = await (await fetch(base + '/sitemap.xml')).text();
    assert.ok(sitemap.includes('/company/' + row.slug), 'карточка справочника в карте сайта'); assert.ok(sitemap.includes('/catalog/kafel-metlakhi'), 'раздел магазинов в карте сайта');
  } finally { server.close(); }

  // Выбор моделью: раздел магазинов — строка s:…, модель выбирает её, страница получает три магазина.
  rank.reset();
  const cat = await rank.catalog();
  assert.ok(cat.lines.some(l => l.id === 's:kafel-metlakhi' && /SHOP CATEGORY/.test(l.text)), 'раздел магазинов в базе для модели');
  assert.ok(!cat.lines.some(l => l.id.startsWith('c:') && l.id.includes('magazin-plitki')), 'отдельных магазинов справочника в базе модели нет');
  rank.useModel(async () => JSON.stringify({ picks: [{ id: 's:kafel-metlakhi', tier: 'exact', score: 90, why: 'плитка' }, { id: 's:нет-такого', tier: 'exact', score: 80, why: 'x' }] }));
  const ans = await rank.rank('купить плитку для ванной', 'ru');
  const shopItem = ans.items.find(i => i.kind === 'shops');
  assert.ok(shopItem && shopItem.shops.length === 3 && shopItem.shop.n >= 30, 'раздел магазинов с тремя карточками');
  assert.ok(!ans.items.some(i => i.shop && i.shop.slug === 'нет-такого'), 'чужой раздел отброшен');
  console.log('directory: ok');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
