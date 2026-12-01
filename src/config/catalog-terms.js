// Словарь каталога компаний (docs/company-catalog.md). Факты с сайта компании хранятся кодами (outreach_prospects.facts),
// а на страницу выходят на её языке из этого словаря — три языка без машинного перевода и без копии чужого текста.
// Грузинский — вычитать владельцу.
const PRICE = {
  small_move: { ka: 'მცირე გადაზიდვა', ru: 'Небольшой переезд', en: 'Small move' },
  furniture: { ka: 'ავეჯის გადაზიდვა', ru: 'Перевозка мебели', en: 'Furniture moving' },
  cargo: { ka: 'ტვირთის გადაზიდვა', ru: 'Перевозка груза', en: 'Cargo transport' },
  transport_only: { ka: 'მხოლოდ ტრანსპორტირება', ru: 'Только перевозка, без грузчиков', en: 'Transport only, no movers' },
  van_2movers: { ka: 'მანქანა და ორი მტვირთავი', ru: 'Машина и два грузчика', en: 'Van and two movers' },
  movers_hour: { ka: 'მტვირთავები, საათი', ru: 'Грузчики, час', en: 'Movers, per hour' },
  mover_person_hour: { ka: 'მტვირთავი, ერთი ადამიანი, საათი', ru: 'Грузчик, один человек, час', en: 'Mover, one person, per hour' },
  minivan: { ka: 'მინივენი ქალაქში', ru: 'Минивэн по городу', en: 'Minivan in the city' },
  sprinter: { ka: 'სპრინტერი ქალაქში', ru: 'Спринтер по городу', en: 'Sprinter in the city' },
  truck: { ka: 'დიდი სატვირთო', ru: 'Большой грузовик', en: 'Large truck' },
  flat: { ka: 'ბინის გადაზიდვა', ru: 'Квартирный переезд', en: 'Apartment move' },
  flat_1: { ka: 'ერთოთახიანი ბინა', ru: 'Однокомнатная квартира', en: 'One-room apartment' },
  flat_2: { ka: 'ოროთახიანი ბინა', ru: 'Двухкомнатная квартира', en: 'Two-room apartment' },
  office: { ka: 'ოფისის გადაზიდვა', ru: 'Офисный переезд', en: 'Office move' },
  debris: { ka: 'ნარჩენების გატანა', ru: 'Вывоз мусора', en: 'Debris removal' },
  junk_car: { ka: 'ნაგვის გატანა, მანქანა', ru: 'Вывоз мусора, машина', en: 'Junk removal, per truck' },
  demolition_m2: { ka: 'დემონტაჟი, მ²', ru: 'Демонтаж, м²', en: 'Demolition, per m²' },
  storage_month: { ka: 'ნივთების შენახვა, თვე', ru: 'Хранение вещей, месяц', en: 'Storage, per month' },
  pickup_once: { ka: 'ნაგვის ერთჯერადი გატანა', ru: 'Разовый вывоз мусора', en: 'One-time garbage pickup' },
  pickup_month: { ka: 'ნაგვის გატანის გამოწერა, თვე', ru: 'Подписка на вывоз мусора, месяц', en: 'Garbage pickup plan, per month' },
};

const AREA = {
  tbilisi_all: { ka: 'თბილისის ყველა უბანი', ru: 'все районы Тбилиси', en: 'all Tbilisi districts' },
  tbilisi_suburbs: { ka: 'თბილისის შემოგარენი', ru: 'пригороды Тбилиси', en: 'Tbilisi suburbs' },
  rustavi: { ka: 'რუსთავი', ru: 'Рустави', en: 'Rustavi' },
  mtskheta: { ka: 'მცხეთა', ru: 'Мцхета', en: 'Mtskheta' },
  gori: { ka: 'გორი', ru: 'Гори', en: 'Gori' },
  sagarejo: { ka: 'საგარეჯო', ru: 'Сагареджо', en: 'Sagarejo' },
  marneuli: { ka: 'მარნეული', ru: 'Марнеули', en: 'Marneuli' },
  gardabani: { ka: 'გარდაბანი', ru: 'Гардабани', en: 'Gardabani' },
  kaspi: { ka: 'კასპი', ru: 'Каспи', en: 'Kaspi' },
  batumi: { ka: 'ბათუმი', ru: 'Батуми', en: 'Batumi' },
  kutaisi: { ka: 'ქუთაისი', ru: 'Кутаиси', en: 'Kutaisi' },
  zugdidi: { ka: 'ზუგდიდი', ru: 'Зугдиди', en: 'Zugdidi' },
  georgia: { ka: 'მთელი საქართველო', ru: 'вся Грузия', en: 'all of Georgia' },
  regions: { ka: 'რეგიონები — შეთანხმებით', ru: 'регионы — по договорённости', en: 'regions — by arrangement' },
  route_tbilisi_batumi: { ka: 'რეისები თბილისი — ბათუმი', ru: 'рейсы Тбилиси — Батуми', en: 'Tbilisi — Batumi runs' },
};

const EXTRA = {
  heating: { ka: "გათბობა", ru: "отопление", en: "heating" },
  renovation: { ka: "რემონტი და სამშენებლო სამუშაოები", ru: "ремонт и строительные работы", en: "renovation and construction" },
  finishing: { ka: "მოპირკეთებითი სამუშაოები", ru: "отделочные работы", en: "finishing works" },
  building_materials: { ka: "სამშენებლო მასალები", ru: "стройматериалы", en: "building materials" },
  paints: { ka: "საღებავები", ru: "краски", en: "paints" },
  plumbing_goods: { ka: "სანტექნიკის მაღაზია", ru: "магазин сантехники", en: "plumbing goods shop" },
  electrical_goods: { ka: "ელექტროსაქონელი და განათება", ru: "электротовары и свет", en: "electrical goods and lighting" },
  tools: { ka: "ხელსაწყოები", ru: "инструмент", en: "tools" },
  doors_windows: { ka: "კარ-ფანჯარა", ru: "двери и окна", en: "doors and windows" },
  tiles_goods: { ka: "კაფელ-მეტლახი", ru: "плитка", en: "tiles" },
  flooring: { ka: "ლამინატი და პარკეტი", ru: "ламинат и паркет", en: "flooring" },
  timber: { ka: "ხის მასალა", ru: "пиломатериалы", en: "timber" },
  metal: { ka: "ლითონი და არმატურა", ru: "металл и арматура", en: "metal and rebar" },
  cleaning: { ka: 'დასუფთავება', ru: 'уборка', en: 'cleaning' },
  cleaning_repair: { ka: 'რემონტის შემდგომი დასუფთავება', ru: 'уборка после ремонта', en: 'cleaning after renovation' },
  dry_cleaning: { ka: 'ავეჯის ქიმწმენდა', ru: 'химчистка мебели', en: 'furniture dry cleaning' },
  equipment_rental: { ka: 'სამშენებლო ტექნიკის გაქირავება', ru: 'аренда строительной техники', en: 'construction equipment rental' },
  plumbing: { ka: 'სანტექნიკა', ru: 'сантехника', en: 'plumbing' },
  electrical: { ka: 'ელექტრიკა', ru: 'электрика', en: 'electrical' },
  aircon: { ka: 'კონდიციონერები', ru: 'кондиционеры', en: 'air conditioners' },
  packing: { ka: 'შეფუთვა', ru: 'упаковка', en: 'packing' },
  assembly: { ka: 'ავეჯის დაშლა-აწყობა', ru: 'разборка и сборка мебели', en: 'furniture disassembly and assembly' },
  storage: { ka: 'ნივთების შენახვა', ru: 'хранение вещей', en: 'storage' },
  piano: { ka: 'პიანინოს გადატანა', ru: 'перевозка пианино', en: 'piano moving' },
  safe: { ka: 'სეიფის გადატანა', ru: 'перевозка сейфов', en: 'safe moving' },
  insurance: { ka: 'ტვირთის დაზღვევა', ru: 'страховка груза', en: 'cargo insurance' },
  crane_lift: { ka: 'ამწე ლიფტი', ru: 'мебельный подъёмник', en: 'furniture lift' },
  crane_truck: { ka: 'ამწიანი მანქანა', ru: 'машина с краном', en: 'crane truck' },
  evacuator: { ka: 'ევაკუატორი', ru: 'эвакуатор', en: 'tow truck' },
  demolition: { ka: 'დემონტაჟი', ru: 'демонтаж', en: 'demolition' },
  concrete_cutting: { ka: 'ბეტონის ჭრა და ბურღვა', ru: 'резка и сверление бетона', en: 'concrete cutting and drilling' },
  no_lift: { ka: 'სართულზე ატანა ლიფტის გარეშე', ru: 'подъём на этаж без лифта', en: 'stairs without a lift' },
  same_day: { ka: 'იმავე დღეს', ru: 'в тот же день', en: 'same day' },
  fast_start: { ka: 'მანქანა 30 წუთში', ru: 'машина за 30 минут', en: 'van within 30 minutes' },
  heavy: { ka: 'მძიმე ავეჯი', ru: 'тяжёлая мебель', en: 'heavy furniture' },
  long_distance: { ka: 'შორ მანძილზე', ru: 'на дальние расстояния', en: 'long distance' },
  weekends: { ka: 'შაბათ-კვირასაც', ru: 'и в выходные', en: 'weekends too' },
  offices: { ka: 'ოფისის გადაზიდვა', ru: 'офисные переезды', en: 'office moves' },
  construction_waste: { ka: 'სამშენებლო ნარჩენები', ru: 'строительный мусор', en: 'construction waste' },
};

const VEHICLE = {
  minivan: { ka: 'მინივენი', ru: 'минивэн', en: 'minivan' },
  sprinter: { ka: 'Mercedes Sprinter', ru: 'Mercedes Sprinter', en: 'Mercedes Sprinter' },
  transit: { ka: 'Ford Transit', ru: 'Ford Transit', en: 'Ford Transit' },
  isuzu: { ka: 'Isuzu', ru: 'Isuzu', en: 'Isuzu' },
  gazelle: { ka: 'გაზელი', ru: 'ГАЗель', en: 'GAZelle' },
  van: { ka: 'ფურგონი', ru: 'фургон', en: 'van' },
  truck: { ka: 'სატვირთო', ru: 'грузовик', en: 'truck' },
  eurotruck: { ka: 'ევროფურა', ru: 'еврофура', en: 'semi-trailer truck' },
};

const DAYS = {
  'mon-fri': { ka: 'ორშ–პარ', ru: 'Пн–Пт', en: 'Mon–Fri' },
  'mon-sat': { ka: 'ორშ–შაბ', ru: 'Пн–Сб', en: 'Mon–Sat' },
  'mon-sun': { ka: 'ყოველდღე', ru: 'Ежедневно', en: 'Daily' },
  sat: { ka: 'შაბ', ru: 'Сб', en: 'Sat' },
  sun: { ka: 'კვ', ru: 'Вс', en: 'Sun' },
};

const UNIT = {
  from: { ka: n => `${n} ₾-დან`, ru: n => `от ${n} ₾`, en: n => `from ${n} ₾` },
  range: { ka: (a, b) => `${a}–${b} ₾`, ru: (a, b) => `${a}–${b} ₾`, en: (a, b) => `${a}–${b} ₾` },
  exact: { ka: n => `${n} ₾`, ru: n => `${n} ₾`, en: n => `${n} ₾` },
  always: { ka: '24/7, ყოველდღე', ru: 'Круглосуточно, без выходных', en: '24/7, every day' },
  kg: { ka: n => `${n} კგ-მდე`, ru: n => `до ${n} кг`, en: n => `up to ${n} kg` },
  t: { ka: n => `${n} ტ-მდე`, ru: n => `до ${n} т`, en: n => `up to ${n} t` },
  m3: { ka: n => `${n} მ³`, ru: n => `${n} м³`, en: n => `${n} m³` },
  m3range: { ka: (a, b) => `${a}–${b} მ³`, ru: (a, b) => `${a}–${b} м³`, en: (a, b) => `${a}–${b} m³` },
  workers: { ka: (a, b) => `${a}–${b} მტვირთავი`, ru: (a, b) => `${a}–${b} грузчиков`, en: (a, b) => `${a}–${b} movers` },
  since: { ka: y => `${y} წლიდან`, ru: y => `с ${y} года`, en: y => `since ${y}` },
  years: { ka: n => `${n} წლის გამოცდილება`, ru: n => `${n} лет опыта`, en: n => `${n} years of experience` },
  jobs: { ka: n => `${n}-ზე მეტი შესრულებული შეკვეთა`, ru: n => `более ${n} выполненных заказов`, en: n => `${n}+ jobs done` },
};

// Группы карточек по услугам: мастера и ремонт, магазины (владелец 2026-12-02).
const GROUPS = {
  repair: ['electrical', 'plumbing', 'heating', 'renovation', 'finishing', 'aircon', 'demolition'],
  shop: ['building_materials', 'paints', 'plumbing_goods', 'electrical_goods', 'tools', 'doors_windows', 'tiles_goods', 'flooring', 'timber', 'metal'],
  clean: ['cleaning', 'cleaning_repair', 'dry_cleaning'],
};
const groupsOf = extras => Object.keys(GROUPS).filter(g => (extras || []).some(code => GROUPS[g].includes(code)));
module.exports = { GROUPS, groupsOf, PRICE, AREA, EXTRA, VEHICLE, DAYS, UNIT };
