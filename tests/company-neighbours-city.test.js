// Карточки справочника (аудит 2026-12-17, docs/seo-audit-2026-12-17.md, 5.1 и 5.2):
// 1) город в заголовке, описании и H1 — по «где работает», а не всегда Тбилиси;
// 2) «Другие компании» у карточек без общей услуги — соседи по разделу каталога: на каждую карточку ведёт ссылка,
//    до любой можно дойти за несколько переходов от первой страницы списка. Данные ненастоящие.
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

const prospects = require('../src/services/prospect.service');
const listing = require('../src/services/listing.service');
const catalogPages = require('../src/services/catalogPages.service');
const companyPages = require('../src/services/companyPage.service');
const COPY = require('../src/config/listing-copy');
const { AREA } = require('../src/config/catalog-terms');

(async () => {
  // Словарь: у каждого города из списка районов есть форма «в городе» на трёх языках; коды Тбилиси и «вся Грузия» города не задают.
  const TBILISI = ['tbilisi_all', 'tbilisi_suburbs', 'route_tbilisi_batumi', 'georgia', 'regions'];
  for (const code of Object.keys(AREA)) if (!TBILISI.includes(code)) for (const lang of ['ka', 'ru', 'en']) assert.ok(COPY[lang].inCities[code], `${code}: нет формы «в городе» (${lang})`);
  for (const lang of ['ru', 'en']) assert.deepEqual(Object.keys(COPY[lang].inCities).sort(), Object.keys(COPY.ka.inCities).sort(), 'одни и те же города на трёх языках');
  for (const lang of ['ka', 'ru', 'en']) assert.equal(COPY[lang].inCities.tbilisi, COPY[lang].inCity, 'Тбилиси — прежняя форма');

  // Выбор города: нет районов, район Тбилиси, «вся Грузия» или рейс из Тбилиси — Тбилиси; иначе первый город списка.
  const city = listing.cityOf;
  assert.equal(city(null), 'tbilisi'); assert.equal(city({}), 'tbilisi'); assert.equal(city({ areas: [] }), 'tbilisi');
  assert.equal(city({ areas: ['batumi'] }), 'batumi'); assert.equal(city({ areas: ['kutaisi', 'batumi'] }), 'kutaisi'); assert.equal(city({ areas: ['gori'] }), 'gori');
  assert.equal(city({ areas: ['batumi', 'tbilisi_all'] }), 'tbilisi'); assert.equal(city({ areas: ['georgia'] }), 'tbilisi'); assert.equal(city({ areas: ['route_tbilisi_batumi'] }), 'tbilisi');
  assert.equal(city({ areas: ['rustavi', 'tbilisi_suburbs'] }), 'tbilisi');

  // Карточки справочника: большой раздел плитки (Тбилиси без районов, Батуми, Кутаиси, смешанная), малый — девелоперы.
  const mk = (prefix, n, extras, areas, start) => Array.from({ length: n }, (_, i) => ({ name: `${prefix} ${i + 1}`, phones: ['+995595' + String(start + i)], extras: [extras], ...(areas ? { areas } : {}) }));
  const batch = [
    ...mk('Tile Tbilisi', 40, 'tiles_goods', null, 200000), ...mk('Tile Batumi', 12, 'tiles_goods', ['batumi'], 210000), ...mk('Tile Kutaisi', 8, 'tiles_goods', ['kutaisi', 'batumi'], 220000),
    ...mk('Dev', 3, 'developer', ['tbilisi_all'], 230000), { name: 'Mixed Shop', phones: ['+995595240001'], extras: ['tiles_goods'], areas: ['batumi', 'tbilisi_all'] },
  ];
  const made = await prospects.importDirectory(batch, { source: 'directory_test' });
  assert.equal(made.created, batch.length, JSON.stringify(made));
  const slugOf = async name => (await pool.query('SELECT slug FROM outreach_prospects WHERE name = $1', [name])).rows[0].slug;

  // Город в заголовке, описании и H1 — на трёх языках.
  const batumi = await slugOf('Tile Batumi 1');
  const ru = await listing.bySlug(batumi, 'ru'), ka = await listing.bySlug(batumi, 'ka'), en = await listing.bySlug(batumi, 'en');
  assert.equal(ru.city.code, 'batumi'); assert.equal(ru.city.name, 'Батуми'); assert.equal(ru.city.nameEn, 'Batumi');
  assert.match(ru.title, /в Батуми/); assert.ok(!/Тбилиси/.test(ru.title)); assert.match(ru.metaDescription, /в Батуми\./); assert.ok(!/в Тбилиси/.test(ru.metaDescription)); assert.match(ru.h1Tail, /в Батуми$/); assert.match(ru.summary, /в Батуми\./);
  assert.match(ka.title, /ბათუმში/); assert.ok(!/თბილისში/.test(ka.title)); assert.match(ka.metaDescription, /ბათუმში\./); assert.match(ka.h1Tail, /ბათუმში$/);
  assert.match(en.title, /in Batumi/); assert.ok(!/Tbilisi/.test(en.title)); assert.match(en.metaDescription, /in Batumi\./); assert.match(en.h1Tail, /in Batumi$/);
  for (const c of [ru, ka, en]) assert.ok(c.title.length <= 65, 'заголовок не длиннее 65 знаков: ' + c.title);
  // Хлебные крошки: раздел каталога у батумской карточки — без города, у тбилисской — как был («… в Тбилиси»); последняя крошка — сама компания.
  const tbRu = await listing.bySlug(await slugOf('Tile Tbilisi 1'), 'ru'), tbKa = await listing.bySlug(await slugOf('Tile Tbilisi 1'), 'ka');
  assert.deepEqual(ru.crumbs.map(c => c.name), ['Главная', 'Плитка', 'Tile Batumi 1']); assert.deepEqual(en.crumbs.map(c => c.name), ['Home', 'Tiles', 'Tile Batumi 1']); assert.equal(ka.crumbs[1].name, 'კაფელ-მეტლახი');
  assert.deepEqual(tbRu.crumbs.map(c => c.name), ['Главная', 'Плитка и керамогранит в Тбилиси', 'Tile Tbilisi 1']); assert.equal(tbKa.crumbs[1].name, 'კაფელ-მეტლახი თბილისში');
  assert.equal(ru.crumbs[1].href, tbRu.crumbs[1].href, 'крошка ведёт на тот же раздел');
  assert.match((await listing.bySlug(await slugOf('Tile Kutaisi 1'), 'ru')).title, /в Кутаиси/, 'первый город списка');
  assert.match((await listing.bySlug(await slugOf('Tile Tbilisi 1'), 'ru')).title, /в Тбилиси/, 'без районов — Тбилиси, как раньше');
  assert.match((await listing.bySlug(await slugOf('Mixed Shop'), 'ru')).title, /в Тбилиси/, 'есть район Тбилиси — Тбилиси');
  assert.match((await listing.bySlug(await slugOf('Mixed Shop'), 'ka')).title, /თბილისში/);

  // «Другие компании»: шесть соседей по разделу, не сама карточка, без повторов, только открытые поиску.
  const tiles = (await pool.query("SELECT slug, name FROM outreach_prospects WHERE source = 'directory_test' AND (name LIKE 'Tile %' OR name = 'Mixed Shop')")).rows;
  const tileSlugs = new Set(tiles.map(r => r.slug)), batumiSlugs = new Set(tiles.filter(r => /^Tile Batumi/.test(r.name)).map(r => r.slug));
  assert.equal(tiles.length, 61);
  const out = new Map(), slugFromHref = href => href.split('/company/')[1];
  for (const { slug } of tiles) {
    const c = await listing.bySlug(slug, 'ru'), links = c.similar.map(s => slugFromHref(s.href));
    assert.equal(links.length, 6, slug + ': шесть ссылок'); assert.ok(!links.includes(slug), slug + ': не на себя'); assert.equal(new Set(links).size, 6, slug + ': без повторов');
    assert.ok(links.every(s => tileSlugs.has(s)), slug + ': только свой раздел'); assert.ok(c.similar.every(s => s.href.startsWith('/ru/company/') && s.name), 'ссылки на языке страницы, с названием');
    out.set(slug, links);
  }
  // На каждую карточку ведёт не меньше двух ссылок, а от первой страницы списка раздела до любой — не больше шести переходов.
  const incoming = new Map(tiles.map(r => [r.slug, 0]));
  for (const links of out.values()) for (const s of links) incoming.set(s, incoming.get(s) + 1);
  assert.ok(Math.min(...incoming.values()) >= 2, 'у каждой карточки не меньше двух входящих ссылок: ' + JSON.stringify([...incoming.values()].sort((a, b) => a - b).slice(0, 5)));
  const section = await catalogPages.category('kafel-metlakhi', 'ru');
  const seeds = section.rows.slice(0, 24).map(r => r.slug).filter(s => tileSlugs.has(s));
  assert.equal(seeds.length, 24, 'первая страница списка — 24 карточки раздела');
  const depth = new Map(seeds.map(s => [s, 0])); let frontier = [...seeds];
  while (frontier.length) { const next = []; for (const s of frontier) for (const t of out.get(s)) if (!depth.has(t)) { depth.set(t, depth.get(s) + 1); next.push(t); } frontier = next; }
  assert.equal(depth.size, tiles.length, 'по ссылкам достижимы все карточки раздела');
  assert.ok(Math.max(...depth.values()) <= 6, 'не больше шести переходов: ' + Math.max(...depth.values()));
  // Дальние ссылки — сначала из того же города: у батумской карточки не меньше четырёх батумских соседей из шести.
  for (const s of batumiSlugs) assert.ok(out.get(s).filter(t => batumiSlugs.has(t)).length >= 4, s + ': соседи из того же города');
  // Набор не меняется между запросами и одинаков на трёх языках.
  const again = await listing.bySlug(batumi, 'ka');
  assert.deepEqual(again.similar.map(s => slugFromHref(s.href)), out.get(batumi), 'один набор на всех языках и между запросами');
  assert.ok(again.similar.every(s => s.href.startsWith('/company/')), 'грузинские ссылки без префикса языка');

  // Малый раздел (3 компании): каждая ссылается на двух других.
  const devs = (await pool.query("SELECT slug FROM outreach_prospects WHERE name LIKE 'Dev %'")).rows.map(r => r.slug);
  for (const s of devs) { const links = (await listing.bySlug(s, 'ru')).similar.map(x => slugFromHref(x.href)).sort(); assert.deepEqual(links, devs.filter(d => d !== s).sort(), 'малый раздел: все остальные'); }

  // Закрытая поиску карточка (нет номера) не попадает в соседи и не ссылается наружу лишнего.
  const hidden = await slugOf('Tile Tbilisi 5');
  await pool.query("UPDATE outreach_prospects SET phone = '123' WHERE slug = $1", [hidden]);
  assert.ok(!(await listing.published()).includes(hidden), 'карточка без номера не в карте сайта');
  for (const { slug } of tiles.filter(r => r.slug !== hidden)) assert.ok(!(await listing.bySlug(slug, 'ru')).similar.some(s => slugFromHref(s.href) === hidden), slug + ': закрытая карточка не в соседях');

  // Своя компания с общей услугой: блок прежний — по услуге, без справочника. Своя компания без общей услуги: блока нет, и справочник в него не попадает,
  // даже если у неё в карточке тот же раздел; карточки справочника в свою очередь не ссылаются на неё (docs/directory.md).
  await prospects.importMany([{ name: 'Own Movers A', phone: '599300001', services: ['movers'] }, { name: 'Own Movers B', phone: '599300002', services: ['movers'] }, { name: 'Own Junk', phone: '599300003', services: ['junk'] }], { source: 'test' });
  await pool.query("UPDATE outreach_prospects SET listed_at = NOW() WHERE name LIKE 'Own %'");
  await pool.query("UPDATE outreach_prospects SET facts = '{\"extras\":[\"tiles_goods\"]}'::jsonb WHERE name = 'Own Junk'");
  await companyPages.ensureProspectPages();
  const ownA = await listing.bySlug(await slugOf('Own Movers A'), 'ru');
  assert.deepEqual(ownA.similar.map(s => s.name), ['Own Movers B'], 'своя компания: похожие по услуге, как раньше');
  const ownJunkSlug = await slugOf('Own Junk'), ownJunk = await listing.bySlug(ownJunkSlug, 'ru');
  assert.ok(ownJunk, 'своя компания открывается'); assert.deepEqual(ownJunk.similar, [], 'своя компания без общей услуги: блока нет, справочник не подмешан');
  for (const { slug } of tiles.filter(r => r.slug !== hidden)) assert.ok(!(await listing.bySlug(slug, 'ru')).similar.some(s => slugFromHref(s.href) === ownJunkSlug), slug + ': своя компания не в соседях справочника');
  assert.equal((await listing.bySlug(await slugOf('Tile Tbilisi 1'), 'ru')).similar.length, 6, 'у справочной карточки по-прежнему шесть ссылок');

  // Страница: заголовок, разметка и блок на настоящей карточке.
  const express = require('express'), app = express();
  app.set('view engine', 'ejs'); app.set('views', path.join(__dirname, '../src/views'));
  app.use(express.json()); app.use(require('cookie-parser')());
  app.use((req, res, next) => { const i18n = require('../src/config/i18n'); req.lang = 'ru'; res.locals.lang = 'ru'; res.locals.t = i18n.translate('ru'); res.locals.currentPath = req.path; next(); });
  app.use('/', require('../src/routes/public.routes')); app.use('/:locale(ru|en)', require('../src/routes/public.routes'));
  const server = app.listen(0), base = `http://127.0.0.1:${server.address().port}`;
  try {
    const page = async p => { const r = await fetch(base + p); assert.equal(r.status, 200, p); return r.text(); };
    const html = await page('/ru/company/' + batumi);
    assert.match(html, /<title>[^<]*в Батуми[^<]*<\/title>/); assert.ok(!/<title>[^<]*Тбилиси/.test(html));
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find(n => n.areaServed);
    assert.deepEqual(ld.areaServed, ['Батуми'], 'в разметке — город карточки без повторов');
    const crumbLd = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find(n => n['@type'] === 'BreadcrumbList');
    assert.deepEqual(crumbLd.itemListElement.map(i => i.name), ['Главная', 'Плитка', 'Tile Batumi 1'], 'крошки в разметке — без «Тбилиси»');
    const block = [...new Set([...html.matchAll(/href="(\/ru\/company\/[^"#?]+)"/g)].map(m => m[1]))].filter(h => h !== '/ru/company/' + batumi);
    assert.equal(block.length, 6, 'на странице шесть ссылок на другие компании: ' + block.join(' '));
    assert.match(html, /Другие компании/);
    const tb = await page('/ru/company/' + (await slugOf('Tile Tbilisi 1')));
    assert.match(tb, /<title>[^<]*в Тбилиси[^<]*<\/title>/);
    assert.ok(JSON.parse(tb.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find(n => n.areaServed).areaServed[0] === 'Тбилиси');
  } finally { server.close(); server.closeAllConnections(); }
  // Даём соединениям закрыться до выхода: иначе на Windows процесс падает на проверке libuv при process.exit.
  await new Promise(resolve => setTimeout(resolve, 200));
  console.log('company-neighbours-city: ok');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
