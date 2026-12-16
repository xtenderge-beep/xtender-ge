// Рубрики справочника (yell.ge: «КРАСКИ, ЛАКИ - ПРОДАЖА») → подписи «что продаёт» в src/config/company-terms.json для компаний,
// которых там ещё нет (нет профиля и сайт не читали). Привязка к карточке — по первому телефону, адрес карточки (slug) — как у
// listing/companyPage; неоднозначный адрес (два одинаковых) пропускаем, чтобы не приписать товары чужой компании.
//   node scripts/add-rubric-terms.js <suppliers.json>
const fs = require('fs'), path = require('path');
const { build } = require('./build-directory');
const { baseSlug } = require('../src/services/companyPage.service');
const { PROFILES } = require('../src/config/company-profiles');
const file = path.join(__dirname, '../src/config/company-terms.json');
const input = process.argv[2];
if (!input) { console.error('usage: node scripts/add-rubric-terms.js <suppliers.json>'); process.exit(1); }
const list = JSON.parse(fs.readFileSync(input, 'utf8'));
const digits = p => String(p).replace(/\D/g, '').replace(/^995/, '');
const label = s => { const t = s.toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };
const cats = c => String(c.text || '').split(' | ').map(s => s.trim()).filter(s => s.length >= 3 && s.length <= 70 && s === s.toUpperCase() && /[А-ЯA-Z]{3}/.test(s) && !s.startsWith('🛒'));
const byPhone = new Map();
for (const c of list) { const k = cats(c); if (k.length) for (const p of c.phones || []) byPhone.set(digits(p), k); }
const { rows } = build(list, new Set());
const count = new Map(rows.map(r => baseSlug(r.name, r.website)).reduce((m, s) => m.set(s, (m.get(s) || 0) + 1), new Map()));
const data = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
let added = 0, ambiguous = 0;
for (const r of rows) {
  const k = byPhone.get(digits(r.phones[0]));
  if (!k) continue;
  const slug = baseSlug(r.name, r.website);
  if (PROFILES[slug] || data[slug]) continue;
  if (count.get(slug) > 1) { ambiguous++; continue; }
  data[slug] = { site: '', source: 'yell.ge', read: '2026-12-16', terms: [], ru: [...new Set(k.map(label))].slice(0, 15), rubric: true };
  added++;
}
fs.writeFileSync(file, JSON.stringify(data, null, 1));
console.log('добавлено компаний:', added, 'пропущено из-за одинакового адреса:', ambiguous, 'всего в файле:', Object.keys(data).length);
