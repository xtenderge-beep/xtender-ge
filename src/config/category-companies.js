// Какие компании каталога показывать в списке раздела мастеров (/khelosnebi/…), чтобы по умолчанию там были не только
// частники (владелец 2026-12-07: плитка «Вывоз мусора» на главной вела в список без единой компании).
// Ключ — код раздела мастеров (config/khelosnebi.js). services — услуги карточки компании (movers, van, junk, tow),
// extras — доп. услуги из карточки (catalog-terms EXTRA). Подходит компания с любой из перечисленных.
// floors и tiles — только исполнители (бригады, циклёвка, укладка), по метке floor_work/tile_work; магазины материалов
// (flooring, tiles_goods, страница /catalog/iataki) сюда не идут. окна и двери — по метке window_work (исполнители, не магазины).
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
  handyman: { extras: ['assembly'] }, // «мастер на час»: отдельной отметки у компаний нет, берём тех, кто собирает и вешает (владелец 2026-12-10: «повесить карниз»)
  appliances: { extras: ['appliance_repair'] },
  floors: { extras: ['floor_work'] },
  tiles: { extras: ['tile_work'] },
  plaster: { extras: ['plaster_work', 'paint_work'] },
  windows: { extras: ['window_work'] },
  drywall: { extras: ['drywall_work'] },
  stairs: { extras: ['stairs_work'] },
  builders: { extras: ['construction'] },
  locks: { extras: ['locksmith'] },
  welding: { extras: ['welding'] },
  furniture: { extras: ['furniture_custom'] },
  roofing: { extras: ['roofing_work'] },
  machinery: { extras: ['equipment_rental'] },
  rental: { extras: ['tool_rental'] },
  scaffold: { extras: ['scaffold_rental'] },
  lifts: { extras: ['lift_rental'] },
  climbers: { extras: ['rope_access'] },
};
