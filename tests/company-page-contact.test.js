// Страница подтверждённой компании: логотип, кнопки связи (номер — только после кода из SMS, в разметке его нет),
// WhatsApp — только если компания его указала, предпросмотр — кнопки без действия; отзыв оставляет только тот, чей
// номер подтверждён и открывал контакт компании, один с номера, публикует модератор; заголовок не обещает отзывов,
// которых нет; описание компании — в description; картинка для мессенджера.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
pool.withTransaction = async fn => { const backup = db.backup(); try { return await fn(pool); } catch (e) { backup.restore(); throw e; } };
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/sms.service', { sendOtp: async () => ({ providerMessageId: 'x', messageBody: 'c' }), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/translation.service', { translateOrder: async () => null, detectLang: () => 'ru', translateText: async () => null, translateProviderDescription: async () => null });
const told = [];
stub('../src/services/telegram.service', { notifyModeratorText: async (text, markup) => { told.push({ text, markup }); }, notifyModeratorNewMaster: async () => {}, notifyModerator: async () => {}, sendToChat: async () => {}, updateMessage: async () => {} });
process.env.DOMAIN = 'xtender.ge';
const ejs = require('ejs');
const prospects = require('../src/services/prospect.service');
const pages = require('../src/services/companyPage.service');
const reviews = require('../src/services/companyReview.service');
const { buildSeo } = require('../src/config/seo');
const render = (c, lang) => { const seo = c.preview ? null : buildSeo(lang, '/company/' + c.slug); return ejs.renderFile(path.join(__dirname, '../src/views/company.ejs'), { c, seo, langHref: () => '#' }); };

(async () => {
  await prospects.importMany([{ name: 'Gadaitane.Ge', phone: '571030763', website: 'https://gadaitane.ge/', services: ['movers', 'transport'] }], { source: 'test' });
  const p = (await prospects.list()).rows[0];
  assert.equal(p.slug, 'gadaitane');

  // Предпросмотр: логотип и кнопки видны, но без действия; формы отзыва и скрипта нет.
  let c = await pages.byPreviewToken(p.preview_token, 'ka');
  let html = await render(c, 'ka');
  assert.ok(html.includes('/img/companies/gadaitane.png') && html.includes('disabled') && !html.includes('data-contact='));
  assert.ok(!html.includes('companyReview') && !html.includes('reveal-phone') && !html.includes('571030763'));

  // Публичная: номера в разметке нет, WhatsApp — только если указан.
  const description = 'Перевозим мебель по Тбилиси и регионам каждый день. Перевозка по городу от 40 ₾. Разбираем и собираем мебель, упаковываем вещи в плёнку и картон. Работаем десять лет, приезжаем вовремя.';
  const m = (await pool.query("INSERT INTO masters (name, phone, is_active, category, description, description_source_lang, public_slug) VALUES ('Gadaitane.Ge', '+995571030763', true, 'movers', $1, 'ru', 'gadaitane') RETURNING id", [description])).rows[0];
  await pool.query("INSERT INTO master_services (master_id, service_type) VALUES ($1, 'movers'), ($1, 'van')", [m.id]);
  c = await pages.bySlug('gadaitane', 'ru'); html = await render(c, 'ru');
  assert.ok(html.includes('data-contact="call"') && !html.includes('data-contact="whatsapp"') && !html.includes('571030763') && !html.includes('571 03'));
  assert.ok(!/отзывы/.test(html.match(/<title>(.*)<\/title>/)[1]), 'отзывов нет — в заголовке их нет');
  assert.ok(c.title.includes('в Тбилиси'));
  assert.ok(description.startsWith(c.metaDescription) && c.metaDescription.length <= 160 && c.metaDescription.endsWith('.'), c.metaDescription);
  assert.ok(html.includes('property="og:image" content="https://xtender.ge/img/companies/og-gadaitane.png"'));
  assert.ok(fs.existsSync(path.join(__dirname, '../public/img/companies/og-gadaitane.png')), 'картинка есть');
  assert.ok(!/<h3 class="text-base/.test(html));
  await pool.query("UPDATE masters SET contact_channels = '{\"whatsapp\":\"+995571030763\"}' WHERE id = $1", [m.id]);
  assert.ok((await render(await pages.bySlug('gadaitane', 'ru'), 'ru')).includes('data-contact="whatsapp"'));

  // Отзыв: нет номера → код; номер не открывал контакт → нельзя; открывал → принят, ждёт модератора; второй раз → нельзя.
  const client = '+995555000111', review = { rating: 5, price_match: 'yes', on_time: 'yes', price_paid: 150, comment: 'Приехали вовремя', lang: 'ru' };
  assert.deepEqual(await pages.submitReview('gadaitane', review), { error: 'phone' });
  assert.deepEqual(await pages.submitReview('gadaitane', { ...review, phone: client }), { error: 'no_contact' });
  await pool.query('INSERT INTO catalog_contact_access (master_id, caller_phone) VALUES ($1, $2)', [m.id, client]);
  assert.deepEqual(await pages.submitReview('gadaitane', { ...review, rating: 9, phone: client }), { error: 'invalid' });
  assert.deepEqual(await pages.submitReview('gadaitane', { ...review, phone: client }), { ok: true });
  assert.deepEqual(await pages.submitReview('gadaitane', { ...review, phone: client }), { error: 'already' });
  assert.equal(await pages.submitReview('net-takoy', review), null);
  assert.equal((await pages.bySlug('gadaitane', 'ru')).reviews.length, 0, 'до модератора не виден');
  const id = told.at(-1).markup.inline_keyboard[0][0].callback_data.split(':')[2];
  assert.equal(await reviews.moderate(id, 'ok'), 'approved');
  c = await pages.bySlug('gadaitane', 'ru'); html = await render(c, 'ru');
  assert.equal(c.avg, 5);
  assert.ok(html.includes('Приехали вовремя') && html.includes('150 ₾') && html.includes('aggregateRating') && !html.includes(client));
  assert.ok(/отзывы/.test(c.title));
  console.log('company-page-contact: ok');
})().catch(e => { console.error(e); process.exit(1); });
