// Поиск «на два шага вперёд» (GET /search, docs/search-journey.md): задача человека → главный блок (компании и мастера) и шаги
// «что понадобится дальше» из таблицы config/search-journeys.js. Правила «быстро и надёжно» (владелец 2026-12-10):
//  - задачу узнаёт словарь (find-words.js), без ИИ и без ожидания; ИИ — только если словарь ничего не нашёл, не дольше
//    AI_TIMEOUT_MS, и его ответ принимается лишь из известных разделов;
//  - данные раздела собираются раз в CACHE_MS и живут в памяти; одновременные запросы ждут одну сборку;
//  - каждая часть (мастера, компании, число) собирается отдельно с потолком PART_MS: сбой одной не роняет страницу;
//  - при сбое отдаём прежнюю сборку (устаревшую), а не пустую страницу; шаг без исполнителей не показываем.
const axios = require('axios');
const find = require('./find.service');
const khelosnebi = require('./khelosnebi.service');
const { CATS } = require('../config/khelosnebi');
const { localizedPath } = require('../config/seo');
const J = require('../config/search-journeys');

const CACHE_MS = 120 * 1000;
const PART_MS = 2500;
const PEOPLE = 3;
const FIRMS = 3;
const PARTIAL = 2; // сколько «подходят частично» показывать после основных
const POOL = 12; // запас для замены повторов (uniq)

const cache = new Map(); // ключ → { at, value }
const inflight = new Map(); // ключ → Promise

// Часть данных с потолком по времени: сбой или опоздание — запасное значение, страница не ждёт.
const soft = (promise, fallback, label) => new Promise(resolve => {
  const timer = setTimeout(() => { console.error('journey: ' + label + ' timeout'); resolve(fallback); }, PART_MS);
  Promise.resolve(promise).then(v => { clearTimeout(timer); resolve(v); }, err => { clearTimeout(timer); console.error('journey ' + label + ':', err.message); resolve(fallback); });
});

// Одна сборка на ключ: свежая из памяти, иначе общая на всех ждущих; при сбое — устаревшая.
async function cached(key, build) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  if (!inflight.has(key)) {
    inflight.set(key, build().then(value => {
      if (value) cache.set(key, { at: Date.now(), value });
      return value;
    }).catch(err => { console.error('journey build ' + key + ':', err.message); return null; }).finally(() => inflight.delete(key)));
  }
  const fresh = await inflight.get(key);
  return fresh || (hit && hit.value) || null;
}

const catOf = code => CATS.find(c => c.code === code);

// Раздел мастеров: компании (как в списке раздела), частные мастера, числа. Пустой раздел → null.
async function peopleSection(code, lang) {
  const cat = catOf(code);
  if (!cat) return null;
  return cached('p|' + code + '|' + lang, async () => {
    const listing = require('./listing.service');
    const [firms, people, n] = await Promise.all([
      soft(listing.forCategory(code, lang), [], 'firms ' + code),
      soft(khelosnebi.findPeople([code], lang, { limit: POOL }), [], 'people ' + code),
      soft(khelosnebi.countIn(code), 0, 'count ' + code),
    ]);
    if (!firms.length && !people.length) return null;
    return { kind: 'people', code, wa: cat.ka, name: cat[lang], href: khelosnebi.listHref(code, lang), nPeople: n || people.length, nFirms: firms.length, firms: firms.slice(0, POOL), people: people.slice(0, POOL) };
  });
}

// Страница магазинов каталога (config/catalog-pages.js): три магазина и число.
async function shopSection(slug, lang) {
  return cached('s|' + slug + '|' + lang, async () => {
    const cat = await soft(require('./catalogPages.service').category(slug, lang), null, 'shop ' + slug);
    if (!cat || !cat.rows.length) return null;
    return { kind: 'shop', slug, name: cat.name || cat.h1, href: localizedPath(lang, '/catalog/' + slug), nFirms: cat.rows.length,
      firms: cat.rows.slice(0, POOL).map(c => ({ name: c.name, slug: c.slug, href: c.href, logo: c.logo || null, sub: c.services || '', rating: '', open: null })), people: [] };
  });
}

const ACTION = ['junk', 'movers', 'demolition', 'assembly', 'cleaning'];
const MATERIAL = ['builders', 'renovation', 'plaster', 'tiles', 'floors', 'drywall', 'glass', 'furniture', 'plumbing', 'electric'];

// Какие разделы назвал человек: точная подсказка, иначе слова. Без ИИ и без обращений к базе — мгновенно.
function resolve(q) {
  const text = String(q || '').slice(0, 200);
  const task = find.exactTask(text);
  if (task) return [task.code];
  const scores = find.catScores(text), top = Math.max(0, ...Object.values(scores));
  if (!top) return [];
  let codes = Object.keys(scores).filter(code => scores[code] >= Math.max(3, top * 0.9)).sort((a, b) => scores[b] - scores[a]).slice(0, 3);
  // «Вывоз строительного мусора», «демонтаж плитки», «переезд после ремонта»: слово-действие важнее слова-материала.
  // Общее слово («мастер», «повесить») не должно перебивать названную услугу: «монтаж межкомнатных дверей мастер» — это двери, а не мастер на час.
  if (codes.includes('handyman') && Object.keys(scores).some(c => c !== 'handyman' && scores[c] >= 3)) codes = Object.keys(scores).filter(c => c !== 'handyman' && scores[c] >= 3).sort((a, b) => scores[b] - scores[a]).slice(0, 3);
  const hit = Object.keys(scores).filter(c => ACTION.includes(c) && scores[c] >= 3).sort((a, b) => scores[b] - scores[a]);
  if (hit.length) codes = [...hit, ...codes.filter(c => !MATERIAL.includes(c) && !hit.includes(c))].slice(0, 3);
  return codes;
}

// --- ИИ составляет цепочку для любой задачи (владелец 2026-12-10: «демонтаж стены» без шагов дальше — мало). ---
// Модель видит только наши разделы и страницы магазинов и отвечает кодами: что главное и что понадобится вокруг, по порядку.
// Всё, что вне списка, отбрасывается; шаг без исполнителей в базе не показывается; текст шага — одна короткая фраза.
// Запасные пути: путь из таблицы (6 частых задач, без ИИ) → главный блок по словарю без шагов → «не нашёл» с каталогом.
const MODEL = process.env.OPENROUTER_PLAN_MODEL || process.env.OPENROUTER_MATCH_MODEL || process.env.OPENROUTER_TRANSLATION_MODEL || 'google/gemini-2.5-flash-lite';
const AI_TIMEOUT_MS = 4500;
const AI_DAILY = Number(process.env.SEARCH_AI_DAILY_LIMIT) || 1500;
const AI_TTL_MS = 24 * 60 * 60 * 1000;
const aiCache = new Map(); // ключ → { at, plan }
let aiDay = { date: '', n: 0 };
let aiModel = null; // тесты подставляют свою модель
const useModel = fn => { aiModel = fn; };
const aiEnabled = () => Boolean(aiModel || process.env.OPENROUTER_API_KEY);
const LANG_NAME = { ru: 'Russian', ka: 'Georgian', en: 'English' };
const WHENS = Object.keys(J.WHEN);
const shopPages = () => { const { PAGES } = require('../config/catalog-pages'), HG = require('../config/home-groups'); return PAGES.filter(p => HG.SHOPS.includes(p.slug)); };

function planPrompt(text, lang, hint) {
  return `A person on a Tbilisi marketplace of local tradespeople, companies and shops describes a job. Understand it and plan it two steps ahead: who does the job, and what else the person will need around it, in the order it happens.

Return ONE JSON object and nothing else:
{"title": "<what you understood, 2-5 words>", "main": "<code>", "steps": [{"code": "<code or shop:slug>", "when": "first|during|after|maybe", "title": "<the action, 2-4 words>", "why": "<one short sentence: why it is needed, up to 100 characters>"}], "remember": ["<short reminder>"]}
- main: the ONE section whose people do the job itself. null if the text does not describe a job.
- steps: 2 to 6 other things the person will probably need around this job, in the order they happen. first = before the job, during = while it goes, after = when it is done, maybe = only in some cases. Only really useful ones; never repeat main; no guessing about prices or quality.
- remember: 3 to 5 short reminders (up to 70 characters each) of things people often forget on this kind of job and that are NOT already a step: materials, access, permissions, preparation. Plain facts, no prices.
- title, why and remember are written in ${LANG_NAME[lang] || 'Russian'}. Use only the codes below.${hint.length ? '\n- The word dictionary thinks the main section is: ' + hint.join(', ') + ' (use it unless clearly wrong).' : ''}

Sections (code = meaning):
${CATS.map(c => `${c.code} = ${c.en}`).join('\n')}

Shops (shop:slug = what is sold):
${shopPages().map(p => `shop:${p.slug} = ${p.en.name}`).join('\n')}

The text may be in Georgian, Russian or English, Georgian also in Latin letters, with typos.
Text: ${text}`;
}

const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
// Ответ модели → план или null. Верим только известным кодам; «когда» только из таблицы; лишнее отбрасываем.
function parsePlan(raw) {
  const m = /\{[\s\S]*\}/.exec(String(raw || ''));
  if (!m) return null;
  let j;
  try { j = JSON.parse(m[0]); } catch (e) { return null; }
  if (!j || !catOf(j.main)) return null;
  const shops = new Set(shopPages().map(p => p.slug)), seen = new Set([j.main]), steps = [];
  for (const s of Array.isArray(j.steps) ? j.steps : []) {
    const isShop = typeof s.code === 'string' && s.code.startsWith('shop:'), key = isShop ? s.code : s.code;
    if (!isShop && !catOf(s.code)) continue;
    if (isShop && !shops.has(s.code.slice(5))) continue;
    if (seen.has(key) || !WHENS.includes(s.when)) continue;
    seen.add(key);
    steps.push({ code: isShop ? null : s.code, shop: isShop ? s.code.slice(5) : null, when: s.when, title: clean(s.title, 40), why: clean(s.why, 140) });
    if (steps.length >= 6) break;
  }
  const remember = (Array.isArray(j.remember) ? j.remember : []).map(x => clean(x, 90)).filter(x => x.length >= 4).slice(0, 5);
  return { title: clean(j.title, 50), main: j.main, steps, remember };
}

async function aiPlan(q, lang, hint = []) {
  // Номера телефонов в модель не уходят (как в подборе по смыслу, taskMatch.service): человек мог вписать свой номер в запрос.
  const text = String(q || '').replace(/\+?\d[\d\s().-]{4,}\d/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (text.length < 4 || !aiEnabled()) return null;
  const key = lang + '|' + find.norm(text), hit = aiCache.get(key);
  if (hit && Date.now() - hit.at < AI_TTL_MS) return hit.plan;
  const day = new Date().toISOString().slice(0, 10);
  if (aiDay.date !== day) aiDay = { date: day, n: 0 };
  if (++aiDay.n > AI_DAILY) return null;
  let plan = null;
  try {
    const prompt = planPrompt(text, lang, hint);
    const raw = aiModel ? await aiModel(prompt)
      : (await axios.post('https://openrouter.ai/api/v1/chat/completions', { model: MODEL, messages: [{ role: 'user', content: prompt }], temperature: 0, max_tokens: 1200 },
        { headers: { Authorization: 'Bearer ' + process.env.OPENROUTER_API_KEY, 'HTTP-Referer': 'https://xtender.ge', 'X-Title': 'xtender.ge' }, timeout: AI_TIMEOUT_MS })).data?.choices?.[0]?.message?.content;
    plan = parsePlan(raw);
  } catch (err) { console.error('search ai:', err.message); return null; }
  if (aiCache.size > 500) aiCache.clear();
  if (plan) aiCache.set(key, { at: Date.now(), plan });
  return plan;
}

// «Подходит: …» (владелец 2026-12-10, как у Google): какая услуга карточки совпала с запросом или со словами раздела, и слова запроса для выделения.
// Берём только то, что у карточки действительно написано; не совпало — «Подходит» не пишем (честнее, чем выдумывать).
const ALIAS = { handyman: ['assembly'] }; // раздел без своей отметки у компаний берёт слова соседнего («мастер на час» ← «сборка»)
const stems = q => [...new Set(find.norm(q).split(' ').filter(w => w.length >= (/[Ⴀ-ჿ]/.test(w) ? 3 : 4)))].map(w => w.slice(0, Math.max(/[Ⴀ-ჿ]/.test(w) ? 3 : 4, w.length - 2)));
const startsAny = (item, list) => find.norm(item).split(' ').some(w => list.some(x => x && w.startsWith(x)));
function mark(section, q, qStems) {
  if (!section || section.kind === 'shop') return section;
  const terms = [section.code, ...(ALIAS[section.code] || [])].flatMap(c => find.TERMS[c] || []).filter(t => !t.includes(' ') && t.length >= 3);
  const one = x => {
    const text = x.sub != null ? 'sub' : 'what', items = String(x[text] || '').split(/\s*[·;]\s*/).filter(Boolean);
    const hit = items.find(i => startsAny(i, qStems)) || items.find(i => startsAny(i, terms));
    return hit ? { ...x, reason: hit, [text]: items.filter(i => i !== hit).join(' · ') } : x;
  };
  return { ...section, firms: section.firms.map(one), people: section.people.map(one) };
}

const stepList = journey => journey.steps.map(([key, when, why]) => ({ key, when, why: why || null }));

// Одна компания или мастер — один раз на странице (владелец 2026-12-10: TrueHomeBuild стояла в трёх шагах, выбор казался меньше).
// Главный блок получает своих первым, дальше по порядку шагов; места берутся из запасных (pool) того же раздела.
// Шаг, где все уже показаны выше и мастеров нет, не показываем.
const keyOf = x => x.slug || x.ref || x.name;
function uniq(section, seen) {
  if (!section) return null;
  const take = (list, cap) => { const out = []; for (const x of list) { const k = keyOf(x); if (!k || seen.has(k)) continue; seen.add(k); out.push(x); if (out.length >= cap) break; } return out; };
  // Компании: сначала подходящие полностью (FIRMS), затем до двух «частично» (макет выдачи 2026-12-14: они идут отдельной группой).
  const firms = [...take(section.firms.filter(c => c.fit !== 'partial'), FIRMS), ...take(section.firms.filter(c => c.fit === 'partial'), PARTIAL)], people = take(section.people, PEOPLE);
  return (firms.length || people.length) ? { ...section, firms, people } : null;
}
const sectionFor = (def, lang) => (def.shop ? shopSection(def.shop, lang) : peopleSection(def.code, lang));

// Шаги из таблицы или из плана ИИ → [{ when, title, why, tender, section }]; без исполнителей — не показываем.
function buildSteps(list, sections, seen, lang) {
  return list.map((s, i) => { const section = uniq(sections[i], seen); return section && { key: s.key, when: J.WHEN[s.when][lang], title: s.title, why: s.why, tender: J.TENDER.includes(s.code), section }; }).filter(Boolean);
}

// Страница: что узнали, главный блок и шаги. ai: false — ничего не ждём у модели; если по этой задаче она нужна, pending = true
// и страница дозагрузит остальное сама (GET /search/body). found — есть ли что показать.
async function search(q, lang, { ai = true } = {}) {
  const text = String(q || '').slice(0, 200).trim();
  const out = { q: text, found: false, journey: null, main: null, steps: [], remember: [], sections: [], shops: [], tender: false, ai: false, pending: false, hl: [] };
  if (!text) return out;
  const codes = resolve(text), tableCode = codes.find(c => J.JOURNEYS[c]);
  let main = null, list = null, title = '', mainTitle = '';
  if (tableCode) {
    const j = J.JOURNEYS[tableCode];
    main = tableCode; title = j.title[lang]; mainTitle = j.main[lang]; out.remember = (J.REMEMBER[tableCode] || {})[lang] || [];
    list = stepList(j).map(s => { const def = J.STEPS[s.key]; return { key: s.key, code: def.code, shop: def.shop, when: s.when, title: def[lang][0], why: s.why ? s.why[lang] : def[lang][1] }; });
  } else if (ai) {
    const plan = await aiPlan(text, lang, codes);
    if (plan) {
      out.ai = true; out.remember = plan.remember || []; main = plan.main; title = plan.title || catOf(plan.main)[lang]; mainTitle = catOf(plan.main)[lang];
      list = plan.steps.map(s => ({ key: s.code || 'shop:' + s.shop, code: s.code, shop: s.shop, when: s.when, title: s.title || (s.code ? catOf(s.code)[lang] : ''), why: s.why }));
    }
  } else out.pending = aiEnabled();
  if (!main && codes.length) main = codes[0];
  if (!main) {
    out.shops = await soft(find.shops(text, lang), [], 'shops');
    out.found = out.shops.length > 0;
    return out;
  }
  out.tender = J.TENDER.includes(main);
  if (!list) { // ИИ не ответил или не нужен: главный блок по словарю, без шагов
    { const seenS = new Set(); out.hl = stems(text); out.sections = (await Promise.all((codes.length ? codes : [main]).slice(0, 2).map(c => peopleSection(c, lang)))).map(x => mark(uniq(x, seenS), text, out.hl)).filter(Boolean); }
    out.found = out.sections.length > 0;
    return out;
  }
  out.journey = { code: main, title, main: mainTitle };
  // Всё нужное из базы берём разом (каждая часть со своим потолком), повторы убираем уже после, по порядку на странице.
  const [rawMain, raws] = await Promise.all([peopleSection(main, lang), Promise.all(list.map(s => sectionFor(s, lang)))]);
  const seen = new Set(), mainSection = uniq(rawMain, seen), steps = buildSteps(list, raws, seen, lang);
  out.main = mainSection; out.steps = steps;
  out.hl = stems(text);
  out.main = mark(out.main, text, out.hl); out.steps.forEach(st => { st.section = mark(st.section, text, []); });
  out.found = Boolean(mainSection) || steps.length > 0;
  return out;
}

const reset = () => { cache.clear(); inflight.clear(); aiCache.clear(); aiDay = { date: '', n: 0 }; };
module.exports = { stems, search, resolve, aiPlan, parsePlan, useModel, reset, peopleSection, shopSection };
