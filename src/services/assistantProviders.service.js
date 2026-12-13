// Поиск исполнителей для ИИ-ассистентов (инструмент find_providers в MCP, плагин ChatGPT): те же люди, что в поиске на
// сайте (find.service), и по каждому — всё, что мы о нём знаем, и контакты целиком. Модель сама выбирает, кого рекомендовать.
// Владелец разрешил 2026-12-13 («пусть даёт полностью контакты», «столько данных, сколько есть»).
//
// Учёт (таблицы assistant_events и assistant_links, страница /admin/assistant):
//  • search — вызов инструмента (сколько нашлось); shown — исполнитель показан в ответе;
//  • click — человек нажал «позвонить» или «WhatsApp» (Viber, Telegram) на нашей ссылке /to/<код>. Номер в тексте ответа
//    виден, но кнопки ведут через наш сервер: так считаем нажатия. Руками переписанный номер не видим.
// Запись «обращение» у частника (khelosani_events) и запись в listing_clicks у компании пишутся только при нажатии, а не при
// показе: по ней потом открывается отзыв (masterReview: отзыв — только после открытия номера).
// Исключение одно: подключённый к xtender исполнитель в платном режиме — его номер открывают на сайте с оплатой открытия,
// поэтому для него только ссылка на профиль.
const crypto = require('crypto');
const pool = require('../config/db');
const find = require('./find.service');
const khelosnebi = require('./khelosnebi.service');
const listings = require('./listing.service');
const catalogContacts = require('../config/catalogContacts');
const { getBaseUrl } = require('../config/url');

const MAX = 20, DEFAULT = 15;
// Общий потолок на всех: плагин приходит с немногих адресов OpenAI, поэтому считаем звонки, а не людей. 60 вызовов по 15–20
// человек за 10 минут — обычным разговорам с запасом, сборщику базы не хватит выкачать её быстро.
const CAP = { window: 10 * 60 * 1000, calls: 60 };
let hits = [];
function allowed() {
  const now = Date.now();
  hits = hits.filter(t => now - t < CAP.window);
  if (hits.length >= CAP.calls) return false;
  hits.push(now);
  return true;
}
const resetCap = () => { hits = []; };

const rand = n => crypto.randomBytes(n).toString('hex');
const abs = href => (/^https?:/.test(href) ? href : getBaseUrl() + href);
const withQuery = (href, q) => abs(href) + (href.includes('?') ? '&' : '?') + q;
const goLink = code => getBaseUrl() + '/to/' + code;
const digitsOf = s => String(s || '').replace(/\D/g, '');
const CARD_ID = /\/khelosani\/([a-f0-9]{10}|m\d{1,7})(?:[/?#]|$)/;

async function insertMany(table, cols, rows) {
  if (!rows.length) return;
  const params = [];
  const values = rows.map(r => '(' + r.map(v => { params.push(v); return '$' + params.length; }).join(',') + ')');
  await pool.query(`INSERT INTO ${table} (${cols.join(',')}) VALUES ${values.join(',')}`, params);
}

// Ссылка на исполнителя в учёте: k:<id> — частник, c:<slug> — компания справочника, m:<id> — подключённый к xtender.
function refOf(p) {
  if (p.kind === 'company') { const slug = (/\/company\/([^/?#]+)/.exec(p.href || '') || [])[1]; return slug ? 'c:' + slug : null; }
  if (p.kind === 'ad' && /^k[a-f0-9]{10}$/.test(p.ref || '')) return 'k:' + p.ref.slice(1);
  if (p.kind === 'xtender' && /^m\d+$/.test(p.ref || '')) return 'm:' + p.ref.slice(1);
  return null;
}

async function connectedRow(id) {
  const row = (await pool.query('SELECT phone, contact_channels, paid_mode, is_active, is_banned FROM masters WHERE id = $1', [Number(id)])).rows[0];
  return row && row.is_active && !row.is_banned && row.paid_mode !== true ? row : null;
}

// Что есть в карточке исполнителя: услуги с ценами, районы, опыт, языки, отзывы (до трёх последних), «отвечает на звонки».
async function details(p, lang) {
  const out = {};
  const id = (CARD_ID.exec(p.href || '') || [])[1];
  if (id) {
    try {
      const c = await khelosnebi.card(id, lang);
      if (c) {
        Object.assign(out, {
          city: c.city, categories: c.cats.map(x => x.name), services: c.titles.slice(0, 10).map(t => ({ text: t.text, from: t.from || null })),
          areas: c.areas, experience: c.years || null, languages: c.languages, about: String(c.about || '').slice(0, 400) || null,
          verifiedByUs: Boolean(c.checked), answeredCalls90d: c.reached || 0, photosOfWork: (c.works || []).length,
          latestReviews: (c.reviews.items || []).slice(0, 3).map(r => ({ rating: r.rating, comment: String(r.comment || '').slice(0, 200), date: r.date })),
        });
      }
    } catch (err) { console.error('assistant providers details:', err.message); }
  } else if (p.kind === 'company') {
    try {
      const slug = (/\/company\/([^/?#]+)/.exec(p.href || '') || [])[1];
      const prof = slug && require('../config/company-profiles').profileOf(slug, lang);
      if (prof) Object.assign(out, { about: String(prof.lead || '').slice(0, 300) || null, address: prof.address || null });
    } catch (err) { console.error('assistant providers company:', err.message); }
  }
  return out;
}

// Номер и каналы, которые можно предложить, — без записи «обращения» (она пишется при нажатии).
async function channelsOf(p, ref) {
  const [kind, id] = ref ? ref.split(':') : [];
  if (kind === 'k') {
    const phone = await khelosnebi.phoneOf(id);
    if (!phone) return null;
    return { phone, channels: ['call', ...(/^9955\d{8}$/.test(digitsOf(phone)) ? ['whatsapp'] : [])] };
  }
  if (kind === 'c') {
    const got = await listings.phoneOf(id);
    return got ? { phone: got.phone, channels: ['call', ...(p.canWa !== false ? ['whatsapp'] : [])] } : null;
  }
  if (kind === 'm') {
    const row = await connectedRow(id);
    if (!row) return null;
    const links = catalogContacts.links(row);
    return { phone: catalogContacts.formattedPhone(row.phone), channels: ['call', ...['whatsapp', 'viber', 'telegram'].filter(c => links[c])] };
  }
  return null;
}

async function search(query, lang, limit) {
  if (!allowed()) return { busy: true, items: [] };
  lang = ['ka', 'ru', 'en'].includes(lang) ? lang : 'en';
  const text = String(query || '').slice(0, 300);
  const found = await find.find(text, lang, { wide: true });
  const want = Math.min(Math.max(Number(limit) || DEFAULT, 1), MAX);
  const items = [], links = [], events = [];
  for (const p of found.people.slice(0, want)) {
    const ref = refOf(p);
    let offer = null;
    try { offer = await channelsOf(p, ref); } catch (err) { console.error('assistant providers contacts:', err.message); }
    const visitor = rand(16), name = String(p.name || '').slice(0, 100);
    const urls = {};
    for (const channel of offer ? offer.channels : []) { const code = rand(12); urls[channel] = goLink(code); links.push([code, ref, name, channel, visitor, lang]); }
    const detail = await details(p, lang);
    items.push({
      kind: p.kind === 'ad' ? 'private' : p.kind === 'company' ? 'company' : 'xtender', name: p.name, what: String(p.what || p.note || '').slice(0, 200), from: p.from || '',
      rating: p.avg ? { average: p.avg, reviews: p.n } : null, ...detail, profile: abs(p.href),
      contacts: offer ? { phone: offer.phone, call: urls.call || null, whatsapp: urls.whatsapp || null, viber: urls.viber || null, telegram: urls.telegram || null } : null,
      reviewLink: ref && ref.startsWith('k:') && offer ? withQuery(p.href, 'v=' + visitor) + '#review' : abs(p.href) + '#review',
    });
    if (ref) events.push(['shown', ref, name, lang]);
  }
  try {
    await pool.query('INSERT INTO assistant_events (kind, query, n, lang) VALUES ($1, $2, $3, $4)', ['search', text.slice(0, 200), items.length, lang]);
    await insertMany('assistant_events', ['kind', 'ref', 'name', 'lang'], events);
    await insertMany('assistant_links', ['code', 'ref', 'name', 'channel', 'visitor', 'lang'], links);
    if (Math.random() < 0.02) pool.query("DELETE FROM assistant_links WHERE created_at < NOW() - INTERVAL '90 days'").catch(() => {});
  } catch (err) {
    // Учёт не записался — ссылки были бы мёртвыми: оставляем номера текстом, кнопки убираем.
    console.error('assistant providers log:', err.message);
    for (const it of items) if (it.contacts) Object.assign(it.contacts, { call: null, whatsapp: null, viber: null, telegram: null });
  }
  return { busy: false, sections: found.sections, items };
}

// Нажатие на ссылку /to/<код>: пишем событие и отдаём адрес, куда перекинуть (tel:, wa.me, viber://, t.me).
async function follow(code) {
  if (!/^[a-f0-9]{24}$/.test(String(code || ''))) return null;
  const link = (await pool.query('SELECT ref, name, channel, visitor, lang FROM assistant_links WHERE code = $1', [code])).rows[0];
  if (!link) return null;
  const [kind, id] = link.ref.split(':');
  let target = null;
  if (kind === 'k') {
    const got = await khelosnebi.contact(id, link.visitor);
    const d = got && digitsOf(got.phone);
    if (got) target = link.channel === 'call' ? { href: got.href, phone: got.phone } : /^9955\d{8}$/.test(d) ? { href: 'https://wa.me/' + d, phone: got.phone } : null;
  } else if (kind === 'c') {
    const got = await listings.contact(id, link.channel === 'call' ? 'call' : 'whatsapp', link.lang, link.visitor);
    target = got ? { href: got.href, phone: got.phone } : null;
  } else if (kind === 'm') {
    const row = await connectedRow(id);
    const href = row && catalogContacts.links(row)[link.channel];
    target = href ? { href, phone: catalogContacts.formattedPhone(row.phone) } : null;
  }
  if (!target) return null;
  await pool.query('INSERT INTO assistant_events (kind, ref, name, channel, lang) VALUES ($1, $2, $3, $4, $5)', ['click', link.ref, link.name, link.channel, link.lang]).catch(err => console.error('assistant click log:', err.message));
  return { ...target, channel: link.channel };
}

// Сводка для /admin/assistant: за сутки, неделю и месяц; по дням; кого чаще нажимают; о чём спрашивают.
async function stats() {
  const rows = async (sql) => (await pool.query(sql)).rows;
  const windows = [];
  for (const [days, label] of [[1, 'Сутки'], [7, 'Неделя'], [30, 'Месяц']]) {
    const by = await rows(`SELECT kind, channel, COUNT(*)::int AS cnt, COUNT(DISTINCT ref)::int AS refs, SUM(CASE WHEN kind = 'search' AND n = 0 THEN 1 ELSE 0 END)::int AS empty FROM assistant_events WHERE created_at > NOW() - INTERVAL '${days} days' GROUP BY kind, channel`);
    const pick = (kind, channel) => by.filter(r => r.kind === kind && (channel === undefined || r.channel === channel)).reduce((s, r) => s + r.cnt, 0);
    const clicks = pick('click');
    const shown = pick('shown');
    windows.push({ label, searches: pick('search'), empty: by.filter(r => r.kind === 'search').reduce((s, r) => s + (r.empty || 0), 0), shown, shownPeople: Math.max(0, ...by.filter(r => r.kind === 'shown').map(r => r.refs)),
      calls: pick('click', 'call'), whatsapp: pick('click', 'whatsapp'), other: clicks - pick('click', 'call') - pick('click', 'whatsapp'), clicks, rate: shown ? Math.round(clicks * 1000 / shown) / 10 : 0 });
  }
  const recent = await rows("SELECT kind, created_at FROM assistant_events WHERE kind IN ('search', 'click') AND created_at > NOW() - INTERVAL '14 days'");
  const days = {};
  for (const r of recent) { const d = new Date(r.created_at).toISOString().slice(0, 10); (days[d] = days[d] || { day: d, searches: 0, clicks: 0 })[r.kind === 'search' ? 'searches' : 'clicks'] += 1; }
  const top = await rows("SELECT ref, MAX(name) AS name, COUNT(*)::int AS clicks FROM assistant_events WHERE kind = 'click' AND created_at > NOW() - INTERVAL '30 days' GROUP BY ref ORDER BY clicks DESC LIMIT 15");
  const queries = await rows("SELECT query, COUNT(*)::int AS cnt, MIN(n) AS found FROM assistant_events WHERE kind = 'search' AND created_at > NOW() - INTERVAL '30 days' GROUP BY query ORDER BY cnt DESC LIMIT 20");
  return { windows, days: Object.values(days).sort((a, b) => (a.day < b.day ? 1 : -1)), top, queries };
}

module.exports = { search, follow, stats, resetCap, MAX, DEFAULT };
