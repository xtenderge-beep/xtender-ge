// Сбой модельного подбора (2026-12-15): посетитель не видит блок «Подбор моделью недоступен» — ответ пустой (204), страница убирает заглушку.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
pool.withTransaction = async fn => fn(pool);
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/sms.service', { sendOtp: async () => ({}), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/translation.service', { translateOrder: async () => null, detectLang: () => 'ru', translateText: async () => null, translateProviderDescription: async () => null });
stub('../src/services/telegram.service', { notifyModeratorText: async () => {}, notifyModeratorNewMaster: async () => {}, notifyModerator: async () => {}, sendToChat: async () => {}, updateMessage: async () => {} });
process.env.DOMAIN = 'xtender.ge';
const rankSvc = require('../src/services/rank.service');
let answer = { failed: true, items: [], reason: 'x' };
rankSvc.rank = async () => answer;
(async () => {
  const express = require('express'), app = express();
  app.set('view engine', 'ejs'); app.set('views', path.join(__dirname, '../src/views')); app.use(express.json()); app.use(require('cookie-parser')());
  app.use((req, res, next) => { const i18n = require('../src/config/i18n'); req.lang = 'ru'; res.locals.lang = 'ru'; res.locals.t = i18n.translate('ru'); res.locals.currentPath = req.path; next(); });
  app.use('/:locale(ru|en)', require('../src/routes/public.routes'));
  const server = app.listen(0), base = `http://127.0.0.1:${server.address().port}`;
  try {
    let r = await fetch(base + '/ru/search/rank?q=' + encodeURIComponent('сантехник'));
    assert.equal(r.status, 204); assert.equal(await r.text(), '', 'при сбое модели — пустой ответ');
    answer = { failed: false, items: [], tier: null };
    r = await fetch(base + '/ru/search/rank?q=' + encodeURIComponent('сантехник'));
    assert.equal(r.status, 200, 'без сбоя блок рисуется как раньше');
  } finally { server.close(); }
  console.log('search-rank-fail ok'); setTimeout(() => process.exit(0), 50);
})();
