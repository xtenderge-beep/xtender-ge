// «Спецтехника» разбита на понятные разделы (04.12): объявление попадает в раздел по словам заголовка, общие подписи
// источника («Спецтехника с оператором …», «Аренда оборудования у частника») раздела не дают, без совпадений — machinery.
const assert = require('node:assert/strict');
const { CATS, COPY, splitMachinery } = require('../src/config/khelosnebi');

const master = (...texts) => splitMachinery({ cats: ['machinery'], titles: texts.map(text => ({ text, cats: ['machinery'] })) });
const cases = [
  [['Аренда автовышки (корзины)', 'Аренда оборудования у частника Гио'], ['lifts']],
  [['Аренда автовышек'], ['lifts']],
  [['Услуги автовышки с манипулятором'], ['lifts', 'cranes']],
  [['Аренда подмостей', 'Аренда домкрата, строительных лесов'], ['scaffold']],
  [['Аренда фасадного строительного леса'], ['scaffold']],
  [['Аренда траншейного компрессора', 'Спецтехника с оператором Георгий, круглосуточно'], ['rental']],
  [['Поиск потерянных вещей металлоискателем'], ['rental']],
  [['Высотные работы. Альпинистские услуги.'], ['climbers']],
  [['Аренда экскаватора', 'Спецтехника с оператором Зураб'], ['machinery']],
  [['Услуги эвакуатора'], ['tow']],
  [['Ремонт гидравлических тележек'], ['machinery']],
];
for (const [texts, want] of cases) assert.deepEqual(master(...texts).cats.sort(), [...want].sort(), texts.join(' / '));

// Заголовок с общей подписью не привязан к разделу (показывается в любом), остальные разделы мастера не трогаем.
const m = splitMachinery({ cats: ['electric', 'machinery'], titles: [{ text: 'Аренда оборудования у частника', cats: ['machinery'] }, { text: 'Электрик', cats: ['electric'] }, { text: 'Автовышка 16 метров', cats: ['machinery'], from: 120 }] });
assert.deepEqual(m.cats, ['electric', 'lifts']);
assert.deepEqual(m.titles.map(t => t.cats), [[], ['electric'], ['lifts']]);
assert.equal(m.titles[2].from, 120);
// Подключённые к xtender и мастера других разделов — без изменений.
const reg = { registered: true, cats: ['machinery'], titles: [] };
assert.equal(splitMachinery(reg), reg);

// У новых разделов есть адрес и три языка; старый адрес speetsteqnika остался.
for (const code of ['lifts', 'cranes', 'scaffold', 'rental', 'climbers', 'machinery']) {
  const c = CATS.find(x => x.code === code);
  assert.ok(c && c.slug && c.ka && c.ru && c.en, code);
}
assert.equal(CATS.find(c => c.code === 'machinery').slug, 'speetsteqnika');
assert.equal(new Set(CATS.map(c => c.slug)).size, CATS.length, 'адреса разделов не повторяются');

// Заголовок карточки по главной услуге.
assert.equal(COPY.ru.leadTitle('Аренда автовышки', 'в Тбилиси', 'от 300 ₾', 'Гио'), 'Аренда автовышки в Тбилиси — от 300 ₾ · Гио | xtender.ge');
assert.equal(COPY.en.leadTitle('Bucket truck rental', 'Tbilisi', '', ''), 'Bucket truck rental in Tbilisi | xtender.ge');
console.log('khelosnebi-split ok');
