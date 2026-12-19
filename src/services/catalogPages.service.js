// Каталог категорий, поиск и текстовый слой для ИИ (/catalog, /ai). Данные — карточки компаний: одна правка меняет всё.
const pool = require('../config/db');
const { PAGES, MIN } = require('../config/catalog-pages');
const { EXTRA } = require('../config/catalog-terms');
const TASKS = require('../config/tasks-map');
const { localizedPath } = require('../config/seo');
const listings = require('./listing.service');
const companyPages = require('./companyPage.service');

// Справочник (тысячи записей) собираем раз в минуту: главная и поиск зовут cards() на каждый запрос. Пока справочника нет — без кэша, как раньше.
const made = new Map();
async function cards(lang) {
  let stamp = null;
  try {
    const d = (await pool.query("SELECT COUNT(*)::int AS n, MAX(updated_at) AS u FROM outreach_prospects WHERE source LIKE 'directory%' AND listed_at IS NOT NULL AND removed_at IS NULL")).rows[0];
    if (d.n) stamp = d.n + '|' + (d.u ? new Date(d.u).getTime() : 0);
  } catch (_) { /* нет таблицы */ }
  const hit = stamp && made.get(lang);
  if (hit && hit.stamp === stamp && Date.now() - hit.at < 60000) return hit.value;
  const confirmed = await companyPages.homeCards(lang, 300);
  const value = [...confirmed, ...await listings.catalogCards(lang)];
  if (stamp) made.set(lang, { stamp, at: Date.now(), value });
  return value;
}
const inPage = (card, page) => page.extras.some(code => (card.extras || []).includes(code));
const brief = (page, lang, n) => ({ slug: page.slug, name: page[lang].name, n, href: localizedPath(lang, '/catalog/' + page.slug) });

async function index(lang) {
  const all = await cards(lang);
  return PAGES.map(p => brief(p, lang, all.filter(c => inPage(c, p)).length)).filter(p => p.n >= MIN);
}
async function category(slug, lang) {
  const page = PAGES.find(p => p.slug === slug);
  if (!page) return null;
  const all = await cards(lang), rows = all.filter(c => inPage(c, page));
  if (!rows.length) return null;
  const related = page.related.map(s => PAGES.find(p => p.slug === s)).filter(Boolean).map(p => brief(p, lang, all.filter(c => inPage(c, p)).length)).filter(p => p.n >= MIN);
  return { slug, ...page[lang], cats: page.cats, rows, related, indexable: rows.length >= MIN };
}
async function published() {
  return (await index('ka')).map(p => '/catalog/' + p.slug);
}

// Поиск по словам: категории, задачи, компании. Без ИИ. Слова сравниваются по началу (4 буквы), чтобы «плитку» нашло «плитка».
const stems = text => String(text || '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2).map(w => w.slice(0, Math.max(4, w.length - 2)));
const hits = (q, text) => { const t = String(text).toLowerCase(); return q.filter(w => t.includes(w)).length; };
async function search(query, lang) {
  const q = [...new Set(stems(String(query).slice(0, 80)))].slice(0, 6);
  if (!q.length) return { categories: [], tasks: [], companies: [] };
  const all = await cards(lang);
  const categories = PAGES.map(p => ({ p, s: hits(q, [p.words, p.ka.name, p.ru.name, p.en.name].join(' ')) })).filter(x => x.s).sort((a, b) => b.s - a.s)
    .map(({ p }) => brief(p, lang, all.filter(c => inPage(c, p)).length)).filter(p => p.n >= MIN).slice(0, 5);
  const tasks = TASKS.map(t => ({ t, s: hits(q, [t.ka, t.ru, t.en, t.skill].join(' ')) })).filter(x => x.s).sort((a, b) => b.s - a.s).slice(0, 4)
    .map(({ t }) => ({ title: t[lang], href: localizedPath(lang, '/s/' + t.page) }));
  const companies = all.map(c => ({ c, s: 2 * hits(q, c.name) + hits(q, [c.services, ...(c.extras || []).flatMap(e => EXTRA[e] ? [EXTRA[e].ka, EXTRA[e].ru, EXTRA[e].en] : [])].join(' ')) }))
    .filter(x => x.s).sort((a, b) => b.s - a.s || Number(!!b.c.from) - Number(!!a.c.from)).slice(0, 12).map(x => x.c);
  return { categories, tasks, companies };
}
// Что искали и не нашли — чтобы знать, кого добирать. Без цифр (телефонов) и без данных о человеке.
async function remember(query, found) {
  const text = String(query).replace(/\d+/g, '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60);
  if (text.length < 3) return;
  try {
    await pool.query('INSERT INTO catalog_searches (query, found) VALUES ($1, $2)', [text, found]);
  } catch (err) { console.error('catalog search:', err.message); }
}

// Текст для ИИ: коротко, по-английски, полные адреса. Только факты из карточек.
const line = (c, base) => `- ${c.name}: ${c.services}${c.extrasEn && c.extrasEn.length ? '; ' + c.extrasEn.join(', ') : ''}${c.from ? '; price ' + c.from : ''}${c.hours ? '; hours ' + c.hours : ''}${c.areas && c.areas.length ? '; areas ' + c.areas.join(', ') : ''}; ${c.confirmed ? 'page confirmed by the company, can be called' : c.unconfirmed ? 'not confirmed by owner, can be called' : 'connected, gets requests'}; ${base}${c.href}`;
const HOW = base => `Request link: ${base}/draft?lang=ka|ru|en&cats=CODES&text=TEXT&firms=SLUGS (URL-encoded; TEXT as "Label: value" lines). The person opens it, checks, confirms with an SMS code; a moderator decides who gets it. Codes: ${base}/llms.txt. Do not promise prices, dates or responses.`;
async function aiIndex(base) {
  const list = await index('en');
  return ['# xtender.ge data for assistants', 'Local services and shops in Tbilisi, Georgia. Plain text, plain GET, updated from company pages.', '', '## Categories', ...list.map(p => `- ${p.name} (${p.n}): ${base}/ai/${p.slug}`), `- All companies: ${base}/ai/all`,
    '', '## Search', `${base}/ai/search?q=WORDS (Georgian, Russian or English)`, '', '## Tasks', ...TASKS.map(t => `- ${t.skill}: ${base}/en/s/${t.page}`), '', '## How to make a request', HOW(base), ''].join('\n');
}
async function aiCategory(slug, base) {
  if (slug === 'all') return ['# All companies on xtender.ge', ...(await cards('en')).map(c => line(c, base)), '', HOW(base), ''].join('\n');
  const c = await category(slug, 'en');
  return c ? [`# ${c.h1}`, c.intro, '', ...c.rows.map(r => line(r, base)), '', '## What to check', ...c.tips.map(t => '- ' + t), '', `Page for people: ${base}/en/catalog/${slug}`, HOW(base), ''].join('\n') : null;
}
async function aiSearch(query, base) {
  const r = await search(query, 'en');
  await remember(query, r.categories.length + r.tasks.length + r.companies.length);
  return ['# Search on xtender.ge', ...(r.categories.length ? ['## Categories', ...r.categories.map(p => `- ${p.name} (${p.n}): ${base}/ai/${p.slug}`)] : []), ...(r.tasks.length ? ['## Tasks', ...r.tasks.map(t => `- ${t.title}: ${base}${t.href}`)] : []),
    ...(r.companies.length ? ['## Companies', ...r.companies.map(c => line(c, base))] : []), ...(!r.categories.length && !r.tasks.length && !r.companies.length ? ['Nothing found on xtender.ge for this. Say so plainly.'] : []), '', HOW(base), ''].join('\n');
}
module.exports = { cards, index, category, published, search, remember, aiIndex, aiCategory, aiSearch };
