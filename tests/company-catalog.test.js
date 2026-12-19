// Каталог компаний (docs/company-catalog.md): компания из списка обзвона с фактами с её сайта видна карточкой
// /company/<slug> до подтверждения — факты на трёх языках из словаря, пометка «владелец не подтвердил», номер и
// кнопки связи со счётчиком; в поиске — только карточка с ценами и ещё двумя видами фактов; «удалить» и «это моя
// компания» уходят модератору; убранную по просьбе загрузка не возвращает; зарегистрированная компания карточкой
// не показывается; на странице услуги — таблица «Компании и цены»; в карте сайта — только открытые поиску.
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
const { buildSeo } = require('../src/config/seo');
const render = (view, locals) => ejs.renderFile(path.join(__dirname, '../src/views', view), locals);

(async () => {
  // Эти проверки — про вход по коду из SMS: выключатель «номера без кода» (по умолчанию включён, 2026-12-15) здесь выключен.
  await require('../src/services/settings.service').setCatalogOpenContacts(false);
  await prospects.importMany([
    { name: 'gadazide-brm.ge', phone: '599111222', website: 'https://gadazide-brm.ge/', services: ['movers', 'transport'] },
    { name: 'gatana.ge', phone: '599111333', website: 'https://www.gatana.ge/', services: ['junk'] },
    { name: 'secret.ge', phone: '599111444', website: 'https://secret.ge/', services: ['movers'] },
    { name: 'already.ge', phone: '599111555', website: 'https://already.ge/', services: ['movers'] },
  ], { source: 'google_top20' });

  const r = await listings.setListings([
    { website: 'https://gadazide-brm.ge', display_name: 'Gadazide-BRM', listed: true, services: ['movers', 'van', 'bogus'], facts_source: 'gadazide-brm.ge', facts_checked: '2026-11-21',
      facts: { prices: [{ item: 'van_2movers', from: 80 }, { item: 'flat_1', from: 80, to: 150 }, { item: 'nonsense', from: 1 }], hours: 'always', years: 8,
        areas: ['tbilisi_all', 'rustavi', 'mars'], extras: ['insurance'], vehicles: [{ k: 'truck', t: 5 }], channels: ['whatsapp', 'telegram'] } },
    { website: 'gatana.ge', display_name: 'Gatana.ge', listed: true, facts: { extras: ['construction_waste'] } },
    { website: 'https://secret.ge', listed: false, facts: { prices: [{ item: 'furniture', from: 30 }], hours: 'always', areas: ['tbilisi_all'] } },
    { website: 'https://already.ge', listed: true, facts: { prices: [{ item: 'furniture', from: 30 }], hours: 'always', areas: ['tbilisi_all'] } },
    { website: 'https://nobody.ge', listed: true },
  ]);
  assert.deepEqual([r.updated, r.skipped], [4, [{ index: 4, reason: 'not_found' }]]);
  const brmRow = (await pool.query("SELECT * FROM outreach_prospects WHERE website = 'https://gadazide-brm.ge'")).rows[0];
  const facts = typeof brmRow.facts === 'string' ? JSON.parse(brmRow.facts) : brmRow.facts;
  assert.equal(facts.prices.length, 2, 'неизвестный код цены отброшен'); assert.deepEqual(facts.areas, ['tbilisi_all', 'rustavi']); assert.deepEqual(facts.channels, ['whatsapp']);
  assert.deepEqual(typeof brmRow.services === 'string' ? JSON.parse(brmRow.services) : brmRow.services, ['movers', 'van'], 'услуги по сайту компании, только из справочника');

  // Уже на xtender (активный исполнитель с тем же номером) — карточкой не показываем.
  await pool.query("INSERT INTO masters (name, phone, is_active) VALUES ('Already', '+995599111555', true)");

  // Карточка: факты на языке страницы, номер, кнопки через счётчик, пометка «не подтверждено».
  const ru = await listings.bySlug('gadazide-brm', 'ru'), ka = await listings.bySlug('gadazide-brm', 'ka'), en = await listings.bySlug('gadazide-brm', 'en');
  assert.deepEqual(ru.prices, [{ label: 'Машина и два грузчика', value: 'от 80 ₾' }, { label: 'Однокомнатная квартира', value: '80–150 ₾' }]);
  assert.equal(ka.prices[0].value, '80 ₾-დან'); assert.equal(en.hours, '24/7, every day');
  assert.deepEqual(ru.areas, ['все районы Тбилиси', 'Рустави']); assert.deepEqual(ru.vehicles, ['грузовик, до 5 т']);
  assert.deepEqual(ru.experience, ['8 лет опыта']);
  assert.equal(ru.phone, '+995 599 11 •• ••', 'номер скрыт до кода из SMS');
  assert.deepEqual(ru.channels.map(c => c.href), ['/ru/go/gadazide-brm/call', '/ru/go/gadazide-brm/whatsapp']);
  assert.ok(ru.unconfirmed.includes('21 ноября 2026'), ru.unconfirmed);
  assert.equal(ru.summary, 'Gadazide-BRM — грузчики, перевозка на машине в Тбилиси. Цена от 80 ₾. Круглосуточно, без выходных. Работает: все районы Тбилиси, Рустави.');
  assert.equal(ru.indexable, true);
  assert.ok(!/[Ⴀ-ჿ]/.test(JSON.stringify([ru.prices, ru.areas, ru.summary, ru.faq])), 'на русской карточке нет грузинского');

  const thin = await listings.bySlug('gatana', 'ru');
  assert.equal(thin.indexable, true, 'без цен, но с номером и услугой — в поиске (04.12)');
  assert.equal(listings.model({ ...brmRow, phone: '' }, 'ru').indexable, false, 'без номера — не в поиске');
  assert.equal(listings.model({ ...brmRow, services: '[]', facts: JSON.stringify({ extras: ['packing'] }) }, 'ru').indexable, true, 'магазин: услуги из доп. услуг');
  assert.equal(listings.model({ ...brmRow, services: '[]', facts: JSON.stringify({ hours: 'always' }) }, 'ru').indexable, false, 'без услуги — не в поиске');
  assert.equal(await listings.bySlug('secret', 'ru'), null, 'закрытая карточка не видна');
  assert.equal(await listings.bySlug('already', 'ru'), null, 'зарегистрированная компания карточкой не показывается');
  assert.equal(await listings.bySlug('Bad Slug', 'ru'), null);

  // Страница: canonical, hreflang и разметка; noindex — только у карточки без номера или услуги.
  const seo = buildSeo('ru', '/company/gadazide-brm');
  const html = await render('listing.ejs', { l: ru, seo, langHref: code => seo.alternates[code] });
  assert.ok(html.includes('<link rel="canonical" href="https://xtender.ge/ru/company/gadazide-brm">'));
  assert.ok(html.includes('"@type":"MovingCompany"') && !html.includes('599111222') && !html.includes('11 12 22') && html.includes('"@type":"FAQPage"'));
  assert.ok(html.includes(ru.unconfirmed) && html.includes('Это ваша компания?') && html.includes('data-contact="whatsapp"'));
  assert.ok(!html.includes('gadazide-brm.ge/'), 'ссылки на сайт компании нет');
  const thinHtml = await render('listing.ejs', { l: thin, seo: buildSeo('ru', '/company/gatana'), langHref: () => '#' });
  assert.ok(!thinHtml.includes('noindex') && thinHtml.includes('rel="canonical"') && thinHtml.includes(thin.unconfirmed), 'открыта, пометка «не подтверждено» на месте');
  // Подтверждённая модератором страница (2026-12-19): без пометки и призыва «подтвердите», удаление остаётся.
  await pool.query("UPDATE outreach_prospects SET owner_confirmed_at = '2026-12-19T10:00:00Z' WHERE slug = 'gadazide-brm'");
  const sure = await listings.bySlug('gadazide-brm', 'ru');
  await pool.query("UPDATE outreach_prospects SET owner_confirmed_at = NULL WHERE slug = 'gadazide-brm'");
  const sureHtml = await render('listing.ejs', { l: sure, seo, langHref: code => seo.alternates[code] });
  assert.ok(sureHtml.includes('Компания подтвердила эту страницу 19 декабря 2026') && sureHtml.includes('Подтверждено компанией'));
  assert.ok(!sureHtml.includes('data-unconfirmed') && !sureHtml.includes('data-owner-cta') && !sureHtml.includes('Это ваша компания?'));
  assert.ok(sureHtml.includes('data-owner="remove"') && sureHtml.includes('Изменить данные в Telegram'));
  assert.ok(!sureHtml.includes('после подтверждения страницы'), 'про ответ на отзывы — без «после подтверждения»');
  const companyKnown = require('../src/config/company-known'), someone = Object.keys(companyKnown.KNOWN).find(s => companyKnown.cardOf(s, 'ru'));
  for (const [confirmed, said] of [[false, true], [true, false]]) {
    assert.equal(/не подтвердил/.test(companyKnown.knownOf(someone, 'ru', { confirmed }).lines.join(' ')), said);
    assert.equal(/не подтвердил/.test(companyKnown.cardOf(someone, 'ru', { confirmed }).source), said);
  }
  // Демо-карточка: открывается по прямой ссылке, noindex, нигде не в списках, нажатия не считаются, создаётся один раз.
  assert.equal(await listings.ensureDemo(), true);
  assert.equal(await listings.ensureDemo(), false);
  const demo = await listings.bySlug('demo', 'ru');
  assert.ok(demo.demo && !demo.indexable);
  const demoHtml = await render('listing.ejs', { l: demo, seo: buildSeo('ru', '/company/demo'), langHref: () => '#' });
  assert.ok(demoHtml.includes('data-demo') && demoHtml.includes('noindex') && demoHtml.includes('data-owner-cta') && !demoHtml.includes('rel="canonical"'));
  assert.ok(!(await listings.published()).includes('demo'));
  for (const list of [await listings.catalogCards('ru'), await listings.homeCards('ru'), await listings.forServices(['movers'], 'ru')]) assert.ok(!list.some(c => c.href.endsWith('/company/demo')));
  assert.ok(!(await prospects.list()).rows.some(row => row.source === 'demo'));
  const clicks = async () => (await pool.query('SELECT COUNT(*)::int AS n FROM listing_clicks')).rows[0].n, before = await clicks();
  assert.equal(await listings.click('demo', 'call', 'ru'), 'tel:+995000000000');
  assert.equal(await listings.click('demo', 'whatsapp', 'ru'), null);
  assert.equal(await clicks(), before);
  const noPhone = listings.model({ ...brmRow, phone: '' }, 'ru');
  const noPhoneHtml = await render('listing.ejs', { l: noPhone, seo: buildSeo('ru', '/company/gadazide-brm'), langHref: () => '#' });
  assert.ok(noPhoneHtml.includes('noindex') && !noPhoneHtml.includes('rel="canonical"'));

  // Кнопки: нажатие записано, адрес канала; канала, которого нет у компании, — нет.
  assert.equal(await listings.click('gadazide-brm', 'call', 'ru'), 'tel:+995599111222');
  assert.match(await listings.click('gadazide-brm', 'whatsapp', 'ru'), /^https:\/\/wa\.me\/995599111222\?text=.*xtender\.ge/);
  assert.equal(await listings.click('gadazide-brm', 'viber', 'ru'), null);
  assert.equal(await listings.click('gatana', 'sms', 'ru'), null);
  assert.equal((await pool.query('SELECT COUNT(*)::int AS n FROM listing_clicks')).rows[0].n, 2);

  // Таблица на странице услуги: компании с этой услугой, полные первыми.
  const table = await listings.forServices(['movers'], 'ru');
  assert.deepEqual(table.map(t => t.name), ['Gadazide-BRM']);
  assert.deepEqual((await listings.forServices(['junk', 'movers'], 'ru')).map(t => t.name), ['Gadazide-BRM', 'Gatana.ge']);
  const tableHtml = await render('partials/listing-table.ejs', { rows: table, k: require('../src/config/listing-copy').ru });
  assert.ok(tableHtml.includes('id="companies"') && tableHtml.includes('href="/ru/company/gadazide-brm"') && tableHtml.includes('от 80 ₾'));

  // В карте сайта — все видимые карточки с номером и услугой; закрытая (secret) и зарегистрированная — нет.
  assert.deepEqual((await listings.published()).sort(), ['gadazide-brm', 'gatana']);

  // Просьбы владельца: без номера — ошибка; с номером — модератору; «удалить» и повторная загрузка.
  assert.deepEqual(await listings.request('gatana', 'remove', { contact: '12' }), { error: 'contact' });
  assert.deepEqual(await listings.request('gatana', 'remove', { contact: '+995 599 000 999', note: 'это мой номер' }), { ok: true });
  assert.ok(told[0].includes('удалить') && told[0].includes('/company/gatana') && told[0].includes('+995599000999'));
  assert.equal(await listings.request('gatana', 'hack', { contact: '599000999' }), null);
  await pool.query("UPDATE outreach_prospects SET removed_at = NOW() WHERE slug = 'gatana'");
  assert.equal(await listings.bySlug('gatana', 'ru'), null, 'убранная карточка не видна');
  const again = await listings.setListings([{ website: 'gatana.ge', listed: true, facts: {} }]);
  assert.deepEqual(again.skipped, [{ index: 0, reason: 'removed_by_owner' }]);

  // Маршруты: карточка по адресу, переход по кнопке, просьба владельца.
  const express = require('express');
  const app = express();
  app.set('view engine', 'ejs'); app.set('views', path.join(__dirname, '../src/views'));
  app.use(express.json()); app.use(require('cookie-parser')());
  app.use((req, res, next) => { const i18n = require('../src/config/i18n'); req.lang = 'ru'; res.locals.lang = 'ru'; res.locals.t = i18n.translate('ru'); res.locals.currentPath = req.path; next(); });
  app.use('/', require('../src/routes/public.routes')); app.use('/:locale(ru|en)', require('../src/routes/public.routes'));
  const server = app.listen(0); const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const page = await fetch(base + '/ru/company/gadazide-brm');
    assert.equal(page.status, 200);
    // SEO-чек-лист, часть 1 (docs/page-seo-checklist.md): H1 с услугой и городом, заголовок до 65 знаков, описание из фактов, часы и картинка в разметке.
    const html = await page.text();
    assert.ok(/<h1 class="pp-name">Gadazide-BRM<span[^>]*>[^<]+ в Тбилиси<\/span><\/h1>/.test(html), 'H1: название и вторая строка «услуга в городе»');
    const title = html.match(/<title>([^<]*)<\/title>/)[1], desc = html.match(/<meta name="description" content="([^"]*)"/)[1];
    assert.ok(title.length <= 65 && title.endsWith(' | xtender.ge') && !/цены, контакты/.test(title), title);
    assert.ok(desc.length >= 100 && desc.length <= 160 && !/Часы работы, транспорт/.test(desc), desc.length + ' ' + desc);
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find(x => /Business|Moving/.test(x['@type']));
    assert.equal(ld.openingHoursSpecification.length, 1, 'часы в разметке'); assert.equal(ld.openingHoursSpecification[0].dayOfWeek.length, 7);
    assert.ok(/^https:\/\/[^/]+\/img\/.+\.png$/.test(ld.image), 'картинка в разметке: ' + ld.image);
    // Подгонка длинных названий: заголовок остаётся в 65 знаков и не теряет суффикс.
    const copy = require('../src/config/listing-copy');
    for (const lang of ['ka', 'ru', 'en']) {
      const long = copy[lang].seoTitle('Очень длинное название компании по перевозкам и грузчикам в Тбилиси', ['Грузчики', 'Вывоз мусора'], 'от 30 ₾');
      assert.ok(long.length <= 65 && long.endsWith(' | xtender.ge'), lang + ' ' + long);
      assert.ok(copy[lang].seoDescription({ name: 'X'.repeat(200), label: 'a', price: '', hours: '', areas: '' }).length <= 160);
    }
    assert.ok(!copy.ru.seoTitle('Мини', ['Грузчики'], '').includes('—'), 'без цены нет и тире с ценой');
    const go = await fetch(base + '/ru/go/gadazide-brm/call', { redirect: 'manual' });
    assert.equal(go.status, 302); assert.equal(go.headers.get('location'), '/ru/company/gadazide-brm#contact'); assert.match(go.headers.get('x-robots-tag'), /noindex/);
    const ask = cookie => fetch(base + '/ru/company/gadazide-brm/contact', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify({ channel: 'call' }) });
    assert.deepEqual(await (await ask()).json(), { success: false, needsVerification: true }, 'без кода номер не отдаём');
    const token = await require('../src/services/catalogSession.service').create('+995555000222');
    assert.deepEqual(await (await ask('catalog_verified=' + token)).json(), { success: true, href: 'tel:+995599111222', phone: '+995 599 11 12 22' });
    // Мобильный номер (+995 5…) — WhatsApp есть без ручной отметки (владелец 2026-12-12); на странице кнопка тоже.
    const wa = await (await fetch(base + '/ru/company/gadazide-brm/contact', { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: 'catalog_verified=' + token }, body: JSON.stringify({ channel: 'whatsapp' }) })).json();
    assert.ok(wa.success && wa.href.startsWith('https://wa.me/995599111222?text='), 'WhatsApp у мобильного номера'); assert.equal(wa.wa, '+995 599 11 12 22');
    assert.ok((await (await fetch(base + '/ru/company/gadazide-brm')).text()).includes('data-contact="whatsapp"'), 'кнопка WhatsApp на странице');
    const claim = await fetch(base + '/ru/company/gadazide-brm/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'claim', contact: '599000777' }) });
    assert.deepEqual(await claim.json(), { success: true });
    assert.equal((await pool.query("SELECT kind FROM listing_requests ORDER BY id DESC LIMIT 1")).rows[0].kind, 'claim');
    const sitemap = await (await fetch(base + '/sitemap.xml')).text();
    assert.ok(sitemap.includes('/company/gadazide-brm') && !sitemap.includes('/company/gatana'));
  } finally { server.close(); }
  console.log('company-catalog: OK');
})().catch(e => { console.error(e); process.exit(1); });
