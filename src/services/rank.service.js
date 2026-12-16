// Выбор моделью (прототип 2026-12-10, владелец): модель получает ВСЕ строки базы — номер и описание, без телефонов и без имён мастеров —
// и запрос человека, и сама выбирает подходящих и ставит их по качеству. Мы проверяем номера по своей базе и показываем настоящие карточки.
// Зачем: «делаю всё по дому» словами не найти, а модель понимает, что такой мастер подойдёт на мелкую работу.
// Включается только ссылкой /search?q=…&rank=1 (страница закрыта от поиска и никуда не ведёт). Модель — самая дешёвая из подходящих:
// OPENROUTER_RANK_MODEL (можно сменить без правки кода). Цена и скорость: в ответе число токенов — их видно под блоком.
// Ответ подробно: docs/search-journey.md, раздел «Выбор моделью».
const axios = require('axios');
const find = require('./find.service');

const MODEL = process.env.OPENROUTER_RANK_MODEL || process.env.OPENROUTER_MATCH_MODEL || process.env.OPENROUTER_TRANSLATION_MODEL || 'google/gemini-2.5-flash-lite';
const TIMEOUT_MS = 40000;
const DAILY = Number(process.env.SEARCH_RANK_DAILY_LIMIT) || 300;
const LINES_TTL_MS = 10 * 60 * 1000, ANSWER_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PICKS = 14, EXACT_SHOW = 8, MAYBE_SHOW = 6;
const LANG_NAME = { ru: 'Russian', ka: 'Georgian', en: 'English' };

let model = null; // тесты подставляют свою модель
const useModel = fn => { model = fn; };
const enabled = () => Boolean(model || process.env.OPENROUTER_API_KEY);

let linesCache = null, linesInflight = null;
const answers = new Map(), inflight = new Map();
let day = { date: '', n: 0 };

const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// Строки базы: компании 'c:<адрес>' и мастера 'm<номер>' / 'k<номер>'. Только то, что человек видит в карточке; без телефонов.
async function build() {
  const { CATS } = require('../config/khelosnebi'), name = code => (CATS.find(c => c.code === code) || {}).ru || code;
  const [firms, people] = await Promise.all([require('./listing.service').rankCards('ru'), require('./khelosnebi.service').rankRows()]);
  const lines = [], firmsBy = new Map();
  for (const { card: c, codes } of firms) {
    const id = 'c:' + c.slug;
    firmsBy.set(id, { card: c, codes });
    const facts = (c.facts || []).map(f => f.label + ' ' + f.value).join('; ');
    lines.push({ id, text: [c.name, 'компания', codes.slice(0, 3).map(name).join(' · '), c.sub, facts, c.rating, (c.photos || []).length ? 'фото работ: ' + c.photos.length : '', (c.videos || []).length ? 'видео: ' + c.videos.length : '', c.open && c.open.on ? 'открыто' : ''].filter(Boolean).join(' | ').slice(0, 320) });
  }
  for (const p of people) lines.push({ id: p.ref, text: p.text.slice(0, 260) });
  // Магазины (справочник, docs/directory.md): моделью выбираем РАЗДЕЛ магазинов («где купить»), а не тысячи строк: самые полные магазины раздела покажем сами.
  const shops = await shopCategories('ru');
  for (const sh of shops) lines.push({ id: 's:' + sh.slug, text: 'SHOP CATEGORY (where to BUY goods, not a tradesperson): ' + sh.name + ' | ' + sh.n + ' shops' });
  return { lines, firmsBy, chars: lines.reduce((n, l) => n + l.id.length + l.text.length + 4, 0) };
}
async function shopCategories(lang) {
  try {
    const HG = require('../config/home-groups'), idx = await require('./catalogPages.service').index(lang);
    return idx.filter(p => HG.SHOPS.includes(p.slug));
  } catch (err) { console.error('rank shops:', err.message); return []; }
}
async function catalog() {
  if (linesCache && Date.now() - linesCache.at < LINES_TTL_MS) return linesCache.value;
  if (!linesInflight) linesInflight = build().then(value => { linesCache = { at: Date.now(), value }; return value; }).finally(() => { linesInflight = null; });
  return linesInflight;
}

// База стоит в начале, запрос в конце: у поставщиков модели одинаковое начало запроса дешевле читается повторно (кэш).
function prompt(lines, text, lang) {
  return `You rank service providers for a job request on xtender.ge, a marketplace of tradespeople and companies in Tbilisi, Georgia.
Below is the FULL list of providers, one per line: "id | description". Companies have ids like "c:name", private tradespeople have ids like "m12" or "k345". Lines with ids like "s:name" are SHOP CATEGORIES: places to BUY goods and materials, not people who do the work.

Sort the providers that could help with the request into two tiers:
- "exact": the description or the category names this job or is clearly the right trade. Category names count as what the provider does ("Окна и двери" covers installing doors and windows; "Сантехники" covers pipes, taps and blockages).
- "maybe": could plausibly take the job. For example a provider who does all or any household jobs ("мастер на все руки", handyman) for small simple work, or a neighbouring trade. Not for specialist work (gas, wiring in a panel, structural work).
Within a tier put the best first. Quality signals when present: rating and number of reviews, years of experience, photos of work, videos, price level; a provider with proof of work stands above one with a vague line.
INTENT: if the person wants to BUY something ("купить", "цена", "где взять", a material or a product without asking for work), put the matching shop categories ("s:…") first and the tradespeople after as "maybe" (for installation). If they want a job DONE, put tradespeople first and add a shop category as "maybe" only when materials are clearly needed. If the intent is unclear ("кран цена"), include both groups. Mind word senses: "кран" can be a water tap or a crane — decide by the other words.
Be generous: our providers write very little about themselves, so a missing keyword is not a reason to leave someone out. Never invent ids: use only ids from the list. Return an empty list only if the request is not a job for tradespeople at all.

Return ONE JSON object and nothing else:
{"picks": [{"id": "<id from the list>", "tier": "exact" or "maybe", "score": <0-100, how well they fit>, "why": "<up to 80 characters, written in ${LANG_NAME[lang] || 'Russian'}: the service or fact that makes them fit>"}]}
At most ${MAX_PICKS} picks, best first.

PROVIDERS:
${lines.map(l => l.id + ' | ' + l.text).join('\n')}

REQUEST (Georgian, Russian or English, maybe Georgian in Latin letters): ${text}`;
}

// Ответ модели → список или null. Верим только номерам из базы; повторы, лишнее и разметку отбрасываем; порядок — по оценке модели.
function parse(raw, ids) {
  const text = String(raw || '');
  let picks = null;
  const m = /\{[\s\S]*\}/.exec(text);
  if (m) { try { const j = JSON.parse(m[0]); if (j && Array.isArray(j.picks)) picks = j.picks; } catch (e) { /* ниже — по одному объекту */ } }
  // Кривой или обрезанный ответ (первый показ на сайте: модель отдала список в ```json, а целиком он не разобрался): берём целые объекты {"id": …}.
  if (!picks) {
    picks = [];
    for (const mm of text.matchAll(/\{[^{}]*"id"\s*:[^{}]*\}/g)) { try { picks.push(JSON.parse(mm[0])); } catch (e) { /* пропускаем */ } }
    if (!picks.length) return null;
  }
  const j = { picks };
  const seen = new Set(), out = [];
  j.picks.forEach((p, i) => {
    const id = p && typeof p.id === 'string' ? p.id.trim() : '';
    if (!ids.has(id) || seen.has(id)) return;
    seen.add(id);
    const score = Math.max(0, Math.min(100, Math.round(Number(p.score) || 0)));
    out.push({ id, score, tier: p.tier === 'exact' || p.tier === 'maybe' ? p.tier : (score >= 60 ? 'exact' : 'maybe'), why: clean(p.why, 100), at: i });
  });
  return out.sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'exact' ? -1 : 1) || b.score - a.score || a.at - b.at).slice(0, MAX_PICKS);
}

// Раздел по словам запроса (словарь, то же, что обычный поиск): надёжный «точно» — вперёд, даже если модель его не заметила.
async function dictionary(text, lang) {
  const journey = require('./journey.service'), out = [];
  for (const code of journey.resolve(text).slice(0, 2)) {
    const sec = await journey.peopleSection(code, lang).catch(() => null);
    if (!sec) continue;
    sec.firms.slice(0, 4).forEach((c, i) => out.push({ kind: 'firm', card: c, wa: sec.wa, tier: 'exact', score: 55 - i, why: sec.name }));
    sec.people.slice(0, 3).forEach((c, i) => out.push({ kind: 'person', card: c, tier: 'exact', score: 50 - i, why: sec.name }));
  }
  return out;
}
const keyOf = it => (it.kind === 'firm' ? 'c:' + it.card.slug : it.kind === 'shops' ? 's:' + it.shop.slug : it.card.ref);

async function ask(text, lang) {
  const cat = await catalog(), ids = new Set(cat.lines.map(l => l.id)), body = prompt(cat.lines, text, lang), t0 = Date.now();
  let raw, usage = null;
  if (model) raw = await model(body);
  else {
    const res = await axios.post('https://openrouter.ai/api/v1/chat/completions', { model: MODEL, messages: [{ role: 'user', content: body }], temperature: 0, max_tokens: 3000 },
      { headers: { Authorization: 'Bearer ' + process.env.OPENROUTER_API_KEY, 'HTTP-Referer': 'https://xtender.ge', 'X-Title': 'xtender.ge' }, timeout: TIMEOUT_MS });
    raw = res.data?.choices?.[0]?.message?.content; usage = res.data?.usage || null;
  }
  const picks = parse(raw, ids), ms = Date.now() - t0;
  console.error('rank: rows=' + cat.lines.length + ' chars=' + body.length + ' tokens=' + (usage ? usage.prompt_tokens + '+' + usage.completion_tokens : '?') + ' ms=' + ms + ' picks=' + (picks ? picks.length : 'нет'));
  if (!picks) throw new Error('ответ модели без списка: ' + clean(raw, 140));
  // Карточки: компании из той же сборки, мастера — по номерам из базы.
  const people = await require('./khelosnebi.service').peopleByRefs(picks.filter(p => !p.id.startsWith('c:') && !p.id.startsWith('s:')).map(p => p.id), lang);
  const shopCats = new Map((await shopCategories(lang)).map(sh => [sh.slug, sh]));
  const { CATS } = require('../config/khelosnebi');
  const listing = await require('./listing.service').rankCards(lang), cards = new Map(listing.map(e => [e.card.slug, e]));
  const fromModel = picks.map(p => {
    if (p.id.startsWith('c:')) {
      const e = cards.get(p.id.slice(2)), cat = e && CATS.find(c => c.code === e.codes[0]);
      return e ? { kind: 'firm', card: e.card, wa: cat ? cat.ka : '', score: p.score, tier: p.tier, why: p.why } : null;
    }
    if (p.id.startsWith('s:')) {
      const sh = shopCats.get(p.id.slice(2));
      return sh ? { kind: 'shops', shop: sh, score: p.score, tier: p.tier, why: p.why } : null;
    }
    const card = people.get(p.id);
    return card ? { kind: 'person', card, score: p.score, tier: p.tier, why: p.why } : null;
  }).filter(Boolean);
  // У раздела магазинов — три самых полных магазина (список раздела уже отсортирован по полноте и оценке).
  // Компании, чей профиль назван запросом (products.service), страница уже показала выше отдельным блоком — здесь их не повторяем.
  const shown = new Set((await require('./products.service').match(text, lang, 4).catch(() => [])).map(c => c.slug));
  for (const it of fromModel) if (it.kind === 'shops') {
    const cat = await require('./catalogPages.service').category(it.shop.slug, lang).catch(() => null);
    it.shops = cat ? cat.rows.filter(c => !shown.has(c.slug)).slice(0, 3).map(c => ({ name: c.name, slug: c.slug, href: c.href, logo: c.logo || null, sub: c.services || '', rating: '', open: null })) : [];
  }
  // Два яруса: «точно» = раздел по словарю + что модель назвала точным (совпавшие с моделью — выше), «возможно» = остальное от модели.
  const dict = await dictionary(text, lang).catch(() => []), byKey = new Map(fromModel.map(it => [keyOf(it), it]));
  const exact = new Map();
  for (const it of fromModel) if (it.tier === 'exact') exact.set(keyOf(it), { ...it, score: it.score + (dict.some(d => keyOf(d) === keyOf(it)) ? 30 : 0) });
  for (const d of dict) { const k = keyOf(d), m = byKey.get(k); if (!exact.has(k)) exact.set(k, m ? { ...m, tier: 'exact', score: m.score + 30, why: m.why || d.why } : d); }
  const maybe = fromModel.filter(it => it.tier === 'maybe' && !exact.has(keyOf(it)));
  const top = [...exact.values()].sort((a, b) => b.score - a.score).slice(0, EXACT_SHOW), rest = maybe.slice(0, MAYBE_SHOW);
  // Нет ни точных, ни возможных (бессмыслица вроде «asdfgh») — честное «не нашёл», а не мастера на все руки (владелец 2026-12-15).
  const items = [...top, ...rest];
  return { items, stats: { rows: cat.lines.length, chars: body.length, tokens: usage ? usage.prompt_tokens : null, out: usage ? usage.completion_tokens : null, ms, model: model ? 'test' : MODEL } };
}

// Выбор под запрос. null — модель выключена или лимит дня; { failed, reason } — сбой: страница остаётся с обычной выдачей.
async function rank(q, lang) {
  const text = String(q || '').replace(/\+?\d[\d\s().-]{4,}\d/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (text.length < 3 || !enabled()) return null;
  const key = lang + '|' + find.norm(text), hit = answers.get(key);
  if (hit && Date.now() - hit.at < ANSWER_TTL_MS) return hit.value;
  if (inflight.has(key)) return inflight.get(key);
  const today = new Date().toISOString().slice(0, 10);
  if (day.date !== today) day = { date: today, n: 0 };
  if (++day.n > DAILY) return null;
  const run = ask(text, lang).then(value => {
    if (value && value.items.length) { if (answers.size > 300) answers.clear(); answers.set(key, { at: Date.now(), value }); }
    return value;
  }).catch(err => {
    // Причина сбоя видна на странице (она закрыта от поиска): ни ключа, ни заголовков в тексте ошибки нет.
    const api = err.response && err.response.data && err.response.data.error && err.response.data.error.message;
    const reason = clean((err.response ? 'HTTP ' + err.response.status + ': ' : '') + (api || err.message), 220);
    console.error('rank:', reason);
    return { items: [], failed: true, reason };
  }).finally(() => inflight.delete(key));
  inflight.set(key, run);
  return run;
}

const reset = () => { linesCache = null; linesInflight = null; answers.clear(); inflight.clear(); day = { date: '', n: 0 }; };
module.exports = { rank, catalog, prompt, parse, dictionary, useModel, enabled, reset, MODEL };
