// Карточка исполнителя в списках (владелец 2026-12-04: «карточку магазинов и мастеров так же, как у Яндекс Услуг»):
// круг с буквой или логотип, имя, что делает, отметка доверия и оценка, услуга с ценой «от», «ещё N услуг»,
// две кнопки «Позвонить» и WhatsApp (номер открывается тем же кодом из SMS, что в поиске). partials/pcard.ejs и
// тот же вид в поиске (partials/find-bar.ejs, person()). Отметки только правдивые: «на xtender» — сам заполнил
// профиль; «из объявления» — данные из открытого объявления; «проверено модератором» — подтверждённая компания.
// Грузинский текст вычитывает владелец.
const word = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && !(b >= 12 && b <= 14) ? few : many; };
const COPY = {
  ka: { call: 'დარეკვა', wa: 'WhatsApp', card: 'ბარათი', onXtender: 'xtender-ზე', fromAd: 'განცხადებიდან', company: 'კომპანია', checked: 'შემოწმებულია', aboutTitle: 'ხელოსნის შესახებ',
    reviews: n => `${n} შეფასება`, more: n => `კიდევ ${n} სერვისი` },
  ru: { call: 'Позвонить', wa: 'WhatsApp', card: 'Карточка', onXtender: 'на xtender', fromAd: 'из объявления', company: 'компания', checked: 'проверено', aboutTitle: 'О мастере',
    reviews: n => `${n} ${word(n, 'отзыв', 'отзыва', 'отзывов')}`, more: n => `Ещё ${n} ${word(n, 'услуга', 'услуги', 'услуг')}` },
  en: { call: 'Call', wa: 'WhatsApp', card: 'Profile', onXtender: 'on xtender', fromAd: 'from an ad', company: 'company', checked: 'verified', aboutTitle: 'About',
    reviews: n => `${n} ${n === 1 ? 'review' : 'reviews'}`, more: n => `${n} more ${n === 1 ? 'service' : 'services'}` },
};
// Цвет круга с буквой — от имени, чтобы у одного человека он был всегда одинаковым.
const hue = name => [...String(name || '')].reduce((s, ch) => (s * 31 + ch.codePointAt(0)) % 360, 7);
const initial = name => (String(name || '?').replace(/^[^\p{L}\p{N}]+/u, '')[0] || '?').toUpperCase();
// Строка услуг под именем и строка «что ещё» у компаний часто одинаковы (разные знаки между словами) — тогда вторую не показываем.
const differs = (a, b) => { const n = x => String(x || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); return Boolean(n(a)) && n(a) !== n(b); };
module.exports = { COPY, hue, initial, differs };
