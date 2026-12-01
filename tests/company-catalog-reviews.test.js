// Каталог компаний, то, чего нет на сайте компании (docs/company-catalog.md): открытые отзывы только от тех, кто
// связался с компанией кнопкой на её карточке и подтвердил номер кодом, с вопросами (цена совпала, вовремя) и
// модератором; «открыто сейчас» по часам (время Тбилиси); сравнение цены с другими компаниями той же услуги;
// «с компанией связались N раз за 30 дней»; одобренный отзыв открывает карточку поиску и даёт разметку оценки.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
pool.withTransaction = async fn => { const backup = db.backup(); try { return await fn(pool); } catch (e) { backup.restore(); throw e; } };
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
const redis = new (require('ioredis-mock'))();
stub('../src/config/db', pool); stub('../src/config/redis', redis);
stub('../src/services/sms.service', { sendOtp: async () => ({ providerMessageId: 'x', messageBody: 'c' }), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/translation.service', { translateOrder: async () => null, detectLang: () => 'ru', translateText: async () => null, translateProviderDescription: async () => null });
const told = [];
stub('../src/services/telegram.service', { notifyModeratorText: async (text, markup) => { told.push({ text, markup }); }, notifyModeratorNewMaster: async () => {}, notifyModerator: async () => {}, sendToChat: async () => {}, updateMessage: async () => {} });
process.env.DOMAIN = 'xtender.ge';

const ejs = require('ejs');
const prospects = require('../src/services/prospect.service');
const listings = require('../src/services/listing.service');
const copy = require('../src/config/listing-copy');
const { buildSeo } = require('../src/config/seo');

(async () => {
  // «Открыто сейчас»: время Тбилиси = UTC+4. 2026-11-23 — понедельник.
  const hours = [{ d: 'mon-sat', f: '09:00', t: '23:00' }, { d: 'sun', f: '08:00', t: '22:00' }];
  const at = iso => new Date(iso);
  assert.deepEqual(listings.openStatus(hours, copy.ru, 'ru', at('2026-11-23T10:00:00Z')), { open: true, text: 'Открыто сейчас · до 23:00' }, '14:00 в Тбилиси');
  assert.deepEqual(listings.openStatus(hours, copy.ru, 'ru', at('2026-11-23T03:00:00Z')), { open: false, text: 'Сейчас закрыто · откроется в 09:00' }, '07:00');
  assert.deepEqual(listings.openStatus(hours, copy.ru, 'ru', at('2026-11-28T19:30:00Z')), { open: false, text: 'Сейчас закрыто · откроется завтра в 08:00' }, 'суббота 23:30');
  assert.deepEqual(listings.openStatus([{ d: 'mon-fri', f: '10:00', t: '18:00' }], copy.ru, 'ru', at('2026-11-28T10:00:00Z')).text, 'Сейчас закрыто · откроется в понедельник в 10:00');
  assert.equal(listings.openStatus('always', copy.en, 'en').text, 'Open 24/7');
  assert.equal(listings.openStatus(undefined, copy.ru, 'ru'), null);

  await prospects.importMany([
    { name: 'a.ge', phone: '599200001', website: 'https://a.ge', services: ['movers'] },
    { name: 'b.ge', phone: '599200002', website: 'https://b.ge', services: ['movers'] },
    { name: 'c.ge', phone: '599200003', website: 'https://c.ge', services: ['movers'] },
    { name: 'thin.ge', phone: '599200004', website: 'https://thin.ge', services: ['movers'] },
  ], { source: 'test' });
  await listings.setListings([
    { website: 'https://a.ge', display_name: 'Alpha', listed: true, facts_checked: '2026-11-21', facts: { prices: [{ item: 'furniture', from: 30 }], hours, areas: ['tbilisi_all'] } },
    { website: 'https://b.ge', display_name: 'Beta', listed: true, facts: { prices: [{ item: 'furniture', from: 50 }], hours: 'always', areas: ['tbilisi_all'] } },
    { website: 'https://c.ge', display_name: 'Gamma', listed: true, facts: { prices: [{ item: 'flat', from: 90 }], hours: 'always', extras: ['packing'] } },
    { website: 'https://thin.ge', display_name: 'Thin', listed: true, facts: { extras: ['packing'] } },
  ]);

  // Сравнение цены: у трёх компаний «Грузчики» цены от 30 до 90, медиана 50.
  const alpha = await listings.bySlug('a', 'ru', { now: at('2026-11-23T10:00:00Z') });
  assert.equal(alpha.priceContext, 'Для сравнения: у 3 компаний в разделе «Грузчики» цены начинаются от 30 до 90 ₾, медиана — 50 ₾.');
  assert.deepEqual(alpha.open, { open: true, text: 'Открыто сейчас · до 23:00' });
  assert.equal(alpha.contacts, '', 'мало нажатий — не показываем');
  assert.deepEqual([alpha.reviews.n, alpha.canReview], [0, false]);

  // Отзыв: без нажатия кнопки с этой карточки — нельзя; без подтверждённого номера — нужен код.
  const visitor = 'ab'.repeat(16);
  assert.deepEqual(await listings.submitReview('a', { visitor, phone: '+995555000111', rating: 5 }), { error: 'no_contact' });
  for (let i = 0; i < 5; i++) await listings.click('a', 'call', 'ru', i ? null : visitor);
  assert.equal((await listings.bySlug('a', 'ru', { visitor })).canReview, true);
  assert.equal((await listings.bySlug('a', 'ru')).contacts, 'За 30 дней с компанией связались через xtender.ge 5 раз.');
  assert.deepEqual(await listings.submitReview('a', { visitor, rating: 5 }), { error: 'phone' });
  assert.deepEqual(await listings.submitReview('a', { visitor, phone: '+995555000111', rating: 7 }), { error: 'invalid' });
  assert.deepEqual(await listings.submitReview('a', { visitor, phone: '+995555000111', rating: 4, comment: 'звоните 599 12 34 56' }), { error: 'phone_in_text' });
  assert.deepEqual(await listings.submitReview('a', { visitor, phone: '+995555000111', rating: 4, service: 'movers', price_match: 'yes', on_time: 'no', price_paid: '120', comment: 'Перевезли диван и шкаф,   аккуратно.', lang: 'ru' }), { ok: true });
  assert.deepEqual(await listings.submitReview('a', { visitor, phone: '+995555000111', rating: 1 }), { error: 'already' }, 'один отзыв с номера');
  assert.ok(told[0].text.includes('Alpha') && told[0].text.includes('4/5') && told[0].text.includes('+995555000111'));
  const [ok, hide] = told[0].markup.inline_keyboard[0].map(b => b.callback_data);
  assert.match(ok, /^lr:ok:\d+$/); assert.match(hide, /^lr:hide:\d+$/);

  // До модератора отзыва не видно; после — виден с ответами на вопросы.
  assert.equal((await listings.bySlug('a', 'ru')).reviews.n, 0);
  assert.equal(await listings.moderateReview(ok.split(':')[2], 'ok'), 'approved');
  assert.equal(await listings.moderateReview('x', 'ok'), null);
  const reviewed = await listings.bySlug('a', 'ru');
  assert.equal(reviewed.reviews.line, '4 из 5 · отзывов: 1 · цена совпала 1 из 1 · вовремя 0 из 1');
  assert.deepEqual(reviewed.reviews.items[0].facts, ['цена совпала с названной', 'опоздали', 'заплатил 120 ₾']);
  assert.equal(reviewed.reviews.items[0].comment, 'Перевезли диван и шкаф, аккуратно.');

  // Разметка оценки и отзывов на странице.
  const seo = buildSeo('ru', '/company/a');
  const html = await ejs.renderFile(path.join(__dirname, '../src/views/listing.ejs'), { l: reviewed, seo, langHref: code => seo.alternates[code] });
  assert.ok(html.includes('"aggregateRating":{"@type":"AggregateRating","ratingValue":4,"reviewCount":1') && html.includes('"@type":"Review"'));
  assert.ok(html.includes('id="reviewForm"') && html.includes('data-price-context') && html.includes('data-open'));

  // Отзыв — вид фактов: почти пустая карточка с одобренным отзывом открывается поиску.
  assert.equal((await listings.bySlug('thin', 'ru')).indexable, false);
  const v2 = 'cd'.repeat(16);
  await listings.click('thin', 'call', 'ru', v2);
  await listings.submitReview('thin', { visitor: v2, phone: '+995555000222', rating: 5 });
  await listings.moderateReview(told[told.length - 1].markup.inline_keyboard[0][0].callback_data.split(':')[2], 'ok');
  assert.equal((await listings.bySlug('thin', 'ru')).indexable, false, 'отзыв + доп. услуги = 2 вида, мало');
  await pool.query("UPDATE outreach_prospects SET facts = $1::jsonb WHERE website = 'https://thin.ge'", [JSON.stringify({ extras: ['packing'], hours: 'always' })]);
  assert.equal((await listings.bySlug('thin', 'ru')).indexable, true, 'отзыв + часы + доп. услуги');
  assert.ok((await listings.published()).includes('thin'));

  // Маршруты: кнопка ставит куку браузера, отзыв без подтверждённого номера — 401, с сессией каталога — принят.
  const express = require('express');
  const app = express();
  app.set('view engine', 'ejs'); app.set('views', path.join(__dirname, '../src/views'));
  app.use(express.json()); app.use(require('cookie-parser')());
  app.use((req, res, next) => { const i18n = require('../src/config/i18n'); req.lang = 'ru'; res.locals.lang = 'ru'; res.locals.t = i18n.translate('ru'); res.locals.currentPath = req.path; next(); });
  app.use('/', require('../src/routes/public.routes')); app.use('/:locale(ru|en)', require('../src/routes/public.routes'));
  const server = app.listen(0); const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const opened = await require('../src/services/catalogSession.service').create('+995555000333');
    const go = await fetch(base + '/ru/company/b/contact', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: `catalog_verified=${opened}` }, body: JSON.stringify({ channel: 'call' }) });
    const cookie = go.headers.get('set-cookie').match(/xv=([a-f0-9]{32})/)[1];
    const send = (headers) => fetch(base + '/ru/company/b/review', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ rating: 5, price_match: 'yes' }) });
    assert.equal((await send({ Cookie: `xv=${cookie}` })).status, 401, 'нужен код из SMS');
    const token = await require('../src/services/catalogSession.service').create('+995555000333');
    const accepted = await send({ Cookie: `xv=${cookie}; catalog_verified=${token}` });
    assert.equal(accepted.status, 200, await accepted.text());
    assert.equal((await send({ Cookie: `catalog_verified=${token}` })).status, 400, 'без куки нажатия — нельзя');
    const page = await fetch(base + '/ru/company/b', { headers: { Cookie: `xv=${cookie}` } });
    assert.ok((await page.text()).includes('<details class="mt-3 group" open>'), 'тому, кто связывался, форма открыта сразу');
  } finally { server.close(); }
  console.log('company-catalog-reviews: OK');
})().catch(e => { console.error(e); process.exit(1); });
