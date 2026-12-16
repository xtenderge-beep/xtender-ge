// Поиск «на два шага вперёд» (владелец 2026-12-10): человек пишет задачу («положить плитку в ванной») и видит не только
// тех, кто её сделает, но и что понадобится дальше — в том порядке, как это бывает в жизни (снять старое → купить материал →
// вывезти мусор → убрать). Задачу узнаёт ключевое слово (find-words.js) или, если не узнали, ИИ; шаги «что дальше» берутся
// ТОЛЬКО из этой таблицы — их можно прочитать и поправить глазами, ИИ их не придумывает. Шаг без исполнителей в базе на
// странице не показывается (services/journey.service.js). Грузинский текст вычитывает владелец.
//
// STEPS — шаги: code — раздел мастеров (config/khelosnebi.js) или shop — страница магазинов каталога (config/catalog-pages.js).
// JOURNEYS — по разделу, который человек назвал: что считать главным и какие шаги за ним идут (when — когда этот шаг).
// Шаг в журнале может быть строкой (ключ из STEPS) или { key, when, why } — с другим «когда» или пояснением.

const STEPS = {
  demolition: { code: 'demolition',
    ru: ['Снять старое', 'Старое покрытие или стены разбирают до начала работ.'],
    ka: ['ძველის მოხსნა', 'ძველ საფარს ან კედლებს სამუშაოს დაწყებამდე შლიან.'],
    en: ['Remove the old', 'Old finishes are taken off before the new work starts.'] },
  plaster: { code: 'plaster',
    ru: ['Выровнять стены', 'Ровная стена — основа для плитки и покраски.'],
    ka: ['კედლების გასწორება', 'გასწორებული კედელი ფილისა და ღებვის საფუძველია.'],
    en: ['Level the walls', 'A flat wall is the base for tiles and paint.'] },
  electric: { code: 'electric',
    ru: ['Электрик', 'Проводку и розетки делают до штукатурки и плитки.'],
    ka: ['ელექტრიკოსი', 'გაყვანილობა და როზეტები ლესვამდე და ფილამდე კეთდება.'],
    en: ['Electrician', 'Wiring and sockets go in before plaster and tiles.'] },
  plumbing: { code: 'plumbing',
    ru: ['Сантехник', 'Ванну, смеситель и трубы лучше менять до отделки.'],
    ka: ['სანტექნიკოსი', 'აბაზანა, ონკანი და მილები უმჯობესია მოპირკეთებამდე შეიცვალოს.'],
    en: ['Plumber', 'Bath, mixer and pipes are best changed before finishing.'] },
  tilesWork: { code: 'tiles',
    ru: ['Плиточные работы', 'Плитку кладут после выравнивания стен и сантехники.'],
    ka: ['კაფელის დაგება', 'კაფელს კედლების გასწორებისა და სანტექნიკის შემდეგ აგებენ.'],
    en: ['Tiling', 'Tiles go on after the walls are level and the plumbing is done.'] },
  floorsWork: { code: 'floors',
    ru: ['Полы', 'Пол кладут в конце, чтобы не испортить его пылью и инструментом.'],
    ka: ['იატაკი', 'იატაკს ბოლოს აგებენ, რომ მტვერმა და ინსტრუმენტმა არ დააზიანოს.'],
    en: ['Floors', 'Floors go last so dust and tools do not damage them.'] },
  drywallWork: { code: 'drywall',
    ru: ['Гипсокартон и потолки', 'Потолки и перегородки делают до чистовой отделки.'],
    ka: ['თაბაშირმუყაო და ჭერი', 'ჭერსა და ტიხრებს მოპირკეთებამდე აკეთებენ.'],
    en: ['Drywall and ceilings', 'Ceilings and partitions are done before the final finish.'] },
  tilesShop: { shop: 'kafel-metlakhi',
    ru: ['Купить плитку и клей', 'Плитку выбирают до начала работ: мастеру нужны размер и раскладка.'],
    ka: ['კაფელისა და წებოს ყიდვა', 'კაფელს სამუშაოს დაწყებამდე ირჩევენ: ოსტატს ზომა და განლაგება სჭირდება.'],
    en: ['Buy tiles and adhesive', 'Tiles are chosen before work starts: the tiler needs the size and layout.'] },
  materials: { shop: 'samsheneblo-masalebi',
    ru: ['Купить стройматериалы', 'Смеси, профили и крепёж проще купить сразу, чем бегать по ходу работ.'],
    ka: ['სამშენებლო მასალების ყიდვა', 'ნარევები, პროფილები და სამაგრები უმჯობესია წინასწარ იყიდოთ.'],
    en: ['Buy building materials', 'Mixes, profiles and fixings are easier to buy at once than during the work.'] },
  paintShop: { shop: 'saghebavebi',
    ru: ['Купить краску', 'Краску подбирают заранее — по цвету и по поверхности.'],
    ka: ['საღებავის ყიდვა', 'საღებავს წინასწარ ირჩევენ — ფერისა და ზედაპირის მიხედვით.'],
    en: ['Buy paint', 'Paint is chosen in advance, by colour and surface.'] },
  floorShop: { shop: 'iataki',
    ru: ['Купить покрытие для пола', 'Ламинат или паркет должен полежать в комнате перед укладкой.'],
    ka: ['იატაკის საფარის ყიდვა', 'ლამინატი ან პარკეტი დაგებამდე ოთახში უნდა დაისვენოს.'],
    en: ['Buy flooring', 'Laminate or parquet should rest in the room before it is laid.'] },
  junk: { code: 'junk',
    ru: ['Вывезти мусор', 'После работ остаются обрезки, упаковка и старые материалы.'],
    ka: ['ნაგვის გატანა', 'სამუშაოს შემდეგ რჩება ნარჩენები, შეფუთვა და ძველი მასალები.'],
    en: ['Remove the waste', 'Offcuts, packaging and old materials are left after the work.'] },
  cleaning: { code: 'cleaning',
    ru: ['Убрать после ремонта', 'Строительная пыль остаётся на всех поверхностях.'],
    ka: ['დასუფთავება', 'სამშენებლო მტვერი ყველა ზედაპირზე რჩება.'],
    en: ['Clean up', 'Construction dust stays on every surface.'] },
  cleaningFlat: { code: 'cleaning',
    ru: ['Уборка квартиры', 'Квартиру сдают или встречают чистой — уборку заказывают на день переезда.'],
    ka: ['ბინის დასუფთავება', 'ბინას სუფთას აბარებენ ან ხვდებიან — დასუფთავებას გადასვლის დღისთვის უკვეთავენ.'],
    en: ['Flat cleaning', 'A flat is handed over or entered clean, so cleaning is booked for the moving day.'] },
  cleaningAny: { code: 'cleaning',
    ru: ['Уборка', 'Если вывозили строительный мусор, после него остаётся пыль.'],
    ka: ['დასუფთავება', 'თუ სამშენებლო ნაგავი გაჰქონდათ, მტვერი რჩება.'],
    en: ['Cleaning', 'If building waste was taken out, dust is left behind.'] },
  toolsShop: { shop: 'khelsatskoebi',
    ru: ['Купить крепёж и инструмент', 'Карниз, дюбели и шурупы лучше купить до прихода мастера.'],
    ka: ['სამაგრებისა და ინსტრუმენტის ყიდვა', 'კარნიზი, დიუბელები და ჭანჭიკები ოსტატის მოსვლამდე უმჯობესია იყიდოთ.'],
    en: ['Buy fixings and tools', 'Buy the rail, plugs and screws before the handyman comes.'] },
  rental: { code: 'rental',
    ru: ['Инструмент напрокат', 'Для разовой работы выгоднее взять напрокат, чем покупать.'],
    ka: ['ინსტრუმენტის გაქირავება', 'ერთჯერადი სამუშაოსთვის ქირაობა ყიდვაზე იაფია.'],
    en: ['Rent tools', 'For a one-off job it is cheaper to rent than to buy.'] },
  movers: { code: 'movers',
    ru: ['Грузчики и машина', 'Поднять материалы на этаж и вынести мебель.'],
    ka: ['მტვირთავები და მანქანა', 'მასალების სართულზე აყვანა და ავეჯის გატანა.'],
    en: ['Movers and a van', 'Carry materials upstairs and move the furniture out.'] },
  assembly: { code: 'assembly',
    ru: ['Собрать мебель', 'Мебель разбирают для перевозки и собирают на новом месте.'],
    ka: ['ავეჯის აწყობა', 'ავეჯს გადაზიდვისთვის შლიან და ახალ ადგილას აწყობენ.'],
    en: ['Assemble furniture', 'Furniture is taken apart for the move and put together again.'] },
};

const WHEN = {
  first: { ru: 'Сначала', ka: 'ჯერ', en: 'First' },
  during: { ru: 'Пока идут работы', ka: 'სამუშაოს დროს', en: 'While the work is going' },
  after: { ru: 'Когда закончили', ka: 'დასრულების შემდეგ', en: 'When it is done' },
  maybe: { ru: 'Если понадобится', ka: 'თუ დაგჭირდებათ', en: 'If needed' },
};

// main — заголовок главного блока; title — «Я понял так: …».
const JOURNEYS = {
  tiles: { title: { ru: 'Укладка плитки', ka: 'კაფელის დაგება', en: 'Tiling' }, main: { ru: 'Уложить плитку', ka: 'კაფელის დაგება', en: 'Lay the tiles' },
    steps: [['demolition', 'first'], ['plaster', 'first'], ['tilesShop', 'during'], ['plumbing', 'during'], ['junk', 'after'], ['cleaning', 'after'], ['rental', 'maybe']] },
  // Покраска: сама подготовка стен (шпаклёвка, грунт) — работа этого же мастера, поэтому «выровнять стены» отдельным шагом нет.
  plaster: { title: { ru: 'Покраска и штукатурка', ka: 'შეღებვა და ლესვა', en: 'Painting and plastering' }, main: { ru: 'Покрасить и оштукатурить', ka: 'შეღებვა და ლესვა', en: 'Paint and plaster' },
    steps: [['paintShop', 'first'], ['electric', 'first', { ru: 'Если меняете розетки или проводку — это делают до покраски.', ka: 'თუ როზეტებს ან გაყვანილობას ცვლით — ეს შეღებვამდე კეთდება.', en: 'If you change sockets or wiring, it is done before painting.' }],
      ['junk', 'after', { ru: 'После покраски остаются плёнка, банки и обрезки.', ka: 'შეღებვის შემდეგ რჩება ფირი, ქილები და ნარჩენები.', en: 'Film, cans and offcuts are left after painting.' }], ['cleaning', 'after']] },
  floors: { title: { ru: 'Укладка пола', ka: 'იატაკის დაგება', en: 'Flooring' }, main: { ru: 'Уложить пол', ka: 'იატაკის დაგება', en: 'Lay the floor' },
    steps: [['demolition', 'first'], ['floorShop', 'first'], ['junk', 'after'], ['cleaning', 'after'], ['movers', 'maybe']] },
  // Большая работа: восемь шагов — самый длинный путь, остальные до семи.
  renovation: { title: { ru: 'Ремонт квартиры', ka: 'ბინის რემონტი', en: 'Apartment renovation' }, main: { ru: 'Сделать ремонт', ka: 'რემონტის გაკეთება', en: 'Do the renovation' },
    steps: [['demolition', 'first'], ['electric', 'first'], ['plumbing', 'during'], ['materials', 'during'], ['tilesWork', 'during'], ['floorsWork', 'during'], ['junk', 'after'], ['cleaning', 'after']] },
  demolition: { title: { ru: 'Демонтаж', ka: 'დემონტაჟი', en: 'Demolition' }, main: { ru: 'Снять или снести', ka: 'მოხსნა ან დანგრევა', en: 'Take down' },
    steps: [['junk', 'after', { ru: 'Обломки, бетон и старые материалы — много, вывозят машиной.', ka: 'ნამტვრევები, ბეტონი და ძველი მასალები — ბევრია, მანქანით გააქვთ.', en: 'Rubble, concrete and old materials: a lot, taken away by truck.' }],
      ['plaster', 'after', { ru: 'На месте стены или проёма остаются неровности — их выравнивают.', ka: 'კედლის ან ღიობის ადგილას უსწორმასწორობა რჩება — ათანაბრებენ.', en: 'Where a wall or opening was, the surface is uneven and gets levelled.' }],
      ['cleaning', 'after'], ['rental', 'maybe']] },
  handyman: { title: { ru: 'Мелкий ремонт, мастер на час', ka: 'წვრილმანი რემონტი, ხელოსანი საათობრივად', en: 'Small jobs, handyman' }, main: { ru: 'Мастер на час', ka: 'ხელოსანი საათობრივად', en: 'A handyman' },
    steps: [['toolsShop', 'first'], ['electric', 'maybe', { ru: 'Если нужна розетка, свет или подключение.', ka: 'თუ საჭიროა როზეტი, განათება ან მიერთება.', en: 'If you need a socket, a light or a connection.' }], ['assembly', 'maybe']] },
  movers: { title: { ru: 'Переезд, грузчики', ka: 'გადაზიდვა, მტვირთავები', en: 'Moving, movers' }, main: { ru: 'Перевезти вещи', ka: 'ნივთების გადაზიდვა', en: 'Move the things' },
    steps: [['junk', 'first', { ru: 'Старую мебель и хлам проще вывезти сразу, чем тащить на новое место.', ka: 'ძველი ავეჯი და ნაგავი უმჯობესია პირდაპირ გატანოთ, ვიდრე ახალ ადგილას წაიღოთ.', en: 'Old furniture and clutter are easier to remove at once than to carry to the new place.' }],
      ['assembly', 'after'], ['cleaningFlat', 'after']] },
  junk: { title: { ru: 'Вывоз мусора', ka: 'ნაგვის გატანა', en: 'Waste removal' }, main: { ru: 'Вывезти мусор', ka: 'ნაგვის გატანა', en: 'Remove the waste' },
    steps: [['movers', 'first', { ru: 'Вынести и погрузить: мусор сначала надо вынести из квартиры.', ka: 'გამოტანა და ჩატვირთვა: ნაგავი ჯერ ბინიდან უნდა გამოიტანონ.', en: 'Carrying out and loading: the waste has to come out of the flat first.' }], ['cleaningAny', 'maybe']] },
};

const COPY = {
  ru: { title: 'Что нужно сделать?', lead: 'Напишите своими словами — покажу, кто сделает и что понадобится после.', ph: 'Например: положить плитку в ванной', go: 'Найти',
    examples: 'Нажмите на пример:', understood: 'Я понял так:', change: 'Изменить', mainLabel: 'Ваша задача', next: 'Что понадобится ещё', nextLead: 'В том порядке, как это обычно бывает:',
    all: 'Все в разделе', people: n => `${n} мастер${n % 10 === 1 && n % 100 !== 11 ? '' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'а' : 'ов'}`, firms: n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'компания' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'компании' : 'компаний'}`,
    company: 'компания', master: 'мастер', call: 'Позвонить', doesLabel: 'Что делают', byCall: 'цену называют по звонку', minLabel: 'Минимум по прайсу', groupFull: n => `Подходят полностью · ${n}`, groupFullNote: 'Делают всю работу', groupPart: n => `Подходят частично · ${n}`, groupPartNote: 'Делают часть работы, цену уточняйте', allAbout: 'Всё о компании →', refine: 'Уточнить', refineDone: 'Готово', moreInfo: 'Подробнее', byCallShort: 'цену называют по звонку', orderTitle: 'Можно заказать заявкой', orderText: 'Опишите один раз — исполнители сами позвонят и назовут цену', order: 'Оставить заявку',
    goodsLabel: 'Есть у компаний', goodsTitle: 'Предложения компаний по вашему запросу',
    nothingTitle: 'Не нашёл, как это называется', nothing: 'Попробуйте назвать работу другими словами или выберите раздел в каталоге.', catalog: 'Весь каталог мастеров', shops: 'Магазины:', also: 'Ещё подходит', thinking: 'Подбираю, что понадобится ещё…', ask: 'Уточните — подберу точнее', askNote: 'необязательно', preview: 'Это сообщение уйдёт исполнителю в WhatsApp:', remember: 'Не забудьте', rememberLead: 'Напоминание, чтобы ничего не упустить:', wa: 'WhatsApp', fits: 'Подходит:', whoDoes: 'кто сделает', rankLabel: 'Подбор моделью', rankTitle: 'Лучшие под ваш запрос', rankLead: 'Модель прочитала описания всех исполнителей и поставила подходящих по качеству.', shopsWhere: 'Где купить:', rankExact: 'Точно подходят', rankMaybe: 'Возможно подойдут (уточните по телефону)', rankWait: 'Модель выбирает лучших…', rankFail: 'Подбор моделью сейчас недоступен — ниже обычная выдача.', rankEmpty: 'Модель не нашла точного совпадения — ниже обычная выдача.' },
  ka: { title: 'რა უნდა გაკეთდეს?', lead: 'დაწერეთ თქვენი სიტყვებით — გაჩვენებთ, ვინ გააკეთებს და რა დაგჭირდებათ შემდეგ.', ph: 'მაგალითად: აბაზანაში კაფელის დაგება', go: 'ძიება',
    examples: 'დააჭირეთ მაგალითს:', understood: 'მივხვდი ასე:', change: 'შეცვლა', mainLabel: 'თქვენი დავალება', next: 'კიდევ რა დაგჭირდებათ', nextLead: 'ისეთი თანმიმდევრობით, როგორც ჩვეულებრივ ხდება:',
    all: 'ყველა განყოფილებაში', people: n => `${n} ოსტატი`, firms: n => `${n} კომპანია`, company: 'კომპანია', master: 'ოსტატი', call: 'დარეკვა', doesLabel: 'რას აკეთებენ', byCall: 'ფასს ზარით ასახელებენ', minLabel: 'მინიმუმი ფასებიდან', groupFull: n => `სრულად შეესაბამება · ${n}`, groupFullNote: 'მთელ სამუშაოს ასრულებენ', groupPart: n => `ნაწილობრივ შეესაბამება · ${n}`, groupPartNote: 'სამუშაოს ნაწილს ასრულებენ, ფასი დააზუსტეთ', allAbout: 'ყველაფერი კომპანიის შესახებ →', refine: 'დაზუსტება', refineDone: 'მზადაა', moreInfo: 'დეტალები', byCallShort: 'ფასს ზარით ასახელებენ',
    orderTitle: 'შეგიძლიათ განცხადებით შეუკვეთოთ', orderText: 'აღწერეთ ერთხელ — შემსრულებლები თვითონ დაგირეკავენ და ფასს დაგისახელებენ', order: 'განცხადების დატოვება',
    goodsLabel: 'კომპანიებთან არის', goodsTitle: 'კომპანიების შეთავაზებები თქვენი მოთხოვნით',
    nothingTitle: 'ვერ მივხვდი, რა ჰქვია ამ სამუშაოს', nothing: 'სცადეთ სხვა სიტყვებით დაწერა ან აირჩიეთ განყოფილება კატალოგში.', catalog: 'ოსტატების მთელი კატალოგი', shops: 'მაღაზიები:', also: 'ასევე ერგება', thinking: 'ვარჩევ, კიდევ რა დაგჭირდებათ…', ask: 'დააზუსტეთ — უფრო ზუსტად შევარჩევ', askNote: 'სურვილისამებრ', preview: 'ეს შეტყობინება გადაეცემა შემსრულებელს WhatsApp-ში:', remember: 'არ დაგავიწყდეთ', rememberLead: 'შეხსენება, რომ არაფერი გამოგრჩეთ:', wa: 'WhatsApp', fits: 'შესაფერისია:', whoDoes: 'ვინ გააკეთებს', rankLabel: 'მოდელის შერჩევა', rankTitle: 'საუკეთესოები თქვენი მოთხოვნისთვის', rankLead: 'მოდელმა წაიკითხა ყველა შემსრულებლის აღწერა და ხარისხის მიხედვით დაალაგა.', shopsWhere: 'სად ვიყიდოთ:', rankExact: 'ზუსტად ერგება', rankMaybe: 'შეიძლება მოერგოს (დააზუსტეთ ზარით)', rankWait: 'მოდელი ირჩევს საუკეთესოებს…', rankFail: 'მოდელის შერჩევა ახლა მიუწვდომელია — ქვემოთ ჩვეულებრივი შედეგებია.', rankEmpty: 'მოდელმა ზუსტი დამთხვევა ვერ იპოვა — ქვემოთ ჩვეულებრივი შედეგებია.' },
  en: { title: 'What needs to be done?', lead: 'Write in your own words — I will show who can do it and what you will need next.', ph: 'For example: tile a bathroom', go: 'Search',
    examples: 'Tap an example:', understood: 'I understood it as:', change: 'Change', mainLabel: 'Your task', next: 'What else you will need', nextLead: 'In the order it usually happens:',
    all: 'All in the section', people: n => `${n} ${n === 1 ? 'tradesperson' : 'tradespeople'}`, firms: n => `${n} ${n === 1 ? 'company' : 'companies'}`, company: 'company', master: 'tradesperson', call: 'Call', doesLabel: 'What they do', byCall: 'price by phone', minLabel: 'Lowest on the price list', groupFull: n => `Full match · ${n}`, groupFullNote: 'Do the whole job', groupPart: n => `Partial match · ${n}`, groupPartNote: 'Do part of the job, ask for a price', allAbout: 'All about the company →', refine: 'Refine', refineDone: 'Done', moreInfo: 'More', byCallShort: 'price by phone',
    orderTitle: 'You can order with a request', orderText: 'Describe it once — providers call you and name their price', order: 'Leave a request',
    goodsLabel: 'Offered by companies', goodsTitle: 'Company offers for your request',
    nothingTitle: 'I could not tell what this work is called', nothing: 'Try other words for the job or pick a section in the catalog.', catalog: 'Full catalog of tradespeople', shops: 'Shops:', also: 'Also fits', thinking: 'Working out what else you will need…', ask: 'Tell us more — we will match better', askNote: 'optional', preview: 'This message will go to the provider in WhatsApp:', remember: 'Do not forget', rememberLead: 'A reminder so nothing is missed:', wa: 'WhatsApp', fits: 'Fits:', whoDoes: 'who can do it', rankLabel: 'Picked by the model', rankTitle: 'Best for your request', rankLead: 'The model read every provider description and ranked the fitting ones by quality.', shopsWhere: 'Where to buy:', rankExact: 'Exact fit', rankMaybe: 'May fit (confirm by phone)', rankWait: 'The model is choosing the best…', rankFail: 'Model selection is unavailable right now — the usual results are below.', rankEmpty: 'The model found no exact match — the usual results are below.' },
};

// Примеры под полем: каждая фраза узнаётся точно (config/find-tasks.js), проверяет tests/journey.test.js.
const EXAMPLES = [
  { ru: 'Положить плитку в ванной', ka: 'კაფელის დაგება აბაზანაში', en: 'Tile a bathroom' },
  { ru: 'Ремонт квартиры под ключ', ka: 'ბინის რემონტი გასაღებით', en: 'Turnkey apartment renovation' },
  { ru: 'Покрасить стены', ka: 'კედლების შეღებვა', en: 'Paint walls' },
  { ru: 'Положить ламинат', ka: 'ლამინატის დაგება', en: 'Lay laminate' },
  { ru: 'Переезд квартиры', ka: 'ბინის გადაზიდვა', en: 'Apartment moving' },
  { ru: 'Вывоз строительного мусора', ka: 'სამშენებლო ნაგვის გატანა', en: 'Construction waste removal' },
];

// Необязательные вопросы над списком (прототип 2026-12-10): ответы не прячут список, а превращаются в готовый текст WhatsApp исполнителю
// (note — по-грузински, как остальные сообщения со страницы). Каждый вопрос: id, подписи, варианты { ru, ka, en, note }; без note — «не знаю».
const BUDGET = { id: 'budget', ru: 'Бюджет', ka: 'ბიუჯეტი', en: 'Budget', opts: [
  { ru: 'до 300 ₾', ka: '300 ₾-მდე', en: 'up to 300 ₾', note: 'ბიუჯეტი: 300 ₾-მდე' }, { ru: '300–700 ₾', ka: '300–700 ₾', en: '300–700 ₾', note: 'ბიუჯეტი: 300–700 ₾' },
  { ru: 'больше 700 ₾', ka: '700 ₾-ზე მეტი', en: 'over 700 ₾', note: 'ბიუჯეტი: 700 ₾-ზე მეტი' }, { ru: 'Не знаю', ka: 'არ ვიცი', en: 'Not sure' }] };
const WHEN_Q = { id: 'when', ru: 'Когда нужно', ka: 'როდის გჭირდებათ', en: 'When', opts: [
  { ru: 'Срочно', ka: 'სასწრაფოდ', en: 'Urgent', note: 'სასწრაფოდ' }, { ru: 'На этой неделе', ka: 'ამ კვირაში', en: 'This week', note: 'ამ კვირაში' }, { ru: 'Не горит', ka: 'არ ჩქარობს', en: 'No rush', note: 'ჩქარა არ არის საჭირო' }] };
const LIFT = { id: 'lift', ru: 'Лифт', ka: 'ლიფტი', en: 'Lift', opts: [
  { ru: 'Лифт есть', ka: 'ლიფტი არის', en: 'There is a lift', note: 'ლიფტი არის' }, { ru: 'Без лифта', ka: 'ლიფტის გარეშე', en: 'No lift', note: 'ლიფტის გარეშე' }] };
const AREA = { id: 'area', ru: 'Площадь', ka: 'ფართი', en: 'Area', opts: [
  { ru: 'до 10 м²', ka: '10 მ²-მდე', en: 'up to 10 m²', note: 'ფართი: 10 მ²-მდე' }, { ru: '10–30 м²', ka: '10–30 მ²', en: '10–30 m²', note: 'ფართი: 10–30 მ²' }, { ru: 'больше 30 м²', ka: '30 მ²-ზე მეტი', en: 'over 30 m²', note: 'ფართი: 30 მ²-ზე მეტი' }] };
const QUESTIONS = {
  movers: [{ id: 'rooms', ru: 'Сколько комнат', ka: 'რამდენი ოთახი', en: 'Rooms', opts: [
    { ru: '1', ka: '1', en: '1', note: 'ოთახები: 1' }, { ru: '2', ka: '2', en: '2', note: 'ოთახები: 2' }, { ru: '3 и больше', ka: '3 და მეტი', en: '3 or more', note: 'ოთახები: 3 ან მეტი' }] }, LIFT, BUDGET],
  junk: [{ id: 'volume', ru: 'Сколько мусора', ka: 'რამდენი ნაგავია', en: 'Amount', opts: [
    { ru: 'Несколько мешков', ka: 'რამდენიმე ტომარა', en: 'A few bags', note: 'რამდენიმე ტომარა' }, { ru: 'Одна машина', ka: 'ერთი მანქანა', en: 'One truck', note: 'ერთი მანქანა' }, { ru: 'Больше', ka: 'მეტი', en: 'More', note: 'ერთზე მეტი მანქანა' }] }, LIFT, BUDGET],
  demolition: [WHEN_Q, BUDGET], handyman: [WHEN_Q, BUDGET], tiles: [AREA, WHEN_Q], floors: [AREA, WHEN_Q], plaster: [AREA, WHEN_Q], renovation: [WHEN_Q, BUDGET],
  default: [WHEN_Q, BUDGET],
};

// «Не забудьте» (прототип 2026-12-10): напоминание, что человек мог упустить; это не список исполнителей. Для задач вне таблицы его даёт ИИ.
const REMEMBER = {
  tiles: { ru: ['Размеры ванной и запас плитки около 10%', 'Гидроизоляция под плиткой', 'Поднять плитку и клей на этаж', 'Затирка, крестики и крепёж'],
    ka: ['აბაზანის ზომები და კაფელის მარაგი დაახლოებით 10%', 'ჰიდროიზოლაცია კაფელის ქვეშ', 'კაფელისა და წებოს სართულზე აყვანა', 'ფუგა, ჯვრები და სამაგრები'],
    en: ['Bathroom size and about 10% spare tiles', 'Waterproofing under the tiles', 'Carrying tiles and adhesive upstairs', 'Grout, spacers and fixings'] },
  plaster: { ru: ['Трещины и старая краска — подготовить стены', 'Грунтовка перед покраской', 'Закрыть плёнкой пол и мебель', 'Краски брать с запасом из одной партии'],
    ka: ['ბზარები და ძველი საღებავი — კედლების მომზადება', 'გრუნტი შეღებვამდე', 'იატაკისა და ავეჯის გადაფარვა ფირით', 'საღებავი ერთი პარტიიდან მარაგით აიღეთ'],
    en: ['Cracks and old paint: prepare the walls', 'Primer before painting', 'Cover the floor and furniture with film', 'Buy paint from one batch with a spare'] },
  floors: { ru: ['Выровнять основание перед укладкой', 'Подложка и плинтусы', 'Порожки и стыки между комнатами', 'Дать материалу полежать в комнате'],
    ka: ['საფუძვლის გასწორება დაგებამდე', 'ქვესადები და პლინტუსები', 'ზღურბლები და ნაკერები ოთახებს შორის', 'მასალა ოთახში დაასვენეთ'],
    en: ['Level the base before laying', 'Underlay and skirting boards', 'Thresholds and joints between rooms', 'Let the material rest in the room'] },
  renovation: { ru: ['Согласовать перепланировку, если трогаете стены', 'Порядок работ: демонтаж, коммуникации, отделка', 'Где хранить вещи на время ремонта', 'Лифт и парковка для материалов'],
    ka: ['გეგმარების შეთანხმება, თუ კედლებს ეხებით', 'სამუშაოების რიგი: დემონტაჟი, კომუნიკაციები, მოპირკეთება', 'სად შეინახოთ ნივთები რემონტის დროს', 'ლიფტი და პარკინგი მასალებისთვის'],
    en: ['Permission for layout changes if you touch walls', 'Order of work: demolition, utilities, finishing', 'Where to keep belongings during the renovation', 'Lift and parking for materials'] },
  movers: { ru: ['Коробки, скотч и плёнка для вещей', 'Лифт и парковка у обоих адресов', 'Разобрать мебель заранее', 'Хрупкое и документы везти самим'],
    ka: ['ყუთები, სკოჩი და ფირი ნივთებისთვის', 'ლიფტი და პარკინგი ორივე მისამართზე', 'ავეჯის წინასწარ დაშლა', 'მყიფე ნივთები და დოკუმენტები თავად წაიღეთ'],
    en: ['Boxes, tape and wrap for belongings', 'Lift and parking at both addresses', 'Take furniture apart in advance', 'Carry fragile items and documents yourself'] },
  handyman: { ru: ['Из чего стена: бетон, кирпич или гипсокартон — от этого зависит крепёж', 'Карниз и крепёж купить заранее', 'Сказать сразу, сколько точек и какой высоты', 'Освободить место и закрыть пол'],
    ka: ['რისგან არის კედელი: ბეტონი, აგური თუ თაბაშირმუყაო — სამაგრი ამაზეა დამოკიდებული', 'კარნიზი და სამაგრები წინასწარ იყიდეთ', 'წინასწარ უთხარით, რამდენი წერტილია და რა სიმაღლეზე', 'გაათავისუფლეთ ადგილი და გადაფარეთ იატაკი'],
    en: ['What the wall is made of: concrete, brick or drywall decides the fixings', 'Buy the rail and fixings in advance', 'Say how many points and how high', 'Clear the space and cover the floor'] },
  demolition: { ru: ['Узнать, несущая ли стена — несущую трогать нельзя', 'Нужно ли согласование перепланировки', 'Закрыть пол и мебель плёнкой, предупредить соседей о шуме', 'Заранее решить, куда вывозить обломки'],
    ka: ['გაარკვიეთ, მზიდია თუ არა კედელი — მზიდს ხელი არ უნდა ახლოთ', 'საჭიროა თუ არა გეგმარების შეთანხმება', 'იატაკი და ავეჯი ფირით გადაფარეთ, მეზობლებს ხმაურზე გააფრთხილეთ', 'წინასწარ გადაწყვიტეთ, სად გააქვთ ნამტვრევები'],
    en: ['Find out whether the wall is load-bearing: never touch one that is', 'Whether a layout change needs permission', 'Cover the floor and furniture with film, warn the neighbours about noise', 'Decide in advance where the rubble goes'] },
  junk: { ru: ['Как вынести: лифт или по лестнице', 'Сможет ли машина подъехать к подъезду', 'Крупную мебель и стройотходы назвать отдельно', 'Сфотографировать объём для исполнителя'],
    ka: ['როგორ გამოიტანენ: ლიფტით თუ კიბით', 'მანქანა მიადგება თუ არა შესასვლელს', 'მსხვილი ავეჯი და სამშენებლო ნარჩენები ცალკე დაასახელეთ', 'გადაუღეთ ფოტო მოცულობას შემსრულებლისთვის'],
    en: ['How it is carried out: lift or stairs', 'Whether a truck can reach the entrance', 'Name large furniture and building waste separately', 'Take a photo of the amount for the provider'] },
};

// Разделы, по которым есть заявка: сейчас только переезд и мусор (владелец 2026-12-04, как в find.service).
const TENDER = ['movers', 'junk'];

module.exports = { STEPS, WHEN, JOURNEYS, COPY, EXAMPLES, TENDER, QUESTIONS, REMEMBER };
