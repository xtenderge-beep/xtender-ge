// Заголовки объявлений частных мастеров на языке страницы (services/titleTranslation.service.js, владелец 2026-12-04:
// «на русской версии переводы на грузинском»): фон переводит недостающие языки списком и хранит в khelosani_title_tr;
// пока перевода нет — оригинал; свой язык не переводится. Описание исполнителя с неверной отметкой языка переводится
// по алфавиту текста (descriptionTranslation.sourceOf).
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool);
const translation = require('../src/services/translation.service');
const asked = [];
const WORD = { ru: 'перевод', en: 'translation', ka: 'თარგმანი' };
let bad = true; // первый ответ на русский — «перевод», оставшийся по-грузински (так бывает у модели)
translation.translateList = async (texts, lang) => { asked.push([lang, texts]); if (lang === 'ru' && bad) { bad = false; return texts; } return texts.map(t => `${WORD[lang]} ${t.length}`); };

(async () => {
  const t = require('../src/services/titleTranslation.service');
  await pool.query("INSERT INTO khelosani_masters (id, phone, data) VALUES ('a1', '599000001', $1::jsonb), ('a2', '599000002', $2::jsonb)",
    [JSON.stringify({ titles: [{ text: 'ამწე კალათა' }, { text: 'Грузчики на час' }] }), JSON.stringify({ titles: [{ text: 'ამწე კალათა' }] })]);
  assert.equal(t.tr('ამწე კალათა', 'ru'), 'ამწე კალათა', 'пока перевода нет — оригинал');
  assert.equal(await t.backfill(), 3, 'грузинский «перевод» на русский не принят');
  assert.equal(t.tr('ამწე კალათა', 'ru'), 'ამწე კალათა', 'не принятый — оригинал');
  assert.equal(await t.backfill(), 1, 'следующий проход просит русский снова');
  assert.deepEqual(asked.map(a => a[0]).sort(), ['en', 'ka', 'ru', 'ru']);
  assert.ok(asked.every(([lang, texts]) => texts.every(x => translation.detectLang(x) !== lang)), 'свой язык не отправляем');
  assert.equal(t.tr('ამწე კალათა', 'ru'), 'перевод 11');
  assert.equal(t.tr('ამწე კალათა', 'ka'), 'ამწე კალათა');
  assert.equal(t.tr('Грузчики на час', 'en'), 'translation 15');
  assert.equal(await t.backfill(), 0, 'всё переведено — второй проход ничего не просит');
  await t.load();
  assert.equal(t.tr('Грузчики на час', 'ka'), 'თარგმანი 15', 'переводы читаются из базы');

  const { sourceOf, isTranslated } = require('../src/services/descriptionTranslation.service');
  assert.equal(isTranslated({ description: 'Грузчики в Тбилиси', description_source_lang: 'ru', description_translations: { ka: 'Грузчики в Тбилиси', en: 'Movers' } }), false, 'грузинский перевод кириллицей — не перевод');
  assert.equal(isTranslated({ description: 'Грузчики в Тбилиси', description_source_lang: 'ru', description_translations: { ka: 'მტვირთავები', en: 'Movers' } }), true);
  assert.equal(sourceOf({ description: 'პროფესიონალი მუშები თბილისში', description_source_lang: 'ru' }), 'ka', 'грузинский текст с отметкой ru');
  assert.equal(sourceOf({ description: 'Gruzchiki tbilisi', description_source_lang: 'ru' }), 'ru', 'латиница — верим отметке');
  assert.equal(sourceOf({ description: 'Грузчики', description_source_lang: null }), 'ru');
  console.log('title translation ok');
})().catch(err => { console.error(err); process.exit(1); });
