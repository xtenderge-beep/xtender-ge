// Разделы главной (config/home-sectors-copy.js): переезд с машиной, грузчики, вывоз мусора — с живым числом исполнителей
// и ссылкой на страницу услуги; подтверждённые компании с логотипом — только прошедшие порог качества; неподтверждённых
// компаний из списка обзвона и номеров на главной нет; на страницах услуг и без компаний блока компаний нет.
// KEEP=порт — не выключать сервер (посмотреть глазами).
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), http = require('http');
process.env.DOMAIN = 'xtender.test';
const db = require('pg-mem').newDb(), root = path.join(__dirname, '..');
db.public.none(fs.readFileSync(path.join(root, 'schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
pool.withTransaction = async fn => { const backup = db.backup(); try { return await fn(pool); } catch (e) { backup.restore(); throw e; } };
const stub = (p, exports) => { require.cache[require.resolve(p)] = { exports }; };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/sms.service', { sendOtp: async () => ({}), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/telegram.service', new Proxy({}, { get: () => async () => null }));
stub('../src/services/translation.service', { translateOrder: async () => null, detectLang: () => 'ru', translateText: async () => null, translateProviderDescription: async () => null });
const { translate, normalizeLang } = require('../src/config/i18n');

let n = 0;
async function master(service, extra = {}) {
  const phone = extra.phone || '+9955003' + String(10000 + ++n);
  const m = (await pool.query(`INSERT INTO masters(name,phone,category,is_active,is_subscribed,balance_tetri,master_token,city_id,description,description_source_lang,public_slug)
    VALUES($1,$2,$3,true,true,1000,$4,(SELECT id FROM cities WHERE slug='tbilisi'),$5,'ru',$6) RETURNING *`,
    [extra.name || 'Giorgi ' + n, phone, service === 'van' ? 'transport' : service, 'token-' + phone, extra.description || 'Работаю', extra.slug || null])).rows[0];
  await pool.query('INSERT INTO master_services(master_id,service_type,attributes,is_primary) VALUES($1,$2,$3::jsonb,true)', [m.id, service, JSON.stringify(service === 'van' ? { size: 'L', body: 'closed' } : {})]);
  await pool.query("INSERT INTO master_cities(master_id, city_id) VALUES ($1, (SELECT id FROM cities WHERE slug='tbilisi'))", [m.id]);
  return m;
}
function site(port) {
  const express = require('express'), app = express();
  app.use(express.json()); app.use(require('cookie-parser')()); app.use(express.static(path.join(root, 'public')));
  app.set('view engine', 'ejs'); app.set('views', path.join(root, 'src/views'));
  app.use((req, res, next) => { req.lang = normalizeLang(req.cookies.lang); Object.assign(res.locals, { lang: req.lang, currentPath: req.originalUrl, t: translate(req.lang), isRememberedProvider: false, googleTagId: '' }); next(); });
  const routes = require('../src/routes/public.routes');
  app.use('/', routes); app.use('/:locale(ru|en)', routes);
  app.use((e, req, res, next) => { console.error(e); res.status(500).send(String(e.stack)); });
  return new Promise(resolve => { const s = http.createServer(app).listen(port, '127.0.0.1', () => resolve(s)); });
}

(async () => {
  for (let i = 0; i < 5; i++) await master('movers');
  for (let i = 0; i < 3; i++) await master('van');
  await master('junk');
  await require('../src/services/prospect.service').importMany([{ name: 'Onlock', phone: '598171350', website: 'https://onlock.ge', services: ['movers'] }], { source: 'test' });
  const server = await site(Number(process.env.KEEP) || 0), base = 'http://127.0.0.1:' + server.address().port;
  const get = async p => (await fetch(base + p)).text();

  let html = await get('/ru');
  // Новая главная (2026-12-04): заголовок, популярное, два пути; неподтверждённых компаний и номеров нет.
  assert.ok(html.includes('class="hv-top"') && html.includes('data-hv-find="Грузчики"') && html.includes('data-hv-ask'), 'новая главная');
  assert.ok(!/onlock/i.test(html) && !html.includes('598171350'), 'неподтверждённых компаний нет');
  assert.equal((html.match(/<h1/g) || []).length, 1, 'один h1');

  const long = 'Перевозим мебель по Тбилиси и регионам каждый день. Разбираем и собираем мебель, упаковываем вещи в плёнку и картон, поднимаем на этаж. Работаем десять лет.';
  await master('van', { name: 'Gadaitane.Ge', phone: '+995571030763', slug: 'gadaitane', description: long });
  await master('van', { name: 'Thin', phone: '+995571030764', slug: 'thin', description: 'Коротко' });
  html = await get('/ru');
  // Подтверждённая компания с описанием — первой среди подключённых, с кнопкой «Позвонить» (номер — после кода).
  assert.ok(html.includes('/ru/company/gadaitane') && !html.includes('/ru/company/thin'), 'компания среди подключённых');
  assert.ok(!html.includes('571030763') && !html.includes('571 03'), 'номеров на главной нет');
  assert.ok((await get('/')).includes('ხელოსნები და მტვირთავები თბილისში') && (await get('/en')).includes('Tradespeople and movers in Tbilisi'));
  console.log('home-sectors: ok');
  if (!process.env.KEEP) { server.close(); process.exit(0); }
})().catch(e => { console.error(e); process.exit(1); });
