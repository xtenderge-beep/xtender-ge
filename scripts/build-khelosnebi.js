// Сборка карточек частных мастеров из объявлений (демо 2026-12-04). Данные о людях в репозиторий не кладём:
// вход и выход — файлы на компьютере владельца.
//   node scripts/build-khelosnebi.js <suppliers.csv> <contacts.csv> <exclude-phones.txt> <out.json>
// suppliers.csv — мастера из группы Facebook (поля «Имя;Телефоны;…;Категории;Цены;…;Пример текста (рус.)»),
// contacts.csv — объявления services.ss.ge / madloba.info / masteron.ge (is_company=false).
// exclude-phones.txt — номера, которые уже есть у исполнителей xtender и в карточках компаний (по строке).
// Правила (решение 04.12): только имя без фамилии; без телефона — не создаём; номер, который уже на xtender, — не
// дублируем; компании (адрес, городской номер, название фирмы) — не частники, в эти карточки не идут; цены — только
// с услугой, к которой они относятся (голое «20 лари» из комментария не показываем); текст объявления целиком не копируем.
const fs = require('fs');
const crypto = require('crypto');
const { CATS, CITIES } = require('../src/config/khelosnebi');

function parseCsv(text, sep = ';') {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"') q = true; else if (ch === sep) { row.push(cell); cell = ''; } else if (ch === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift().map(h => h.replace(/^﻿/, ''));
  return rows.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] || ''])));
}

const mobile = raw => String(raw || '').split(/[,;/]/).map(p => p.replace(/\D/g, '').replace(/^995/, '')).find(d => /^5\d{8}$/.test(d)) || null;
const catFrom = name => CATS.find(c => c.from.includes(name.trim()));
// Разделы в поле через запятую, но и в самих названиях бывают запятые: режем по запятой перед заглавной буквой.
const splitCats = s => String(s || '').replace(/,\s*$/, '').split(/,\s+(?=[А-ЯЁ])/).map(x => x.trim()).filter(Boolean);
const cityOf = raw => { const first = String(raw || '').split(',')[0].trim(); return Object.keys(CITIES).find(k => CITIES[k].from === first) || null; };
const scriptOf = s => /[Ⴀ-ჿ]/.test(s) ? 'ka' : /[А-Яа-яЁё]/.test(s) ? 'ru' : /[A-Za-z]/.test(s) ? 'en' : null;

// Компания, а не частник: городской номер, адрес, слова фирмы, латинское название из нескольких слов с большой буквы.
const COMPANY_WORDS = /\b(llc|ltd|group|georgia|company|service|services|logistics|shipping|express|cargo|trans|studio|center|centre)\b|შპს|კომპანი|ცენტრ|компани|групп|агентств|сервис|ООО/i;
function isCompany(r) {
  if (/^3\d{8}$/.test(String(r.phone || '').replace(/\D/g, '').replace(/^995/, ''))) return true;
  if (COMPANY_WORDS.test(r.name)) return true;
  if (r.source === 'madloba' && /(ул\.|пр-т|пер\.|шоссе|Грузия|График:|Компания|компания|адрес)/.test(r.text)) return true;
  return false;
}

// Имя: первое слово, если оно похоже на имя человека. Имена узнаём по данным: слово, которое стоит первым у трёх и
// более разных людей, — имя (გიორგი, Giorgi, დათო); служебные слова (родительный падеж на -ის, названия работ) — нет.
const NOT_NAMES = new Set(['ავეჯის', 'ტვირთის', 'სანტექნიკოსი', 'ელექტრიკოსი', 'ხელოსანი', 'მასტერი', 'კონდიციონერის', 'xelosani', 'master', 'usta', 'мастер', 'сантехник', 'электрик', 'грузчики', 'перевозка', 'ремонт', 'уборка', 'ევაკუატორი', 'გადაზიდვა', 'დასუფთავება', 'რემონტი', 'анонимный', 'editor', 'admin', 'user', 'participant', 'участник', 'facebook']);
const word = s => String(s || '').trim().split(/\s+/)[0] || '';
// Ключ имени одинаков для გიორგი и Giorgi: грузинское — латиницей.
const KA = 'აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ'.split('');
const LAT = ['a', 'b', 'g', 'd', 'e', 'v', 'z', 't', 'i', 'k', 'l', 'm', 'n', 'o', 'p', 'zh', 'r', 's', 't', 'u', 'p', 'k', 'gh', 'q', 'sh', 'ch', 'ts', 'dz', 'ts', 'ch', 'kh', 'j', 'h'];
const nameKey = w => w.toLowerCase().split('').map(ch => { const i = KA.indexOf(ch); return i < 0 ? ch : LAT[i]; }).join('').replace(/x/g, 'kh');
const looksLikeName = w => /^[ა-ჺA-Za-zА-Яа-яЁё]{3,12}$/.test(w) && !/ის$/.test(w) && !NOT_NAMES.has(w.toLowerCase());
// Грузинский без заглавных: toUpperCase дал бы буквы мтаврули.
const cap = w => /[ა-ჺ]/.test(w) ? w : w[0].toUpperCase() + w.slice(1).toLowerCase();

function titlesOf(whatHeDoes) {
  // «Раздел: заголовок объявления (от 1500 ₾) | …» → заголовки (короткие, без телефона) и цена при заголовке.
  const out = [];
  for (const part of String(whatHeDoes || '').split('|')) {
    const m = part.match(/^\s*([^:]*?):\s*(.+)$/); if (!m) continue;
    // Заголовок помним с разделом объявления: в списке «Грузчики» — только заголовки про грузчиков.
    const cats = [...new Set(splitCats(m[1]).map(catFrom).filter(Boolean).map(c => c.code))];
    let t = m[2].trim(); let price = null;
    const p = t.match(/\(от\s*(\d{1,6})\s*₾\)\s*$/); if (p) { price = Number(p[1]) >= 5 ? Number(p[1]) : null; t = t.slice(0, p.index).trim(); } // «от 1 ₾» — заглушка, не цена
    t = t.replace(/[\d\s+()-]{9,}/g, ' ').replace(/\s+/g, ' ').trim();
    if (t.length < 6 || t.length > 70) continue;
    if (out.some(o => o.text.toLowerCase() === t.toLowerCase())) continue;
    out.push({ text: t, lang: scriptOf(t), cats, ...(price ? { from: price } : {}) });
  }
  return out.slice(0, 6);
}
const yearsOf = text => { const m = String(text || '').match(/(\d{1,2})\s*(?:-?\s*წლიანი|\s*წლის|\s*წელი|\+?\s*лет|\s*years)/i); const y = m ? Number(m[1]) : 0; return y >= 2 && y <= 50 ? y : null; };

function main([suppliersPath, contactsPath, excludePath, outPath]) {
  const exclude = new Set(fs.readFileSync(excludePath, 'utf8').split(/\s+/).map(mobile).filter(Boolean));
  const raw = [];
  for (const r of parseCsv(fs.readFileSync(suppliersPath, 'utf8'))) {
    raw.push({ source: 'fb', name: r['Имя'], phone: mobile(r['Телефоны']), cats: splitCats(r['Категории']), city: 'tbilisi', districts: [],
      text: r['Пример текста (рус.)'], titles: [], responses: Number(r['Откликов']) || 0 });
  }
  for (const r of parseCsv(fs.readFileSync(contactsPath, 'utf8'))) {
    if (r.is_company !== 'false') continue;
    const source = /^services\.ss\.ge/.test(r.source_title) ? 'ss' : /^madloba/.test(r.source_title) ? 'madloba' : /^masteron/.test(r.source_title) ? 'masteron' : 'other';
    raw.push({ source, name: r.name, phone: mobile(r.phone) || r.phone, cats: splitCats(r.category_names), city: cityOf(r.city), districts: r.districts ? r.districts.split(',').map(s => s.trim()).filter(Boolean) : [],
      text: r.text, titles: titlesOf(r.what_he_does), vehicle: r.vehicle && !/не указано/.test(r.vehicle) ? r.vehicle : null });
  }
  const stats = { input: raw.length, noPhone: 0, company: 0, onXtender: 0, noCategory: 0, otherCity: 0, merged: 0 };
  // Частота первых слов — словарь имён.
  const firstCount = new Map();
  for (const r of raw) { const w = nameKey(word(r.name)); if (looksLikeName(word(r.name))) firstCount.set(w, (firstCount.get(w) || 0) + 1); }
  const isName = w => looksLikeName(w) && (firstCount.get(nameKey(w)) || 0) >= 3;

  const byPhone = new Map();
  for (const r of raw) {
    if (isCompany(r)) { stats.company++; continue; }
    const phone = mobile(r.phone);
    if (!phone) { stats.noPhone++; continue; }
    if (exclude.has(phone)) { stats.onXtender++; continue; }
    const cats = [...new Set(r.cats.map(catFrom).filter(Boolean).map(c => c.code))];
    if (!cats.length) { stats.noCategory++; continue; }
    if (!r.city) { stats.otherCity++; continue; }
    // Имя из Facebook: комментарий мог написать знакомый мастера («позвоните Ираклию»). Берём имя автора, только если
    // в тексте нет другого имени или есть его собственное.
    let first = word(r.name);
    if (!isName(first)) first = null;
    if (first && r.source === 'fb') {
      const words = String(r.text || '').split(/[^ა-ჺA-Za-zА-Яа-яЁё]+/).filter(Boolean);
      const own = words.some(w => nameKey(w) === nameKey(first));
      const other = words.some(w => isName(w) && nameKey(w) !== nameKey(first));
      if (other && !own) first = null;
    }
    const item = { phone, name: first ? cap(first) : null, cats, city: r.city, districts: r.districts, titles: r.titles, years: yearsOf(r.text),
      sources: [r.source], responses: r.responses || 0, ...(r.vehicle ? { vehicle: r.vehicle } : {}) };
    const prev = byPhone.get(phone);
    if (!prev) { byPhone.set(phone, item); continue; }
    stats.merged++;
    prev.cats = [...new Set([...prev.cats, ...item.cats])];
    prev.titles = [...prev.titles, ...item.titles.filter(t => !prev.titles.some(p => p.text === t.text))].slice(0, 6);
    prev.name = prev.name || item.name; prev.years = prev.years || item.years; prev.sources = [...new Set([...prev.sources, ...item.sources])];
    prev.responses += item.responses; prev.districts = [...new Set([...prev.districts, ...item.districts])];
  }
  // Один человек с несколькими номерами (то же имя и те же объявления) — одна карточка, первый номер.
  const seen = new Map();
  for (const [phone, m] of [...byPhone.entries()]) {
    if (!m.titles.length) continue;
    const key = (m.name || '') + '|' + m.titles.map(t => t.text).sort().join('/');
    const first = seen.get(key);
    if (!first) { seen.set(key, m); continue; }
    first.cats = [...new Set([...first.cats, ...m.cats])]; first.years = first.years || m.years;
    byPhone.delete(phone); stats.sameAd = (stats.sameAd || 0) + 1;
  }
  const salt = 'xtender-khelosani';
  const masters = [...byPhone.values()].map(m => ({ id: crypto.createHash('sha1').update(salt + m.phone).digest('hex').slice(0, 10), ...m }));
  fs.writeFileSync(outPath, JSON.stringify({ built: new Date().toISOString(), stats, masters }, null, 1));
  console.log(JSON.stringify({ ...stats, masters: masters.length }));
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { parseCsv, mobile, titlesOf, yearsOf, isCompany, splitCats };
