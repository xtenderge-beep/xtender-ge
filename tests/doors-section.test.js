// Раздел мастеров «Установка дверей» (2026-12-13): отдельный адрес под запрос «мдф дверь монтаж», три услуги внутри.
const assert = require('assert');
const { CATS, SERVICES } = require('../src/config/khelosnebi');
const { GROUPS } = require('../src/config/home-groups');
const svc = require('../src/services/journey.service');

const cat = CATS.find(c => c.code === 'doors');
assert.ok(cat, 'раздел doors есть');
assert.equal(cat.slug, 'karebis-montaji');
assert.ok(cat.ka && cat.ru && cat.en, 'название на трёх языках');
assert.equal(new Set(CATS.map(c => c.slug)).size, CATS.length, 'адреса разделов не повторяются');
assert.ok(GROUPS.find(g => g.key === 'home').codes.includes('doors'), 'раздел стоит в группе «Дом»');
assert.equal(GROUPS.filter(g => g.codes.includes('doors')).length, 1, 'и только в одной группе');

const mine = SERVICES.filter(s => s.cat === 'doors');
assert.deepEqual(mine.map(s => s.slug), ['mdf-karebi', 'karis-gadachra', 'plintusi']);
mine.forEach(s => assert.ok(s.ka && s.ru && s.en, s.slug + ': три языка'));
const hit = (slug, text) => assert.ok(mine.find(s => s.slug === slug).re.test(text), slug + ' ← ' + text);
hit('mdf-karebi', 'მდფ კარის მონტაჟი'); hit('mdf-karebi', 'Установка МДФ двери'); hit('mdf-karebi', 'MDF door installation'); hit('mdf-karebi', 'ემდეეფის კარის მონტაჟი');
hit('karis-gadachra', 'კარის სიმაღლეში გადაჭრა – 20 ₾'); hit('karis-gadachra', 'подрезка двери по высоте');
hit('plintusi', 'მდფ პლინტუსის მონტაჟი'); hit('plintusi', 'монтаж плинтуса');
assert.ok(!mine.find(s => s.slug === 'plintusi').re.test('მდფ კარის მონტაჟი'), 'дверь без плинтуса — не в услуге плинтуса');

assert.deepEqual(svc.resolve('установка мдф дверей'), ['doors'], 'запрос про МДФ-двери → раздел дверей');
assert.deepEqual(svc.resolve('მდფ კარის მონტაჟი ფასი'), ['doors'], 'грузинский запрос → раздел дверей');
assert.deepEqual(svc.resolve('заменить окна'), ['windows'], 'окна остаются отдельно');
console.log('doors section ok');
