// Рилсы на главной (docs/home-reels.md): ряды предложений отдают ролики компаний, плитка-рилс и окно просмотра есть в разметке,
// ролики открываются нашим адресом (не Facebook), «идеальный» расклад ?v=2 закрыт от поиска и собран из трёх плиток.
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

const ejs = require('ejs');
const listings = require('../src/services/listing.service');
const HG = require('../src/config/home-groups');
const { profileOf } = require('../src/config/company-profiles');
const render = (view, locals) => ejs.renderFile(path.join(__dirname, '../src/views', view), locals);

(async () => {
  await listings.ensureSeed();

  // 1. Ряды: у каждой карточки с роликами номера совпадают с профилем, названия ролика — на языке страницы.
  for (const lang of ['ka', 'ru', 'en']) {
    const rows = await listings.offers(lang);
    assert.ok(rows.length >= 1, lang + ': есть хотя бы один ряд');
    for (const row of rows) for (const card of row.cards) {
      const own = profileOf(card.slug, lang).videos;
      assert.deepEqual(card.videos, own.map((v, n) => ({ n, t: v.title, r: v.ratio, p: v.thumb })), lang + ' ' + card.slug + ': ролики карточки = ролики профиля');
      for (const v of card.videos) { assert.ok(v.t, lang + ' ' + card.slug + ': у ролика есть название'); assert.ok(v.r > 0.4 && v.r < 2, lang + ' ' + card.slug + ': у ролика есть формат'); }
    }
  }

  // 2. Разметка ряда: плитка-рилс с JSON роликов, окно просмотра и скрипт; без адресов Facebook в коде страницы.
  const k = HG.COPY.ru, offers = await listings.offers('ru');
  const html = await render('partials/home-offers.ejs', { homeV2: { k, offers } });
  const tiles = html.match(/data-reel /g) || [];
  assert.ok(tiles.length >= 2, 'плитки-рилсы выведены');
  assert.match(html, /id="hv-reels"/);
  assert.match(html, /\/js\/home-reels\.js/);
  assert.doesNotMatch(html, /facebook\.com/, 'адрес Facebook не светится на главной');
  const sample = html.match(/data-videos="([^"]+)"/)[1].replace(/&#34;/g, '"').replace(/&quot;/g, '"');
  assert.ok(JSON.parse(sample).length >= 1, 'data-videos — разбираемый JSON');
  const custom = await render('partials/home-offers.ejs', { homeV2: { k, offers }, offersTitle: 'Свой заголовок' });
  assert.match(custom, /<h2 id="hv-offers-title">Свой заголовок<\/h2>/);

  // 2б. Лента по категориям (2026-12-16): кнопки категорий, по плитке на ролик, окно просмотра, без Facebook в коде.
  const feed = await render('partials/home-feed.ejs', { homeV2: { k, offers } });
  const chipsN = (feed.match(/data-feed-cat="/g) || []).length;
  assert.equal(chipsN, offers.length + 1, 'кнопка «Все» и по кнопке на категорию');
  const videosN = offers.reduce((n, row) => n + row.cards.reduce((m, c) => m + (c.videos || []).length, 0), 0);
  assert.equal((feed.match(/data-reel /g) || []).length, videosN, 'плитка на каждый ролик');
  assert.ok(feed.includes('id="hv-reels"') && feed.includes('/js/home-feed.js') && feed.includes('/js/home-reels.js'));
  assert.doesNotMatch(feed, /facebook\.com/, 'адрес Facebook не светится в ленте');
  assert.equal((feed.match(/<h2 /g) || []).length, 1, 'заголовок один');
  assert.equal((await render('partials/home-feed.ejs', { homeV2: { k, offers: [] } })).trim(), '', 'без предложений ленты нет');

  // 3. Тексты нового раскладa есть на всех языках и одной формы.
  for (const lang of ['ka', 'ru', 'en']) {
    const c = HG.COPY[lang];
    assert.equal(c.v3.tiles.length, 3, lang + ': три плитки');
    assert.equal(c.v3.how.length, 3, lang + ': три шага');
    for (const key of ['reelVideos', 'reelPrev', 'reelNext', 'reelOf', 'storyPage', 'close']) assert.ok(c[key], lang + ': ' + key);
    for (const key of ['h1', 'show', 'howTitle', 'peopleTitle', 'open', 'allCats', 'aboutSummary']) assert.ok(c.v3[key], lang + ': v3.' + key);
  }

  // 4. Верх и низ «идеального» расклада: три плитки, закреплённая кнопка, нет старых блоков.
  const homeV2 = { k, total: '100', offers, peopleHref: '/khelosnebi', storiesHref: '/catalog', joinHref: '/join', people: [], peopleN: 0 };
  const top = await render('partials/home-v3-top.ejs', { homeV2, lang: 'ru' });
  assert.equal((top.match(/class="hv3-tile[ "]/g) || []).length, 3);
  assert.match(top, /hv3-sticky/);
  assert.doesNotMatch(top, /hv-banner|hv-doors|hv-big/, 'старых блоков в верху нет');
  const bottom = await render('partials/home-v3.ejs', { homeV2, faqItems: [{ q: 'q1', a: 'a1' }, { q: 'q2', a: 'a2' }, { q: 'q3', a: 'a3' }, { q: 'q4', a: 'a4' }, { q: 'q5', a: 'a5' }] });
  assert.equal((bottom.match(/class="hv-faq"/g) || []).length, 4, 'вопросов четыре');
  assert.doesNotMatch(bottom, /hv-stories|hv-groups/, 'кружков и раскрывающегося каталога нет');
  assert.doesNotMatch(bottom, /hv3-people/, 'меньше трёх исполнителей — блока нет');
  assert.doesNotMatch(bottom, /hv3-firms/, 'без страниц категорий блока «Все компании» нет');
  const withFirms = await render('partials/home-v3.ejs', { homeV2: { ...homeV2, firms: [{ name: 'Стройматериалы', n: 19, href: '/ru/catalog/samsheneblo-masalebi' }] }, faqItems: [] });
  assert.ok(withFirms.includes('hv3-firms') && withFirms.includes('Стройматериалы <em>19</em>'), 'все компании каталога доступны со страницы');

  // 5. Маршрут: параметры адреса — в коде, а не в догадках.
  const routes = fs.readFileSync(path.join(__dirname, '../src/routes/public.routes.js'), 'utf8');
  assert.match(routes, /req\.query\.autoplay === '1'/);
  assert.match(routes, /homeLayout: req\.query\.v === '2'/);
  const indexView = fs.readFileSync(path.join(__dirname, '../src/views/index.ejs'), 'utf8');
  assert.match(indexView, /homeLayout === 2\)\)/, 'расклад ?v=2 закрыт от поиска (noindex)');

  console.log('home-reels ok');
})().catch(err => { console.error(err); process.exit(1); });
