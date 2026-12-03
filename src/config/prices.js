// Страницы цен «Сколько стоит … в Тбилиси» (2026-12-04, демо). Отвечают на вопрос поиска и ИИ-ассистентов цифрами,
// которых нет у других: цены, названные заказчикам службой mushebi.ge (подсчёт по выгрузке WhatsApp владельца,
// только суммы, без людей), и начальные цены из объявлений частных мастеров (считаются на лету, khelosnebi.service).
// Цена — не обещание: точную цену называет исполнитель. Грузинский — вычитать владельцу.
const ORDERS = { from: { ka: '2026 წლის სექტემბრიდან ნოემბრამდე', ru: 'с сентября по ноябрь 2026 года', en: 'from September to November 2026' } };

const PAGES = [
  {
    slug: 'gadazidva', short: { ka: 'გადაზიდვა', ru: 'переезд', en: 'moving' }, cat: 'movers', service: '/s/gadazidva-tbilisi', list: '/khelosnebi/gadazidva',
    orders: { n: 29, low: 200, typical: 300, high: 450 },
    ka: {
      h1: 'რა ღირს გადაზიდვა თბილისში',
      what: 'გადაზიდვა მანქანით და მტვირთავებით',
      answer: o => `ჩვეულებრივ ${o.low}-დან ${o.high} ₾-მდე, ყველაზე ხშირად — დაახლოებით ${o.typical} ₾.`,
      depends: ['რამდენი ნივთია და რა მანქანაა საჭირო', 'სართული და ლიფტი — ორივე მისამართზე', 'მანძილი მისამართებს შორის და სამუშაოს ხანგრძლივობა', 'რამდენი მტვირთავი და რამდენი საათი', 'საჭიროა თუ არა ავეჯის დაშლა-აწყობა და შეფუთვა'],
      faq: [
        { q: 'რატომ განსხვავდება ფასები ასე ძალიან?', a: 'რამდენიმე ყუთის გადატანა და ბინის გადაზიდვა მე-5 სართულიდან ლიფტის გარეშე — სხვადასხვა სამუშაოა. რაც უფრო დეტალურად აღწერთ დავალებას, მით უფრო ზუსტი იქნება ფასი.' },
        { q: 'შეიძლება ზუსტი ფასის წინასწარ გაგება?', a: 'დიახ: აღწერეთ დავალება განაცხადში — საიდან და სად, სართული, ლიფტი, რა უნდა გადაიზიდოს. შემსრულებლები ფასს სამუშაოს დაწყებამდე დაგისახელებენ.' },
      ],
    },
    ru: {
      h1: 'Сколько стоит переезд в Тбилиси',
      what: 'переезд с машиной и грузчиками',
      answer: o => `Обычно от ${o.low} до ${o.high} ₾, чаще всего — около ${o.typical} ₾.`,
      depends: ['Сколько вещей и какая нужна машина', 'Этаж и лифт — на обоих адресах', 'Расстояние между адресами и сколько длится работа', 'Сколько грузчиков и сколько часов', 'Нужно ли разобрать и собрать мебель, упаковать вещи'],
      faq: [
        { q: 'Почему цены так сильно отличаются?', a: 'Перевезти несколько коробок и перевезти квартиру с 5-го этажа без лифта — разная работа. Чем подробнее описана задача, тем точнее цена.' },
        { q: 'Можно ли заранее узнать точную цену?', a: 'Да: опишите задачу в заявке — откуда и куда, этаж, лифт, что везти. Исполнители назовут цену до начала работы.' },
      ],
    },
    en: {
      h1: 'How much does moving cost in Tbilisi',
      what: 'a move with a van and movers',
      answer: o => `Usually ${o.low}–${o.high} ₾, most often about ${o.typical} ₾.`,
      depends: ['How many things and what van is needed', 'Floor and lift — at both addresses', 'Distance between the addresses and how long the job takes', 'How many movers and how many hours', 'Whether furniture needs taking apart and packing'],
      faq: [
        { q: 'Why do prices differ so much?', a: 'Moving a few boxes and moving a flat from the 5th floor without a lift are different jobs. The more detail in your task, the more precise the price.' },
        { q: 'Can I know the exact price in advance?', a: 'Yes: describe the task in a request — from where to where, floor, lift, what to move. Providers name their price before the work starts.' },
      ],
    },
  },
  {
    slug: 'mushebi', short: { ka: 'მტვირთავები', ru: 'грузчики', en: 'movers' }, cat: 'movers', service: '/s/mushebi-tbilisi', list: '/khelosnebi/gadazidva',
    orders: { n: 17, low: 200, typical: 320, high: 500 },
    ka: {
      h1: 'რა ღირს მტვირთავები თბილისში',
      what: 'მტვირთავები: ჩატვირთვა, გადმოტვირთვა, სართულზე ატანა',
      answer: o => `ჩვეულებრივ ${o.low}-დან ${o.high} ₾-მდე შეკვეთაზე, ყველაზე ხშირად — დაახლოებით ${o.typical} ₾.`,
      depends: ['რამდენი მტვირთავია საჭირო და რამდენი საათი', 'სართული და ლიფტი', 'ნივთების წონა: პიანინო, სეიფი, მაცივარი', 'საჭიროა თუ არა მანქანაც', 'დღე და დრო'],
      faq: [
        { q: 'შეიძლება მტვირთავების გამოძახება ერთი ნივთისთვის?', a: 'დიახ. დაწერეთ, რა უნდა აიტანოთ ან ჩამოიტანოთ და რომელ სართულზე — მტვირთავები ფასს დაგისახელებენ.' },
        { q: 'რით განსხვავდება ფასი საათობრივად და შეკვეთაზე?', a: 'ზოგი მტვირთავი ასახელებს ფასს საათში, ზოგი — მთელ სამუშაოზე. ფასის შედარებისას დააზუსტეთ, რას მოიცავს.' },
      ],
    },
    ru: {
      h1: 'Сколько стоят грузчики в Тбилиси',
      what: 'грузчики: погрузка, разгрузка, подъём на этаж',
      answer: o => `Обычно от ${o.low} до ${o.high} ₾ за заказ, чаще всего — около ${o.typical} ₾.`,
      depends: ['Сколько грузчиков и на сколько часов', 'Этаж и лифт', 'Тяжёлые вещи: пианино, сейф, холодильник', 'Нужна ли ещё машина', 'День и время'],
      faq: [
        { q: 'Можно вызвать грузчиков на одну вещь?', a: 'Да. Напишите, что поднять или спустить и на какой этаж, — грузчики назовут цену.' },
        { q: 'Цена за час или за всю работу?', a: 'Одни грузчики называют цену за час, другие — за всю работу. Когда сравниваете цены, уточняйте, что в них входит.' },
      ],
    },
    en: {
      h1: 'How much do movers cost in Tbilisi',
      what: 'movers: loading, unloading, carrying upstairs',
      answer: o => `Usually ${o.low}–${o.high} ₾ per job, most often about ${o.typical} ₾.`,
      depends: ['How many movers and for how many hours', 'Floor and lift', 'Heavy items: piano, safe, fridge', 'Whether a van is needed too', 'Day and time'],
      faq: [
        { q: 'Can I hire movers for a single item?', a: 'Yes. Write what to carry up or down and to which floor — movers will name their price.' },
        { q: 'Is the price per hour or per job?', a: 'Some movers quote per hour, others per job. When comparing prices, check what they include.' },
      ],
    },
  },
  {
    slug: 'nagvis-gatana', short: { ka: 'ნარჩენების გატანა', ru: 'вывоз мусора', en: 'waste removal' }, cat: 'junk', service: '/s/nagvis-gatana-tbilisi', list: '/khelosnebi/nagvis-gatana',
    orders: { n: 7, low: 250, typical: 350, high: 350 },
    ka: {
      h1: 'რა ღირს ნარჩენების გატანა თბილისში',
      what: 'სამშენებლო ნარჩენების და ძველი ავეჯის გატანა ჩატვირთვით',
      answer: o => `ჩვეულებრივ ${o.low}-დან ${o.high} ₾-მდე ჩატვირთვით.`,
      depends: ['მოცულობა: რამდენი ტომარა ან რამდენი კუბი', 'ვინ ჩატვირთავს: თქვენ თუ მტვირთავები', 'სართული და ლიფტი', 'რა მანქანაა საჭირო', 'სად უნდა წაიღონ'],
      faq: [
        { q: 'რა სჯობს: ტომრებში თუ დაუფასოებელი?', a: 'ტომრებში ჩაყრილი ნარჩენების ჩატვირთვა უფრო სწრაფია და ხშირად იაფიც. განაცხადში მიუთითეთ, როგორ არის შეგროვებული.' },
        { q: 'როგორ გავიგო ზუსტი ფასი?', a: 'აღწერეთ მოცულობა, სართული და ლიფტი, შეგიძლიათ ფოტოც დაამატოთ — შემსრულებლები ფასს დაგისახელებენ.' },
      ],
    },
    ru: {
      h1: 'Сколько стоит вывоз мусора в Тбилиси',
      what: 'вывоз строительного мусора и старой мебели с погрузкой',
      answer: o => `Обычно от ${o.low} до ${o.high} ₾ с погрузкой.`,
      depends: ['Объём: сколько мешков или кубов', 'Кто грузит: вы или грузчики', 'Этаж и лифт', 'Какая нужна машина', 'Куда вывозить'],
      faq: [
        { q: 'Что выгоднее: в мешках или навалом?', a: 'Мусор в мешках грузить быстрее, и часто это дешевле. В заявке укажите, как он собран.' },
        { q: 'Как узнать точную цену?', a: 'Опишите объём, этаж и лифт, можно добавить фото — исполнители назовут цену.' },
      ],
    },
    en: {
      h1: 'How much does waste removal cost in Tbilisi',
      what: 'removal of construction waste and old furniture with loading',
      answer: o => `Usually ${o.low}–${o.high} ₾ with loading.`,
      depends: ['Volume: how many bags or cubic metres', 'Who loads: you or the movers', 'Floor and lift', 'What vehicle is needed', 'Where it goes'],
      faq: [
        { q: 'Bagged or loose — which is cheaper?', a: 'Bagged waste is faster to load and often cheaper. Say in the request how it is collected.' },
        { q: 'How do I get the exact price?', a: 'Describe the volume, floor and lift, you can add a photo — providers will name their price.' },
      ],
    },
  },
];

const COPY = {
  ka: {
    title: h1 => `${h1} — ფასები 2026 | xtender.ge`,
    source: (n, what) => `${n} შეკვეთის მიხედვით (${what}), რომლებზეც ფასი ${ORDERS.from.ka} დაასახელა სერვისმა mushebi.ge. ეს არის დამკვეთებისთვის დასახელებული ფასები, არა დაპირება: თქვენი დავალების ზუსტ ფასს შემსრულებელი გეტყვით.`,
    ads: (n, low, high) => `კერძო ხელოსნების ${n} განცხადებაში საწყისი ფასი („-დან“) — ${low}-დან ${high} ₾-მდე. რას მოიცავს — საათს, რეისს თუ მთელ სამუშაოს — თითოეულთან დააზუსტეთ.`,
    depends: 'რაზეა დამოკიდებული ფასი',
    how: 'როგორ გავიგოთ ზუსტი ფასი',
    howText: 'აღწერეთ დავალება: საიდან და სად, სართული და ლიფტი, რა და როდის. განაცხადს ერთდროულად რამდენიმე შემსრულებელი მიიღებს და თავის ფასს დაგისახელებთ — გექნებათ შესადარებელი. განაცხადის დატოვება უფასოა.',
    ask: 'განაცხადის დატოვება', who: 'ვინ აკეთებს', faq: 'ხშირი კითხვები',
    masters: n => `კერძო ხელოსნები და ბრიგადები — ${n}`, service: 'როგორ მუშაობს განაცხადი',
    others: 'სხვა ფასები', updated: 'განახლდა: 2026 წლის დეკემბერი', home: 'მთავარი', prices: 'ფასები',
  },
  ru: {
    title: h1 => `${h1} — цены 2026 | xtender.ge`,
    source: (n, what) => `По ${n} заявкам (${what}), по которым служба mushebi.ge называла цену ${ORDERS.from.ru}. Это цены, названные заказчикам, а не обещание: точную цену вашей задачи называет исполнитель.`,
    ads: (n, low, high) => `В ${n} объявлениях частных мастеров начальная цена («от …») — от ${low} до ${high} ₾. За что она — час, рейс или вся работа — у каждого своё, уточняйте.`,
    depends: 'От чего зависит цена',
    how: 'Как узнать точную цену',
    howText: 'Опишите задачу: откуда и куда, этаж и лифт, что и когда. Заявку получат сразу несколько исполнителей и назовут свою цену — будет что сравнить. Оставить заявку бесплатно.',
    ask: 'Оставить заявку', who: 'Кто делает', faq: 'Частые вопросы',
    masters: n => `Частные мастера и бригады — ${n}`, service: 'Как работает заявка',
    others: 'Другие цены', updated: 'Обновлено: декабрь 2026', home: 'Главная', prices: 'Цены',
  },
  en: {
    title: h1 => `${h1} — prices 2026 | xtender.ge`,
    source: (n, what) => `Based on ${n} requests (${what}) priced by the mushebi.ge service ${ORDERS.from.en}. These are prices quoted to customers, not a promise: the provider names the exact price for your task.`,
    ads: (n, low, high) => `In ${n} ads by independent tradespeople the starting price ("from …") is ${low}–${high} ₾. Whether it is per hour, per trip or per job differs — ask each one.`,
    depends: 'What the price depends on',
    how: 'How to get the exact price',
    howText: 'Describe the task: from where to where, floor and lift, what and when. Several providers receive the request at once and name their price — you will have something to compare. Posting a request is free.',
    ask: 'Post a request', who: 'Who does it', faq: 'FAQ',
    masters: n => `Independent tradespeople and crews — ${n}`, service: 'How a request works',
    others: 'Other prices', updated: 'Updated: December 2026', home: 'Home', prices: 'Prices',
  },
};

module.exports = { PAGES, COPY };
