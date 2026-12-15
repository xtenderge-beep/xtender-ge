// Поиск «на два шага вперёд» (docs/search-journey.md): таблица шагов цела, задачу узнаёт словарь, страница собирается быстро
// и не падает, если часть данных не пришла; ИИ только запасной путь и верит лишь известным разделам.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
pool.withTransaction = async fn => { const backup = db.backup(); try { return await fn(pool); } catch (e) { backup.restore(); throw e; } };
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/sms.service', { sendOtp: async () => ({ providerMessageId: 'x', messageBody: 'c' }), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/translation.service', { translateOrder: async () => null, detectLang: () => 'ru', translateText: async () => null, translateProviderDescription: async () => null });
stub('../src/services/telegram.service', { notifyModeratorText: async () => {}, notifyModeratorNewMaster: async () => {}, notifyModerator: async () => {} });
process.env.DOMAIN = 'xtender.ge';
delete process.env.OPENROUTER_API_KEY;

const ejs = require('ejs');
const J = require('../src/config/search-journeys');
const { CATS } = require('../src/config/khelosnebi');
const { PAGES } = require('../src/config/catalog-pages');
const listings = require('../src/services/listing.service');
const khelosnebi = require('../src/services/khelosnebi.service');
const svc = require('../src/services/journey.service');
const find = require('../src/services/find.service');
const render = (view, locals) => ejs.renderFile(path.join(__dirname, '../src/views', view), locals);

(async () => {
  await listings.ensureSeed();

  // 1. Таблица цела: у каждого шага есть текст на трёх языках и существующий раздел или страница магазинов; у каждого пути — шаги.
  for (const [key, s] of Object.entries(J.STEPS)) {
    assert.ok(Boolean(s.code) !== Boolean(s.shop), key + ': ровно одно из code / shop');
    if (s.code) assert.ok(CATS.find(c => c.code === s.code), key + ': раздел мастеров есть');
    if (s.shop) assert.ok(PAGES.find(p => p.slug === s.shop), key + ': страница магазинов есть');
    for (const l of ['ru', 'ka', 'en']) assert.ok(s[l] && s[l][0] && s[l][1], key + ' ' + l + ': заголовок и пояснение');
  }
  for (const [code, j] of Object.entries(J.JOURNEYS)) {
    assert.ok(CATS.find(c => c.code === code), code + ': раздел есть');
    for (const l of ['ru', 'ka', 'en']) assert.ok(j.title[l] && j.main[l], code + ' ' + l + ': названия');
    assert.ok(j.steps.length >= 2, code + ': есть шаги');
    for (const [key, when, why] of j.steps) {
      assert.ok(J.STEPS[key], code + ': шаг ' + key + ' есть в таблице');
      assert.ok(J.WHEN[when], code + ': «когда» ' + when);
      assert.notEqual(J.STEPS[key].code, code, code + ': шаг не повторяет главный раздел');
      if (why) for (const l of ['ru', 'ka', 'en']) assert.ok(why[l], code + ' ' + key + ' ' + l + ': своё пояснение на трёх языках');
    }
  }
  for (const l of ['ru', 'ka', 'en']) for (const key of ['title', 'lead', 'ph', 'go', 'call', 'order', 'orderText', 'nothing', 'catalog']) assert.ok(J.COPY[l][key], l + ' ' + key);
  assert.equal(J.COPY.ru.people(21), '21 мастер'); assert.equal(J.COPY.ru.people(3), '3 мастера'); assert.equal(J.COPY.ru.people(107), '107 мастеров');
  assert.equal(J.COPY.ru.firms(1), '1 компания'); assert.equal(J.COPY.ru.firms(4), '4 компании'); assert.equal(J.COPY.ru.firms(20), '20 компаний');

  // 2. Примеры под полем узнаются точно — на каждом языке главный раздел тот, что в таблице (мгновенно, без базы).
  const expected = ['tiles', 'renovation', 'plaster', 'floors', 'movers', 'junk'];
  J.EXAMPLES.forEach((e, i) => { for (const l of ['ru', 'ka', 'en']) assert.deepEqual(svc.resolve(e[l])[0], expected[i], l + ': ' + e[l]); });
  assert.deepEqual(svc.resolve('хочу уложить плитку в ванной')[0], 'tiles');
  assert.deepEqual(svc.resolve('kafeli minda davago')[0], 'tiles');
  assert.deepEqual(svc.resolve(''), []);
  assert.deepEqual(svc.resolve('абвгд ъъъ'), []);

  // 3. Выдача по плитке на живых данных: что показано — то с исполнителями; порядок «до → после» сохранён; страница выводится на трёх языках.
  for (const lang of ['ru', 'ka', 'en']) {
    svc.reset();
    const t0 = Date.now(), r = await svc.search(J.EXAMPLES[0][lang], lang), ms = Date.now() - t0;
    assert.equal(r.journey.code, 'tiles'); assert.ok(r.journey.title && r.journey.main);
    for (const s of r.steps) assert.ok(s.section.firms.length + s.section.people.length > 0, lang + ' ' + s.key + ': шаг без исполнителей не показываем');
    const keys = J.JOURNEYS.tiles.steps.map(x => x[0]), shown = r.steps.map(s => s.key);
    assert.deepEqual(shown, keys.filter(k => shown.includes(k)), lang + ': порядок шагов как в таблице');
    const html = await render('search.ejs', { lang, seo: { canonical: 'https://xtender.ge/search', alternates: { ka: 'https://xtender.ge/search', ru: 'https://xtender.ge/ru/search', en: 'https://xtender.ge/en/search' }, xDefault: 'x' },
      base: lang === 'ka' ? '' : '/' + lang, k: J.COPY[lang], r, q: J.EXAMPLES[0][lang], examples: J.EXAMPLES.map(e => e[lang]), Q: J, pc: require('../src/config/person-card'), orderHref: '/#post-section', title: 't', metaDescription: 'd' });
    assert.match(html, /name="robots" content="noindex/, lang + ': результат закрыт от Google');
    assert.match(html, /name="q"/); assert.match(html, /data-find/, lang + ': окно кода для «Позвонить» подключено');
    if (r.main) assert.match(html, /jn-main/);
    assert.equal((html.match(/class="jn-step"/g) || []).length, r.steps.length, lang + ': шагов на странице столько, сколько собрано');
    console.log('  ' + lang + ': ' + ms + ' мс, шагов ' + r.steps.length + (r.main ? ', главный блок есть' : ', главного блока нет'));
  }

  // 4. Заявка предлагается только там, где она есть (переезд, мусор), и только раз на такой блок.
  svc.reset();
  const mv = await svc.search('Переезд квартиры', 'ru');
  assert.equal(mv.tender, true); assert.equal(mv.journey.code, 'movers');
  const html = await render('search.ejs', { lang: 'ru', seo: { canonical: 'c', alternates: { ka: 'k', ru: 'r', en: 'e' }, xDefault: 'x' }, base: '/ru', k: J.COPY.ru, r: mv, q: 'Переезд квартиры', examples: [], Q: J, pc: require('../src/config/person-card'), orderHref: '/ru#post-section', title: 't', metaDescription: 'd' });
  assert.match(html, /jn-order/);
  const tl = await svc.search('Положить плитку в ванной', 'ru');
  assert.equal(tl.tender, false);
  assert.ok(tl.steps.filter(s => s.tender).length <= 1, 'в плитке заявка только у шага «Вывезти мусор»');

  // 5. Надёжность: зависшая и падающая часть не роняет страницу и не держит её дольше потолка; параллельные запросы — одна сборка.
  const realForCategory = listings.forCategory, realPeople = khelosnebi.findPeople;
  svc.reset();
  listings.forCategory = () => new Promise(() => {});
  let t = Date.now(), r = await svc.search('Положить плитку в ванной', 'ru');
  assert.ok(Date.now() - t < 4500, 'зависшая часть: ответ не дольше потолка (' + (Date.now() - t) + ' мс)');
  assert.ok(r.journey, 'зависание компаний: страница собрана');
  svc.reset();
  listings.forCategory = async () => { throw new Error('база недоступна'); };
  khelosnebi.findPeople = async () => { throw new Error('база недоступна'); };
  r = await svc.search('Положить плитку в ванной', 'ru');
  assert.equal(r.main, null, 'мастера и компании упали: главного блока нет, ошибки тоже');
  assert.ok(r.steps.every(s => s.section.kind === 'shop'), 'остались только магазины — они из другого источника');
  assert.ok(r.journey, 'всё упало: задачу всё равно узнали');
  const none = await render('search.ejs', { lang: 'ru', seo: { canonical: 'c', alternates: { ka: 'k', ru: 'r', en: 'e' }, xDefault: 'x' }, base: '/ru', k: J.COPY.ru, r: { q: 'x', found: false, journey: null, main: null, steps: [], sections: [], shops: [], tender: false }, q: 'x', examples: [], Q: J, pc: require('../src/config/person-card'), orderHref: '/ru#post-section', title: 't', metaDescription: 'd' });
  assert.match(none, /khelosnebi/, 'пустая выдача ведёт в каталог');
  svc.reset(); let calls = 0;
  listings.forCategory = async code => { calls++; return realForCategory(code, 'ru'); };
  khelosnebi.findPeople = realPeople;
  await Promise.all([svc.search('Положить плитку в ванной', 'ru'), svc.search('Положить плитку в ванной', 'ru'), svc.search('Положить плитку в ванной', 'ru')]);
  const first = calls; await svc.search('Положить плитку в ванной', 'ru');
  assert.equal(calls, first, 'повтор в пределах кэша не ходит в базу');
  assert.ok(first <= Object.keys(J.JOURNEYS.tiles.steps).length + 1, 'три одновременных запроса — одна сборка на раздел');
  listings.forCategory = realForCategory;

  // 6. ИИ составляет цепочку для задач вне таблицы (например «демонтаж стены»). Верим только известным кодам, чужое и лишнее отбрасываем,
  //    шаг без исполнителей не показываем. Таблица (6 частых задач) ИИ не зовёт. Без ИИ страница отдаёт главное сразу и ставит pending.
  svc.reset(); let asked = 0, lastPrompt = '';
  const plan = { title: 'Демонтаж стены', main: 'demolition', remember: ['Узнать, несущая ли стена', 'Закрыть пол и мебель плёнкой', '<b>x</b>', 'ок', 'Предупредить соседей о шуме', 'Заранее найти, куда вывозить мусор', 'шестой лишний пункт напоминания'], steps: [
    { code: 'builders', when: 'first', title: 'Проверить несущую', why: 'Прежде чем ломать, надо знать, несущая ли стена.' },
    { code: 'junk', when: 'after', title: 'Вывезти мусор', why: 'После демонтажа остаётся много строительного мусора.' },
    { code: 'хакер', when: 'after', title: 'x', why: 'чужой код' },
    { code: 'junk', when: 'after', title: 'дубль', why: 'повтор' },
    { code: 'demolition', when: 'after', title: 'повтор главного', why: 'повтор' },
    { code: 'cleaning', when: 'вчера', title: 'x', why: 'чужое «когда»' },
    { code: 'cleaning', when: 'after', title: 'Убрать пыль <script>alert(1)</script>', why: 'А'.repeat(400) },
    { shop: 'x', code: 'shop:нет-такого', when: 'during', title: 'x', why: 'x' },
    { code: 'shop:samsheneblo-masalebi', when: 'during', title: 'Купить материалы', why: 'Для заделки проёма.' },
  ] };
  svc.useModel(async prompt => { asked++; lastPrompt = prompt; return 'Вот план: ' + JSON.stringify(plan); });
  await svc.search('Положить плитку в ванной', 'ru'); assert.equal(asked, 0, 'путь из таблицы — ИИ не нужен');
  const fast = await svc.search('нужен кондиционер', 'ru', { ai: false });
  assert.equal(asked, 0, 'ai: false — модель не зовём'); assert.equal(fast.pending, true, 'страница поставит «загрузку»'); assert.equal(fast.journey, null);
  assert.ok(fast.sections.length >= 1, 'главный блок по словарю виден сразу');
  const full = await svc.search('нужен кондиционер', 'ru');
  assert.equal(asked, 1); assert.match(lastPrompt, /Russian/); assert.match(lastPrompt, /shop:samsheneblo-masalebi/);
  assert.equal(full.ai, true); assert.equal(full.journey.code, 'demolition'); assert.equal(full.journey.title, 'Демонтаж стены');
  assert.ok(full.main, 'главный блок есть');
  assert.ok(full.remember.length >= 3 && full.remember.length <= 5, '«не забудьте» от ИИ: от 3 до 5 пунктов'); assert.ok(full.remember.every(x => x.length >= 4 && !/[<>]/.test(x)), 'пункты чистые');
  const got = full.steps.map(s => s.key);
  assert.ok(got.every(k => ['builders', 'junk', 'cleaning', 'shop:samsheneblo-masalebi'].includes(k)), 'только известные коды: ' + got);
  assert.equal(new Set(got).size, got.length, 'без повторов'); assert.ok(!got.includes('demolition'), 'главный раздел не повторяется как шаг');
  assert.ok(full.steps.every(s => s.section.firms.length + s.section.people.length > 0), 'шаг без исполнителей скрыт');
  for (const st of full.steps) { assert.doesNotMatch(st.title + st.why, /[<>]/, 'в тексте шага нет разметки'); assert.ok(st.why.length <= 140 && st.title.length <= 40); }
  const order = full.steps.map(s => s.when); assert.ok(order.indexOf('Сначала') <= order.indexOf('Когда закончили') || !order.includes('Сначала'), 'порядок как дал план');
  await svc.search('нужен кондиционер', 'ru'); assert.equal(asked, 1, 'тот же текст второй раз из памяти, модель не зовём');
  await svc.aiPlan('демонтаж стены, звоните +995 555 12 34 56 или 599123456', 'ru'); assert.doesNotMatch(lastPrompt, /555 12 34|599123456/, 'номера телефонов в модель не уходят'); assert.match(lastPrompt, /демонтаж стены/);
  const bodyHtml = await render('partials/search-body.ejs', { lang: 'ru', base: '/ru', k: J.COPY.ru, r: full, q: 'нужен кондиционер', examples: [], Q: J, pc: require('../src/config/person-card'), orderHref: "/ru#post-section" });
  assert.match(bodyHtml, /Вывезти мусор/); assert.doesNotMatch(bodyHtml, /data-jn-wait/, 'после ответа ИИ «загрузки» нет');
  const waitHtml = await render('partials/search-body.ejs', { lang: 'ru', base: '/ru', k: J.COPY.ru, r: fast, q: 'нужен кондиционер', examples: [], Q: J, pc: require('../src/config/person-card'), orderHref: "/ru#post-section" });
  assert.match(waitHtml, /data-jn-wait/); assert.match(waitHtml, /\/ru\/search\/body\?q=/); assert.doesNotMatch(waitHtml, /jn-none/, 'пока ждём — не пишем «не нашёл»');
  // Сбой, чужая выдача и мусор от модели: страница не падает, остаётся главный блок по словарю.
  svc.reset(); svc.useModel(async () => { throw new Error('таймаут'); });
  const down = await svc.search('нужен кондиционер', 'ru');
  assert.equal(down.ai, false); assert.equal(down.journey, null); assert.ok(down.sections.length >= 1, 'ИИ упал — главный блок по словарю');
  svc.reset(); svc.useModel(async () => 'не json');
  assert.equal(await svc.aiPlan('что-то совсем непонятное тут', 'ru'), null);
  svc.reset(); svc.useModel(async () => '{"main": "хакер", "steps": []}');
  assert.equal(await svc.aiPlan('что-то совсем непонятное тут', 'ru'), null, 'чужой главный раздел — плана нет');
  assert.equal(svc.parsePlan('{"main":"tiles","steps":"нет"}').steps.length, 0); assert.equal(svc.parsePlan(''), null); assert.equal(svc.parsePlan('{"main": null}'), null);
  // Задача, которую словарь не узнал, но узнал ИИ: «санузел как новый» → плитка и сантехник.
  svc.reset(); svc.useModel(async () => JSON.stringify({ title: 'Ремонт санузла', main: 'tiles', steps: [{ code: 'plumbing', when: 'during', title: 'Сантехник', why: 'Заменить смеситель.' }] }));
  const odd = await svc.search('хочу чтобы санузел выглядел как новый', 'ru');
  assert.equal(odd.journey.code, 'tiles'); assert.ok(odd.steps.length >= 1);
  svc.reset(); svc.useModel(null);
  const off = await svc.search('хочу чтобы санузел выглядел как новый', 'ru', { ai: false });
  assert.equal(off.pending, false, 'ИИ не включён — «загрузку» не ставим'); assert.equal(off.found, false);

  // 6а. Вопросы, «не забудьте» и WhatsApp на странице: у каждого вопроса есть подписи на трёх языках и грузинская заметка для WhatsApp.
  for (const [code, list] of Object.entries(J.QUESTIONS)) for (const q of list) {
    for (const l of ['ru', 'ka', 'en']) { assert.ok(q[l], code + ' ' + q.id + ' ' + l); for (const o of q.opts) assert.ok(o[l], code + ' ' + q.id + ' вариант ' + l); }
    for (const o of q.opts) if (o.note) assert.match(o.note, /[Ⴀ-ჿ]/, code + ' ' + q.id + ': заметка для WhatsApp по-грузински');
  }
  for (const code of Object.keys(J.JOURNEYS)) { assert.ok(J.QUESTIONS[code], code + ': есть вопросы'); for (const l of ['ru', 'ka', 'en']) assert.ok((J.REMEMBER[code] || {})[l] && J.REMEMBER[code][l].length >= 3, code + ' ' + l + ': «не забудьте»'); }
  svc.reset(); const tile = await svc.search('Положить плитку в ванной', 'ru');
  const tileHtml = await render('search.ejs', { lang: 'ru', seo: { canonical: 'c', alternates: { ka: 'k', ru: 'r', en: 'e' }, xDefault: 'x' }, base: '/ru', k: J.COPY.ru, r: tile, q: 'Положить плитку в ванной', examples: [], Q: J, pc: require('../src/config/person-card'), orderHref: '/ru#post-section', title: 't', metaDescription: 'd' });
  assert.match(tileHtml, /data-jn-ask/); assert.match(tileHtml, /data-jn-opt/); assert.match(tileHtml, /jn-rem/); assert.ok(tileHtml.indexOf('<section class="jn-main">') < tileHtml.indexOf('class="jn-fold jn-rem"'), '«Не забудьте» (владелец 2026-12-14) — сложено под компаниями, а не стоит перед ними'); assert.match(tileHtml, /data-jn-toggle/, 'вопросы свёрнуты в «Уточнить»'); assert.doesNotMatch(tileHtml, /data-q="budget"/, 'вопрос про бюджет не показываем');
  assert.match(tileHtml, /data-home-act="wa"/, 'кнопка WhatsApp в карточках'); assert.match(tileHtml, /data-home-act="call"/);
  assert.match(tileHtml, /data-ref="c[a-z0-9-]+"/, 'у компаний номер открывается тем же кодом из SMS');

  // 6б. Слова словаря (2026-12-10, разбор выдачи): действие важнее материала, «мин…» — не «хочу», повторы компаний убраны.
  const must = { 'сломать стену между комнатами': 'demolition', 'демонтаж стены': 'demolition', 'вывоз строительного мусора после ремонта': 'junk', 'вывезти старый диван': 'junk',
    'მინდა გადავასახლო ბინა': 'movers', 'мы переезжаем в новую квартиру': 'movers', 'течет кран на кухне': 'plumbing', 'собрать шкаф икеа': 'assembly', 'покрасить стены': 'plaster', 'нужен стекольщик': 'glass', 'уборка после ремонта': 'cleaning' };
  for (const [q, code] of Object.entries(must)) assert.equal(svc.resolve(q)[0], code, q + ' → ' + code);
  assert.ok(!svc.resolve('течет кран на кухне').includes('furniture'), 'кухня не подмешивается к сантехнику');
  svc.reset(); svc.useModel(null);
  const dm = await svc.search('сломать стену между комнатами', 'ru', { ai: false });
  assert.equal(dm.pending, false, 'демонтаж — путь из таблицы, ИИ не нужен'); assert.equal(dm.journey.code, 'demolition'); assert.ok(dm.steps.length >= 2);
  for (const q of ['Ремонт квартиры под ключ', 'Переезд квартиры', 'Положить плитку в ванной', 'Покрасить стены', 'Вывоз строительного мусора']) {
    const x = await svc.search(q, 'ru'), seen = new Set(), keys = [];
    for (const sec of [x.main, ...x.steps.map(st => st.section)].filter(Boolean)) for (const f of [...sec.firms, ...sec.people]) keys.push(f.slug || f.ref || f.name);
    assert.equal(new Set(keys).size, keys.length, q + ': каждая компания и мастер на странице один раз');
    assert.ok(x.steps.length <= (q.startsWith('Ремонт') ? 8 : 7), q + ': шагов не больше ' + x.steps.length);
  }
  const mv2 = await svc.search('Переезд квартиры', 'ru');
  assert.ok(mv2.steps.every(st => !/после ремонта/i.test(st.title)), 'в переезде нет «убрать после ремонта»'); assert.ok(mv2.steps.some(st => /Уборка квартиры/.test(st.title)));
  const pt = await svc.search('Покрасить стены', 'ru');
  assert.ok(!pt.steps.some(st => /стройматериалы/i.test(st.title)), 'у покраски нет дубля «стройматериалы»'); assert.notEqual(pt.steps[0].key, 'electric', 'электрик не первым');

  // 6в. «Подходит: …», выделение слов запроса и заголовок под запрос (как у Google): только то, что у карточки написано.
  svc.reset();
  const tl2 = await svc.search('Положить плитку в ванной', 'ru');
  const reasons = [...tl2.main.firms, ...tl2.main.people].filter(x => x.reason);
  assert.ok(reasons.length, 'у плиточников есть «подходит»'); assert.ok(reasons.every(x => /плит|кафел|керам/i.test(x.reason)), 'причина — услуга, совпавшая со словами');
  assert.ok(!reasons.some(x => (x.sub || x.what || '').includes(x.reason)), 'причина не повторяется во второй строке');
  const hk = await svc.search('повесить карниз', 'ru');
  assert.ok(hk.journey && hk.journey.code === 'handyman', 'карниз → мастер на час');
  assert.ok([...hk.main.firms].some(x => x.reason && /сборк/i.test(x.reason)), 'мастер на час: подходит сборка');
  const hkHtml = await render('search.ejs', { lang: 'ru', seo: { canonical: 'c', alternates: { ka: 'k', ru: 'r', en: 'e' }, xDefault: 'x' }, base: '/ru', k: J.COPY.ru, r: tl2, q: 'Положить плитку в ванной', examples: [], Q: J, pc: require('../src/config/person-card'), orderHref: '/ru#post-section', title: 't', metaDescription: 'd' });
  assert.match(hkHtml, /<h2>Положить плитку в ванной — кто сделает<\/h2>/); assert.match(hkHtml, /jn-fit/); assert.match(hkHtml, /<mark>/);
  const longQ = await svc.search('положить плитку в ванной комнате и на кухне и ещё в коридоре, прихожей и на балконе тоже', 'ru');
  const longHtml = await render('partials/search-body.ejs', { lang: 'ru', base: '/ru', k: J.COPY.ru, r: longQ, q: 'положить плитку в ванной комнате и на кухне и ещё в коридоре, прихожей и на балконе тоже', examples: [], Q: J, pc: require('../src/config/person-card'), orderHref: '/ru#post-section' });
  assert.doesNotMatch(longHtml, /— кто сделает/, 'длинный запрос: заголовок из таблицы, не вся фраза');
  assert.doesNotMatch(hkHtml, /<script>alert/, 'в выделении нет чужой разметки');

  // 6г. Выбор моделью по номерам (прототип rank.service.js): модель видит все строки базы без телефонов, отвечает номерами и оценкой;
  //     чужие и повторные номера отбрасываются, порядок — по оценке модели, карточки — настоящие, из базы.
  const rank = require('../src/services/rank.service');
  rank.reset(); svc.reset();
  const cat = await rank.catalog();
  assert.ok(cat.lines.length >= 100, 'в базе для модели не меньше ста строк: ' + cat.lines.length);
  assert.ok(cat.lines.every(l => !/995|5\d{8}|5\d{2}[ -]\d{2}[ -]\d{2}[ -]\d{2}/.test(l.text)), 'в строках нет телефонов');
  assert.ok(cat.lines.some(l => l.id.startsWith('c:')), 'компании в базе для модели');
  const ids = cat.lines.filter(l => l.id.startsWith('c:')).slice(0, 4).map(l => l.id);
  let rankAsked = 0, rankPrompt = '';
  rank.useModel(async prompt => { rankAsked++; rankPrompt = prompt; return 'Вот: ' + JSON.stringify({ picks: [
    { id: ids[0], score: 55, why: 'делает всё по дому' }, { id: 'c:нет-такого', score: 99, why: 'чужой' }, { id: ids[1], score: 90, why: '<b>сборка</b> и мелкий ремонт' },
    { id: ids[0], score: 100, why: 'повтор' }, { id: ids[2], score: 'много', why: 'x'.repeat(300) }, { id: 'm999999', score: 80, why: 'нет такого мастера' }] }); });
  const rk = await rank.rank('помогите срочно, звоните +995 555 12 34 56', 'ru');
  assert.equal(rankAsked, 1); assert.doesNotMatch(rankPrompt, /555 12 34|995 555/, 'номер из запроса в модель не уходит');
  assert.ok(rankPrompt.includes('\n' + ids[0] + ' | '), 'в запросе к модели есть строки базы'); assert.match(rankPrompt, /REQUEST[^\n]*помогите срочно/);
  assert.ok(rankPrompt.lastIndexOf('REQUEST') > rankPrompt.lastIndexOf(cat.lines.at(-1).id), 'запрос стоит после базы (кэш)');
  assert.deepEqual(rk.items.map(x => x.card.slug ? 'c:' + x.card.slug : x.card.ref), [ids[1], ids[0], ids[2]].map(String), 'порядок по оценке модели, чужие и повторы отброшены');
  assert.ok(rk.items.every(x => !/[<>]/.test(x.why) && x.why.length <= 100), 'пояснения чистые');
  await rank.rank('помогите срочно, звоните +995 555 12 34 56', 'ru'); assert.equal(rankAsked, 1, 'повтор запроса — из памяти, модель не зовём');
  const rankHtml = await render('partials/search-body.ejs', { lang: 'ru', base: '/ru', k: J.COPY.ru, r: { q: 'повесить карниз', found: true, journey: null, main: null, steps: [], remember: [], sections: [], shops: [], tender: false, pending: false, hl: svc.stems('повесить карниз'), rank: rk }, q: 'повесить карниз', examples: [], Q: J, pc: require('../src/config/person-card'), orderHref: '/ru#post-section' });
  assert.match(rankHtml, /jn-rank/); assert.ok(rk.stats && rk.stats.model, 'служебные цифры остаются в ответе сервиса'); assert.doesNotMatch(rankHtml, /jn-stats|tokens|gemini/, 'посетителю не показываем модель, секунды и токены'); assert.match(rankHtml, /data-home-act="call"/); assert.match(rankHtml, /data-home-act="wa"/); assert.match(rankHtml, /Подходит:/); assert.doesNotMatch(rankHtml, /<b>сборка<\/b>/);
  // Слово «мастер» не перебивает названную услугу; пустой ответ модели не оставляет человека ни с чем: раздел по словарю идёт «точно».
  assert.deepEqual(svc.resolve('монтаж межкомнатных дверей мастер'), ['doors'], 'монтаж дверей + «мастер» → установка дверей, не мастер на час');
  assert.deepEqual(svc.resolve('заменить окна'), ['windows'], 'окна остаются в «окна и двери»');
  assert.deepEqual(svc.resolve('нужен мастер'), ['handyman'], 'одно «мастер» → мастер на час');
  rank.reset(); rank.useModel(async () => '{"picks": []}');
  const emptyAns = await rank.rank('повесить люстру', 'ru');
  assert.ok(emptyAns.items.length > 0 && emptyAns.items.every(x => x.tier === 'exact'), 'модель вернула пусто — раздел по словарю показан как «точно»');
  // Бессмыслица («asdfgh»): модель ничего не выбрала и словарь пуст — честное «не нашёл», а не мастера на все руки (2026-12-15).
  rank.reset(); rank.useModel(async () => '{"picks": []}');
  const gibberish = await rank.rank('asdfgh', 'ru');
  assert.ok(gibberish && !gibberish.failed && gibberish.items.length === 0, 'бессмыслица — пустой ответ без подмены');
  const gibHtml = await render('partials/search-body.ejs', { lang: 'ru', base: '/ru', k: J.COPY.ru, r: { q: 'asdfgh', found: true, journey: null, main: null, steps: [], remember: [], sections: [], shops: [], tender: false, ai: false, pending: false, hl: [], rank: gibberish }, q: 'asdfgh', examples: [], Q: J, pc: require('../src/config/person-card'), orderHref: '/' });
  assert.match(gibHtml, new RegExp(J.COPY.ru.rankEmpty.slice(0, 15)), 'страница пишет, что ничего не нашлось');
  rank.reset(); rank.useModel(async () => { throw new Error('модель упала'); });
  const rankDown = await rank.rank('повесить карниз', 'ru');
  assert.ok(rankDown && rankDown.failed && /модель упала/.test(rankDown.reason), 'сбой модели — failed с причиной, страница остаётся с обычной выдачей');
  const trunc = '```json\n{"picks": [{"id": "' + ids[0] + '", "score": 70, "why": "Мастер на \\"час\\""}, {"id": "' + ids[1] + '", "score": 60, "why": "ок"}, {"id": "' + ids[2] + '", "score": 5';
  const salv = rank.parse(trunc, new Set(ids));
  assert.deepEqual(salv.map(x => x.id), [ids[0], ids[1]], 'обрезанный ответ: целые объекты берём, оборванный отбрасываем');
  rank.reset(); rank.useModel(async () => 'не json'); const junkAns = await rank.rank('повесить карниз', 'ru');
  assert.ok(junkAns.failed && /без списка/.test(junkAns.reason), 'мусор вместо JSON — failed с началом ответа');
  rank.reset(); rank.useModel(null); const keep = process.env.OPENROUTER_API_KEY; delete process.env.OPENROUTER_API_KEY;
  assert.equal(await rank.rank('повесить карниз', 'ru'), null, 'без ключа модель не зовём'); if (keep) process.env.OPENROUTER_API_KEY = keep;
  const failHtml = await render('partials/search-body.ejs', { lang: 'ru', base: '/ru', k: J.COPY.ru, r: { q: 'x', found: true, journey: null, main: null, steps: [], remember: [], sections: [], shops: [], tender: false, pending: false, hl: [], rank: { items: [], failed: true } }, q: 'x', examples: [], Q: J, pc: require('../src/config/person-card'), orderHref: '/ru#post-section' });
  assert.match(failHtml, /недоступен/); rank.reset();

  // 7. Поиск не молчит: незнакомое слово — понятный ответ с каталогом, не ошибка.
  svc.reset();
  const miss = await svc.search('абвгд ъъъ', 'ru');
  assert.equal(miss.found, false); assert.equal(miss.journey, null);
  console.log('journey: ok');
  process.exit(0);
})().catch(err => { console.error(err); process.exit(1); });
