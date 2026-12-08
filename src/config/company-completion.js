// Полнота карточек компаний на образце «вывоз строительного мусора, Тбилиси» (владелец 2026-12-07, docs/company-catalog.md,
// «Полнота карточек»). Всё здесь проверено вживую 2026-12-07; ничего не выдумано. Ключ — slug карточки.
//
// rating  — оценка компании на Google Картах: только текстовая строка с подписью источника и датой. В разметку для Google
//           (AggregateRating) НЕ попадает и со своими отзывами не смешивается. Показывать можно только после сверки места
//           на Картах с карточкой по телефону/адресу (на 07.12 сверено: Gatana, SmartCleaner, Ecorent, Greeny, Metla Cleaning, Helpers City, Extra Clean).
// photos  — фото работ с сайта самой компании (решение владельца 2026-12-07), файлы в public/img/companies/work/<slug>/.
//           Только настоящие фото работ: иллюстрации и картинки ИИ не берём.
// patches — один раз дописываются в карточку то, чего в ней нет: услуги, цены, техника. Уже заполненное не трогаем
//           (исключение — hours, см. ниже); повтор ничего не меняет (listing.service.ensureCompletion).
//
// Чего здесь нет и почему (решение 2026-12-07): фото Gadaitane, Gadazidvebi24, Pereezd GE — рисунки ИИ и стоковые картинки,
// настоящих фото работ на их сайтах нет; часов у Demontaji нет ни на сайте, ни на Картах; «клиенты» Gatana и «поддержка 24/7»
// Ecorent — в карточке нет под них поля; видео Gadazidvebi24 — вставка видео есть только у страниц из Facebook.

const RATING = {
  gatana: { value: 5.0, count: 23, checked: '2026-12-07' },
  smartcleaner: { value: 4.8, count: 8, checked: '2026-12-07' },
  ecorent: { value: 5.0, count: 10, checked: '2026-12-07' },
  // Уборка (07.12.2026, место сверено по телефону с карточкой): Greeny 511 45 56 22, Metla 511 24 60 75, Helpers City 597 00 21 59,
  // Extra Clean 557 32 56 08. Не показываем: у Geo Cleaning (599 55 43 85) и Keep Clean на Картах нет отзывов; Sparkle (на Картах
  // «Sparkle service», другой телефон), Janitor, DMProClean, Helpy, Hcleaner, Sofa Clean Expert найти по телефону не удалось.
  'greeny-home': { value: 4.6, count: 92, checked: '2026-12-07' },
  metlacleaning: { value: 4.7, count: 153, checked: '2026-12-07' },
  helperscity: { value: 4.1, count: 71, checked: '2026-12-07' },
  extraclean: { value: 5.0, count: 47, checked: '2026-12-07' },
  // Эвакуаторы (07.12.2026, место сверено по телефону): Evakuatorebi.ge 557 63 76 37, Juba 032 270 00 00.
  evakuatorebi: { value: 5.0, count: 55, checked: '2026-12-07' },
  juba: { value: 4.4, count: 530, checked: '2026-12-07' },
  // Мастера на час и сборка (07.12.2026, сверено по телефону): CityHandyman 558 49 24 64.
  cityhandyman: { value: 4.9, count: 183, checked: '2026-12-07' },
  // Сантехники (07.12.2026, сверено по телефону): NeoFix 555 26 26 62 («წყლის ჟონვის დიაგნოსტიკა» на Картах), Santech Service 558 55 59 26.
  neofix: { value: 5.0, count: 410, checked: '2026-12-07' },
  santechservice: { value: 4.8, count: 45, checked: '2026-12-07' },
  // Электрики (07.12.2026, сверено по телефону): Electrik.ge 032 205 48 58.
  electrik: { value: 4.9, count: 369, checked: '2026-12-07' },
  // Бытовая техника (07.12.2026, сверено по телефону): DrBoService 557 16 20 00, Tbilisi Service 558 55 47 99 (на Картах «სარეცხი მანქანის ხელოსანი», ул. Цулукидзе).
  drboservice: { value: 5.0, count: 45, checked: '2026-12-07' },
  'tbilisi-service': { value: 4.9, count: 117, checked: '2026-12-07' },
  // Отопление (07.12.2026, сверено по телефону): «თბილისის სახელოსნო» 032 211 01 11.
  sakhelosno: { value: 4.3, count: 47, checked: '2026-12-07' },
};

const PHOTOS = {
  demontaji: [
    { n: 1, alt: { ka: 'კედლის დემონტაჟი', ru: 'Демонтаж стены', en: 'Wall demolition' } },
    { n: 2, alt: { ka: 'შენობის დემონტაჟი', ru: 'Демонтаж здания', en: 'Building demolition' } },
    { n: 3, alt: { ka: 'ექსკავატორი დემონტაჟზე', ru: 'Экскаватор на демонтаже', en: 'Excavator on a demolition site' } },
    { n: 4, alt: { ka: 'კედლის გახვრეტა', ru: 'Пробивка стены', en: 'Breaking through a wall' } },
    { n: 5, alt: { ka: 'ბეტონის ალმასით ბურღვა', ru: 'Алмазное бурение бетона', en: 'Diamond core drilling in concrete' } },
    { n: 6, alt: { ka: 'ბეტონის ფილის დემონტაჟი', ru: 'Разбор бетонной плиты', en: 'Breaking up a concrete slab' } },
  ],
};

const PATCHES = {
  // На сайте BoxMove есть страница «Вывоз мусора в Тбилиси»; в Google компания первая по этому запросу.
  boxmove: { services: ['junk'] },
  // В меню сайта Davitiani есть «вывоз мусора».
  davitiani: { services: ['junk'] },
  // Тарифы gadaitane.ge: «отходы от 50 ₾».
  gadaitane: { prices: [{ item: 'debris', from: 50 }] },
  // gatana.ge: «9-кубовые бункеры в наличии».
  gatana: { vehicles: [{ k: 'bunker', m3: 9 }] },
  // Часы — по карточке на Google Картах (проверено 2026-12-07, место сверено по адресу и телефону). Это единственный случай,
  // когда патч заменяет уже стоящее значение: у Ecorent там было «09–17 каждый день» из справочника, на Картах — пн–пт до 20,
  // сб до 18, вс выходной (в среду открытие в 9:30 — не учитываем). У SmartCleaner часов не было, на Картах — ежедневно 9–22.
  ecorent: { hours: [{ d: 'mon-fri', f: '09:00', t: '20:00' }, { d: 'sat', f: '09:00', t: '18:00' }] },
  // cleanservice.ge (07.12.2026): уборка после ремонта от 6 ₾/м², генеральная от 5 ₾/м²; в карточке цен не было.
  cleanservice: { prices: [{ item: 'cleaning_m2', from: 5 }, { item: 'cleaning_repair_m2', from: 6 }] },
  smartcleaner: { hours: [{ d: 'mon-sun', f: '09:00', t: '22:00' }] },
  // Доп. услуги по сайтам компаний (07.12.2026): gadazide-brm.ge — «ავეჯის დაშლა და აწყობა» на странице услуг; handymen.ge — «ავეჯის დაშლა-აწყობა-შეკეთება», электрик, отопление-охлаждение; cityhandyman.ge — «Ремонт и подключение бытовой техники».
  'gadazide-brm': { extras: ['assembly'] },
  handymen: { extras: ['assembly', 'electrical', 'aircon'] },
  // Полы и плитка (07.12.2026): на сайтах написано прямо — Metrix «იატაკის ნებისმიერი საფარის დაგება» (любое покрытие пола) и циклёвка паркета в работах,
  // Remonta.ge «იატაკის და კაფელის სამუშაოები», TrueHomeBuild «Монтаж напольных покрытий» и «Укладка плитки». Остальные «ремонт под ключ» без этих слов не трогаем.
  remonta: { extras: ['floor_work', 'tile_work'] },
  truehomebuild: { extras: ['floor_work', 'tile_work'] },
  // Euroremonti: на сайте «მალიარკა შპაკლი», «აპარატით ლესვა», «აპარატით ღებვა» (07.12.2026).
  euroremonti: { extras: ['plaster_work', 'paint_work', 'drywall_work'] },
  // Uniserv: страница «კონდიციონერი» — монтаж 200–250 ₾, ежедневно 10:00–23:00 (08.12.2026).
  // Окна, потолки (08.12.2026): cityhandyman.ge — «Установка дверей»; cherihome.ge — натяжные потолки (тот же телефон 599 87 18 86, что у Kvabis Sheketeba, но в «Гипсокартон» его не ставим: в карточке цена одна — «от 50 ₾» за диагностику котла, в списке потолков она вводила бы в заблуждение).
  cityhandyman: { extras: ['appliance_repair', 'window_work'] },
  // Мебель на заказ (08.12.2026): у Metrix на сайте страница «ავეჯის დამზადება თბილისში | შეკვეთით».
  metrix: { extras: ['floor_work', 'furniture_custom'] },
  uniserv: { extras: ['aircon'], prices: [{ item: 'aircon_install', from: 200 }], hours: [{ d: 'mon-sun', f: '10:00', t: '23:00' }] },
};

const COPY = {
  ka: {
    photosTitle: 'ნამუშევრების ფოტოები', photosNote: 'ფოტოები კომპანიის საიტიდან.',
    google: (value, count, date) => `Google Maps: ${value.toFixed(1).replace('.', ',')} · ${count} შეფასება (${date})`,
  },
  ru: {
    photosTitle: 'Фото работ', photosNote: 'Фото с сайта компании.',
    google: (value, count, date) => `Google Карты: ${value.toFixed(1).replace('.', ',')} · отзывов: ${count} (${date})`,
  },
  en: {
    photosTitle: 'Work photos', photosNote: 'Photos from the company’s website.',
    google: (value, count, date) => `Google Maps: ${value.toFixed(1)} · ${count} reviews (${date})`,
  },
};

// Очки доверия для порядка в списках (владелец 2026-12-07: после полноты — по оценке). Только из оценки Google Карт, сверенной
// с карточкой: 0 при оценке 3,5 и ниже, 1 при 5,0; число отзывов даёт вес: 10 и больше — полный, меньше — пропорционально
// (4,8 при 8 отзывах — 0,7; 5,0 при 23 — 1,0). Итог умножается на TRUST_WEIGHT: оценка с картой, где десятки отзывов, весит
// как три заполненных поля карточки. Скорости ответа в данных нет (компании не отвечают через нас), в формулу она не входит.
const TRUST_WEIGHT = 3;
function trustPoints(slug) {
  const r = RATING[slug];
  if (!r) return 0;
  const quality = Math.min(1, Math.max(0, (r.value - 3.5) / 1.5));
  return quality * Math.min(1, r.count / 10) * TRUST_WEIGHT;
}

// Строка «Google Карты: 5,0 · отзывов: 23 (07.12.2026)» на языке страницы; нет данных — null.
function ratingOf(slug, lang) {
  const r = RATING[slug];
  if (!r) return null;
  const [y, m, d] = r.checked.split('-');
  return { value: r.value, count: r.count, text: (COPY[lang] || COPY.ka).google(r.value, r.count, `${d}.${m}.${y}`) };
}

// Фото работ: [{ src, alt }] и подписи блока на языке страницы; нет фото — null.
function photosOf(slug, lang) {
  const list = PHOTOS[slug];
  if (!list || !list.length) return null;
  const copy = COPY[lang] || COPY.ka;
  return { title: copy.photosTitle, note: copy.photosNote, items: list.map(p => ({ src: `/img/companies/work/${slug}/${p.n}.jpg`, alt: p.alt[lang] || p.alt.ka })) };
}

module.exports = { RATING, PHOTOS, PATCHES, COPY, ratingOf, photosOf, trustPoints, TRUST_WEIGHT };
