// Частные мастера из открытых объявлений (владелец дал «да» на выкладку 2026-12-04).
// Списки «раздел × город» /khelosnebi/<раздел>[/<город>] — главный вход из поиска: открыты от MIN мастеров.
// Карточка /khelosani/<id>: имя без фамилии, разделы, город, заголовки и цены из его объявления, опыт; номер скрыт и
// открывается клиенту после кода из SMS (как у компаний), каждое открытие записывается; пометка «не подтверждено» и
// «это я — удалить / исправить». Карточка открыта поиску, только если в ней достаточно своего (OWN).
// Данные о людях в открытом репозитории не лежат: сборку (scripts/build-khelosnebi.js) загружают в таблицу
// khelosani_masters через /api/outreach/khelosnebi. Пусто — разделов нет, маршруты отдают 404.
const fs = require('fs');
const titleTr = require('./titleTranslation.service');
const SEO = require('../config/khelosnebi-seo');
const masterReview = require('./masterReview.service');
const masterMedia = require('./masterMedia.service');
const { maskPhones } = require('../config/phoneInText');
const pool = require('../config/db');
const { CATS, CITIES, MIN, COPY, splitMachinery, GROUP_SLUG, SERVICES, DISTRICTS, districtsIn, VISIT_CATS, VISIT_RE, ORDER_CATS, UI } = require('../config/khelosnebi');
const { localizedPath } = require('../config/seo');

const LANGS = ['ka', 'ru', 'en'];
const ID_RE = /^[a-f0-9]{10}$/;
// Карточка исполнителя, подключённого к xtender: m<id из masters>.
const CARD_RE = /^(?:[a-f0-9]{10}|m\d{1,7})$/;
// Услуги xtender (master_services.service_type) → разделы мастеров. Компании со своей страницей (public_slug) — не здесь.
const FROM_SERVICE = { van: 'movers', movers: 'movers', junk: 'junk', tow: 'tow', bucket_lift: 'lifts',
  svc_0f371fff20fd: 'heating', svc_b71502cded72: 'heating', svc_3de90fdb369e: 'cleaning', svc_46a85ceac266: 'windows', svc_57ef6dcbb18e: 'plaster',
  svc_832f3c04e658: 'demolition', svc_a5321928d441: 'roofing', svc_cab27219d964: 'renovation', svc_cce8104aabd0: 'electric',
  svc_ce5bac031194: 'assembly', svc_ddf01aac1746: 'plumbing', svc_faf66a8924d6: 'tiles' };
// Своё описание подключённого исполнителя от стольких знаков (или одобренный отзыв) — карточка в поиске.
const OWN_TEXT = 80;
// Разделы, где заявку разошлют исполнителям (подписаны только они, владелец 2026-12-04); в остальных — звонок самому.
const TENDER = ['movers', 'junk'];
// Своё содержание карточки: заголовки объявлений (до трёх), цена при услуге, опыт. От OWN — открыта поиску.
const OWN = 4;
// Мастеров на странице раздела (как у Яндекс Исполнителей — постранично).
const PER = 20;

// Постоянный порядок «соседей» (не меняется от запуска к запуску) и обрезка текста по словам.
const hash32 = text => { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const clip = (text, n) => (text.length <= n ? text : text.slice(0, n - 1).replace(/\s+\S*$/, '').replace(/[.,;:!?\s]+$/, '') + '…');
// Сколько дней подключённый исполнитель считается новым (блок «Новые на xtender» в разделе и на странице услуги).
const FRESH_DAYS = 90, FRESH_MAX = 8;

let cache = null, cacheAt = 0;
async function all() {
  if (cache && Date.now() - cacheAt < 10 * 60 * 1000) return cache;
  let masters = [];
  // На сайте — таблица khelosani_masters (загрузка через /api/outreach/khelosnebi); KHELOSNEBI_FILE — для показа на компьютере.
  try { masters = (await pool.query('SELECT data FROM khelosani_masters WHERE removed_at IS NULL')).rows.map(r => (typeof r.data === 'string' ? JSON.parse(r.data) : r.data)); } catch (_) { masters = []; }
  const file = process.env.KHELOSNEBI_FILE;
  if (!masters.length && file && fs.existsSync(file)) masters = JSON.parse(fs.readFileSync(file, 'utf8')).masters || [];
  // Номер уже у исполнителя xtender или в карточке компании — не дублируем (проверка на живой базе, не только при сборке).
  const taken = new Set();
  try {
    for (const r of (await pool.query('SELECT phone FROM masters WHERE phone IS NOT NULL')).rows) taken.add(String(r.phone).replace(/\D/g, '').slice(-9));
    for (const r of (await pool.query('SELECT phone FROM outreach_prospects WHERE phone IS NOT NULL')).rows) taken.add(String(r.phone).replace(/\D/g, '').slice(-9));
    for (const r of (await pool.query("SELECT master_id FROM khelosani_events WHERE kind = 'removed'")).rows) taken.add('id:' + r.master_id);
  } catch (_) { /* таблиц может не быть в тестовой базе */ }
  await titleTr.load();
  await masterReview.load();
  await masterMedia.load(true);
  // Страницы, которые мастер подтвердил кодом из SMS на свой номер (ownerOf).
  const claimed = new Set();
  try { for (const r of (await pool.query("SELECT DISTINCT master_id FROM khelosani_events WHERE kind = 'claimed'")).rows) claimed.add(r.master_id); } catch (_) { /* нет таблицы */ }
  cache = [...await registered(), ...masters.filter(m => m && m.phone && !taken.has(m.phone) && !taken.has('id:' + m.id)).map(splitMachinery)].map(m => enrich({ ...m, claimed: claimed.has(m.id) }));
  cacheAt = Date.now();
  return cache;
}

// Загрузка сборки (scripts/build-khelosnebi.js) частями: проверяем поля, пишем или обновляем по id.
const CAT_CODES = new Set(CATS.map(c => c.code));
function cleanMaster(m) {
  if (!m || !ID_RE.test(String(m.id || '')) || !/^5\d{8}$/.test(String(m.phone || '')) || !CITIES[m.city]) return null;
  const cats = (Array.isArray(m.cats) ? m.cats : []).filter(c => CAT_CODES.has(c));
  if (!cats.length) return null;
  const str = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const titles = (Array.isArray(m.titles) ? m.titles : []).slice(0, 6).map(t => ({ text: str(t && t.text, 80), cats: (Array.isArray(t && t.cats) ? t.cats : []).filter(c => CAT_CODES.has(c)),
    ...(t && Number.isInteger(t.from) && t.from >= 5 && t.from < 1000000 ? { from: t.from } : {}) })).filter(t => t.text);
  const name = m.name && /^[ა-ჺA-Za-zА-Яа-яЁё]{2,15}$/.test(m.name) ? m.name : null;
  // Районы — slug-и из DISTRICTS (config/khelosnebi.js): источник пишет их словами («Сабуртало, Ваке»).
  const districts = m.city === 'tbilisi' ? districtsIn(...(Array.isArray(m.districts) ? m.districts.map(String) : [])) : [];
  return { id: m.id, phone: m.phone, name, cats, city: m.city, districts, titles, years: Number.isInteger(m.years) && m.years > 0 && m.years < 60 ? m.years : null,
    sources: (Array.isArray(m.sources) ? m.sources : []).filter(x => /^[a-z]{2,10}$/.test(x)), responses: Number.isInteger(m.responses) ? Math.min(m.responses, 999) : 0 };
}
async function importMasters(list, remove = []) {
  if (!Array.isArray(list) || list.length > 500) return { error: 'list', message: 'Send up to 500 masters in "masters".' };
  // Убрать карточки, которых нет в новой сборке (склеенные повторы и т.п.).
  const gone = (Array.isArray(remove) ? remove : []).filter(id => ID_RE.test(String(id))).slice(0, 2000);
  let removed = 0;
  for (const id of gone) removed += (await pool.query('UPDATE khelosani_masters SET removed_at = NOW() WHERE id = $1 AND removed_at IS NULL', [id])).rowCount || 0;
  let saved = 0; const skipped = [];
  for (const [i, raw] of list.entries()) {
    const m = cleanMaster(raw);
    if (!m) { skipped.push(i); continue; }
    await pool.query(`INSERT INTO khelosani_masters (id, phone, data) VALUES ($1, $2, $3::jsonb)
      ON CONFLICT (id) DO UPDATE SET phone = EXCLUDED.phone, data = EXCLUDED.data, updated_at = NOW()`, [m.id, m.phone, JSON.stringify(m)]);
    saved++;
  }
  cache = null;
  return { saved, skipped, removed };
}
const reset = () => { cache = null; };

// Исполнители, подключённые к xtender (masters): описание и языки — их собственные, номер — через /api/masters/<id>/reveal-phone.
async function registered() {
  try {
    const rows = (await pool.query(`SELECT m.id, m.name, m.display_name_override, m.phone, m.description, m.description_translations, m.spoken_languages, m.avatar_url, m.created_at, c.slug AS city
      FROM masters m LEFT JOIN cities c ON c.id = m.city_id
      WHERE m.is_active = true AND COALESCE(m.is_banned, false) = false AND COALESCE(m.is_technical, false) = false AND m.public_slug IS NULL`)).rows;
    if (!rows.length) return [];
    const services = new Map();
    // Основная услуга модератора — первой: по ней раздел карточки, её крошки и заголовок.
    for (const r of (await pool.query('SELECT master_id, service_type FROM master_services ORDER BY is_primary DESC')).rows) {
      if (!services.has(r.master_id)) services.set(r.master_id, []);
      services.get(r.master_id).push(r.service_type);
    }
    const reviews = new Map();
    try { for (const r of (await pool.query("SELECT master_id, COUNT(*)::int AS n FROM master_reviews WHERE is_approved = true GROUP BY master_id")).rows) reviews.set(r.master_id, r.n); } catch (_) { /* нет таблицы в тесте */ }
    // Районы, где берёт заказы (форма /join, master_districts).
    const areas = new Map();
    try {
      for (const r of (await pool.query('SELECT md.master_id, d.slug FROM master_districts md JOIN districts d ON d.id = md.district_id')).rows) {
        if (!areas.has(r.master_id)) areas.set(r.master_id, []);
        areas.get(r.master_id).push(r.slug);
      }
    } catch (_) { /* нет таблицы в тесте */ }
    const name = require('../config/providerName');
    return rows.map(r => {
      const cats = [...new Set((services.get(r.id) || []).map(code => FROM_SERVICE[code]).filter(Boolean))];
      const json = v => (typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch (_) { return {}; } })() : v || {});
      return { id: 'm' + r.id, masterId: r.id, registered: true, created: r.created_at, name: name.resolve(r) || null, phone: String(r.phone || '').replace(/\D/g, '').slice(-9),
        cats, city: CITIES[r.city] ? r.city : 'tbilisi', titles: [], years: null, responses: 0, reviews: reviews.get(r.id) || 0,
        about: { src: String(r.description || '').trim(), ...json(r.description_translations) }, languages: Array.isArray(r.spoken_languages) ? r.spoken_languages : [],
        districts: DISTRICTS.map(d => d.slug).filter(s => (areas.get(r.id) || []).includes(s)),
        // Фото — только постоянной ссылкой (https): файлы /uploads на сервере могут пропасть при выкладке.
        photo: /^https:\/\/\S+$/.test(String(r.avatar_url || '')) ? r.avatar_url : null };
    }).filter(m => m.cats.length);
  } catch (err) { console.error('khelosnebi registered:', err.message); return []; }
}
// Общее для всех: районы из заголовков объявления (у частника), «выезд на дом» по тексту, «проверен модератором» —
// подключённый к xtender (профиль одобрен модератором), примеры работ — когда появятся (works: [{ photo, text, from }]).
function enrich(m) {
  const text = [...m.titles.map(t => t.text), m.about ? m.about.src : ''].join(' ');
  const districts = m.city !== 'tbilisi' ? [] : DISTRICTS.map(d => d.slug).filter(s => (m.districts || []).includes(s) || districtsIn(...m.titles.map(t => t.text)).includes(s));
  // Фото и примеры работ, загруженные самим мастером и одобренные модератором (masterMedia.service).
  const media = masterMedia.of(m.id);
  return { ...m, districts, visit: VISIT_RE.test(text), checked: Boolean(m.registered), claimed: Boolean(m.claimed),
    photo: (media && media.photo) || m.photo || null, works: media ? media.works.map(w => ({ photo: w.photo, text: w.caption, from: w.price })) : [] };
}
const districtName = (slug, lang) => { const d = DISTRICTS.find(x => x.slug === slug); return d ? d[lang] : null; };
const orderHref = (lang, cat) => (cat && ORDER_CATS.includes(cat.code) ? (lang === 'ka' ? '/' : '/' + lang) + '#post-section' : null);
// Номер в описании закрыт точками: его открывают только кнопкой, а не заголовком в поиске.
const aboutIn = (m, lang) => { const t = m.about && (m.about[lang] || m.about.src) || ''; return maskPhones(String(t)).replace(/\s+/g, ' ').trim(); };

const catBy = { slug: s => CATS.find(c => c.slug === s), code: c => CATS.find(x => x.code === c) };
const own = m => Math.min(m.titles.length, 3) + (m.titles.some(t => t.from) ? 1 : 0) + (m.years ? 1 : 0);
const isIndexable = m => (m.registered ? String(m.about && m.about.src || '').trim().length >= OWN_TEXT || m.reviews > 0 : own(m) >= OWN || (m.works || []).length > 0);
// Адрес как у Яндекса: /khelosnebi[/<город>]/<большой раздел>/<раздел>[/<услуга>] (config/khelosnebi.js, GROUP_SLUG).
const groupOf = cat => { const g = require('../config/home-groups').GROUPS.find(x => x.codes.includes(cat.code)); return g ? g.key : 'other'; };
const listPath = (cat, city, svc) => '/khelosnebi' + (city && city !== 'tbilisi' ? '/' + city : '') + '/' + GROUP_SLUG[groupOf(cat)] + '/' + cat.slug + (svc ? '/' + svc.slug : '');
// Разбор адреса раздела: новый вид или старый (/khelosnebi/<раздел>[/<город>]) — тогда old: true (переадресация).
function parsePath(segs) {
  segs = segs.filter(Boolean);
  if (segs.length && segs.length <= 2 && catBy.slug(segs[0]) && (!segs[1] || CITIES[segs[1]])) return { old: true, cat: catBy.slug(segs[0]), city: segs[1] || 'tbilisi' };
  const city = CITIES[segs[0]] && segs[0] !== 'tbilisi' ? segs.shift() : 'tbilisi';
  const cat = catBy.slug(segs[1] || '');
  if (!cat || segs.length < 2 || segs.length > 3 || segs[0] !== GROUP_SLUG[groupOf(cat)]) return null;
  const svc = segs[2] ? SERVICES.find(x => x.cat === cat.code && x.slug === segs[2]) : null;
  if (segs[2] && !svc) return null;
  return { cat, city, svc };
}
const svcMatch = (m, cat, svc) => titlesIn(m, cat).some(t => svc.re.test(t.text) || svc.re.test(titleTr.tr(t.text, 'ru')));
const cityIn = (city, lang) => lang === 'ka' ? CITIES[city].kaIn : lang === 'ru' ? CITIES[city].ruIn : CITIES[city].en;
// Имя на языке страницы: грузинское — буквами страницы (გიორგი → Гиорги / Giorgi), латинское на русской — как есть.
const KA = 'აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ'.split('');
const TO = {
  en: ['a', 'b', 'g', 'd', 'e', 'v', 'z', 't', 'i', 'k', 'l', 'm', 'n', 'o', 'p', 'zh', 'r', 's', 't', 'u', 'p', 'k', 'gh', 'q', 'sh', 'ch', 'ts', 'dz', 'ts', 'ch', 'kh', 'j', 'h'],
  ru: ['а', 'б', 'г', 'д', 'е', 'в', 'з', 'т', 'и', 'к', 'л', 'м', 'н', 'о', 'п', 'ж', 'р', 'с', 'т', 'у', 'п', 'к', 'г', 'к', 'ш', 'ч', 'ц', 'дз', 'ц', 'ч', 'х', 'дж', 'х'],
};
function translit(name, lang) {
  if (lang === 'ka' || !/[ა-ჰ]/.test(name)) return name;
  const out = name.split('').map(ch => { const i = KA.indexOf(ch); return i < 0 ? ch : TO[lang][i]; }).join('');
  return out[0].toUpperCase() + out.slice(1);
}
const displayName = (m, lang) => (m.name ? (m.registered ? m.name : translit(m.name, lang)) : COPY[lang].unnamed);
// Заголовки объявлений этого раздела (у заголовка без раздела — любого).
const titlesIn = (m, cat) => m.titles.filter(t => !cat || !t.cats || !t.cats.length || t.cats.includes(cat.code));
// Порядок в списке: заголовки и цены именно этого раздела, имя, опыт, потом отзывчивость в группе Facebook.
const rank = (m, cat) => { const t = titlesIn(m, cat); return (m.registered ? 1000 + (m.reviews || 0) * 10 + Math.min(aboutIn(m, 'src').length, 300) / 10 : 0) + Math.min(t.length, 3) * 10 + (t.some(x => x.from) ? 10 : 0) + (m.name ? 8 : 0) + (m.years ? 5 : 0) + Math.min(m.responses || 0, 4); };

function row(m, lang, cat) {
  const k = COPY[lang];
  const cats = m.cats.map(catBy.code).filter(Boolean);
  const own = titlesIn(m, cat), prices = own.filter(t => t.from);
  return {
    id: m.id, name: displayName(m, lang), href: localizedPath(lang, '/khelosani/' + m.id),
    what: (cat ? [cat, ...cats.filter(c => c !== cat)] : cats).slice(0, 3).map(c => c[lang]).join(' · '),
    registered: Boolean(m.registered), title: m.registered ? aboutIn(m, lang).slice(0, 110) : titleTr.tr((own[0] || {}).text || '', lang), from: prices.length ? k.from(Math.min(...prices.map(p => p.from))) : '',
    years: m.years ? k.years(m.years) : '',
    // Для карточки по образцу Яндекс Услуг (partials/pcard.ejs): номер открывается тем же кодом, что в поиске.
    ref: m.registered ? 'm' + m.masterId : 'k' + m.id, wa: cat ? cat.ka : '', ...(masterReview.statOf(masterReview.refOf(m.id)) || {}),
    // Как в карточке Яндекса: до двух услуг раздела с ценой («по договорённости» без цены), «ещё N услуг», районы,
    // отметки «проверен» и «выезд на дом» (последняя — где фильтр по ней имеет смысл, VISIT_CATS), «Предложить заказ».
    lines: m.registered ? [] : own.slice(0, 2).map(t => ({ text: titleTr.tr(t.text, lang).replace(/[.\s]+$/, ''), price: t.from ? k.from(t.from) : k.byAgreement })),
    more: Math.max(0, m.titles.length - (m.registered ? 0 : Math.min(own.length, 2))),
    areas: (m.districts || []).map(d => districtName(d, lang)).filter(Boolean), checked: Boolean(m.checked), claimed: Boolean(m.claimed),
    visit: Boolean(cat && VISIT_CATS.includes(cat.code) && m.visit), photo: m.photo || null, order: orderHref(lang, cat), works: (m.works || []).slice(0, 5).map(w => w.photo),
  };
}

// Хлебные крошки как у Яндекса: Главная → Все услуги → большой раздел → раздел (большие разделы — config/home-groups.js).
function groupCrumb(cat, lang) {
  const HG = require('../config/home-groups'), g = HG.GROUPS.find(x => x.codes.includes(cat.code));
  return g ? [{ name: HG.COPY[lang].groups[g.key], href: localizedPath(lang, '/khelosnebi') + '#' + g.key }] : [];
}
// Фильтры раздела как у Яндекса (на сервере, по всем мастерам раздела): ?visit=1 выезд на дом, ?checked=1 проверен
// модератором, ?price=1 с ценой, ?d=<район>. «Тип исполнителя»: здесь только частные мастера, «Компания» — ссылка на
// страницу компаний того же раздела (config/home-groups.js, COMPANY_OF). Страница с фильтром — noindex, canonical на раздел.
function readFilters(query = {}) {
  const one = v => (Array.isArray(v) ? v[0] : v);
  const d = String(one(query.d) || '');
  return { visit: one(query.visit) === '1', checked: one(query.checked) === '1', price: one(query.price) === '1', d: DISTRICTS.some(x => x.slug === d) ? d : '' };
}
const filterQs = f => [f.visit ? 'visit=1' : '', f.checked ? 'checked=1' : '', f.price ? 'price=1' : '', f.d ? 'd=' + f.d : ''].filter(Boolean);
async function list(catSlug, city, lang, { page = 1, q = '', svc = null, filters = {} } = {}) {
  lang = LANGS.includes(lang) ? lang : 'ka';
  const cat = catBy.slug(catSlug);
  city = city || 'tbilisi';
  if (!cat || !CITIES[city]) return null;
  const inCat = (await all()).filter(m => m.city === city && m.cats.includes(cat.code)).sort((a, b) => rank(b, cat) - rank(a, cat));
  // Услуги третьего уровня раздела (как подразделы у Яндекса): с числом мастеров, от MIN.
  const services = SERVICES.filter(x => x.cat === cat.code).map(x => ({ x, n: inCat.filter(m => svcMatch(m, cat, x)).length })).filter(x => x.n >= MIN);
  const all_ = svc ? inCat.filter(m => svcMatch(m, cat, svc)) : inCat;
  if (!all_.length) return null;
  const name = svc ? svc[lang] : cat[lang];
  // Как у Яндекс Исполнителей (Артур 04.12: «один в один»): постранично по PER, поиск внутри раздела (?q — «Люди искали
  // похожее»), заголовок и описание с числом мастеров, ценой «от» и оценкой, вопросы с цифрами.
  q = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const ql = q.toLowerCase();
  const textOf = m => [...titlesIn(m, cat).map(t => t.text + ' ' + titleTr.tr(t.text, lang)), aboutIn(m, lang)].join(' ').toLowerCase();
  const f = { visit: false, checked: false, price: false, d: '', ...filters };
  if (city !== 'tbilisi') f.d = '';
  if (!VISIT_CATS.includes(cat.code)) f.visit = false;
  const hasPrice = m => titlesIn(m, cat).some(t => t.from);
  const pass = (m, skip) => (skip === 'visit' || !f.visit || m.visit) && (skip === 'checked' || !f.checked || m.checked)
    && (skip === 'price' || !f.price || hasPrice(m)) && (skip === 'd' || !f.d || (m.districts || []).includes(f.d));
  const found_ = ql ? all_.filter(m => textOf(m).includes(ql)) : all_;
  const masters = found_.filter(m => pass(m));
  const filtered = filterQs(f).length > 0;
  const pages = Math.max(1, Math.ceil(masters.length / PER));
  page = Math.min(Math.max(1, Number(page) || 1), pages);
  const prices = all_.map(m => titlesIn(m, cat).filter(t => t.from).map(t => t.from)).filter(p => p.length).map(p => Math.min(...p)).sort((a, b) => a - b);
  const stats = all_.map(m => masterReview.statOf(masterReview.refOf(m.id))).filter(Boolean);
  const reviews = stats.reduce((a, x) => a + x.n, 0);
  const avg = reviews ? Math.round(stats.reduce((a, x) => a + x.avg * x.n, 0) / reviews * 10) / 10 : null;
  const priceFrom = prices.length ? prices[0] : null;
  const mid = prices.length >= 5 ? [prices[Math.floor((prices.length - 1) * 0.25)], prices[Math.floor((prices.length - 1) * 0.75)]] : null;
  // «Люди искали похожее»: частые заголовки объявлений раздела на языке страницы — ссылка ищет внутри раздела.
  const freq = new Map();
  for (const m of all_) for (const t of new Set(titlesIn(m, cat).filter(t => t.cats && t.cats.length).map(t => titleTr.tr(t.text, lang).toLowerCase().replace(/[.,!:;()«»"]+/g, ' ').replace(/\s+/g, ' ').trim()))) {
    if (t.length >= 4 && t.length <= 40 && !/\d{3,}/.test(t)) freq.set(t, (freq.get(t) || 0) + 1);
  }
  const searched = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).filter(([, n], i) => n >= 2 || i < 8).map(([t]) => t);
  const k = COPY[lang], where = cityIn(city, lang);
  const counts = await grid();
  // Свои заголовки раздела или услуги под поисковые фразы (config/khelosnebi-seo.js); нет записи — общий шаблон.
  const seo = (SEO[svc ? 'svc:' + svc.slug : 'cat:' + cat.code] || {})[lang] || {};
  const ctx = { n: all_.length, from: priceFrom ? k.from(priceFrom) : '', where, avg, reviews };
  const base = localizedPath(lang, listPath(cat, city, svc));
  const href = (n, qq = q, ff = f) => { const parts = [qq ? 'q=' + encodeURIComponent(qq) : '', ...filterQs(ff), n > 1 ? 'p=' + n : ''].filter(Boolean); return base + (parts.length ? '?' + parts.join('&') : ''); };
  // Компании того же раздела — своя страница каталога компаний.
  let firms = null;
  try {
    const slug = require('../config/home-groups').COMPANY_OF[cat.code];
    const pg = slug && city === 'tbilisi' ? (await require('./catalogPages.service').index(lang)).find(x => x.slug === slug) : null;
    if (pg) firms = { n: pg.n, href: pg.href };
  } catch (_) { /* нет таблиц в тесте */ }
  const UIk = UI[lang];
  const count = (skip, test) => found_.filter(m => pass(m, skip) && test(m)).length;
  // Новые подключённые, которых нет на первой странице списка: на их страницы ведёт ссылка из раздела и со страницы услуги.
  const shown = new Set(masters.slice(0, PER).map(m => m.id)), since = Date.now() - FRESH_DAYS * 86400000;
  const fresh = svc || page !== 1 || q || filtered ? [] : all_.filter(m => m.registered && !shown.has(m.id) && isIndexable(m) && new Date(m.created).getTime() > since)
    .sort((a, b) => new Date(b.created) - new Date(a.created)).slice(0, FRESH_MAX)
    .map(m => ({ name: displayName(m, lang), href: localizedPath(lang, '/khelosani/' + m.id), line: clip(aboutIn(m, lang), 70) }));
  const sideFilter = {
    action: base, q, on: filtered, reset: href(1, q, {}), firms,
    visit: VISIT_CATS.includes(cat.code) && all_.some(m => m.visit) ? { on: f.visit, n: count('visit', m => m.visit) } : null,
    checked: all_.some(m => m.checked) ? { on: f.checked, n: count('checked', m => m.checked) } : null,
    price: all_.some(hasPrice) ? { on: f.price, n: count('price', hasPrice) } : null,
    districts: city === 'tbilisi' ? DISTRICTS.map(d => ({ slug: d.slug, name: d[lang], n: count('d', m => (m.districts || []).includes(d.slug)), on: f.d === d.slug })).filter(d => d.n || d.on) : [],
  };
  const related = CATS.filter(c => c !== cat && (counts[c.code + '|' + city] || 0) >= MIN).map(c => ({ name: c[lang], n: counts[c.code + '|' + city], href: localizedPath(lang, listPath(c, city)) }));
  const cities = Object.keys(CITIES).filter(c => c !== city && (counts[cat.code + '|' + c] || 0) >= MIN).map(c => ({ name: CITIES[c][lang], href: localizedPath(lang, listPath(cat, c)) }));
  return {
    lang, k, ui: UIk, filter: sideFilter, filtered, cat: { code: cat.code, slug: cat.slug, name: cat[lang] }, svc: svc ? { slug: svc.slug, name: svc[lang] } : null, city, path: listPath(cat, city, svc), n: all_.length, found: masters.length, q,
    // Подразделы как в правой колонке Яндекса: на странице услуги — соседние услуги, текущая отмечена.
    services: services.map(({ x, n }) => ({ name: x[lang], n, href: localizedPath(lang, listPath(cat, city, x)), on: Boolean(svc && x.slug === svc.slug) })),
    catHref: localizedPath(lang, listPath(cat, city)), catN: inCat.length, joinHref: localizedPath(lang, '/join'),
    cityList: Object.keys(CITIES).filter(c => c === city || (counts[cat.code + '|' + c] || 0) >= MIN).map(c => ({ name: CITIES[c][lang], href: localizedPath(lang, listPath(cat, c)), on: c === city })),
    h1: seo.h1 ? seo.h1(ctx) : k.h1(name, where), intro: seo.intro ? seo.intro(ctx) : k.intro(name, where, all_.length),
    title: (seo.title ? seo.title(ctx) : k.seoTitle(name, where, all_.length, avg)).replace(' | xtender.ge', (page > 1 ? ' — ' + k.page(page) : '') + ' | xtender.ge'),
    description: seo.description ? seo.description(ctx) : k.seoDescription(name, where, all_.length, priceFrom ? k.from(priceFrom) : '', reviews, avg),
    rows: masters.slice((page - 1) * PER, page * PER).map(m => row(m, lang, cat)), pc: require('../config/person-card'), fresh,
    page, pages, pageHrefs: Array.from({ length: pages }, (_, i) => href(i + 1)), searched: searched.map(t => ({ text: t, href: href(1, t, {}), on: t === ql })),
    rating: avg ? { avg, n: reviews, from: priceFrom } : null,
    faq: k.faq({ cat: name, where, n: all_.length, registered: all_.filter(m => m.registered).length, from: priceFrom ? k.from(priceFrom) : '', mid, reviews, avg }),
    // Поиск внутри раздела (?q), фильтры и страницы списка со второй (?p=N) — не для Google: canonical на сам раздел, noindex.
    // (07.12.2026: в индексе Google было 114 страниц ?p=N — тонкие дубли, их закрыли.)
    indexable: all_.length >= MIN && !q && !filtered && page === 1, canonical: q || filtered || page > 1 ? base : href(page, '', {}), related, cities, tender: TENDER.includes(cat.code),
    crumbs: [{ name: k.home, href: localizedPath(lang, '/') }, { name: k.masters, href: localizedPath(lang, '/khelosnebi') },
      ...groupCrumb(cat, lang), ...(svc ? [{ name: cat[lang], href: localizedPath(lang, listPath(cat, city)) }, { name: svc[lang] }] : [{ name: cat[lang] }])],
  };
}

async function grid() {
  const out = {};
  for (const m of await all()) for (const c of m.cats) out[c + '|' + m.city] = (out[c + '|' + m.city] || 0) + 1;
  return out;
}

// Каталог как у Яндекса: «Каталог услуг из N мастеров в Тбилиси» — большие разделы (config/home-groups.js), в каждом
// разделы с числом мастеров; разделы вне больших — в «Разное».
async function catalog(lang, city = 'tbilisi') {
  lang = LANGS.includes(lang) ? lang : 'ka';
  const HG = require('../config/home-groups'), counts = await grid();
  const item = c => ({ code: c.code, name: c[lang], n: counts[c.code + '|' + city] || 0, href: localizedPath(lang, listPath(c, city)) });
  const used = new Set(HG.GROUPS.flatMap(g => g.codes));
  const groups = HG.GROUPS.map(g => ({ key: g.key, name: HG.COPY[lang].groups[g.key], items: g.codes.map(catBy.code).filter(Boolean).map(item).filter(x => x.n >= MIN).sort((a, b) => b.n - a.n) }))
    .concat([{ key: 'other', name: COPY[lang].otherGroup, items: CATS.filter(c => !used.has(c.code)).map(item).filter(x => x.n >= MIN) }]).filter(g => g.items.length);
  const total = (await all()).filter(m => m.city === city).length;
  const h1 = COPY[lang].catalogH1(total, cityIn(city, lang));
  return { ui: UI[lang], total, groups, h1, description: (h1 + ': ' + groups.map(g => g.name).join(', ') + '.').slice(0, 160) };
}
async function index(lang) {
  lang = LANGS.includes(lang) ? lang : 'ka';
  const counts = await grid();
  return Object.keys(CITIES).map(city => ({
    city, name: CITIES[city][lang],
    cats: CATS.filter(c => (counts[c.code + '|' + city] || 0) >= MIN).map(c => ({ name: c[lang], n: counts[c.code + '|' + city], href: localizedPath(lang, listPath(c, city)) })).sort((a, b) => b.n - a.n),
  })).filter(c => c.cats.length);
}

async function card(id, lang) {
  if (!CARD_RE.test(String(id || ''))) return null;
  lang = LANGS.includes(lang) ? lang : 'ka';
  const m = (await all()).find(x => x.id === id);
  if (!m) return null;
  const k = COPY[lang], cats = m.cats.map(catBy.code).filter(Boolean), where = cityIn(m.city, lang), name = displayName(m, lang);
  // Заголовок — главная услуга из объявления (Артур 04.12: «Мастер — спецтехника» непонятно): «Аренда автовышки в Тбилиси —
  // от 300 ₾ · Гио». У подключённых к xtender — как раньше (имя и раздел), у них свой текст.
  const leadT = m.registered ? null : (titlesIn(m, cats[0]).find(t => t.cats && t.cats.length) || titlesIn(m, cats[0])[0] || m.titles[0]);
  const lead = leadT ? titleTr.tr(leadT.text, lang).replace(/[.\s]+$/, '').slice(0, 60) : '';
  const leadPrices = m.registered ? [] : titlesIn(m, cats[0]).filter(t => t.from).map(t => t.from);
  const leadFrom = leadPrices.length ? k.from(Math.min(...leadPrices)) : '';
  const adLines = [...m.titles].sort((x, y) => (y.cats && y.cats.length ? 1 : 0) - (x.cats && x.cats.length ? 1 : 0)).slice(0, 3).map(t => titleTr.tr(t.text, lang).replace(/[.\s]+$/, '')).join(' · ');
  // Как у Яндекса: «Услуги других специалистов» — соседние разделы того же большого раздела; «отвечает на звонки» —
  // клиенты из поиска отметили «дозвонились» за 90 дней (khelosani_events).
  const HG = require('../config/home-groups'), group = HG.GROUPS.find(g => g.codes.includes(cats[0].code)), counts = await grid();
  const relatedCats = (group ? group.codes : []).map(catBy.code).filter(c => c && !m.cats.includes(c.code) && (counts[c.code + '|' + m.city] || 0) >= MIN)
    .map(c => ({ name: c[lang], n: counts[c.code + '|' + m.city], href: localizedPath(lang, listPath(c, m.city)) }));
  let reached = 0;
  try { reached = (await pool.query("SELECT COUNT(*)::int AS n FROM khelosani_events WHERE master_id = $1 AND kind = 'reached' AND created_at > NOW() - INTERVAL '90 days'", [m.id])).rows[0].n; } catch (_) { /* нет таблицы в тесте */ }
  let others = (await all()).filter(x => x.id !== m.id && x.city === m.city && x.cats.includes(cats[0].code)).sort((a, b) => rank(b, cats[0]) - rank(a, cats[0])).slice(0, 5);
  // Подключённые: первыми — соседи по кругу открытых страниц, чтобы ссылки получала каждая, а не только пятёрка лучших.
  if (m.registered) others = [...new Set([...ringAfter(m, await all()), ...others])].slice(0, 5);
  // Сосед по кругу может быть из другого раздела — подписываем его собственным разделом.
  const catFor = x => (x.cats.includes(cats[0].code) ? cats[0] : catBy.code(x.cats[0]));
  // Заголовок и описание подключённого — из разделов (второй, если помещается) и его же слов.
  const ownText = m.registered ? aboutIn(m, lang) : '';
  const catNames = cats.map(c => c[lang]), twoCats = catNames.slice(0, 2).join(', ');
  const titleCat = m.registered && catNames.length > 1 && (name + twoCats + where).length <= 60 ? twoCats : catNames[0];
  const ownDescription = ownText && clip(k.summary({ name, cats: catNames.slice(0, 3).join(', '), city: where }) + ' ' + ownText, 160);
  // Услуги по разделам с ценами, как в профиле Яндекса: раздел → заголовки объявления этого раздела (без раздела — в первый);
  // у подключённых к xtender услуги — сами разделы, цена «по договорённости».
  const used = new Set();
  const groups = cats.map((c, i) => {
    const items = m.titles.filter(t => !used.has(t) && ((t.cats && t.cats.includes(c.code)) || (i === 0 && (!t.cats || !t.cats.length))));
    items.forEach(t => used.add(t));
    return { name: c[lang], href: localizedPath(lang, listPath(c, m.city)), items: items.map(t => ({ text: titleTr.tr(t.text, lang).replace(/[.\s]+$/, ''), from: t.from ? k.from(t.from) : '' })) };
  });
  m.titles.filter(t => !used.has(t)).forEach(t => groups[0].items.push({ text: titleTr.tr(t.text, lang).replace(/[.\s]+$/, ''), from: t.from ? k.from(t.from) : '' }));
  const UIk = UI[lang];
  return {
    relatedCats, reached, ui: UIk, groups: groups.filter(g => g.items.length || m.registered),
    areas: (m.districts || []).map(d => districtName(d, lang)).filter(Boolean), checked: Boolean(m.checked), photo: m.photo || null,
    // Примеры работ — когда появятся данные (фото, что сделано, цена); пока пусто и блок не показывается.
    works: (m.works || []).filter(w => w && w.photo).map(w => ({ photo: w.photo, text: String(w.text || ''), from: w.from ? k.from(w.from) : '' })),
    order: orderHref(lang, cats.find(c => ORDER_CATS.includes(c.code)) || null), claimed: Boolean(m.claimed), canClaim: !m.registered, waCat: cats[0].ka,
    visit: Boolean(cats.some(c => VISIT_CATS.includes(c.code)) && m.visit),
    lang, k, pc: require('../config/person-card'), id: m.id, name, named: Boolean(m.name), tender: cats.some(c => TENDER.includes(c.code)), registered: Boolean(m.registered), masterId: m.masterId || null,
    about: ownText, languageCodes: m.registered ? m.languages || [] : [], languages: (m.languages || []).map(code => LANG_NAMES[code]).filter(Boolean), cats: cats.map(c => ({ name: c[lang], href: localizedPath(lang, listPath(c, m.city)) })),
    city: CITIES[m.city][lang], summary: k.summary({ name, cats: cats.slice(0, 3).map(c => c[lang]).join(', '), city: where, years: m.years }),
    reviews: { ...(masterReview.statOf(masterReview.refOf(m.id)) || { n: 0 }), items: (await masterReview.list(masterReview.refOf(m.id))).map(r => ({ rating: r.rating, comment: r.comment, date: new Date(r.created_at).toLocaleDateString(lang === 'en' ? 'en-GB' : lang === 'ru' ? 'ru-RU' : 'ka-GE', { day: 'numeric', month: 'long', year: 'numeric' }) })) },
    titles: m.titles.map(t => ({ text: titleTr.tr(t.text, lang), from: t.from ? k.from(t.from) : '' })), years: m.years ? k.years(m.years) : '',
    phone: '+995 ' + m.phone.slice(0, 3) + ' ' + m.phone.slice(3, 5) + ' •• ••',
    indexable: isIndexable(m),
    h1: lead && !m.name ? lead : name,
    title: lead ? k.leadTitle(lead, where, leadFrom, m.name ? name : '') : k.cardTitle(name, titleCat, where),
    metaDescription: ownDescription || (k.summary({ name, cats: cats.map(c => c[lang]).join(', '), city: where, years: m.years }) + (adLines ? ' ' + adLines + (leadFrom ? ', ' + leadFrom : '') + '.' : '')).slice(0, 160),
    others: others.map(x => row(x, lang, catFor(x))), more: { name: k.more + ': ' + cats[0][lang], href: localizedPath(lang, listPath(cats[0], m.city)) },
    crumbs: [{ name: k.home, href: localizedPath(lang, '/') }, { name: cats[0][lang], href: localizedPath(lang, listPath(cats[0], m.city)) }, { name }],
  };
}


// Соседи по кругу: открытые поиску страницы подключённых города, упорядоченные по разделу и постоянному хешу;
// каждая открытая ссылается на n следующих — значит и на неё ссылаются n других.
function ringAfter(m, everyone, n = 3) {
  const key = x => x.cats[0] + ':' + String(hash32(x.id)).padStart(10, '0');
  const ring = everyone.filter(x => x.id === m.id || (x.registered && x.city === m.city && isIndexable(x))).sort((a, b) => (key(a) < key(b) ? -1 : 1));
  const at = ring.findIndex(x => x.id === m.id), out = [];
  for (let i = 1; i < ring.length && out.length < n; i++) out.push(ring[(at + i) % ring.length]);
  return out;
}

const LANG_NAMES = { ka: 'ქართული', ru: 'Русский', en: 'English', hy: 'Հայերեն', az: 'Azərbaycan dili', tr: 'Türkçe', uk: 'Українська' };
// Номер после кода из SMS: записываем, что клиент хотел связаться, и отдаём номер.
async function contact(id, visitor = null) {
  const m = ID_RE.test(String(id || '')) && (await all()).find(x => x.id === id);
  if (!m) return null;
  await pool.query('INSERT INTO khelosani_events (master_id, kind, visitor) VALUES ($1, $2, $3)', [m.id, 'contact', visitor]);
  return { href: 'tel:+995' + m.phone, phone: '+995 ' + m.phone.slice(0, 3) + ' ' + m.phone.slice(3, 5) + ' ' + m.phone.slice(5, 7) + ' ' + m.phone.slice(7) };
}

// Номер без записи «обращения»: ИИ-ассистент показывает его в списке (services/assistantProviders.service.js); обращение пишется,
// когда человек нажал на ссылку /to — через contact().
async function phoneOf(id) {
  const m = ID_RE.test(String(id || '')) && (await all()).find(x => x.id === id);
  return m ? '+995 ' + m.phone.slice(0, 3) + ' ' + m.phone.slice(3, 5) + ' ' + m.phone.slice(5, 7) + ' ' + m.phone.slice(7) : null;
}

// Хозяин страницы: номер, подтверждённый кодом из SMS, совпадает с номером карточки. Первый вход — отметка 'claimed'
// («страница подтверждена мастером»). Только частники: у подключённых к xtender свой кабинет.
async function ownerOf(id, sessionPhone) {
  const m = ID_RE.test(String(id || '')) && (await all()).find(x => x.id === id);
  if (!m || !masterMedia.isOwner(sessionPhone, m.phone)) return null;
  if (!m.claimed) {
    try { await pool.query("INSERT INTO khelosani_events (master_id, kind) VALUES ($1, 'claimed')", [m.id]); } catch (err) { console.error('khelosnebi claim:', err.message); }
    cache = null;
  }
  return m;
}

// «Это я — удалить / исправить»: модератору; удаление — после проверки звонком на номер мастера.
async function request(id, kind, { contact: who = '', note = '' } = {}) {
  if (!['remove', 'fix'].includes(kind)) return null;
  const m = ID_RE.test(String(id || '')) && (await all()).find(x => x.id === id);
  if (!m) return null;
  const phone = String(who).replace(/[^\d+]/g, '').slice(0, 20);
  if (phone.replace(/\D/g, '').length < 9) return { error: 'contact' };
  const recent = (await pool.query("SELECT COUNT(*)::int AS n FROM khelosani_events WHERE master_id = $1 AND kind IN ('remove', 'fix') AND created_at > NOW() - INTERVAL '1 day'", [m.id])).rows[0].n;
  if (recent >= 5) return { ok: true };
  const text = String(note || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  await pool.query('INSERT INTO khelosani_events (master_id, kind, contact, note) VALUES ($1, $2, $3, $4)', [m.id, kind, phone, text]);
  try {
    await require('./telegram.service').notifyModeratorText(`${kind === 'remove' ? '🗑 Мастер просит удалить карточку' : '✏️ Мастер просит исправить карточку'}: /khelosani/${m.id} (${m.name || 'без имени'}). Телефон: ${phone}. Номер на карточке: +995${m.phone}.${text ? ' Комментарий: ' + text : ''}`);
  } catch (err) { console.error('khelosani request notify:', err.message); }
  return { ok: true };
}

async function published() {
  const counts = await grid(), out = [];
  for (const c of CATS) for (const city of Object.keys(CITIES)) if ((counts[c.code + '|' + city] || 0) >= MIN) out.push(listPath(c, city));
  for (const c of CATS) for (const svc of SERVICES.filter(x => x.cat === c.code)) for (const city of Object.keys(CITIES)) {
    if ((await all()).filter(m => m.city === city && m.cats.includes(c.code) && svcMatch(m, c, svc)).length >= MIN) out.push(listPath(c, city, svc));
  }
  for (const m of await all()) if (isIndexable(m)) out.push('/khelosani/' + m.id);
  return out;
}

async function stats() {
  const masters = await all(), counts = await grid();
  const pages = Object.entries(counts).filter(([, n]) => n >= MIN);
  return { masters: masters.length, named: masters.filter(m => m.name).length, indexableCards: masters.filter(isIndexable).length,
    listPages: pages.length, listPagesBelowMin: Object.keys(counts).length - pages.length, byCategory: counts };
}

// Для страниц цен (config/prices.js): сколько мастеров раздела в городе и начальные цены их объявлений
// (у каждого мастера — наименьшая «от … ₾» в этом разделе; показываем середину: от четверти до трёх четвертей).
async function catStats(code, city = 'tbilisi') {
  const cat = catBy.code(code);
  if (!cat) return null;
  const masters = (await all()).filter(m => m.city === city && m.cats.includes(code));
  const prices = masters.map(m => titlesIn(m, cat).filter(t => t.from).map(t => t.from)).filter(p => p.length).map(p => Math.min(...p)).sort((a, b) => a - b);
  const at = q => prices[Math.floor((prices.length - 1) * q)];
  return { n: masters.length, registered: masters.filter(m => m.registered).length,
    ads: prices.length >= 5 ? { n: prices.length, low: at(0.25), high: at(0.75) } : null };
}

// Поиск в шапке (services/find.service.js): мастера разделов codes, лучшие сверху; lang — язык страницы, speaks — язык
// общения, который человек назвал в запросе (подключённые с этим языком выше).
async function findPeople(codes, lang, { city = 'tbilisi', speaks = null, limit = 12 } = {}) {
  lang = LANGS.includes(lang) ? lang : 'ka';
  const cats = codes.map(catBy.code).filter(Boolean);
  if (!cats.length) return [];
  // Отметки «Дозвонились?» из поиска за 90 дней: кто берёт трубку — выше, чей номер молчит — ниже.
  const calls = new Map();
  try {
    for (const r of (await pool.query("SELECT master_id, SUM(CASE WHEN kind = 'reached' THEN 1 ELSE 0 END)::int AS yes, SUM(CASE WHEN kind = 'noanswer' THEN 1 ELSE 0 END)::int AS no FROM khelosani_events WHERE kind IN ('reached', 'noanswer') AND created_at > NOW() - INTERVAL '90 days' GROUP BY master_id")).rows) calls.set(r.master_id, r.yes * 30 - r.no * 20);
  } catch (err) { console.error('khelosnebi calls:', err.message); }
  const score = m => Math.max(...cats.map((c, i) => (m.cats.includes(c.code) ? rank(m, c) + (cats.length - i) * 2 : -1))) + (speaks && (m.languages || []).includes(speaks) ? 500 : 0) + (calls.get(m.id) || 0);
  return (await all()).filter(m => m.city === city && cats.some(c => m.cats.includes(c.code)))
    .map(m => ({ m, s: score(m) })).sort((a, b) => b.s - a.s).slice(0, limit)
    .map(({ m }) => {
      const cat = cats.find(c => m.cats.includes(c.code)), r = row(m, lang, cat);
      return { ref: m.registered ? 'm' + m.masterId : 'k' + m.id, kind: m.registered ? 'xtender' : 'ad', avg: r.avg, n: r.n, name: r.name, what: r.what, from: r.from,
        note: r.title.slice(0, 90), href: r.href, langs: (m.languages || []).map(code => LANG_NAMES[code]).filter(Boolean), wa: cat.ka };
    });
}
// Выбор моделью (services/rank.service.js, прототип 2026-12-10): все мастера города по строке (номер, разделы, заголовки, цена, опыт, отзывы)
// и карточки по номерам, в том же виде, что у findPeople. Телефонов и имён в строках нет.
async function rankRows(city = 'tbilisi') {
  return (await all()).filter(m => m.city === city).map(m => {
    const cats = m.cats.map(catBy.code).filter(Boolean), r = row(m, 'ru', cats[0]);
    const what = m.registered ? r.title : titlesIn(m, cats[0]).slice(0, 3).map(t => titleTr.tr(t.text, 'ru') + (t.from ? ' от ' + t.from + ' ₾' : '')).join('; ');
    return { ref: r.ref, text: [cats.slice(0, 3).map(c => c.ru).join(' · '), what, m.years ? 'опыт ' + m.years + ' л.' : '', r.avg ? '★' + r.avg + ' (' + r.n + ' отз.)' : '', (m.works || []).length ? 'фото работ: ' + m.works.length : '', m.registered ? 'на xtender' : ''].filter(Boolean).join(' | ') };
  });
}
async function peopleByRefs(refs, lang) {
  lang = LANGS.includes(lang) ? lang : 'ka';
  const want = new Set(refs), out = new Map();
  for (const m of await all()) {
    const ref = m.registered ? 'm' + m.masterId : 'k' + m.id;
    if (!want.has(ref)) continue;
    const cat = catBy.code(m.cats[0]), r = row(m, lang, cat);
    out.set(ref, { ref, kind: m.registered ? 'xtender' : 'ad', avg: r.avg, n: r.n, name: r.name, what: r.what, from: r.from, note: r.title.slice(0, 90), href: r.href, langs: (m.languages || []).map(code => LANG_NAMES[code]).filter(Boolean), wa: cat ? cat.ka : '' });
  }
  return out;
}
// Число мастеров раздела в городе (для подсказок поиска).
async function countIn(code, city = 'tbilisi') { return (await grid())[code + '|' + city] || 0; }
const listHref = (code, lang, city = 'tbilisi') => { const c = catBy.code(code); return c ? localizedPath(lang, listPath(c, city)) : null; };

// id исполнителей xtender, у которых есть карточка /khelosani/m<id> (для ссылки с их карточки на главной).
async function registeredPages() { return new Set((await all()).filter(m => m.registered).map(m => m.masterId)); }

// Страница услуги (/s/…) → раздел мастеров: тот же список, карточки и фильтр, что в разделе (Артур 05.12: «везде один вид»).
// tender — заявку по этому разделу рассылаем исполнителям; в остальных человек звонит сам.
async function forService(types, city, lang) {
  const code = (types || []).map(x => FROM_SERVICE[x] || (catBy.code(x) ? x : null)).find(Boolean);
  const cat = code && catBy.code(code);
  if (!cat) return null;
  const l = await list(cat.slug, city, lang, {});
  return l ? { l, tender: TENDER.includes(cat.code) } : null;
}

module.exports = { rankRows, peopleByRefs, forService, ownerOf, readFilters, parsePath, listPath, catalog, findPeople, countIn, listHref, catStats, registeredPages, importMasters, orderHref, list, index, card, contact, phoneOf, request, published, stats, isIndexable, reset, OWN };
