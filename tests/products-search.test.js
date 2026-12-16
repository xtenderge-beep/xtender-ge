// Поиск по профилям компаний (services/products.service.js): «сэндвич панели» находит компанию с таким направлением и роликом
// (владелец 2026-12-16), на любом из трёх языков; общий слов-корень не даёт лишних («паркет» не находит «паркинги»); пустой и стоп-запрос — пусто.
const assert = require('node:assert/strict');
const P = require('../src/services/products.service');
const slugs = q => P.matches(q).map(x => x.slug);
for (const q of ['сэндвич панели', 'Сэндвич-панели купить', 'სენდვიჩ პანელები', 'sandwich panels']) assert.equal(slugs(q)[0], 'samsheneblo-masalebi', q);
assert.deepEqual(slugs('паркет').filter(s => s === 'magifan'), [], 'паркет не должен находить вентиляцию («паркинг»)');
assert.ok(slugs('паркет').includes('interno'), 'паркет: Interno');
assert.equal(slugs('лазерная резка')[0], 'tabogroup');
assert.deepEqual(slugs(''), []);
assert.deepEqual(slugs('купить где цена'), []);
assert.deepEqual(slugs('qwertyuiop'), []);
// Каждое слово запроса должно найтись: лишнее слово обнуляет выдачу.
assert.deepEqual(slugs('сэндвич панели рояль'), []);
// Компании без профиля: подписи с их сайтов (config/company-terms.json). Грузинский запрос находит по подписи на сайте,
// русский — по переводу подписи.
assert.ok(slugs('არმატურა').includes('caucasmetal'), 'арматура на грузинском: Caucas Metal');
assert.ok(slugs('арматура').includes('caucasmetal'), 'арматура на русском: перевод подписи');
assert.ok(slugs('кондиционер').includes('ener'), 'кондиционер: Ener');
console.log('products-search: ok');
