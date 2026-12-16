// Загрузка карточек компаний из кода (config/company-listings-seed.js): все открываются один раз, повтор ничего не меняет,
// удалённая владельцем и отказавшаяся от звонков не открываются; на главной — с пометкой «не подтвердил» и логотипом, без номера.
// KEEP=порт — не выключать сервер (посмотреть глазами).
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), http = require('http');
process.env.DOMAIN = 'xtender.test';
const db = require('pg-mem').newDb(), root = path.join(__dirname, '..');
db.public.none(fs.readFileSync(path.join(root, 'schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
pool.withTransaction = async fn => { const backup = db.backup(); try { return await fn(pool); } catch (e) { backup.restore(); throw e; } };
const stub = (p, exports) => { require.cache[require.resolve(p)] = { exports }; };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/sms.service', { sendOtp: async () => ({}), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/telegram.service', new Proxy({}, { get: () => async () => null }));
stub('../src/services/translation.service', { translateOrder: async () => null, detectLang: () => 'ru', translateText: async () => null, translateProviderDescription: async () => null });
const { translate, normalizeLang } = require('../src/config/i18n');
const listings = require('../src/services/listing.service'), seed = require('../src/config/company-listings-seed');
function site(port) {
  const express = require('express'), app = express();
  app.use(express.json()); app.use(require('cookie-parser')()); app.use(express.static(path.join(root, 'public')));
  app.set('view engine', 'ejs'); app.set('views', path.join(root, 'src/views'));
  app.use((req, res, next) => { req.lang = normalizeLang(req.cookies.lang); Object.assign(res.locals, { lang: req.lang, currentPath: req.originalUrl, t: translate(req.lang), isRememberedProvider: false, googleTagId: '' }); next(); });
  const routes = require('../src/routes/public.routes');
  app.use('/', routes); app.use('/:locale(ru|en)', routes);
  app.use((e, req, res, next) => { console.error(e); res.status(500).send(String(e.stack)); });
  return new Promise(resolve => { const s = http.createServer(app).listen(port, '127.0.0.1', () => resolve(s)); });
}
(async () => {
  // Эти проверки — про вход по коду из SMS: выключатель «номера без кода» (по умолчанию включён, 2026-12-15) здесь выключен.
  await require('../src/services/settings.service').setCatalogOpenContacts(false);
  // Как на сайте: часть компаний уже в списке обзвона; одна отказалась, одну владелец удалил.
  await require('../src/services/prospect.service').importMany([
    { name: 'gatana.ge', website: 'https://gatana.ge', services: ['junk'] }, { name: 'litex.ge', phone: '595270900', website: 'https://litex.ge', services: ['junk'] }], { source: 'test' });
  await pool.query("UPDATE outreach_prospects SET removed_at = NOW() WHERE website LIKE '%litex%'");
  const stop = seed.find(s => s.name === 'გამტანერი');
  await pool.query("INSERT INTO outreach_optouts (phone) VALUES ($1)", ['+995' + stop.phone]);

  const first = await listings.ensureSeed();
  assert.equal(first.opened, seed.length - 2, JSON.stringify(first));
  // Профиль переставляет доп. услуги уже открытой карточки (WELT: из «сантехники» в «вентиляцию»), повтор ничего не меняет.
  await pool.query(`UPDATE outreach_prospects SET facts = '{"extras":["plumbing_goods","heating","electrical_goods","aircon"]}'::jsonb WHERE slug = 'welt'`);
  const again = await listings.ensureSeed();
  assert.equal(again.profileExtras, 1, 'WELT переставлен');
  assert.deepEqual((await pool.query("SELECT facts FROM outreach_prospects WHERE slug = 'welt'")).rows[0].facts.extras.slice(0, 2), ['ventilation', 'aircon']);
  assert.equal((await listings.ensureSeed()).profileExtras, 0, 'повтор не переставляет');
  assert.deepEqual([again.created, again.opened], [0, 0], 'повтор ничего не меняет');
  const rows = (await pool.query('SELECT * FROM outreach_prospects')).rows;
  assert.ok(!rows.find(r => /litex/.test(r.website || '')).listed_at, 'удалённая не открыта');
  assert.equal(rows.find(r => /gatana\.ge$/.test(r.website || '')).phone, '+995555550032', 'номер дописан');
  assert.equal(new Set(rows.map(r => r.slug)).size, rows.length, 'адреса разные');

  const server = await site(Number(process.env.KEEP) || 0), base = 'http://127.0.0.1:' + server.address().port;
  const get = async p => { const r = await fetch(base + p); return { status: r.status, html: await r.text() }; };
  // Новая главная (2026-12-04): компании — в разделах каталога и в поиске, не каруселью; номеров на главной нет.
  const home = (await get('/ru')).html, block = home.slice(home.indexOf('class="hv-top"'), home.indexOf('class="hv-join"'));
  assert.ok(block.includes('id="home-groups"') && !/5\d{2}[ -]?\d{2}[ -]?\d{2}[ -]?\d{2}/.test(block.replace(/data-story="[^"]*"/g, '')), 'разделы есть, номеров на главной нет');
  for (const r of rows.filter(r => r.slug && !/litex/.test(r.slug) && !require('../src/services/listing.service').HIDDEN_SLUGS.has(r.slug) && r.phone !== '+995' + stop.phone)) for (const p of ['', '/ru', '/en']) {
    const page = await get(p + '/company/' + r.slug);
    assert.equal(page.status, 200, p + '/company/' + r.slug);
    assert.ok(page.html.includes('data-unconfirmed') && page.html.includes('data-owner="remove"'), 'пометка и удаление: ' + r.slug);
    assert.ok(!page.html.includes('ნომერი დადასტურებულია SMS') || p, 'нет отметки «номер подтверждён»');
  }
  assert.equal((await get('/company/litex')).status, 404);
  assert.ok(block.includes('/ru/catalog/samsheneblo-masalebi'), 'магазины — своя группа разделов');
  assert.ok((await get('/ru/company/gorgia')).html.includes('стройматериалы') && (await get('/ru/company/elwork')).html.includes('электрика'));
  assert.ok((await get('/ru/company/smartplumber')).html.includes('Вызов сантехника') && (await get('/ru/company/gorgia')).html.includes('09:00'), 'цены и часы');
  assert.ok(!(await get('/ru/company/gadaitane')).html.includes('evakuatori-tbilisi'), 'нет ссылки на пустую страницу');
  // Профиль из Facebook (config/company-profiles.js): своё описание, направления, видео плеером Facebook, Facebook и Messenger.
  const fb = (await get('/ru/company/factorymegobroba')).html;
  assert.ok(fb.includes('data-profile-about') && fb.includes('Salamander') && fb.includes('Противопожарные двери'), 'описание и направления');
  assert.equal((fb.match(/<iframe data-video="\d"/g) || []).length, 4, 'четыре плеера, адреса Facebook в коде страницы нет');
  assert.ok(!/facebook\.com\/(plugins|reel)|m\.me\//.test(fb.replace(/"sameAs":\[[^\]]*\]/, '')), 'ссылок на Facebook, Messenger и ролики в разметке нет — только после кода из SMS');
  assert.ok(fb.includes('data-contact="facebook"') && fb.includes('data-contact="messenger"') && fb.includes('data-contact="video:3"') && fb.includes('sandbox="allow-scripts'), 'кнопки через код из SMS, плеер в песочнице');
  assert.ok(fb.includes('"sameAs":["https://www.facebook.com/factorymegobroba"]') && fb.includes('Гурамишвили'), 'Facebook в разметке для поиска, адрес');
  assert.ok(fb.includes('страница в Facebook') && !fb.includes('noindex'), 'источник — Facebook, страница открыта поиску');
  assert.ok(fb.includes('<title>Megobroba Factory — окна, двери, стекло, перголы в Тбилиси | xtender.ge</title>') && !fb.includes('Часы работы, транспорт'), 'свой заголовок и описание');
  assert.ok(fb.includes('"item":"http://xtender.test/ru/catalog/kar-fanjara"') || fb.includes('/ru/catalog/kar-fanjara"'), 'крошки ведут в раздел «Двери и окна»');
  assert.ok(fb.includes('Где находится Megobroba Factory?') && !fb.includes('Также: двери и окна'), 'свои вопросы-ответы');
  assert.ok((await get('/ru/catalog/kar-fanjara')).html.includes('/ru/company/factorymegobroba'), 'карточка в разделе каталога');
  const vent = (await get('/ru/catalog/ventilacia')).html;
  assert.ok(['welt', 'magifan', 'coldmetal'].every(x => vent.includes('/ru/company/' + x)) && !vent.includes('noindex'), 'раздел «Вентиляция» с тремя компаниями открыт поиску');
  assert.ok((await get('/ru/company/welt')).html.includes('"item":"http://xtender.test/ru/catalog/ventilacia"') || (await get('/ru/company/welt')).html.includes('/ru/catalog/ventilacia"'), 'WELT — крошки в «Вентиляцию»');
  // Главная: новые компании кружками, с логотипом и видео по нажатию (плеера в разметке нет до нажатия).
  const homeRu = (await get('/ru')).html;
  // 2026-12-16: кружков «Новые компании» на главной больше нет (владелец), компании — в ленте видео и на страницах категорий.
  assert.ok(!homeRu.includes('data-hv-stories') && homeRu.includes('href="/ru/catalog/samsheneblo-masalebi"'), 'кружков нет, ссылки на страницы категорий есть');
  assert.ok(homeRu.indexOf('class="hv-one"') < homeRu.indexOf('data-hv-offers') && homeRu.indexOf('data-hv-offers') < homeRu.indexOf('id="home-work"') && homeRu.indexOf('id="home-work"') < homeRu.indexOf('id="faq"'), 'порядок главной: поиск с подсказками, лента видео по категориям, о сервисе и мастера, вопросы');
  assert.ok(!/hv-banner|data-hv-doors|hv-urgent|class="hv-groups"|class="hv-group"/.test(homeRu), 'на главной только поиск: баннера, трёх дверей, «Срочно» и раскрывающихся разделов нет');
  assert.ok(!/hvStoryView|data-story=|plugins\/video/.test(homeRu), 'на главной нет окна и плеера: кружок ведёт на страницу компании');
  // Переход на Facebook — только после кода из SMS: без сессии каталога сервер просит код; плеер приходит переадресацией.
  const noCode = await (await fetch(base + '/ru/company/factorymegobroba/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ channel: 'messenger' }) })).json();
  assert.ok(noCode.needsVerification && !noCode.href, 'без кода адрес Messenger не отдаётся');
  const listingSvc = require('../src/services/listing.service');
  assert.equal((await listingSvc.contact('factorymegobroba', 'messenger', 'ru', null)).href, 'https://m.me/factorymegobroba', 'после кода — адрес Messenger');
  assert.ok((await listingSvc.contact('factorymegobroba', 'video:2', 'ru', null)).href.startsWith('https://www.facebook.com/reel/'), 'после кода — адрес ролика');
  assert.equal(await listingSvc.contact('factorymegobroba', 'video:9', 'ru', null), null, 'нет такого ролика');
  const player = await fetch(base + '/ru/company/factorymegobroba/video/0', { redirect: 'manual' });
  assert.ok(player.status === 302 && player.headers.get('location').startsWith('https://www.facebook.com/plugins/video.php?href='), 'плеер — переадресацией с нашего адреса');
  assert.equal((await fetch(base + '/ru/company/factorymegobroba/video/7', { redirect: 'manual' })).status, 404, 'нет такого ролика — 404');
  // Адрес — с маршрутом в Google и Яндекс Картах (адрес в ссылке закодирован).
  assert.ok(fb.includes('data-route') && fb.includes('https://www.google.com/maps/dir/?api=1&destination=') && fb.includes('https://yandex.com/maps/?rtext=~') && fb.includes('Построить маршрут'), 'у адреса — маршрут в Google и Яндекс Картах');
  const bonaRu = (await get('/ru/company/bona')).html;
  assert.ok(bonaRu.includes('data-profile-goods') && bonaRu.includes('Лак для паркета и пола') && bonaRu.includes('Какие товары предлагает Bona Georgia?'), 'товарные группы: блок «Товары» и вопрос-ответ');
  assert.ok(fb.includes('data-profile-goods') && fb.includes('Противопожарные двери'), 'у Megobroba блок «Товары»: окна, двери, стекло');
  assert.ok(!(await get('/ru/company/loft-style-georgia')).html.includes('data-profile-goods'), 'у компании без goods блока «Товары» нет');
  const fbKa = (await get('/company/factorymegobroba')).html;
  assert.ok(fbKa.includes('კომპანიის შესახებ') && !fbKa.includes('О компании'), 'один язык на странице');
  assert.ok(!(await get('/ru/company/gorgia')).html.includes('data-profile-about'), 'без профиля блоков нет');
  // Каталог: 12 категорий на трёх языках, поиск закрыт от Google, слой для ИИ без номеров.
  const { PAGES } = require('../src/config/catalog-pages');
  const map = (await get('/sitemap.xml')).html;
  // Разделы справочника (docs/directory.md) наполняются только его загрузкой: пока компаний нет, страница не существует (404).
  const DIRECTORY_ONLY = ['avejis-maghazia', 'saxlis-nivtebi', 'sabutovo-teqnika', 'developerebi', 'arqitektorebi'];
  for (const slug of DIRECTORY_ONLY) assert.equal((await get('/ru/catalog/' + slug)).status, 404, slug);
  for (const pg of PAGES.filter(x => !DIRECTORY_ONLY.includes(x.slug))) for (const p of ['', '/ru', '/en']) {
    const r = await get(p + '/catalog/' + pg.slug);
    assert.equal(r.status, 200, p + '/catalog/' + pg.slug);
    // Новый раздел, где компаний меньше порога MIN, открыт людям, но закрыт от поиска и не лежит в sitemap.
    if (new Set(r.html.match(/\/company\/[a-z0-9-]+/g)).size < require('../src/config/catalog-pages').MIN) { assert.ok(/name="robots"[^>]*noindex/.test(r.html) && !map.includes(p + '/catalog/' + pg.slug + '<'), pg.slug + ': раздел меньше порога закрыт от поиска'); continue; }
    assert.ok((r.html.match(/<h1/g) || []).length === 1 && !/name="robots"[^>]*noindex/.test(r.html) && r.html.includes('ItemList') && r.html.includes('ai-dock'), pg.slug);
    assert.ok(new Set(r.html.match(/\/company\/[a-z0-9-]+/g)).size >= 3 && map.includes(p + '/catalog/' + pg.slug + '<'), pg.slug + ' компании и карта');
  }
  const found = await get('/ru/catalog?q=' + encodeURIComponent('купить плитку'));
  assert.ok(found.html.includes('/ru/catalog/kafel-metlakhi') && /name="robots"[^>]*noindex/.test(found.html));
  assert.ok((await get('/ru/catalog?q=' + encodeURIComponent('вертолёт'))).html.includes('Не нашли'));
  await get('/ru/catalog?q=' + encodeURIComponent('газовщик 599123456'));
  const asked = (await pool.query('SELECT query, found FROM catalog_searches')).rows;
  assert.ok(asked.some(x => x.query === 'вертолёт' && x.found === 0) && !asked.some(x => /\d/.test(x.query)), 'цифры не храним');
  const texts = [(await get('/ai')).html, (await get('/ai/eleqtrikosebi')).html, (await get('/ai/all')).html, (await get('/ai/search?q=plumber')).html];
  assert.ok(texts[0].includes('/ai/eleqtrikosebi') && texts[1].includes('Elwork') && texts[3].includes('Smartplumber') && texts[2].split('\n').filter(x => x.startsWith('- ')).length >= 70);
  for (const x of texts) assert.ok(!seed.some(s => s.phone && x.replace(/[ -]/g, '').includes(s.phone)) && !x.includes('<'), 'без номеров и вёрстки');
  assert.equal((await get('/catalog/net')).status, 404);
  // Страницы услуг второй волны: три языка, своя таблица компаний.
  for (const [slug, min, name] of [['gadazidva-tbilisi-batumi', 3, 'Gadaitane'], ['remontis-shemdgomi-dasuptaveba', 3, 'SmartCleaner'], ['avejis-qimtsmenda', 3, 'Cleanservice']]) for (const p of ['', '/ru', '/en']) {
    const r = await get(p + '/s/' + slug);
    assert.equal(r.status, 200, p + '/s/' + slug);
    const table = r.html.slice(r.html.indexOf('listing-table'), r.html.indexOf('</table>', r.html.indexOf('listing-table')));
    assert.ok((table.match(/\/company\//g) || []).length >= min && table.includes(name), slug + ' таблица');
    assert.equal((r.html.match(/<h1/g) || []).length, 1);
    assert.ok(!/name="robots"[^>]*noindex/.test(r.html), 'открыта поиску');
  }
  assert.ok((await get('/sitemap.xml')).html.includes('/s/gadazidva-tbilisi-batumi'));
  console.log('company-listings-seed: ok');
  if (!process.env.KEEP) { server.close(); process.exit(0); }
})().catch(e => { console.error(e); process.exit(1); });
