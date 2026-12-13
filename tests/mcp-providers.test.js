// Инструмент find_providers в MCP (2026-12-13): ассистент получает исполнителей с данными и контактами. Номер виден в тексте, кнопки
// «позвонить» и WhatsApp идут через /to/<код> и считаются (assistant_events); «обращение» пишется при нажатии, и только после него
// ссылка на отзыв признаётся профилем (cookie xv); роботов не считаем; потолок звонков; пустой запрос — честное «никого».
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { newDb } = require('pg-mem');

process.env.DOMAIN = 'xtender.test';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-prov-'));
const dataFile = path.join(dir, 'khelosnebi.json');
const title = text => ({ text, cats: ['doors'], from: 130 });
fs.writeFileSync(dataFile, JSON.stringify({ built: new Date().toISOString(), masters: [
  { id: 'aaaaaaaaaa', phone: '599111222', name: 'Revaz', cats: ['doors'], city: 'tbilisi', districts: [], titles: [title('მდფ კარის მონტაჟი'), { text: 'კარის სიმაღლეში გადაჭრა', cats: ['doors'] }], years: 5, sources: [], responses: 0 },
] }));
process.env.KHELOSNEBI_FILE = dataFile;

const db = newDb();
db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg();
const pool = new Pool();
pool.withTransaction = async fn => { const backup = db.backup(); try { return await fn(pool); } catch (e) { backup.restore(); throw e; } };
const stub = (name, exports) => (require.cache[require.resolve(name)] = { exports });
stub('../src/config/db', pool);
stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/sms.service', { sendOtp: async () => ({}), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/telegram.service', new Proxy({}, { get: () => async () => null }));

const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { translate, normalizeLang } = require('../src/config/i18n');
const providers = require('../src/services/assistantProviders.service');
const root = path.join(__dirname, '..');

function startSite() {
  const express = require('express');
  const app = express();
  app.use(express.json());
  app.use(require('cookie-parser')());
  app.set('view engine', 'ejs');
  app.set('views', path.join(root, 'src/views'));
  app.use((req, res, next) => {
    req.lang = normalizeLang(req.cookies.lang);
    Object.assign(res.locals, { lang: req.lang, currentPath: req.originalUrl, t: translate(req.lang), isRememberedProvider: false, googleTagId: '' });
    next();
  });
  const wrap = require('../src/middleware/asyncHandler');
  app.post('/mcp', wrap(require('../src/controllers/mcp.controller').handle));
  const publicRoutes = require('../src/routes/public.routes');
  app.use('/', publicRoutes);
  app.use('/:locale(ru|en)', publicRoutes);
  app.use((error, req, res, next) => { console.error(error); res.status(500).send(String(error.stack)); });
  return new Promise(resolve => { const server = http.createServer(app).listen(0, '127.0.0.1', () => resolve(server)); });
}

(async () => {
  const server = await startSite();
  const base = `http://127.0.0.1:${server.address().port}`;
  const client = new Client({ name: 'xtender-test', version: '1.0.0' });
  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(base + '/mcp')));
    assert.match(client.getInstructions(), /find_providers/);

    // 1. Частный мастер: номер текстом, кнопки через /to, подробности из карточки, ссылка на отзыв с кодом посетителя.
    let result = await client.callTool({ name: 'find_providers', arguments: { query: 'установить мдф дверь', lang: 'ru' } });
    assert.ok(!result.isError, JSON.stringify(result.content));
    const list = result.structuredContent.providers;
    assert.equal(list.length, 1);
    const p = list[0];
    assert.equal(p.kind, 'private');
    assert.equal(p.contacts.phone, '+995 599 11 12 22');
    assert.match(p.contacts.call, /\/to\/[a-f0-9]{24}$/);
    assert.match(p.contacts.whatsapp, /\/to\/[a-f0-9]{24}$/);
    assert.ok(p.services.some(x => /მდფ|MDF|МДФ/i.test(x.text)) && p.services[0].from, 'услуги с ценами из карточки');
    assert.ok(p.profile.includes('/khelosani/aaaaaaaaaa'), p.profile);
    const v = /[?&]v=([a-f0-9]{32})#review$/.exec(p.reviewLink);
    assert.ok(v, 'ссылка на отзыв несёт код посетителя: ' + p.reviewLink);
    const text = result.content[0].text;
    assert.ok(text.includes('+995 599 11 12 22') && text.includes(p.contacts.call) && text.includes(p.contacts.whatsapp) && text.includes(p.profile), 'тот же ответ текстом для модели');
    assert.ok(!text.includes('wa.me'), 'прямой ссылки WhatsApp в ответе нет: нажатие должно пройти через наш сервер');

    // 2. Записано: поиск (нашёлся один) и показ. «Обращения» пока нет — человек ещё не нажимал.
    const ev = (await pool.query("SELECT kind, ref, n FROM assistant_events ORDER BY id")).rows;
    assert.deepEqual(ev.map(r => [r.kind, r.ref, r.n]), [['search', null, 1], ['shown', 'k:aaaaaaaaaa', null]]);
    assert.equal((await pool.query("SELECT 1 FROM khelosani_events WHERE master_id = 'aaaaaaaaaa'")).rows.length, 0);
    const profile = p.profile.replace(/^https?:\/\/[^/]+/, base);
    const early = await fetch(profile + '?v=' + v[1], { redirect: 'manual' });
    assert.ok(!/xv=/.test(early.headers.get('set-cookie') || ''), 'до нажатия отзыв не открыт');

    // 3. Роботы (предпросмотр ссылок ChatGPT, WhatsApp) и чужие коды ничего не открывают и не считаются.
    const goPath = url => url.replace(/^https?:\/\/[^/]+/, base);
    const bot = await fetch(goPath(p.contacts.whatsapp), { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (compatible; ChatGPT-User/1.0; +https://openai.com/bot)' } });
    assert.equal(bot.status, 200);
    assert.equal((await bot.text()), 'xtender.ge');
    assert.equal((await fetch(base + '/to/' + 'f'.repeat(24), { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 Chrome/120' } })).status, 404);
    assert.equal((await pool.query("SELECT 1 FROM assistant_events WHERE kind = 'click'")).rows.length, 0);

    // 4. Настоящее нажатие: WhatsApp — переадресация на wa.me, «позвонить» — страница с tel:; обращение записано с кодом посетителя.
    const human = { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36' };
    const wa = await fetch(goPath(p.contacts.whatsapp), { redirect: 'manual', headers: human });
    assert.equal(wa.status, 302);
    assert.equal(wa.headers.get('location'), 'https://wa.me/995599111222');
    const call = await fetch(goPath(p.contacts.call), { redirect: 'manual', headers: human });
    assert.equal(call.status, 200);
    assert.match(await call.text(), /url=tel:\+995599111222/);
    const clicks = (await pool.query("SELECT ref, channel FROM assistant_events WHERE kind = 'click' ORDER BY id")).rows;
    assert.deepEqual(clicks.map(r => [r.ref, r.channel]), [['k:aaaaaaaaaa', 'whatsapp'], ['k:aaaaaaaaaa', 'call']]);
    const given = (await pool.query("SELECT kind, visitor FROM khelosani_events WHERE master_id = 'aaaaaaaaaa'")).rows;
    assert.ok(given.length >= 1 && given.every(r => r.kind === 'contact' && r.visitor === v[1]), 'обращение пишется при нажатии');

    // 5. После нажатия профиль по ссылке с кодом признаёт его своим (cookie xv); чужой код — нет.
    const open = await fetch(profile + '?v=' + v[1], { redirect: 'manual' });
    assert.equal(open.status, 200);
    assert.match(open.headers.get('set-cookie') || '', new RegExp('xv=' + v[1]));
    const stranger = await fetch(profile + '?v=' + 'b'.repeat(32), { redirect: 'manual' });
    assert.ok(!/xv=/.test(stranger.headers.get('set-cookie') || ''), 'код, которого не выдавали, не принимаем');

    // 6. Сводка для админки считает поиски, показы и нажатия по каналам.
    const sum = (await providers.stats()).windows[0];
    assert.deepEqual([sum.searches, sum.shown, sum.calls, sum.whatsapp], [1, 1, 1, 1]);

    // 7. Никого не нашлось — честный ответ без выдумок; пустой запрос не проходит.
    result = await client.callTool({ name: 'find_providers', arguments: { query: 'нотариус с печатью', lang: 'ru' } });
    assert.ok(!result.isError);
    assert.deepEqual(result.structuredContent.providers, []);
    assert.match(result.content[0].text, /Nobody matches/);
    const short = await client.callTool({ name: 'find_providers', arguments: { query: 'x', lang: 'ru' } }).catch(() => ({ isError: true }));
    assert.equal(short.isError, true, 'слишком короткий запрос отклоняется');

    // 8. Потолок звонков: после лимита — ошибка с просьбой подождать, не выдача.
    providers.resetCap();
    let denied = null;
    for (let i = 0; i < 160 && !denied; i += 1) {
      const r = await providers.search('установить мдф дверь', 'ru', 1);
      if (r.busy) denied = i;
    }
    assert.equal(denied, 60, 'ровно 60 звонков за окно');
    result = await client.callTool({ name: 'find_providers', arguments: { query: 'установить мдф дверь', lang: 'ru' } });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /Too many searches/);
  } finally {
    await client.close().catch(() => {});
    server.close();
  }
  console.log('mcp providers tests passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
