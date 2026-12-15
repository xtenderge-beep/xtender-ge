// Карточка, скрытая по просьбе владельца (HIDDEN_SLUGS в listing.service): 2026-12-14 — Davitiani. Остальные карточки на месте.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
pool.withTransaction = async fn => fn(pool);
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
stub('../src/services/sms.service', { sendOtp: async () => ({}), sendOrderNotification: async () => ({ ok: true }) });
stub('../src/services/translation.service', { translateOrder: async () => null, detectLang: () => 'ru', translateText: async () => null, translateProviderDescription: async () => null });
stub('../src/services/telegram.service', { notifyModeratorText: async () => {}, notifyModeratorNewMaster: async () => {}, notifyModerator: async () => {} });
process.env.DOMAIN = 'xtender.ge';
const listings = require('../src/services/listing.service');
(async () => {
  await listings.ensureSeed();
  const row = (await pool.query("SELECT slug, listed_at FROM outreach_prospects WHERE slug = 'davitiani'")).rows[0];
  assert.ok(row && row.listed_at, 'в базе запись Davitiani остаётся открытой — скрывает только код');
  for (const lang of ['ka', 'ru', 'en']) assert.equal(await listings.bySlug('davitiani', lang), null, `davitiani/${lang}: карточки быть не должно`);
  assert.ok(await listings.bySlug('gadazide-brm', 'ru'), 'остальные карточки на месте');
  assert.ok(!(await listings.slugsForPage('mushebi-tbilisi')).includes('davitiani'), 'в таблице «Компании и цены» его нет');
  console.log('company-hidden ok');
  process.exit(0);
})();
