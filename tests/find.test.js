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

test('одна-две буквы и пустой запрос ничего не находят', () => {
  assert.deepEqual(catScores(''), {});
  assert.deepEqual(catScores('с'), {});
});
