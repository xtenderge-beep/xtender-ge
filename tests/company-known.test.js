// «Что мы знаем о компании» (config/company-known.js): даты только с источником, без выдумок; у компаний без дат блока нет.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const known = require('../src/config/company-known');

assert.equal(known.monthYear('2025-01-31', 'ru'), 'январе 2025 года');
assert.equal(known.monthYear('2025-01-31', 'en'), 'January 2025');
assert.equal(known.monthYear('2026-05-23', 'ka'), '2026 წლის მაისში');
assert.equal(known.fullDate('2026-12-14', 'ru'), '14 декабря 2026');
assert.equal(known.fullDate('2026-12-14', 'ka'), '14.12.2026');
assert.equal(known.knownOf('no-such-company', 'ru', {}), null, 'нет дат — нет блока');

for (const lang of ['ka', 'ru', 'en']) {
  const k = known.knownOf('gadazide-brm', lang, { experience: ['x'], items: [{ title: 'a' }, { title: 'b' }], prices: [{}], reviewsN: 0 });
  assert.ok(k.title && k.lines.length === 5, lang + ': пять строк (сайт, опыт, услуги, цены, чего не знаем)');
  assert.ok(/2025/.test(k.lines[0]) && /2026|14\.12/.test(k.lines[0]), lang + ': дата сайта и дата проверки');
  const none = known.knownOf('gadazide-brm', lang, { items: [], prices: [], reviewsN: 3 });
  assert.equal(none.lines.length, 3, lang + ': без опыта и услуг — три строки');
  assert.ok(!/xtender-ზე შეფასებები ჯერ არ არის|Отзывов на xtender пока нет|no reviews on xtender/.test(none.lines.join(' ')), lang + ': есть отзывы — строки «отзывов нет» нет');
}
// Страница не называет сайт датой основания компании и не публикует имя владельца домена.
const all = JSON.stringify(Object.values(['ka', 'ru', 'en'].map(l => known.knownOf('nagvisgatana', l, {}))));
assert.ok(!/qoTuashvili|dirbihaksu|основан|founded|დაარსდა/i.test(all));
// Модуль не хранит ничего, кроме дат: в KNOWN нет имён и почт.
assert.ok(!/@/.test(JSON.stringify(known.KNOWN)));

// Карточка: блок есть у компании с датой, у остальных нет.
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
pool.withTransaction = async fn => fn(pool);
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/sms.service', { sendOtp: async () => ({}), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/translation.service', { translateOrder: async () => null, detectLang: () => 'ru', translateText: async () => null, translateProviderDescription: async () => null });
stub('../src/services/telegram.service', { notifyModeratorText: async () => {}, notifyModeratorNewMaster: async () => {}, notifyModerator: async () => {} });
process.env.DOMAIN = 'xtender.ge';
const ejs = require('ejs'), listings = require('../src/services/listing.service'), { buildSeo } = require('../src/config/seo');
(async () => {
  await listings.ensureSeed();
  const render = async (slug, lang) => { const l = await listings.bySlug(slug, lang), seo = buildSeo(lang, '/company/' + slug); return ejs.renderFile(path.join(__dirname, '../src/views/listing.ejs'), { l, seo, ai: null, langHref: c => seo.alternates[c] }); };
  const withDate = await render('gadazide-brm', 'ru');
  assert.ok(withDate.includes('data-known') && withDate.includes('январе 2025 года') && withDate.includes('Отзывов на xtender пока нет'), 'блок у Gadazide-BRM');
  assert.ok(!withDate.includes('davitiani'), 'без чужих имён');
  const without = await render('gatana', 'ru');
  assert.ok(!without.includes('data-known'), 'у компании без даты блока нет');
  console.log('company-known ok');
  process.exit(0);
})();
