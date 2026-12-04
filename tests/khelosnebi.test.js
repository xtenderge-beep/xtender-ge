// Частные мастера из объявлений (демо 04.12, services/khelosnebi.service.js): сборка из CSV — без телефона и компаний не
// берём, номер с xtender не дублируем, имя без фамилии и не чужое; списки «раздел × город» открыты от трёх мастеров;
// карточка — номер скрыт, открывается после кода из SMS и записывается; «удалить / исправить» уходит модератору;
// в поиске карточка — только с достаточным своим текстом; без файла данных разделов нет.
const assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
const told = [];
stub('../src/services/telegram.service', { notifyModeratorText: async text => { told.push(text); } });
process.env.DOMAIN = 'xtender.ge';
const ejs = require('ejs');
const { execFileSync } = require('child_process');
const { buildSeo } = require('../src/config/seo');
const render = (view, locals) => ejs.renderFile(path.join(__dirname, '../src/views', view), locals);

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khel-'));
  const fb = ['Имя;Телефоны;Профиль;Как связаться;Категории;Цены;Откликов;Рекомендовали;Ссылки на комментарии;Пример текста (рус.)',
    'Giorgi Beridze;599100001;x;телефон;Электрика;20 лари;3;;x;"Giorgi, электрик, 599100001"',
    'Giorgi Kapanadze;599100002;x;телефон;Электрика;;1;;x;599100002',
    'Giorgi Maisuradze;599100003;x;телефон;Электрика;;1;;x;599100003',
    'Natia Lomidze;599100004;x;телефон;Электрика;;1;;x;"позвоните Giorgi 599100004"',
    'Nobody;;x;;Электрика;;1;;x;без номера',
    'Taken Person;599100005;x;телефон;Электрика;;1;;x;599100005',
  ].join('\n');
  const contacts = ['phone;name;category;category_names;what_he_does;vehicle;city;districts;language;is_company;viber;whatsapp;email;already_in_fb_base;date;source_title;source_url;text',
    '322000253;GNS Georgia;1;Грузовые перевозки;Грузовые перевозки: GNS Georgia;;Тбилиси;;;false;;;;false;;madloba.info — perevozki;x;ул. Белиашвили, 145',
    '599100006;გიორგი;1;Электрики;Электрики: ელექტრიკოსი გამოძახებით (от 30 ₾) | Электрики: როზეტების მონტაჟი | Электрики: გაყვანილობა ბინაში;;Тбилиси;;ka;false;;;;false;;services.ss.ge — x;x;20 წლიანი გამოცდილება',
  ].join('\n');
  fs.writeFileSync(path.join(dir, 'fb.csv'), fb); fs.writeFileSync(path.join(dir, 'c.csv'), contacts); fs.writeFileSync(path.join(dir, 'ex.txt'), '+995599100005\n');
  const out = path.join(dir, 'out.json');
  execFileSync(process.execPath, [path.join(__dirname, '../scripts/build-khelosnebi.js'), path.join(dir, 'fb.csv'), path.join(dir, 'c.csv'), path.join(dir, 'ex.txt'), out]);
  const built = JSON.parse(fs.readFileSync(out, 'utf8'));
  assert.deepEqual([built.stats.noPhone, built.stats.company, built.stats.onXtender], [1, 1, 1]);
  const byPhone = Object.fromEntries(built.masters.map(m => [m.phone, m]));
  assert.equal(byPhone['599100001'].name, 'Giorgi', 'имя без фамилии');
  assert.equal(byPhone['599100004'].name, null, 'в комментарии другое имя — имя автора не ставим');
  assert.equal(byPhone['599100006'].years, 20);
  assert.deepEqual(byPhone['599100006'].titles[0], { text: 'ელექტრიკოსი გამოძახებით', lang: 'ka', cats: ['electric'], from: 30 });
  assert.ok(!JSON.stringify(built).includes('Beridze'), 'фамилии нет');

  const k = require('../src/services/khelosnebi.service');
  assert.equal(await k.list('eleqtrikosi', null, 'ru'), null, 'без данных разделов нет');
  const loaded = await k.importMasters([...built.masters, { id: 'bad', phone: '1' }]);
  assert.deepEqual(loaded, { saved: built.masters.length, skipped: [built.masters.length], removed: 0 });
  assert.equal((await k.importMasters(built.masters)).saved, built.masters.length, 'повторная загрузка обновляет');
  assert.equal((await pool.query('SELECT COUNT(*)::int AS n FROM khelosani_masters')).rows[0].n, built.masters.length);
  const l = await k.list('eleqtrikosi', null, 'ru');
  assert.equal(l.n, 5); assert.equal(l.indexable, true); assert.equal(l.rows[0].name, 'Гиорги', 'полный — первым, имя буквами страницы');
  assert.equal(l.rows[0].from, 'от 30 ₾');
  const html = await render('khelosnebi.ejs', { lang: 'ru', k: l.k, seo: buildSeo('ru', l.path), cities: null, l, langHref: () => '#' });
  assert.ok(html.includes('rel="canonical"') && !/5991000\d\d/.test(html), 'список открыт, номеров нет');

  const rich = built.masters.find(m => m.phone === '599100006'), thin = built.masters.find(m => m.phone === '599100002');
  const card = await k.card(rich.id, 'ru');
  assert.equal(card.phone, '+995 599 10 •• ••'); assert.equal(card.indexable, true);
  assert.equal((await k.card(thin.id, 'ru')).indexable, false, 'без своего текста — только в списке');
  const cardHtml = await render('khelosani.ejs', { m: card, seo: buildSeo('ru', '/khelosani/' + card.id), langHref: () => '#' });
  assert.ok(!cardHtml.includes('599100006') && !cardHtml.includes('facebook') && cardHtml.includes(card.k.unconfirmed) && cardHtml.includes(card.k.me));
  assert.deepEqual(await k.contact(rich.id, null), { href: 'tel:+995599100006', phone: '+995 599 10 00 06' });
  assert.equal((await pool.query("SELECT COUNT(*)::int AS n FROM khelosani_events WHERE kind = 'contact'")).rows[0].n, 1, 'открытие номера записано');
  assert.deepEqual(await k.request(rich.id, 'remove', { contact: '12' }), { error: 'contact' });
  assert.deepEqual(await k.request(rich.id, 'remove', { contact: '+995 599 100 006' }), { ok: true });
  assert.ok(told[0].includes('удалить') && told[0].includes('/khelosani/' + rich.id));

  // Карточка, которой нет в новой сборке, убирается.
  assert.equal((await k.importMasters([], [thin.id])).removed, 1); k.reset();
  assert.equal(await k.card(thin.id, 'ru'), null);
  // Номер появился у исполнителя xtender — карточка частника пропадает.
  await pool.query("INSERT INTO masters (name, phone, is_active) VALUES ('Now here', '+995599100006', true)"); k.reset();
  assert.equal(await k.card(rich.id, 'ru'), null);
  const pub = await k.published();
  assert.ok(pub.includes('/khelosnebi/xelosani-saxlshi/eleqtrikosi') && !pub.some(p => p.startsWith('/khelosani/')));
  console.log('khelosnebi ok');
})().catch(e => { console.error(e); process.exit(1); });
