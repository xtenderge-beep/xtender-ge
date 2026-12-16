// Чтение сайтов компаний справочника: «что продаёт» (этап 3 плана docs/company-enrichment-system-plan.md, пилот 2026-12-16).
// Берёт у каждой компании с СВОИМ сайтом только короткие подписи: пункты меню и заголовки главной страницы (название товара или раздела,
// до шести слов). Абзацы и описания не читаем и не сохраняем. Вежливо: robots.txt уважаем, один запрос к сайту, четыре сайта одновременно,
// своё имя в заголовке, ограничение по времени. Результат — файл с подписями и адресом источника; в базу и на сайт сам ничего не пишет.
//   node scripts/read-company-sites.js <suppliers.json> <out.json> [сколько=300]
const fs = require('fs');
const { build } = require('./build-directory');

const UA = 'xtender.ge-catalog-check (+https://xtender.ge)';
const SOCIAL = /facebook|instagram|youtube|tiktok|olx|ss\.ge|myauto|yell\.ge|madloba|t\.me|wa\.me|linkedin|google\./i;
// Подписи, которые ничего не говорят о товаре.
const GENERIC = /^(главная|home|მთავარი|о нас|о компании|about( us)?|ჩვენ შესახებ|ჩვენს შესახებ|контакты?|contacts?|contact us|კონტაქტი|блог|blog|ბლოგი|новости|news|სიახლეები|корзина|cart|კალათა|войти|login|sign in|регистрация|register|поиск|search|меню|menu|вакансии|careers|ვაკანსია|акции|sale|offers|rus|eng|geo|ka|en|ru|ქარ|рус|все|all|more|read more|ყველა|მეტი|подробнее|скачать|download|faq|партнёры|partners|პარტნიორები|отзывы|reviews|галерея|gallery|გალერეა|проекты|projects|პროექტები|услуги|services|სერვისები|продукция|products|პროდუქცია|каталог|catalog|catalogue|კატალოგი|доставка|delivery|მიტანა|оплата|payment|политика|privacy|terms|cookie|cookies|skip to content|перейти|ხშირად დასმული კითხვები|languages|toggle website search|email protected|all rights reserved|skip to main content|my account|wishlist|compare|checkout|shop|store|магазин|სრულად|ყველას ნახვა|ყველა პროდუქცია|იხილეთ დეტალები|გაიგე მეტი|დაგვიკავშირდით|შესვლა|mail|thank you|english|ფასი|დარეკვა|ნახვა|პროდუქტები|პროდუქციის ნახვა|კატალოგის ნახვა|სრულად ნახვა|ვაკანსია|სიახლე|აქციები)$/i;
const text = h => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>|<noscript[\s\S]*?<\/noscript>|<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#8211;|&ndash;/g, '–').replace(/&[a-z#0-9]+;/g, ' ').replace(/\s+/g, ' ').trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hostOf = u => { try { return new URL(/^https?:/i.test(u) ? u : 'https://' + u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };

async function get(url, ms = 12000) {
  const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(ms), headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'ka,ru,en' } });
  if (!r.ok) return { status: r.status, body: '' };
  const type = r.headers.get('content-type') || '';
  if (type && !/html|xml|text/i.test(type)) return { status: r.status, body: '' };
  return { status: r.status, body: (await r.text()).slice(0, 600000), url: r.url };
}
// robots.txt: закрыто ли всё для всех (Disallow: / у User-agent: *).
async function allowed(origin) {
  try {
    const { body } = await get(origin + '/robots.txt', 6000);
    let star = false;
    for (const line of body.split(/\r?\n/)) {
      const l = line.replace(/#.*/, '').trim();
      if (/^user-agent:/i.test(l)) star = /:\s*\*\s*$/.test(l);
      else if (star && /^disallow:\s*\/\s*$/i.test(l)) return false;
    }
  } catch (e) { /* нет robots.txt — можно */ }
  return true;
}
const clean = s => s.replace(/\s+\d+\s*(პროდუქტი|პროდუქცია|ხელსაწყო|products?|items?|шт\.?|товаров?)?\s*$/iu, '').replace(/^\d+\s*[–-]\s*/, '').trim();
const clip = s => clean(s.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').trim());
const good = s => s.length >= 3 && s.length <= 48 && s.split(' ').length <= 6 && !GENERIC.test(s) && !/@|https?:|www\.|\d{5,}|^[^\p{L}]*\d+[^\p{L}]*$|email protected|all rights|web development|developed by|powered by|©|copyright|toggle|languages/iu.test(s) && /\p{L}{3}/u.test(s);

// Подписи меню, разделов каталога и заголовков главной страницы: ссылки внутри меню и ссылки на разделы товаров (адрес с catalog,
// category, product, shop и т.п.) со всей страницы, затем заголовки. Первыми идут разделы каталога: они ближе всего к «что продаёт».
function labels(html) {
  const cat = [], menu = [], heads = [];
  const navs = [...html.matchAll(/<(nav|header|ul|div)\b[^>]*(?:menu|nav|catalog|categor)[^>]*>[\s\S]{0,20000}?<\/\1>/gi)].map(m => m[0]).join(' ') || (html.match(/<(nav|header)[\s\S]*?<\/\1>/i) || [''])[0];
  for (const m of navs.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) menu.push(clip(text(m[1])));
  for (const m of html.matchAll(/<a\b[^>]*href="([^"#]*(?:catalog|categor|product|shop|kategor|collection|cat[-_/=]|produqcia|produkcia|პროდუქცია|კატეგორია)[^"#]*)"[^>]*>([\s\S]*?)<\/a>/gi)) cat.push(clip(text(m[2])));
  for (const m of html.matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) heads.push(clip(text(m[2])));
  const seen = new Set(), res = [];
  for (const s of [...cat, ...menu, ...heads]) { const k = s.toLowerCase(); if (good(s) && !seen.has(k)) { seen.add(k); res.push(s); } }
  return res.slice(0, 30);
}

async function readOne(c) {
  const host = hostOf(c.website), origin = 'https://' + host;
  const rec = { name: c.name, site: host, extras: c.extras, read: new Date().toISOString().slice(0, 10) };
  try {
    if (!(await allowed(origin))) return { ...rec, status: 'robots' };
    let page;
    try { page = await get(origin + '/', 20000); } catch (e) { page = await get('http://' + host + '/', 20000); }
    if (!page.body && page.status === 404) { try { page = await get('https://www.' + host + '/', 15000); } catch (e) { /* остаётся 404 */ } }
    if (!page.body) return { ...rec, status: 'http-' + page.status };
    const terms = labels(page.body);
    return { ...rec, status: terms.length ? 'ok' : 'empty', source: page.url || origin + '/', title: clip(text((page.body.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [, ''])[1])).slice(0, 80), terms };
  } catch (e) { return { ...rec, status: 'error:' + String((e.cause && e.cause.code) || e.name || e.message).slice(0, 30) }; }
}

async function main() {
  const [input, outFile, limitArg] = process.argv.slice(2);
  if (!input || !outFile) { console.error('usage: node scripts/read-company-sites.js <suppliers.json> <out.json> [limit]'); process.exit(1); }
  const limit = Number(limitArg) || 300;
  const { rows } = build(JSON.parse(fs.readFileSync(input, 'utf8')), new Set());
  const seenHost = new Set(), list = [];
  // Разные разделы поровну: берём по кругу из каждого раздела, чтобы пробная партия не оказалась одним магазином.
  const by = new Map();
  for (const r of rows) {
    const h = hostOf(r.website || '');
    if (!h || SOCIAL.test(h) || seenHost.has(h)) continue;
    seenHost.add(h);
    (by.get(r.extras[0]) || by.set(r.extras[0], []).get(r.extras[0])).push(r);
  }
  for (let i = 0; list.length < limit; i++) { let any = false; for (const g of by.values()) if (g[i] && list.length < limit) { list.push(g[i]); any = true; } if (!any) break; }
  console.log('сайтов к чтению:', list.length, 'из разделов:', by.size);
  const results = []; let next = 0;
  const worker = async () => { while (next < list.length) { const i = next++; results[i] = await readOne(list[i]); await sleep(300); if (i % 25 === 0) console.log(i + '/' + list.length); } };
  await Promise.all([1, 2, 3, 4].map(worker));
  fs.writeFileSync(outFile, JSON.stringify(results, null, 1));
  const count = {}; results.forEach(r => { count[r.status] = (count[r.status] || 0) + 1; });
  console.log(JSON.stringify(count));
}
if (require.main === module) main();
module.exports = { labels, good };
