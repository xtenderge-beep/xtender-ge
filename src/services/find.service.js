// Поиск в шапке (2026-12-04, демо): человек печатает «сант», «santeqniki», «სანტ», «plumber» — сразу видит людей с
// кнопками «Позвонить» и WhatsApp. Разделы — по словам из config/find-words.js; люди — частные мастера и подключённые
// (khelosnebi.service), компании — карточки каталога, чьи услуги подходят под те же слова. Номера здесь не отдаём:
// они открываются кнопкой после кода из SMS, один раз за визит (как на карточках).
const WORDS = require('../config/find-words');
const TASKS = require('../config/find-tasks');
const { CATS } = require('../config/khelosnebi');
const khelosnebi = require('./khelosnebi.service');

const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}\s-]+/gu, ' ').replace(/\s+/g, ' ').trim();
const TERMS = Object.fromEntries(Object.entries(WORDS).map(([code, list]) => [code, list.map(norm)]));
// Язык общения из запроса: «по-русски», «english», «რუსულ».
const SPEAKS = [['ru', /по-?русск|русскоговор|\brus|რუსულ/], ['en', /по-?англ|english|\beng\b|ინგლისურ/], ['ka', /по-?грузин|georgian|ქართულ/]];
const SHOPS = /магазин|стройматериал|краск|инструмент|товар|арматур|shop|store|მაღაზ|მასალ/i;

// Насколько слово запроса похоже на слово раздела: начало одного — начало другого (не короче трёх букв).
function wordScore(w, t) {
  if (w.length < 3 || t.length < 3) return 0;
  if (t.startsWith(w)) return w.length;
  if (w.startsWith(t)) return t.length;
  return 0;
}
function catScores(text) {
  const q = norm(text), words = q.split(' ').filter(Boolean), out = {};
  for (const [code, terms] of Object.entries(TERMS)) {
    let best = 0;
    for (const t of terms) {
      if (t.includes(' ')) { if (q.includes(t)) best = Math.max(best, t.length + 3); continue; }
      for (const w of words) best = Math.max(best, wordScore(w, t));
    }
    if (best) out[code] = best;
  }
  return out;
}

async function companies(codes, lang, limit) {
  if (!codes.length) return [];
  let cards = [];
  try { cards = await require('./catalogPages.service').cards(lang); } catch (err) { console.error('find companies:', err.message); return []; }
  return cards.map(c => {
    const text = [c.services, c.extrasText].join(' · ');
    const own = catScores(text), hit = codes.filter(code => own[code]).length;
    return { c, hit, shop: SHOPS.test(text) && !/ремонт|монтаж|установ|მონტაჟ|შეკეთ|install|repair/i.test(text) };
  }).filter(x => x.hit && !x.shop).sort((a, b) => b.hit - a.hit || Number(!!b.c.from) - Number(!!a.c.from)).slice(0, limit)
    .map(({ c }) => ({ ref: c.unconfirmed ? 'c' + c.slug : c.masterId ? 'm' + c.masterId : null, kind: 'company', name: c.name, what: c.services, from: c.from || '', note: '', href: c.href, langs: [], wa: '', canWa: c.wa !== false }));
}

// Подсказки готовыми задачами (config/find-tasks.js): каждое слово запроса — начало какого-то слова фразы.
const taskText = (t, lang) => t[lang] || t.ru;
function suggest(q, lang, limit = 5) {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return TASKS.filter(t => t.top).map(t => ({ text: taskText(t, lang), code: t.code }));
  return TASKS.map(t => {
    const own = norm(taskText(t, lang)).split(' ');
    const ok = words.every(w => own.some(x => x.startsWith(w) || (w.length >= 4 && w.startsWith(x) && x.length >= 3)));
    return ok ? { text: taskText(t, lang), code: t.code } : null;
  }).filter(Boolean).slice(0, limit);
}
// Выбранная подсказка — точно свой раздел, без угадывания по словам.
const exactTask = q => { const n = norm(q); return n ? TASKS.find(t => ['ru', 'ka', 'en'].some(l => norm(t[l]) === n)) : null; };

// Товары: «цемент», «краска», «смеситель» — страницы магазинов каталога (config/home-groups.js, SHOPS). Только по их словам, не по
// названиям: «сантехник» ищет мастера, а не магазин сантехники. Страница без достаточного числа компаний в каталог не попадает.
async function shops(text, lang) {
  const words = [...new Set(norm(text).split(' ').filter(w => w.length >= 3))];
  if (!words.length) return [];
  const { PAGES } = require('../config/catalog-pages'), HG = require('../config/home-groups');
  const hit = PAGES.filter(p => HG.SHOPS.includes(p.slug) && norm(p.words).split(' ').some(t => words.some(w => wordScore(w, t))));
  if (!hit.length) return [];
  let index = [];
  try { index = await require('./catalogPages.service').index(lang); } catch (err) { console.error('find shops:', err.message); return []; }
  return hit.map(p => index.find(x => x.slug === p.slug)).filter(Boolean).slice(0, 2).map(({ name, n, href }) => ({ name, n, href }));
}

async function find(query, lang, { wide = false } = {}) {
  const q = String(query || '').slice(0, 400);
  if (!q.trim()) return { q, tender: true, sections: [], shops: [], people: [], tasks: suggest('', lang) };
  const scores = catScores(q), top = Math.max(0, ...Object.values(scores)), task = exactTask(q);
  if (task) scores[task.code] = top + 10;
  const codes = task ? [task.code] : Object.keys(scores).filter(code => scores[code] >= Math.max(3, top * 0.8)).sort((a, b) => scores[b] - scores[a]).slice(0, 3);
  const speaks = (SPEAKS.find(([, re]) => re.test(norm(q))) || [])[0] || null;
  let firmsBy = {};
  try { firmsBy = await require('./listing.service').countsByCategory(); } catch (err) { console.error('find firms:', err.message); }
  const sections = await Promise.all(codes.map(async code => ({ code, name: CATS.find(c => c.code === code)[lang], n: await khelosnebi.countIn(code), f: firmsBy[code] || 0, href: khelosnebi.listHref(code, lang) })));
  const people = await khelosnebi.findPeople(codes, lang, { speaks, limit: wide ? 20 : 10 });
  const firms = await companies(codes, lang, wide ? 8 : 4);
  // По заявке сейчас подбираем только переезд, грузчиков и вывоз мусора (владелец 2026-12-04: подписаны только
  // они); по остальным разделам человек звонит сам. tender — можно ли эту задачу отправить заявкой.
  return { q, shops: task ? [] : await shops(q, lang), tasks: task ? [] : suggest(q, lang), tender: task ? ['movers', 'junk'].includes(task.code) : !codes.length || Boolean(scores.movers || scores.junk), sections: sections.filter(s => s.n || s.f), people: [...people.filter(p => p.kind === 'xtender'), ...firms, ...people.filter(p => p.kind !== 'xtender')].slice(0, wide ? 20 : 12) };
}

module.exports = { find, catScores, norm, suggest, exactTask, shops, TERMS };
