require('dotenv').config();

const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const apiRoutes = require('./routes/api.routes');
const publicRoutes = require('./routes/public.routes');
const orderController = require('./controllers/order.controller');
const reviewController = require('./controllers/review.controller');
const masterController = require('./controllers/master.controller');
const telegramService = require('./services/telegram.service');
const { normalizeLang, translate } = require('./config/i18n');
const asyncHandler = require('./middleware/asyncHandler');
const pool = require('./config/db');
const adminAuth = require('./config/adminAuth');
const googleTag = require('./config/googleTag');
const metaPixel = require('./config/metaPixel');

const app = express();

// За прокси Railway; без этого req.ip/req.secure не отражают реального клиента —
// важно для рейт-лимита логина в админку и для secure-флага её cookie.
app.set('trust proxy', 1);
app.disable('x-powered-by'); // не палим стек (Express) в заголовке ответа

// Базовые security-заголовки (без полноценного helmet — лишняя зависимость ради
// нескольких строк). Полноценный Content-Security-Policy сюда не ставим: сайт держится
// на инлайновых <script> на каждой странице + Tailwind CDN + Google Fonts/FontAwesome
// CDN — жёсткий CSP либо ничего не даст (пришлось бы разрешить unsafe-inline везде),
// либо потребует отдельного рефакторинга фронтенда. HSTS не выставляем — обычно уже
// на уровне Cloudflare перед Railway, дублирование в коде рискует разъехаться с ним.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());
app.use(cookieParser());
app.use('/manager', require('./routes/managerPortal.routes'));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use((req, res, next) => {
  req.lang = normalizeLang(req.cookies.lang);
  res.locals.lang = req.lang;
  res.locals.currentPath = req.originalUrl;
  res.locals.t = translate(req.lang);
  // Только для подписи кнопки в шапке: «Кабинет» если устройство помнит вход
  // исполнителя, иначе «Работа». Наличие cookie — подсказка, не гарантия (протухший
  // токен самоисправится на /master).
  res.locals.isRememberedProvider = Boolean(req.cookies.master_session);
  // Google Analytics только на открытых страницах; на остальных идентификатор пуст.
  res.locals.googleTagId = googleTag.idFor(req.path);
  // Пиксель Meta — на тех же страницах.
  res.locals.metaPixel = metaPixel.tagFor(req.path);
  next();
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/lang/:code', require('./controllers/language.controller').change);

app.use('/', require('./routes/crmPublic.routes'));
// Анкеты от SMS-бота владельца: API /api/outreach/* и страница /c/<token> (docs/outreach-bot-drafts.md).
app.use('/', require('./routes/outreachDraft.routes'));
app.use('/', publicRoutes);
app.use('/:locale(ru|en)', publicRoutes);

app.get('/order/:token', asyncHandler(orderController.show));
app.get('/o/:ownerToken', asyncHandler(orderController.showByOwnerToken));
app.get('/my-orders', asyncHandler(orderController.myOrders));

app.get('/master', asyncHandler(masterController.statusPage));
app.get('/master/logout', asyncHandler(masterController.logout));
app.post('/master/logout', asyncHandler(masterController.logout));
app.use('/master/:token', asyncHandler(require('./services/masterSession.service').requireSession));
app.get('/master/:token/lang/:code', asyncHandler(masterController.switchLanguage));
app.get('/master/:token/topups/:id/:format(pdf)', asyncHandler(require('./controllers/topup.controller').show));
app.get('/master/:token/topups/:id', asyncHandler(require('./controllers/topup.controller').show));
app.get('/master/:token', asyncHandler(masterController.statusPage));

app.get('/review/:ownerToken', asyncHandler(reviewController.showInvite));

// Ссылка «Stop» из SMS о заявке: отказ без входа (leadStop.service). Не /s/ — там страницы задач.
const leadStopController = require('./controllers/leadStop.controller');
app.get('/stop/:code', asyncHandler(leadStopController.show));
app.post('/stop/:code', asyncHandler(leadStopController.stop));

app.use('/api', apiRoutes);

// API заявок для ИИ-ассистентов и его описание для моделей (docs/ai-agent-api.md).
const rfqController = require('./controllers/rfq.controller');
app.post('/v1/rfq/create', asyncHandler(rfqController.create));
app.post('/v1/rfq/:rfq_id/verify', asyncHandler(rfqController.verify));
app.get('/openapi.json', asyncHandler(rfqController.openapi));
app.get('/llms.txt', asyncHandler(rfqController.llmsTxt));
// MCP-сервер для ИИ-ассистентов: плагин ChatGPT, коннектор Claude (docs/ai-agent-api.md, раздел 10).
const mcpController = require('./controllers/mcp.controller');
app.post('/mcp', asyncHandler(mcpController.handle));
app.get('/mcp', mcpController.notAllowed);
app.delete('/mcp', mcpController.notAllowed);

// Fail closed: без обеих переменных окружения /admin/* должен быть недоступен,
// а не молча пускать всех без пароля — прецедент именно такой дыры уже был
// с TELEGRAM_WEBHOOK_SECRET (см. HANDOFF.md), не повторяем для того, что двигает деньги.
if (adminAuth.isConfigured()) {
  app.use('/admin', require('./routes/admin.routes'));
} else {
  console.error('ADMIN_PASSWORD/ADMIN_SESSION_SECRET не заданы — /admin отключён (503)');
  app.use('/admin', (req, res) => res.status(503).send('Admin dashboard not configured'));
}

app.use((err, req, res, next) => {
  if (err && (err.name === 'MulterError' || err.message === 'Unsupported file type')) {
    return res.status(400).json({ success: false, message: err.message });
  }
  if (err && err.type === 'entity.parse.failed' && req.path === '/mcp') {
    return res.status(400).json({ jsonrpc: '2.0', error: { code: -32700, message: 'Parse error: the request body is not valid JSON.' }, id: null });
  }
  if (err && err.type === 'entity.parse.failed' && req.path.startsWith('/api/outreach/')) {
    return res.status(400).json({ error: 'invalid_request', message: 'The request body is not valid JSON.' });
  }
  if (err && err.type === 'entity.parse.failed' && req.path.startsWith('/v1/')) {
    return res.status(400).json({ success: false, error: 'invalid_request', message: 'The request body is not valid JSON.' });
  }
  console.error('Unhandled request error:', err);
  if (req.path === '/mcp') {
    return res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null });
  }
  if (req.path.startsWith('/api') || req.path.startsWith('/v1/')) {
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
  return res.status(500).send('Internal server error');
});

const PORT = process.env.PORT || 3000;

async function runMigrations() {
  if (process.env.SKIP_DB_MIGRATIONS) return;
  // business_orders/business_masters (schema.sql) SELECT * FROM orders/masters, so their
  // view rule locks in every column's type — including orders.token, which schema.sql
  // narrows from UUID to VARCHAR(20) on every boot. Once the views exist (after the first
  // successful migration), that ALTER fails with "cannot alter type of a column used by
  // a view or rule" on every later boot. Drop them first (CASCADE takes the views built on
  // top of them); schema.sql recreates all five at the end of the same run either way.
  await pool.query('DROP VIEW IF EXISTS business_orders, business_masters CASCADE');
  const schema = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8');
  await pool.query(schema);
  // Триггеры/функции, которые не тянет pg-mem (dev-server сюда не заходит). Идемпотентны.
  const pgOnly = fs.readFileSync(path.join(__dirname, '..', 'schema.postgres.sql'), 'utf8');
  await pool.query(pgOnly);
  console.log('Database schema is up to date');
}

runMigrations()
  .then(() => {
    require('./services/listing.service').ensureDemo().catch(err => console.error('company demo:', err.message));
    require('./services/listing.service').ensureSeed().then(r => console.log('company listings seed:', JSON.stringify(r))).catch(err => console.error('company listings seed:', err.message));
    app.listen(PORT, () => {
      console.log(`Xtender server running on port ${PORT}`);
    });
    telegramService.setWebhook().catch((err) => {
      console.error('Failed to (re)register Telegram webhook on startup:', err.message);
    });
    // Описания исполнителей без перевода (старые профили, сбои) — через минуту и раз в час.
    require('./services/descriptionTranslation.service').start();
    // Заголовки объявлений частных мастеров на ka/ru/en — через полторы минуты и раз в час.
    require('./services/titleTranslation.service').start();
    // Открытые заявки без перевода (сбой OpenRouter, правка заказчиком) — через минуту и каждые 10 минут.
    require('./services/orderTranslation.service').start();
    // Посещаемость: удаление записей старше 400 дней раз в сутки.
    require('./services/siteAnalytics.service').start();
    // Лента посетителей в Telegram: «Итог дня» в 21:00 по Тбилиси (если заданы LIVE_FEED_BOT_TOKEN и LIVE_FEED_CHAT_ID).
    require('./services/liveFeed.service').start();
    // Цепочка отпечатков журнала согласий — каждые 5 минут; отпечаток дня в Telegram модератора — раз в сутки.
    require('./services/consentChain.service').start();
    // Неподтверждённые за 14 дней анкеты от бота стираются — через минуту и раз в час.
    require('./services/providerDraft.service').start();
    // Просьба об отзыве через 2 дня после обращения к компании — через 2 минуты и раз в час (если включена в админке).
    require('./services/reviewRequest.service').start();
    // Шесть направлений для анкет от бота — один раз (отметка в app_settings).
    require('./services/outreachServicesSeed').run().catch((err) => console.error('[services] seed failed:', err.message));
  })
  .catch((err) => {
    console.error('Failed to run database migrations:', err);
    process.exit(1);
  });
