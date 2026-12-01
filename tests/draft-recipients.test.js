// Готовая заявка из ссылки ассистента: текст по кубикам, выбранные компании (firms), кому уйдёт; неподтверждённая компания
// отдельно и без обещания; мусор в адресе не проходит.
const assert = require('node:assert/strict');
const stub = (p, exports) => { require.cache[require.resolve(p)] = { exports }; };
stub('../src/services/translation.service', { detectLang: () => 'ru' });
const d = require('../src/config/draftLink');
const body = 'Что: переезд\nОткуда: Ваке\nКуда: Дидубе\nОсторожно, зеркало';
const parsed = d.parse({ text: body, cats: 'van,movers', firms: 'gadaitane, MOVERS,<script>,../x,gadaitane', lang: 'ru' });
assert.deepEqual(parsed.firms, ['gadaitane', 'movers']);
assert.deepEqual(d.review(parsed).blocks, { fields: [{ label: 'Что', value: 'переезд' }, { label: 'Откуда', value: 'Ваке' }, { label: 'Куда', value: 'Дидубе' }], rest: 'Осторожно, зеркало' });
assert.equal(d.blocks('Нужны два грузчика завтра'), null);
assert.equal(d.blocks('Ссылка https://x.ge и всё'), null);
assert.deepEqual(d.parse({ text: 'x' }).firms, []);
assert.deepEqual([d.parse({ text: 'x', from: 'avejis-qimtsmenda' }).from, d.parse({ text: 'x', from: '<b>' }).from], ['avejis-qimtsmenda', '']);
console.log('draft-recipients: ok');
