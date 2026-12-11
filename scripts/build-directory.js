// Сборка справочника компаний (docs/directory.md): магазины и подрядчики из открытых справочников (madloba.info, yell.ge) → пачки для API.
// Данные в репозиторий не кладём: вход и выход — файлы на компьютере владельца.
//   node scripts/build-directory.js <suppliers.json> <out-dir> [exclude-phones.txt]
// suppliers.json — сборка компаний (fb pars/contacts/suppliers.json: name, segment, material_groups, phones, city, hours, website, sources …).
// exclude-phones.txt — номера, которые не берём (по строке): сайт всё равно пропустит известные номера, это лишь ускоряет.
// На выходе: <out-dir>/batch-01.json … (до 500 компаний, {"source": "directory_2026-12", "directory": […]}) и summary.json.
// Правила: берём всё, у чего есть раздел каталога (магазины, подрядчики, мебель, товары для дома, техника, аренда, девелоперы); без номера, без понятной
// услуги (в том числе лифты и записи без группы), повтор номера или сайта — пропуск.
const fs = require('fs');
const path = require('path');

const SOURCE = 'directory_2026-12';
const GROUP_TO_EXTRAS = {
  'Стройматериалы (общий ассортимент)': ['building_materials'],
  'Инструмент и оборудование': ['tools'],
  'Краски, обои, гипсокартон, потолки': ['paints'],
  'Окна, двери, стекло, замки, ограждения': ['doors_windows'],
  'Лес, фанера, изделия из дерева': ['timber', 'building_materials'],
  'Сантехника, трубы, отопление': ['plumbing_goods'],
  'Металл, арматура, металлоконструкции': ['metal'],
  'Электрика и освещение': ['electrical_goods'],
  'Полы': ['flooring'],
  'Кровля, изоляция, фасад': ['building_materials'],
  'Бетон, цемент, сухие смеси': ['building_materials'],
  'Плитка и камень': ['tiles_goods'],
  'Кирпич, блоки, ЖБИ, инертные': ['building_materials'],
};
// В этом сегменте справочник смешал аренду и магазины: «сантехника» — это товары, «леса» — аренда лесов.
const RENT_RAW = x => /сантехник/i.test(x) ? ['plumbing_goods'] : /строительные леса|леса и|лесов/i.test(x) ? ['scaffold_rental'] : /инвентар/i.test(x) ? ['tool_rental', 'scaffold_rental'] : /техник/i.test(x) && !/запчаст/i.test(x) ? ['equipment_rental']
  : /строительная компания|промышленное строительство/i.test(x) ? ['renovation'] : [];
// Проектировщики в «строительных компаниях» справочника: архитекторы, дизайн-студии, консалтинг, инженеры — не подрядчики по ремонту.
const DESIGN = /architect|архитект|design|дизайн|studio|студи|interior|интерьер|consult|консалт|engineer|инженер|არქიტექტ|დიზაინ|ინტერიერ|სტუდია/i;
const CITY_TO_AREA = { 'Тбилиси': 'tbilisi_all', 'Батуми': 'batumi', 'Кутаиси': 'kutaisi' };
const DAY = { 'Пн': 1, 'Вт': 2, 'Ср': 3, 'Чт': 4, 'Пт': 5, 'Сб': 6, 'Вс': 0 };

// «Пн–Пт: 10:00–19:00, Сб–Вс: Закрыто» → [{ d: 'mon-fri', f: '10:00', t: '19:00' }]. Неразборчивое — без часов.
function parseHours(text) {
  const out = [];
  for (const part of String(text || '').split(/,\s*(?=[А-Я][а-я]–|[А-Я][а-я]:)/)) {
    const m = /^([А-Я][а-я])(?:–([А-Я][а-я]))?:\s*(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})$/.exec(part.trim());
    if (!m || !(m[1] in DAY)) continue;
    const [, a, b, f, t] = m, from = DAY[a], to = b ? DAY[b] : from;
    const days = []; for (let d = from; ; d = (d + 1) % 7) { days.push(d); if (d === to || days.length > 7) break; }
    const set = new Set(days), key = [...set].sort().join('');
    const code = key === '0123456' ? 'mon-sun' : key === '12345' ? 'mon-fri' : key === '123456' ? 'mon-sat' : null;
    if (code) out.push({ d: code, f, t });
    else for (const d of days) if (d === 6 || d === 0) out.push({ d: d === 6 ? 'sat' : 'sun', f, t });
  }
  return out.slice(0, 4);
}

function build(list, excluded = new Set()) {
  const seenPhone = new Set(excluded), seenSite = new Set();
  const rows = [], skipped = {}, perExtra = {};
  const skip = reason => { skipped[reason] = (skipped[reason] || 0) + 1; };
  for (const c of list) {
    const segment = c.segment || '';
    let extras = [];
    if (segment === 'Подрядчики и строительные компании') extras = [DESIGN.test(c.name || '') && !/renovat|ремонт|რემონტ/i.test(c.name) ? 'design_arch' : 'renovation'];
    else if (segment === 'Поставщики материалов и оборудования') extras = [...new Set((c.material_groups || []).flatMap(g => GROUP_TO_EXTRAS[g] || []))];
    else if (segment === 'Мебель, дом, бытовая техника') extras = [...new Set((c.raw_categories || []).flatMap(x => /на заказ|изготовление/i.test(x) ? ['furniture_made'] : /^мебель$/i.test(x.trim()) ? ['furniture_shop'] : /товары для дома/i.test(x) ? ['home_goods'] : /бытовая техника/i.test(x) ? ['appliances_goods'] : []))];
    else if (segment === 'Аренда техники, лесов, инвентаря') extras = [...new Set((c.raw_categories || []).flatMap(x => RENT_RAW(x)))];
    else if (segment === 'Девелоперы') extras = ['developer'];
    else { skip('segment_not_used:' + segment); continue; }
    if (!extras.length) { skip('no_known_group'); continue; }
    const name = String(c.name || '').replace(/\s+/g, ' ').trim();
    if (name.length < 2 || /^[\d\s+().-]+$/.test(name)) { skip('bad_name'); continue; }
    const phones = (c.phones || []).map(p => String(p).replace(/\D/g, '').replace(/^995/, '')).filter(d => /^(5\d{8}|[3]\d{8})$/.test(d));
    if (!phones.length) { skip('no_phone'); continue; }
    if (phones.some(p => seenPhone.has(p))) { skip('phone_repeat'); continue; }
    const site = String(c.website || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '').toLowerCase();
    if (site && seenSite.has(site)) { skip('site_repeat'); continue; }
    phones.forEach(p => seenPhone.add(p)); if (site) seenSite.add(site);
    const areas = [...new Set(String(c.city || '').split(',').map(x => CITY_TO_AREA[x.trim()]).filter(Boolean))];
    const hours = parseHours(c.hours);
    rows.push({ name: name.slice(0, 120), phones: phones.slice(0, 3).map(p => '+995' + p), website: c.website || undefined, extras, areas, hours,
      found_where: ('Открытый справочник: ' + (Array.isArray(c.sources) ? c.sources.join(', ') : c.sources || '')).slice(0, 300),
      facts_source: (Array.isArray(c.sources) ? c.sources.join(', ') : String(c.sources || '')).slice(0, 300), facts_checked: '2026-11-14' });
    for (const e of extras) perExtra[e] = (perExtra[e] || 0) + 1;
  }
  return { rows, skipped, perExtra };
}

if (require.main === module) {
  const [input, outDir, excludeFile] = process.argv.slice(2);
  if (!input || !outDir) { console.error('usage: node scripts/build-directory.js <suppliers.json> <out-dir> [exclude-phones.txt]'); process.exit(1); }
  const excluded = new Set(excludeFile && fs.existsSync(excludeFile) ? fs.readFileSync(excludeFile, 'utf8').split(/\s+/).map(x => x.replace(/\D/g, '').slice(-9)).filter(Boolean) : []);
  const { rows, skipped, perExtra } = build(JSON.parse(fs.readFileSync(input, 'utf8')), excluded);
  fs.mkdirSync(outDir, { recursive: true });
  for (let i = 0; i * 500 < rows.length; i++) fs.writeFileSync(path.join(outDir, 'batch-' + String(i + 1).padStart(2, '0') + '.json'), JSON.stringify({ source: SOURCE, directory: rows.slice(i * 500, i * 500 + 500) }));
  // Для записей, уже загруженных как «ремонт»: переместить в «Архитекторы и дизайн» (POST /api/outreach/directory/retag, scripts/load-directory.js retag).
  const retag = rows.filter(r => r.extras[0] === 'design_arch').map(r => ({ phone: r.phones[0], extras: ['design_arch'] }));
  fs.writeFileSync(path.join(outDir, 'retag.json'), JSON.stringify({ retag }));
  const withHours = rows.filter(r => r.hours.length).length;
  const summary = { total: rows.length, design: retag.length, batches: Math.ceil(rows.length / 500), withHours, perExtra, skipped };
  fs.writeFileSync(path.join(outDir, 'summary.json'), JSON.stringify(summary, null, 1));
  console.log(JSON.stringify(summary, null, 1));
}
module.exports = { DESIGN, build, parseHours, GROUP_TO_EXTRAS, SOURCE };
