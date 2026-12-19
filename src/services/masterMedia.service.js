// Фото мастера и примеры работ, как в профиле Яндекс Исполнителей (Артур 05.12: «те, кто подтвердит свою страницу, должны
// иметь возможность сами загрузить»). Страницу подтверждает тот, кто подтвердил кодом из SMS номер, указанный на этой
// карточке (тот же код, что для звонка: /api/catalog/otp/*, сессия catalogSession). Загруженное уходит модератору в
// Telegram (mm:ok / mm:hide) и появляется на сайте после «Опубликовать». Картинки хранятся в базе (master_media):
// диск контейнера на выкладке очищается. Телефон в подписи не пропускаем.
const crypto = require('crypto');
const pool = require('../config/db');

const KINDS = ['photo', 'work'];
const MAX_WORKS = 12;
const MAX_BYTES = 2.5 * 1024 * 1024;
const MIME = [['image/jpeg', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff], ['image/png', b => b.slice(0, 4).toString('hex') === '89504e47'],
  ['image/webp', b => b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP']];

let byRef = new Map(), at = 0;
// Опубликованное по мастерам: { photo: адрес | null, works: [{ id, photo, caption, price }] }.
async function load(force = false) {
  if (!force && Date.now() - at < 5 * 60 * 1000) return byRef;
  try {
    const next = new Map();
    for (const r of (await pool.query("SELECT id, master_ref, kind, key, mime, caption, price FROM master_media WHERE status = 'approved' ORDER BY id DESC")).rows) {
      if (!next.has(r.master_ref)) next.set(r.master_ref, { photo: null, works: [] });
      const x = next.get(r.master_ref), url = urlOf(r);
      if (r.kind === 'photo') { if (!x.photo) x.photo = url; } else x.works.push({ id: r.id, photo: url, caption: r.caption, price: r.price });
    }
    byRef = next; at = Date.now();
  } catch (_) { /* нет таблицы в тестовой базе */ }
  return byRef;
}
const of = ref => byRef.get(ref) || null;
const urlOf = r => `/media/${r.id}-${r.key}.${r.mime === 'image/png' ? 'png' : r.mime === 'image/webp' ? 'webp' : 'jpg'}`;

// Владелец страницы — номер подтверждённой сессии совпадает с номером карточки (последние 9 цифр).
const isOwner = (sessionPhone, cardPhone) => Boolean(sessionPhone && cardPhone) && String(sessionPhone).replace(/\D/g, '').slice(-9) === String(cardPhone).replace(/\D/g, '').slice(-9);

async function mine(ref) {
  return (await pool.query("SELECT id, kind, key, mime, caption, price, status FROM master_media WHERE master_ref = $1 AND status IN ('pending', 'approved') ORDER BY id DESC", [ref])).rows
    .map(r => ({ id: r.id, kind: r.kind, url: urlOf(r), caption: r.caption, price: r.price, status: r.status }));
}

async function add(ref, name, cardPath, { kind, file, caption = '', price = null } = {}) {
  if (!KINDS.includes(kind)) return { error: 'kind' };
  const buf = file && file.buffer;
  if (!buf || !buf.length || buf.length > MAX_BYTES) return { error: 'file' };
  const mime = (MIME.find(([, test]) => test(buf)) || [])[0];
  if (!mime) return { error: 'file' };
  const text = String(caption || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (require('../config/phoneInText').hasPhone(text)) return { error: 'phone_in_text' };
  const cost = Number(price);
  const p = Number.isInteger(cost) && cost >= 1 && cost < 1000000 ? cost : null;
  if (kind === 'work') {
    const n = (await pool.query("SELECT COUNT(*)::int AS n FROM master_media WHERE master_ref = $1 AND kind = 'work' AND status IN ('pending', 'approved')", [ref])).rows[0].n;
    if (n >= MAX_WORKS) return { error: 'limit' };
  }
  const key = crypto.randomBytes(8).toString('hex');
  const row = (await pool.query('INSERT INTO master_media (master_ref, kind, mime, data, key, caption, price) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, key, mime',
    [ref, kind, mime, buf, key, kind === 'work' ? text : '', kind === 'work' ? p : null])).rows[0];
  try {
    const base = 'https://' + (process.env.DOMAIN || 'xtender.ge');
    await require('./telegram.service').notifyModeratorPhoto(base + urlOf(row),
      `${kind === 'photo' ? '🖼 Фото мастера' : '🛠 Пример работы'}: ${name} (${base}${cardPath})${text ? '\n' + text : ''}${p ? '\nЦена: ' + p + ' ₾' : ''}`,
      { inline_keyboard: [[{ text: '✅ Опубликовать', callback_data: 'mm:ok:' + row.id }, { text: '🚫 Скрыть', callback_data: 'mm:hide:' + row.id }]] });
  } catch (err) { console.error('masterMedia notify:', err.message); }
  return { ok: true, id: row.id };
}

// Мастер убирает своё (на проверке или опубликованное).
async function remove(ref, id) {
  if (!/^\d{1,9}$/.test(String(id))) return false;
  const n = (await pool.query("UPDATE master_media SET status = 'deleted' WHERE id = $1 AND master_ref = $2 AND status IN ('pending', 'approved')", [Number(id), ref])).rowCount;
  if (n) await load(true);
  return n > 0;
}

// Модератор: опубликовать (новое фото мастера заменяет прежнее) или скрыть.
async function moderate(id, action) {
  if (!/^\d{1,9}$/.test(String(id)) || !['ok', 'hide'].includes(action)) return null;
  const row = (await pool.query("SELECT id, master_ref, kind FROM master_media WHERE id = $1 AND status <> 'deleted'", [Number(id)])).rows[0];
  if (!row) return null;
  const status = action === 'ok' ? 'approved' : 'hidden';
  if (status === 'approved' && row.kind === 'photo') await pool.query("UPDATE master_media SET status = 'replaced' WHERE master_ref = $1 AND kind = 'photo' AND status = 'approved' AND id <> $2", [row.master_ref, row.id]);
  await pool.query('UPDATE master_media SET status = $2, moderated_at = NOW() WHERE id = $1', [row.id, status]);
  await load(true);
  try { require('./khelosnebi.service').reset(); } catch (_) { /* нет */ }
  return status;
}

// Картинка по адресу /media/<id>-<key>.<ext>: опубликованная или на проверке (ключ знают модератор и владелец).
async function file(id, key) {
  if (!/^\d{1,9}$/.test(String(id)) || !/^[a-f0-9]{16}$/.test(String(key))) return null;
  const r = (await pool.query("SELECT mime, data, status FROM master_media WHERE id = $1 AND key = $2 AND status IN ('pending', 'approved')", [Number(id), key])).rows[0];
  return r ? { mime: r.mime, data: Buffer.isBuffer(r.data) ? r.data : Buffer.from(r.data), approved: r.status === 'approved' } : null;
}

module.exports = { load, of, isOwner, mine, add, remove, moderate, file, MAX_WORKS, MAX_BYTES, MIME };
