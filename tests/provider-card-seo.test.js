// Страницы подключённых исполнителей /khelosani/m<id> (2026-12-20): заголовок и описание — из разделов и слов самого
// исполнителя; тонкая страница закрыта от поиска; на каждую открытую ведёт ссылка с других открытых (соседи по кругу);
// новые, не попавшие на первую страницу раздела, — блоком «Новые на xtender»; номеров на страницах нет. Данные ненастоящие.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/telegram.service', { notifyModeratorText: async () => {}, notifyModeratorPhoto: async () => {} });
process.env.DOMAIN = 'xtender.ge';
const ejs = require('ejs');
const { buildSeo } = require('../src/config/seo');
const render = (view, locals) => ejs.renderFile(path.join(__dirname, '../src/views', view), locals);
const long = 'Переношу мебель и коробки, разбираю и собираю шкафы, помогаю при квартирных переездах и вывожу строительный мусор.';

(async () => {
  const city = (await pool.query("SELECT id FROM cities WHERE slug = 'tbilisi'")).rows[0].id;
  let n = 0;
  async function add(name, description, services, { translations = {}, daysAgo = 1, languages = ['ru'] } = {}) {
    n++;
    const id = (await pool.query(`INSERT INTO masters (name, phone, description, description_translations, spoken_languages, city_id, is_active, created_at)
      VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, true, $7) RETURNING id`,
      [name, '+9955990' + String(10000 + n), description, JSON.stringify(translations), JSON.stringify(languages), city, new Date(Date.now() - daysAgo * 86400000)])).rows[0].id;
    for (const [i, service] of services.entries()) await pool.query('INSERT INTO master_services (master_id, service_type, is_primary) VALUES ($1, $2, $3)', [id, service, i === 0]);
    return id;
  }
  // 24 открытых грузчика с длинными описаниями (раздел длиннее первой страницы), по убыванию длины.
  const movers = [];
  for (let i = 0; i < 24; i++) movers.push(await add('Мастер ' + String.fromCharCode(1040 + i), long + ' Работаю давно.'.repeat(4), ['movers'], { daysAgo: 200 }));
  const polina = await add('Polina', 'Два человека, опыт в погрузке, сборка кухонь и мебели, демонтаж и мелкий ремонт. Есть Mercedes-Benz Sprinter.',
    ['movers', 'svc_ce5bac031194'], { translations: { ka: 'ორი კაცი, ავეჯის აწყობა, დემონტაჟი და წვრილი რემონტი, გვყავს მერსედესი სპრინტერი და გამოცდილება.' }, daysAgo: 2 });
  const plumber = await add('Сантехник', 'Меняю смесители и трубы, чищу засоры и подключаю стиральные машины в квартирах по всему Тбилиси.', ['svc_ddf01aac1746'], { daysAgo: 3 });
  const thin = await add('Коротко', 'Грузчик', ['movers'], { daysAgo: 4 });
  const old = await add('Давний', 'Выношу мебель и мусор, помогаю при переездах, работаю вдвоём и аккуратно упаковываю вещи в коробки.', ['movers'], { daysAgo: 120 });

  const k = require('../src/services/khelosnebi.service');
  const card = await k.card('m' + polina, 'ru');
  assert.equal(card.title, 'Polina — грузчики и перевозки, сборка мебели в Тбилиси | xtender.ge', 'два раздела, если помещаются');
  assert.ok(card.metaDescription.startsWith('Polina — грузчики и перевозки, сборка мебели в Тбилиси. Два человека, опыт в погрузке'), 'описание — из слов самого: ' + card.metaDescription);
  assert.ok(card.metaDescription.length <= 160 && card.metaDescription.endsWith('…'), 'обрезано по словам');
  assert.equal((await k.card('m' + polina, 'ka')).metaDescription.includes('ორი კაცი'), true, 'на грузинской странице — перевод');
  const html = await render('khelosani.ejs', { m: card, seo: buildSeo('ru', '/khelosani/m' + polina), langHref: () => '#' });
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find(x => x['@type'] === 'Service');
  assert.equal(ld.provider.name, 'Polina'); assert.deepEqual(ld.provider.knowsLanguage, ['ru']);
  assert.ok(ld.description.startsWith('Два человека'), 'в разметке — его же текст');
  assert.ok(!html.replace(/<input[^>]*>/g, '').includes('599010'), 'номера на странице нет');
  assert.ok(!html.includes('noindex'), 'открыта поиску');

  // Номер, попавший в описание в обход проверки, не уезжает в заголовок и разметку.
  const talker = await add('Talker', 'Переезды и грузчики, работаем вдвоём и аккуратно. Звоните 500 00 00 00 в любое время, приедем быстро и без задержек.', ['movers'], { daysAgo: 5 });
  k.reset();
  const spoken = await k.card('m' + talker, 'ru');
  const spokenHtml = await render('khelosani.ejs', { m: spoken, seo: buildSeo('ru', '/khelosani/m' + talker), langHref: () => '#' });
  assert.ok(spoken.metaDescription.includes('•••') && !/500 ?00 ?00 ?00/.test(spoken.metaDescription + spokenHtml), 'номер закрыт');

  // Тонкая страница: в поиск не пускаем.
  const short = await k.card('m' + thin, 'ru');
  assert.equal(short.indexable, false);
  assert.ok((await render('khelosani.ejs', { m: short, seo: buildSeo('ru', '/khelosani/m' + thin), langHref: () => '#' })).includes('noindex'));

  // На каждую открытую страницу ведут ссылки с других открытых; сосед из другого раздела подписан своим разделом.
  const open = [...movers, polina, plumber, old];
  const inbound = new Map(open.map(id => [id, 0]));
  for (const id of open) {
    const c = await k.card('m' + id, 'ru');
    assert.ok(c.others.every(o => o.id !== 'm' + id) && c.others.length <= 5);
    for (const o of c.others) if (inbound.has(Number(o.id.slice(1)))) inbound.set(Number(o.id.slice(1)), inbound.get(Number(o.id.slice(1))) + 1);
    const plumberRow = c.others.find(o => o.id === 'm' + plumber);
    if (plumberRow) assert.equal(plumberRow.what, 'Сантехники', 'сантехник не назван грузчиком');
  }
  const orphans = [...inbound].filter(([, count]) => count < 2).map(([id]) => id);
  assert.deepEqual(orphans, [], 'на каждую открытую — не меньше двух ссылок');

  // Раздел: новые открытые, не попавшие на первую страницу, — отдельным блоком; старые и тонкие — нет.
  const list = await k.list('gadazidva', null, 'ru');
  const first = new Set(list.rows.map(r => r.id));
  const fresh = list.fresh.map(x => x.href);
  assert.ok(fresh.length >= 1 && fresh.every(href => !first.has(href.split('/').pop())), 'только те, кого нет на первой странице');
  assert.ok(fresh.includes('/ru/khelosani/m' + polina), 'новая открытая страница получила ссылку из раздела');
  assert.ok(!fresh.some(h => h.endsWith('/m' + thin) || h.endsWith('/m' + old)), 'тонкие и давние не «новые»');
  assert.ok(list.fresh.every(x => x.line.length <= 70));
  assert.deepEqual((await k.list('gadazidva', null, 'ru', { page: 2 })).fresh, [], 'на второй странице блока нет');
  assert.deepEqual((await k.list('gadazidva', null, 'ru', { q: 'мебель' })).fresh, [], 'в поиске блока нет');
  const listHtml = await render('khelosnebi.ejs', { lang: 'ru', k: list.k, seo: buildSeo('ru', list.path), cities: null, l: list, langHref: () => '#' });
  assert.ok(listHtml.includes('data-fresh') && listHtml.includes('Новые на xtender') && listHtml.includes('href="/ru/khelosani/m' + polina + '"'));

  console.log('provider card SEO: ok');
})().catch(err => { console.error(err); process.exit(1); });
