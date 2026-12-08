// Поиск в шапке: слова людей → разделы мастеров (services/find.service.js, config/find-words.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const { catScores } = require('../src/services/find.service');

const top = q => { const s = catScores(q); return Object.keys(s).sort((a, b) => s[b] - s[a])[0]; };

test('профессии на трёх языках и грузинским латиницей находят раздел', () => {
  for (const [q, code] of [['сант', 'plumbing'], ['santeqniki', 'plumbing'], ['სანტექნიკოსი', 'plumbing'], ['plumber', 'plumbing'],
    ['плиточник', 'tiles'], ['мастер на час', 'handyman'], ['მტვირთავი', 'movers'], ['evakuatori', 'tow'], ['кондиционер', 'aircon'],
    ['ремонт холодильника', 'appliances'], ['вывоз мусора', 'junk'], ['газ котел', 'heating'], ['ламинат', 'floors'], ['электрик', 'electric']]) {
    assert.equal(top(q), code, q);
  }
});

test('марки и модели техники находят спецтехнику (JCB 3CX, КамАЗ, Komatsu)', () => {
  for (const q of ['JCB 3CX', 'jcb', '3cx', 'джисиби', 'камаз', 'kamaz', 'Komatsu', 'ჯეისიბი']) assert.equal(top(q), 'machinery', q);
  // «cat»-слова не добавляли: короткое начало ловило бы «catalog», «category».
  assert.deepEqual(catScores('catalog'), {});
});

test('одна-две буквы и пустой запрос ничего не находят', () => {
  assert.deepEqual(catScores(''), {});
  assert.deepEqual(catScores('с'), {});
});

test('переноска техники и мусор после ремонта — задачи для заявки (есть грузчики или мусор)', () => {
  for (const q of ['поднять холодильник на 5 этаж', 'вынести строительный мусор после ремонта', 'გადაზიდვა ვაკეში']) {
    const s = catScores(q);
    assert.ok(s.movers || s.junk, q);
  }
  const paint = catScores('нужен маляр покрасить стены');
  assert.ok(!paint.movers && !paint.junk && paint.plaster);
});

// Подсказки задачами (config/find-tasks.js): выбранная фраза ведёт ровно в свой раздел на всех трёх языках.
test('task phrases lead to their own section', async () => {
  const assert = require('node:assert');
  const { exactTask, suggest } = require('../src/services/find.service');
  const { CATS } = require('../src/config/khelosnebi');
  for (const t of require('../src/config/find-tasks')) {
    assert.ok(CATS.some(c => c.code === t.code), t.ru);
    for (const l of ['ru', 'ka', 'en']) assert.equal(exactTask(t[l]).code, t.code, l + ': ' + t[l]);
  }
  assert.deepEqual(suggest('теч', 'ru').map(x => x.text), ['Течёт кран']);
  assert.ok(suggest('', 'ka').length >= 6, 'popular when empty');
});
