// Каталог компаний (docs/company-catalog.md). Компания из «Компаний для обзвона», которая ещё не подтвердила страницу,
// видна на сайте карточкой /company/<slug>: факты с её сайта (цены «от», часы, машины, районы, доп. услуги) на трёх
// языках из словаря config/catalog-terms.js, пометка «владелец не подтвердил», кнопки «позвонить / WhatsApp / Viber»
// со счётчиком, «это моя компания» и «удалить страницу». Страницы услуг показывают таблицу «Компании и цены».
// Поиску открыта каждая карточка с номером и хотя бы одной услугой из справочника (решение 04.12: растём как каталог,
// не дожидаясь подтверждения). Тексты карточки собираются из нашего словаря, со страниц компаний не копируются.
const pool = require('../config/db');
const LOGOS = require('../config/company-logos');
const COPY = require('../config/listing-copy');
const PAGE = require('../config/company-page-copy');
const { groupsOf, PRICE, AREA, EXTRA, VEHICLE, DAYS, UNIT } = require('../config/catalog-terms');
const { localizedPath } = require('../config/seo');
const { formattedPhone } = require('../config/catalogContacts');
const { BUILT_IN } = require('./servicePages.service');
// Раздел каталога по доп. услуге (doors_windows → /catalog/kar-fanjara): туда ведут крошки и услуги карточки магазина.
const CATALOG_OF = Object.fromEntries(require('../config/catalog-pages').PAGES.flatMap(p => (p.extras || []).map(code => [code, p])));

const LANGS = ['ka', 'ru', 'en'];
// Дефис на конце допустим: у двух компаний справочника обрезка адреса до 60 знаков оставила его в slug, и эти ссылки из карты сайта отдавали 404 (Search Console, 2026-12-14).
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*-?$/;
const CHANNELS = ['call', 'whatsapp', 'viber'];
// Полнота карточки: цены и ещё виды фактов (часы, районы, транспорт, доп. услуги, опыт, отзывы). Порогом для поиска
// больше не служит (04.12), но полные карточки идут первыми в списках и «похожих».
const QUALITY = 3;
// «С компанией связались N раз за 30 дней» — только с заметного числа, иначе это не довод.
const CONTACTS_SHOWN = 5;

const json = (value, fallback) => {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string') { try { return JSON.parse(value); } catch (_) { return fallback; } }
  return value;
};
const num = (v, max = 100000) => (Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= max ? Math.round(Number(v) * 100) / 100 : null);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// Факты из загрузки → только известные коды и числа в разумных пределах; всё прочее отбрасываем.
function cleanFacts(raw) {
  const f = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  const prices = (Array.isArray(f.prices) ? f.prices : []).filter(p => p && PRICE[p.item]).map(p => {
    const from = num(p.from), to = num(p.to), exact = num(p.exact);
    return exact ? { item: p.item, exact } : from ? { item: p.item, from, ...(to && to > from ? { to } : {}) } : null;
  }).filter(Boolean).slice(0, 12);
  if (prices.length) out.prices = prices;
  if (f.hours === 'always') out.hours = 'always';
  else if (Array.isArray(f.hours)) {
    const hours = f.hours.filter(h => h && DAYS[h.d] && TIME.test(h.f) && TIME.test(h.t)).map(h => ({ d: h.d, f: h.f, t: h.t })).slice(0, 4);
    if (hours.length) out.hours = hours;
  }
  for (const [key, dict] of [['areas', AREA], ['extras', EXTRA]]) {
    const list = [...new Set((Array.isArray(f[key]) ? f[key] : []).filter(code => dict[code]))].slice(0, 16);
    if (list.length) out[key] = list;
  }
  const vehicles = (Array.isArray(f.vehicles) ? f.vehicles : []).filter(v => v && VEHICLE[v.k]).map(v => {
    const item = { k: v.k };
    for (const [unit, max] of [['kg', 100000], ['t', 100], ['m3', 100]]) if (num(v[unit], max)) item[unit] = num(v[unit], max);
    return item;
  }).slice(0, 8);
  if (vehicles.length) out.vehicles = vehicles;
  const year = new Date().getFullYear();
  if (Number.isInteger(f.since) && f.since >= 1950 && f.since <= year) out.since = f.since;
  if (Number.isInteger(f.years) && f.years > 0 && f.years < 80) out.years = f.years;
  if (Number.isInteger(f.jobs) && f.jobs > 0 && f.jobs < 10000000) out.jobs = f.jobs;
  if (Array.isArray(f.workers) && f.workers.length === 2 && f.workers.every(n => Number.isInteger(n) && n > 0 && n < 100) && f.workers[0] <= f.workers[1]) out.workers = f.workers;
  const channels = [...new Set((Array.isArray(f.channels) ? f.channels : []).filter(c => ['whatsapp', 'viber'].includes(c)))];
  if (channels.length) out.channels = channels;
  return out;
}

// Одобренный отзыв клиента — тоже вид фактов: живой опыт, которого нет на сайте компании.
function score(facts, reviews = 0) {
  if (!facts.prices && !reviews) return 0;
  return (facts.prices ? 1 : 0) + ['hours', 'areas', 'vehicles', 'extras'].filter(k => facts[k]).length
    + (facts.since || facts.years || facts.jobs || facts.workers ? 1 : 0) + (reviews ? 1 : 0);
}
// Открыта поиску: есть номер и хотя бы одна услуга на карточке — из разделов каталога или, у магазина и мастера,
// из его доп. услуг (их карточка и показывает вместо разделов).
const shownServices = row => json(row.services, []).filter(code => PAGE.ka.services[code]).length
  + (json(row.facts, {}).extras || []).filter(code => EXTRA[code]).length;
// Карточки справочника открыты для Google наравне с остальными (решение владельца 2026-12-11: владельцы компаний увидят, что страницы работают, и придут править).
const isIndexable = row => String(row.phone || '').replace(/\D/g, '').length >= 9 && shownServices(row) > 0;
// Порядок в списках: полнота карточки + очки доверия по оценке Google Карт (config/company-completion.trustPoints).
const rowScore = row => score(json(row.facts, {}), row.reviews_n || 0) + require('../config/company-completion').trustPoints(row.slug);
const rowIndexable = isIndexable;

// Демо-карточка (владелец 2026-12-19: «сохрани как демо, закрой от индекса»): настоящая запись, на ней можно пройти
// подтверждение страницы своим Telegram. Только по прямой ссылке /company/demo: нет в списках, в карте сайта и в
// «Компаниях для обзвона», noindex, нажатия кнопок связи не считаются; номер ненастоящий.
const isDemo = row => row.source === 'demo';
const DEMO = { slug: 'demo', name: 'Demo Gadazidva', phone: '+995000000000', services: ['movers', 'van'],
  facts: { prices: [{ item: 'van_2movers', from: 80 }, { item: 'flat_1', from: 150, to: 250 }], hours: 'always', years: 5, areas: ['tbilisi_all'] } };
// Фото и логотип, добавленные модератором (listingEdit.service), — в row.media; свой логотип важнее взятого из кода.
const withMedia = async rows => {
  const media = await require('./listingEdit.service').media();
  return rows.map(r => Object.assign(r, { media: media.get(r.id) || null }));
};
const logoOf = row => (row.media && row.media.logo) || LOGOS[row.slug] || null;
function photosOf(row, lang) {
  const set = require('../config/company-completion').photosOf(row.slug, lang), own = (row.media && row.media.photos) || [];
  if (!own.length) return set;
  const copy = COPY[lang];
  return { title: copy.photosTitle, note: copy.photosNote, items: [...own.map(p => ({ src: p.src, alt: copy.photosTitle })), ...((set && set.items) || [])] };
}
// Своё описание модератора на языке страницы; нет — null (тогда остаётся описание из профиля, если оно есть).
function aboutOf(row, lang) {
  const text = json(row.about, {})[lang];
  return text ? text.split(/\n+/).map(s => s.trim()).filter(Boolean) : null;
}
const demoRow = async slug => {
  const row = (await pool.query("SELECT * FROM outreach_prospects WHERE slug = $1 AND source = 'demo' AND listed_at IS NOT NULL AND removed_at IS NULL", [slug])).rows[0];
  return row ? (await withMedia([row]))[0] : null;
};
// При запуске сайта: создать демо-карточку, если её ещё нет (убранную не возвращает).
async function ensureDemo() {
  if ((await pool.query("SELECT id FROM outreach_prospects WHERE slug = $1 OR source = 'demo' LIMIT 1", [DEMO.slug])).rows.length) return false;
  await pool.query(`INSERT INTO outreach_prospects (name, display_name, phone, slug, source, services, facts, facts_source, facts_checked, listed_at)
    VALUES ($1, $2, $3, $4, 'demo', $5::jsonb, $6::jsonb, 'demo', $7, NOW())`,
  [DEMO.name, DEMO.name, DEMO.phone, DEMO.slug, JSON.stringify(DEMO.services), JSON.stringify(cleanFacts(DEMO.facts)), '2026-12-19']);
  return true;
}

// «Открыто сейчас» по часам работы, время Тбилиси (UTC+4, без перехода на летнее).
const DAY_SETS = { 'mon-fri': [1, 2, 3, 4, 5], 'mon-sat': [1, 2, 3, 4, 5, 6], 'mon-sun': [0, 1, 2, 3, 4, 5, 6], sat: [6], sun: [0] };
const minutes = hhmm => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const SCHEMA_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function hoursSpec(hours) {
  if (!hours) return [];
  if (hours === 'always') return [{ '@type': 'OpeningHoursSpecification', dayOfWeek: SCHEMA_DAYS, opens: '00:00', closes: '23:59' }];
  return hours.map(h => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: DAY_SETS[h.d].map(i => SCHEMA_DAYS[i]), opens: h.f, closes: h.t }));
}

function openStatus(hours, copy, lang, now = new Date()) {
  if (!hours) return null;
  if (hours === 'always') return { open: true, text: copy.open247 };
  const local = new Date(now.getTime() + 4 * 3600 * 1000), day = local.getUTCDay(), at = local.getUTCHours() * 60 + local.getUTCMinutes();
  const slotOf = d => hours.find(h => DAY_SETS[h.d].includes(d));
  const today = slotOf(day);
  if (today && at >= minutes(today.f) && at < minutes(today.t)) return { open: true, text: copy.openUntil(today.t) };
  if (today && at < minutes(today.f)) return { open: false, text: copy.closedOpens(copy.at(today.f)) };
  for (let i = 1; i <= 7; i++) {
    const slot = slotOf((day + i) % 7);
    if (slot) return { open: false, text: copy.closedOpens(i === 1 ? copy.tomorrowAt(slot.f) : copy.dayAt(DAYS_SHORT[(day + i) % 7][lang], slot.f)) };
  }
  return null;
}
const DAYS_SHORT = [
  { ka: 'კვირას', ru: 'в воскресенье', en: 'on Sunday' }, { ka: 'ორშაბათს', ru: 'в понедельник', en: 'on Monday' }, { ka: 'სამშაბათს', ru: 'во вторник', en: 'on Tuesday' },
  { ka: 'ოთხშაბათს', ru: 'в среду', en: 'on Wednesday' }, { ka: 'ხუთშაბათს', ru: 'в четверг', en: 'on Thursday' }, { ka: 'პარასკევს', ru: 'в пятницу', en: 'on Friday' },
  { ka: 'შაბათს', ru: 'в субботу', en: 'on Saturday' },
];
const median = values => { const s = [...values].sort((a, b) => a - b), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
// Цены за м² в «от» списка не берём, если есть цена за услугу: «от 3 ₾» за квадрат читается как цена всей уборки.
const flatPrices = facts => { const all = facts.prices || [], flat = all.filter(p => !/_m2$/.test(p.item)); return flat.length ? flat : all; };
const lowestNumber = facts => { const v = flatPrices(facts).map(p => p.exact || p.from).filter(Boolean); return v.length ? Math.min(...v) : null; };

const priceText = (p, lang) => p.exact ? UNIT.exact[lang](p.exact) : p.to ? UNIT.range[lang](p.from, p.to) : UNIT.from[lang](p.from);
// Цена «за ту задачу, что искали» (макет выдачи 2026-12-14): раньше в карточке стояло «от <минимум по всему прайсу>», и у перевозки без
// грузчиков (30 ₾) квартира выглядела за 30, а стоила 80–150. Для разделов из списка берём цену именно этой работы; нет её —
// null (в карточке «по звонку»); раздела в списке нет — undefined (карточка честно подпишет минимум как минимум).
const PRICE_TASK = {
  movers: ['flat_1', 'flat', 'flat_2', 'small_move', 'van_2movers', 'movers_hour'],
  junk: ['junk_car', 'pickup_once', 'debris'],
};
// Цены отдельных работ — карточка может показать цену той вещи, что назвал человек («пианино»), а не квартиры (2026-12-15).
function itemPrices(facts, lang) {
  const out = {};
  for (const p of (facts.prices || [])) if (PRICE[p.item] && !/_m2$/.test(p.item) && !out[p.item]) out[p.item] = { big: priceText(p, lang), label: PRICE[p.item][lang] };
  return out;
}
function taskPrice(code, facts, lang) {
  const order = PRICE_TASK[code];
  if (!order) return undefined;
  const prices = (facts.prices || []).filter(p => PRICE[p.item]), main = order.map(item => prices.find(p => p.item === item)).find(Boolean);
  if (!main) return null;
  const also = prices.filter(p => p !== main && !/_m2$/.test(p.item)).slice(0, 2).map(p => `${PRICE[p.item][lang]} — ${priceText(p, lang)}`).join(' · ');
  return { big: priceText(main, lang), label: PRICE[main.item][lang], also };
}
const lowest = (facts, lang) => {
  const values = flatPrices(facts).map(p => p.exact || p.from).filter(Boolean);
  return values.length ? UNIT.from[lang](Math.min(...values)) : '';
};
function hoursText(hours, lang) {
  if (!hours) return '';
  if (hours === 'always') return UNIT.always[lang];
  return hours.map(h => `${DAYS[h.d][lang]} ${h.f}–${h.t}`).join(', ');
}
function vehicleText(v, lang) {
  const parts = [VEHICLE[v.k][lang]];
  if (v.kg) parts.push(UNIT.kg[lang](v.kg)); else if (v.t) parts.push(UNIT.t[lang](v.t));
  if (v.m3) parts.push(UNIT.m3[lang](v.m3));
  return parts.join(', ');
}
function experience(facts, lang) {
  const out = [];
  if (facts.since) out.push(UNIT.since[lang](facts.since));
  if (facts.years) out.push(UNIT.years[lang](facts.years));
  if (facts.jobs) out.push(UNIT.jobs[lang](facts.jobs));
  if (facts.workers) out.push(UNIT.workers[lang](...facts.workers));
  return out;
}
const dateText = (date, lang) => {
  const d = date ? new Date(date) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  // «21 ноября 2026 г.» без «г.»: дальше в тексте своя точка.
  return lang === 'ka' ? d.toISOString().slice(0, 10).split('-').reverse().join('.') : d.toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');
};
// Страницы есть у перевозки, грузчиков и мусора; у остальных (эвакуатор, подъёмник) исполнителей нет — в каталог.
const WITH_PAGE = ['movers', 'van', 'junk'];
const serviceHref = (code, lang) => localizedPath(lang, WITH_PAGE.includes(code) ? `/s/${BUILT_IN[code]}-tbilisi` : '/catalog');
const nameOf = row => row.display_name || row.name;
const digits = phone => String(phone || '').replace(/\D/g, '');

// WhatsApp есть у мобильных номеров Грузии (+995 5…), у городских его не бывает (владелец 2026-12-12): кнопка показывается всем
// компаниям с мобильным — основным или из «Ещё номера» — без ручной отметки в facts.channels.
const waPhone = row => require('./ownerSms.service').mobileOf(row);
const hasWhatsapp = (row, facts) => Boolean(waPhone(row)) || (facts.channels || []).includes('whatsapp');

// Ссылка канала связи. В WhatsApp — готовый текст «нашёл вас на xtender.ge», чтобы компания видела, откуда клиент.
function channelHref(channel, phone, lang, name) {
  const d = digits(phone);
  if (!d) return null;
  if (channel === 'call') return 'tel:+' + d;
  if (channel === 'viber') return 'viber://chat?number=%2B' + d;
  const hello = { ka: `გამარჯობა! თქვენი ნომერი xtender.ge-ზე ვნახე (${name}).`, ru: `Здравствуйте! Нашёл ваш номер на xtender.ge (${name}).`, en: `Hello! I found your number on xtender.ge (${name}).` }[lang];
  return `https://wa.me/${d}?text=${encodeURIComponent(hello)}`;
}

const REVIEW_SERVICES = ['movers', 'van', 'junk', 'tow', 'bucket_lift'];
function reviewsModel(list, copy, lang) {
  const items = list.map(r => ({ rating: Number(r.rating), service: r.service, comment: r.comment || '', date: dateText(r.created_at, lang),
    facts: [r.price_match && copy.priceMatch[r.price_match], r.on_time && copy.onTime[r.on_time], r.price_paid ? copy.paid(r.price_paid) : null].filter(Boolean) }));
  const n = items.length;
  const avg = n ? Math.round(items.reduce((a, r) => a + r.rating, 0) / n * 10) / 10 : null;
  const match = list.filter(r => r.price_match === 'yes').length, asked = list.filter(r => r.price_match).length;
  const onTime = list.filter(r => r.on_time === 'yes').length, askedTime = list.filter(r => r.on_time).length;
  return { items, n, avg, line: n ? copy.reviewsLine({ avg, n, match, asked, onTime, askedTime }) : '' };
}

// Город карточки для заголовка, описания и H1 — по «где работает» (facts.areas). Раньше везде стоял Тбилиси, и у компаний, которые по карточке
// работают только в Батуми, Кутаиси и т. п., заголовок говорил неправду (аудит 2026-12-17, docs/seo-audit-2026-12-17.md, 5.2).
// Тбилиси — если районов нет, если среди них есть район Тбилиси, «вся Грузия», регионы или рейс из Тбилиси; иначе первый город из списка.
const TBILISI_AREAS = new Set(['tbilisi_all', 'tbilisi_suburbs', 'route_tbilisi_batumi', 'georgia', 'regions']);
function cityOf(facts) {
  const areas = Array.isArray(facts && facts.areas) ? facts.areas : [];
  if (!areas.length || areas.some(code => TBILISI_AREAS.has(code))) return 'tbilisi';
  return areas.find(code => COPY.ka.inCities[code]) || 'tbilisi';
}

function model(row, lang, { similar = [], now = new Date(), context = null, contacts = 0, reviews = [], canReview = false } = {}) {
  lang = LANGS.includes(lang) ? lang : 'ka';
  const copy = COPY[lang], pageCopy = PAGE[lang];
  const facts = json(row.facts, {});
  // Хлебные крошки: у карточки из другого города раздел каталога подписан без города («Плитка», а не «Плитка и керамогранит в Тбилиси») —
  // раздел один на всю Грузию, и крошка не должна говорить «Тбилиси» про компанию из Батуми. Страница услуги (грузчики, перевозки) остаётся
  // «… — Тбилиси»: так называется сама страница, на которую крошка ведёт.
  const cityCode = cityOf(facts), inCity = copy.inCities[cityCode];
  const city = { code: cityCode, inCity, name: cityCode === 'tbilisi' ? copy.area : AREA[cityCode][lang], nameEn: cityCode === 'tbilisi' ? 'Tbilisi' : AREA[cityCode].en };
  const services = json(row.services, []).filter(code => pageCopy.services[code]);
  const items = services.map(code => ({ code, title: pageCopy.services[code][0], text: pageCopy.services[code][1], href: serviceHref(code, lang) }));
  // Магазин или мастер без раздела каталога: услуги — из его карточки.
  if (!items.length) (facts.extras || []).filter(code => EXTRA[code]).slice(0, 4).forEach(code => items.push({ code, title: EXTRA[code][lang], text: '',
    href: CATALOG_OF[code] ? localizedPath(lang, '/catalog/' + CATALOG_OF[code].slug) : localizedPath(lang, '/') + '#home-companies', crumb: CATALOG_OF[code] && (cityCode === 'tbilisi' ? CATALOG_OF[code][lang].h1 : CATALOG_OF[code][lang].name) }));
  const label = items.slice(0, 3).map(i => i.title).join(', ') || pageCopy.services.movers[0];
  const prices = (facts.prices || []).map(p => ({ label: PRICE[p.item][lang], value: priceText(p, lang) }));
  const hours = hoursText(facts.hours, lang);
  const areas = (facts.areas || []).map(code => AREA[code][lang]);
  const extras = (facts.extras || []).map(code => EXTRA[code][lang]);
  const vehicles = (facts.vehicles || []).map(v => vehicleText(v, lang));
  const name = nameOf(row), slug = row.slug, checked = dateText(row.facts_checked || row.updated_at, lang);
  const from = lowest(facts, lang);
  const extraChannels = new Set(facts.channels || []);
  if (waPhone(row)) extraChannels.add('whatsapp');
  const channels = ['call', ...['whatsapp', 'viber'].filter(c => extraChannels.has(c))].map(channel => ({ channel, label: copy[channel], href: localizedPath(lang, `/go/${slug}/${channel}`) }));
  const crumbs = [{ name: copy.home, href: localizedPath(lang, '/') }];
  if (items[0]) crumbs.push({ name: items[0].crumb || `${items[0].title} — ${copy.area}`, href: items[0].href });
  crumbs.push({ name, href: localizedPath(lang, '/company/' + slug) });
  const priceLine = prices.map(p => `${p.label} — ${p.value}`).join('; ');
  const review = reviewsModel(reviews, copy, lang);
  return {
    lang, copy, city, name, slug, items, label, prices, hours, areas, extras, vehicles, experience: experience(facts, lang), from, checked,
    // Номер целиком на страницу не попадает: открывается после кода из SMS (contact).
    phone: require('../config/catalogContacts').maskedPhone(row.phone), channels, crumbs, similar,
    indexable: isIndexable(row) && !isDemo(row),
    demo: isDemo(row),
    open: openStatus(facts.hours, copy, lang, now),
    priceContext: context ? copy.priceContext(context) : '',
    contacts: contacts >= CONTACTS_SHOWN ? copy.contacts(contacts) : '',
    reviews: review, canReview, external: require('../config/company-completion').ratingOf(slug, lang), photos: photosOf(row, lang),
    reviewServices: REVIEW_SERVICES.filter(code => pageCopy.services[code]).map(code => ({ code, title: pageCopy.services[code][0] })),
    unconfirmed: copy.unconfirmed.replace('{date}', checked),
    // Дата подтверждения модератором (ownerBot.service setConfirmed); пусто — страница не подтверждена.
    confirmed: row.owner_confirmed_at ? dateText(row.owner_confirmed_at, lang) : '',
    // «Что мы знаем о компании» (config/company-known.js): только у компаний, у которых проверена хотя бы одна дата.
    known: require('../config/company-known').knownOf(slug, lang, { experience: experience(facts, lang), items, prices, reviewsN: review.n, confirmed: Boolean(row.owner_confirmed_at) }),
    priceNote: copy.priceNote.replace('{date}', checked),
    removeText: copy.removeText.replace('{source}', `${row.facts_source || row.website || '—'}${checked ? ', ' + checked : ''}`),
    summary: copy.summary({ name, label: label.toLowerCase(), price: from, hours, areas: areas.slice(0, 4).join(', '), inCity }),
    // Доп. услуги, которых нет в «что делает»: иначе ответ «двери и окна. Также: двери и окна».
    faq: copy.faq({ name, label, prices: priceLine, hours, areas: areas.join(', '), extras: extras.filter(e => !items.some(i => i.title === e)).join(', '), edited: Boolean(row.edited_at) }),
    title: copy.seoTitle(name, items.map(i => i.title), from, inCity),
    metaDescription: copy.seoDescription({ name, label: items.slice(0, 4).map(i => i.title.toLowerCase()).join(', ') || label.toLowerCase(), price: from, hours, areas: areas.slice(0, 3).join(', '), inCity }),
    // Вторая строка заголовка H1 («услуга в городе») и часы работы для разметки Google (docs/page-seo-checklist.md, часть 1).
    h1Tail: items.length ? `${label.toLowerCase()} ${inCity}` : '',
    hoursSpec: hoursSpec(facts.hours),
    compareHref: items[0] ? items[0].href + '#companies' : null,
  };
}

// Карточка видна, если открыта (listed_at), не убрана по просьбе владельца и компания ещё не на xtender:
// у подтвердившей своя страница исполнителя по тому же адресу.
// Справочник (docs/directory.md): тысячи компаний с других сайтов лежат в той же таблице с source 'directory…'. Для главной, поиска,
// карт сайта и «похожих» они не нужны (withDirectory = false), только для страниц каталога и карточки по прямой ссылке.
// Скрыты по просьбе владельца: карточки нет на сайте, в карте сайта и в списках (запись в базе остаётся; вернуть — убрать slug отсюда).
// davitiani — 2026-12-14.
const HIDDEN_SLUGS = new Set(['davitiani']);
const isDirectory = row => /^directory/.test(String(row.source || ''));
async function visibleRows(withDirectory = false) {
  const rows = (await pool.query("SELECT * FROM outreach_prospects WHERE listed_at IS NOT NULL AND removed_at IS NULL AND slug IS NOT NULL" + (withDirectory ? '' : " AND source NOT LIKE 'directory%'"))).rows;
  if (!rows.length) return [];
  const registered = new Set((await pool.query('SELECT phone, public_slug FROM masters WHERE is_active = true')).rows.flatMap(m => [m.phone, m.public_slug]).filter(Boolean));
  const approved = new Map((await pool.query("SELECT prospect_id, COUNT(*)::int AS n FROM listing_reviews WHERE status = 'approved' GROUP BY prospect_id")).rows.map(r => [r.prospect_id, r.n]));
  return withMedia(rows.filter(r => !isDemo(r) && !HIDDEN_SLUGS.has(r.slug) && !registered.has(r.phone) && !registered.has(r.slug)).map(r => Object.assign(r, { reviews_n: approved.get(r.id) || 0 })));
}

async function rowBySlug(slug) {
  if (typeof slug !== 'string' || !SLUG_RE.test(slug)) return null;
  return (await visibleRows(true)).find(r => r.slug === slug) || demoRow(slug);
}

const sharesService = (row, services) => json(row.services, []).some(code => services.includes(code));
function sortRows(rows) {
  const min = r => Math.min(...(json(r.facts, {}).prices || []).map(p => p.exact || p.from), Infinity);
  return rows.sort((a, b) => rowScore(b) - rowScore(a) || min(a) - min(b) || nameOf(a).localeCompare(nameOf(b)));
}

// «Другие компании» у карточек справочника (аудит 2026-12-17, docs/seo-audit-2026-12-17.md, 5.1). Раньше блок брал только компании с общей
// услугой (services), а у карточек справочника services пуст: блок был пустым, и на карточки никто не ссылался (по ссылкам с главной
// находилось 508 из 4 052). Теперь — другие карточки справочника того же раздела каталога (первая доп. услуга, которая ведёт в раздел).
// Карточки обычных компаний сюда не входят и сами соседей из справочника не получают (docs/directory.md: справочник не попадает в «похожие» обычных).
// Порядок — по хэшу адреса, а не по рейтингу: так входящие ссылки получает каждая карточка, а не только «лучшие». Два соседа по кругу
// (каждая карточка получает не меньше двух ссылок и раздел связан целиком) и ещё четыре «дальних» — сначала того же города, по хэшу «адрес:номер»,
// чтобы до любой карточки раздела было несколько переходов, а не сотни. Набор один и тот же на трёх языках и не меняется между запросами.
const NEIGHBOURS = 6;
const hash32 = text => { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const sectionOf = row => {
  const extras = json(row.facts, {}).extras || [], code = extras.find(c => CATALOG_OF[c]) || extras[0];
  return code ? (CATALOG_OF[code] ? CATALOG_OF[code].slug : code) : null;
};
function neighbours(row, pool) {
  const section = sectionOf(row);
  if (!section) return [];
  const ring = pool.filter(r => r.id === row.id || (isDirectory(r) && rowIndexable(r) && sectionOf(r) === section))
    .map(r => ({ r, h: hash32(r.slug) })).sort((a, b) => a.h - b.h || (a.r.slug < b.r.slug ? -1 : 1)).map(x => x.r);
  const n = ring.length, at = ring.findIndex(r => r.id === row.id);
  if (n < 2) return [];
  const chosen = new Set([row.id]), take = (list, r) => { if (r && !chosen.has(r.id)) { chosen.add(r.id); list.push(r); } };
  const around = [], far = [];
  take(around, ring[(at + 1) % n]); take(around, ring[(at - 1 + n) % n]);
  const city = cityOf(json(row.facts, {})), others = ring.filter(r => r.id !== row.id);
  const sameCity = others.filter(r => cityOf(json(r.facts, {})) === city);
  for (const source of [sameCity, others]) {
    for (let k = 0; source.length && k < 60 && far.length + around.length < NEIGHBOURS; k++) take(far, source[hash32(row.slug + ':' + k) % source.length]);
  }
  for (const r of others) if (far.length + around.length < NEIGHBOURS) take(far, r);
  return [...far, ...around];
}

// visitor — кука браузера (ставится на кнопке связи): кто связался с компанией с этой карточки, может оставить отзыв.
async function bySlug(slug, lang, { visitor = null, now = new Date() } = {}) {
  const all = await visibleRows();
  const valid = typeof slug === 'string' && SLUG_RE.test(slug);
  // Нет среди обычных — ищем в справочнике (тысячи записей грузим только по прямой ссылке на его карточку).
  let everyone = null;
  let row = valid ? all.find(r => r.slug === slug) : null;
  if (valid && !row) { everyone = await visibleRows(true); row = everyone.find(r => r.slug === slug) || await demoRow(slug); }
  if (!row) return null;
  lang = LANGS.includes(lang) ? lang : 'ka';
  const services = json(row.services, []);
  const others = sortRows(all.filter(r => r.id !== row.id && sharesService(r, services) && rowIndexable(r))).slice(0, 4);
  const linked = !others.length && isDirectory(row) ? neighbours(row, everyone) : others;
  const similar = linked.map(r => ({ name: nameOf(r), href: localizedPath(lang, '/company/' + r.slug), from: lowest(json(r.facts, {}), lang) }));
  // Сравнение цен: самая низкая цена «от» у компаний той же главной услуги — только если их хотя бы три.
  const main = services[0];
  const lows = all.filter(r => main && json(r.services, []).includes(main)).map(r => lowestNumber(json(r.facts, {}))).filter(v => v !== null);
  const context = lows.length >= 3 && PAGE[lang].services[main]
    ? { n: lows.length, label: PAGE[lang].services[main][0], min: Math.min(...lows), max: Math.max(...lows), median: median(lows), href: serviceHref(main, lang) + '#companies' } : null;
  const contacts = (await pool.query("SELECT COUNT(*)::int AS n FROM listing_clicks WHERE prospect_id = $1 AND created_at > NOW() - INTERVAL '30 days'", [row.id])).rows[0].n;
  const reviews = (await pool.query("SELECT * FROM listing_reviews WHERE prospect_id = $1 AND status = 'approved' ORDER BY created_at DESC LIMIT 50", [row.id])).rows;
  const card = model(row, lang, { similar, now, context, contacts, reviews, canReview: await contacted(row.id, visitor) });
  card.logo = logoOf(row);
  card.botUsername = process.env.TELEGRAM_BOT_USERNAME || 'xtendergebot';
  card.extraCodes = json(row.facts, {}).extras || [];
  card.contactCopy = require('../config/company-contact-copy')[lang];
  // Профиль из Facebook (config/company-profiles.js): своё описание, направления, видео, адрес, Facebook и Messenger.
  card.profile = require('../config/company-profiles').profileOf(row.slug, lang);
  if (card.profile) Object.assign(card, require('../config/company-profiles').pageFields(card.profile, { name: card.name, checked: card.checked, hasPrices: card.prices.length > 0, faq: card.faq }));
  card.about = aboutOf(row, lang) || (card.profile && card.profile.about) || [];
  // Правил модератор — данные и цены больше не приписываем сайту компании.
  if (row.edited_at) Object.assign(card, { unconfirmed: COPY[lang].unconfirmedEdited.replace('{date}', card.checked), priceNote: COPY[lang].priceNoteEdited.replace('{date}', card.checked) });
  return card;
}

const VISITOR_RE = /^[a-f0-9]{32}$/;
async function contacted(prospectId, visitor) {
  if (!visitor || !VISITOR_RE.test(visitor)) return false;
  return (await pool.query('SELECT id FROM listing_clicks WHERE prospect_id = $1 AND visitor = $2 LIMIT 1', [prospectId, visitor])).rows.length > 0;
}

// Таблица «Компании и цены» для страницы услуги: компании с этой услугой, сначала с большим числом фактов.
// Компании страницы задачи по её адресу (config/landing-companies.js); нет записи — по услугам страницы.
async function forPage(slug, services, lang) {
  const rule = require('../config/landing-companies')[slug];
  if (!rule) return forServices(services, lang);
  return tableRows((await visibleRows()).filter(r => matches(r, rule)), lang);
}

// Подходит ли компания под правило страницы: услуга из карточки или район вместе с разделом.
function matches(r, rule) {
  const facts = json(r.facts, {});
  return (rule.extras || []).some(code => (facts.extras || []).includes(code))
    || Boolean(rule.areas && (!rule.services || sharesService(r, rule.services)) && (facts.areas || []).some(code => rule.areas.includes(code)));
}

// Адреса компаний страницы — для навыка ассистента: их он называет первыми.
async function slugsForPage(slug) {
  const rule = require('../config/landing-companies')[slug];
  return rule ? (await visibleRows()).filter(r => matches(r, rule)).map(r => r.slug) : [];
}

// Один раз дописывает услуги из config/company-abilities.js в карточки; потом карточки правятся сами.
async function ensureAbilities() {
  const settings = require('./settings.service'), KEY = 'listing_abilities_added';
  if (await settings.getSetting(KEY)) return 0;
  const list = require('../config/company-abilities');
  let n = 0;
  for (const r of await visibleRows()) {
    if (r.edited_at) continue; // правил модератор — не дописываем
    const add = list[nameOf(r)];
    if (!add) continue;
    const facts = json(r.facts, {});
    facts.extras = [...new Set([...(facts.extras || []), ...add])];
    await pool.query('UPDATE outreach_prospects SET facts = $2::jsonb WHERE id = $1', [r.id, JSON.stringify(cleanFacts(facts))]);
    n++;
  }
  if (n) await settings.setSetting(KEY, '1');
  return n;
}

// Один раз дописывает часы и цены из config/company-hours.js туда, где их нет.
async function ensureHours() {
  const settings = require('./settings.service'), KEY = 'listing_hours_added';
  if (await settings.getSetting(KEY)) return 0;
  const { hours, prices } = require('../config/company-hours');
  let n = 0;
  for (const r of await visibleRows()) {
    if (r.edited_at) continue; // правил модератор — не дописываем
    const name = nameOf(r), facts = json(r.facts, {});
    if ((!hours[name] || facts.hours) && (!prices[name] || facts.prices)) continue;
    if (hours[name] && !facts.hours) facts.hours = hours[name];
    if (prices[name] && !facts.prices) facts.prices = prices[name];
    await pool.query('UPDATE outreach_prospects SET facts = $2::jsonb WHERE id = $1', [r.id, JSON.stringify(cleanFacts(facts))]);
    n++;
  }
  if (n) await settings.setSetting(KEY, '1');
  return n;
}

// Один раз на карточку дописывает то, чего в ней нет: услуги, цены, техника (config/company-completion.js, PATCHES).
// Уже заполненное не трогает; убранное вручную после первого раза не возвращает.
async function ensureCompletion() {
  const settings = require('./settings.service'), { PATCHES } = require('../config/company-completion');
  let n = 0;
  for (const r of await visibleRows()) {
    if (r.edited_at) continue; // правил модератор — не дописываем
    const patch = PATCHES[r.slug], key = 'listing_completion_' + r.slug;
    if (!patch || await settings.getSetting(key)) continue;
    const facts = json(r.facts, {}), services = [...json(r.services, [])];
    for (const code of patch.services || []) if (!services.includes(code)) services.push(code);
    for (const p of patch.prices || []) if (!(facts.prices || []).some(x => x.item === p.item)) facts.prices = [...(facts.prices || []), p];
    for (const v of patch.vehicles || []) if (!(facts.vehicles || []).some(x => x.k === v.k)) facts.vehicles = [...(facts.vehicles || []), v];
    for (const x of patch.extras || []) if (!(facts.extras || []).includes(x)) facts.extras = [...(facts.extras || []), x];
    if (patch.hours) facts.hours = patch.hours; // сверено с Картами: заменяет и неверные часы из справочника
    await pool.query('UPDATE outreach_prospects SET services = $2::jsonb, facts = $3::jsonb WHERE id = $1', [r.id, JSON.stringify(services), JSON.stringify(cleanFacts(facts))]);
    await settings.setSetting(key, '1');
    n++;
  }
  return n;
}

async function forServices(services, lang) {
  if (!services || !services.length) return [];
  return tableRows((await visibleRows()).filter(r => sharesService(r, services)), lang);
}

// Какие карточки идут в список раздела мастеров: по услугам и доп. услугам карточки (config/category-companies.js). Списки разделов
// у нас про Тбилиси: компания, которая по карточке работает только в Батуми, Кутаиси, Рустави и т. п., в них не идёт
// (её карточка /company/… и страницы каталога остаются). Нет районов в карточке — оставляем.
const OTHER_CITIES = ['batumi', 'kutaisi', 'zugdidi', 'rustavi'];
function categoryFilter(code) {
  const rule = require('../config/category-companies')[code];
  if (!rule) return null;
  const has = r => (rule.services && sharesService(r, rule.services)) || (rule.extras || []).some(e => (json(r.facts, {}).extras || []).includes(e));
  const inTbilisi = r => { const areas = json(r.facts, {}).areas; return !Array.isArray(areas) || !areas.length || areas.some(c => !OTHER_CITIES.includes(c)); };
  return r => has(r) && inTbilisi(r);
}

// Сколько компаний в списке каждого раздела (главная и поиск): один запрос на все разделы, число то же, что в самом списке.
async function countsByCategory() {
  const rows = await visibleRows(), out = {};
  for (const code of Object.keys(require('../config/category-companies'))) out[code] = rows.filter(categoryFilter(code)).length;
  return out;
}

// Компании для списка раздела мастеров (config/category-companies.js): по услугам и доп. услугам карточки, лучшие первыми.
// Каждая — карточка (partials/firm-cards.ejs): оценка Google с датой, «открыто», до трёх фактов, фото работ — только то, что есть.
async function forCategory(code, lang) {
  const filter = categoryFilter(code);
  if (!filter) return [];
  lang = LANGS.includes(lang) ? lang : 'ka';
  const copy = require('../config/firm-card-copy')[lang];
  return sortRows((await visibleRows()).filter(filter)).map(r => {
    const m = model(r, lang), facts = [];
    const add = (label, value) => { if (value && facts.length < 3) facts.push({ label, value }); };
    add(copy.price, m.from);
    if (json(r.facts, {}).hours !== 'always') add(copy.hours, m.hours); // «круглосуточно» уже сказано строкой «Работает круглосуточно»
    add(copy.vehicles, m.vehicles.slice(0, 2).join(', '));
    add(copy.areas, m.areas.slice(0, 3).join(', '));
    add(copy.services, m.extras.slice(0, 3).join(', '));
    const open = m.open ? { on: Boolean(m.open.open), text: m.open.text } : null;
    // Макет выдачи 2026-12-14: цена за задачу, «полностью/частично», «что делают», районы и «что известно» (config/company-known.js).
    const has = c => m.items.some(i => i.code === c), areaList = m.areas, fit = code === 'movers' && !(has('movers') && has('van')) ? 'partial' : 'full';
    const does = [...m.items.map(i => i.title), ...m.extras.filter(e => !m.items.some(i => i.title === e)).map(e => e.replace(/^и /, ''))].slice(0, 6).join(', ');
    const card = { fit, price: taskPrice(code, json(r.facts, {}), lang), priceItems: itemPrices(json(r.facts, {}), lang), minPrice: m.from, does, areasLine: areaList.slice(0, 3).join(', ') + (areaList.length > 3 ? ' +' + (areaList.length - 3) : ''),
      known: require('../config/company-known').cardOf(r.slug, lang, { experience: m.experience, reviewsN: r.reviews_n || 0, confirmed: Boolean(r.owner_confirmed_at) }) };
    return { ...card, name: m.name, slug: r.slug, wa: hasWhatsapp(r, json(r.facts, {})), href: localizedPath(lang, '/company/' + r.slug), logo: logoOf(r), sub: m.items.slice(0, 3).map(i => i.title).join(' · '),
      rating: m.external ? m.external.text : '', open, facts, photos: m.photos ? m.photos.items.slice(0, 6) : [], photosTitle: m.photos ? m.photos.title : '',
      // Кадры роликов компании (поиск /search): путь к картинке есть не у каждого ролика.
      videos: ((require('../config/company-profiles').profileOf(r.slug, lang) || {}).videos || []).map((v, n) => ({ n, t: v.title, p: v.thumb })).filter(v => v.p) };
  });
}

// Все компании каталога с разделами, в которые они попадают (выбор моделью, services/rank.service.js): карточка как в списке раздела.
async function rankCards(lang) {
  const map = new Map();
  for (const code of Object.keys(require('../config/category-companies'))) for (const c of await forCategory(code, lang)) {
    const e = map.get(c.slug) || { card: c, codes: [] };
    e.codes.push(code); map.set(c.slug, e);
  }
  return [...map.values()];
}

function tableRows(rows, lang) {
  return sortRows(rows).map(r => {
    const m = model(r, lang);
    return { name: m.name, href: localizedPath(lang, '/company/' + r.slug), from: m.from, hours: m.hours, more: [...m.extras, ...m.vehicles].slice(0, 3).join(', '),
      rating: m.external ? m.external.text : '', indexable: m.indexable };
  });
}

async function published() {
  return (await visibleRows(true)).filter(rowIndexable).map(r => r.slug);
}

// Нажатие кнопки связи: запоминаем (результат для разговора с компанией) и отдаём адрес канала.
async function click(slug, channel, lang, visitor = null) {
  if (!CHANNELS.includes(channel)) return null;
  const row = await rowBySlug(slug);
  if (!row) return null;
  const facts = json(row.facts, {});
  if (channel !== 'call' && !(channel === 'whatsapp' ? hasWhatsapp(row, facts) : (facts.channels || []).includes(channel))) return null;
  const href = channelHref(channel, channel === 'whatsapp' ? waPhone(row) || row.phone : row.phone, LANGS.includes(lang) ? lang : 'ka', nameOf(row));
  if (!href) return null;
  if (!isDemo(row)) await pool.query('INSERT INTO listing_clicks (prospect_id, channel, page, visitor) VALUES ($1, $2, $3, $4)', [row.id, channel, 'company', visitor && VISITOR_RE.test(visitor) ? visitor : null]);
  return href;
}

// Номер компании без записи обращения (для ИИ-ассистента: обращение пишется при нажатии на ссылку, через contact()).
async function phoneOf(slug) {
  const row = await rowBySlug(slug);
  return row && row.phone ? { phone: formattedPhone(row.phone) } : null;
}

// Номер компании после кода из SMS (сессия каталога): записывает обращение и отдаёт номер и ссылку для звонка.
async function contact(slug, channel, lang, visitor) {
  const row = await rowBySlug(slug);
  if (!row) return null;
  // Facebook, Messenger и ролики (профиль из Facebook): ссылок в разметке страницы нет, адрес отдаём после кода из SMS.
  const social = /^(facebook|messenger|video):?([0-3])?$/.exec(String(channel || ''));
  if (social) {
    const p = require('../config/company-profiles').profileOf(row.slug, LANGS.includes(lang) ? lang : 'ka');
    const kind = social[1];
    const href = !p ? null : kind === 'facebook' ? p.facebook : kind === 'messenger' ? p.messenger : (p.videos[Number(social[2])] || {}).url;
    if (!href) return null;
    await pool.query('INSERT INTO listing_clicks (prospect_id, channel, page, visitor) VALUES ($1, $2, $3, $4)', [row.id, kind, 'company', visitor && VISITOR_RE.test(visitor) ? visitor : null]);
    return { href, phone: formattedPhone(row.phone) };
  }
  const href = await click(slug, channel, lang, visitor);
  return href ? { href, phone: formattedPhone(row.phone), wa: formattedPhone(waPhone(row) || row.phone) } : null;
}

// Плеер ролика: на странице стоит наш адрес /company/<slug>/video/<n>, а адрес Facebook виден только при загрузке плеера.
async function videoEmbed(slug, n) {
  const row = await rowBySlug(slug);
  const p = row && require('../config/company-profiles').profileOf(row.slug, 'ka');
  const v = p && p.videos[Number(n)];
  return v ? v.embed : null;
}

// Отзыв с карточки: только от того, кто связался с компанией кнопкой на ней (visitor) и подтвердил номер кодом (phone —
// из сессии каталога после SMS). Вопросы вместо одной звезды; один отзыв с номера; публикует модератор.
const ANSWERS = { price_match: ['yes', 'higher', 'lower'], on_time: ['yes', 'no'] };
async function submitReview(slug, { visitor, phone, lang, rating, service, price_paid, price_match, on_time, comment } = {}) {
  const row = await rowBySlug(slug);
  if (!row) return null;
  if (!await contacted(row.id, visitor)) return { error: 'no_contact' };
  if (!phone) return { error: 'phone' };
  const stars = Number(rating);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { error: 'invalid' };
  const text = String(comment || '').replace(/\s+/g, ' ').trim().slice(0, 1000);
  if (require('../config/phoneInText').hasPhone(text)) return { error: 'phone_in_text' };
  const paid = Number.isInteger(Number(price_paid)) && Number(price_paid) > 0 && Number(price_paid) < 100000 ? Number(price_paid) : null;
  const values = [row.id, phone, stars, REVIEW_SERVICES.includes(service) ? service : '', paid,
    ANSWERS.price_match.includes(price_match) ? price_match : '', ANSWERS.on_time.includes(on_time) ? on_time : '', text, LANGS.includes(lang) ? lang : 'ka'];
  if ((await pool.query('SELECT id FROM listing_reviews WHERE prospect_id = $1 AND phone = $2', [row.id, phone])).rows.length) return { error: 'already' };
  const saved = (await pool.query(`INSERT INTO listing_reviews (prospect_id, phone, rating, service, price_paid, price_match, on_time, comment, lang)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`, values)).rows[0];
  await require('./telegram.service').notifyModeratorText(
    `⭐ Отзыв на карточку ${nameOf(row)} (/company/${row.slug}): ${stars}/5${values[5] ? ', ' + COPY.ru.priceMatch[values[5]] : ''}${values[6] ? ', ' + COPY.ru.onTime[values[6]] : ''}${paid ? ', заплатил ' + paid + ' ₾' : ''}. ${text || '(без текста)'}\nНомер автора: ${phone}.`,
    { inline_keyboard: [[{ text: '✅ Опубликовать', callback_data: 'lr:ok:' + saved.id }, { text: '🚫 Скрыть', callback_data: 'lr:hide:' + saved.id }]] });
  return { ok: true };
}

// Кнопка модератора в Telegram: опубликовать или скрыть отзыв.
async function moderateReview(id, action) {
  if (!/^\d{1,10}$/.test(String(id)) || !['ok', 'hide'].includes(action)) return null;
  const row = (await pool.query('SELECT id FROM listing_reviews WHERE id = $1', [Number(id)])).rows[0];
  if (!row) return null;
  await pool.query('UPDATE listing_reviews SET status = $2, moderated_at = NOW() WHERE id = $1', [row.id, action === 'ok' ? 'approved' : 'hidden']);
  return action === 'ok' ? 'approved' : 'hidden';
}

// «Это моя компания» / «удалить страницу»: заявка модератору, менеджер проверяет звонком на номер компании.
async function request(slug, kind, { contact = '', note = '' } = {}) {
  if (!['claim', 'remove'].includes(kind)) return null;
  const row = await rowBySlug(slug);
  if (!row) return null;
  const phone = String(contact).replace(/[^\d+]/g, '').slice(0, 20);
  if (phone.replace(/\D/g, '').length < 9) return { error: 'contact' };
  const text = String(note || '').replace(/\s+/g, ' ').trim().slice(0, 500);
  const recent = (await pool.query("SELECT COUNT(*)::int AS n FROM listing_requests WHERE prospect_id = $1 AND created_at > NOW() - INTERVAL '1 day'", [row.id])).rows[0].n;
  if (recent >= 5) return { ok: true };
  await pool.query('INSERT INTO listing_requests (prospect_id, kind, contact, note) VALUES ($1, $2, $3, $4)', [row.id, kind, phone, text]);
  // Журнал шагов владельца: модератору и так уходит сообщение ниже, отдельной строки не нужно.
  await require('./ownerEvents.service').record(row.id, kind === 'remove' ? 'remove_request' : 'claim_form');
  await require('./telegram.service').notifyModeratorText(`${kind === 'remove' ? '🗑 Просят удалить карточку' : '✋ Владелец хочет подтвердить карточку'}: ${nameOf(row)} (/company/${row.slug}). Телефон: ${phone}. Номер компании: ${row.phone || '—'}.${text ? ' Комментарий: ' + text : ''}`,
    // Без Telegram: модератор звонит на номер компании и подтверждает страницу этой кнопкой.
    kind === 'claim' ? { inline_keyboard: [[require('./ownerBot.service').confirmButton(row.id, 0, row.owner_confirmed_at)]] } : undefined);
  return { ok: true };
}

// Загрузка фактов (API с ключом бота, как «Компании для обзвона»): по сайту или номеру компании из списка.
// listed: true — открыть карточку, false — закрыть. Карточку, которую владелец просил убрать, загрузка не вернёт.
async function setListings(list) {
  if (!Array.isArray(list) || !list.length || list.length > 500) throw require('./providerDraft.service').fail('invalid_request', 'Send "listings": a list of 1–500 companies.');
  const prospects = require('./prospect.service');
  const result = { updated: 0, skipped: [] };
  const known = new Set((await require('./providerDraft.service').services()).map(s => s.code));
  for (const [index, raw] of list.entries()) {
    const site = raw && prospects.website(raw.website);
    const [phone] = raw ? prospects.phones(raw.phone || '') : [];
    const row = (site || phone) && (await pool.query('SELECT * FROM outreach_prospects WHERE ($1::text IS NOT NULL AND website = $1) OR ($2::text IS NOT NULL AND phone = $2) ORDER BY id LIMIT 1', [site || null, phone || null])).rows[0];
    if (!row) { result.skipped.push({ index, reason: 'not_found' }); continue; }
    if (row.removed_at) { result.skipped.push({ index, reason: 'removed_by_owner' }); continue; }
    if (row.edited_at) { result.skipped.push({ index, reason: 'edited_by_moderator' }); continue; }
    const facts = cleanFacts(raw.facts);
    const checked = /^\d{4}-\d{2}-\d{2}$/.test(raw.facts_checked || '') ? raw.facts_checked : null;
    const name = typeof raw.display_name === 'string' ? raw.display_name.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    // Услуги — по сайту компании, если указаны (только коды справочника); иначе остаются из списка обзвона.
    const services = Array.isArray(raw.services) ? [...new Set(raw.services.filter(code => known.has(code)))] : null;
    await pool.query(`UPDATE outreach_prospects SET display_name = $2, facts = $3::jsonb, facts_source = $4, facts_checked = $5, listed_at = $6, services = $7::jsonb, updated_at = NOW() WHERE id = $1`,
      [row.id, name || row.display_name || null, JSON.stringify(facts), String(raw.facts_source || row.website || '').slice(0, 300), checked || row.facts_checked || null,
        raw.listed === true ? (row.listed_at || new Date()) : null, JSON.stringify(services && services.length ? services : json(row.services, []))]);
    result.updated++;
  }
  await require('./companyPage.service').ensureProspectPages();
  return result;
}

// Неподтверждённые компании для главной: по разделам, сначала с логотипом и большим числом фактов.
async function homeCards(lang, limit = 200) {
  lang = LANGS.includes(lang) ? lang : 'ka';
  const rows = await visibleRows();
  return rows.map(r => ({ name: nameOf(r), href: localizedPath(lang, '/company/' + r.slug), logo: logoOf(r), unconfirmed: true, confirmed: Boolean(r.owner_confirmed_at),
    codes: json(r.services, []), extras: json(r.facts, {}).extras || [], groups: groupsOf(json(r.facts, {}).extras),
    services: (json(r.services, []).filter(c => PAGE[lang].services[c]).map(c => PAGE[lang].services[c][0]).join(' · ') || (json(r.facts, {}).extras || []).filter(c => EXTRA[c]).slice(0, 3).map(c => EXTRA[c][lang]).join(' · ')), n: 0, avg: null, rank: score(json(r.facts, {})) }))
    .sort((a, b) => Number(!!b.logo) - Number(!!a.logo) || b.rank - a.rank || a.name.localeCompare(b.name)).slice(0, limit);
}

// «Сторис» на главной: компании с профилем из Facebook (config/company-profiles.js), новые первыми. Кружок — логотип
// или буквы, подпись — раздел каталога; первое видео открывается по нажатию, без нажатия плеер не грузится.
async function stories(lang, limit = 12) {
  lang = LANGS.includes(lang) ? lang : 'ka';
  const { PROFILES, profileOf } = require('../config/company-profiles');
  const order = Object.keys(PROFILES);
  return (await visibleRows()).filter(r => PROFILES[r.slug] && !PROFILES[r.slug].plain)
    .sort((a, b) => new Date(b.listed_at) - new Date(a.listed_at) || order.indexOf(b.slug) - order.indexOf(a.slug))
    .slice(0, limit).map(r => {
      const p = profileOf(r.slug, lang), name = nameOf(r), extras = json(r.facts, {}).extras || [];
      const page = extras.map(code => CATALOG_OF[code]).find(Boolean), svc = json(r.services, []).find(c => PAGE[lang].services[c]);
      return { name, href: localizedPath(lang, '/company/' + r.slug), logo: logoOf(r),
        initials: name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase(),
        section: page ? page[lang].name : svc ? PAGE[lang].services[svc][0] : '' };
    });
}

// Витрина предложений для главной (решение владельца 2026-12-06): ряд на раздел каталога, в ряду — компании, у которых в профиле
// есть товарные группы этого раздела (config/catalog-goods.js). Только названия групп, без цен и фото из Facebook; карточка — ссылка
// на страницу компании. Ряд показываем, если в нём не меньше двух компаний; «Все» — если раздел уже открыт для поиска (от MIN компаний).
async function offers(lang, perRow = 10) {
  lang = LANGS.includes(lang) ? lang : 'ka';
  const { PROFILES } = require('../config/company-profiles');
  const { GOODS } = require('../config/catalog-goods');
  const { PAGES, MIN } = require('../config/catalog-pages');
  const { profileOf } = require('../config/company-profiles');
  const all = await visibleRows(), rows = all.filter(r => PROFILES[r.slug] && (PROFILES[r.slug].goods || []).length);
  const order = Object.keys(PROFILES);
  const out = [];
  for (const page of PAGES) {
    const cards = rows.map(r => {
      const mine = (PROFILES[r.slug].goods || []).filter(code => GOODS[code] && GOODS[code].group === page.slug);
      if (!mine.length) return null;
      const name = nameOf(r);
      return { slug: r.slug, name, href: localizedPath(lang, '/company/' + r.slug), logo: logoOf(r),
        initials: name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase(),
        goods: mine.slice(0, 3).map(code => GOODS[code][lang]), more: Math.max(0, mine.length - 3),
        // Ролики компании для ряда-рилсов на главной: номер = место в profileOf(...).videos, плеер — /company/<slug>/video/<n>.
        videos: profileOf(r.slug, lang).videos.map((v, n) => ({ n, t: v.title, r: v.ratio, p: v.thumb })) };
    }).filter(Boolean).sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug));
    if (cards.length < 2) continue;
    const inSection = all.filter(r => (json(r.facts, {}).extras || []).some(code => (page.extras || []).includes(code))).length;
    out.push({ slug: page.slug, title: page[lang].name, href: inSection >= MIN ? localizedPath(lang, '/catalog/' + page.slug) : '', cards: cards.slice(0, perRow) });
  }
  return out.sort((a, b) => b.cards.length - a.cards.length);
}

// Карточки для каталога и ИИ: услуги, цена «от», часы, районы.
async function catalogCards(lang) {
  lang = LANGS.includes(lang) ? lang : 'ka';
  return sortRows(await visibleRows(true)).map(r => {
    const m = model(r, lang), extras = json(r.facts, {}).extras || [];
    return { name: m.name, slug: r.slug, wa: hasWhatsapp(r, json(r.facts, {})), href: localizedPath(lang, '/company/' + r.slug), logo: logoOf(r), services: m.items.map(i => i.title).join(' · '), codes: json(r.services, []), extras,
      extrasEn: extras.filter(c => EXTRA[c]).map(c => EXTRA[c].en), extrasText: m.extras.slice(0, 4).join(', '), from: m.from, hours: m.hours, areas: m.areas, open: m.open && m.open.open, openText: m.open && m.open.text, unconfirmed: true, confirmed: Boolean(r.owner_confirmed_at) };
  });
}

// Доп. услуги из профиля (config/company-profiles.js, поле extras) — для карточки, которая уже открыта: загрузка из
// списка её больше не трогает. Порядок профиля идёт первым (первая услуга — раздел в крошках), остальные сохраняются.
// Повтор ничего не меняет.
async function ensureProfileExtras() {
  const { PROFILES } = require('../config/company-profiles');
  let n = 0;
  for (const r of await visibleRows()) {
    if (r.edited_at) continue; // правил модератор — не дописываем
    const want = ((PROFILES[r.slug] || {}).extras || []).filter(code => EXTRA[code]);
    if (!want.length) continue;
    const facts = json(r.facts, {}), now = facts.extras || [];
    const next = [...want, ...now.filter(code => !want.includes(code))];
    if (next.join() === now.join()) continue;
    await pool.query('UPDATE outreach_prospects SET facts = $2::jsonb WHERE id = $1', [r.id, JSON.stringify(cleanFacts({ ...facts, extras: next }))]);
    n++;
  }
  return n;
}

// Первая загрузка карточек из кода (config/company-listings-seed.js, решение владельца 2026-12-01): создаёт недостающие
// компании и открывает карточки, которые ещё не открывали. Удалённые владельцем и отказавшиеся от звонков не трогает.
async function ensureSeed() {
  const seed = require('../config/company-listings-seed'), prospects = require('./prospect.service');
  const result = { created: 0, opened: 0, skipped: 0 };
  for (const item of seed) {
    const site = prospects.website(item.website), [phone] = prospects.phones(item.phone || '');
    const find = async () => (await pool.query('SELECT * FROM outreach_prospects WHERE ($1::text IS NOT NULL AND website = $1) OR ($2::text IS NOT NULL AND phone = $2) ORDER BY id LIMIT 1', [site, phone || null])).rows[0];
    let row = await find();
    if (phone && (await pool.query('SELECT 1 AS x FROM outreach_optouts WHERE phone = $1', [phone])).rows.length) { result.skipped++; continue; }
    if (!row) {
      await prospects.importMany([{ name: item.name, phone: item.phone, website: item.website, services: item.services, found_where: item.source }], { source: 'seed_2026_12' });
      row = await find();
      if (!row) { result.skipped++; continue; }
      result.created++;
    } else if (!row.phone && phone && !(await pool.query('SELECT 1 AS x FROM outreach_prospects WHERE phone = $1', [phone])).rows.length) {
      await pool.query('UPDATE outreach_prospects SET phone = $2 WHERE id = $1', [row.id, phone]);
    }
    if (row.removed_at || row.listed_at || row.facts_checked) { result.skipped++; continue; }
    const done = await setListings([{ website: row.website || undefined, phone: row.phone || undefined, display_name: item.name, services: item.services, facts: item.facts, facts_source: item.source, facts_checked: item.checked, listed: true }]);
    result.opened += done.updated;
  }
  result.abilities = await ensureAbilities();
  result.profileExtras = await ensureProfileExtras();
  result.hours = await ensureHours();
  result.completion = await ensureCompletion();
  return result;
}

module.exports = { rowBySlug, ensureDemo, HIDDEN_SLUGS, SLUG_RE, rankCards, forCategory, countsByCategory, ensureHours, ensureCompletion, catalogCards, stories, offers, videoEmbed, ensureAbilities, slugsForPage, forPage, contact, phoneOf, homeCards, ensureSeed, QUALITY, cleanFacts, score, isIndexable, openStatus, model, bySlug, forServices, published, click, request, submitReview, moderateReview, setListings, channelHref, cityOf, neighbours };
