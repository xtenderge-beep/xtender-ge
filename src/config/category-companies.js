// Какие компании каталога показывать в списке раздела мастеров (/khelosnebi/…), чтобы по умолчанию там были не только
// частники (владелец 2026-12-07: плитка «Вывоз мусора» на главной вела в список без единой компании).
// Ключ — код раздела мастеров (config/khelosnebi.js). services — услуги карточки компании (movers, van, junk, tow),
// extras — доп. услуги из карточки (catalog-terms EXTRA). Подходит компания с любой из перечисленных.
// Не включены: floors и windows — у них «компании» это магазины материалов (страницы /catalog/iataki, /catalog/kar-fanjara),
// в списке «укладка полов» или «установка окон» они вводили бы в заблуждение; ссылка «Компания N» в фильтре остаётся.
module.exports = {
  movers: { services: ['movers', 'van'] },
  junk: { services: ['junk'] },
  tow: { services: ['tow'], extras: ['evacuator'] },
  cranes: { extras: ['crane_lift', 'crane_truck'] },
  demolition: { extras: ['demolition', 'concrete_cutting'] },
  renovation: { extras: ['renovation'] },
  electric: { extras: ['electrical'] },
  plumbing: { extras: ['plumbing'] },
  heating: { extras: ['heating'] },
  aircon: { extras: ['ventilation', 'aircon'] },
  cleaning: { extras: ['cleaning', 'cleaning_repair'] },
  drycleaning: { extras: ['dry_cleaning'] },
  assembly: { extras: ['assembly'] },
  appliances: { extras: ['appliance_repair'] },
};
