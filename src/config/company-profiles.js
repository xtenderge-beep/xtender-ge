// plain: true — текстовый профиль без Facebook (пилот переездов и мусора 2026-12-14): показывает «О компании» и направления,
// не меняет заголовок/описание/вопросы-ответы и не попадает в «истории» на главной.
// Профили компаний из рекламы в Facebook (docs/company-catalog.md, «Профиль из Facebook», владелец 2026-12-05).
// Владелец сохраняет рекламный пост или рилс в подборку, Claude разбирает страницу компании в Facebook и её сайт и
// пишет сюда своими словами: о компании, направления, видео (только официальный плеер Facebook, файлы не копируем),
// адрес, ссылки на Facebook и Messenger. Ключ — slug карточки. Тексты компании не копируются; грузинский — вычитать.
// Фото работ пока не берём: права у компании, ссылки на картинки Facebook временные (решение — за владельцем).

// Подписи блоков профиля на языке страницы.
const { GOODS } = require('./catalog-goods');
const COPY = {
  ka: {
    aboutTitle: 'კომპანიის შესახებ', directionsTitle: 'მიმართულებები', videosTitle: 'ვიდეო', address: 'მისამართი',
    facebook: 'Facebook', messenger: 'Messenger', watch: 'ნახვა Facebook-ზე',
    gate: 'Facebook — ნომრის დადასტურების შემდეგ', gateNote: 'Facebook და Messenger იხსნება SMS-ით ნომრის დადასტურების შემდეგ.',
    route: 'მარშრუტის აგება', mapGoogle: 'Google Maps', mapYandex: 'Yandex Maps',
    goodsTitle: 'პროდუქცია', goodsQ: name => `რა პროდუქციას გვთავაზობს ${name}?`,
    videosNote: 'ვიდეოები კომპანიის Facebook-გვერდიდან.',
    title: (name, label) => `${name} — ${label} თბილისში | xtender.ge`,
    faq: ({ name, directions, address, messenger, hasPrices, priceNote }) => [
      { q: `რას აკეთებს ${name}?`, a: directions.join('; ') + '.' },
      address && { q: `სად მდებარეობს ${name}?`, a: address + '.' },
      !hasPrices && { q: `რა ღირს ${name}-ის ნაწარმი?`, a: priceNote || 'კომპანია ფასებს არ აქვეყნებს: ფასი ზომასა და მასალაზეა დამოკიდებული. დააზუსტეთ ზარისას.' },
      { q: `როგორ დავუკავშირდე ${name}-ს?`, a: `ღილაკით „დარეკვა“ ამ გვერდზე — ნომერი გამოჩნდება.${messenger ? ' შეგიძლიათ მისწეროთ Messenger-შიც.' : ''}` },
    ].filter(Boolean),
    unconfirmed: 'მონაცემები კომპანიის ღია წყაროებიდან (საიტი და Facebook-გვერდი), შემოწმებულია {date}. კომპანიას ეს გვერდი ჯერ არ დაუდასტურებია — ფასი და პირობები დააზუსტეთ ზარისას.',
  },
  ru: {
    aboutTitle: 'О компании', directionsTitle: 'Направления', videosTitle: 'Видео', address: 'Адрес',
    facebook: 'Facebook', messenger: 'Messenger', watch: 'Смотреть в Facebook',
    gate: 'Facebook — после подтверждения номера', gateNote: 'Facebook и Messenger открываются после подтверждения номера по SMS.',
    route: 'Построить маршрут', mapGoogle: 'Google Карты', mapYandex: 'Яндекс Карты',
    goodsTitle: 'Товары', goodsQ: name => `Какие товары предлагает ${name}?`,
    videosNote: 'Видео со страницы компании в Facebook.',
    title: (name, label) => `${name} — ${label} в Тбилиси | xtender.ge`,
    faq: ({ name, directions, address, messenger, hasPrices, priceNote }) => [
      { q: `Что делает ${name}?`, a: directions.join('; ') + '.' },
      address && { q: `Где находится ${name}?`, a: address + '.' },
      !hasPrices && { q: `Сколько стоит продукция ${name}?`, a: priceNote || 'Компания не публикует прайс: цена зависит от размеров и материалов. Уточните при звонке.' },
      { q: `Как связаться с ${name}?`, a: `Кнопкой «Позвонить» на этой странице — номер откроется.${messenger ? ' Можно написать компании в Messenger.' : ''}` },
    ].filter(Boolean),
    unconfirmed: 'Данные из открытых источников компании (её сайт и страница в Facebook), проверено {date}. Компания ещё не подтвердила эту страницу — цену и условия уточните при звонке.',
  },
  en: {
    aboutTitle: 'About the company', directionsTitle: 'What they make', videosTitle: 'Videos', address: 'Address',
    facebook: 'Facebook', messenger: 'Messenger', watch: 'Watch on Facebook',
    gate: 'Facebook — after you confirm your number', gateNote: 'Facebook and Messenger open after you confirm your number by SMS.',
    route: 'Get directions', mapGoogle: 'Google Maps', mapYandex: 'Yandex Maps',
    goodsTitle: 'Products', goodsQ: name => `What products does ${name} offer?`,
    videosNote: 'Videos from the company’s Facebook page.',
    title: (name, label) => `${name} — ${label} in Tbilisi | xtender.ge`,
    faq: ({ name, directions, address, messenger, hasPrices, priceNote }) => [
      { q: `What does ${name} make?`, a: directions.join('; ') + '.' },
      address && { q: `Where is ${name}?`, a: address + '.' },
      !hasPrices && { q: `How much do ${name} products cost?`, a: priceNote || 'The company does not publish a price list: the price depends on size and materials. Ask when you call.' },
      { q: `How do I contact ${name}?`, a: `Use the Call button on this page — the number opens.${messenger ? ' You can also message the company on Messenger.' : ''}` },
    ].filter(Boolean),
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
    // Для <title> («Имя — {label} в Тбилиси») и описания в поиске (lead, до 160 знаков).
    label: { ka: 'ფანჯრები, კარები, მინა, პერგოლები', ru: 'окна, двери, стекло, перголы', en: 'windows, doors, glass, pergolas' },
    lead: {
      ka: 'ფანჯრების, კარების, მინისა და ლითონის კონსტრუქციების წარმოება თბილისში 2005 წლიდან: სახანძრო კარები, მოაჯირები, პერგოლები, ფარდულები.',
      ru: 'Производство окон, дверей, стекла и металлоконструкций в Тбилиси с 2005 года: противопожарные двери, перила, перголы, навесы для машин.',
      en: 'Tbilisi maker of windows, doors, glass and metal structures since 2005: fire-rated doors, railings, pergolas and carports.',
    },
    about: {
      ka: [
        'Megobroba Factory — თბილისის მრავალპროფილიანი საწარმო, რომელიც 2005 წლიდან მუშაობს და ჰოლდინგ „მეგობრობის“ ნაწილია. ერთ ქარხანაში აწარმოებენ ფანჯრებს, კარებს, მინას და ლითონის კონსტრუქციებს.',
        'ფანჯრები და კარები მზადდება ალუმინისა და მეტალოპლასტმასის პროფილით, მათ შორის გერმანული Salamander-ისა და Rauch-ის სისტემებით. საკუთარ მინის საამქროში აწრთობენ მინას დაახლოებით 600°-ზე და ამზადებენ ლამინირებულ (ტრიპლექს) მინას — ორივე გამოიყენება მოაჯირებისა და ტიხრებისთვის.',
        'ცალკე მიმართულებაა სახანძრო კარები, რკინის კარები, ჭიშკრები და მოაჯირები, ბიოკლიმატური პერგოლები და მანქანის ფარდულები. ნაწარმი მზადდება შემკვეთის ზომით და ფერით; კომპანიის ობიექტებს შორისაა Soli Development-ის პროექტები, ნაწილი პროდუქციისა კანადაშიც გაიგზავნა.',
      ],
      ru: [
        'Megobroba Factory — многопрофильное производство в Тбилиси: работает с 2005 года и входит в холдинг «Мегоброба». Окна, двери, стекло и металлоконструкции делают на одном заводе.',
        'Окна и двери собирают на алюминиевом и металлопластиковом профиле, в том числе на немецких системах Salamander и Rauch. В собственном стекольном цехе закаляют стекло примерно при 600° и делают ламинированное стекло (триплекс) — из него получаются стеклянные перила и перегородки.',
        'Отдельные направления — противопожарные двери, металлические двери, ворота и перила, биоклиматические перголы и навесы для машин. Изделия делают по размерам и в цвете заказчика; среди объектов — проекты Soli Development, часть продукции отправляли в Канаду.',
      ],
      en: [
        'Megobroba Factory is a multi-line manufacturer in Tbilisi, working since 2005 as part of the Megobroba holding. Windows, doors, glass and metal structures are made at one plant.',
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
    goods: ['aluminium_windows', 'fire_doors', 'steel_doors_gates', 'tempered_glass', 'sliding_systems', 'pergolas', 'interior_doors'],
    // Самые просматриваемые рилсы страницы (просмотры на 2026-12-05).
    videos: [
      { url: 'https://www.facebook.com/reel/1612186447583793/', ka: 'რკინის კარები, მოაჯირები და ჭიშკრები', ru: 'Металлические двери, перила и ворота', en: 'Steel doors, railings and gates' },
      { url: 'https://www.facebook.com/reel/2191873011651138/', ka: 'სახანძრო კარები', ru: 'Противопожарные двери', en: 'Fire-rated doors' },
      { url: 'https://www.facebook.com/reel/1795909557844126/', ka: 'მანქანის ფარდული', ru: 'Навес для машины', en: 'Carport' },
      { url: 'https://www.facebook.com/reel/1488752499079966/', ka: 'ლამინირებული მინა', ru: 'Ламинированное стекло', en: 'Laminated glass' },
    ],
  },

  // Rinox: facebook.com/Rinox.Renovation и rinox.ge, разобрано 2026-12-05. Карточка уже была (только факты) — дополнена.
  rinox: {
    facebook: 'https://www.facebook.com/Rinox.Renovation',
    messenger: 'https://m.me/Rinox.Renovation',
    address: {
      ka: 'მერაბ ალექსიძის ქ. 12, ბიზნესცენტრი King David, თბილისი',
      ru: 'ул. Мераба Алексидзе, 12, бизнес-центр King David, Тбилиси',
      en: '12 Merab Aleksidze St, King David business centre, Tbilisi',
    },
    streetAddress: '12 Merab Aleksidze St',
    label: { ka: 'ინტერიერის დიზაინი, რემონტი, ავეჯი', ru: 'дизайн интерьера, ремонт под ключ, мебель', en: 'interior design, renovation, furniture' },
    lead: {
      ka: 'სრული ციკლის რემონტი თბილისში 2016 წლიდან: დიზაინ-პროექტი და 3D ვიზუალიზაცია, რემონტი გასაღებამდე, ჩაშენებული და კორპუსული ავეჯი შეკვეთით.',
      ru: 'Ремонт полного цикла в Тбилиси с 2016 года: дизайн-проект и 3D-визуализация, ремонт под ключ, встроенная и корпусная мебель на заказ.',
      en: 'Full-cycle renovation in Tbilisi since 2016: interior design and 3D visualisation, turnkey renovation, built-in and cabinet furniture to order.',
    },
    about: {
      ka: [
        'Rinox — თბილისის სრული ციკლის სარემონტო კომპანია, ბაზარზე 2016 წლიდან. სამუშაო დიზაინ-პროექტით იწყება: დაგეგმარება, მასალების შერჩევა და 3D ვიზუალიზაცია, რომ შემკვეთმა ინტერიერი რემონტამდე დაინახოს.',
        'შემდეგ კომპანია თავად ატარებს ნებისმიერი სირთულის რემონტს — ბინებში, კერძო სახლებსა და კომერციულ ფართებში — და პროექტის ზომებით ამზადებს ჩაშენებულ და კორპუსულ ავეჯს. მუშაობს თბილისსა და შემოგარენში, რეგიონებში გასვლა ცალკე თანხმდება.',
        'ოფისი მდებარეობს ბიზნესცენტრ King David-ში, მერაბ ალექსიძის ქუჩა 12-ში. კომპანიის Facebook-გვერდზე 23 შეფასებაა და მათგან 96% კომპანიას გირჩევთ.',
      ],
      ru: [
        'Rinox — тбилисская ремонтная компания полного цикла, на рынке с 2016 года. Работа начинается с дизайн-проекта: планировка, подбор материалов и 3D-визуализация, чтобы заказчик увидел интерьер ещё до ремонта.',
        'Дальше компания сама ведёт ремонт любой сложности — в квартирах, частных домах и коммерческих помещениях — и изготавливает встроенную и корпусную мебель по размерам проекта. Работают в Тбилиси и пригородах, выезд в регионы обсуждается отдельно.',
        'Офис — в бизнес-центре King David на улице Мераба Алексидзе, 12. На странице компании в Facebook 23 оценки, и 96% из них — рекомендации.',
      ],
      en: [
        'Rinox is a full-cycle renovation company in Tbilisi, on the market since 2016. Work starts with a design project: layout, choice of materials and 3D visualisation, so the client sees the interior before the renovation begins.',
        'The company then carries out renovation of any complexity itself — in apartments, private houses and commercial premises — and makes built-in and cabinet furniture to the project’s dimensions. It works in Tbilisi and the suburbs; trips to the regions are agreed separately.',
        'The office is in the King David business centre at 12 Merab Aleksidze Street. The company’s Facebook page has 23 ratings, and 96% of them are recommendations.',
      ],
    },
    directions: [
      { ka: 'ინტერიერის დიზაინი', ru: 'Дизайн интерьера', en: 'Interior design' },
      { ka: 'დაგეგმარება და 3D ვიზუალიზაცია', ru: 'Планировка и 3D-визуализация', en: 'Layout and 3D visualisation' },
      { ka: 'ბინის რემონტი გასაღებამდე', ru: 'Ремонт квартир под ключ', en: 'Turnkey apartment renovation' },
      { ka: 'კერძო სახლის რემონტი', ru: 'Ремонт частных домов', en: 'House renovation' },
      { ka: 'კომერციული ფართის რემონტი', ru: 'Ремонт коммерческих помещений', en: 'Commercial renovation' },
      { ka: 'ჩაშენებული და კორპუსული ავეჯი შეკვეთით', ru: 'Встроенная и корпусная мебель на заказ', en: 'Built-in and cabinet furniture to order' },
    ],
    goods: ['custom_furniture'],
    videos: [
      { url: 'https://www.facebook.com/reel/1541276357296003/', ka: 'ბინა Rinox-ის დიზაინ-პროექტით', ru: 'Квартира по дизайн-проекту Rinox', en: 'An apartment built to a Rinox design' },
      { url: 'https://www.facebook.com/reel/2225812128332480/', ka: 'მასალების შერჩევა ინტერიერისთვის', ru: 'Подбор материалов для интерьера', en: 'Choosing materials for an interior' },
      { url: 'https://www.facebook.com/reel/667759839680565/', ka: 'ინტერიერის დიზაინი', ru: 'Дизайн интерьера', en: 'Interior design' },
      { url: 'https://www.facebook.com/reel/2700934687017503/', ka: 'როგორ ითვლება დიზაინ-პროექტი', ru: 'Как считают дизайн-проект', en: 'How a design project is priced' },
    ],
  },

  // Loft Style Georgia: facebook.com/profile.php?id=61587916652861 (12 тыс. подписчиков), сайта нет, разобрано 2026-12-05.
  'loft-style-georgia': {
    facebook: 'https://www.facebook.com/profile.php?id=61587916652861',
    messenger: 'https://m.me/61587916652861',
    label: { ka: 'ბეტონის ჭერი და კედლები', ru: 'бетонные потолки и стены', en: 'concrete ceilings and walls' },
    lead: {
      ka: 'ლოფტის სტილის ინტერიერი თბილისში: ბეტონის ჭერისა და კედლების დამუშავება, დიზაინ-კონცეფცია, რემონტი და დეკორატიული მოპირკეთება.',
      ru: 'Интерьеры в стиле лофт в Тбилиси: обработка бетонных потолков и стен, дизайн-концепция, ремонт и декоративная отделка под ключ.',
      en: 'Loft-style interiors in Tbilisi: exposed concrete ceilings and walls, design concept, renovation and decorative finishing.',
    },
    about: {
      ka: [
        'Loft Style Georgia ქმნის ინტერიერს ინდუსტრიულ, ლოფტის სტილში. კომპანიის მთავარი მიმართულებაა ბეტონის ჭერისა და კედლების დამუშავება: ბეტონი ღიად რჩება და სუფთა ზედაპირამდე მიჰყავთ, რომელიც კარგად უხდება ხეს, ლითონსა და მუქ დეტალებს.',
        'კომპანიის თქმით, ასეთი მოპირკეთება პრაქტიკულია და დიდხანს ინარჩუნებს იერს. მუშაობენ ბინებთან, ოფისებთან, კაფეებთან და კომერციულ ფართებთან — დიზაინ-კონცეფციიდან რემონტამდე და დეკორატიულ მოპირკეთებამდე.',
        'კომპანიის Facebook-გვერდს დაახლოებით 12 ათასი გამომწერი ჰყავს, ბეტონის ჭერზე გადაღებულმა ვიდეოებმა კი ასობით ათასი ნახვა დააგროვა.',
      ],
      ru: [
        'Loft Style Georgia делает интерьеры в индустриальном стиле лофт. Главное направление — обработка бетонных потолков и стен: бетон оставляют открытым и доводят до аккуратной поверхности, которая хорошо сочетается с деревом, металлом и тёмными деталями.',
        'По словам компании, такая отделка практична и долго сохраняет вид. Работают с квартирами, офисами, кафе и коммерческими помещениями — от дизайн-концепции до ремонта и декоративной отделки под ключ.',
        'У страницы компании в Facebook около 12 тыс. подписчиков, а ролики о бетонных потолках и стенах набрали сотни тысяч просмотров.',
      ],
      en: [
        'Loft Style Georgia creates interiors in the industrial loft style. Its main line is treating concrete ceilings and walls: the concrete is left exposed and brought to a neat finish that goes well with wood, metal and dark details.',
        'According to the company, this finish is practical and keeps its look for a long time. It works with apartments, offices, cafés and commercial premises — from the design concept to renovation and decorative finishing.',
        'The company’s Facebook page has about 12 thousand followers, and its videos about concrete ceilings have gathered hundreds of thousands of views.',
      ],
    },
    directions: [
      { ka: 'ბეტონის ჭერის დამუშავება', ru: 'Обработка бетонных потолков', en: 'Exposed concrete ceilings' },
      { ka: 'ბეტონის კედლების მოპირკეთება', ru: 'Бетонная отделка стен', en: 'Concrete wall finishes' },
      { ka: 'ლოფტის სტილის დიზაინი', ru: 'Дизайн интерьера в стиле лофт', en: 'Loft-style interior design' },
      { ka: 'რემონტი გასაღებამდე', ru: 'Ремонт под ключ', en: 'Turnkey renovation' },
      { ka: 'დეკორატიული მოპირკეთება', ru: 'Декоративная отделка', en: 'Decorative finishing' },
      { ka: 'ოფისებისა და კაფეების ინტერიერი', ru: 'Интерьеры офисов и кафе', en: 'Office and café interiors' },
    ],
    videos: [
      { url: 'https://www.facebook.com/reel/1115493367737627/', ka: 'ბეტონის ჭერის დამუშავება', ru: 'Обработка бетонного потолка', en: 'Treating a concrete ceiling' },
      { url: 'https://www.facebook.com/reel/1429831712534584/', ka: 'ბეტონის ჭერი და კედლები', ru: 'Бетонный потолок и стены', en: 'Concrete ceiling and walls' },
      { url: 'https://www.facebook.com/reel/2223964588168644/', ka: 'ლოფტის სტილის ინტერიერი', ru: 'Интерьер в стиле лофт', en: 'A loft-style interior' },
      { url: 'https://www.facebook.com/reel/1420539656617277/', ka: 'Loft Style Georgia-ს ნამუშევარი', ru: 'Работы Loft Style Georgia', en: 'Loft Style Georgia’s work' },
    ],
  },

  // Samsheneblo Masalebi: facebook.com/profile.php?id=61554880050425 (≈43 тыс. подписчиков), сайта нет; ассортимент —
  // по подписям самых просматриваемых роликов, разобрано 2026-12-05.
  'samsheneblo-masalebi': {
    facebook: 'https://www.facebook.com/profile.php?id=61554880050425',
    messenger: 'https://m.me/61554880050425',
    address: { ka: 'პოლიციის ქ. 5ზ, თბილისი', ru: 'ул. Полиции, 5з, Тбилиси', en: '5z Politsia St, Tbilisi' },
    streetAddress: '5z Politsia St',
    label: { ka: 'სენდვიჩ და თერმოპანელები', ru: 'сэндвич-панели и термопанели', en: 'sandwich and thermal panels' },
    lead: {
      ka: 'სამშენებლო მასალები თბილისში: სენდვიჩ-პანელები დათბუნებით, ფასადის თერმოპანელები ტრავერტინის იერით EPS-ით, დეკორატიული პენოპლასტის პანელები.',
      ru: 'Стройматериалы в Тбилиси: сэндвич-панели с утеплителем, фасадные термопанели под травертин с EPS, декоративные панели из пенопласта.',
      en: 'Building materials in Tbilisi: insulated sandwich panels, travertine-look facade thermal panels with EPS, decorative foam panels.',
    },
    about: {
      ka: [
        'Samsheneblo Masalebi („სამშენებლო მასალები“) — სამშენებლო მასალების მაღაზია თბილისში, პოლიციის ქუჩა 5ზ-ზე. კომპანია აქცენტს ქართული წარმოების მასალებზე აკეთებს და პროდუქციას აქტიურად აჩვენებს Facebook-ზე, სადაც დაახლოებით 43 ათასი გამომწერი ჰყავს.',
        'ვიდეოებიდან ჩანს ასორტიმენტის მთავარი ნაწილი: სენდვიჩ-პანელები, მათ შორის დათბუნებული, ფასადის თერმოპანელები ტრავერტინის იერით და EPS დათბუნებით, ასევე დეკორატიული პენოპლასტის პანელები მოსაპირკეთებლად. სენდვიჩ-პანელების ვიდეომ 300 ათასზე მეტი ნახვა მოაგროვა.',
      ],
      ru: [
        'Samsheneblo Masalebi («Строительные материалы») — магазин стройматериалов в Тбилиси на улице Полиции, 5з. Компания делает упор на материалы грузинского производства и активно показывает товар в Facebook, где у неё около 43 тыс. подписчиков.',
        'По роликам видна основа ассортимента: сэндвич-панели, в том числе с утеплителем, фасадные термопанели под травертин с утеплением EPS и декоративные панели из пенопласта для отделки. Ролик о сэндвич-панелях собрал больше 300 тыс. просмотров.',
      ],
      en: [
        'Samsheneblo Masalebi (“Building Materials”) is a building-materials shop in Tbilisi at 5z Politsia Street. The company focuses on Georgian-made materials and actively shows its products on Facebook, where it has about 43 thousand followers.',
        'Its videos show the core of the range: sandwich panels, including insulated ones, travertine-look facade thermal panels with EPS insulation, and decorative foam panels for finishing. The video about sandwich panels has passed 300 thousand views.',
      ],
    },
    directions: [
      { ka: 'სენდვიჩ-პანელები', ru: 'Сэндвич-панели', en: 'Sandwich panels' },
      { ka: 'დათბუნებული სენდვიჩ-პანელები', ru: 'Сэндвич-панели с утеплителем', en: 'Insulated sandwich panels' },
      { ka: 'ფასადის თერმოპანელები ტრავერტინის იერით, EPS', ru: 'Фасадные термопанели под травертин с EPS', en: 'Travertine-look facade thermal panels with EPS' },
      { ka: 'დეკორატიული პენოპლასტის პანელები', ru: 'Декоративные панели из пенопласта', en: 'Decorative foam panels' },
      { ka: 'ქართული წარმოების სამშენებლო მასალები', ru: 'Стройматериалы грузинского производства', en: 'Georgian-made building materials' },
    ],
    goods: ['sandwich_panels', 'facade_thermopanels', 'foam_panels'],
    videos: [
      { url: 'https://www.facebook.com/reel/1120307774229669/', ka: 'სენდვიჩ-პანელები', ru: 'Сэндвич-панели', en: 'Sandwich panels' },
      { url: 'https://www.facebook.com/reel/1948679209433838/', ka: 'დათბუნებული სენდვიჩ-პანელები', ru: 'Сэндвич-панели с утеплителем', en: 'Insulated sandwich panels' },
      { url: 'https://www.facebook.com/reel/2074497076571210/', ka: 'თერმო ტრავერტინი EPS-ით', ru: 'Термопанели «травертин» с EPS', en: 'Travertine thermal panels with EPS' },
      { url: 'https://www.facebook.com/reel/1834677517544543/', ka: 'დეკორატიული პენოპლასტის პანელები', ru: 'Декоративные панели из пенопласта', en: 'Decorative foam panels' },
    ],
  },

  // Tabo Group: facebook.com/tabogroupp и tabogroup.ge, разобрано 2026-12-05. Город в адресе на сайте не указан — без него.
  tabogroup: {
    facebook: 'https://www.facebook.com/tabogroupp',
    messenger: 'https://m.me/tabogroupp',
    address: { ka: 'თორნიკე ერისთავის ქ. 32', ru: 'ул. Торнике Эристави, 32', en: '32 Tornike Eristavi St' },
    label: { ka: 'ხარაჩოები, ყალიბი, ლაზერული ჭრა', ru: 'леса, опалубка, лазерная резка', en: 'scaffolding, formwork, laser cutting' },
    lead: {
      ka: 'სამშენებლო ხარაჩოებისა და ყალიბის მწარმოებელი საქართველოში 2009 წლიდან: დამცავი ღობეები, მიმღები მოედნები, ლითონის ლაზერული ჭრა.',
      ru: 'Производитель строительных лесов и опалубки в Грузии с 2009 года: защитные ограждения, приёмные площадки, лазерная резка металла.',
      en: 'Maker of scaffolding and formwork in Georgia since 2009: safety barriers, loading platforms and laser cutting of metal.',
    },
    priceNote: {
      ka: 'ფასები გამოქვეყნებულია კომპანიის საიტზე; ზუსტი ღირებულება და მიწოდება დააზუსტეთ ზარისას.',
      ru: 'Цены опубликованы на сайте компании; точную стоимость и доставку уточните при звонке.',
      en: 'Prices are published on the company’s website; check the exact cost and delivery when you call.',
    },
    about: {
      ka: [
        'Tabo Group 2009 წლიდან აწარმოებს საქართველოში სამშენებლო ხარაჩოებსა და ლითონის კონსტრუქციებს მშენებლობისთვის. კატალოგშია საყალიბე სისტემები, გარე და შიდა სამუშაო ხარაჩოები, ტვირთის მიმღები მოედნები და ხარაჩოები შახტების მონტაჟისთვის.',
        'ობიექტის უსაფრთხოებისთვის ამზადებენ რეგულირებად და სტაციონარულ დამცავ ღობეებს, უშვებენ სანიაღვრე ცხაურებს. ცალკე სერვისია ლითონის ლაზერული ჭრა. პროდუქცია სერტიფიცირებულია ქართული და ევროპული ნორმებით, ფასები საიტზეა, მიწოდება უფასოა.',
      ],
      ru: [
        'Tabo Group с 2009 года производит в Грузии строительные леса и металлоконструкции для стройки. В каталоге — опалубочные системы, наружные и внутренние рабочие леса, приёмные площадки для грузов и леса для монтажа шахт.',
        'Для безопасности объекта делают регулируемые и стационарные защитные ограждения, выпускают ливневые решётки. Отдельная услуга — лазерная резка металла. Продукция сертифицирована по грузинским и европейским нормам, цены опубликованы на сайте, доставка бесплатная.',
      ],
      en: [
        'Since 2009 Tabo Group has been making scaffolding and metal structures for construction in Georgia. The range includes formwork systems, external and internal working scaffolds, loading platforms and scaffolds for shaft installation.',
        'For site safety it makes adjustable and fixed safety barriers and produces storm-drain grates. Laser cutting of metal is a separate service. Products are certified to Georgian and European standards, prices are on the website, and delivery is free.',
      ],
    },
    directions: [
      { ka: 'სამშენებლო ხარაჩოები', ru: 'Строительные леса', en: 'Scaffolding' },
      { ka: 'საყალიბე სისტემები', ru: 'Опалубочные системы', en: 'Formwork systems' },
      { ka: 'ტვირთის მიმღები მოედნები', ru: 'Приёмные площадки для грузов', en: 'Loading platforms' },
      { ka: 'ხარაჩოები შახტების მონტაჟისთვის', ru: 'Леса для монтажа шахт', en: 'Scaffolds for shaft installation' },
      { ka: 'დამცავი ღობეები', ru: 'Защитные ограждения', en: 'Safety barriers' },
      { ka: 'სანიაღვრე ცხაურები', ru: 'Ливневые решётки', en: 'Storm-drain grates' },
      { ka: 'ლითონის ლაზერული ჭრა', ru: 'Лазерная резка металла', en: 'Laser cutting of metal' },
    ],
    goods: ['scaffolding', 'formwork', 'safety_barriers'],
    videos: [
      { url: 'https://www.facebook.com/reel/2295424460944511/', ka: 'ლითონის ლაზერული ჭრა', ru: 'Лазерная резка металла', en: 'Laser cutting of metal' },
      { url: 'https://www.facebook.com/reel/1663729401177127/', ka: 'ლაზერული ჭრა წარმოებაში', ru: 'Лазерная резка на производстве', en: 'Laser cutting at the plant' },
    ],
  },

  // WELT: facebook.com/weltmep и welt.ge, разобрано 2026-12-05.
  welt: {
    // Карточка открыта 05.12 с «Магазинами сантехники»; с разделом «Вентиляция и кондиционеры» — туда (ensureProfileExtras).
    extras: ['ventilation', 'aircon', 'heating', 'plumbing_goods', 'electrical_goods'],
    facebook: 'https://www.facebook.com/weltmep',
    messenger: 'https://m.me/weltmep',
    address: {
      ka: 'კონსტანტინე სტანისლავსკის ქ. 1 (შოურუმი), თბილისი',
      ru: 'ул. Константина Станиславского, 1 (шоурум), Тбилиси',
      en: '1 Konstantin Stanislavsky St (showroom), Tbilisi',
    },
    streetAddress: '1 Konstantin Stanislavsky St',
    label: { ka: 'გათბობა, კონდიცირება, ვენტილაცია', ru: 'отопление, кондиционирование, вентиляция', en: 'heating, air conditioning, ventilation' },
    lead: {
      ka: 'საინჟინრო აღჭურვილობის იმპორტიორი თბილისში: გათბობა, VRF და სპლიტ-კონდიციონერები, ვენტილაცია, ტუმბოები. Danfoss, Halcor, Testo.',
      ru: 'Импортёр инженерного оборудования в Тбилиси: отопление, кондиционеры VRF и сплит, вентиляция, насосы. Danfoss, Halcor, Testo. Шоурум.',
      en: 'Importer of building services equipment in Tbilisi: heating, VRF and split air conditioning, ventilation, pumps. Danfoss, Halcor, Testo.',
    },
    about: {
      ka: [
        'WELT — საინჟინრო აღჭურვილობის ოფიციალური იმპორტიორი და დისტრიბუტორი საქართველოში. კომპანია ყიდის ყველაფერს შენობის გათბობის, კონდიცირებისა და ვენტილაციისთვის — როგორც სამშენებლო კომპანიებისთვის, ისე კერძო კლიენტებისთვის; შოურუმი სტანისლავსკის ქუჩა 1-ზეა.',
        'ასორტიმენტშია თბილი იატაკი, საბალანსო და ორ-სამსვლიანი სარქველები, VRF/VRV, მულტი- და სპლიტ-სისტემები, ვენტილატორები, თბოიზოლაცია, სპილენძის მილები და ფიტინგები, ტუმბოები, HEPA-ფილტრები და სავენტილაციო ცხაურები, ასევე ელექტროობა, სუსტი დენის და სახანძრო სისტემები. ბრენდებს შორისაა Danfoss, Halcor და Testo.',
        'WELT დარგობრივ გამოფენებში მონაწილეობს: 2026 წელს კომპანიამ აღჭურვილობა Caucasus Build-ზე აჩვენა, უძრავი ქონების გამოფენაზე კი მისმა სტენდმა საუკეთესო კონცეფციის ჯილდო მიიღო.',
      ],
      ru: [
        'WELT — официальный импортёр и дистрибьютор инженерного оборудования в Грузии. Компания продаёт всё для отопления, кондиционирования и вентиляции зданий — и строительным компаниям, и частным клиентам; шоурум находится на улице Станиславского, 1.',
        'В ассортименте — тёплые полы, балансировочные и двух-трёхходовые клапаны, системы VRF/VRV, мульти- и сплит-системы, вентиляторы, теплоизоляция, медные трубы и фитинги, насосы, HEPA-фильтры и вентиляционные решётки, а также электрика, слаботочные и противопожарные системы. Среди брендов — Danfoss, Halcor и Testo.',
        'WELT участвует в отраслевых выставках: в 2026 году компания показывала оборудование на Caucasus Build, а её стенд на выставке недвижимости получил награду за лучшую концепцию.',
      ],
      en: [
        'WELT is an official importer and distributor of building services equipment in Georgia. It sells everything for heating, air conditioning and ventilation of buildings — to construction companies and private clients alike; the showroom is at 1 Stanislavsky Street.',
        'The range covers underfloor heating, balancing and two- and three-way valves, VRF/VRV, multi- and split systems, fans, thermal insulation, copper pipes and fittings, pumps, HEPA filters and ventilation grilles, as well as electrical, low-voltage and fire-safety systems. Brands include Danfoss, Halcor and Testo.',
        'WELT takes part in trade shows: in 2026 it showed equipment at Caucasus Build, and its stand at a real-estate fair won the award for best concept.',
      ],
    },
    directions: [
      { ka: 'გათბობა და თბილი იატაკი', ru: 'Отопление и тёплые полы', en: 'Heating and underfloor heating' },
      { ka: 'VRF/VRV, მულტი- და სპლიტ-კონდიციონერები', ru: 'Кондиционеры VRF/VRV, мульти- и сплит-системы', en: 'VRF/VRV, multi- and split air conditioning' },
      { ka: 'ვენტილაცია და ვენტილატორები', ru: 'Вентиляция и вентиляторы', en: 'Ventilation and fans' },
      { ka: 'ტუმბოები', ru: 'Насосы', en: 'Pumps' },
      { ka: 'სპილენძის მილები, ფიტინგები, თბოიზოლაცია', ru: 'Медные трубы, фитинги, теплоизоляция', en: 'Copper pipes, fittings, insulation' },
      { ka: 'ფილტრები და სავენტილაციო ცხაურები', ru: 'Фильтры и вентиляционные решётки', en: 'Filters and ventilation grilles' },
      { ka: 'ელექტროობა და სუსტი დენის სისტემები', ru: 'Электрика и слаботочные системы', en: 'Electrical and low-voltage systems' },
      { ka: 'სახანძრო აღჭურვილობა', ru: 'Противопожарное оборудование', en: 'Fire-safety equipment' },
    ],
    goods: ['air_conditioners', 'ventilation_fans', 'heating_equipment', 'underfloor_heating', 'pumps', 'ventilation_filters'],
    videos: [
      { url: 'https://www.facebook.com/reel/941680365109928/', ka: 'ვენტილაცია: სუფთა ჰაერი სახლში', ru: 'Вентиляция: свежий воздух в доме', en: 'Ventilation: fresh air at home' },
      { url: 'https://www.facebook.com/reel/1007348532147939/', ka: 'WELT Caucasus Build 2026-ზე', ru: 'WELT на Caucasus Build 2026', en: 'WELT at Caucasus Build 2026' },
      { url: 'https://www.facebook.com/reel/2022907842424265/', ka: 'ჯილდო საუკეთესო სტენდისთვის', ru: 'Награда за лучший стенд', en: 'Award for the best stand' },
      { url: 'https://www.facebook.com/reel/1678352237232679/', ka: 'BMG-ის სიუჟეტი WELT-ზე', ru: 'Сюжет BMG о WELT', en: 'BMG news story about WELT' },
    ],
  },

  // MagiFan: facebook.com/magifan.llc и magifan.ge, разобрано 2026-12-05.
  magifan: {
    facebook: 'https://www.facebook.com/magifan.llc',
    messenger: 'https://m.me/magifan.llc',
    address: { ka: 'კ. სტანისლავსკის ქ. 1, თბილისი', ru: 'ул. К. Станиславского, 1, Тбилиси', en: '1 K. Stanislavsky St, Tbilisi' },
    streetAddress: '1 K. Stanislavsky St',
    label: { ka: 'სახანძრო ვენტილატორები და სარქველები', ru: 'противопожарные вентиляторы и клапаны', en: 'fire-safety fans and dampers' },
    lead: {
      ka: 'სახანძრო ვენტილაციის ქართული მწარმოებელი: კვამლის გამწოვი ვენტილატორები F300/F400, ჰაერის მიწოდება, პარკინგის ვენტილატორები, სარქველები.',
      ru: 'Грузинский производитель противопожарной вентиляции: дымоудаляющие вентиляторы F300/F400, подпор воздуха, вентиляторы для паркингов, клапаны.',
      en: 'Georgian maker of fire-safety ventilation: F300/F400 smoke-extract fans, pressurisation fans, car-park jet fans and fire dampers.',
    },
    about: {
      ka: [
        'MagiFan — სახანძრო ვენტილაციის ქართული მწარმოებელი. კომპანია უშვებს F300 და F400 კლასის კვამლის გამწოვ ვენტილატორებს — ისინი ორ საათს მუშაობენ 300–400 °C ტემპერატურაზე, — ჰაერის მიწოდების ღერძულ ვენტილატორებს, პარკინგის ჭავლურ ვენტილატორებს და სახანძრო სარქველებს.',
        'წარმოება, აწყობა და გამოცდა საკუთარ საწარმოში ხდება. ობიექტებს შორისაა K3 Tower, Didi Digomi Inn, Gori Inn და Garden Mall Gori. კომპანია მუშაობს დეველოპერებთან და სამონტაჟო ორგანიზაციებთან და მონაწილეობს დარგობრივ გამოფენებში, 2026 წელს — Batumi Build-ში.',
      ],
      ru: [
        'MagiFan — грузинский производитель противопожарной вентиляции. Компания выпускает дымоудаляющие вентиляторы классов F300 и F400 — они работают два часа при 300–400 °C, — осевые вентиляторы подпора воздуха, струйные вентиляторы для паркингов и противопожарные клапаны.',
        'Производство, сборка и испытания проходят на собственной площадке. Среди объектов — K3 Tower, Didi Digomi Inn, Gori Inn и Garden Mall Gori. Компания работает с застройщиками и монтажными организациями и участвует в отраслевых выставках, в 2026 году — в Batumi Build.',
      ],
      en: [
        'MagiFan is a Georgian manufacturer of fire-safety ventilation. It makes F300 and F400 smoke-extract fans — rated for two hours at 300–400 °C — axial pressurisation fans, car-park jet fans and fire dampers.',
        'Production, assembly and testing take place at its own plant. Projects include K3 Tower, Didi Digomi Inn, Gori Inn and Garden Mall Gori. The company works with developers and installation contractors and takes part in trade shows, in 2026 at Batumi Build.',
      ],
    },
    directions: [
      { ka: 'კვამლის გამწოვი ვენტილატორები F300/F400', ru: 'Дымоудаляющие вентиляторы F300/F400', en: 'F300/F400 smoke-extract fans' },
      { ka: 'ჰაერის მიწოდების ღერძული ვენტილატორები', ru: 'Осевые вентиляторы подпора воздуха', en: 'Axial pressurisation fans' },
      { ka: 'პარკინგის ჭავლური ვენტილატორები', ru: 'Струйные вентиляторы для паркингов', en: 'Car-park jet fans' },
      { ka: 'სახანძრო სარქველები', ru: 'Противопожарные клапаны', en: 'Fire dampers' },
      { ka: 'სახანძრო ვენტილაცია ობიექტებისთვის', ru: 'Противопожарная вентиляция для объектов', en: 'Fire-safety ventilation for buildings' },
    ],
    goods: ['smoke_fans', 'ventilation_fans', 'fire_dampers'],
    videos: [
      { url: 'https://www.facebook.com/reel/1079424014422245/', ka: 'სახანძრო უსაფრთხოების სისტემები', ru: 'Системы противопожарной безопасности', en: 'Fire-safety systems' },
      { url: 'https://www.facebook.com/reel/780974501648330/', ka: 'ვენტილატორები სახანძრო სისტემისთვის', ru: 'Вентиляторы для противопожарной системы', en: 'Fans for a fire-safety system' },
      { url: 'https://www.facebook.com/reel/2316635305742059/', ka: 'სახანძრო სარქველები', ru: 'Противопожарные клапаны', en: 'Fire dampers' },
      { url: 'https://www.facebook.com/reel/1133895456109603/', ka: 'MagiFan Batumi Build 2026-ზე', ru: 'MagiFan на Batumi Build 2026', en: 'MagiFan at Batumi Build 2026' },
    ],
  },

  // Coldmetal: facebook.com/cold.metal1 и coldmetal.ge, разобрано 2026-12-05.
  coldmetal: {
    facebook: 'https://www.facebook.com/cold.metal1',
    messenger: 'https://m.me/cold.metal1',
    address: { ka: 'სტანისლავსკის ქ. 1, თბილისი', ru: 'ул. Станиславского, 1, Тбилиси', en: '1 Stanislavsky St, Tbilisi' },
    streetAddress: '1 Stanislavsky St',
    label: { ka: 'ჰაერსატარები და სახანძრო სარქველები', ru: 'воздуховоды и противопожарные клапаны', en: 'air ducts and fire dampers' },
    lead: {
      ka: 'ჰაერსატარების წარმოება თბილისში 2023 წლიდან: მართკუთხა და სპირალური ჰაერსატარები, ფასონური ელემენტები, სახანძრო სარქველები, ნახაზით.',
      ru: 'Производство воздуховодов в Тбилиси с 2023 года: прямоугольные и спиральные, фасонные элементы, противопожарные клапаны, по чертежам.',
      en: 'Air-duct manufacturing in Tbilisi since 2023: rectangular and spiral ducts, fittings and fire dampers, made to drawings.',
    },
    priceNote: {
      ka: 'ფასსა და ვადას კომპანია სპეციფიკაციით ან პროექტის ნახაზით ასახელებს.',
      ru: 'Цену и срок компания называет по спецификации или чертежам проекта.',
      en: 'The company quotes the price and lead time from a specification or the project drawings.',
    },
    about: {
      ka: [
        'Coldmetal 2023 წლიდან თბილისში ამზადებს ჰაერსატარებს და ვენტილაციის კომპლექტაციას: მართკუთხა და სპირალურ ჰაერსატარებს, ფასონურ ელემენტებს, სახანძრო სარქველებს (მათ შორის ელექტროამძრავით), ცეცხლგამძლე ჰაერსატარებს, ფილტრებსა და ხმაურის ჩამხშობებს.',
        'დეტალებს შემკვეთის ნახაზით ამზადებენ SENTE-ს დანადგარებზე. წესი მარტივია: სპეციფიკაცია, შემდეგ ფასი და ვადა, წარმოება და მიწოდება ობიექტზე მთელ საქართველოში, რეგიონების ჩათვლით. კომპანიამ მონაწილეობა მიიღო K3 კოშკის საინჟინრო პროექტში.',
      ],
      ru: [
        'Coldmetal с 2023 года изготавливает в Тбилиси воздуховоды и комплектующие для вентиляции: прямоугольные и спирально-навивные воздуховоды, фасонные элементы, противопожарные клапаны (в том числе с электроприводом), огнестойкие воздуховоды, фильтры и шумоглушители.',
        'Детали делают по чертежам заказчика на оборудовании SENTE. Порядок простой: спецификация, затем цена и срок, производство и доставка на объект по всей Грузии, включая регионы. Компания участвовала в инженерном проекте башни K3.',
      ],
      en: [
        'Since 2023 Coldmetal has been making air ducts and ventilation components in Tbilisi: rectangular and spiral-wound ducts, fittings, fire dampers (including motorised ones), fire-rated ducts, filters and silencers.',
        'Parts are made to the client’s drawings on SENTE machinery. The process is simple: a specification, then price and lead time, production and delivery to the site anywhere in Georgia, including the regions. The company worked on the engineering of the K3 tower.',
      ],
    },
    directions: [
      { ka: 'მართკუთხა ჰაერსატარები', ru: 'Прямоугольные воздуховоды', en: 'Rectangular ducts' },
      { ka: 'სპირალური ჰაერსატარები', ru: 'Спирально-навивные воздуховоды', en: 'Spiral-wound ducts' },
      { ka: 'ფასონური ელემენტები', ru: 'Фасонные элементы', en: 'Duct fittings' },
      { ka: 'სახანძრო სარქველები, მათ შორის ელექტროამძრავით', ru: 'Противопожарные клапаны, в том числе с электроприводом', en: 'Fire dampers, including motorised' },
      { ka: 'ცეცხლგამძლე ჰაერსატარები', ru: 'Огнестойкие воздуховоды', en: 'Fire-rated ducts' },
      { ka: 'ფილტრები და ხმაურის ჩამხშობები', ru: 'Фильтры и шумоглушители', en: 'Filters and silencers' },
      { ka: 'დამზადება ნახაზით და მიწოდება საქართველოში', ru: 'Изготовление по чертежам и доставка по Грузии', en: 'Made to drawings, delivered across Georgia' },
    ],
    goods: ['air_ducts', 'fire_dampers', 'ventilation_filters'],
    videos: [
      { url: 'https://www.facebook.com/reel/976149945485451/', ka: 'სავენტილაციო ჰაერსატარები', ru: 'Вентиляционные воздуховоды', en: 'Ventilation ducts' },
      { url: 'https://www.facebook.com/reel/908201388639468/', ka: 'სახანძრო სარქველები', ru: 'Противопожарные клапаны', en: 'Fire dampers' },
      { url: 'https://www.facebook.com/reel/1524597078903534/', ka: 'ვენტილაცია ობიექტისთვის', ru: 'Вентиляция для объекта', en: 'Ventilation for a building' },
      { url: 'https://www.facebook.com/reel/1793808665256310/', ka: 'პროექტი K3', ru: 'Проект K3', en: 'The K3 project' },
    ],
  },

  // Bona Georgia: facebook.com/Bonageorgia (35 тыс. подписчиков), instagram.com/bona.georgia и bona.com.ge, разобрано 2026-12-06.
  bona: {
    facebook: 'https://www.facebook.com/Bonageorgia',
    messenger: 'https://m.me/Bonageorgia',
    address: {
      ka: 'რევაზ თაბუკაშვილის ქ. 15/4, თბილისი',
      ru: 'ул. Реваза Табукашвили, 15/4, Тбилиси',
      en: '15/4 Revaz Tabukashvili St, Tbilisi',
    },
    streetAddress: '15/4 Revaz Tabukashvili St',
    label: { ka: 'პარკეტი: ლაქი, მოხვეწა, დაგება', ru: 'паркет: лаки, циклёвка, укладка', en: 'parquet: lacquers, sanding, laying' },
    lead: {
      ka: 'შვედური ბრენდის Bona-ს ოფიციალური წარმომადგენელი საქართველოში: პარკეტის ლაქი, ზეთი და წებო, იატაკის მოხვეწა, რესტავრაცია და დაგება თბილისში.',
      ru: 'Официальный представитель шведского бренда Bona в Грузии: лаки, масла и клей для паркета, циклёвка, реставрация и укладка пола в Тбилиси.',
      en: 'Official Bona (Sweden) representative in Georgia: parquet lacquers, oils and adhesives, plus floor sanding, restoration and laying in Tbilisi.',
    },
    about: {
      ka: [
        'Bona Georgia — თბილისური კომპანიაა, რომელიც საქართველოში შვედური ბრენდის Bona-ს წარმოდგენს. ბრენდი 1919 წლიდან მუშაობს ხის იატაკის მოვლასა და რესტავრაციაზე, 1970-იანი წლებიდან კი თავისი ფორმულებიდან ტოქსიკურ ქიმიკატებს აცილებს. კომპანიის ვებგვერდზე წერია, რომ ის Bona-ს ოფიციალური წარმომადგენლობაა საქართველოში.',
        'ასორტიმენტში არის პარკეტის ლაქი და ზეთი, პრაიმერები სკანდინავიური თეთრიდან მუქ ქარვისფრამდე, წებო, აქსესუარები და იატაკის საწმენდი საშუალებები. ისინი გამოდგება როგორც საცხოვრებელი სახლისთვის, ისე კომერციული და სპორტული სივრცისთვის.',
        'სერვისებიდან კომპანია გვთავაზობს პარკეტისა და ლამინატის დაგებას, იატაკის მოხვეწას (ციკლოვკას), რესტავრაციას და სახლის რემონტს. მოხვეწა სამ ეტაპად მიმდინარეობს: იატაკს Bona-ს აპარატით ასუფთავებენ, შემდეგ არჩეულ ფერს აძლევენ და ბოლოს ლაქს ან ზეთს ატარებენ. ფასი სამუშაოს მოცულობაზეა დამოკიდებული, ამიტომ ზუსტ თანხას მენეჯერები მოთხოვნის შემდეგ ასახელებენ.',
      ],
      ru: [
        'Bona Georgia — тбилисская компания, которая представляет в Грузии шведский бренд Bona. Бренд работает с 1919 года, занимается уходом за деревянными полами и их восстановлением, а с 1970-х убрал токсичную химию из своих составов. На сайте компании сказано, что она — официальное представительство Bona в Грузии.',
        'В ассортименте лаки и масла для паркета, грунтовки (праймеры) от скандинавского белого до тёмного янтарного, клей, аксессуары и средства для чистки пола. Составы подходят для жилых домов, а также для коммерческих и спортивных помещений.',
        'Из услуг компания делает укладку паркета и ламината, циклёвку пола, реставрацию и ремонт домов и квартир. Циклёвка идёт в три этапа: пол обрабатывают аппаратом Bona, затем подбирают цвет и в конце покрывают лаком или маслом. Цена зависит от объёма работ, поэтому точную сумму называют менеджеры после запроса.',
      ],
      en: [
        'Bona Georgia is a Tbilisi company that represents the Swedish brand Bona in Georgia. The brand has cared for and restored wooden floors since 1919 and removed toxic chemicals from its formulas in the 1970s. The company’s website describes it as the official Bona representative in Georgia.',
        'The range covers parquet lacquers and oils, primers from Scandinavian white to dark amber, adhesives, accessories and floor-cleaning products. They are used in homes as well as in commercial and sports spaces.',
        'As services, the company lays parquet and laminate, sands floors, restores them and renovates houses and flats. Sanding runs in three stages: the floor is worked with a Bona machine, the colour is chosen, and a lacquer or oil is applied at the end. The price depends on the volume of work, so managers give the exact figure on request.',
      ],
    },
    directions: [
      { ka: 'პარკეტის ლაქი', ru: 'Лаки для паркета и пола', en: 'Parquet and floor lacquers' },
      { ka: 'პარკეტის ზეთი', ru: 'Масла для паркета', en: 'Parquet oils' },
      { ka: 'პრაიმერები და პარკეტის წებო', ru: 'Грунтовки (праймеры) и клей для паркета', en: 'Primers and parquet adhesive' },
      { ka: 'აქსესუარები და იატაკის საწმენდი საშუალებები', ru: 'Аксессуары и средства для чистки пола', en: 'Accessories and floor-cleaning products' },
      { ka: 'იატაკის მოხვეწა (პარკეტის ციკლოვკა)', ru: 'Циклёвка паркета и пола', en: 'Parquet and floor sanding' },
      { ka: 'პარკეტის განახლება და რესტავრაცია', ru: 'Реставрация и обновление паркета', en: 'Parquet restoration and refinishing' },
      { ka: 'პარკეტისა და ლამინატის დაგება', ru: 'Укладка паркета и ламината', en: 'Parquet and laminate laying' },
      { ka: 'ბინების, სახლებისა და ოფისების რემონტი', ru: 'Ремонт квартир, домов и офисов', en: 'Renovation of flats, houses and offices' },
    ],
    goods: ['parquet_lacquer', 'parquet_oil', 'floor_primer', 'parquet_glue', 'floor_care'],
    // Самые просматриваемые рилсы страницы (просмотры на 2026-12-06).
    videos: [
      { url: 'https://www.facebook.com/reel/2539139366544003/', ka: 'მიმდინარე პროექტი', ru: 'Текущий проект', en: 'A current project' },
      { url: 'https://www.facebook.com/reel/1575738857627036/', ka: 'დაზიანებული პარკეტი: ხშირად შეიძლება განახლება', ru: 'Повреждённый паркет: чаще его можно обновить', en: 'Damaged parquet can often be refinished' },
      { url: 'https://www.facebook.com/reel/1393869372804485/', ka: 'პარკეტის შეცვლა ყოველთვის საჭირო არაა', ru: 'Паркет не всегда нужно менять', en: 'Parquet does not always need replacing' },
      { url: 'https://www.facebook.com/reel/1381939050801154/', ka: 'პარკეტი თუ ლამინატი?', ru: 'Паркет или ламинат?', en: 'Parquet or laminate?' },
    ],
  },

  // Sakhli Furniture: facebook.com/profile.php?id=61573648421194 (24 тыс. подписчиков, 12 млн просмотров рилсов), instagram.com/sakhli_furniture, разобрано 2026-12-06.
  sakhli7: {
    facebook: 'https://www.facebook.com/profile.php?id=61573648421194',
    messenger: 'https://m.me/61573648421194',
    address: {
      ka: 'ბელიაშვილის ქ. 142 (ბალანჩინი პლაზა, მე-4 სართული), თბილისი',
      ru: 'ул. Белиашвили, 142 (Balanchine Plaza, 4 этаж), Тбилиси',
      en: '142 Beliashvili St (Balanchine Plaza, 4th floor), Tbilisi',
    },
    streetAddress: '142 Beliashvili St',
    label: { ka: 'ავეჯი შეკვეთით: სამზარეულო', ru: 'мебель на заказ: кухни', en: 'custom kitchens and furniture' },
    lead: {
      ka: 'თბილისური ავეჯის კომპანია: სამზარეულო და ავეჯი შეკვეთით, ექსკლუზიური ფასადები და მექანიზმები; Facebook-ზე 24 ათასი გამომწერი.',
      ru: 'Тбилисская мебельная компания: кухни и мебель на заказ, эксклюзивные фасады и фурнитура; 24 тыс. подписчиков в Facebook и 12 млн просмотров роликов.',
      en: 'Tbilisi furniture maker: custom kitchens and furniture, exclusive facades and hardware; 24K followers on Facebook and 12M video views.',
    },
    about: {
      ka: [
        'Sakhli — თბილისური ავეჯის კომპანიაა, რომელიც, საკუთარი სიტყვებით, ავეჯს სწრაფი და მომხმარებელზე ორიენტირებული სერვისით ქმნის. Facebook-ზე მას დაახლოებით 24 ათასი გამომწერი ჰყავს, ვიდეოებმა 12 მილიონი ნახვა დააგროვა, 10 შეფასებიდან 92% კი რეკომენდაციაა.',
        'მთავარი მიმართულებაა სამზარეულო: პოსტებში კომპანია საკუთარ სამზარეულოს პროექტებს აჩვენებს, მათ შორის ექსკლუზიური ფასადებით. ვიდეოებში Sakhli განმარტავს, რაზეა დამოკიდებული ხარისხი: საყრდენი მასალის მდგრადობაზე, ფასადის დაფარვასა და კარგ მექანიზმებზე. ცალკე ვიდეო სამზარეულოს ზედაპირს ეძღვნება, რომელიც გამძლე, მოსავლელად მარტივი და ლამაზი უნდა იყოს.',
        'ღია წყაროებში ფასები არ არის მითითებული, ამიტომ თანხა დარეკვისას დააზუსტეთ. კომპანიას შეგიძლიათ დაუკავშირდეთ ტელეფონით ან Facebook-ის, Messenger-ისა და Instagram-ის (sakhli_furniture) გვერდის საშუალებით.',
      ],
      ru: [
        'Sakhli — тбилисская мебельная компания: по её собственным словам, делает мебель быстро и с вниманием к клиенту. В Facebook у неё около 24 тысяч подписчиков, ролики набрали 12 миллионов просмотров, а 92% из 10 оценок — рекомендации.',
        'Главное направление — кухни: в постах компания показывает свои проекты кухонь, в том числе с эксклюзивными фасадами. В роликах Sakhli объясняет, на чём держится качество: прочный материал корпуса, покрытие фасада и хорошая фурнитура. Отдельный ролик посвящён кухонным столешницам, которые должны быть прочными, простыми в уходе и красивыми.',
        'Цены в открытых источниках не указаны, поэтому стоимость уточняйте при звонке. Связаться с компанией можно по телефону, через Facebook и Messenger или в Instagram (sakhli_furniture).',
      ],
      en: [
        'Sakhli is a Tbilisi furniture company that, in its own words, makes furniture with fast, customer-focused service. It has about 24,000 followers on Facebook, its videos have gathered 12 million views, and 92% of 10 ratings are recommendations.',
        'Kitchens are the main line: in its posts the company shows its own kitchen projects, including ones with exclusive facades. In its videos Sakhli explains what quality rests on: a durable carcass material, the facade finish and good hardware. One video is about kitchen worktops, which should be durable, easy to care for and good-looking.',
        'Prices are not given in open sources, so ask for the cost when you call. You can reach the company by phone, through Facebook and Messenger, or on Instagram (sakhli_furniture).',
      ],
    },
    directions: [
      { ka: 'სამზარეულოები შეკვეთით', ru: 'Кухни на заказ', en: 'Custom kitchens' },
      { ka: 'ექსკლუზიური ფასადები და მათი დაფარვა', ru: 'Эксклюзивные фасады и их покрытие', en: 'Exclusive facades and their finish' },
      { ka: 'სამზარეულოს ზედაპირები', ru: 'Кухонные столешницы и рабочие поверхности', en: 'Kitchen worktops and surfaces' },
      { ka: 'ავეჯის მექანიზმები და ფურნიტურა', ru: 'Механизмы и фурнитура для мебели', en: 'Furniture mechanisms and hardware' },
      { ka: 'ავეჯი ინდივიდუალური ზომებით', ru: 'Мебель по индивидуальным размерам', en: 'Furniture to individual measurements' },
    ],
    goods: ['custom_kitchen', 'kitchen_facade', 'kitchen_worktop', 'custom_furniture'],
    // Самые просматриваемые рилсы страницы (просмотры на 2026-12-06).
    videos: [
      { url: 'https://www.facebook.com/reel/1008687481469303/', ka: 'ავეჯის დამზადება: სწრაფი და სასიამოვნო პროცესი', ru: 'Как мы делаем мебель: быстро и без лишних хлопот', en: 'Making furniture: a fast and pleasant process' },
      { url: 'https://www.facebook.com/reel/717368521140658/', ka: 'სამზარეულოს ზედაპირი: გამძლე და ლამაზი', ru: 'Кухонная столешница: прочная и красивая', en: 'Kitchen worktop: durable and good-looking' },
      { url: 'https://www.facebook.com/reel/824341839980416/', ka: 'ავეჯის მექანიზმები: რა იმალება შიგნით', ru: 'Механизмы мебели: что скрыто внутри', en: 'Furniture mechanisms: what is hidden inside' },
      { url: 'https://www.facebook.com/reel/2203936496730549/', ka: 'ხარისხიანი ავეჯის სამი საფუძველი', ru: 'Три основы качественной мебели', en: 'Three foundations of quality furniture' },
    ],
  },

  // Thermolit: facebook.com/profile.php?id=61556137507264 (62 тыс. подписчиков, 25 млн просмотров рилсов) и thermolit.ge, разобрано 2026-12-06 (ссылка из бота, задание №1).
  thermolit: {
    facebook: 'https://www.facebook.com/profile.php?id=61556137507264',
    messenger: 'https://m.me/61556137507264',
    address: {
      ka: 'რ. აგლაძის ქ. 32, მაღაზია №10 (მეტალობაზის მოპირდაპირედ), თბილისი',
      ru: 'ул. Р. Агладзе, 32, магазин №10 (напротив Металлобазы), Тбилиси',
      en: '32 R. Agladze St, shop No. 10 (opposite Metalobaza), Tbilisi',
    },
    streetAddress: '32 R. Agladze St',
    label: { ka: 'თბოსაიზოლაციო ფითხ-საღებავები', ru: 'теплоизоляционные краски и шпатлёвки', en: 'insulating decorative paints' },
    lead: {
      ka: 'თბილისური კომპანია: თბო-, ხმის და ჰიდროსაიზოლაციო დეკორატიული ფითხ-საღებავები ფასადისა და ინტერიერისთვის, მაღაზია აგლაძის ქუჩაზე.',
      ru: 'Тбилисская компания: тепло-, звуко- и гидроизоляционные декоративные шпатлёвки-краски для фасадов и интерьеров, магазин на ул. Агладзе.',
      en: 'Tbilisi company: thermal, sound and waterproofing decorative putty-paints for facades and interiors, with a shop on Agladze Street.',
    },
    about: {
      ka: [
        'Thermolit — თბილისური კომპანიაა, რომელიც ფასადისა და ინტერიერისთვის თბო-, ხმის და ჰიდროსაიზოლაციო დეკორატიულ ფითხ-საღებავებს ყიდის. თავის საიტზე ის საქართველოში ასეთი მასალების წამყვან ორგანიზაციად მოიხსენიებს თავს. Facebook-ზე მას დაახლოებით 62 ათასი გამომწერი ჰყავს, ვიდეოებმა კი 25 მილიონი ნახვა დააგროვა.',
        'საიტზე აღწერილია „ექსპერტის“ (Expert) ხაზი: აკრილის ბაზაზე, მიკროსფეროებითა და კერამიკის მინარევებით დამზადებული დეკორატიული ფითხ-საღებავი, რომელიც გალესილ კედლებზე პირდაპირ დაიდება. კომპანიის თქმით, ის წმენდადია, „სუნთქავს“ და ფასადისა და ინტერიერის ჰიდროსაიზოლაციოდ გამოიყენება. პოსტებში Thermolit გირჩევთ, ასეთი საღებავის ყიდვისას მწარმოებელსა და უსაფრთხოების სერტიფიკატს მიაქციოთ ყურადღება.',
        'საიტზე არის უფასო ონლაინ კალკულატორი: კედლების ფართობის მიხედვით ის გიჩვენებთ მასალის საჭირო რაოდენობას და 1 კვადრატული მეტრის ღირებულებას ჩვეულებრივ ღებვასთან შედარებით. კომპანია ასახელებს 50-ზე მეტ შესრულებულ პროექტს და 5 წლის გამოცდილებას, პარტნიორებს შორის კი მედისონის სამედიცინო ჰოლდინგია. მაღაზია აგლაძის ქუჩაზეა.',
      ],
      ru: [
        'Thermolit — тбилисская компания, которая продаёт тепло-, звуко- и гидроизоляционные декоративные шпатлёвки-краски для фасадов и интерьеров. На своём сайте она называет себя ведущей организацией в Грузии по таким материалам. В Facebook у неё около 62 тысяч подписчиков, а ролики набрали 25 миллионов просмотров.',
        'На сайте описана линейка «Эксперт» (Expert): декоративная шпатлёвка-краска на акриловой основе с микросферами и керамическими добавками, которую можно наносить прямо на оштукатуренные стены. По словам компании, она моется, «дышит» и подходит для гидроизоляции фасадов и интерьеров. В постах Thermolit советует при покупке такой краски смотреть на производителя и сертификат безопасности.',
        'На сайте есть бесплатный онлайн-калькулятор: по площади стен он показывает нужное количество материала и стоимость квадратного метра в сравнении с обычной покраской. Компания называет более 50 выполненных проектов и 5 лет опыта, среди партнёров — медицинский холдинг «Медисон». Магазин находится на ул. Агладзе.',
      ],
      en: [
        'Thermolit is a Tbilisi company that sells thermal, sound and waterproofing decorative putty-paints for facades and interiors. Its website calls it the leading organisation in Georgia for such materials. It has about 62,000 followers on Facebook, and its videos have gathered 25 million views.',
        'The website describes the Expert line: a decorative putty-paint on an acrylic base with microspheres and ceramic additives, applied straight onto plastered walls. The company says it is washable, breathable and suitable for waterproofing facades and interiors. In its posts Thermolit advises checking the manufacturer and the safety certificate when buying such paint.',
        'The website has a free online calculator: from the wall area it shows the amount of material needed and the cost of a square metre compared with ordinary painting. The company cites more than 50 completed projects and 5 years of experience, and lists the Medison medical holding among its partners. The shop is on Agladze Street.',
      ],
    },
    directions: [
      { ka: 'თბოსაიზოლაციო დეკორატიული ფითხ-საღებავები', ru: 'Теплоизоляционные декоративные шпатлёвки-краски', en: 'Thermal-insulating decorative putty-paints' },
      { ka: 'ჰიდროსაიზოლაციო საღებავები ფასადისა და ინტერიერისთვის', ru: 'Гидроизоляционные краски для фасадов и интерьеров', en: 'Waterproofing paints for facades and interiors' },
      { ka: 'ხმისსაიზოლაციო მოსაპირკეთებელი მასალები', ru: 'Звукоизоляционные отделочные материалы', en: 'Sound-insulating finishing materials' },
      { ka: 'ფერებისა და დეკორატიული ფაქტურების არჩევანი', ru: 'Выбор цветов и декоративных фактур', en: 'Choice of colours and decorative textures' },
      { ka: '„ექსპერტის“ (Expert) ხაზი გალესილი კედლებისთვის', ru: 'Линейка «Эксперт» (Expert) для оштукатуренных стен', en: 'The Expert line for plastered walls' },
      { ka: 'მასალის ხარჯისა და ღირებულების ონლაინ კალკულატორი', ru: 'Онлайн-калькулятор расхода и стоимости материала', en: 'Online calculator for material use and cost' },
    ],
    goods: ['decorative_paint', 'insulating_paint', 'waterproofing_paint', 'soundproof_coating', 'facade_paint', 'interior_paint'],
    // Самые просматриваемые рилсы страницы и ролик из ссылки Артура (просмотры на 2026-12-06).
    videos: [
      { url: 'https://www.facebook.com/reel/1117651371054270/', ka: 'რას მიაქციოთ ყურადღება ყიდვისას: მწარმოებელი და სერტიფიკატი', ru: 'На что смотреть при покупке: производитель и сертификат', en: 'What to check when buying: the maker and the certificate' },
      { url: 'https://www.facebook.com/reel/955056890748204/', ka: 'ფითხ-საღებავი „ექსპერტი“ პირდაპირ გალესილ კედლებზე', ru: 'Шпатлёвка-краска «Эксперт» прямо на оштукатуренные стены', en: 'Expert putty-paint straight onto plastered walls' },
      { url: 'https://www.facebook.com/reel/1754684158946099/', ka: 'ეკოლოგიური, წმენდადი, სუნთქვადი ფითხ-საღებავი', ru: 'Экологичная, моющаяся, «дышащая» краска «Эксперт»', en: 'Eco-friendly, washable, breathable Expert paint' },
      { url: 'https://www.facebook.com/reel/2085561999025917/', ka: 'კედლების გასწორების ხარჯები', ru: 'Затраты на идеальное выравнивание стен', en: 'The cost of perfectly levelling walls' },
    ],
  },
  // Переезды и вывоз мусора — пилот 2026-12-14 (разбор Search Console: у карточек были только цифры из словаря). Тексты свои, по
  // открытым страницам сайта компании; её слова даны как слова компании («по её словам»). Facebook/адрес не указаны: на сайтах их нет.
  // Грузинский — вычитать владельцу.
  pereezdge: {
    plain: true,
    lead: {
      ka: 'გადაბარგებისა და ტვირთის გადაზიდვის გუნდი თბილისსა და ბათუმში: ბინისა და ოფისის გადატანა, მტვირთავები, ნაგვის გატანა, თბილისი–ბათუმის რეისები.',
      ru: 'Команда переездов и грузоперевозок в Тбилиси и Батуми: квартирные и офисные переезды, грузчики, вывоз мусора, рейсы Тбилиси — Батуми.',
      en: 'Moving and freight team in Tbilisi and Batumi: apartment and office moves, loaders, junk removal and Tbilisi–Batumi trips.',
    },
    about: {
      ka: [
        'Pereezd GE თავს აღწერს, როგორც რეალურ გუნდს და არა დისპეტჩერულ სამსახურს, რომელიც შემთხვევით მძღოლს გამოგიძებნის. კომპანია მომსახურებას უწევს თბილისსა და ბათუმს და, საკუთარი სიტყვებით, მანქანას თბილისსა და ბათუმში 30 წუთში აგზავნის. საიტზე ასევე წერია, რომ შეთანხმებული ფასი სამუშაოს დროს არ იცვლება.',
        'ბინის გადაბარგებისას გუნდი ნივთებს ბუშტუკებიან პოლიეთილენსა და მუყაოში ახვევს და ახალ მისამართზე ავეჯს ალაგებს. ოფისის გადატანისას კომპანია იღებს უნაღდო გადახდას და გასცემს დამხურავ დოკუმენტებს. ცალკე სერვისებია მტვირთავები ხელსაწყოებით, სამშენებლო ნარჩენებისა და ძველი ავეჯის გატანა ოფიციალურ პოლიგონზე, სატვირთო ტაქსი ერთი-ორი ნივთისთვის და რეგულარული რეისები თბილისი–ბათუმის მიმართულებით დახურულ ძარაში.',
      ],
      ru: [
        'Pereezd GE называет себя реальной командой, а не диспетчерской, которая подбирает случайного водителя. Компания работает в Тбилиси и Батуми и, по её словам, подаёт машину в Тбилиси и Батуми за 30 минут. На сайте также заявлено, что согласованная цена в ходе работы не меняется.',
        'При квартирном переезде вещи упаковывают в пузырчатую плёнку и картон, а на новом месте расставляют мебель. Офисный переезд рассчитан на безналичную оплату и закрывающие документы. Отдельные услуги: грузчики с инструментами, вывоз строительного мусора и старой мебели на официальный полигон, грузовое такси для одного-двух предметов и регулярные рейсы Тбилиси — Батуми в крытом кузове.',
      ],
      en: [
        'Pereezd GE describes itself as a real team rather than a dispatch desk that assigns a random driver. It works in Tbilisi and Batumi and says it sends a vehicle within 30 minutes in Tbilisi and Batumi. Its site also states that an agreed price does not change during the job.',
        'For an apartment move the team wraps belongings in bubble wrap and cardboard and sets furniture up at the new address. Office moves are set up for cashless payment and closing documents. Separate services are loaders with tools, removal of construction waste and old furniture to an official landfill, a cargo taxi for one or two items, and regular Tbilisi–Batumi trips in a covered body.',
      ],
    },
    directions: [
      { ka: 'ბინის გადაბარგება', ru: 'Квартирный переезд', en: 'Apartment moves' },
      { ka: 'ოფისის გადატანა', ru: 'Офисный переезд', en: 'Office moves' },
      { ka: 'მტვირთავები', ru: 'Услуги грузчиков', en: 'Loaders' },
      { ka: 'ნაგვის გატანა', ru: 'Вывоз мусора', en: 'Junk removal' },
      { ka: 'სატვირთო ტაქსი', ru: 'Грузовое такси', en: 'Cargo taxi' },
      { ka: 'რეისები თბილისი–ბათუმი', ru: 'Рейсы Тбилиси — Батуми', en: 'Tbilisi–Batumi trips' },
    ],
  },
  'gadazide-brm': {
    plain: true,
    lead: {
      ka: 'ბინისა და ავეჯის გადატანა თბილისში მანქანითა და მტვირთავებით, პიანინო და სეიფი, ავეჯის დაშლა-აწყობა; ფასი სამუშაომდე თანხმდება.',
      ru: 'Квартирные переезды и перевозка мебели по Тбилиси с машиной и грузчиками, пианино и сейфы, разборка мебели; цена согласуется до работы.',
      en: 'Apartment and furniture moves in Tbilisi with a vehicle and loaders, pianos and safes, furniture disassembly; price agreed before work.',
    },
    about: {
      ka: [
        'Gadazide-BRM ბინისა და ავეჯის გადატანას თბილისში მანქანითა და მტვირთავებით ასრულებს. საიტზე წერია, რომ კომპანია მუშაობს მხოლოდ თბილისსა და საქართველოს მასშტაბით და საერთაშორისო გადაზიდვებს არ ასრულებს. სერვისები: ტვირთისა და ავეჯის გადაზიდვა, სეიფებისა და პიანინოს გადატანა, ავეჯის დაშლა-აწყობა, სამშენებლო მასალების ტრანსპორტირება. საკუთარი სიტყვებით, გადაზიდვა დაზღვეულია.',
        'ზუსტი ფასისთვის კომპანია ითხოვს ორივე მისამართს და უბანს, სართულებს, ლიფტის ზომებს, მანქანის დადგომის შესაძლებლობას, ნივთების სიას და ფოტოებს, ასევე სასურველ თარიღსა და მტვირთავების რაოდენობას. მანქანის ხელმისაწვდომობასა და მისვლის დროს დარეკვისას ადასტურებს, საბოლოო თანხას — სამუშაოს დაწყებამდე.',
      ],
      ru: [
        'Gadazide-BRM выполняет квартирные переезды и перевозку мебели по Тбилиси с машиной и грузчиками. На сайте указано, что компания работает только по Тбилиси и Грузии и международные перевозки не выполняет. Услуги: перевозка грузов и мебели, перевозка сейфов и пианино, разборка и сборка мебели, транспортировка стройматериалов. По её словам, перевозка застрахована.',
        'Для точной цены компания просит оба адреса и района, этажи, размеры лифтов, место для машины, список вещей и фотографии, а также желаемые дату и число грузчиков. Наличие машины и время приезда подтверждают при обращении, итоговую сумму — до начала работ.',
      ],
      en: [
        'Gadazide-BRM does apartment moves and furniture transport in Tbilisi with a vehicle and loaders. Its site says it works only within Tbilisi and Georgia and does not do international shipments. Services: cargo and furniture transport, moving safes and pianos, furniture disassembly and assembly, transport of building materials. By its own account, the transport is insured.',
        'For an exact price the company asks for both addresses and districts, floors, lift sizes, where the vehicle can park, a list of items with photos, and the preferred date and number of loaders. Vehicle availability and arrival time are confirmed when you call, the total amount before the work starts.',
      ],
    },
    directions: [
      { ka: 'ბინის გადაბარგება', ru: 'Квартирный переезд', en: 'Apartment moves' },
      { ka: 'ავეჯის გადაზიდვა', ru: 'Перевозка мебели', en: 'Furniture transport' },
      { ka: 'სეიფებისა და პიანინოს გადატანა', ru: 'Перевозка сейфов и пианино', en: 'Safes and pianos' },
      { ka: 'ავეჯის დაშლა და აწყობა', ru: 'Разборка и сборка мебели', en: 'Furniture disassembly and assembly' },
      { ka: 'სამშენებლო მასალების ტრანსპორტირება', ru: 'Перевозка стройматериалов', en: 'Building materials transport' },
    ],
  },
  nagvisgatana: {
    plain: true,
    lead: {
      ka: 'ნაგვის გატანა თბილისსა და რუსთავში 24/7: სამშენებლო ნარჩენები, ძველი ავეჯი და ტექნიკა, ბინის, სარდაფისა და საწყობის დაცლა.',
      ru: 'Вывоз мусора в Тбилиси и Рустави 24/7: строительные отходы, старая мебель и техника, полная очистка квартиры, подвала и склада.',
      en: 'Junk removal in Tbilisi and Rustavi 24/7: construction waste, old furniture and appliances, clearing apartments, basements and warehouses.',
    },
    about: {
      ka: [
        'Nagvis Gatana ნაგვის გატანას თბილისსა და რუსთავში სთავაზობს მომხმარებლებს; საიტის მიხედვით, ზარებს 24/7 პასუხობს. სამშენებლო ნარჩენებიდან ასახელებს აგურს, ბეტონს, გაჯს, ბლოკს და ძველ ფილებს, ასევე კედლების დემონტაჟის ნარჩენებს. ცალკე სერვისებია ძველი ავეჯისა და ტექნიკის გატანა: კარადები, დივნები, საწოლები, მატრასები, მაცივრები, სარეცხი მანქანები, გაზქურები.',
        'კომპანია ბინას სრულად ათავისუფლებს გასაღების ჩაბარებამდე, ასუფთავებს სარდაფსა და საწყობს, გააქვს ოფისის ავეჯი და ტექნიკა, ასუფთავებს ეზოს და გააქვს მწვანე ნარჩენებიც (ტოტები, ბალახი, ფოთლები). საკუთარი სიტყვებით, შეფასება უფასოა, ნარჩენები კი ოფიციალურ ნაგავსაყრელზე გააქვს.',
      ],
      ru: [
        'Nagvis Gatana вывозит мусор в Тбилиси и Рустави; по данным сайта, на звонки отвечает круглосуточно. Среди строительных отходов называет кирпич, бетон, шпатлёвку, блоки и старую плитку, а также отходы демонтажа стен. Отдельные услуги — вывоз старой мебели и техники: шкафы, диваны, кровати, матрасы, холодильники, стиральные машины, плиты.',
        'Компания делает полную очистку квартиры до сдачи ключей, очистку подвала и склада, вывоз офисной мебели и техники, уборку двора и вывоз зелёных отходов (ветки, трава, листья). По её словам, оценка бесплатная, а отходы увозят на официальный полигон.',
      ],
      en: [
        'Nagvis Gatana removes junk in Tbilisi and Rustavi; according to its site, calls are answered around the clock. Construction waste it lists includes brick, concrete, plaster, blocks and old tiles, as well as wall-demolition debris. Separate services cover old furniture and appliances: wardrobes, sofas, beds, mattresses, fridges, washing machines and stoves.',
        'The company clears whole apartments before the keys are handed over, cleans out basements and warehouses, takes away office furniture and equipment, tidies yards and removes green waste (branches, grass, leaves). By its own account the estimate is free and the waste goes to an official landfill.',
      ],
    },
    directions: [
      { ka: 'სამშენებლო ნარჩენების გატანა', ru: 'Вывоз строительного мусора', en: 'Construction waste removal' },
      { ka: 'ძველი ავეჯისა და ტექნიკის გატანა', ru: 'Вывоз старой мебели и техники', en: 'Old furniture and appliances' },
      { ka: 'ბინის სრული დაცლა', ru: 'Полная очистка квартиры', en: 'Full apartment clearing' },
      { ka: 'სარდაფისა და საწყობის დაცლა', ru: 'Очистка подвала и склада', en: 'Basement and warehouse clearing' },
      { ka: 'ოფისის დაცლა', ru: 'Очистка офиса', en: 'Office clearing' },
      { ka: 'ეზოს გაწმენდა, მწვანე ნარჩენები', ru: 'Уборка двора, зелёные отходы', en: 'Yard cleanup and green waste' },
    ],
  },

  // Партия 2026-12-16 (подборка Facebook + сайты компаний). Тексты свои, по открытым страницам сайтов; слова компании даны как «по её словам».
  // У Interno, Monroom, Speckomforti ссылка на страницу Facebook не подтверждена — без неё. Грузинский — вычитать владельцу.

  // Interno: interno.ge (страницы «О нас», «Контакты»), рилс со страницы Facebook, разобрано 2026-12-16.
  interno: {
    address: {
      ka: 'დავით აღმაშენებლის ხეივანი 68, ავეჯის მოლი, მაღაზია 211, თბილისი',
      ru: 'аллея Давида Агмашенебели, 68, «Мебельный молл», магазин 211, Тбилиси',
      en: '68 David Agmashenebeli Alley, Furniture Mall, shop 211, Tbilisi',
    },
    streetAddress: '68 David Agmashenebeli Alley',
    label: { ka: 'პარკეტი, კედლის პანელები, განათება', ru: 'паркет, стеновые панели, свет', en: 'parquet, wall panels, lighting' },
    lead: {
      ka: 'ინტერიერის მასალების შოურუმი თბილისში: მუხის პარკეტი, კედლის დეკორატიული პანელები და განათება. კატალოგი, პროექტები, კონსულტაცია.',
      ru: 'Шоурум интерьерных материалов в Тбилиси: дубовый паркет, декоративные стеновые панели и освещение. Каталог, проекты, консультация.',
      en: 'Interior materials showroom in Tbilisi: oak parquet, decorative wall panels and lighting. Catalogue, projects and consultation.',
    },
    priceNote: {
      ka: 'ფასები მითითებულია კომპანიის საიტის კატალოგში.',
      ru: 'Цены указаны в каталоге на сайте компании.',
      en: 'Prices are shown in the catalogue on the company website.',
    },
    about: {
      ka: [
        'Interno — ინტერიერის მოსაპირკეთებელი მასალების შოურუმია თბილისში. კატალოგში ხუთი მიმართულებაა: კედლის საფარი (დეკორატიული და ბამბუკის პანელები, დრეკადი ქვა), მოსაპირკეთებელი მასალები, განათება, დეკორატიული ელემენტები და იატაკის საფარი, პირველ რიგში მუხის პარკეტი, სამშრიანი და ორშრიანი.',
        'შოურუმი ავეჯის მოლშია, დავით აღმაშენებლის ხეივანზე 68 (მაღაზია 211) და ყოველდღე 11:00-დან 19:00-მდე მუშაობს. საიტზე არის პროექტების განყოფილება: კედლის პანელები 3D ბუხრით თბილისში და ორშრიანი მუხის პარკეტი დიღომში. შეგიძლიათ ვიზიტის დაჯავშნა ან ზარის მოთხოვნა — მენეჯერი დაგირეკავთ.',
      ],
      ru: [
        'Interno — шоурум интерьерных материалов в Тбилиси. В каталоге пять направлений: стеновые покрытия (декоративные и бамбуковые панели, гибкий камень), отделочные материалы, освещение, декоративные элементы и напольные покрытия, в первую очередь дубовый паркет, трёхслойный и двухслойный.',
        'Шоурум находится в «Мебельном молле» на аллее Давида Агмашенебели, 68 (магазин 211) и работает ежедневно с 11:00 до 19:00. На сайте есть раздел проектов: стеновые панели с 3D-камином в Тбилиси и двухслойный дубовый паркет в Дигоми. Можно записаться на визит или заказать звонок — менеджер перезвонит.',
      ],
      en: [
        'Interno is an interior-materials showroom in Tbilisi. The catalogue has five directions: wall coverings (decorative and bamboo panels, flexible stone), finishing materials, lighting, decorative elements and flooring, first of all oak parquet, three-layer and two-layer.',
        'The showroom is in the Furniture Mall on David Agmashenebeli Alley (68, shop 211) and is open daily from 11:00 to 19:00. The website has a projects section: wall panels with a 3D fireplace in Tbilisi and two-layer oak parquet in Dighomi. You can book a visit or ask for a call back from a manager.',
      ],
    },
    directions: [
      { ka: 'მუხის პარკეტი', ru: 'Дубовый паркет', en: 'Oak parquet' },
      { ka: 'კედლის დეკორატიული პანელები', ru: 'Декоративные стеновые панели', en: 'Decorative wall panels' },
      { ka: 'ბამბუკის კედლის პანელები', ru: 'Бамбуковые стеновые панели', en: 'Bamboo wall panels' },
      { ka: 'დრეკადი ქვის პანელები', ru: 'Панели из гибкого камня', en: 'Flexible stone panels' },
      { ka: 'განათება', ru: 'Освещение', en: 'Lighting' },
      { ka: 'პარკეტის წებო', ru: 'Клей для паркета', en: 'Parquet adhesive' },
      { ka: 'ვიზიტის დაჯავშნა შოურუმში', ru: 'Запись на визит в шоурум', en: 'Booking a showroom visit' },
    ],
    goods: ['parquet_glue'],
    videos: [
      { url: 'https://www.facebook.com/reel/2570989706721687/', ka: 'მუხის პარკეტი განიერი ფორმატით', ru: 'Дубовый паркет широкого формата', en: 'Wide-format oak parquet' },
    ],
  },

  // Monroom Gallery: monroom.ge (главная, «Контакты»), рилс со страницы Facebook, разобрано 2026-12-16.
  monroom: {
    address: {
      ka: 'დავით აღმაშენებლის ხეივანი 68, მაღაზია N204, თბილისი',
      ru: 'аллея Давида Агмашенебели, 68, магазин N204, Тбилиси',
      en: '68 David Agmashenebeli Alley, shop N204, Tbilisi',
    },
    streetAddress: '68 David Agmashenebeli Alley',
    label: { ka: 'სანტექნიკა, რადიატორები, ფილა', ru: 'сантехника, радиаторы, плитка', en: 'plumbing, radiators, tiles' },
    lead: {
      ka: 'პრემიუმ სარემონტო მასალების მაღაზია თბილისში: სანტექნიკა, ალუმინის რადიატორები, ფილა და კერამოგრანიტი. შოურუმი აღმაშენებლის ხეივანზე.',
      ru: 'Магазин премиальных ремонтных материалов в Тбилиси: сантехника, алюминиевые радиаторы, плитка и керамогранит. Шоурум на аллее Агмашенебели.',
      en: 'Premium renovation-materials store in Tbilisi: bathroom plumbing, aluminium radiators, tiles and porcelain stoneware. Showroom on Agmashenebeli Alley.',
    },
    priceNote: {
      ka: 'ფასები მითითებულია კომპანიის საიტის კატალოგში.',
      ru: 'Цены указаны в каталоге на сайте компании.',
      en: 'Prices are shown in the catalogue on the company website.',
    },
    about: {
      ka: [
        'Monroom Gallery — პრემიუმ სარემონტო და მოსაპირკეთებელი მასალების მაღაზიაა თბილისში. ასორტიმენტის საფუძველია სააბაზანოს სანტექნიკა (შემრევები, აბაზანები, ხელსაბანები, უნიტაზები, ბიდეები, საშხაპე სისტემები, ჩასაშენებელი სისტემები და ტრაპები) და ალუმინის რადიატორები. იყიდება ასევე ფილა და კერამოგრანიტი.',
        'კატალოგში წარმოდგენილია ბრენდები DeRicci, Grassi, GSI, Radiatori2000 და Maxlor. მაღაზია დავით აღმაშენებლის ხეივანზეა, 68 (მაღაზია N204) და ყოველდღე 11:00-დან 19:00-მდე მუშაობს; საიტზე არის კონსულტაციის განყოფილება.',
      ],
      ru: [
        'Monroom Gallery — магазин премиальных ремонтных и отделочных материалов в Тбилиси. Основа ассортимента: сантехника для ванной (смесители, ванны, раковины, унитазы, биде, душевые системы, встраиваемые системы и трапы) и алюминиевые радиаторы. В продаже также плитка и керамогранит.',
        'В каталоге представлены бренды DeRicci, Grassi, GSI, Radiatori2000 и Maxlor. Магазин находится на аллее Давида Агмашенебели, 68 (магазин N204) и открыт ежедневно с 11:00 до 19:00; на сайте есть раздел консультации.',
      ],
      en: [
        'Monroom Gallery is a premium renovation and finishing materials store in Tbilisi. The core of the range is bathroom plumbing (mixers, baths, washbasins, toilets, bidets, shower systems, built-in systems and drains) and aluminium radiators. Tiles and porcelain stoneware are also sold.',
        'The catalogue includes the brands DeRicci, Grassi, GSI, Radiatori2000 and Maxlor. The store is on David Agmashenebeli Alley, 68 (shop N204) and is open daily from 11:00 to 19:00; the website has a consultation section.',
      ],
    },
    directions: [
      { ka: 'სააბაზანოს სანტექნიკა', ru: 'Сантехника для ванной', en: 'Bathroom plumbing' },
      { ka: 'შემრევები და ონკანები', ru: 'Смесители и краны', en: 'Mixers and taps' },
      { ka: 'ჩასაშენებელი სისტემები და დუშები', ru: 'Встраиваемые системы и души', en: 'Built-in systems and showers' },
      { ka: 'ალუმინის რადიატორები', ru: 'Алюминиевые радиаторы', en: 'Aluminium radiators' },
      { ka: 'ფილა და კერამოგრანიტი', ru: 'Плитка и керамогранит', en: 'Tiles and porcelain stoneware' },
    ],
    goods: [],
    videos: [
      { url: 'https://www.facebook.com/reel/1470917984544768/', ka: 'იტალიური ფილები', ru: 'Итальянская плитка', en: 'Italian tiles' },
    ],
  },

  // Kasta: kasta.ge («О нас», «Продукция», «Контакты»), facebook.com/KastaFurnitureMaterials, разобрано 2026-12-16.
  kasta: {
    facebook: 'https://www.facebook.com/KastaFurnitureMaterials',
    messenger: 'https://m.me/KastaFurnitureMaterials',
    address: { ka: 'ერისთავის ქ. 1, თბილისი', ru: 'ул. Эристави, 1, Тбилиси', en: '1 Eristavi St, Tbilisi' },
    streetAddress: '1 Eristavi St',
    label: { ka: 'ფილები ავეჯისა და რემონტისთვის', ru: 'плиты для мебели и ремонта', en: 'boards for furniture and renovation' },
    lead: {
      ka: 'ავეჯისა და რემონტის მასალები თბილისში: ბურბუშელოვანი ფილა, MDF, OSB, ფანერა, HPL, სამზარეულოს ზედაპირები და კედლის პანელები. Kronospan.',
      ru: 'Плитные материалы для мебели и ремонта в Тбилиси: ДСП, МДФ, ОСП, фанера, HPL, столешницы, кромка и стеновые панели. Бренд Kronospan.',
      en: 'Board materials for furniture and renovation in Tbilisi: chipboard, MDF, OSB, plywood, HPL, worktops, edging and wall panels. Kronospan.',
    },
    priceNote: {
      ka: 'ფასს კომპანია მოთხოვნისას ასახელებს.',
      ru: 'Цену компания называет по запросу.',
      en: 'The company quotes the price on request.',
    },
    about: {
      ka: [
        'კომპანია კასტა თბილისში ავეჯის წარმოებისა და მშენებლობისთვის ფილოვან მასალებს ამარაგებს. ავეჯის მიმართულება: ლამინირებული ბურბუშელოვანი და მერქან-ბოჭკოვანი ფილა (MDF), ლაკირებული MDF Avant-Gard, სამზარეულოს ზედაპირები (მათ შორის Slim Line და კუნძულის), წიბო. სამშენებლო მიმართულება: ბურბუშელოვანი ფილა, MDF, OSB, ფანერა.',
        'ასორტიმენტში არის ასევე ფასადის მასალა HPL ექსტერიერისა და ინტერიერისთვის, ვინილის იატაკი, პლინტუსი და დეკორატიული წყალგაუმტარი კედლის ფილები. საიტზე წარმოდგენილია Kronodesign, Kronobuild და Kronoart-ის ხაზები; Facebook-ის ვიდეოში კომპანია Kronospan-ის კედლის პანელებს აჩვენებს. მისამართი: ერისთავის ქუჩა 1.',
      ],
      ru: [
        'Компания Kasta поставляет в Тбилиси плитные материалы для мебельного производства и строительства. Мебельное направление: ламинированные ДСП и МДФ, лакированный МДФ Avant-Gard, кухонные столешницы (в том числе Slim Line и островные), кромка. Строительное: ДСП, МДФ, ОСП, фанера.',
        'В ассортименте также фасадный материал HPL для экстерьера и интерьера, виниловые полы, плинтус и декоративные водонепроницаемые стеновые панели. На сайте представлены линейки Kronodesign, Kronobuild и Kronoart; в ролике на Facebook компания показывает стеновые панели Kronospan. Адрес: улица Эристави, 1.',
      ],
      en: [
        'Kasta supplies board materials in Tbilisi for furniture making and construction. Furniture range: laminated chipboard and MDF, lacquered MDF Avant-Gard, kitchen worktops (including Slim Line and island ones) and edging. Construction range: chipboard, MDF, OSB, plywood.',
        'The range also includes HPL facade material for exteriors and interiors, vinyl flooring, skirting and decorative waterproof wall panels. The website shows the Kronodesign, Kronobuild and Kronoart lines; in its Facebook video the company presents Kronospan wall panels. Address: 1 Eristavi Street.',
      ],
    },
    directions: [
      { ka: 'ლამინირებული ბურბუშელოვანი ფილა და MDF', ru: 'Ламинированные ДСП и МДФ', en: 'Laminated chipboard and MDF' },
      { ka: 'ლაკირებული MDF Avant-Gard', ru: 'Лакированный МДФ Avant-Gard', en: 'Lacquered MDF Avant-Gard' },
      { ka: 'სამზარეულოს ზედაპირები და წიბო', ru: 'Кухонные столешницы и кромка', en: 'Kitchen worktops and edging' },
      { ka: 'OSB და ფანერა', ru: 'ОСП и фанера', en: 'OSB and plywood' },
      { ka: 'HPL ფასადისთვის', ru: 'HPL для фасадов', en: 'HPL for facades' },
      { ka: 'ვინილის იატაკი და პლინტუსი', ru: 'Виниловые полы и плинтус', en: 'Vinyl flooring and skirting' },
      { ka: 'დეკორატიული წყალგაუმტარი კედლის ფილები', ru: 'Декоративные водонепроницаемые стеновые панели', en: 'Decorative waterproof wall panels' },
    ],
    goods: [],
    videos: [
      { url: 'https://www.facebook.com/reel/2215988275828158/', ka: 'Kronospan-ის კედლის პანელები', ru: 'Стеновые панели Kronospan', en: 'Kronospan wall panels' },
    ],
  },

  // Ecowood: ecowood.ge («О нас», «Контакты»), facebook.com/ecowood.ge (ссылка с сайта), разобрано 2026-12-16. Карточка и логотип уже были.
  ecowood: {
    facebook: 'https://www.facebook.com/ecowood.ge',
    messenger: 'https://m.me/ecowood.ge',
    address: { ka: 'წყალსადენის ქ. 21, თბილისი', ru: 'ул. Цкалсаденис, 21, Тбилиси', en: '21 Tskalsadenis St, Tbilisi' },
    streetAddress: '21 Tskalsadenis St',
    label: { ka: 'ხის მასალები და ლაქ-საღებავი', ru: 'дерево, фасады, полы, лаки', en: 'timber, facades, floors, finishes' },
    lead: {
      ka: 'ხისა და ხის მასალების იმპორტიორი თბილისში: ფასადის და კედლის პანელი, იატაკი, ფიცარი, კარები, საუნა, ლაქ-საღებავი. გვაქვს მიტანა.',
      ru: 'Импортёр дерева и материалов из дерева в Тбилиси: фасадные и стеновые панели, полы, доски, двери, сауна, лаки и масла. Есть доставка.',
      en: 'Importer of timber and wood materials in Tbilisi: facade and wall panels, flooring, boards, doors, sauna, varnishes and oils. Delivery is available.',
    },
    priceNote: {
      ka: 'ფასს კომპანია მოთხოვნისას ასახელებს.',
      ru: 'Цену компания называет по запросу.',
      en: 'The company quotes the price on request.',
    },
    about: {
      ka: [
        'Ecowood — კომპანიის თქმით, საქართველოში ეკოლოგიურად სუფთა ხის სარემონტო და სამშენებლო მასალების და ხის დასამუშავებელი ლაქ-საღებავების ერთ-ერთი უმსხვილესი იმპორტიორია; ყიდულობს პირდაპირ მწარმოებლებისგან ექსკლუზიური უფლებით. ასორტიმენტი: ფასადის მასალები, კედლისა და ჭერის პანელი, იატაკის მასალა, დამუშავებული და დახერხილი ფიცარი, კიბის ელემენტები, ხის კარები, საუნის მასალები, თერმო ხე, ლაქები, ზეთები და ანტისეპტიკები.',
        'მასალები მზადდება ლარიქსის, ფიჭვის, ნაძვის, მუხისა და ტროპიკული ჯიშებისგან. მისამართი: წყალსადენის ქუჩა 21, ყოველდღე 10:00-დან 18:00-მდე. საიტზე აღწერილია მიტანისა და გადახდის სერვისები.',
      ],
      ru: [
        'Ecowood — по словам компании, один из крупнейших в Грузии импортёров экологически чистых деревянных материалов для ремонта и строительства и лаков и красок для дерева; закупает напрямую у производителей по эксклюзивным правам. Ассортимент: фасадные материалы, стеновые и потолочные панели, напольные материалы, обработанная и обрезная доска, элементы лестниц, деревянные двери, материалы для сауны, термодерево, лаки, масла и антисептики.',
        'Материалы из лиственницы, сосны, ели, дуба и тропических пород. Адрес: улица Цкалсаденис, 21, открыто ежедневно с 10:00 до 18:00. На сайте описаны услуги доставки и оплаты.',
      ],
      en: [
        'Ecowood says it is one of the largest importers in Georgia of eco-friendly wood materials for renovation and construction and of wood coatings, buying directly from manufacturers under exclusive rights. Range: facade materials, wall and ceiling panels, flooring, planed and sawn boards, stair parts, wooden doors, sauna materials, thermo-wood, varnishes, oils and antiseptics.',
        'Materials are made of larch, pine, spruce, oak and tropical species. Address: 21 Tskalsadenis Street, open daily from 10:00 to 18:00. The website describes delivery and payment services.',
      ],
    },
    directions: [
      { ka: 'ფასადის მასალები', ru: 'Фасадные материалы', en: 'Facade materials' },
      { ka: 'კედლისა და ჭერის პანელი', ru: 'Стеновые и потолочные панели', en: 'Wall and ceiling panels' },
      { ka: 'იატაკის მასალა', ru: 'Напольные материалы', en: 'Flooring materials' },
      { ka: 'დამუშავებული და დახერხილი ფიცარი', ru: 'Обработанная и обрезная доска', en: 'Planed and sawn boards' },
      { ka: 'ხის კარები და კიბის ელემენტები', ru: 'Деревянные двери и элементы лестниц', en: 'Wooden doors and stair parts' },
      { ka: 'საუნის მასალები და თერმო ხე', ru: 'Материалы для сауны и термодерево', en: 'Sauna materials and thermo-wood' },
      { ka: 'ლაქები, ზეთები, ანტისეპტიკები', ru: 'Лаки, масла, антисептики', en: 'Varnishes, oils, antiseptics' },
    ],
    goods: [],
    videos: [
      { url: 'https://www.facebook.com/reel/1725180042479327/', ka: 'საახალწლო ფასდაკლებები', ru: 'Новогодние скидки', en: 'New Year discounts' },
    ],
  },

  // Speckomforti: speckomforti.ge (главная, «О нас», «Контакты»), рилс со страницы Facebook, разобрано 2026-12-16.
  speckomforti: {
    address: { ka: 'ა. ბელიაშვილის ქ. 197, თბილისი', ru: 'ул. А. Беляшвили, 197, Тбилиси', en: '197 A. Beliashvili St, Tbilisi' },
    streetAddress: '197 A. Beliashvili St',
    label: { ka: 'ბლოკი, ქვაფენილი, ბორდიური', ru: 'блоки, брусчатка, бордюры', en: 'blocks, paving, kerbs' },
    lead: {
      ka: 'ვიბროპრესული სამშენებლო ნაკეთობების საწარმო თბილისში: ქვაფენილი, ბორდიური, ბეტონისა და პემზის ბლოკი. მოპირკეთება და ტრანსპორტირება.',
      ru: 'Производитель вибропрессованных стройматериалов в Тбилиси: брусчатка, бордюры, бетонные и пемзовые блоки. Облицовка и доставка.',
      en: 'Maker of vibro-pressed building products in Tbilisi: paving, kerbs, concrete and pumice blocks. Facing works and transport are offered.',
    },
    priceNote: {
      ka: 'ფასს კომპანია მოთხოვნისას ასახელებს.',
      ru: 'Цену компания называет по запросу.',
      en: 'The company quotes the price on request.',
    },
    about: {
      ka: [
        'სპეცკომფორტი — სამშენებლო ვიბროპრესული ნაკეთობების საწარმოა თბილისში. კომპანია, თავისი სიტყვით, მომხმარებლებს ევროპული სტანდარტით ნაწარმ ვიბროპრესულ პროდუქციას სთავაზობს: ქვაფენილს, ბორდიურს, ფასადისა და სვეტის ბლოკს ქუდებით, ბეტონისა და პემზის ბლოკს.',
        'პროდუქციის გარდა არის სერვისები: მოპირკეთების სამუშაოები და ტრანსპორტირება. საიტზე არის ლაბორატორიის, ფილების მოვლისა და ობიექტების ფოტოგალერეის განყოფილებები. მისამართი: ა. ბელიაშვილის ქუჩა 197.',
      ],
      ru: [
        'Спецкомфорт — предприятие по производству строительных вибропрессованных изделий в Тбилиси. Компания, по её словам, предлагает продукцию европейского стандарта: брусчатку, бордюры, фасадный и столбовый блок с колпаками, бетонный и пемзовый блок.',
        'Кроме продукции, есть услуги: облицовочные работы и транспортировка. На сайте есть разделы о лаборатории, об уходе за плиткой и фотогалерея объектов. Адрес: улица А. Беляшвили, 197.',
      ],
      en: [
        'Speckomforti is a manufacturer of vibro-pressed building products in Tbilisi. The company says it offers products made to a European standard: paving, kerbs, facade and column blocks with caps, concrete and pumice blocks.',
        'Besides products it offers services: facing works and transport. The website has sections on its laboratory, tile care and a photo gallery of projects. Address: 197 A. Beliashvili Street.',
      ],
    },
    directions: [
      { ka: 'ქვაფენილი', ru: 'Брусчатка', en: 'Paving stones' },
      { ka: 'ბორდიური', ru: 'Бордюры', en: 'Kerbs' },
      { ka: 'ფასადის და სვეტის ბლოკი, ქუდები', ru: 'Фасадный и столбовый блок, колпаки', en: 'Facade and column blocks, caps' },
      { ka: 'ბეტონის ბლოკი', ru: 'Бетонный блок', en: 'Concrete block' },
      { ka: 'პემზის ბლოკი', ru: 'Пемзовый блок', en: 'Pumice block' },
      { ka: 'მოპირკეთების სამუშაოები', ru: 'Облицовочные работы', en: 'Facing works' },
      { ka: 'ტრანსპორტირება', ru: 'Транспортировка', en: 'Transport' },
    ],
    goods: [],
    videos: [], // ролик 1536729771611132 (упаковка блока без поддона): Facebook не отдаёт кадр, плеер не открывается без входа
  },

  // AMTile: amtile.ge («О нас», «Контакты»), facebook.com/amtile.ge (ссылка с сайта), разобрано 2026-12-16. Карточка уже была.
  amtile: {
    facebook: 'https://www.facebook.com/amtile.ge',
    messenger: 'https://m.me/amtile.ge',
    address: { ka: 'ქართულ-ამერიკული მეგობრობის გამზ. 7, თბილისი', ru: 'пр. Грузино-американской дружбы, 7, Тбилиси', en: '7 Georgian-American Friendship Ave, Tbilisi' },
    streetAddress: '7 Georgian-American Friendship Ave',
    label: { ka: 'კერამიკული ფილა და კერამოგრანიტი', ru: 'плитка и керамогранит', en: 'ceramic and porcelain tiles' },
    lead: {
      ka: 'კერამიკული ფილისა და კერამოგრანიტის იმპორტიორი თბილისში: იატაკის, კედლისა და კიბის ფილა; საცალო და საბითუმო, ორი მაღაზია.',
      ru: 'Импортёр керамической плитки и керамогранита в Тбилиси: напольная, настенная и для ступеней; розница и опт, два магазина.',
      en: 'Importer of ceramic and porcelain tiles in Tbilisi: floor, wall and stair tiles, retail and wholesale, two shops.',
    },
    priceNote: {
      ka: 'ფასს კომპანია მოთხოვნისას ასახელებს.',
      ru: 'Цену компания называет по запросу.',
      en: 'The company quotes the price on request.',
    },
    about: {
      ka: [
        'AMTile — საკუთარი აღწერით, საქართველოში ფილის წამყვანი მომწოდებელია. კერამიკასა და კერამოგრანიტს ირანიდან, თურქეთიდან, ინდოეთიდან და ჩინეთიდან შემოაქვს და მთელ ქვეყანაში ავრცელებს.',
        'მუშაობს საბითუმო მიწოდება მაღაზიებისა და მშენებლებისთვის და ორი AMTile-ის მაღაზია კერძო მყიდველებისთვის. იატაკის ფილა იყიდება ფორმატებით 30×30, 60×60, 60×120, 80×80 და სხვა, კედლის ფილა — 20×60-დან 30×90-მდე; არის კიბის ფილა, სიახლეებისა და ფასდაკლების განყოფილება და რაოდენობის კალკულატორი საიტზე. საწყობი ქართულ-ამერიკული მეგობრობის გამზირზეა, 7.',
      ],
      ru: [
        'AMTile по собственному описанию — один из ведущих поставщиков плитки в Грузии. Керамику и керамогранит завозят из Ирана, Турции, Индии и Китая и распространяют по всей стране.',
        'Работают оптовые поставки для магазинов и подрядчиков и два магазина AMTile для частных покупателей. Напольная плитка продаётся в форматах 30×30, 60×60, 60×120, 80×80 и других, настенная — от 20×60 до 30×90; есть плитка для ступеней, разделы новинок и скидок и калькулятор количества на сайте. Склад находится на проспекте Грузино-американской дружбы, 7.',
      ],
      en: [
        'By its own description AMTile is a leading tile supplier in Georgia. It imports ceramic and porcelain tiles from Iran, Turkey, India and China and distributes them across the country.',
        'It runs wholesale supply for shops and contractors and two AMTile shops for private buyers. Floor tiles come in formats such as 30×30, 60×60, 60×120 and 80×80, wall tiles from 20×60 to 30×90; there are stair tiles, new-arrival and discount sections and a quantity calculator on the website. The warehouse is on Georgian-American Friendship Avenue, 7.',
      ],
    },
    directions: [
      { ka: 'იატაკის ფილა', ru: 'Напольная плитка', en: 'Floor tiles' },
      { ka: 'კედლის ფილა', ru: 'Настенная плитка', en: 'Wall tiles' },
      { ka: 'კიბის ფილა', ru: 'Плитка для ступеней', en: 'Stair tiles' },
      { ka: 'საბითუმო მიწოდება', ru: 'Оптовые поставки', en: 'Wholesale supply' },
      { ka: 'რაოდენობის კალკულატორი საიტზე', ru: 'Калькулятор количества на сайте', en: 'Quantity calculator on the website' },
    ],
    goods: [],
    videos: [],
  },

  // Build Box: buildbox.ge («О нас», «Контакты»), facebook.com/buildbox.ge (имя страницы из ссылки на пост), разобрано 2026-12-16.
  buildbox: {
    facebook: 'https://www.facebook.com/buildbox.ge',
    messenger: 'https://m.me/buildbox.ge',
    address: { ka: 'ა. ბელიაშვილის ქ. 145გ, თბილისი', ru: 'ул. А. Беляшвили, 145г, Тбилиси', en: '145g A. Beliashvili St, Tbilisi' },
    streetAddress: '145g A. Beliashvili St',
    label: { ka: 'სამშენებლო მასალები და სამუშაოები', ru: 'стройматериалы и работы', en: 'building materials and works' },
    lead: {
      ka: 'მრავალპროფილური სამშენებლო კომპანია თბილისში: სამშენებლო მასალები, საინჟინრო სისტემები და სამუშაოები. ალუმინის პროფილები ფასადებისთვის.',
      ru: 'Многопрофильная строительная компания в Тбилиси: стройматериалы, инженерные системы и строительные работы. Алюминиевые профили для фасадов.',
      en: 'Multi-profile construction company in Tbilisi: building materials, engineering systems and construction works. Aluminium profiles for facades.',
    },
    priceNote: {
      ka: 'ფასს კომპანია მოთხოვნისას ასახელებს.',
      ru: 'Цену компания называет по запросу.',
      en: 'The company quotes the price on request.',
    },
    about: {
      ka: [
        'Build Box — მრავალპროფილური კომპანიაა სამშენებლო სფეროში. ის ამარაგებს სამშენებლო მასალებს და ასრულებს საინჟინრო და სამშენებლო სამუშაოებს სხვადასხვა ობიექტზე. კომპანიის მიზანი, მისივე სიტყვით, საიმედო პარტნიორობაა: ხარისხიანი მასალები, პროფესიონალური შესრულება და გამჭვირვალე თანამშრომლობა.',
        'Facebook-ზე კომპანია მასალების შეთავაზებებს აქვეყნებს: მაგალითად, T და L ალუმინის პროფილები ვენტილირებადი ფასადებისთვის (შენადნობი 6063-T6, სისქე 1,8 მმ, სიგრძე 6 მ) საქართველოში მიწოდებით; ფასს მოთხოვნისას ასახელებს. მისამართი: ა. ბელიაშვილის ქუჩა 145გ.',
      ],
      ru: [
        'Build Box — многопрофильная компания в строительной сфере. Она поставляет строительные материалы и выполняет инженерные и строительные работы на разных объектах. Цель компании, по её словам, — быть надёжным партнёром: качественные материалы, профессиональное исполнение и прозрачное сотрудничество.',
        'В Facebook компания публикует предложения по материалам: например, T- и L-образные алюминиевые профили для вентилируемых фасадов (сплав 6063-T6, толщина 1,8 мм, длина 6 м) с доставкой по Грузии; цену называет по запросу. Адрес: улица А. Беляшвили, 145г.',
      ],
      en: [
        'Build Box is a multi-profile company in the construction field. It supplies building materials and carries out engineering and construction works on different projects. The company says its aim is to be a reliable partner: quality materials, professional work and transparent cooperation.',
        'On Facebook the company posts material offers: for example T and L aluminium profiles for ventilated facades (alloy 6063-T6, 1.8 mm thick, 6 m long) with delivery across Georgia; the price is quoted on request. Address: 145g A. Beliashvili Street.',
      ],
    },
    directions: [
      { ka: 'სამშენებლო მასალები', ru: 'Строительные материалы', en: 'Building materials' },
      { ka: 'ალუმინის პროფილები ვენტილირებადი ფასადებისთვის', ru: 'Алюминиевые профили для вентилируемых фасадов', en: 'Aluminium profiles for ventilated facades' },
      { ka: 'საინჟინრო სისტემები', ru: 'Инженерные системы', en: 'Engineering systems' },
      { ka: 'სამშენებლო სამუშაოები', ru: 'Строительные работы', en: 'Construction works' },
      { ka: 'მიწოდება საქართველოში', ru: 'Доставка по Грузии', en: 'Delivery across Georgia' },
    ],
    goods: [],
    videos: [],
  },
};

const LANGS = ['ka', 'ru', 'en'];
const REEL_RE = /^https:\/\/www\.facebook\.com\/(reel\/\d+|[A-Za-z0-9.]+\/videos\/\d+)\/?$/;
const FB_RE = /^https:\/\/(www\.facebook\.com|m\.me)\/[A-Za-z0-9.?=_-]+$/;
// Официальный плеер Facebook для видео и рилсов.
const RATIOS = require('./video-ratios');
// Кадры-превью роликов (scripts/fetch-reel-thumbs.js кладёт их в public/img/reels/<номер>.jpg); нет файла — плитка без картинки.
const THUMBS = new Set((() => { try { return require('fs').readdirSync(require('path').join(__dirname, '../../public/img/reels')); } catch (e) { return []; } })());
const reelId = url => (String(url).match(/(?:reel|videos)\/(\d+)/) || [])[1];
// Имя файла — номер ролика в 36-ричной записи: длинный десятичный номер в адресе похож на телефон, и главная «светила» бы номерами.
const thumbName = id => 'r' + BigInt(id).toString(36) + '.jpg';
const reelThumb = url => { const id = reelId(url); return id && THUMBS.has(thumbName(id)) ? '/img/reels/' + thumbName(id) : ''; };
const reelRatio = url => RATIOS[(String(url).match(/(?:reel|videos)\/(\d+)/) || [])[1]] || 0.5625;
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
    goods: (p.goods || []).map(code => GOODS[code] && GOODS[code][lang]).filter(Boolean),
    plain: !!p.plain,
    videos: (p.videos || []).filter(v => REEL_RE.test(v.url)).map(v => ({ url: v.url, embed: embedSrc(v.url), ratio: reelRatio(v.url), thumb: reelThumb(v.url), title: v[lang] || '' })),
    address: (p.address && p.address[lang]) || '',
    label: (p.label && p.label[lang]) || '',
    lead: (p.lead && p.lead[lang]) || '',
    // Свой ответ о ценах (например, «цены на сайте компании»); нет — «прайс не публикует».
    priceNote: (p.priceNote && p.priceNote[lang]) || '',
    streetAddress: p.streetAddress || '',
    facebook: FB_RE.test(p.facebook || '') ? p.facebook : null,
    messenger: FB_RE.test(p.messenger || '') ? p.messenger : null,
  };
}

// Поля страницы, которые профиль заменяет: заголовок и описание для поиска, короткий ответ, вопросы-ответы, пометка.
// Без label/lead остаются общие из карточки.
function pageFields(profile, { name, checked, hasPrices, faq }) {
  // Текстовый профиль (plain): только «О компании» и направления на карточке; заголовок, описание, вопросы-ответы остаются общими.
  if (profile.plain) return {};
  const c = profile.copy, out = { unconfirmed: c.unconfirmed.replace('{date}', checked) };
  if (profile.label) out.title = c.title(name, profile.label);
  if (profile.lead) { out.metaDescription = profile.lead.slice(0, 160); out.summary = profile.lead; }
  // Есть цены — берём из общих вопросов ответ о ценах (он второй в listing-copy.faq), свой «прайса нет» не нужен.
  if (profile.directions.length) out.faq = [...c.faq({ name, directions: profile.directions, address: profile.address, messenger: profile.messenger, hasPrices, priceNote: profile.priceNote }),
    ...(hasPrices && faq[1] ? [faq[1]] : [])];
  if (profile.goods.length && out.faq) out.faq = [...out.faq, { q: c.goodsQ(name), a: profile.goods.join('; ') + '.' }];
  return out;
}

module.exports = { thumbName, PROFILES, COPY, profileOf, pageFields, embedSrc, REEL_RE, LANGS };
