// Заголовки раздела «Установка дверей» под поисковые фразы (2026-12-13): цена, ხელოსანი, ჩასმა, ემდეეფ — и цифры из базы.
const assert = require('assert');
const SEO = require('../src/config/khelosnebi-seo');
const { COPY, CITIES } = require('../src/config/khelosnebi');
const words = require('../src/config/find-words');
const svc = require('../src/services/journey.service');

const ctx = (lang) => ({ n: 25, from: COPY[lang].from(80), where: lang === 'ka' ? CITIES.tbilisi.kaIn : lang === 'ru' ? CITIES.tbilisi.ruIn : CITIES.tbilisi.en, avg: null, reviews: 0 });
for (const key of ['cat:doors', 'svc:mdf-karebi']) for (const lang of ['ka', 'ru', 'en']) {
  const o = SEO[key][lang], c = ctx(lang);
  for (const f of ['h1', 'title', 'description', 'intro']) assert.ok(String(o[f](c)).length > 20, key + ' ' + lang + ' ' + f);
  assert.ok(o.title(c).endsWith(' | xtender.ge'), 'заголовок кончается именем сайта');
  assert.ok(o.title(c).includes('25') && o.title(c).includes('80'), 'в заголовке цифры из базы');
  assert.ok(!/undefined|NaN/.test(Object.keys(o).map(f => o[f](c)).join(' ')), 'без undefined');
  assert.ok(!o.title({ ...c, from: '' }).includes('80'), 'нет цены — не пишем');
}
const ka = SEO['svc:mdf-karebi'].ka;
assert.match(ka.title(ctx('ka')), /მდფ კარის მონტაჟი ფასი თბილისში/, 'фраза «მდფ კარის მონტაჟი ფასი» в заголовке');
assert.match(ka.description(ctx('ka')) + ka.intro(ctx('ka')), /ემდეეფ/); assert.match(ka.description(ctx('ka')), /ენდეეფ/); assert.match(ka.description(ctx('ka')), /ჩასმა/);
assert.match(SEO['cat:doors'].ka.title(ctx('ka')), /^კარის მონტაჟი თბილისში/);
assert.match(SEO['cat:doors'].ka.intro(ctx('ka')), /ჩასმა/);
for (const q of ['კარების ჩასმა ფასი', 'ენდეეფის კარების ჩასმა', 'ემდეეფის კარის მონტაჟი', 'შიდა კარის მონტაჟი', 'მდფ კარის მონტაჟი ფასი']) assert.deepEqual(svc.resolve(q), ['doors'], q);
console.log('doors seo ok');
