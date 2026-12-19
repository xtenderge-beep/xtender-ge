// Управление страницей компании (Артур 19.12): бот пишет по-грузински, пока человек не выбрал другой язык; присланная
// картинка ставится на страницу одним нажатием модератора; в админке — кто подключён, правка описания (пустые языки
// переводятся), цен, часов, фото и логотипа; правленую карточку загрузка и автозаполнение не трогают.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
process.env.ADMIN_PASSWORD = 'test-only'; process.env.ADMIN_SESSION_SECRET = 'test-only-companies'; process.env.DOMAIN = 'xtender.ge';
process.env.TELEGRAM_MODERATOR_CHAT_ID = '1000';
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
pool.withTransaction = async fn => fn(pool);
const stub = (p, exports) => { require.cache[require.resolve(p)] = { exports }; };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/sms.service', { sendOtp: async () => ({ providerMessageId: 'x' }), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/translation.service', { translateOrder: async () => null, detectLang: () => 'ru', translateText: async () => null,
  translateProviderDescription: async (text, from) => ({ sourceLang: from, translations: Object.fromEntries(['ka', 'ru', 'en'].filter(l => l !== from).map(l => [l, l + ': ' + text])) }) });
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489', 'hex');
const sent = [], answers = [], copies = [];
stub('../src/services/telegram.service', { sendToChat: async (id, t, m) => { sent.push({ id: String(id), t, m }); return true; }, notifyModeratorText: async (t, m) => sent.push({ id: 'mod', t, m }),
  copyToModerators: async (c, m, k) => copies.push([c, m, k]), copyToChat: async () => true, askModerator: async () => {}, answerCallback: async (id, t) => answers.push(t),
  contactKeyboard: l => ({ l }), downloadFile: async id => (id === 'broken' ? null : PNG) });
const bot = require('../src/services/ownerBot.service');
const edits = require('../src/services/listingEdit.service');
const listings = require('../src/services/listing.service');
const COPY = require('../src/config/owner-bot-copy');

(async () => {
  await pool.query(`INSERT INTO outreach_prospects (name, display_name, phone, slug, source, services, facts, listed_at)
    VALUES ('Tamo Transfer', 'Tamo Transfer', '+995599111222', 'tamo', 'test', '["movers"]'::jsonb, '{"years":3,"vehicles":[{"k":"transit"}]}'::jsonb, NOW())`);
  const row = async () => (await pool.query("SELECT * FROM outreach_prospects WHERE slug = 'tamo'")).rows[0];
  const id = (await row()).id;

  // 1. Бот: грузинский по умолчанию, хотя Telegram на русском; кнопками — другой язык, выбор запоминается.
  const msg = (text, extra = {}) => ({ message_id: 7, text, chat: { id: 50 }, from: { id: 50, first_name: 'Nino', language_code: 'ru' }, ...extra });
  await bot.start(msg('/start own_tamo'));
  const hello = sent.find(s => s.id === '50');
  assert.ok(hello.t.includes('ამ გვერდის მართვა') && hello.t.includes('https://xtender.ge/company/tamo'), hello.t);
  assert.deepEqual(hello.m.inline_keyboard.at(-1).map(b => b.callback_data), ['ow:lang:ru', 'ow:lang:en']);
  const owner = () => pool.query('SELECT * FROM listing_owners').then(r => r.rows[0]);
  assert.equal((await owner()).lang, 'ka');
  const tap = a => bot.onButton({ id: 1, data: 'ow:' + a, from: { id: 50 }, message: { chat: { id: 50 } } });
  await tap('lang:ru');
  assert.equal((await owner()).lang, 'ru'); assert.ok(sent.at(-2).t.includes('управлять прямо отсюда') && sent.at(-2).t.includes('/ru/company/tamo'));
  assert.equal(sent.at(-1).t, COPY.ru.askPhone);
  await bot.start(msg('/start own_tamo'));
  assert.ok(sent.at(-2).t.includes('управлять прямо отсюда'), 'выбранный язык остаётся');
  assert.ok(sent.filter(s => s.id === 'mod')[0].m.inline_keyboard[2][0].url.endsWith('/admin/companies/' + id));

  // 2. Картинка от компании: под копией — «На страницу»; ставит только модератор, повторно не дублируется.
  const ownerId = (await owner()).id;
  await bot.onMessage(msg(undefined, { photo: [{ file_id: 'a' }] }));
  assert.deepEqual(copies.at(-1)[2].inline_keyboard[1].map(b => b.callback_data), ['ow:photo:' + ownerId, 'ow:logo:' + ownerId]);
  await bot.onMessage(msg(undefined, { voice: {} }));
  assert.equal(copies.at(-1)[2].inline_keyboard.length, 1, 'под голосовым кнопок страницы нет');
  await bot.onMessage(msg(undefined, { document: { mime_type: 'image/png', file_id: 'd' } }));
  assert.equal(copies.at(-1)[2].inline_keyboard.length, 2);
  const { telegramWebhook } = require('../src/controllers/order.controller');
  const press = (data, from, message = {}) => telegramWebhook({ headers: {}, body: { callback_query: { id: 'cb', data, from: { id: from }, message: { chat: { id: from }, ...message } } } }, { sendStatus() {} });
  const media = async () => (await pool.query('SELECT id, kind FROM listing_media ORDER BY id')).rows;
  const photo = { photo: [{ file_id: 'small', file_unique_id: 's', file_size: 10 }, { file_id: 'big', file_unique_id: 'U1', file_size: 1000 }] };
  await press('ow:photo:' + ownerId, 50, photo);
  assert.equal(answers.at(-1), 'Нет доступа'); assert.equal((await media()).length, 0);
  await press('ow:photo:' + ownerId, 1000, photo);
  assert.equal(answers.at(-1), 'Добавлено');
  assert.ok(sent.at(-1).t.includes('Фото добавлено на страницу: Tamo Transfer') && sent.at(-1).t.includes('/ru/company/tamo'), sent.at(-1).t);
  const undo = sent.at(-1).m.inline_keyboard[0][0].callback_data;
  await press('ow:photo:' + ownerId, 1000, photo);
  assert.equal(answers.at(-1), 'Уже на странице'); assert.equal((await media()).length, 1);
  await press('ow:logo:' + ownerId, 1000, { document: { file_id: 'l1', file_unique_id: 'L1', file_size: 100 } });
  await press('ow:logo:' + ownerId, 1000, { document: { file_id: 'l2', file_unique_id: 'L2', file_size: 100 } });
  assert.deepEqual((await media()).map(m => m.kind), ['photo', 'logo'], 'новый логотип заменяет прежний');
  await press('ow:photo:' + ownerId, 1000, { document: { file_id: 'x', file_unique_id: 'X', file_size: 3e6 } });
  assert.equal(answers.at(-1), 'Файл слишком большой'); assert.ok(sent.at(-1).t.includes('/admin/companies/' + id));

  const card = await listings.bySlug('tamo', 'ka');
  assert.ok(card.photos.items.length === 1 && card.photos.items[0].src.startsWith('/company-media/'), 'фото на странице');
  assert.ok(card.logo.src.startsWith('/company-media/'), 'логотип на странице');
  const [mediaId, key] = card.photos.items[0].src.match(/(\d+)-([a-f0-9]{16})\.png$/).slice(1);
  assert.equal((await edits.file(mediaId, key)).mime, 'image/png');
  await press(undo, 1000);
  assert.deepEqual((await media()).map(m => m.kind), ['logo']);

  // 3. Админка.
  const express = require('express'), app = express();
  app.set('view engine', 'ejs'); app.set('views', path.join(__dirname, '../src/views'));
  app.use(express.urlencoded({ extended: true })); app.use(require('cookie-parser')());
  app.use('/admin', require('../src/routes/admin.routes'));
  app.use((err, req, res, next) => { console.error(err); res.status(500).send(err.message); });
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const session = require('../src/config/adminAuth').createSessionValue(), cookie = 'admin_session=' + session.cookieValue;
    const page = async url => { const r = await fetch(base + url, { headers: { cookie } }); assert.equal(r.status, 200, url); return r.text(); };
    let html = await page('/admin/companies');
    assert.ok(html.includes('data-connected') && html.includes('Tamo Transfer') && html.includes('русский'));
    assert.ok((await page('/admin/companies?q=599111')).includes('Найдено: 1'));
    html = await page('/admin/companies/' + id);
    assert.ok(html.includes('data-company-form') && html.includes('Nino') && html.includes('href="/ru/company/tamo"'));
    const save = (fields, csrf = session.csrfToken) => {
      const body = new URLSearchParams({ _csrf: csrf });
      for (const [k, v] of fields) body.append(k, v);
      return fetch(base + '/admin/companies/' + id, { method: 'POST', headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body, redirect: 'manual' });
    };
    const form = [['display_name', 'Tamo Transfer'], ['phone', '+995599111222'], ['about_ru', 'Переезды по Тбилиси.\nБережно.'], ['about_ka', ''], ['about_en', ''], ['translate', '1'],
      ['price_item', 'van_2movers'], ['price_from', '70'], ['price_to', '120'], ['price_exact', ''],
      ['price_item', 'flat_1'], ['price_from', ''], ['price_to', ''], ['price_exact', '200'],
      ['price_item', ''], ['price_from', ''], ['price_to', ''], ['price_exact', ''],
      ['hours_mode', 'days'], ['hours_d', 'mon-sat'], ['hours_f', '09:00'], ['hours_t', '19:00'], ['hours_d', ''], ['hours_f', ''], ['hours_t', ''],
      ['areas', 'tbilisi_all'], ['areas', 'rustavi'], ['services', 'van'], ['services', 'movers'], ['channels', 'viber'],
      ...Object.keys(require('../src/config/catalog-terms').EXTRA).slice(0, 3).map(code => ['extras', code])];
    assert.equal((await save(form, 'wrong')).status, 403);
    let r = await save(form);
    assert.equal(r.status, 302); assert.equal(r.headers.get('location'), `/admin/companies/${id}?notice=saved`);
    let c = await row();
    const facts = typeof c.facts === 'string' ? JSON.parse(c.facts) : c.facts, about = typeof c.about === 'string' ? JSON.parse(c.about) : c.about;
    assert.deepEqual(facts.prices, [{ item: 'van_2movers', from: 70, to: 120 }, { item: 'flat_1', exact: 200 }]);
    assert.deepEqual(facts.hours, [{ d: 'mon-sat', f: '09:00', t: '19:00' }]);
    assert.deepEqual(facts.areas, ['tbilisi_all', 'rustavi']); assert.equal(facts.extras.length, 3); assert.deepEqual(facts.channels, ['viber']);
    assert.ok(facts.years === 3 && facts.vehicles.length === 1, 'чего нет в форме — остаётся');
    assert.deepEqual(typeof c.services === 'string' ? JSON.parse(c.services) : c.services, ['movers', 'van'], 'первая услуга остаётся первой');
    assert.equal(about.ru, 'Переезды по Тбилиси.\nБережно.'); assert.ok(about.ka.startsWith('ka: ') && about.en.startsWith('en: '), 'пустые языки переведены');
    assert.ok(c.edited_at && c.facts_checked);
    const shown = await listings.bySlug('tamo', 'ru');
    assert.deepEqual(shown.about, ['Переезды по Тбилиси.', 'Бережно.']);
    assert.ok(shown.priceNote.startsWith('Цены проверены') && !JSON.stringify([shown.faq, shown.unconfirmed]).includes('сайт'), 'после правки не ссылаемся на сайт компании');
    const ejs = require('ejs'), { buildSeo } = require('../src/config/seo');
    const seo = buildSeo('ru', '/company/tamo');
    const rendered = await ejs.renderFile(path.join(__dirname, '../src/views/listing.ejs'), { l: shown, seo, langHref: code => seo.alternates[code] });
    assert.ok(rendered.includes('data-profile-about') && rendered.includes('Бережно.') && rendered.includes('О компании'));

    // Поправили только русский — остальные переводятся заново из него.
    const kept = [['about_ka', about.ka], ['about_en', about.en]];
    r = await save([...form.filter(([k]) => !k.startsWith('about_')), ...kept, ['about_ru', 'Новый текст о переездах.']]);
    assert.equal(r.status, 302);
    const again = (value => (typeof value === 'string' ? JSON.parse(value) : value))((await row()).about);
    assert.deepEqual(again, { ru: 'Новый текст о переездах.', ka: 'ka: Новый текст о переездах.', en: 'en: Новый текст о переездах.' });
    await save(form);

    // Номер в описании — не сохраняем и не теряем набранное.
    r = await save([...form.filter(([k]) => k !== 'about_ru'), ['about_ru', 'Звоните 599 12 34 56']]);
    html = await r.text();
    assert.equal(r.status, 200); assert.ok(html.includes('Уберите номер телефона') && html.includes('Звоните 599 12 34 56'));
    assert.equal((typeof (await row()).about === 'string' ? JSON.parse((await row()).about) : (await row()).about).ru, 'Переезды по Тбилиси.\nБережно.');

    // Загрузка картинки из админки.
    const upload = async (kind, buffer) => { const data = new FormData(); data.append('_csrf', session.csrfToken); data.append('kind', kind); data.append('file', new Blob([buffer], { type: 'image/png' }), 'a.png');
      return (await fetch(base + `/admin/companies/${id}/media`, { method: 'POST', headers: { cookie }, body: data, redirect: 'manual' })).headers.get('location'); };
    assert.equal(await upload('photo', PNG), `/admin/companies/${id}?notice=added`);
    assert.equal(await upload('photo', Buffer.from('не картинка')), `/admin/companies/${id}?error=file`);
    assert.equal(await upload('photo', Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)])), `/admin/companies/${id}?error=file`);
    const added = (await media()).find(m => m.kind === 'photo').id;
    const removed = await fetch(base + `/admin/companies/${id}/media/${added}/delete`, { method: 'POST', headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=1&_csrf=' + session.csrfToken, redirect: 'manual' });
    assert.equal(removed.status, 302); assert.deepEqual((await media()).map(m => m.kind), ['logo']);
    assert.equal((await fetch(base + '/admin/companies/999999', { headers: { cookie } })).status, 404);
  } finally { server.close(); }

  // 4. Правленую карточку повторная загрузка не перезаписывает.
  const result = await listings.setListings([{ phone: '+995599111222', facts: { prices: [{ item: 'van_2movers', from: 5 }] } }]);
  assert.deepEqual(result.skipped, [{ index: 0, reason: 'edited_by_moderator' }]);
  console.log('company-admin: ok');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
