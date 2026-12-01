// Компании для таблицы на страницах задач и услуг, где услуга — не раздел карточки: по адресу страницы. extras — коды услуг
// из карточки (catalog-terms EXTRA), areas — коды районов. Новая компания с таким кодом появляется в таблице сама.
module.exports = {
  'gadazidva-tbilisi-batumi': { areas: ['batumi', 'route_tbilisi_batumi'], services: ['van'] },
  'remontis-shemdgomi-dasuptaveba': { extras: ['cleaning_repair'] },
  'avejis-qimtsmenda': { extras: ['dry_cleaning'] },
  'dasuptaveba-tbilisi': { extras: ['cleaning', 'cleaning_repair'] },
};
