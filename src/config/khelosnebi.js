// Частные мастера (демо 2026-12-04, без выкладки): разделы, города, слова. Источник — объявления мастеров
// (группа Facebook «რემონტი • ხელოსნები», services.ss.ge, madloba.info, masteron.ge), собирает scripts/build-khelosnebi.js.
// from — названия разделов в источниках. Грузинский — вычитать владельцу.
const CATS = [
  { code: 'movers', slug: 'gadazidva', from: ['Грузовые перевозки', 'Разнорабочие, грузчики, вывоз мусора'],
    ka: 'მტვირთავები და გადაზიდვა', ru: 'Грузчики и перевозки', en: 'Movers and cargo' },
  { code: 'junk', slug: 'nagvis-gatana', from: [], ka: 'ნარჩენების გატანა', ru: 'Вывоз мусора', en: 'Waste removal' },
  { code: 'assembly', slug: 'avejis-awyoba', from: [], ka: 'ავეჯის აწყობა', ru: 'Сборка мебели', en: 'Furniture assembly' },
  { code: 'cleaning', slug: 'dasuftaveba', from: ['Уборка'], ka: 'დასუფთავება', ru: 'Уборка', en: 'Cleaning' },
  { code: 'drycleaning', slug: 'qimtsmenda', from: ['Химчистка мебели и ковров'],
    ka: 'ავეჯისა და ხალიჩების ქიმწმენდა', ru: 'Химчистка мебели и ковров', en: 'Furniture and carpet cleaning' },
  { code: 'appliances', slug: 'teqnikis-shekeTeba', from: ['Ремонт бытовой техники', 'Бытовая техника'],
    ka: 'საყოფაცხოვრებო ტექნიკის შეკეთება', ru: 'Ремонт бытовой техники', en: 'Appliance repair' },
  { code: 'furniture', slug: 'avejis-damzadeba', from: ['Мебель на заказ', 'Мебель и кухни'],
    ka: 'ავეჯის დამზადება', ru: 'Мебель на заказ', en: 'Custom furniture' },
  { code: 'floors', slug: 'iatakebi', from: ['Полы'], ka: 'იატაკის დაგება', ru: 'Полы: укладка и циклёвка', en: 'Flooring' },
  { code: 'handyman', slug: 'xelosani-gamodzaxebit', from: ['Мастер на час'], ka: 'ხელოსანი გამოძახებით', ru: 'Мастер на час', en: 'Handyman' },
  // «Спецтехника» была свалкой (Артур 04.12: «не понятно, о чём речь»): автовышки, краны, леса, прокат инструмента,
  // альпинисты. Разбита на разделы по тому, как люди ищут; старый адрес speetsteqnika остался за экскаваторами и бобкэтами.
  { code: 'machinery', slug: 'speetsteqnika', from: ['Спецтехника (экскаватор, бобкэт, бетономешалка)', 'Самосвалы'],
    ka: 'ექსკავატორი, ბობკეტი, სატკეპნი', ru: 'Экскаваторы, бобкэты и катки', en: 'Excavators, bobcats and rollers' },
  { code: 'lifts', slug: 'avtokoshki', from: ['Автовышки'], ka: 'ავტოკოშკები და ამწე-ლიფტები', ru: 'Автовышки и подъёмники', en: 'Bucket trucks and hoists' },
  { code: 'cranes', slug: 'amwe-manipulatori', from: ['Манипуляторы и краны'], ka: 'ამწეები და მანიპულატორები', ru: 'Краны и манипуляторы', en: 'Cranes and manipulator trucks' },
  { code: 'scaffold', slug: 'xaracho-yalibi', from: [], ka: 'ხარაჩოსა და ყალიბის გაქირავება', ru: 'Аренда лесов и опалубки', en: 'Scaffolding and formwork rental' },
  { code: 'rental', slug: 'iaraghis-gaqiraveba', from: [], ka: 'ინსტრუმენტისა და აღჭურვილობის გაქირავება', ru: 'Прокат инструмента и оборудования', en: 'Tool and equipment rental' },
  { code: 'climbers', slug: 'alpinistebi', from: [], ka: 'სიმაღლის სამუშაოები, ალპინისტები', ru: 'Высотные работы и альпинисты', en: 'Rope access and work at height' },
  { code: 'aircon', slug: 'kondicionerebi', from: ['Кондиционеры и вентиляция', 'Вентиляция'],
    ka: 'კონდიციონერები და ვენტილაცია', ru: 'Кондиционеры и вентиляция', en: 'Air conditioning' },
  { code: 'drywall', slug: 'tabashiri', from: ['Гипсокартон и потолки'], ka: 'თაბაშირმუყაო და ჭერი', ru: 'Гипсокартон и потолки', en: 'Drywall and ceilings' },
  { code: 'welding', slug: 'shedugeba', from: ['Сварка и металлоконструкции', 'Сварка и металл'],
    ka: 'შედუღება და ლითონის კონსტრუქციები', ru: 'Сварка и металлоконструкции', en: 'Welding and metalwork' },
  { code: 'locks', slug: 'saketebi', from: ['Замки и вскрытие дверей'], ka: 'საკეტები და კარის გაღება', ru: 'Замки и вскрытие дверей', en: 'Locks and door opening' },
  { code: 'tow', slug: 'evakuatori', from: ['Эвакуаторы'], ka: 'ევაკუატორი', ru: 'Эвакуаторы', en: 'Tow trucks' },
  { code: 'demolition', slug: 'demontaji', from: ['Демонтаж'], ka: 'დემონტაჟი', ru: 'Демонтаж', en: 'Demolition' },
  { code: 'glass', slug: 'minis-xelosani', from: ['Стекольщики'], ka: 'მინის ხელოსნები', ru: 'Стекольщики', en: 'Glaziers' },
  { code: 'electric', slug: 'eleqtrikosi', from: ['Электрики', 'Электрика'], ka: 'ელექტრიკოსები', ru: 'Электрики', en: 'Electricians' },
  { code: 'plumbing', slug: 'santeqnikosi', from: ['Сантехника и протечки'], ka: 'სანტექნიკოსები', ru: 'Сантехники', en: 'Plumbers' },
  { code: 'heating', slug: 'gatboba-gazi', from: ['Отопление и котлы', 'Газ, колонки, водонагреватели'],
    ka: 'გათბობა, ქვაბები და გაზი', ru: 'Отопление, котлы и газ', en: 'Heating, boilers and gas' },
  { code: 'tiles', slug: 'kafeli', from: ['Плитка и камень'], ka: 'კაფელ-მეტლახის დაგება', ru: 'Плиточники', en: 'Tilers' },
  { code: 'plaster', slug: 'lesva-shegebva', from: ['Штукатурка, шпаклёвка, покраска, обои'],
    ka: 'ლესვა, შეღებვა, შპალერი', ru: 'Штукатурка, покраска, обои', en: 'Plastering, painting, wallpaper' },
  { code: 'builders', slug: 'msheneblebi', from: ['Стройка, кладка, монолит, бригады'], ka: 'მშენებლები და ბრიგადები', ru: 'Стройка и бригады', en: 'Builders and crews' },
  { code: 'renovation', slug: 'remonti', from: ['Ремонт под ключ'], ka: 'რემონტი გასაღებით', ru: 'Ремонт под ключ', en: 'Turnkey renovation' },
  { code: 'doors', slug: 'karebis-montaji', from: [], ka: 'კარების მონტაჟი', ru: 'Установка дверей', en: 'Door installation' },
  { code: 'windows', slug: 'kar-fanjara-xelosani', from: ['Окна и двери'], ka: 'კარ-ფანჯრის ხელოსნები', ru: 'Окна и двери', en: 'Windows and doors' },
  { code: 'roofing', slug: 'saxuravi', from: ['Кровля, навесы, водостоки'], ka: 'სახურავი და ფარდული', ru: 'Кровля и навесы', en: 'Roofing and canopies' },
  { code: 'stairs', slug: 'kibeebi', from: ['Лестницы'], ka: 'კიბეები', ru: 'Лестницы', en: 'Stairs' },
];
CATS.forEach(c => { c.slug = c.slug.toLowerCase(); });

// Объявления, попавшие в «спецтехнику», — по разделам по словам заголовка (решение 04.12). Заголовок может дать
// несколько разделов («автовышка с манипулятором»). Общие подписи из источника («Спецтехника с оператором Гиорги»,
// «Аренда оборудования у частника») раздела не дают; если ничего не подошло — остаётся machinery.
const MACHINERY_GENERIC = /спецтехник[а-яё]* с оператором|аренда оборудования у частника|услуги спецтехники|услуги строительной техники|^спецтехника$/i;
const MACHINERY_SPLIT = [
  ['climbers', /альпинист|высотн|ალპინისტ|სიმაღლ|rope access/i],
  ['lifts', /автовыш|вышк|вышек|подъ[её]мник|корзин|лифт|жираф|пионерк|ავტოკოშკ|კოშკ|ჟირაფ|კალათ|bucket truck|cherry picker/i],
  ['cranes', /кран|манипулятор|ამწე|მანიპულატორ|crane/i],
  ['tow', /эвакуатор|ევაკუატორ|tow truck/i],
  ['scaffold', /лесов|леса|строительн[а-яё]* лес|фасадн[а-яё]* лес|башенн[а-яё]* лес|подмост|опалубк|домкрат|данкрат|джек|стойк|балка|балки|фанер|ხარაჩო|ყალიბ|scaffold|formwork/i],
  ['rental', /компрессор|бетономешалк|перфоратор|виброплит|бетонолом|осушител|кондиционер|karcher|керхер|химчистк|концентратор|станок|станк|инвентар|генератор|металлоискател|инструмент|კომპრესორ|გენერატორ/i],
  ['junk', /мусор|хлам|ნაგავ|ნარჩენ/i],
  ['movers', /перевоз|грузовик|рефрижератор|фургон|лафет|грузчик|доставк|transit|volvo|გადაზიდ/i],
  ['demolition', /демонтаж|разруш/i],
  ['renovation', /ремонтн[а-яё]* работ/i],
  ['machinery', /экскаватор|бобк[эа]т|bobcat|jcb|трактор|кат(ок|ка)|погрузчик|manitou|მანიტო|ექსკავატორ|ბობკეტ|бетона|бетононасос|бетоновоз|миксер|насос|самосвал|спецтехник/i],
];
// Новые разделы и заголовки объявлений мастера из «спецтехники» (остальные разделы не трогаем).
function splitMachinery(m) {
  if (!m || m.registered || !Array.isArray(m.cats) || !m.cats.includes('machinery')) return m;
  const got = new Set();
  const titles = (m.titles || []).map(t => {
    if (!t || !(t.cats || []).includes('machinery')) return t;
    if (MACHINERY_GENERIC.test(t.text)) return { ...t, cats: (t.cats || []).filter(c => c !== 'machinery') };
    const codes = MACHINERY_SPLIT.filter(([, re]) => re.test(t.text)).map(([code]) => code);
    codes.forEach(c => got.add(c));
    return { ...t, cats: [...new Set([...(t.cats || []).filter(c => c !== 'machinery'), ...codes])] };
  });
  if (!got.size) got.add('machinery');
  return { ...m, titles, cats: [...new Set([...m.cats.filter(c => c !== 'machinery'), ...got])] };
}

// Город: в адресе — латиницей; на странице — «в Тбилиси». Тбилиси — без города в адресе.
const CITIES = {
  tbilisi: { from: 'Тбилиси', ka: 'თბილისი', kaIn: 'თბილისში', ru: 'Тбилиси', ruIn: 'в Тбилиси', en: 'Tbilisi' },
  batumi: { from: 'Батуми', ka: 'ბათუმი', kaIn: 'ბათუმში', ru: 'Батуми', ruIn: 'в Батуми', en: 'Batumi' },
  kutaisi: { from: 'Кутаиси', ka: 'ქუთაისი', kaIn: 'ქუთაისში', ru: 'Кутаиси', ruIn: 'в Кутаиси', en: 'Kutaisi' },
  rustavi: { from: 'Рустави', ka: 'რუსთავი', kaIn: 'რუსთავში', ru: 'Рустави', ruIn: 'в Рустави', en: 'Rustavi' },
};

// Список категории × город открыт поиску с MIN мастеров (правило 02.12: 3+ исполнителей).
const MIN = 3;

const ruN = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && !(b >= 12 && b <= 14) ? few : many; };
const COPY = {
  ka: {
    otherGroup: 'სხვა', catalogH1: (n, city) => `მომსახურების კატალოგი — ${n} ხელოსანი ${city}`, specialists: n => `${n} ხელოსანი`,
    byAgreement: 'შეთანხმებით', otherServices: 'სხვა სპეციალისტების მომსახურება', reached: n => `ზარებზე პასუხობს: ${n} (90 დღე)`,
    home: 'მთავარი', masters: 'ხელოსნები', master: 'ხელოსანი',
    h1: (cat, city) => `${cat} ${city}`, n: n => `${n} ხელოსანი`,
    privateTitle: 'კერძო ხელოსნები',
    intro: (cat, city, n) => `${n} კერძო ხელოსანი — ${cat.toLowerCase()} ${city}. მონაცემები მათი ღია განცხადებებიდან; ნომერი იხსნება SMS-კოდის შემდეგ.`,
    summary: ({ name, cats, city, years }) => `${name} — ${cats.toLowerCase()} ${city}.${years ? ` გამოცდილება: ${years} წელი.` : ''}`,
    works: 'რას აკეთებს', fromAd: 'განცხადებიდან', prices: 'ფასები, რომლებიც განცხადებაში ჰქონდა', areas: 'უბნები',
    unconfirmed: 'მონაცემები ხელოსნის ღია განცხადებიდან. პროფილი არ არის დადასტურებული — ფასი და პირობები დააზუსტეთ ზარისას.',
    show: 'ნომრის ნახვა', call: 'დარეკვა', why: 'ნომერი იხსნება SMS-კოდით: ასე ნომრებს ბოტები ვერ აგროვებენ.',
    phone: 'თქვენი ნომერი', getCode: 'კოდის მიღება', code: 'კოდი SMS-დან', open: 'ნომრის გახსნა', error: 'ვერ მოხერხდა. სცადეთ თავიდან.',
    me: 'ეს მე ვარ — წაშლა ან შესწორება', meText: 'დაგვიტოვეთ ნომერი, რომელიც ამ გვერდზეა — გადავამოწმებთ და წავშლით ან შევასწორებთ.',
    remove: 'წაშლა', fix: 'შესწორება', note: 'რა შევასწოროთ', send: 'გაგზავნა', done: 'მივიღეთ. გადავამოწმებთ და გავასწორებთ.',
    others: 'სხვა ხელოსნები', onXtender: 'xtender-ზე', verified: 'ხელოსანი დაკავშირებულია xtender-თან: პროფილი თავად შეავსო. ფასი და პირობები დააზუსტეთ ზარისას.', langs: 'საუბრობს', ask: 'არ გინდათ რეკვა? დატოვეთ განაცხადი — ხელოსნები თავად დაგირეკავენ', askBtn: 'განაცხადის დატოვება', more: 'ყველა', unnamed: 'ხელოსანი', years: y => `${y} წლის გამოცდილება`, from: v => `${v} ₾-დან`,
    seoTitle: (cat, city, n, avg) => `${cat} ${city}: ${n} ხელოსანი${avg ? `, საშუალო შეფასება ${avg}` : ''} — შეფასებები და ფასები | xtender.ge`,
    seoDescription: (cat, city, n, from, reviews, avg) => `${cat} ${city}${from ? ` — ${from}` : ''}.${reviews ? ` ${reviews} შეფასება, საშუალო ${avg}.` : ''} ${n} ხელოსანი — აირჩიეთ ფასით, შეფასებით და გამოცდილებით xtender.ge-ზე.`,
    side: { all: 'ყველა', filter: 'ფილტრი', xt: 'მხოლოდ xtender-ზე', price: 'ფასით', city: 'ქალაქი', join: 'ხელოსანი ხართ? დაემატეთ xtender-ს', none: 'ამ ფილტრით ამ გვერდზე არავინაა' }, page: n => `გვერდი ${n}`, searchedTitle: 'ხალხი ეძებდა მსგავსს', faqTitle: 'ხშირი კითხვები', found: n => `ნაპოვნია: ${n}`, reset: 'ყველა',
    faq: ({ cat, where, n, registered, from, mid, reviews, avg }) => [
      [`რამდენი ხელოსანია ${where} — „${cat}“?`, `xtender.ge-ზე ${n} ხელოსანია${registered ? `, მათგან ${registered} თავად დარეგისტრირდა და ავსებს პროფილს` : ''}.`],
      [`რა ღირს „${cat.toLowerCase()}“ ${where}?`, mid ? `განცხადებებში ფასი ჩვეულებრივ ${mid[0]}–${mid[1]} ₾-ია${from ? `, ყველაზე დაბალი — ${from}` : ''}. ზუსტ ფასს ხელოსანი ზარისას გეტყვით.` : from ? `ფასები იწყება ${from}. ზუსტ ფასს ხელოსანი ზარისას გეტყვით.` : 'ფასი დამოკიდებულია სამუშაოზე — დააზუსტეთ ზარისას.'],
      ['როგორ ავირჩიოთ ხელოსანი?', `ნახეთ შეფასებები${reviews ? ` (სულ ${reviews}, საშუალო ${avg})` : ''}, ფასი „-დან“, გამოცდილება და რას აკეთებს განცხადების მიხედვით. „დაკავშირებულია xtender-თან“ — ხელოსანმა პროფილი თავად შეავსო.`],
      ['როგორ დავუკავშირდე?', 'დააჭირეთ „დარეკვა“ ან WhatsApp — ნომერი იხსნება SMS-კოდის შემდეგ. ხელოსანს პირდაპირ ურეკავთ, xtender საკომისიოს არ იღებს.'],
    ],
    leadTitle: (lead, city, from, name) => `${lead} ${city}${from ? ' — ' + from : ''}${name ? ' · ' + name : ''} | xtender.ge`,
    cardTitle: (name, cat, city) => `${name} — ${cat.toLowerCase()} ${city} | xtender.ge`,
  },
  ru: {
    otherGroup: 'Разное', catalogH1: (n, city) => `Каталог услуг из ${n} ${ruN(n, 'мастера', 'мастеров', 'мастеров')} ${city}`, specialists: n => `${n} ${ruN(n, 'мастер', 'мастера', 'мастеров')}`,
    byAgreement: 'по договорённости', otherServices: 'Услуги других специалистов', reached: n => `Дозвонились: ${n} ${ruN(n, 'раз', 'раза', 'раз')} за 90 дней`,
    home: 'Главная', masters: 'Мастера', master: 'Мастер',
    h1: (cat, city) => `${cat} ${city}`, n: n => `мастеров: ${n}`,
    privateTitle: 'Частные мастера',
    intro: (cat, city, n) => `Частные мастера (${n}) — ${cat.toLowerCase()} ${city}. Данные из их открытых объявлений; номер открывается после кода из SMS.`,
    summary: ({ name, cats, city, years }) => `${name} — ${cats.toLowerCase()} ${city}.${years ? ` Опыт: ${years} лет.` : ''}`,
    works: 'Что делает', fromAd: 'из объявления', prices: 'Цены, которые он называл в объявлении', areas: 'Районы',
    unconfirmed: 'Данные из открытого объявления мастера. Профиль не подтверждён — цену и условия уточните при звонке.',
    show: 'Показать номер', call: 'Позвонить', why: 'Номер открывается по коду из SMS — так его не соберут боты.',
    phone: 'Ваш номер', getCode: 'Получить код', code: 'Код из SMS', open: 'Открыть номер', error: 'Не получилось. Попробуйте ещё раз.',
    me: 'Это я — удалить или исправить', meText: 'Оставьте номер, указанный на этой странице: проверим и удалим или исправим.',
    remove: 'Удалить', fix: 'Исправить', note: 'Что исправить', send: 'Отправить', done: 'Получили. Проверим и исправим.',
    others: 'Другие мастера', onXtender: 'на xtender', verified: 'Исполнитель подключён к xtender, профиль заполнил сам. Цену и условия уточните при звонке.', langs: 'Говорит', ask: 'Не хотите обзванивать? Оставьте заявку — мастера позвонят сами', askBtn: 'Оставить заявку', more: 'Все', unnamed: 'Мастер', years: y => `опыт ${y} лет`, from: v => `от ${v} ₾`,
    seoTitle: (cat, city, n, avg) => `${cat} ${city}: ${n} ${ruN(n, 'мастер', 'мастера', 'мастеров')}${avg ? ` со средним рейтингом ${avg}` : ''} с отзывами и ценами | xtender.ge`,
    seoDescription: (cat, city, n, from, reviews, avg) => `${cat}${from ? ` ${from}` : ''} ${city}.${reviews ? ` ${reviews} ${ruN(reviews, 'отзыв', 'отзыва', 'отзывов')}, средний рейтинг ${avg}.` : ''} ${n} ${ruN(n, 'мастер', 'мастера', 'мастеров')} — выбирайте по ценам, рейтингам и отзывам на xtender.ge.`,
    side: { all: 'Все', filter: 'Фильтр', xt: 'Только подключённые к xtender', price: 'С ценой', city: 'Город', join: 'Вы мастер? Добавьтесь на xtender', none: 'На этой странице таких нет' }, page: n => `страница ${n}`, searchedTitle: 'Люди искали похожее', faqTitle: 'Вы часто спрашиваете', found: n => `Найдено: ${n}`, reset: 'Все',
    faq: ({ cat, where, n, registered, from, mid, reviews, avg }) => [
      [`Сколько ${where} мастеров «${cat}»?`, `На xtender.ge ${n} ${ruN(n, 'мастер', 'мастера', 'мастеров')}${registered ? `, из них ${registered} зарегистрировались сами и ведут свой профиль` : ''}.`],
      [`Сколько стоит «${cat.toLowerCase()}» ${where}?`, mid ? `В объявлениях обычно ${mid[0]}–${mid[1]} ₾${from ? `, самая низкая цена — ${from}` : ''}. Точную цену мастер назовёт по телефону.` : from ? `Цены начинаются ${from}. Точную цену мастер назовёт по телефону.` : 'Цена зависит от работы — уточните при звонке.'],
      ['Как выбрать мастера?', `Смотрите отзывы${reviews ? ` (всего ${reviews}, средний рейтинг ${avg})` : ''}, цену «от», опыт и что он делает по объявлению. Отметка «на xtender» — мастер сам заполнил профиль.`],
      ['Как связаться с мастером?', 'Нажмите «Позвонить» или WhatsApp — номер откроется после кода из SMS. Звоните мастеру напрямую, xtender комиссию не берёт.'],
    ],
    leadTitle: (lead, city, from, name) => `${lead} ${city}${from ? ' — ' + from : ''}${name ? ' · ' + name : ''} | xtender.ge`,
    cardTitle: (name, cat, city) => `${name} — ${cat.toLowerCase()} ${city} | xtender.ge`,
  },
  en: {
    otherGroup: 'Other', catalogH1: (n, city) => `Service catalog: ${n} tradespeople in ${city}`, specialists: n => `${n} tradespeople`,
    byAgreement: 'by agreement', otherServices: 'Other services', reached: n => `Answered calls: ${n} in 90 days`,
    home: 'Home', masters: 'Tradespeople', master: 'Tradesperson',
    h1: (cat, city) => `${cat} in ${city}`, n: n => `${n} tradespeople`,
    privateTitle: 'Independent tradespeople',
    intro: (cat, city, n) => `${n} independent tradespeople — ${cat.toLowerCase()} in ${city}. Details from their public ads; the number opens after an SMS code.`,
    summary: ({ name, cats, city, years }) => `${name} — ${cats.toLowerCase()} in ${city}.${years ? ` ${years} years of experience.` : ''}`,
    works: 'What they do', fromAd: 'from the ad', prices: 'Prices quoted in the ad', areas: 'Districts',
    unconfirmed: 'Details from the tradesperson’s public ad. Profile not confirmed — check price and terms when you call.',
    show: 'Show number', call: 'Call', why: 'The number opens with an SMS code so bots cannot harvest it.',
    phone: 'Your number', getCode: 'Get code', code: 'Code from SMS', open: 'Open number', error: 'Something went wrong. Try again.',
    me: 'This is me — remove or correct', meText: 'Leave the number shown on this page: we will check and remove or correct it.',
    remove: 'Remove', fix: 'Correct', note: 'What to correct', send: 'Send', done: 'Received. We will check and fix it.',
    others: 'Other tradespeople', onXtender: 'on xtender', verified: 'This provider joined xtender and filled in the profile. Check price and terms when you call.', langs: 'Speaks', ask: 'Rather not call around? Post a request — tradespeople will call you', askBtn: 'Post a request', more: 'All', unnamed: 'Tradesperson', years: y => `${y} years of experience`, from: v => `from ${v} ₾`,
    seoTitle: (cat, city, n, avg) => `${cat} in ${city}: ${n} ${n === 1 ? 'tradesperson' : 'tradespeople'}${avg ? `, average rating ${avg}` : ''} with reviews and prices | xtender.ge`,
    seoDescription: (cat, city, n, from, reviews, avg) => `${cat}${from ? ` ${from}` : ''} in ${city}.${reviews ? ` ${reviews} reviews, average rating ${avg}.` : ''} ${n} tradespeople — compare prices, ratings and reviews on xtender.ge.`,
    side: { all: 'All', filter: 'Filter', xt: 'Only on xtender', price: 'With price', city: 'City', join: 'Are you a pro? Join xtender', none: 'Nobody on this page matches' }, page: n => `page ${n}`, searchedTitle: 'People also searched', faqTitle: 'Frequently asked questions', found: n => `Found: ${n}`, reset: 'All',
    faq: ({ cat, where, n, registered, from, mid, reviews, avg }) => [
      [`How many ${cat.toLowerCase()} tradespeople are there in ${where}?`, `xtender.ge lists ${n}${registered ? `, ${registered} of them signed up and keep their own profile` : ''}.`],
      [`How much does ${cat.toLowerCase()} cost in ${where}?`, mid ? `Ads usually quote ${mid[0]}–${mid[1]} ₾${from ? `, the lowest is ${from}` : ''}. The tradesperson will give the exact price on the phone.` : from ? `Prices start ${from}. The tradesperson will give the exact price on the phone.` : 'It depends on the job — ask when you call.'],
      ['How do I choose?', `Check reviews${reviews ? ` (${reviews} in total, average ${avg})` : ''}, the starting price, experience and what they do. “On xtender” means the tradesperson filled in the profile.`],
      ['How do I contact them?', 'Tap “Call” or WhatsApp — the number opens after an SMS code. You call directly; xtender takes no commission.'],
    ],
    leadTitle: (lead, city, from, name) => `${lead} in ${city}${from ? ' — ' + from : ''}${name ? ' · ' + name : ''} | xtender.ge`,
    cardTitle: (name, cat, city) => `${name} — ${cat.toLowerCase()} in ${city} | xtender.ge`,
  },
};

module.exports = { CATS, CITIES, MIN, COPY, splitMachinery };

// ── Иерархия как у Яндекс Исполнителей (Артур 04.12: «один в один») ──
// Адрес: /khelosnebi[/<город не Тбилиси>]/<большой раздел>/<раздел>[/<услуга>]. Старые /khelosnebi/<раздел>[/<город>] —
// переадресация 301 (routes/public.routes.js). Большие разделы — config/home-groups.js.
const GROUP_SLUG = { move: 'gadazidva-da-tvirti', repair: 'binis-remonti', home: 'xelosani-saxlshi', furniture: 'aveji-da-teqnika',
  cleaning: 'dasuftaveba-da-qimtsmenda', other: 'sxva' };
// Услуги третьего уровня: мастер попадает в услугу, если заголовок его объявления подходит под re (по исходному тексту и
// русскому переводу). Страница услуги открыта поиску от MIN мастеров. Грузинский — вычитать владельцу.
const SERVICES = [
  ['movers', 'binis-gadazidva', /квартирн|переезд|გადასვლ|ბინის გადაზიდ/i, 'ბინის გადაზიდვა', 'Квартирный переезд', 'Apartment moving'],
  ['movers', 'avejis-gadazidva', /мебел|ავეჯ/i, 'ავეჯის გადაზიდვა', 'Перевозка мебели', 'Furniture moving'],
  ['movers', 'mtvirtavebi', /грузчик|მტვირთავ/i, 'მტვირთავები', 'Услуги грузчиков', 'Movers (labour)'],
  ['movers', 'tvirtis-gadazidva', /грузоперевоз|перевозк\w* груз|грузовик|ტვირთ/i, 'ტვირთის გადაზიდვა', 'Грузоперевозки', 'Cargo transport'],
  ['plumbing', 'kanalizaciis-gacmenda', /канализ|засор|კანალიზაც/i, 'კანალიზაციის გაწმენდა', 'Прочистка канализации', 'Drain cleaning'],
  ['plumbing', 'onkanis-shecvla', /смесител|кран|ონკან/i, 'ონკანის შეცვლა', 'Замена смесителя', 'Faucet replacement'],
  ['plumbing', 'unitazis-montaji', /унитаз|უნიტაზ/i, 'უნიტაზის მონტაჟი', 'Установка унитаза', 'Toilet installation'],
  ['plumbing', 'boileris-montaji', /бойлер|водонагрев|ბოილერ/i, 'ბოილერის მონტაჟი', 'Установка бойлера', 'Water heater installation'],
  ['electric', 'gayvaniloba', /проводк|გაყვანილობ/i, 'ელექტროგაყვანილობა', 'Электропроводка', 'Wiring'],
  ['electric', 'rozetebi', /розетк|выключател|როზეტ/i, 'როზეტები და ჩამრთველები', 'Розетки и выключатели', 'Sockets and switches'],
  ['electric', 'chaghebi', /люстр|светильник|освещен|ჭაღ|განათებ/i, 'ჭაღები და განათება', 'Люстры и освещение', 'Lighting installation'],
  ['heating', 'qvabis-shekeTeba', /котл|котёл|ქვაბ/i, 'ქვაბის შეკეთება და მონტაჟი', 'Ремонт и установка котлов', 'Boiler repair and installation'],
  ['heating', 'radiatorebi', /радиатор|батаре|რადიატორ/i, 'რადიატორები', 'Радиаторы отопления', 'Radiators'],
  ['heating', 'gazis-xelosani', /газ|колонк|გაზ/i, 'გაზის ხელოსანი', 'Газовщик', 'Gas fitter'],
  ['aircon', 'kondicioneris-montaji', /установк|монтаж|მონტაჟ/i, 'კონდიციონერის მონტაჟი', 'Установка кондиционера', 'AC installation'],
  ['aircon', 'kondicioneris-shekeTeba', /ремонт|заправ|чистк|შეკეთებ|დატენ/i, 'კონდიციონერის შეკეთება', 'Ремонт и заправка кондиционера', 'AC repair and refill'],
  ['appliances', 'sarecxi-manqana', /стиральн|სარეცხ/i, 'სარეცხი მანქანის შეკეთება', 'Ремонт стиральных машин', 'Washing machine repair'],
  ['appliances', 'macivari', /холодильн|მაცივ/i, 'მაცივრის შეკეთება', 'Ремонт холодильников', 'Fridge repair'],
  ['machinery', 'ekskavatori', /экскаватор|jcb|ექსკავატორ/i, 'ექსკავატორის ქირაობა', 'Аренда экскаватора', 'Excavator hire'],
  ['machinery', 'bobkati', /бобк[эа]т|bobcat|ბობკეტ/i, 'ბობკეტის ქირაობა', 'Аренда бобкэта', 'Bobcat hire'],
  ['machinery', 'satkepni', /кат(ок|ка)|სატკეპნ/i, 'სატკეპნის ქირაობა', 'Аренда катка', 'Roller hire'],
  ['machinery', 'tvitmcleli', /самосвал|თვითმცლელ/i, 'თვითმცლელის ქირაობა', 'Аренда самосвала', 'Dump truck hire'],
  ['lifts', 'avtokoshkis-qiraoba', /автовыш|вышк|вышек|корзин|კალათ|კოშკ/i, 'ავტოკოშკის ქირაობა', 'Аренда автовышки', 'Bucket truck hire'],
  ['lifts', 'jirafi', /жираф|лифт|ჟირაფ|ლიფტ/i, 'ტვირთის ლიფტი (ჟირაფი)', 'Грузовой подъёмник «жираф»', 'Cargo hoist'],
  ['cleaning', 'remontis-shemdeg', /после ремонт|სარემონტო|რემონტის შემდეგ/i, 'დალაგება რემონტის შემდეგ', 'Уборка после ремонта', 'Post-renovation cleaning'],
  ['cleaning', 'binis-dalageba', /квартир|генеральн|ბინ/i, 'ბინის დალაგება', 'Уборка квартир', 'Apartment cleaning'],
  ['handyman', 'avejis-awyoba', /сборк|собрат|აწყობ/i, 'ავეჯის აწყობა', 'Сборка мебели', 'Furniture assembly'],
  ['handyman', 'televizoris-dakideba', /телевизор|полк|повес|ტელევიზორ|თარო/i, 'ტელევიზორის და თაროს დაკიდება', 'Повесить телевизор или полку', 'TV and shelf mounting'],
  ['tiles', 'abazanis-kafeli', /ванн|санузл|აბაზან/i, 'აბაზანის მოპირკეთება', 'Плитка в ванной', 'Bathroom tiling'],
  ['plaster', 'kedlebis-shegebva', /покрас|маляр|შეღებ/i, 'კედლების შეღებვა', 'Покраска стен', 'Wall painting'],
  ['plaster', 'shpaleri', /обо[ий]|შპალერ/i, 'შპალერის გაკვრა', 'Поклейка обоев', 'Wallpapering'],
  ['doors', 'mdf-karebi', /мдф|mdf|мдп|მდფ|ემდეეფ|ემდეფ|ენდეეფ|ენდიეფ/i, 'მდფ კარების მონტაჟი', 'Установка МДФ-дверей', 'MDF door installation'],
  ['doors', 'karis-gadachra', /подрез|по высоте|გადაჭრ|სიმაღლეზე|სიმაღლეში/i, 'კარის გადაჭრა და მორგება', 'Подрезка и подгонка двери', 'Door trimming and fitting'],
  ['doors', 'plintusi', /плинтус|პლინტუს/i, 'პლინტუსის მონტაჟი', 'Установка плинтуса', 'Skirting board installation'],
  ['floors', 'laminati', /ламинат|ლამინატ/i, 'ლამინატის დაგება', 'Укладка ламината', 'Laminate laying'],
].map(([cat, slug, re, ka, ru, en]) => ({ cat, slug, re, ka, ru, en }));

module.exports.GROUP_SLUG = GROUP_SLUG;
module.exports.SERVICES = SERVICES;

// ── Как у Яндекс Исполнителей, 05.12 (Артур: «один в один» по устройству; вид и тексты свои) ──
// Районы Тбилиси — те же 10, что в таблице districts (schema.sql), адрес фильтра ?d=<slug>. Район мастера: из источника
// объявления (поле districts), из заголовков объявления (название района в тексте) и у подключённых — master_districts.
// Слово целиком: перед ним не буква (грузинское «ვაკეთებ» — «делаю», не Ваке). Корни без окончаний: საბურთალოზე, Сабуртало.
const W = src => new RegExp('(?<!\\p{L})(?:' + src + ')', 'iu');
const DISTRICTS = [
  ['vake', 'ვაკე', 'Ваке', 'Vake', W('ვაკ(?:ე(?!თ)|ის(?!\\p{L})|იდან)|ваке(?!\\p{L})|vake(?!\\p{L})')],
  ['saburtalo', 'საბურთალო', 'Сабуртало', 'Saburtalo', W('საბურთალ|сабуртал|saburtal')],
  ['mtatsminda', 'მთაწმინდა', 'Мтацминда', 'Mtatsminda', W('მთაწმინდ|мтацминд|mtatsmind')],
  ['old-tbilisi', 'ძველი თბილისი', 'Старый Тбилиси', 'Old Tbilisi', W('ძველ(ი|ს) თბილის|стар(ый|ом|ого) (город|тбилиси)|old (town|tbilisi)')],
  ['isani', 'ისანი', 'Исани', 'Isani', W('ისან(ი|ში|ზე|იდან|ის)(?!\\p{L})|исани|isani')],
  ['samgori', 'სამგორი', 'Самгори', 'Samgori', W('სამგორ|самгори|samgori')],
  ['chughureti', 'ჩუღურეთი', 'Чугурети', 'Chughureti', W('ჩუღურეთ|чугурет|chughuret')],
  ['didube', 'დიდუბე', 'Дидубе', 'Didube', W('დიდუბ|дидубе|didube')],
  ['nadzaladevi', 'ნაძალადევი', 'Надзаладеви', 'Nadzaladevi', W('ნაძალადევ|надзаладев|nadzaladev')],
  ['gldani', 'გლდანი', 'Глдани', 'Gldani', W('გლდან|глдан|gldan')],
].map(([slug, ka, ru, en, re]) => ({ slug, ka, ru, en, re }));
// Районы из текста (строка источника или заголовок объявления) → slug-и по порядку списка.
const districtsIn = (...texts) => { const s = texts.filter(Boolean).join(' '); return DISTRICTS.filter(d => d.re.test(s)).map(d => d.slug); };

// «Выезд на дом» — фильтр там, где работают и у себя, и у клиента (мастерская, цех, химчистка, прокат). В остальных
// разделах мастер и так приходит к клиенту — фильтр там не нужен и не показывается.
const VISIT_CATS = ['appliances', 'furniture', 'drycleaning', 'welding', 'glass', 'locks', 'rental'];
const VISIT_RE = /выезд|на дом|на мест|приед|გამოძახ|ადგილზე|მისვლ|მოვალ|ბინაზე|სახლში|call[- ]?out|home visit|on[- ]site/i;

// «Предложить заказ» (кнопка у каждого мастера, как у Яндекса): ведёт в форму заявки. Заявки сейчас разбираем только по
// переезду, грузчикам и мусору (решение 04.12), поэтому кнопка — только в этих разделах. Куда вести в остальных — решает
// Артур (вопрос 05.12); до решения кнопки там нет, чтобы она не вела в никуда.
const ORDER_CATS = ['movers', 'junk'];

// Подписи нового (грузинский — вычитать Артуру).
const UI = {
  ka: {
    order: 'შეკვეთის შეთავაზება', menu: { find: 'ხელოსნის პოვნა', orders: 'ჩემი შეკვეთები', join: 'გახდით შემსრულებელი' },
    f: { title: 'ფილტრი', visit: 'მოდის სახლში', type: 'შემსრულებლის ტიპი', person: 'კერძო ხელოსანი', company: 'კომპანია', place: 'უბანი', anyPlace: 'ნებისმიერი უბანი',
      checked: 'შემოწმებულია მოდერატორის მიერ', price: 'ფასით', apply: 'ჩვენება', reset: 'ფილტრის მოხსნა', none: 'ამ ფილტრით ხელოსანი ვერ მოიძებნა', found: n => `ფილტრით: ${n}` },
    checked: 'შემოწმებულია', visit: 'მოდის სახლში', areas: 'სად მუშაობს', areasNone: 'უბნები არ არის მითითებული',
    services: 'მომსახურება და ფასები', works: 'სამუშაოს მაგალითები', more: 'სრულად', similar: 'მსგავსი შემსრულებლები', allPeople: 'ყველა შემსრულებელი',
    photoSoon: 'ფოტო', rateBox: 'იმუშავეთ ამ ხელოსანთან?', rateText: 'შეფასებას ტოვებს ის, ვინც xtender-ზე გახსნა ნომერი.',
    homeCards: 'მიანდეთ საქმე ხელოსნებს',
    claimed: 'გვერდი დაადასტურა ხელოსანმა', moreN: n => 'კიდევ ' + n,
    waOrder: cat => 'გამარჯობა! თქვენი ნომერი ვიპოვე xtender.ge-ზე. მინდა შემოგთავაზოთ შეკვეთა' + (cat ? ' (' + cat + ')' : '') + ': ',
    own: { ask: 'ეს თქვენი გვერდია?', askText: 'დაადასტურეთ ნომერი SMS კოდით და დაამატეთ თქვენი ფოტო და სამუშაოს მაგალითები.', open: 'დადასტურება და ფოტოს დამატება',
      notOwner: 'ეს ნომერი არ ემთხვევა ამ გვერდის ნომერს.', title: 'თქვენი გვერდი', photo: 'თქვენი ფოტო', photoBtn: 'ფოტოს ატვირთვა', works: 'სამუშაოს მაგალითები',
      caption: 'რა გააკეთეთ (მაგ.: სამზარეულოს ავეჯის აწყობა)', price: 'ფასი, ₾ (არასავალდებულო)', add: 'დამატება', del: 'წაშლა',
      pending: 'შემოწმებაზეა', approved: 'გამოქვეყნებულია', rule: 'ფოტო გამოჩნდება მოდერატორის შემოწმების შემდეგ. ტელეფონის ნომერი წარწერაში არ შეიძლება.',
      sending: 'იტვირთება…', sent: 'გაიგზავნა შემოწმებაზე.', errors: { file: 'ატვირთეთ ფოტო (JPG, PNG ან WEBP).', phone_in_text: 'წაშალეთ ტელეფონის ნომერი წარწერიდან.', limit: 'ზღვარს მიაღწიეთ.', send: 'ვერ მოხერხდა, სცადეთ თავიდან.' } },
  },
  ru: {
    order: 'Предложить заказ', menu: { find: 'Найти специалиста', orders: 'Мои заказы', join: 'Стать исполнителем' },
    f: { title: 'Фильтр', visit: 'Выезд на дом', type: 'Тип исполнителя', person: 'Частное лицо', company: 'Компания', place: 'Район', anyPlace: 'Любой район',
      checked: 'Проверен модератором', price: 'С ценой', apply: 'Показать', reset: 'Сбросить фильтр', none: 'С таким фильтром мастеров нет', found: n => `По фильтру: ${n}` },
    checked: 'Проверен', visit: 'Выезд на дом', areas: 'Где работает', areasNone: 'Районы не указаны',
    services: 'Услуги и цены', works: 'Примеры работ', more: 'Читать ещё', similar: 'Похожие исполнители', allPeople: 'Все исполнители',
    photoSoon: 'Фото', rateBox: 'Работали с этим мастером?', rateText: 'Отзыв оставляет тот, кто открыл номер на xtender.',
    homeCards: 'Поручите дела мастерам',
    claimed: 'Страница подтверждена мастером', moreN: n => 'Ещё ' + n,
    waOrder: cat => 'გამარჯობა! თქვენი ნომერი ვიპოვე xtender.ge-ზე. მინდა შემოგთავაზოთ შეკვეთა' + (cat ? ' (' + cat + ')' : '') + ': ',
    own: { ask: 'Это ваша страница?', askText: 'Подтвердите номер кодом из SMS и добавьте своё фото и примеры работ.', open: 'Подтвердить и добавить фото',
      notOwner: 'Этот номер не совпадает с номером на странице.', title: 'Ваша страница', photo: 'Ваше фото', photoBtn: 'Загрузить фото', works: 'Примеры работ',
      caption: 'Что сделали (например: сборка кухни)', price: 'Цена, ₾ (необязательно)', add: 'Добавить', del: 'Удалить',
      pending: 'На проверке', approved: 'Опубликовано', rule: 'Фото появится после проверки модератором. Телефон в подписи указывать нельзя.',
      sending: 'Загружаем…', sent: 'Отправлено на проверку.', errors: { file: 'Загрузите фото (JPG, PNG или WEBP).', phone_in_text: 'Уберите номер телефона из подписи.', limit: 'Достигнут предел.', send: 'Не получилось, попробуйте ещё раз.' } },
  },
  en: {
    order: 'Offer a job', menu: { find: 'Find a pro', orders: 'My orders', join: 'Become a pro' },
    f: { title: 'Filter', visit: 'Comes to your home', type: 'Provider type', person: 'Individual', company: 'Company', place: 'District', anyPlace: 'Any district',
      checked: 'Checked by a moderator', price: 'With price', apply: 'Show', reset: 'Clear filter', none: 'Nobody matches this filter', found: n => `Matching: ${n}` },
    checked: 'Checked', visit: 'Comes to your home', areas: 'Where they work', areasNone: 'No districts given',
    services: 'Services and prices', works: 'Work examples', more: 'Read more', similar: 'Similar pros', allPeople: 'All pros',
    photoSoon: 'Photo', rateBox: 'Worked with this pro?', rateText: 'Only people who opened the number on xtender can leave a review.',
    homeCards: 'Get things done by pros',
    claimed: 'Page confirmed by the pro', moreN: n => n + ' more',
    waOrder: cat => 'გამარჯობა! თქვენი ნომერი ვიპოვე xtender.ge-ზე. მინდა შემოგთავაზოთ შეკვეთა' + (cat ? ' (' + cat + ')' : '') + ': ',
    own: { ask: 'Is this your page?', askText: 'Confirm your number with an SMS code and add your photo and work examples.', open: 'Confirm and add photos',
      notOwner: 'This number does not match the number on this page.', title: 'Your page', photo: 'Your photo', photoBtn: 'Upload photo', works: 'Work examples',
      caption: 'What you did (e.g. kitchen assembly)', price: 'Price, ₾ (optional)', add: 'Add', del: 'Delete',
      pending: 'Under review', approved: 'Published', rule: 'Photos appear after a moderator checks them. No phone numbers in captions.',
      sending: 'Uploading…', sent: 'Sent for review.', errors: { file: 'Upload a photo (JPG, PNG or WEBP).', phone_in_text: 'Remove the phone number from the caption.', limit: 'Limit reached.', send: 'Something went wrong, try again.' } },
  },
};

module.exports.DISTRICTS = DISTRICTS;
module.exports.districtsIn = districtsIn;
module.exports.VISIT_CATS = VISIT_CATS;
module.exports.VISIT_RE = VISIT_RE;
module.exports.ORDER_CATS = ORDER_CATS;
module.exports.UI = UI;
