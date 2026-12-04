// Отзывы о мастерах каталога (services/masterReview.service.js, владелец 2026-12-04: «кнопку оставить отзыв или
// звёздочки»): только с подтверждённым номером и только у того, кто открыл номер этого мастера; один отзыв с номера;
// на сайте — после «Опубликовать» модератора; средняя и число — для карточек.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool);
const told = [];
stub('../src/services/telegram.service', { notifyModeratorText: async (text, kb) => { told.push([text, kb]); } });

(async () => {
  const r = require('../src/services/masterReview.service');
  const V = 'a'.repeat(32), P = '+995599000111';
  assert.equal(r.refOf('8db87c69ba'), 'k8db87c69ba'); assert.equal(r.refOf('m25'), 'm25');
  assert.deepEqual(await r.save('8db87c69ba', 'Гиорги', { phone: P, visitor: V, rating: 9 }), { error: 'invalid' });
  assert.deepEqual(await r.save('8db87c69ba', 'Гиорги', { visitor: V, rating: 5 }), { error: 'phone' }, 'без кода — окно кода');
  assert.deepEqual(await r.save('8db87c69ba', 'Гиорги', { phone: P, visitor: V, rating: 5 }), { error: 'no_contact' }, 'номер не открывал — нельзя');
  await pool.query("INSERT INTO khelosani_events (master_id, kind, visitor) VALUES ('8db87c69ba', 'contact', $1)", [V]);
  assert.deepEqual(await r.save('8db87c69ba', 'Гиорги', { phone: P, visitor: V, rating: 5, comment: 'звоните 599 12 34 56' }), { error: 'phone_in_text' });
  assert.deepEqual(await r.save('8db87c69ba', 'Гиорги', { phone: P, visitor: V, rating: 5, comment: 'Пришёл вовремя', lang: 'ru' }), { ok: true });
  assert.deepEqual(await r.save('8db87c69ba', 'Гиорги', { phone: P, visitor: V, rating: 4 }), { error: 'already' }, 'один отзыв с номера');
  assert.ok(told[0][0].includes('5/5') && told[0][1].inline_keyboard[0][0].callback_data.startsWith('kr:ok:'));
  assert.deepEqual(await r.list('k8db87c69ba'), [], 'до проверки не показываем');

  // Исполнитель xtender: право — открытый номер с этого телефона (catalog_contact_access).
  const id = (await pool.query("INSERT INTO masters (name, phone, is_active) VALUES ('Niko', '+995599000222', true) RETURNING id")).rows[0].id;
  assert.deepEqual(await r.save('m' + id, 'Niko', { phone: P, rating: 3 }), { error: 'no_contact' });
  await pool.query('INSERT INTO catalog_contact_access (master_id, caller_phone) VALUES ($1, $2)', [id, P]);
  assert.deepEqual(await r.save('m' + id, 'Niko', { phone: P, rating: 3 }), { ok: true });

  const first = told[0][1].inline_keyboard[0][0].callback_data.split(':')[2];
  assert.equal(await r.moderate(first, 'ok'), 'approved');
  assert.equal(await r.moderate('x', 'ok'), null);
  assert.equal((await r.list('k8db87c69ba'))[0].comment, 'Пришёл вовремя');
  await r.load(true);
  assert.deepEqual(r.statOf('k8db87c69ba'), { avg: 5, n: 1 });
  assert.equal(r.statOf('m' + id), null, 'не опубликован — на карточке не считается');
  console.log('master review ok');
})().catch(err => { console.error(err); process.exit(1); });
