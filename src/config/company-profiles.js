// Профили компаний из рекламы в Facebook (docs/company-catalog.md, «Профиль из Facebook», владелец 2026-12-05).
// Владелец сохраняет рекламный пост или рилс в подборку, Claude разбирает страницу компании в Facebook и её сайт и
// пишет сюда своими словами: о компании, направления, видео (только официальный плеер Facebook, файлы не копируем),
// адрес, ссылки на Facebook и Messenger. Ключ — slug карточки. Тексты компании не копируются; грузинский — вычитать.
// Фото работ пока не берём: права у компании, ссылки на картинки Facebook временные (решение — за владельцем).

// Подписи блоков профиля на языке страницы.
const COPY = {
  ka: {
    aboutTitle: 'კომპანიის შესახებ', directionsTitle: 'მიმართულებები', videosTitle: 'ვიდეო', address: 'მისამართი',
    facebook: 'Facebook', messenger: 'Messenger', watch: 'ნახვა Facebook-ზე',
    videosNote: 'ვიდეოები კომპანიის Facebook-გვერდიდან.',
    unconfirmed: 'მონაცემები კომპანიის ღია წყაროებიდან (საიტი და Facebook-გვერდი), შემოწმებულია {date}. კომპანიას ეს გვერდი ჯერ არ დაუდასტურებია — ფასი და პირობები დააზუსტეთ ზარისას.',
  },
  ru: {
    aboutTitle: 'О компании', directionsTitle: 'Направления', videosTitle: 'Видео', address: 'Адрес',
    facebook: 'Facebook', messenger: 'Messenger', watch: 'Смотреть в Facebook',
    videosNote: 'Видео со страницы компании в Facebook.',
    unconfirmed: 'Данные из открытых источников компании (её сайт и страница в Facebook), проверено {date}. Компания ещё не подтвердила эту страницу — цену и условия уточните при звонке.',
  },
  en: {
    aboutTitle: 'About the company', directionsTitle: 'What they make', videosTitle: 'Videos', address: 'Address',
    facebook: 'Facebook', messenger: 'Messenger', watch: 'Watch on Facebook',
    videosNote: 'Videos from the company’s Facebook page.',
    unconfirmed: 'Data from the company’s public sources (its website and Facebook page), checked {date}. The company has not confirmed this page yet — check the price and terms when you call.',
  },
};

const PROFILES = {
  // Megobroba Factory: facebook.com/factorymegobroba (43 тыс. подписчиков) и factorymegobroba.ge, разобрано 2026-12-05.
  factorymegobroba: {
    facebook: 'https://www.facebook.com/factorymegobroba',
    messenger: 'https://m.me/factorymegobroba',
    address: {
      ka: 'დ. გურამიშვილის გამზ. 66ა (საგამოფენო დარბაზი), თბილისი',
      ru: 'пр. Д. Гурамишвили, 66а (выставочный зал), Тбилиси',
      en: '66a D. Guramishvili Ave (showroom), Tbilisi',
    },
    streetAddress: '66a D. Guramishvili Ave',
    about: {
      ka: [
        'Megobroba Factory — თბილისის მრავალპროფილიანი საწარმო, რომელიც 2005 წლიდან მუშაობს და ჰოლდინგ „მეგობრობის“ ნაწილია. ერთ ქარხანაში აწარმოებენ ფანჯრებს, კარებს, მინას და ლითონის კონსტრუქციებს, ამიტომ ყველაფერს ერთ ადგილას ამზადებენ.',
        'ფანჯრები და კარები მზადდება ალუმინისა და მეტალოპლასტმასის პროფილით, მათ შორის გერმანული Salamander-ისა და Rauch-ის სისტემებით. საკუთარ მინის საამქროში აწრთობენ მინას დაახლოებით 600°-ზე და ამზადებენ ლამინირებულ (ტრიპლექს) მინას — ორივე გამოიყენება მოაჯირებისა და ტიხრებისთვის.',
        'ცალკე მიმართულებაა სახანძრო კარები, რკინის კარები, ჭიშკრები და მოაჯირები, ბიოკლიმატური პერგოლები და მანქანის ფარდულები. ნაწარმი მზადდება შემკვეთის ზომით და ფერით; კომპანიის ობიექტებს შორისაა Soli Development-ის პროექტები, ნაწილი პროდუქციისა კანადაშიც გაიგზავნა.',
      ],
      ru: [
        'Megobroba Factory — многопрофильное производство в Тбилиси: работает с 2005 года и входит в холдинг «Мегоброба». Окна, двери, стекло и металлоконструкции делают на одном заводе, поэтому всё изготавливают в одном месте.',
        'Окна и двери собирают на алюминиевом и металлопластиковом профиле, в том числе на немецких системах Salamander и Rauch. В собственном стекольном цехе закаляют стекло примерно при 600° и делают ламинированное стекло (триплекс) — из него получаются стеклянные перила и перегородки.',
        'Отдельные направления — противопожарные двери, металлические двери, ворота и перила, биоклиматические перголы и навесы для машин. Изделия делают по размерам и в цвете заказчика; среди объектов — проекты Soli Development, часть продукции отправляли в Канаду.',
      ],
      en: [
        'Megobroba Factory is a multi-line manufacturer in Tbilisi, working since 2005 as part of the Megobroba holding. Windows, doors, glass and metal structures are made at one plant, so everything is produced in one place.',
        'Windows and doors are built on aluminium and uPVC profiles, including German Salamander and Rauch systems. The in-house glass shop tempers glass at about 600° and makes laminated safety glass, used for glass railings and partitions.',
        'Other lines are fire-rated doors, steel doors, gates and railings, bioclimatic pergolas and carports. Everything is made to the customer’s size and colour; projects include Soli Development buildings, and some products have been shipped to Canada.',
      ],
    },
    directions: [
      { ka: 'ალუმინისა და მეტალოპლასტმასის ფანჯრები და კარები (Salamander, Rauch)', ru: 'Окна и двери из алюминия и металлопластика (Salamander, Rauch)', en: 'Aluminium and uPVC windows and doors (Salamander, Rauch)' },
      { ka: 'სახანძრო კარები', ru: 'Противопожарные двери', en: 'Fire-rated doors' },
      { ka: 'რკინის კარები, ჭიშკრები და მოაჯირები', ru: 'Металлические двери, ворота и перила', en: 'Steel doors, gates and railings' },
      { ka: 'ნაწრთობი და ლამინირებული მინა, მინის მოაჯირები', ru: 'Закалённое и ламинированное стекло, стеклянные перила', en: 'Tempered and laminated glass, glass railings' },
      { ka: 'გასაწევი სისტემები', ru: 'Раздвижные системы', en: 'Sliding systems' },
      { ka: 'პერგოლები, მათ შორის ბიოკლიმატური', ru: 'Перголы, в том числе биоклиматические', en: 'Pergolas, including bioclimatic' },
      { ka: 'მანქანის ფარდულები', ru: 'Навесы для машин', en: 'Carports' },
      { ka: 'საინტერიერო და საავტოფარეხო კარები, დეკორატიული პანელები', ru: 'Межкомнатные и гаражные двери, декоративные панели', en: 'Interior and garage doors, decorative panels' },
    ],
    // Самые просматриваемые рилсы страницы (просмотры на 2026-12-05).
    videos: [
      { url: 'https://www.facebook.com/reel/1612186447583793/', ka: 'რკინის კარები, მოაჯირები და ჭიშკრები', ru: 'Металлические двери, перила и ворота', en: 'Steel doors, railings and gates' },
      { url: 'https://www.facebook.com/reel/2191873011651138/', ka: 'სახანძრო კარები', ru: 'Противопожарные двери', en: 'Fire-rated doors' },
      { url: 'https://www.facebook.com/reel/1795909557844126/', ka: 'მანქანის ფარდული', ru: 'Навес для машины', en: 'Carport' },
      { url: 'https://www.facebook.com/reel/1488752499079966/', ka: 'ლამინირებული მინა', ru: 'Ламинированное стекло', en: 'Laminated glass' },
    ],
  },
};

const LANGS = ['ka', 'ru', 'en'];
const REEL_RE = /^https:\/\/www\.facebook\.com\/(reel\/\d+|[A-Za-z0-9.]+\/videos\/\d+)\/?$/;
const FB_RE = /^https:\/\/(www\.facebook\.com|m\.me)\/[A-Za-z0-9.?=_-]+$/;
// Официальный плеер Facebook для видео и рилсов.
const embedSrc = url => 'https://www.facebook.com/plugins/video.php?href=' + encodeURIComponent(url) + '&show_text=false&width=320';

// Профиль на языке страницы; нет профиля — null. Ссылки и видео — только адреса Facebook.
function profileOf(slug, lang) {
  const p = PROFILES[slug];
  if (!p) return null;
  lang = LANGS.includes(lang) ? lang : 'ka';
  return {
    copy: COPY[lang],
    about: (p.about && p.about[lang]) || [],
    directions: (p.directions || []).map(d => d[lang]).filter(Boolean),
    videos: (p.videos || []).filter(v => REEL_RE.test(v.url)).map(v => ({ url: v.url, embed: embedSrc(v.url), title: v[lang] || '' })),
    address: (p.address && p.address[lang]) || '',
    streetAddress: p.streetAddress || '',
    facebook: FB_RE.test(p.facebook || '') ? p.facebook : null,
    messenger: FB_RE.test(p.messenger || '') ? p.messenger : null,
  };
}

module.exports = { PROFILES, COPY, profileOf, embedSrc, REEL_RE };
