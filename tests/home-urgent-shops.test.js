// Главная и поиск (владелец 2026-12-08, макет docs/mockups/home-demand.html; 12-12 «Срочно» и значки с главной убраны): число компаний рядом с числом мастеров,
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

  // Главная 2026-12-12: один поиск и подсказки под ним; баннера, значков, «Срочно» и карточек разделов в верху нет.
  for (const lang of ['ka', 'ru', 'en']) {
    const k = HG.COPY[lang], hints = HG.hints(lang);
    assert.ok(k.askLine && k.askLine.length === 2, lang + ': строка про заявку есть');
    assert.ok(hints.length >= 24 && new Set(hints).size === hints.length, lang + ': подсказок много и они разные');
    const html = await ejs.renderFile(path.join(__dirname, '../src/views/partials/home-v2-top.ejs'), { lang, homeV2: { k, total: '100', hints } });
    assert.equal((html.match(/data-hv-find=/g) || []).length, 8, lang + ': показано 8 подсказок, каждая — кнопка поиска');
    assert.match(html, /data-hv-ask/, lang + ': заявка одной строкой');
    assert.doesNotMatch(html, /hv-banner|hv-urgent|hv-icons|hv-big|hv-doors/, lang + ': старых блоков в верху нет');
  }
  // Каждая подсказка что-то находит: задача — свой раздел мастеров, слово — мастеров или страницу магазинов.
  for (const lang of ['ka', 'ru', 'en']) {
    for (const text of HG.hints(lang)) {
      const r = await find.find(text, lang);
      assert.ok(r.sections.length || r.shops.length || r.people.length, lang + ': «' + text + '» ничего не находит');
    }
  }
  console.log('ok home-urgent-shops');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
