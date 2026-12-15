// Карточка в выдаче поиска (макет владельца 2026-12-14): цена за задачу, «полностью/частично», «что известно», без вранья.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
pool.withTransaction = async fn => fn(pool);
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/sms.service', { sendOtp: async () => ({}), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/translation.service', { translateOrder: async () => null, detectLang: () => 'ru', translateText: async () => null, translateProviderDescription: async () => null });
stub('../src/services/telegram.service', { notifyModeratorText: async () => {}, notifyModeratorNewMaster: async () => {}, notifyModerator: async () => {} });
process.env.DOMAIN = 'xtender.ge';
const ejs = require('ejs'), listings = require('../src/services/listing.service'), { buildSeo } = require('../src/config/seo');
const journey = require('../src/services/journey.service'), journeys = require('../src/config/search-journeys');
(async () => {
  await listings.ensureSeed();
  const movers = await listings.forCategory('movers', 'ru'), by = slug => movers.find(c => c.slug === slug);
  // Цена — за квартиру, а не минимум по всему прайсу (у Gadazide-BRM минимум 30 ₾ — перевозка без грузчиков).
  assert.equal(by('gadazide-brm').price.big, '80–150 ₾');
  assert.equal(by('gadazide-brm').price.label, 'Однокомнатная квартира');
  assert.match(by('gadazide-brm').price.also, /30 ₾/);
  assert.equal(by('gadazide-brm').minPrice, 'от 30 ₾', 'минимум остаётся в данных, но не главным числом');
  assert.equal(by('pereezdge').price.big, 'от 200 ₾');
  // «Полностью» — есть и грузчики, и машина; иначе «частично», цены может не быть вовсе.
  assert.equal(by('gadazide-brm').fit, 'full');
  assert.equal(by('onlock').fit, 'partial');
  assert.equal(by('onlock').price, null);
  // Разделы без списка задач: цены нет, минимум честно подписан (price === undefined).
  const cleaning = await listings.forCategory('cleaning', 'ru');
  assert.ok(cleaning.length && cleaning.every(c => c.price === undefined && c.fit === 'full'));
  // Что известно: только у компаний с проверенной датой; «отзывов нет» только если их правда нет.
  const kn = by('pereezdge').known;
  assert.ok(kn.badges.some(b => b.kind === 'fact' && /феврале 2026/.test(b.text)) && kn.badges.some(b => b.kind === 'gap'));
  assert.match(kn.source, /14 декабря 2026/);
  assert.equal(by('onlock').known, null);
  for (const lang of ['ka', 'en']) { const c = (await listings.forCategory('movers', lang)).find(x => x.slug === 'gadazide-brm'); assert.ok(c.price.big && c.known.badges.length === 3 && c.does, lang); }

  // Выдача: три «полностью» + «частично» отдельной группой, компактные строки; значки и источник на карточке.
  const sec = await journey.peopleSection('movers', 'ru');
  const render = firms => ejs.renderFile(path.join(__dirname, '../src/views/partials/search-body.ejs'), { lang: 'ru', base: '/ru', k: journeys.COPY.ru, r: { found: true, journey: null, main: null, steps: [], remember: [], sections: [{ ...sec, firms, people: [] }], shops: [], tender: false, hl: [] }, q: 'переезд квартиры', examples: [], Q: journeys, pc: require('../src/config/person-card'), orderHref: '/' });
  const html = await render([by('gadazide-brm'), by('pereezdge'), by('onlock'), by('gadazidvebi24')].filter(Boolean));
  assert.match(html, /Подходят полностью · 2/); assert.match(html, /Подходят частично · /);
  assert.match(html, /<b>80–150 ₾<\/b>/);
  assert.match(html, /Сайт: янв\. 2025/); assert.match(html, /Отзывов нет/); assert.match(html, /jn-extra/, 'подробности свёрнуты в «···»'); assert.match(html, /Данные с сайта компании, проверено 14 декабря 2026/);
  assert.match(html, /class="jn-row"/);
  const onlyFull = await render([by('gadazide-brm')]);
  assert.ok(!/jn-grp/.test(onlyFull), 'нет частичных — нет заголовков групп');
  // «Пианино»: цена пианино из прайса компании, нет её — «по звонку», а не цена квартиры (2026-12-15).
  const withPiano = { ...by('gadazide-brm'), priceItems: { piano: { big: '150 ₾', label: 'Перевозка пианино' } } }, noPiano = { ...by('pereezdge'), priceItems: {} };
  const renderQ = (q, firms) => ejs.renderFile(path.join(__dirname, '../src/views/partials/search-body.ejs'), { lang: 'ru', base: '/ru', k: journeys.COPY.ru, r: { q, found: true, journey: null, main: null, steps: [], remember: [], sections: [{ ...sec, firms, people: [] }], shops: [], tender: false, hl: [] }, q, examples: [], Q: journeys, pc: require('../src/config/person-card'), orderHref: '/' });
  const pianoHtml = await renderQ('пианино перевезти', [withPiano, noPiano]);
  assert.match(pianoHtml, /<b>150 ₾<\/b>/, 'у компании с ценой пианино — она'); assert.ok(!/80–150 ₾<\/b>|от 200 ₾<\/b>/.test(pianoHtml), 'цена квартиры при запросе про пианино не показывается');
  assert.match(pianoHtml, /по звонку/, 'нет цены пианино — по звонку');
  assert.match(await renderQ('переезд квартиры', [by('gadazide-brm')]), /<b>80–150 ₾<\/b>/, 'обычный запрос — цена квартиры как раньше');
  console.log('search-card ok');
  process.exit(0);
})();
