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
const photos = [];
stub('../src/services/telegram.service', { notifyModeratorText: async text => { told.push(text); }, notifyModeratorPhoto: async (url, caption, kb) => { photos.push({ url, caption, kb }); } });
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
  // SEO-чек-лист, часть 1: у страницы мастера есть Open Graph (ссылка в мессенджере с названием, описанием и картинкой).
  assert.ok(['og:title', 'og:description', 'og:image', 'og:url'].every(p => cardHtml.includes('property="' + p + '"')) && /og:image" content="https:\/\/[^"]+\/img\/og-default\.png"/.test(cardHtml), 'Open Graph у мастера');
  assert.ok(!cardHtml.includes('599100006') && !cardHtml.includes('facebook') && cardHtml.includes(card.k.unconfirmed) && cardHtml.includes(card.k.me));
  // 06.12: номер — внутри кнопки «Позвонить», отдельной строки нет; нижняя полоса — одна строка и скрыта, пока кнопки карточки на экране.
  assert.ok(/<small data-phone>/.test(cardHtml) && !cardHtml.includes('pp-phone') && cardHtml.includes('data-cbar') && cardHtml.includes('data-cbtns'), 'один блок связи без дублей');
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

  // 05.12, как у Яндекс Исполнителей: районы из источника, звёзды в карточке списка, фильтры на сервере (страница с
  // фильтром — noindex, canonical на раздел), «Предложить заказ» только там, где разбираем заявки, профиль по разделам.
  await k.importMasters([
    { id: 'abcdef0123', phone: '599100099', name: 'Lasha', cats: ['electric'], city: 'tbilisi', districts: ['Сабуртало', 'Ваке'], titles: [{ text: 'Электрик на дом', cats: ['electric'], from: 25 }] },
    { id: 'abcdef0124', phone: '599100098', name: 'Koba', cats: ['movers'], city: 'tbilisi', districts: ['Марс'], titles: [{ text: 'Квартирный переезд', cats: ['movers'] }] },
  ]);
  await pool.query("INSERT INTO khelosani_reviews (master_ref, phone, rating, status) VALUES ('kabcdef0123', '+995500000001', 5, 'approved')");
  await require('../src/services/masterReview.service').load(true); k.reset();
  const el = await k.list('eleqtrikosi', null, 'ru'), lasha = el.rows.find(r => r.id === 'abcdef0123');
  assert.deepEqual([lasha.avg, lasha.n, lasha.areas], [5, 1, ['Ваке', 'Сабуртало']], 'звёзды, отзывы и районы в карточке');
  assert.deepEqual(lasha.lines, [{ text: 'Электрик на дом', price: 'от 25 ₾' }]);
  assert.equal(lasha.order, null, 'у электриков заявки не разбираем — кнопки нет');
  assert.equal((await k.list('gadazidva', null, 'ru')).rows[0].order, '/ru#post-section');
  assert.deepEqual((await k.list('gadazidva', null, 'ru')).rows[0].areas, [], 'неизвестный район не берём');
  // Район — слово целиком: грузинское «ვაკეთებ» («делаю») — не Ваке.
  const { districtsIn } = require('../src/config/khelosnebi');
  assert.deepEqual([districtsIn('ვაკეთებთ ყველაფერს'), districtsIn('ვაკიდან საბურთალომდე'), districtsIn('Диваке'), districtsIn('Gldanj')], [[], ['vake', 'saburtalo'], [], ['gldani']]);
  assert.deepEqual(k.readFilters({ d: 'nowhere', visit: '1', checked: ['1'] }), { visit: true, checked: true, price: false, d: '' });
  const fl = await k.list('eleqtrikosi', null, 'ru', { filters: k.readFilters({ d: 'vake', price: '1' }) });
  assert.deepEqual(fl.rows.map(r => r.id), ['abcdef0123']);
  assert.equal(fl.n, el.n, 'фильтр не меняет число мастеров раздела');
  assert.equal(fl.indexable, false); assert.equal(fl.canonical, '/ru/khelosnebi/xelosani-saxlshi/eleqtrikosi');
  assert.ok(fl.filter.on && fl.filter.districts.find(d => d.slug === 'vake').on && fl.filter.visit === null, 'выезд на дом — не для электриков');
  const fseo = buildSeo('ru', fl.path); fseo.canonical = 'https://xtender.ge' + fl.canonical;
  const fhtml = await render('khelosnebi.ejs', { lang: 'ru', k: fl.k, seo: fseo, cities: null, l: fl, langHref: () => '#' });
  assert.ok(fhtml.includes('noindex') && fhtml.includes('rel="canonical" href="https://xtender.ge/ru/khelosnebi/xelosani-saxlshi/eleqtrikosi"') && fhtml.includes('name="d"') && !fhtml.includes('xm-nav'), 'левого меню нет (Артур 12.12): вся ширина — карточкам');
  // 07.12.2026: в Google было 114 страниц ?p=N (тонкие дубли) — вторая и дальше закрыты: noindex, canonical на раздел.
  const extra = Array.from({ length: 22 }, (_, i) => ({ id: 'abc123' + i.toString(16).padStart(4, '0'), phone: '5991100' + String(i).padStart(2, '0'), name: 'Pg' + i, cats: ['electric'], city: 'tbilisi', titles: [{ text: 'Электрик', cats: ['electric'] }] }));
  await k.importMasters(extra); k.reset();
  const pgOne = await k.list('eleqtrikosi', null, 'ru', { page: 1 }), pgTwo = await k.list('eleqtrikosi', null, 'ru', { page: 2 });
  assert.ok(pgTwo.pages >= 2 && pgTwo.page === 2, 'есть вторая страница списка');
  assert.equal(pgOne.indexable, true); assert.equal(pgOne.canonical, '/ru/khelosnebi/xelosani-saxlshi/eleqtrikosi');
  assert.equal(pgTwo.indexable, false); assert.equal(pgTwo.canonical, '/ru/khelosnebi/xelosani-saxlshi/eleqtrikosi', 'вторая страница — noindex, canonical на раздел');
  const pseo = buildSeo('ru', pgTwo.path); pseo.canonical = 'https://xtender.ge' + pgTwo.canonical;
  const phtml = await render('khelosnebi.ejs', { lang: 'ru', k: pgTwo.k, seo: pseo, cities: null, l: pgTwo, langHref: () => '#' });
  assert.ok(phtml.includes('noindex') && phtml.includes('rel="canonical" href="https://xtender.ge/ru/khelosnebi/xelosani-saxlshi/eleqtrikosi"'));
  await k.importMasters([], extra.map(m => m.id)); k.reset();
  const lc = await k.card('abcdef0123', 'ru');
  assert.deepEqual([lc.areas, lc.groups[0].name, lc.groups[0].items[0].from, lc.works, lc.order], [['Ваке', 'Сабуртало'], 'Электрики', 'от 25 ₾', [], null]);
  const lhtml = await render('khelosani.ejs', { m: lc, seo: buildSeo('ru', '/khelosani/' + lc.id), langHref: () => '#' });
  assert.ok(lhtml.includes(lc.ui.areas) && lhtml.includes('Сабуртало') && !lhtml.includes('class="ppy-works"') && !lhtml.includes('599100099'));
  // 05.12: «Предложить заказ» вне переездов/мусора — WhatsApp мастера (номер через код), панель «Это ваша страница?».
  assert.ok(lhtml.includes('data-contact="order"') && lhtml.includes('data-own') && lhtml.includes(lc.ui.own.ask) && lhtml.includes(JSON.stringify(lc.ui.waOrder('ელექტრიკოსი')).slice(1, 30)));
  assert.ok(fhtml.includes('data-home-act="order"'), 'в карточке списка — «Предложить заказ» в WhatsApp');
  // Фото и примеры работ от хозяина страницы (services/masterMedia.service.js).
  const mm = require('../src/services/masterMedia.service');
  assert.equal(mm.isOwner('+995599100099', '599100099'), true); assert.equal(mm.isOwner('+995555000000', '599100099'), false);
  assert.equal(await k.ownerOf('abcdef0123', '+995555000000'), null, 'чужой номер — не хозяин');
  assert.equal((await k.ownerOf('abcdef0123', '+995599100099')).id, 'abcdef0123');
  assert.equal((await k.card('abcdef0123', 'ru')).claimed, true, 'первый вход хозяина — «страница подтверждена»');
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);
  assert.deepEqual(await mm.add('abcdef0123', 'Lasha', '/khelosani/abcdef0123', { kind: 'work', file: { buffer: Buffer.from('<svg>') }, caption: '' }), { error: 'file' });
  assert.deepEqual(await mm.add('abcdef0123', 'Lasha', '/khelosani/abcdef0123', { kind: 'work', file: { buffer: jpg }, caption: 'звоните 599 10 00 99' }), { error: 'phone_in_text' });
  assert.deepEqual(await mm.add('abcdef0123', 'Lasha', '/khelosani/abcdef0123', { kind: 'video', file: { buffer: jpg } }), { error: 'kind' });
  const w = await mm.add('abcdef0123', 'Lasha', '/khelosani/abcdef0123', { kind: 'work', file: { buffer: jpg }, caption: 'Замена проводки в квартире', price: '300' });
  assert.ok(w.ok && photos.length === 1 && photos[0].kb.inline_keyboard[0][0].callback_data === 'mm:ok:' + w.id && photos[0].url.startsWith('https://xtender.ge/media/' + w.id + '-'));
  const mine = await mm.mine('abcdef0123'), key = mine[0].url.match(/-([a-f0-9]{16})./)[1];
  assert.deepEqual([mine.length, mine[0].status, (await mm.file(w.id, key)).approved, await mm.file(w.id, '0000000000000000')], [1, 'pending', false, null]);
  assert.equal((await k.card('abcdef0123', 'ru')).works.length, 0, 'до модератора не видно');
  assert.equal(await mm.moderate(w.id, 'ok'), 'approved');
  const wc = await k.card('abcdef0123', 'ru');
  assert.deepEqual([wc.works.length, wc.works[0].text, wc.works[0].from], [1, 'Замена проводки в квартире', 'от 300 ₾']);
  const whtml = await render('khelosani.ejs', { m: wc, seo: buildSeo('ru', '/khelosani/' + wc.id), langHref: () => '#' });
  assert.ok(whtml.includes('class="ppy-works"') && whtml.includes(wc.works[0].photo) && whtml.includes(wc.ui.claimed));
  const p1 = await mm.add('abcdef0123', 'Lasha', '/khelosani/abcdef0123', { kind: 'photo', file: { buffer: jpg } });
  const p2 = await mm.add('abcdef0123', 'Lasha', '/khelosani/abcdef0123', { kind: 'photo', file: { buffer: Buffer.concat([Buffer.from('89504e47', 'hex'), Buffer.alloc(50)]) } });
  await mm.moderate(p1.id, 'ok'); await mm.moderate(p2.id, 'ok');
  const pc2 = await k.card('abcdef0123', 'ru');
  assert.ok(pc2.photo.startsWith('/media/' + p2.id + '-') && pc2.photo.endsWith('.png'), 'новое фото заменяет прежнее');
  assert.equal((await mm.mine('abcdef0123')).filter(x => x.kind === 'photo').length, 1);
  assert.equal(await mm.remove('abcdef0123', w.id), true); k.reset();
  assert.equal((await k.card('abcdef0123', 'ru')).works.length, 0, 'мастер убрал пример');
  assert.equal(await mm.remove('ffffffffff', p2.id), false, 'чужое не удалить');
  // Маршруты: без кода — просьба подтвердить; чужой номер — 403; хозяин загружает файл формой; картинка отдаётся с nosniff.
  const express = require('express'), app = express();
  app.set('view engine', 'ejs'); app.set('views', path.join(__dirname, '../src/views'));
  app.use(express.json()); app.use(require('cookie-parser')());
  app.use('/', require('../src/routes/public.routes'));
  const server = app.listen(0), base = 'http://127.0.0.1:' + server.address().port;
  try {
    const sess = require('../src/services/catalogSession.service');
    const mineC = 'catalog_verified=' + await sess.create('+995599100099'), otherC = 'catalog_verified=' + await sess.create('+995555000333');
    assert.equal((await (await fetch(base + '/khelosani/abcdef0123/own')).json()).needsVerification, true);
    assert.equal((await fetch(base + '/khelosani/abcdef0123/own', { headers: { Cookie: otherC } })).status, 403);
    const own = await (await fetch(base + '/khelosani/abcdef0123/own', { headers: { Cookie: mineC } })).json();
    assert.ok(own.success && own.items.length === 1 && own.maxWorks === 12);
    const fd = new FormData(); fd.append('kind', 'work'); fd.append('caption', 'Щиток'); fd.append('price', '120'); fd.append('file', new Blob([jpg], { type: 'image/jpeg' }), 'a.jpg');
    assert.equal((await fetch(base + '/khelosani/abcdef0123/media', { method: 'POST', body: fd, headers: { Cookie: otherC } })).status, 403);
    const up = await (await fetch(base + '/khelosani/abcdef0123/media', { method: 'POST', body: fd, headers: { Cookie: mineC } })).json();
    assert.ok(up.success && up.items.some(x => x.caption === 'Щиток' && x.status === 'pending'));
    const img = await fetch(base + up.items.find(x => x.caption === 'Щиток').url);
    assert.deepEqual([img.status, img.headers.get('content-type'), img.headers.get('x-content-type-options'), img.headers.get('cache-control')], [200, 'image/jpeg', 'nosniff', 'private, no-store']);
    const id = up.items.find(x => x.caption === 'Щиток').id;
    assert.equal((await (await fetch(base + '/khelosani/abcdef0123/media/' + id + '/delete', { method: 'POST', headers: { Cookie: otherC } })).status), 403);
    assert.equal((await (await fetch(base + '/khelosani/abcdef0123/media/' + id + '/delete', { method: 'POST', headers: { Cookie: mineC } })).json()).success, true);
    assert.equal((await fetch(base + '/media/' + id + '-0000000000000000.jpg')).status, 404);
  } finally { server.close(); }
  console.log('khelosnebi ok');
})().catch(e => { console.error(e); process.exit(1); });
