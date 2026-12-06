// Товарные группы компаний (владелец 2026-12-06): что компания продаёт или делает как товар. Профиль компании перечисляет коды
// в поле goods (src/config/company-profiles.js); на странице они показываются блоком «Товары», в вопросах-ответах — ответом
// «Какие товары предлагает…». Без цен, остатков и корзины: это категории, а не витрина магазина. group — раздел каталога,
// куда группа относится; страницы самих групп откроем, когда в группе будет от трёх компаний (как с разделами).
const GOODS = {
  // Полы, паркет
  parquet_lacquer: { group: 'iataki', ka: 'პარკეტის ლაქი', ru: 'Лак для паркета и пола', en: 'Parquet and floor lacquer' },
  parquet_oil: { group: 'iataki', ka: 'პარკეტის ზეთი', ru: 'Масло для паркета', en: 'Parquet oil' },
  floor_primer: { group: 'iataki', ka: 'იატაკის პრაიმერი', ru: 'Грунтовка для пола', en: 'Floor primer' },
  parquet_glue: { group: 'iataki', ka: 'პარკეტის წებო', ru: 'Клей для паркета', en: 'Parquet adhesive' },
  floor_care: { group: 'iataki', ka: 'იატაკის მოვლის საშუალებები', ru: 'Средства для ухода за полом', en: 'Floor-care products' },
  // Краски и отделка стен
  decorative_paint: { group: 'saghebavebi', ka: 'დეკორატიული ფითხ-საღებავი', ru: 'Декоративная шпатлёвка-краска', en: 'Decorative putty-paint' },
  facade_paint: { group: 'saghebavebi', ka: 'ფასადის საღებავი', ru: 'Фасадная краска', en: 'Facade paint' },
  interior_paint: { group: 'saghebavebi', ka: 'ინტერიერის საღებავი', ru: 'Краска для интерьера', en: 'Interior paint' },
  insulating_paint: { group: 'saghebavebi', ka: 'თბოსაიზოლაციო საღებავი', ru: 'Теплоизоляционная краска', en: 'Thermal-insulating paint' },
  waterproofing_paint: { group: 'saghebavebi', ka: 'ჰიდროსაიზოლაციო საღებავი', ru: 'Гидроизоляционная краска', en: 'Waterproofing paint' },
  soundproof_coating: { group: 'saghebavebi', ka: 'ხმისსაიზოლაციო მასალა', ru: 'Звукоизоляционный материал', en: 'Sound-insulating material' },
  // Мебель на заказ
  custom_kitchen: { group: 'avejis-damzadeba', ka: 'სამზარეულო შეკვეთით', ru: 'Кухня на заказ', en: 'Custom kitchen' },
  kitchen_facade: { group: 'avejis-damzadeba', ka: 'სამზარეულოს ფასადები', ru: 'Фасады для кухни', en: 'Kitchen facades' },
  kitchen_worktop: { group: 'avejis-damzadeba', ka: 'სამზარეულოს ზედაპირი', ru: 'Кухонная столешница', en: 'Kitchen worktop' },
  custom_furniture: { group: 'avejis-damzadeba', ka: 'ავეჯი ინდივიდუალური ზომებით', ru: 'Мебель по индивидуальным размерам', en: 'Furniture to individual measurements' },
  // Окна, двери, стекло
  aluminium_windows: { group: 'kar-fanjara', ka: 'ალუმინისა და მეტალოპლასტმასის ფანჯრები', ru: 'Алюминиевые и металлопластиковые окна', en: 'Aluminium and PVC windows' },
  fire_doors: { group: 'kar-fanjara', ka: 'სახანძრო კარები', ru: 'Противопожарные двери', en: 'Fire-rated doors' },
  steel_doors_gates: { group: 'kar-fanjara', ka: 'რკინის კარები და ჭიშკრები', ru: 'Металлические двери и ворота', en: 'Steel doors and gates' },
  tempered_glass: { group: 'kar-fanjara', ka: 'ნაწრთობი და ლამინირებული მინა', ru: 'Закалённое и ламинированное стекло', en: 'Tempered and laminated glass' },
  sliding_systems: { group: 'kar-fanjara', ka: 'გასაწევი სისტემები', ru: 'Раздвижные системы', en: 'Sliding systems' },
  pergolas: { group: 'kar-fanjara', ka: 'პერგოლები და მანქანის ფარდულები', ru: 'Перголы и навесы для машин', en: 'Pergolas and carports' },
  interior_doors: { group: 'kar-fanjara', ka: 'საინტერიერო კარები', ru: 'Межкомнатные двери', en: 'Interior doors' },
  // Стройматериалы
  sandwich_panels: { group: 'samsheneblo-masalebi', ka: 'სენდვიჩ-პანელები', ru: 'Сэндвич-панели', en: 'Sandwich panels' },
  facade_thermopanels: { group: 'samsheneblo-masalebi', ka: 'ფასადის თერმოპანელები', ru: 'Фасадные термопанели', en: 'Facade thermal panels' },
  foam_panels: { group: 'samsheneblo-masalebi', ka: 'დეკორატიული პენოპლასტის პანელები', ru: 'Декоративные панели из пенопласта', en: 'Decorative foam panels' },
  scaffolding: { group: 'samsheneblo-masalebi', ka: 'სამშენებლო ხარაჩოები', ru: 'Строительные леса', en: 'Construction scaffolding' },
  formwork: { group: 'samsheneblo-masalebi', ka: 'საყალიბე სისტემები', ru: 'Опалубочные системы', en: 'Formwork systems' },
  safety_barriers: { group: 'samsheneblo-masalebi', ka: 'დამცავი ღობეები და სანიაღვრე ცხაურები', ru: 'Защитные ограждения и ливневые решётки', en: 'Safety barriers and storm-drain grates' },
  // Вентиляция и климат
  smoke_fans: { group: 'ventilacia', ka: 'კვამლის გამწოვი ვენტილატორები', ru: 'Дымоудаляющие вентиляторы', en: 'Smoke-extraction fans' },
  ventilation_fans: { group: 'ventilacia', ka: 'ვენტილატორები', ru: 'Вентиляторы', en: 'Fans' },
  air_ducts: { group: 'ventilacia', ka: 'ჰაერსატარები', ru: 'Воздуховоды', en: 'Air ducts' },
  fire_dampers: { group: 'ventilacia', ka: 'სახანძრო სარქველები', ru: 'Противопожарные клапаны', en: 'Fire dampers' },
  ventilation_filters: { group: 'ventilacia', ka: 'ფილტრები და ხმაურის ჩამხშობები', ru: 'Фильтры и шумоглушители', en: 'Filters and silencers' },
  air_conditioners: { group: 'ventilacia', ka: 'კონდიციონერები', ru: 'Кондиционеры', en: 'Air conditioners' },
  // Отопление
  heating_equipment: { group: 'gatboba', ka: 'გათბობის მოწყობილობები', ru: 'Отопительное оборудование', en: 'Heating equipment' },
  underfloor_heating: { group: 'gatboba', ka: 'თბილი იატაკი', ru: 'Тёплые полы', en: 'Underfloor heating' },
  pumps: { group: 'gatboba', ka: 'ტუმბოები', ru: 'Насосы', en: 'Pumps' },
};
module.exports = { GOODS };
