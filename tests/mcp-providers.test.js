// Инструмент find_providers в MCP (2026-12-13): ассистент получает исполнителей с контактами целиком — телефон, WhatsApp, ссылка
// на профиль и на отзыв. Частнику при выдаче пишется отметка «обращение», ссылка на отзыв признаётся профилем (cookie xv);
// подключённый к xtender исполнитель в платном режиме без номера; потолок звонков; пустой запрос — честное «никого».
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

    // 1. Частный мастер: телефон, WhatsApp, профиль и ссылка на отзыв с кодом посетителя.
    let result = await client.callTool({ name: 'find_providers', arguments: { query: 'установить мдф дверь', lang: 'ru' } });
    assert.ok(!result.isError, JSON.stringify(result.content));
    const list = result.structuredContent.providers;
    assert.equal(list.length, 1);
    const p = list[0];
    assert.equal(p.kind, 'private');
    assert.equal(p.contacts.phone, '+995 599 11 12 22');
    assert.equal(p.contacts.whatsapp, 'https://wa.me/995599111222');
    assert.ok(p.profile.endsWith('/khelosani/aaaaaaaaaa') || p.profile.includes('/khelosani/aaaaaaaaaa'), p.profile);
    const v = /[?&]v=([a-f0-9]{32})#review$/.exec(p.reviewLink);
    assert.ok(v, 'ссылка на отзыв несёт код посетителя: ' + p.reviewLink);
    const text = result.content[0].text;
    assert.ok(text.includes('+995 599 11 12 22') && text.includes('https://wa.me/995599111222') && text.includes(p.profile), 'тот же ответ текстом для модели');

    // 2. Отметка «обращение» записана с этим кодом.
    const ev = (await pool.query("SELECT kind, visitor FROM khelosani_events WHERE master_id = 'aaaaaaaaaa'")).rows;
    assert.deepEqual(ev.map(r => [r.kind, r.visitor]), [['contact', v[1]]]);

    // 3. Профиль по ссылке с кодом признаёт его своим (cookie xv); чужой код — нет.
    const open = await fetch(p.profile.replace(/^https?:\/\/[^/]+/, base) + '?v=' + v[1], { redirect: 'manual' });
    assert.equal(open.status, 200);
    assert.match(open.headers.get('set-cookie') || '', new RegExp('xv=' + v[1]));
    const stranger = await fetch(p.profile.replace(/^https?:\/\/[^/]+/, base) + '?v=' + 'b'.repeat(32), { redirect: 'manual' });
    assert.ok(!/xv=/.test(stranger.headers.get('set-cookie') || ''), 'код, которого не выдавали, не принимаем');

    // 4. Никого не нашлось — честный ответ без выдумок; пустой запрос не проходит.
    result = await client.callTool({ name: 'find_providers', arguments: { query: 'нотариус с печатью', lang: 'ru' } });
    assert.ok(!result.isError);
    assert.deepEqual(result.structuredContent.providers, []);
    assert.match(result.content[0].text, /Nobody matches/);
    const short = await client.callTool({ name: 'find_providers', arguments: { query: 'x', lang: 'ru' } }).catch(() => ({ isError: true }));
    assert.equal(short.isError, true, 'слишком короткий запрос отклоняется');

    // 5. Потолок звонков: после лимита — ошибка с просьбой подождать, не выдача.
    providers.resetCap();
    let denied = null;
    for (let i = 0; i < 160 && !denied; i += 1) {
      const r = await providers.search('установить мдф дверь', 'ru', 1);
      if (r.busy) denied = i;
    }
    assert.equal(denied, 150, 'ровно 150 звонков за окно');
    result = await client.callTool({ name: 'find_providers', arguments: { query: 'установить мдф дверь', lang: 'ru' } });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /Too many searches/);
  } finally {
    await client.close().catch(() => {});
    server.close();
  }
  console.log('mcp providers tests passed');
})().catch((error) => { console.error(error); process.exitCode = 1; });
