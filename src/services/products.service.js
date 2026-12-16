// Поиск по тому, что компания продаёт и делает (владелец 2026-12-16: «сэндвич панели» — у Samsheneblo Masalebi есть ролик и товар,
// а поиск его не показал). Раньше компании искались только по названию и разделу («Стройматериалы · 965 компаний»), а их профиль —
// направления, товарные группы, подписи роликов — поиск не читал. Здесь он читается: слова запроса ищутся в направлениях, товарах
// и подписях роликов (вес 3) и в тексте «О компании» (вес 1) на трёх языках сразу, поэтому русский запрос находит грузинский профиль.
// Каждое слово запроса должно найтись (И), хотя бы одно — в сильном тексте. Без ИИ, без обращений к внешним сервисам.
const { PROFILES } = require('../config/company-profiles');
const { GOODS } = require('../config/catalog-goods');
const LANGS = ['ka', 'ru', 'en'];

const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}\s-]+/gu, ' ').replace(/\s+/g, ' ').trim();
const words = text => norm(text).split(/[\s-]+/).filter(Boolean);
const isKa = w => /[Ⴀ-ჿ]/.test(w);
// Слова запроса, которые ничего не говорят о товаре.
const STOP = new Set(['купить', 'куплю', 'цена', 'цены', 'где', 'заказать', 'нужен', 'нужна', 'нужны', 'недорого', 'тбилиси', 'грузия', 'грузии', 'для', 'при', 'buy', 'price', 'where', 'tbilisi', 'for', 'the',
  'ვიყიდო', 'ფასი', 'სად', 'თბილისში']);
// Основа слова: без последних двух букв, но не короче пяти (грузинские — четырёх): «парк» нашёл бы «паркинг» вместо «паркета».
// Короткие слова («лифт», «кран») берутся целиком.
const stem = w => { const min = isKa(w) ? 4 : 5; return w.length <= min ? w : w.slice(0, Math.max(min, w.length - 2)); };
const stemsOf = q => [...new Set(words(q).filter(w => !STOP.has(w) && w.length >= (isKa(w) ? 3 : 4)))].map(stem).slice(0, 6);

let built = null;
function build() {
  if (built) return built;
  const out = new Map();
  for (const [slug, p] of Object.entries(PROFILES)) {
    const each = list => list.filter(Boolean);
    const lines = [];
    for (const d of p.directions || []) for (const l of LANGS) if (d[l]) lines.push({ l, text: d[l] });
    for (const code of p.goods || []) for (const l of LANGS) if (GOODS[code] && GOODS[code][l]) lines.push({ l, text: GOODS[code][l] });
    for (const v of p.videos || []) for (const l of LANGS) if (v[l]) lines.push({ l, text: v[l] });
    for (const l of LANGS) if (p.label && p.label[l]) lines.push({ l, text: p.label[l] });
    const strong = lines.map(x => ({ l: x.l, text: x.text, w: words(x.text) }));
    const weak = new Set(each(LANGS.flatMap(l => [...((p.about && p.about[l]) || []), (p.lead && p.lead[l]) || '']).flatMap(words)));
    out.set(slug, { strong, weak, videos: (p.videos || []).length });
  }
  // Компании без профиля: подписи с их сайта (scripts/read-company-sites.js → config/company-terms.json). Тексты на языке сайта (terms)
  // и, если сделан перевод (scripts/translate-company-terms.js), на русском и английском (ru, en). Профиль, если он есть, главнее.
  let terms = {};
  try { terms = require('../config/company-terms.json'); } catch (e) { /* файла ещё нет */ }
  for (const [slug, t] of Object.entries(terms)) {
    if (out.has(slug)) continue;
    const lines = [];
    for (const [l, list] of [['site', t.terms], ['ru', t.ru], ['en', t.en]]) for (const text of list || []) lines.push({ l, text, w: words(text) });
    if (lines.length) out.set(slug, { strong: lines, weak: new Set(), videos: 0, fromSite: true });
  }
  built = out;
  return out;
}
const hit = (list, stem) => list.some(w => w.startsWith(stem));

// Кто из компаний с профилем подходит под запрос: [{ slug, score, reason, videoIndex }], лучшие первыми.
function matches(query, limit = 6) {
  const stems = stemsOf(query);
  if (!stems.length) return [];
  const rows = [];
  for (const [slug, e] of build()) {
    let score = 0, ok = true, strongHit = false;
    const lineHits = new Map();
    for (const s of stems) {
      const inLines = e.strong.filter(x => hit(x.w, s));
      if (inLines.length) { score += 3; strongHit = true; inLines.forEach(x => lineHits.set(x, (lineHits.get(x) || 0) + 1)); }
      else if (e.weak.size && [...e.weak].some(w => w.startsWith(s))) score += 1;
      else { ok = false; break; }
    }
    if (!ok || !strongHit) continue;
    rows.push({ slug, score: score + Math.min(e.videos, 4) * 0.2, lineHits, e });
  }
  return rows.sort((a, b) => b.score - a.score).slice(0, limit);
}

// Карточки для выдачи: те же поля, что у карточек магазинов каталога, плюс «чем подходит» (reason) и ролик, который подошёл.
async function match(query, lang, limit = 4) {
  const found = matches(query, limit * 2);
  if (!found.length) return [];
  const all = await require('./catalogPages.service').cards(lang), bySlug = new Map(all.map(c => [c.slug, c]));
  const { profileOf } = require('../config/company-profiles');
  const out = [];
  for (const f of found) {
    const card = bySlug.get(f.slug);
    if (!card) continue;
    // Подпись: первая строка на языке страницы, где нашлось слово запроса (направление, товар или ролик).
    const ranked = [...f.lineHits.entries()].sort((a, b) => b[1] - a[1]).map(([x]) => x);
    const best = ranked.find(x => x.l === lang) || (f.e.fromSite ? ranked[0] : null);
    const prof = profileOf(f.slug, lang);
    let reason = '';
    if (best) reason = best.text;
    else if (prof) { // слово нашлось в другом языке профиля: берём то же место на языке страницы
      const stems = stemsOf(query); const dir = (prof.directions || []).find(d => stems.some(s => hit(words(d), s))) || (prof.videos || []).map(v => v.title).find(t => stems.some(s => hit(words(t), s)));
      reason = dir || '';
    }
    const stems = stemsOf(query);
    const vi = prof ? prof.videos.findIndex(v => stems.some(s => hit(words(v.title), s))) : -1;
    const videos = (card.videos || []).slice().sort((a, b) => (a.n === vi ? -1 : 0) - (b.n === vi ? -1 : 0));
    out.push({ ...card, videos, reason, goodsMatch: true });
    if (out.length >= limit) break;
  }
  return out;
}

const reset = () => { built = null; };
module.exports = { match, matches, stemsOf, reset };
