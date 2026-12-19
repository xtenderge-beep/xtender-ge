// Правка страницы компании модератором (Артур 19.12): описание, цены, часы, районы, услуги — в админке; фото и логотип —
// в админке или кнопкой под присланным в бот фото. Картинки лежат в базе: диск контейнера на выкладке очищается.
// Правленую карточку (edited_at) автоматические дописывания и повторная загрузка не трогают.
const crypto = require('crypto');
const pool = require('../config/db');
const { MIME, MAX_BYTES } = require('./masterMedia.service');

const MAX_PHOTOS = 12;
const MAX_ABOUT = 2000;
const LANGS = ['ka', 'ru', 'en'];
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const json = (value, fallback) => {
  if (value && typeof value === 'object') return value;
  try { return JSON.parse(value) ?? fallback; } catch (_) { return fallback; }
};
const list = value => [].concat(value ?? []);
const isId = value => /^[1-9]\d{0,8}$/.test(String(value));
// Отмеченное в форме в прежнем порядке, новое — в конец: первая услуга задаёт заголовок и крошки страницы.
const inOrder = (before, chosen) => [...before.filter(code => chosen.includes(code)), ...chosen.filter(code => !before.includes(code))];

// Картинки всех компаний: { prospectId → { logo, photos } }. Нужны спискам и карточкам; сбрасывается при изменении.
let cache = null, cachedAt = 0;
const urlOf = r => `/company-media/${r.id}-${r.key}.${EXT[r.mime] || 'jpg'}`;
async function media() {
  if (cache && Date.now() - cachedAt < 5 * 60 * 1000) return cache;
  const next = new Map();
  try {
    for (const r of (await pool.query('SELECT id, prospect_id, kind, mime, key FROM listing_media ORDER BY id')).rows) {
      if (!next.has(r.prospect_id)) next.set(r.prospect_id, { logo: null, photos: [] });
      const item = { id: r.id, src: urlOf(r) };
      // Размер логотипа на странице задаёт .pp-logo, картинка вписывается в квадрат.
      if (r.kind === 'logo') next.get(r.prospect_id).logo = { ...item, w: 96, h: 96 };
      else next.get(r.prospect_id).photos.push(item);
    }
    cache = next; cachedAt = Date.now();
  } catch (_) { return cache || next; } // в тестовой базе без таблицы картинок нет
  return cache;
}

async function file(id, key) {
  return (await pool.query('SELECT mime, data FROM listing_media WHERE id = $1 AND key = $2', [Number(id), String(key)])).rows[0] || null;
}

const get = async id => (isId(id) ? (await pool.query('SELECT * FROM outreach_prospects WHERE id = $1 AND removed_at IS NULL', [Number(id)])).rows[0] || null : null);

// kind 'logo' заменяет прежний логотип, 'photo' добавляет к фото; source — номер файла в Telegram, чтобы повторное нажатие не
// дублировало картинку. Ошибки: kind, file, limit, duplicate, not_found.
async function addMedia(prospectId, kind, buffer, source = null) {
  if (!['logo', 'photo'].includes(kind)) return { error: 'kind' };
  if (!buffer || !buffer.length || buffer.length > MAX_BYTES) return { error: 'file' };
  const mime = (MIME.find(([, test]) => test(buffer)) || [])[0];
  if (!mime) return { error: 'file' };
  const row = await get(prospectId);
  if (!row) return { error: 'not_found' };
  if (source && (await pool.query('SELECT 1 AS x FROM listing_media WHERE prospect_id = $1 AND kind = $2 AND source = $3', [row.id, kind, String(source)])).rows.length) return { error: 'duplicate' };
  if (kind === 'photo' && (await pool.query("SELECT COUNT(*)::int AS n FROM listing_media WHERE prospect_id = $1 AND kind = 'photo'", [row.id])).rows[0].n >= MAX_PHOTOS) return { error: 'limit' };
  const { rows } = await pool.query('INSERT INTO listing_media (prospect_id, kind, mime, data, key, source) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
    [row.id, kind, mime, buffer, crypto.randomBytes(8).toString('hex'), source && String(source).slice(0, 64)]);
  if (kind === 'logo') await pool.query("DELETE FROM listing_media WHERE prospect_id = $1 AND kind = 'logo' AND id <> $2", [row.id, rows[0].id]);
  cache = null;
  return { id: rows[0].id, company: row };
}

// Убирает картинку; prospectId (если задан) не даёт убрать чужую. Возвращает id компании или null.
async function removeMedia(id, prospectId = null) {
  if (!isId(id)) return null;
  const found = (await pool.query('SELECT prospect_id FROM listing_media WHERE id = $1', [Number(id)])).rows[0];
  if (!found || (prospectId && found.prospect_id !== Number(prospectId))) return null;
  await pool.query('DELETE FROM listing_media WHERE id = $1', [Number(id)]);
  cache = null;
  return found.prospect_id;
}

// Что стоит в полях описания: своё, а пока своего нет — то, что уже на странице из профиля, чтобы его можно было поправить.
function shownAbout(row) {
  const own = json(row.about, {}), { profileOf } = require('../config/company-profiles');
  const mine = LANGS.some(l => own[l]);
  return Object.fromEntries(LANGS.map(l => [l, mine ? own[l] || '' : ((profileOf(row.slug, l) || {}).about || []).join('\n').trim()]));
}

// Изменённый язык переводится в остальные; ничего не меняли — заполняются только пустые. Не вышло — остаётся как вписано.
async function translated(about, before) {
  const changed = LANGS.filter(l => about[l] && about[l] !== before[l]);
  const source = changed[0] || LANGS.find(l => about[l]);
  const targets = LANGS.filter(l => (changed.length ? !changed.includes(l) : !about[l]));
  if (!source || !targets.length) return { about, failed: false };
  const result = await require('./translation.service').translateProviderDescription(about[source], source);
  if (!result) return { about, failed: true };
  const next = { ...about };
  for (const l of targets) if (result.translations[l]) next[l] = result.translations[l].slice(0, MAX_ABOUT);
  return { about: next, failed: false };
}

// Что вписано в форме /admin/companies/:id, поверх того, что уже есть в карточке (транспорт, опыт и прочее, чего в форме
// нет, остаётся).
function fromForm(row, body) {
  const about = Object.fromEntries(LANGS.map(l => [l, String(body['about_' + l] || '').replace(/\r\n/g, '\n').trim().slice(0, MAX_ABOUT)]));
  const facts = { ...json(row.facts, {}) };
  facts.prices = list(body.price_item).map((item, i) => ({ item, exact: list(body.price_exact)[i], from: list(body.price_from)[i], to: list(body.price_to)[i] })).filter(p => p.item);
  if (body.hours_mode === 'always') facts.hours = 'always';
  else if (body.hours_mode === 'days') facts.hours = list(body.hours_d).map((d, i) => ({ d, f: list(body.hours_f)[i], t: list(body.hours_t)[i] })).filter(h => h.d && h.f && h.t);
  else delete facts.hours;
  facts.areas = inOrder(facts.areas || [], list(body.areas));
  facts.extras = inOrder(facts.extras || [], list(body.extras));
  facts.channels = list(body.channels);
  return { about, facts, services: list(body.services), name: String(body.display_name || '').replace(/\s+/g, ' ').trim().slice(0, 120), typedPhone: String(body.phone || '').trim() };
}

// Сохранение формы. Ошибки: not_found, phone, phone_taken, phone_in_text (с вписанным в draft, чтобы не набирать заново).
async function save(id, body = {}) {
  const row = await get(id);
  if (!row) return { error: 'not_found' };
  const draft = fromForm(row, body);
  let { about } = draft;
  // Номер открывается посетителю только после SMS — в описании его быть не должно.
  if (LANGS.some(l => require('../config/phoneInText').hasPhone(about[l]))) return { error: 'phone_in_text', draft };

  let phone = row.phone;
  if (draft.typedPhone && draft.typedPhone !== row.phone) {
    [phone] = require('./prospect.service').phones(draft.typedPhone);
    if (!phone) return { error: 'phone', draft };
    if ((await pool.query('SELECT 1 AS x FROM outreach_prospects WHERE phone = $1 AND id <> $2', [phone, row.id])).rows.length) return { error: 'phone_taken', draft };
  }

  const known = new Set((await require('./providerDraft.service').services()).map(s => s.code));
  // Чего в форме нет (выключенный раздел), остаётся как было.
  const before = json(row.services, []);
  const services = [...new Set(inOrder(before, [...draft.services.filter(code => known.has(code)), ...before.filter(code => !known.has(code))]))];
  let failed = false;
  if (body.translate) ({ about, failed } = await translated(about, shownAbout(row)));

  // «Проверено» на странице — сегодняшний день по Тбилиси: данные сверены с компанией.
  const today = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
  await pool.query(`UPDATE outreach_prospects SET display_name = $2, phone = $3, facts = $4::jsonb, services = $5::jsonb, about = $6::jsonb,
    facts_checked = $7, edited_at = NOW(), updated_at = NOW() WHERE id = $1`,
  [row.id, draft.name || null, phone, JSON.stringify(require('./listing.service').cleanFacts(draft.facts)), JSON.stringify(services), JSON.stringify(about), today]);
  return { ok: true, translationFailed: failed };
}

// Кто подключился в бот: им можно писать. Владельцы, подтвердившие только по SMS, чата не имеют.
async function connected() {
  return (await pool.query(`SELECT o.id, o.person, o.lang, o.phone, o.verified, o.wants_leads, o.created_at, o.updated_at, p.id AS prospect_id, p.slug,
    COALESCE(p.display_name, p.name) AS company, p.owner_confirmed_at FROM listing_owners o JOIN outreach_prospects p ON p.id = o.prospect_id
    WHERE o.chat_id <> '' ORDER BY o.updated_at DESC LIMIT 500`)).rows;
}

async function search(q) {
  const text = String(q || '').replace(/[%_\\]/g, '').trim().slice(0, 100);
  if (!text) return [];
  // Номер набирают с пробелами: ищем по одним цифрам.
  const digits = text.replace(/\D/g, ''), phone = digits.length >= 5 && /^[\d\s()+-]+$/.test(text) ? digits : text;
  return (await pool.query(`SELECT id, slug, phone, listed_at, COALESCE(display_name, name) AS company FROM outreach_prospects
    WHERE removed_at IS NULL AND (name ILIKE $1 OR display_name ILIKE $1 OR slug ILIKE $1 OR phone LIKE $2) ORDER BY id LIMIT 50`, ['%' + text + '%', '%' + phone + '%'])).rows;
}

module.exports = { shownAbout, media, file, get, addMedia, removeMedia, save, connected, search, MAX_BYTES, MAX_PHOTOS };
