// Пути «под ключ» для ассистента (владелец 2026-12-02): большое дело по этапам, к каждому — услуга каталога. Сколько
// исполнителей подключено, ассистент видит из каталога: нет исполнителей — этап назван, но честно без них.
// cats: '' — на сайте такой услуги нет. Этапы — обычный порядок работ, человек может его менять.
module.exports = [
  { id: 'renovation', name: 'flat renovation from zero', stages: [
    ['take furniture and things out', 'movers,van'], ['demolition', 'svc_832f3c04e658'], ['remove demolition waste', 'junk,movers'],
    ['buy materials', '', 'building_materials'], ['electrical work', '', 'electrical'], ['plumbing', 'svc_ddf01aac1746', 'plumbing'], ['renovation and finishing', 'svc_cab27219d964', 'renovation'], ['tiles', 'svc_faf66a8924d6', 'tiles_goods'],
    ['bring and carry materials up during the works', 'van,movers'], ['remove remaining waste', 'junk'], ['cleaning after renovation', 'svc_3de90fdb369e'],
    ['bring furniture back and assemble it', 'van,movers,svc_ce5bac031194'] ] },
  { id: 'move', name: 'moving to another flat', stages: [
    ['take furniture apart', 'svc_ce5bac031194'], ['move with a van and movers', 'van,movers'], ['assemble furniture', 'svc_ce5bac031194'],
    ['remove old furniture from the old flat', 'junk'], ['clean the old and the new flat', 'svc_3de90fdb369e'] ] },
  { id: 'new-furniture', name: 'new furniture or appliances', stages: [
    ['remove the old ones', 'junk,movers'], ['deliver from the shop and carry upstairs', 'van,movers'], ['assemble', 'svc_ce5bac031194'] ] },
];
