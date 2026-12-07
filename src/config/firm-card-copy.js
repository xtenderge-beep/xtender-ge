// Подписи карточки компании в списке раздела мастеров (partials/firm-cards.ejs). Кнопки «Позвонить» и «Оставить отзыв»
// берутся из config/person-card.js, «Предложить заказ» и «Компания» — из UI раздела (config/khelosnebi.js), как у мастеров.
// Грузинские подписи сверены с теми, что уже стоят на странице компании (listing-copy.js: «სამუშაო საათები», «ტრანსპორტი», «სად მუშაობს»);
// вычитано Claude 2026-12-07, владелец читает по-грузински и может поправить.
const word = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && !(b >= 12 && b <= 14) ? few : many; };
module.exports = {
  ka: { title: n => `კომპანიები · ${n}`, price: 'ფასი', hours: 'სამუშაო საათები', vehicles: 'ტრანსპორტი', areas: 'სად მუშაობს', services: 'სერვისები', more: n => `კიდევ ${n} კომპანია`, less: 'დამალვა', photo: 'ნამუშევრების ფოტოები' },
  ru: { title: n => `Компании · ${n}`, price: 'Цена', hours: 'Часы', vehicles: 'Техника', areas: 'Районы', services: 'Услуги', more: n => `Ещё ${n} ${word(n, 'компания', 'компании', 'компаний')}`, less: 'Свернуть', photo: 'Фото работ' },
  en: { title: n => `Companies · ${n}`, price: 'Price', hours: 'Hours', vehicles: 'Equipment', areas: 'Areas', services: 'Services', more: n => `${n} more ${n === 1 ? 'company' : 'companies'}`, less: 'Show less', photo: 'Work photo' },
};
