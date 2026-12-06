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
};
module.exports = { GOODS };
