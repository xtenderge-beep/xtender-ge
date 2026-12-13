// Поиск исполнителей для ИИ-ассистентов (инструмент find_providers в MCP, плагин ChatGPT): те же люди, что в поиске на
// сайте (find.service), и по каждому — контакты целиком: телефон, WhatsApp, ссылка на профиль. Владелец разрешил 2026-12-13
// («пусть даёт полностью контакты»). Исключение одно: подключённый к xtender исполнитель в платном режиме — его номер
// открывают на сайте с оплатой открытия, поэтому для него только ссылка на профиль.
// Частнику при выдаче ставим отметку «обращение» (khelosani_events) с кодом посетителя v: профиль по ссылке ?v=<код> признаёт
// это открытием номера, и человек может оставить отзыв (masterReview: отзыв — только после открытия номера).
const crypto = require('crypto');
const pool = require('../config/db');
const find = require('./find.service');
const khelosnebi = require('./khelosnebi.service');
const listings = require('./listing.service');
const catalogContacts = require('../config/catalogContacts');
const { getBaseUrl } = require('../config/url');

const MAX = 5;
// Общий потолок на всех: плагин приходит с немногих адресов OpenAI, поэтому считаем звонки, а не людей. Сборщику базы это
// не даёт выкачать всё за час, обычным разговорам хватает с запасом.
const CAP = { window: 10 * 60 * 1000, calls: 150 };
let hits = [];
function allowed() {
  const now = Date.now();
  hits = hits.filter(t => now - t < CAP.window);
  if (hits.length >= CAP.calls) return false;
  hits.push(now);
  return true;
}
const resetCap = () => { hits = []; };

const abs = href => (/^https?:/.test(href) ? href : getBaseUrl() + href);
const withQuery = (href, q) => abs(href) + (href.includes('?') ? '&' : '?') + q;

async function privateMaster(p) {
  const visitor = crypto.randomBytes(16).toString('hex');
  const got = await khelosnebi.contact(p.ref.slice(1), visitor);
  if (!got) return null;
  const digits = String(got.phone).replace(/\D/g, '');
  return { phone: got.phone, whatsapp: /^9955\d{8}$/.test(digits) ? 'https://wa.me/' + digits : null, review: withQuery(p.href, 'v=' + visitor) + '#review' };
}

async function company(p, lang) {
  const slug = (/\/company\/([^/?#]+)/.exec(p.href || '') || [])[1];
  if (!slug) return null;
  const wa = await listings.contact(slug, 'whatsapp', lang, null);
  if (wa) return { phone: wa.phone, whatsapp: wa.href, review: abs(p.href) + '#review' };
  const call = await listings.contact(slug, 'call', lang, null);
  return call ? { phone: call.phone, whatsapp: null, review: abs(p.href) + '#review' } : null;
}

async function connected(p) {
  const row = (await pool.query('SELECT phone, contact_channels, paid_mode, is_active, is_banned FROM masters WHERE id = $1', [Number(p.ref.slice(1))])).rows[0];
  if (!row || !row.is_active || row.is_banned || row.paid_mode === true) return null;
  const links = catalogContacts.links(row);
  return { phone: catalogContacts.formattedPhone(row.phone), whatsapp: links.whatsapp || null, viber: links.viber || null, telegram: links.telegram || null, review: abs(p.href) + '#review' };
}

async function contactsOf(p, lang) {
  try {
    if (p.kind === 'company') return await company(p, lang);
    if (p.kind === 'ad' && /^k/.test(p.ref || '')) return await privateMaster(p);
    if (p.kind === 'xtender' && /^m\d+$/.test(p.ref || '')) return await connected(p);
  } catch (err) { console.error('assistant providers contacts:', err.message); }
  return null;
}

async function search(query, lang, limit) {
  if (!allowed()) return { busy: true, items: [] };
  lang = ['ka', 'ru', 'en'].includes(lang) ? lang : 'en';
  const found = await find.find(String(query || '').slice(0, 300), lang);
  const items = [];
  for (const p of found.people.slice(0, Math.min(Math.max(Number(limit) || MAX, 1), MAX))) {
    const contacts = await contactsOf(p, lang);
    items.push({
      kind: p.kind === 'ad' ? 'private' : p.kind === 'company' ? 'company' : 'xtender', name: p.name, what: String(p.what || p.note || '').slice(0, 160), from: p.from || '',
      rating: p.avg ? { average: p.avg, reviews: p.n } : null, profile: abs(p.href),
      contacts: contacts ? { phone: contacts.phone, whatsapp: contacts.whatsapp, viber: contacts.viber || null, telegram: contacts.telegram || null } : null,
      reviewLink: contacts ? contacts.review : abs(p.href) + '#review',
    });
  }
  return { busy: false, sections: found.sections, items };
}

module.exports = { search, resetCap, MAX };
