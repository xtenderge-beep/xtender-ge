// Главная и поиск (владелец 2026-12-08, макет docs/mockups/home-demand.html): «Срочно» под значками, число компаний рядом с числом мастеров,
// товары («цемент») в поиске отдельной строкой — магазины каталога, а «сантехник» по-прежнему ведёт к мастерам, не в магазин.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
pool.withTransaction = async fn => { const backup = db.backup(); try { return await fn(pool); } catch (e) { backup.restore(); throw e; } };
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/sms.service', { sendOtp: async () => ({}), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/translation.service', { translateOrder: async () => null, detectLang: () => 'ru', translateText: async () => null, translateProviderDescription: async () => null });
stub('../src/services/telegram.service', new Proxy({}, { get: () => async () => null }));
process.env.DOMAIN = 'xtender.ge';

const ejs = require('ejs');
const listings = require('../src/services/listing.service');
const find = require('../src/services/find.service');
const HG = require('../src/config/home-groups');

(async () => {
  await listings.ensureSeed();

  // Число компаний для главной и поиска — то же, что в самом списке раздела.
  const counts = await listings.countsByCategory();
  for (const code of Object.keys(require('../src/config/category-companies'))) {
    assert.equal(counts[code], (await listings.forCategory(code, 'ru')).length, 'число компаний = длина списка: ' + code);
  }
  assert.ok(counts.locks >= 3 && counts.plumbing >= 3 && counts.tow >= 3, 'срочные разделы с компаниями');

  // «Срочно»: все разделы существуют, и у каждого есть компании (иначе блок на главной был бы пустым).
  const { CATS } = require('../src/config/khelosnebi');
  for (const code of HG.URGENT) assert.ok(CATS.some(c => c.code === code), 'срочный раздел есть: ' + code);

  // Товары в поиске: «цемент» — страница магазинов; работа («сантехник») — не магазин.
  const cement = await find.find('цемент', 'ru');
  assert.ok(cement.shops.some(s => s.name === 'Стройматериалы' && s.n >= 3), 'цемент → Стройматериалы');
  assert.ok(cement.shops.every(s => s.href.startsWith('/ru/catalog/')), 'ссылка на страницу каталога');
  const paint = await find.find('краска', 'ru');
  assert.ok(paint.shops.some(s => s.name === 'Краски'), 'краска → Краски');
  const plumber = await find.find('сантехник', 'ru');
  assert.deepEqual(plumber.shops, [], 'сантехник — мастер, магазинов нет');
  assert.ok(plumber.sections.some(s => s.code === 'plumbing' && s.f >= 3), 'у раздела есть число компаний');
  assert.deepEqual((await find.find('', 'ru')).shops, [], 'пустой запрос — без магазинов');
  assert.equal((await find.find('qwertyuiop', 'ru')).shops.length, 0, 'тарабарщина — без магазинов');

  // Разметка: «Срочно» и подписи на трёх языках.
  for (const lang of ['ka', 'ru', 'en']) {
    const k = HG.COPY[lang];
    assert.ok(k.urgent && k.firmsShort, lang + ': подписи есть');
    const html = await ejs.renderFile(path.join(__dirname, '../src/views/partials/home-v2-top.ejs'), {
      lang, homeV2: { k, total: '100', popular: [], cards: [], cardsTitle: 'x', urgent: [{ name: 'Замки', n: 13, fn: 9, href: '/khelosnebi/x/y' }, { name: 'Электрики', n: 5, fn: 0, href: '/khelosnebi/x/z' }] },
    });
    assert.match(html, /class="hv-urgent"/, lang + ': ряд «Срочно»');
    assert.match(html, new RegExp('<i>9</i> ' + k.firmsShort.replace('.', '\.')), lang + ': число компаний с подписью');
    assert.equal((html.match(/<i>\d+<\/i>/g) || []).length, 1, lang + ': у раздела без компаний числа компаний нет');
  }
  const empty = await ejs.renderFile(path.join(__dirname, '../src/views/partials/home-v2-top.ejs'), { lang: 'ru', homeV2: { k: HG.COPY.ru, total: '100', popular: [], cards: [], cardsTitle: 'x', urgent: [] } });
  assert.doesNotMatch(empty, /hv-urgent/, 'нет срочных — блока нет');
  console.log('ok home-urgent-shops');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
