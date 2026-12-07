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
const settings = require('../src/services/settings.service');
const rr = require('../src/services/reviewRequest.service');

// Просьба об отзыве через 2 дня (владелец 2026-12-07): по умолчанию выключена, одно SMS на пару компания+номер,
// только с 10 до 20 по Тбилиси, не чаще раза в 30 дней на номер, по личной ссылке второй код не нужен.
(async () => {
  await prospects.importMany([
    { name: 'a.ge', phone: '599200001', website: 'https://a.ge', services: ['movers'] },
    { name: 'b.ge', phone: '599200002', website: 'https://b.ge', services: ['movers'] },
  ], { source: 'test' });
  await listings.setListings([
    { website: 'https://a.ge', display_name: 'Alpha', listed: true, facts: { prices: [{ item: 'furniture', from: 30 }] } },
    { website: 'https://b.ge', display_name: 'Beta', listed: true, facts: { prices: [{ item: 'furniture', from: 50 }] } },
  ]);
  const visitor = 'ab'.repeat(16), phone = '+995555000111', t0 = new Date('2026-12-07T08:00:00Z'); // 12:00 в Тбилиси
  const sentTo = [], send = async (p, text) => { sentTo.push([p, text]); };
  const count = async () => Number((await pool.query('SELECT COUNT(*) AS n FROM listing_review_requests')).rows[0].n);

  // Выключено (по умолчанию): номер не записывается, SMS не уходят.
  assert.equal(await settings.getReviewRequestSms(), false);
  assert.equal(await rr.schedule({ slug: 'a', phone, visitor, lang: 'ru', now: t0 }), null);
  assert.equal(await count(), 0, 'выключено — номер не храним');

  await settings.setReviewRequestSms(true);
  assert.equal(await rr.schedule({ slug: 'нет-такой', phone, visitor, lang: 'ru', now: t0 }), null);
  assert.equal(await rr.schedule({ slug: 'a', phone: '', visitor, lang: 'ru', now: t0 }), null);
  const token = await rr.schedule({ slug: 'a', phone, visitor, lang: 'ru', now: t0 });
  assert.match(token, /^[a-f0-9]{36}$/);
  assert.equal(await rr.schedule({ slug: 'a', phone, visitor, lang: 'ru', now: t0 }), null, 'повторное нажатие — не вторая просьба');
  assert.equal(await count(), 1);

  // Раньше срока и ночью — не отправляем; в срок и днём — одно SMS со ссылкой.
  const day2 = new Date(t0.getTime() + 2 * 24 * 3600 * 1000);
  assert.deepEqual(await rr.runDue({ now: new Date(day2.getTime() - 3600 * 1000), send }), { sent: 0, skipped: 0, waiting: 0 }, 'ещё не 2 дня');
  assert.deepEqual(await rr.runDue({ now: new Date('2026-12-09T20:00:00Z'), send }), { sent: 0, skipped: 0, waiting: 0 }, '00:00 в Тбилиси — ночью не пишем');
  assert.deepEqual(await rr.runDue({ now: day2, send }), { sent: 1, skipped: 0, waiting: 0 });
  assert.equal(sentTo.length, 1);
  assert.equal(sentTo[0][0], phone);
  assert.ok(sentTo[0][1].includes(`/ru/company/a?k=${token}#reviews`), 'личная ссылка с языком страницы');
  assert.ok(sentTo[0][1].length <= 160 && !/[^\x00-\x7f]/.test(sentTo[0][1].replace(/\n/g, '')), 'SMS латиницей, в одну часть');
  assert.deepEqual(await rr.runDue({ now: day2, send }), { sent: 0, skipped: 0, waiting: 0 }, 'второй раз не шлём');

  // Одному номеру — не чаще раза в 30 дней: просьба по другой компании пропускается.
  await rr.schedule({ slug: 'b', phone, visitor, lang: 'ka', now: day2 });
  const day4 = new Date(day2.getTime() + 2 * 24 * 3600 * 1000);
  assert.deepEqual(await rr.runDue({ now: day4, send }), { sent: 0, skipped: 1, waiting: 0 });

  // Выключатель: выключено — уже запланированное не уходит.
  await rr.schedule({ slug: 'b', phone: '+995555000222', visitor: 'cd'.repeat(16), lang: 'en', now: day4 });
  await settings.setReviewRequestSms(false);
  assert.deepEqual(await rr.runDue({ now: new Date(day4.getTime() + 3 * 24 * 3600 * 1000), send }), { sent: 0, skipped: 0, waiting: 0 });
  await settings.setReviewRequestSms(true);

  // Личная ссылка: токен этой компании даёт номер и метку браузера; чужой компании или чужой токен — нет.
  const asked = await rr.byToken('a', token);
  assert.equal(asked.phone, phone);
  assert.equal(asked.visitor, visitor);
  assert.equal(await rr.byToken('b', token), null, 'токен другой компании');
  assert.equal(await rr.byToken('a', 'f'.repeat(36)), null);
  assert.equal(await rr.byToken('a', "x'; --"), null);
  // Метка браузера из запроса контакта (listing.click) нужна для проверки «связывался»: без неё отзыв не принять.
  assert.deepEqual(await listings.submitReview('a', { visitor: asked.visitor, phone: asked.phone, rating: 5 }), { error: 'no_contact' });
  await listings.click('a', 'call', 'ru', visitor);
  assert.deepEqual(await listings.submitReview('a', { visitor: asked.visitor, phone: asked.phone, rating: 5 }), { ok: true }, 'по личной ссылке без второго кода');
  await rr.markDone(asked.id);
  assert.equal((await pool.query('SELECT status FROM listing_review_requests WHERE id = $1', [asked.id])).rows[0].status, 'done');

  // Строка об SMS под «Получить код»: только когда выключатель включён.
  const copy = require('../src/config/company-contact-copy');
  for (const lang of ['ka', 'ru', 'en']) assert.ok(copy[lang].reviewNote && copy[lang].reviewNote.length > 20, `reviewNote ${lang}`);
  console.log('ok review-request');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
