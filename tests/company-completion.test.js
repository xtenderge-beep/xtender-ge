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
require('../src/services/listing.service').HIDDEN_SLUGS.clear(); // тест берёт Davitiani как обычную компанию-образец; скрытие проверяет company-hidden.test.js
const { buildSeo } = require('../src/config/seo');
const render = (view, locals) => ejs.renderFile(path.join(__dirname, '../src/views', view), locals);

// Полнота карточек (владелец 2026-12-07, образец «вывоз строительного мусора, Тбилиси»): оценка Google Карт только строкой
// с источником и датой, фото работ, недостающие услуги/цены/техника дописываются один раз и не возвращаются после ручной правки.
(async () => {
  await prospects.importMany([
    { name: 'boxmove.ge', phone: '555320865', website: 'https://boxmove.ge/', services: ['movers', 'van'] },
    { name: 'davitiani.ge', phone: '597064296', website: 'https://davitiani.ge/', services: ['movers', 'van'] },
    { name: 'gadaitane.ge', phone: '599111001', website: 'https://gadaitane.ge/', services: ['van', 'junk'] },
    { name: 'gatana.ge', phone: '555550032', website: 'https://gatana.ge/', services: ['junk'] },
    { name: 'demontaji.ge', phone: '595650001', website: 'https://demontaji.ge/', services: ['junk'] },
    { name: 'smartcleaner.ge', phone: '579238468', website: 'https://smartcleaner.ge/', services: ['junk'] },
    { name: 'ecorent.ge', phone: '500114114', website: 'https://ecorent.ge/', services: ['junk'] },
  ], { source: 'google_top30' });
  await listings.setListings(['boxmove', 'davitiani', 'gadaitane', 'gatana', 'demontaji', 'smartcleaner', 'ecorent'].map(s => ({
    website: `https://${s}.ge`, listed: true, facts_checked: '2026-12-01',
    facts: s === 'gadaitane' ? { prices: [{ item: 'cargo', from: 30 }], hours: 'always' } : { hours: 'always' } })));
  const services = async slug => { const v = (await pool.query('SELECT services FROM outreach_prospects WHERE website = $1', [`https://${slug}.ge`])).rows[0].services; return typeof v === 'string' ? JSON.parse(v) : v; };

  // Дописывается один раз: услуга «вывоз мусора» у BoxMove и Davitiani, цена на отходы у Gadaitane, бункер у Gatana.
  assert.equal(await listings.ensureCompletion(), 6);
  assert.deepEqual(await services('boxmove'), ['movers', 'van', 'junk']);
  assert.deepEqual(await services('davitiani'), ['movers', 'van', 'junk']);
  assert.deepEqual(await services('gatana'), ['junk'], 'у кого услуга уже есть — без повтора');
  const gadaitane = await listings.bySlug('gadaitane', 'ru');
  assert.deepEqual(gadaitane.prices, [{ label: 'Перевозка груза', value: 'от 30 ₾' }, { label: 'Вывоз мусора', value: 'от 50 ₾' }], 'прежняя цена на месте, цена на отходы добавлена');
  assert.deepEqual((await listings.bySlug('gatana', 'ru')).vehicles, ['бункер, 9 м³']);
  assert.deepEqual((await listings.bySlug('gatana', 'ka')).vehicles, ['ბუნკერი, 9 მ³']);
  assert.equal((await listings.bySlug('gatana', 'en')).vehicles[0], 'skip bin, 9 m³');
  // Часы по Google Картам заменяют прежние (у Ecorent там было неверное «09–17 каждый день»), у Demontaji часов нет — не выдумываем.
  const eco = await listings.bySlug('ecorent', 'ru');
  assert.ok(eco.hours.includes('09:00–20:00') && eco.hours.includes('09:00–18:00') && !eco.hours.includes('17:00'), eco.hours);
  assert.ok((await listings.bySlug('smartcleaner', 'ru')).hours.includes('09:00–22:00'));
  assert.ok(/Круглосуточно/.test((await listings.bySlug('gatana', 'ru')).hours), 'у карточек без патча часы на месте');
  const junkTable = (await listings.forServices(['junk'], 'ru')).map(t => t.name);
  assert.ok(junkTable.some(n => /boxmove/i.test(n)) && junkTable.some(n => /davitiani/i.test(n)), 'BoxMove и Davitiani теперь в «Вывоз мусора»');
  assert.equal(await listings.ensureCompletion(), 0, 'повтор ничего не меняет');
  await pool.query("UPDATE outreach_prospects SET services = '[\"movers\",\"van\"]' WHERE website = 'https://boxmove.ge'");
  assert.equal(await listings.ensureCompletion(), 0);
  assert.deepEqual(await services('boxmove'), ['movers', 'van'], 'убранное вручную после первого раза не возвращается');

  // Оценка Google Карт: строка с источником и датой на языке страницы; своих отзывов не касается; в разметку Google не попадает.
  const seo = lang => buildSeo(lang, '/company/gatana');
  for (const [lang, text] of [['ru', 'Google Карты: 5,0 · отзывов: 23 (07.12.2026)'], ['ka', 'Google Maps: 5,0 · 23 შეფასება (07.12.2026)'], ['en', 'Google Maps: 5.0 · 23 reviews (07.12.2026)']]) {
    const l = await listings.bySlug('gatana', lang);
    assert.equal(l.external.text, text);
    const html = await render('listing.ejs', { l, seo: seo(lang), langHref: () => '#' });
    assert.ok(html.includes(`data-google-rating>${text}<`), lang);
    assert.ok(!html.includes('ratingValue') && !html.includes('AggregateRating'), 'чужая оценка не в разметке Google');
    assert.ok(l.reviews.n === 0 && html.includes(l.copy.noReviews), 'свои отзывы отдельно: пока нет');
  }
  assert.equal((await listings.bySlug('smartcleaner', 'ru')).external.text, 'Google Карты: 4,8 · отзывов: 8 (07.12.2026)');
  assert.equal((await listings.bySlug('gadaitane', 'ru')).external, null, 'нет сверенного места на Картах — строки нет');
  assert.equal((await listings.bySlug('demontaji', 'ru')).external, null, 'телефон на Картах не совпал — оценку не берём');

  // Фото работ: у Demontaji шесть, файлы есть на диске, у остальных блока нет.
  const dem = await listings.bySlug('demontaji', 'ru');
  assert.equal(dem.photos.items.length, 6);
  for (const p of dem.photos.items) assert.ok(fs.existsSync(path.join(__dirname, '../public', p.src)) && fs.statSync(path.join(__dirname, '../public', p.src)).size < 100 * 1024, p.src);
  const demHtml = await render('listing.ejs', { l: dem, seo: buildSeo('ru', '/company/demontaji'), langHref: () => '#' });
  assert.equal((demHtml.match(/<img src="\/img\/companies\/work\/demontaji\//g) || []).length, 6);
  assert.ok(demHtml.includes('data-profile-photos') && demHtml.includes('Фото с сайта компании.'));
  assert.ok(!(await render('listing.ejs', { l: await listings.bySlug('gatana', 'ru'), seo: seo('ru'), langHref: () => '#' })).includes('data-profile-photos'));
  assert.ok(!/[Ⴀ-ჿ]/.test(JSON.stringify(dem.photos.items.map(p => p.alt))), 'на русской странице подписи по-русски');

  // Список раздела мастеров: компании по умолчанию, не только частники (config/category-companies.js).
  const junkFirms = await listings.forCategory('junk', 'ru');
  assert.equal(junkFirms.length, 6, 'все компании с услугой «вывоз мусора» (BoxMove убран вручную выше)');
  assert.ok(junkFirms.some(f => /davitiani/i.test(f.name)) && !junkFirms.some(f => /boxmove/i.test(f.name)));
  assert.equal(junkFirms.find(f => /gatana/i.test(f.name)).rating, 'Google Карты: 5,0 · отзывов: 23 (07.12.2026)', 'оценка видна в таблице');
  // Порядок: оценка Google Карт поднимает компанию выше заполненных, но без оценки (владелец 2026-12-07).
  const names = junkFirms.map(f => f.name.toLowerCase().replace(/\.ge$/, ''));
  assert.ok(names.indexOf('gatana') < names.indexOf('davitiani'), 'Gatana (5,0 · 23) выше Davitiani без оценки');
  assert.ok(names.indexOf('smartcleaner') < names.indexOf('demontaji'), 'SmartCleaner (4,8 · 8) выше Demontaji без оценки');
  const CC = require('../src/config/company-completion');
  assert.equal(CC.trustPoints('gatana'), CC.TRUST_WEIGHT, '5,0 и 10+ отзывов — полный вес');
  assert.equal(CC.trustPoints('нет-такой'), 0, 'нет оценки — нет очков');
  assert.ok(CC.trustPoints('smartcleaner') > 0 && CC.trustPoints('smartcleaner') < CC.trustPoints('gatana'), '4,8 при 8 отзывах — меньше полного');
  // Оценки компаний по уборке (07.12.2026): только сверенные по телефону; ключ — slug карточки (домен без зоны).
  for (const [slug, v, n] of [['greeny-home', 4.6, 92], ['metlacleaning', 4.7, 153], ['helperscity', 4.1, 71], ['extraclean', 5.0, 47]]) {
    assert.equal(CC.RATING[slug].value, v, slug); assert.equal(CC.RATING[slug].count, n, slug);
    assert.ok(CC.trustPoints(slug) > 0 && CC.trustPoints(slug) <= CC.TRUST_WEIGHT, slug);
  }
  assert.ok(CC.trustPoints('helperscity') < CC.trustPoints('metlacleaning'), '4,1 весит меньше 4,7 при том же числе отзывов 10+');
  for (const slug of ['geo-cleaning', 'keepclean', 'sparkle']) assert.equal(CC.RATING[slug], undefined, slug + ': без отзывов или не сверено — не показываем');
  assert.equal(CC.ratingOf('metlacleaning', 'en').text, 'Google Maps: 4.7 · 153 reviews (07.12.2026)');
  assert.equal((await listings.forCategory('movers', 'ru')).length >= 2, true, 'грузчики и перевозки: компании с movers или van');
  assert.deepEqual(await listings.forCategory('floors', 'ru'), [], 'у полов «компании» — магазины, в список услуг не идут');
  assert.deepEqual(await listings.forCategory('нет-такого', 'ru'), []);
  // Карточки компаний в списке раздела: оценка Google с датой, «открыто», фото работ у кого есть, до трёх фактов, кнопки.
  const KH = require('../src/config/khelosnebi');
  const cardsHtml = await render('partials/firm-cards.ejs', { lang: 'ru', k: KH.COPY.ru, l: { companies: junkFirms, firmCopy: require('../src/config/firm-card-copy').ru, companyOrder: '/ru#post-section', ui: KH.UI.ru, pc: require('../src/config/person-card'), catN: 21, k: KH.COPY.ru } });
  assert.ok(cardsHtml.includes('Компании · 6') && cardsHtml.includes('Частные мастера · 21'));
  assert.equal((cardsHtml.match(/<article class="fc-card">/g) || []).length, 6, 'все шесть карточек в разметке');
  assert.ok(cardsHtml.includes('Google Карты: 5,0 · отзывов: 23 (07.12.2026)') && cardsHtml.includes('href="/ru/company/gatana#contact"') && cardsHtml.includes('Позвонить'));
  assert.ok(cardsHtml.includes('Ещё 3 компании') && cardsHtml.includes('<details class="fc-more">'), 'первые три видны, остальные за «Ещё N»');
  assert.equal((cardsHtml.match(/class="fc-photos"/g) || []).length, 1, 'блок фото — только у Demontaji');
  assert.ok(!cardsHtml.includes('>—<'), 'пустых «—» нет');
  assert.ok(!cardsHtml.includes('data-order') === false && cardsHtml.includes('Предложить заказ'));
  assert.equal((await render('partials/firm-cards.ejs', { lang: 'ru', k: KH.COPY.ru, l: { companies: [], firmCopy: require('../src/config/firm-card-copy').ru, ui: KH.UI.ru, pc: require('../src/config/person-card'), catN: 21, k: KH.COPY.ru } })).trim(), '', 'нет компаний — блока нет');

  console.log('company-completion: ok');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
