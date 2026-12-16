// Новая главная (владелец 2026-12-04: «переработать с нуля… чтобы человек, зайдя, понимал, как решить вопрос с поиском
// мастера»). Порядок экрана: заголовок → популярное (кнопки сразу ищут в строке шапки) → два пути (найти и позвонить
// самому / заявка на переезд, грузчиков, мусор — по заявке сейчас подбираем только их) → шесть групп разделов вместо
// 38 плиток → цены → подключённые к xtender → как это работает → вопросы.
// Разделы — коды частных мастеров (config/khelosnebi.js); company — страницы каталога компаний (config/catalog-pages.js):
// у раздела мастеров рядом ссылка «компании N», магазины — своя группа. Грузинский текст вычитывает владелец.
const GROUPS = [
  { key: 'move', icon: 'fa-truck', codes: ['movers', 'junk', 'tow', 'lifts', 'cranes', 'machinery'] },
  { key: 'repair', icon: 'fa-paint-roller', codes: ['renovation', 'plaster', 'tiles', 'floors', 'drywall', 'demolition', 'builders', 'roofing', 'stairs', 'scaffold', 'rental', 'climbers'] },
  { key: 'home', icon: 'fa-screwdriver-wrench', codes: ['plumbing', 'electric', 'heating', 'aircon', 'handyman', 'windows', 'doors', 'locks', 'glass', 'welding'] },
  { key: 'furniture', icon: 'fa-couch', codes: ['furniture', 'assembly', 'appliances'] },
  { key: 'cleaning', icon: 'fa-broom', codes: ['cleaning', 'drycleaning'] },
  { key: 'shops', icon: 'fa-store', codes: [] },
];
// Страница компаний того же вида, что раздел мастеров (одноимённые разделы — одна строка, без повторов).
const COMPANY_OF = { electric: 'eleqtrikosebi', plumbing: 'santeqnikosebi', heating: 'gatboba', floors: 'iataki', windows: 'kar-fanjara', doors: 'kar-fanjara', renovation: 'saremonto-kompaniebi', aircon: 'ventilacia' };
const SHOPS = ['samsheneblo-masalebi', 'saghebavebi', 'eleqtrosaqoneli', 'khelsatskoebi', 'litoni', 'santeqnika-maghazia', 'kafel-metlakhi', 'avejis-maghazia', 'saxlis-nivtebi', 'sabutovo-teqnika'];
// Популярное: что люди ищут чаще всего; кнопка вписывает слово в строку поиска и сразу показывает людей с телефонами.
// Срочно (владелец 2026-12-08, макет home-demand): то, что нужно «сейчас» — под значками. Показываем только открытые разделы
// (есть мастера или компании); числа те же, что в списках.
const URGENT = ['locks', 'tow', 'plumbing', 'electric', 'heating', 'lifts'];
const POPULAR = ['movers', 'van', 'junk', 'plumbing', 'electric', 'handyman', 'cleaning', 'aircon'];
const POPULAR_ICONS = { movers: 'fa-people-carry-box', van: 'fa-truck', junk: 'fa-trash-can', plumbing: 'fa-faucet-drip', electric: 'fa-plug', handyman: 'fa-screwdriver-wrench', cleaning: 'fa-broom', aircon: 'fa-fan' };
// Большие карточки разделов под поиском, как «Поручите дела специалистам» у Яндекс Исполнителей (Артур 05.12): разделы
// мастеров по порядку, показываем открытые (от 3 мастеров), до восьми; значок — свой (картинок Яндекса не берём).
const CARDS = [['movers', 'fa-truck-ramp-box'], ['plumbing', 'fa-faucet-drip'], ['electric', 'fa-plug'], ['junk', 'fa-dumpster'],
  ['handyman', 'fa-screwdriver-wrench'], ['cleaning', 'fa-spray-can-sparkles'], ['aircon', 'fa-snowflake'], ['renovation', 'fa-paint-roller'],
  ['appliances', 'fa-blender'], ['furniture', 'fa-couch'], ['lifts', 'fa-truck-pickup'], ['tiles', 'fa-border-all']];

// Подсказки под строкой поиска на главной (владелец 2026-12-12: «как подсказки Гугла — чтобы человек понимал, что и как
// можно спросить»). Задачи — точные фразы из config/find-tasks.js (нажатие сразу открывает свой раздел), товары — слова
// страниц магазинов (config/catalog-pages.js, поле words). Порядок: две задачи, один товар — чтобы ряд был разным.
const TASK_HINTS = ['Течёт кран', 'Повесить люстру', 'Установить кондиционер', 'Грузчики на час', 'Вывоз строительного мусора', 'Ремонт квартиры под ключ',
  'Положить плитку в ванной', 'Собрать шкаф', 'Уборка после ремонта', 'Натяжной потолок', 'Покрасить стены', 'Открыть дверь, потерял ключ', 'Эвакуатор',
  'Починить газовый котёл', 'Положить ламинат', 'Заменить окна', 'Мастер на час', 'Ремонт стиральной машины', 'Аренда строительных лесов', 'Экскаватор или бобкэт'];
const SHOP_HINTS = [['цемент', 'ცემენტი', 'cement'], ['краска', 'საღებავი', 'paint'], ['плитка', 'კაფელი', 'tiles'], ['смеситель', 'ონკანი', 'faucet'],
  ['ламинат', 'ლამინატი', 'laminate'], ['гипсокартон', 'თაბაშირმუყაო', 'drywall'], ['инструмент', 'ინსტრუმენტი', 'tools'], ['кабель', 'კაბელი', 'cable'],
  ['арматура', 'არმატურა', 'rebar'], ['мебель', 'ავეჯი', 'furniture']];
function hints(lang) {
  const tasks = require('./find-tasks'), i = { ru: 0, ka: 1, en: 2 }[lang] ?? 1, out = [];
  TASK_HINTS.forEach((ru, n) => {
    const t = tasks.find(x => x.ru === ru);
    if (t) out.push(t[lang] || t.ka);
    if (n % 2 === 1 && SHOP_HINTS[(n - 1) / 2]) out.push(SHOP_HINTS[(n - 1) / 2][i]);
  });
  return out;
}

const word = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && !(b >= 12 && b <= 14) ? few : many; };
const COPY = {
  ka: {
    h1: 'იპოვეთ საქართველოში ხელოსნები და სამშენებლო მაღაზიები',
    lead: n => `სწრაფად, მარტივად და მოხერხებულად. ${n}+ ხელოსანი და კომპანია — დაურეკეთ თავად.`,
    askLine: ['გჭირდებათ გადაზიდვა, მტვირთავები ან ნაგვის გატანა?', 'დატოვეთ განაცხადი'],
    popular: 'ხშირად ეძებენ',
    urgent: 'სასწრაფოდ', firmsShort: 'კომპ.',
    banner: ['გადაზიდვა და მტვირთავები — განაცხადით', 'აღწერეთ ერთხელ — შემსრულებლები თავად დაგირეკავენ ფასით', 'განაცხადის დატოვება'],
    masters: n => `${n} ხელოსანი`, catalog: 'ხელოსნების კატალოგი თბილისში',
    chips: { movers: 'მტვირთავები', van: 'გადაზიდვა', junk: 'ნარჩენების გატანა', plumbing: 'სანტექნიკოსი', electric: 'ელექტრიკოსი', handyman: 'ხელოსანი', cleaning: 'დასუფთავება', aircon: 'კონდიციონერი' },
    door1: ['იპოვეთ და დაურეკეთ თავად', 'ყველა კატეგორია: ხელოსნები, კომპანიები, მაღაზიები'],
    door2: ['გადაზიდვა, მტვირთავები, ნარჩენები — განაცხადით', 'აღწერეთ ერთხელ — შემსრულებლები თავად დაგირეკავენ ფასით'],
    groupsTitle: 'ყველა კატეგორია',
    groups: { move: 'გადაზიდვა და ტვირთი', repair: 'ბინის რემონტი', home: 'ხელოსანი სახლში', furniture: 'ავეჯი და ტექნიკა', cleaning: 'დასუფთავება', shops: 'მაღაზიები და მასალები' },
    doors: { title: 'რა გჭირდებათ?', order: ['სამუშაოს შეკვეთა', 'გადაზიდვა, მტვირთავები, ნაგვის გატანა — ერთი განაცხადი'], find: ['ხელოსნის ან კომპანიის პოვნა', 'სანტექნიკი, ელექტრიკოსი, რემონტი'], buy: ['პროდუქციის ან მასალის ყიდვა', 'მაღაზიები და მწარმოებლები'] },
    feedAll: 'ყველა', feedMore: 'მეტის ნახვა', faqFor: ['დამკვეთს', 'ხელოსანს ან კომპანიას'], offers: 'შეთავაზებები კატეგორიების მიხედვით', offersSub: 'დააჭირეთ ვიდეოს — გაიხსნება რილსი, საიდანაც კომპანიის გვერდზე გადახვალთ', offersMore: 'კიდევ', reelVideos: 'ვიდეო', reelPrev: 'წინა ვიდეო', reelNext: 'შემდეგი ვიდეო', reelOf: ' / ', reelSwipe: 'გადაფურცლეთ ზემოთ — შემდეგი ვიდეო',
    stories: 'ახალი კომპანიები', storiesAll: 'ყველა', storyPage: 'კომპანიის გვერდი', close: 'დახურვა', companies: 'კომპანიები',
    v3: { h1: 'რა უნდა გააკეთოთ თბილისში?', tiles: [['გადაზიდვა და ტვირთი', 'განაცხადით: მტვირთავები, გადაზიდვა, ნაგვის გატანა'], ['ხელოსანი სახლში', 'სანტექნიკოსი, ელექტრიკოსი, რემონტი — დარეკეთ თავად'], ['საქონელი და მასალები', 'კომპანიები და მაღაზიები — უყურეთ ვიდეოებს']],
      show: 'უყურეთ, რას აკეთებენ კომპანიები', howTitle: 'როგორ მუშაობს', how: ['აღწერეთ ამოცანა', 'შემსრულებლები თავად დაგირეკავენ და ფასს გეტყვიან', 'ნომერი იხსნება ღილაკზე დაჭერით'], peopleTitle: 'უკვე xtender-ზე', open: 'გახსნა', allCats: 'ყველა კატეგორია', allFirms: 'ყველა კომპანია კატეგორიების მიხედვით', aboutSummary: 'xtender.ge-ს შესახებ' },
    prices: 'რა ღირს',
    pricesText: 'რეალური განაცხადების მიხედვით',
    people: 'დარეგისტრირდნენ xtender-ზე',
    peopleText: 'თავად დარეგისტრირდნენ და მართავენ თავის ბარათს',
    all: 'ყველა',
    call: 'დარეკვა', card: 'ბარათი',
    aboutTitle: 'რა არის xtender.ge',
    about: 'xtender.ge — თბილისის ხელოსნებისა და კომპანიების კატალოგი: კატეგორიები, ტელეფონები და ფასები. ხელოსანს პირდაპირ ურეკავთ, ნომერი ღილაკით იხსნება. გადაზიდვა, მტვირთავები და ნარჩენების გატანა შეგიძლიათ განაცხადით შეუკვეთოთ — შემსრულებლები თავად დაასახელებენ ფასს. საიტი ქართულ, რუსულ და ინგლისურ ენებზეა.',
    how: 'როგორ მუშაობს',
    steps: ['იპოვეთ ხელოსანი ძიების ველში ან კატეგორიებში.', 'დააჭირეთ „დარეკვა“ — ნომერი გაიხსნება.', 'გადაზიდვა, მტვირთავები, ნარჩენები — შეგიძლიათ განაცხადით: შემსრულებლები თავად დაგირეკავენ ფასით.'],
    faq: 'ხშირი კითხვები',
    links: 'სერვისების გვერდები',
    join: 'ხელოსანი ან კომპანია ხართ? დაემატეთ უფასოდ',
    nav: { search: 'ძიება', groups: 'კატეგორიები', request: 'განაცხადი' },
  },
  ru: {
    h1: 'Поможем найти в Грузии мастеров и строительные магазины',
    lead: n => `Быстро, просто и удобно. ${n}+ мастеров и компаний — звоните сами.`,
    askLine: ['Нужен переезд, грузчики или вывоз мусора?', 'Оставьте заявку'],
    popular: 'Часто ищут',
    urgent: 'Срочно', firmsShort: 'комп.',
    banner: ['Переезд и грузчики — заявкой', 'Опишите один раз — исполнители сами позвонят и назовут цену', 'Оставить заявку'],
    masters: n => `${n} ${word(n, 'мастер', 'мастера', 'мастеров')}`, catalog: 'Каталог мастеров в Тбилиси',
    chips: { movers: 'Грузчики', van: 'Переезд', junk: 'Вывоз мусора', plumbing: 'Сантехник', electric: 'Электрик', handyman: 'Мастер на час', cleaning: 'Уборка', aircon: 'Кондиционер' },
    door1: ['Найти и позвонить самому', 'Все разделы: мастера, компании, магазины'],
    door2: ['Переезд, грузчики, мусор — заявкой', 'Опишите один раз — исполнители сами позвонят и назовут цену'],
    groupsTitle: 'Все разделы',
    groups: { move: 'Переезд и грузы', repair: 'Ремонт квартиры', home: 'Мастер по дому', furniture: 'Мебель и техника', cleaning: 'Уборка и химчистка', shops: 'Магазины и материалы' },
    doors: { title: 'Что вам нужно?', order: ['Заказать работу', 'Переезд, грузчики, вывоз мусора — одна заявка'], find: ['Найти мастера или компанию', 'Сантехник, электрик, ремонт'], buy: ['Купить товар или материал', 'Магазины и производители'] },
    feedAll: 'Все', feedMore: 'Показать ещё', faqFor: ['Заказчику', 'Мастеру или компании'], offers: 'Предложения по категориям', offersSub: 'Нажмите на видео — откроется рилс, из него можно перейти на страницу компании', offersMore: 'ещё', reelVideos: 'видео', reelPrev: 'Предыдущее видео', reelNext: 'Следующее видео', reelOf: ' из ', reelSwipe: 'Листайте вверх — следующий ролик',
    stories: 'Новые компании', storiesAll: 'Все', storyPage: 'Страница компании', close: 'Закрыть', companies: 'компании',
    v3: { h1: 'Что нужно сделать в Тбилиси?', tiles: [['Переезд и грузы', 'Заявкой: грузчики, переезд, вывоз мусора'], ['Мастера на дом', 'Сантехник, электрик, ремонт — звоните сами'], ['Товары и материалы', 'Компании и магазины — смотрите видео']],
      show: 'Смотрите, что делают компании', howTitle: 'Как это работает', how: ['Опишите задачу', 'Исполнители сами позвонят и назовут цену', 'Номер открывается по кнопке'], peopleTitle: 'Уже на xtender', open: 'Открыть', allCats: 'Все категории', allFirms: 'Все компании по категориям', aboutSummary: 'О сервисе xtender.ge' },
    prices: 'Сколько стоит',
    pricesText: 'По реальным заявкам',
    people: 'Зарегистрированы на xtender',
    peopleText: 'Зарегистрировались сами и ведут свою карточку',
    all: 'Все',
    call: 'Позвонить', card: 'Карточка',
    aboutTitle: 'Что такое xtender.ge',
    about: 'xtender.ge — каталог мастеров и компаний Тбилиси: разделы, телефоны и цены. Мастерам звоните напрямую, номер открывается по кнопке. Переезд, грузчиков и вывоз мусора можно заказать заявкой — исполнители сами назовут цену. Сайт на грузинском, русском и английском.',
    how: 'Как это работает',
    steps: ['Найдите мастера в строке поиска или в разделах.', 'Нажмите «Позвонить» — номер откроется.', 'Переезд, грузчики, мусор — можно заявкой: исполнители сами позвонят с ценой.'],
    faq: 'Частые вопросы',
    links: 'Страницы услуг',
    join: 'Вы мастер или компания? Добавьтесь бесплатно',
    nav: { search: 'Поиск', groups: 'Разделы', request: 'Заявка' },
  },
  en: {
    h1: 'We help you find tradespeople and building-supply shops in Georgia',
    lead: n => `Fast, simple and convenient. ${n}+ tradespeople and companies — call them directly.`,
    askLine: ['Need movers, moving or junk removal?', 'Post a request'],
    popular: 'Popular',
    urgent: 'Urgent', firmsShort: 'firms',
    banner: ['Moving and movers — by request', 'Describe it once — providers call you with a price', 'Post a request'],
    masters: n => `${n} ${n === 1 ? 'tradesperson' : 'tradespeople'}`, catalog: 'Tradespeople catalog in Tbilisi',
    chips: { movers: 'Movers', van: 'Moving', junk: 'Junk removal', plumbing: 'Plumber', electric: 'Electrician', handyman: 'Handyman', cleaning: 'Cleaning', aircon: 'Air conditioning' },
    door1: ['Find and call yourself', 'All categories: tradespeople, companies, shops'],
    door2: ['Moving, movers, junk — by request', 'Describe it once — providers call you with a price'],
    groupsTitle: 'All categories',
    groups: { move: 'Moving and cargo', repair: 'Renovation', home: 'Home repairs', furniture: 'Furniture and appliances', cleaning: 'Cleaning', shops: 'Shops and materials' },
    doors: { title: 'What do you need?', order: ['Order a job', 'Moving, movers, junk removal: one request'], find: ['Find a tradesperson or company', 'Plumber, electrician, renovation'], buy: ['Buy goods or materials', 'Shops and manufacturers'] },
    feedAll: 'All', feedMore: 'Show more', faqFor: ['For customers', 'For tradespeople and companies'], offers: 'Offers by category', offersSub: 'Tap a video to open the reel, then go on to the company page', offersMore: 'more', reelVideos: 'videos', reelPrev: 'Previous video', reelNext: 'Next video', reelOf: ' of ', reelSwipe: 'Swipe up for the next video',
    stories: 'New companies', storiesAll: 'All', storyPage: 'Company page', close: 'Close', companies: 'companies',
    v3: { h1: 'What do you need done in Tbilisi?', tiles: [['Moving and freight', 'By request: movers, moving, rubbish removal'], ['Tradespeople at home', 'Plumber, electrician, renovation — call them yourself'], ['Goods and materials', 'Companies and shops — watch their videos']],
      show: 'See what the companies do', howTitle: 'How it works', how: ['Describe the job', 'Providers call you and name a price', 'The number opens with one tap'], peopleTitle: 'Already on xtender', open: 'Open', allCats: 'All categories', allFirms: 'All companies by category', aboutSummary: 'About xtender.ge' },
    prices: 'How much',
    pricesText: 'Based on real requests',
    people: 'Registered on xtender',
    peopleText: 'Signed up themselves and keep their profile',
    all: 'All',
    call: 'Call', card: 'Profile',
    aboutTitle: 'What is xtender.ge',
    about: 'xtender.ge is a catalog of tradespeople and companies in Tbilisi: categories, phone numbers and prices. Call tradespeople directly; the number opens with a tap. Moving, movers and junk removal can be ordered by request — providers name their own price. The site is in Georgian, Russian and English.',
    how: 'How it works',
    steps: ['Find a tradesperson in the search bar or in the categories.', 'Tap “Call” — the number opens.', 'Moving, movers, junk — you can post a request: providers call you with a price.'],
    faq: 'FAQ',
    links: 'Service pages',
    join: 'Are you a tradesperson or a company? Join for free',
    nav: { search: 'Search', groups: 'Categories', request: 'Request' },
  },
};
COPY.ru.count = n => `${n} ${word(n, 'исполнитель', 'исполнителя', 'исполнителей')}`;
COPY.ka.count = n => `${n} შემსრულებელი`;
COPY.en.count = n => `${n} ${n === 1 ? 'provider' : 'providers'}`;

module.exports = { hints, GROUPS, COMPANY_OF, SHOPS, URGENT, POPULAR, POPULAR_ICONS, CARDS, COPY };
