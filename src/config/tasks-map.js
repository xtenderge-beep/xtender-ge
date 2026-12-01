// Карта задач (владелец 2026-12-02): какие задачи решает сайт, какими услугами и на какой странице. Источник — запросы из
// поиска (reports/2026-12-02_seo_xtender.md у владельца). Один список для главной и для навыка ассистента (chatgptPrompt.skill).
// cats — коды каталога; skill — по-английски, коротко. Плитки и сантехники здесь нет: исполнителей по одному.
module.exports = [
 {
  "id": "move",
  "cats": [
   "van",
   "movers"
  ],
  "page": "avejis-gadazidva",
  "ka": "ბინიდან გადასვლა",
  "ru": "Переезд квартиры",
  "en": "Moving a flat",
  "skill": "relocate a flat with a van and movers"
 },
 {
  "id": "item",
  "cats": [
   "van",
   "movers"
  ],
  "page": "tvirtis-gadazidva",
  "ka": "ერთი ნივთის გადაზიდვა",
  "ru": "Перевезти один предмет или груз",
  "en": "Move one item or cargo",
  "skill": "move a sofa, fridge or cargo"
 },
 {
  "id": "batumi",
  "cats": [
   "van",
   "movers"
  ],
  "page": "gadazidva-tbilisi-batumi",
  "ka": "გადაზიდვა თბილისი–ბათუმი",
  "ru": "Переезд Тбилиси — Батуми",
  "en": "Moving Tbilisi to Batumi",
  "skill": "intercity move Tbilisi-Batumi"
 },
 {
  "id": "carry",
  "cats": [
   "movers"
  ],
  "page": "mushebi-tbilisi",
  "ka": "სართულზე ატანა და ჩამოტანა",
  "ru": "Поднять или спустить вещи",
  "en": "Carry things up or down",
  "skill": "carry furniture or building materials upstairs"
 },
 {
  "id": "unload",
  "cats": [
   "movers"
  ],
  "page": "mushebi-tbilisi",
  "ka": "მანქანის დატვირთვა და გადმოტვირთვა",
  "ru": "Загрузить или разгрузить машину",
  "en": "Load or unload a truck",
  "skill": "load or unload a truck or warehouse"
 },
 {
  "id": "waste",
  "cats": [
   "junk"
  ],
  "page": "samsheneblo-nagvis-gatana",
  "ka": "სამშენებლო ნარჩენების გატანა",
  "ru": "Вывезти строительный мусор",
  "en": "Remove construction waste",
  "skill": "remove construction waste"
 },
 {
  "id": "old",
  "cats": [
   "junk",
   "movers"
  ],
  "page": "nagvis-gatana-tbilisi",
  "ka": "ძველი ავეჯისა და ნივთების გატანა",
  "ru": "Вывезти старую мебель и хлам",
  "en": "Remove old furniture",
  "skill": "remove old furniture and clutter"
 },
 {
  "id": "demo",
  "cats": [
   "svc_832f3c04e658",
   "junk"
  ],
  "page": "demontazhi-tbilisi",
  "ka": "დემონტაჟი და ნარჩენების გატანა",
  "ru": "Демонтаж с вывозом",
  "en": "Demolition and removal",
  "skill": "demolition and waste removal"
 },
 {
  "id": "assembly",
  "cats": [
   "svc_ce5bac031194"
  ],
  "page": "avejis-atsqoba-tbilisi",
  "ka": "ავეჯის აწყობა-დაშლა",
  "ru": "Собрать или разобрать мебель",
  "en": "Assemble furniture",
  "skill": "assemble or take apart furniture"
 },
 {
  "id": "clean",
  "cats": [
   "svc_3de90fdb369e"
  ],
  "page": "dasuptaveba-tbilisi",
  "ka": "ბინის დალაგება",
  "ru": "Уборка квартиры",
  "en": "Cleaning a flat",
  "skill": "clean a flat or office"
 },
 {
  "id": "afterrepair",
  "cats": [
   "svc_3de90fdb369e"
  ],
  "page": "remontis-shemdgomi-dasuptaveba",
  "ka": "რემონტის შემდგომი დასუფთავება",
  "ru": "Уборка после ремонта",
  "en": "Cleaning after renovation",
  "skill": "clean after renovation"
 },
 {
  "id": "dry",
  "cats": [
   "svc_3de90fdb369e"
  ],
  "page": "avejis-qimtsmenda",
  "ka": "ავეჯის ქიმწმენდა",
  "ru": "Химчистка мебели",
  "en": "Furniture dry cleaning",
  "skill": "dry-clean sofas and mattresses"
 },
 {
  "id": "repair",
  "cats": [
   "svc_cab27219d964"
  ],
  "page": "saremonto-samsheneblo-samushaoebi-tbilisi",
  "ka": "რემონტი და სამშენებლო სამუშაოები",
  "ru": "Ремонт и строительные работы",
  "en": "Renovation work",
  "skill": "renovation and construction work"
 }
];
