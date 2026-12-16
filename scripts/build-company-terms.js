// Из результата scripts/read-company-sites.js — файл подписей для поиска src/config/company-terms.json: ключ — адрес карточки компании (slug),
// значение — сайт, дата чтения и подписи (что продаёт). Берутся только прочитанные сайты, где нашлось от трёх подписей.
// Уже сделанный перевод (ru, en) из прежнего файла сохраняется для тех же подписей.
//   node scripts/build-company-terms.js <sites.json> [min=3]
const fs = require('fs'), path = require('path');
const { baseSlug } = require('../src/services/companyPage.service');
const out = path.join(__dirname, '../src/config/company-terms.json');
const [input, minArg] = process.argv.slice(2), min = Number(minArg) || 3;
if (!input) { console.error('usage: node scripts/build-company-terms.js <sites.json> [min]'); process.exit(1); }
const old = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {};
const res = {};
for (const r of JSON.parse(fs.readFileSync(input, 'utf8'))) {
  if (r.status !== 'ok' || (r.terms || []).length < min) continue;
  const slug = baseSlug(r.name, 'https://' + r.site);
  if (res[slug]) continue;
  const prev = old[slug], same = prev && JSON.stringify(prev.terms) === JSON.stringify(r.terms);
  res[slug] = { site: r.site, source: r.source, read: r.read, terms: r.terms, ...(same && prev.ru ? { ru: prev.ru, en: prev.en } : {}) };
}
fs.writeFileSync(out, JSON.stringify(res, null, 1));
console.log('компаний с подписями:', Object.keys(res).length, 'файл:', out);
