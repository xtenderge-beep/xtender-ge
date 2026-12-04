// Карточка исполнителя в списках (владелец 2026-12-04: «карточку магазинов и мастеров так же, как у Яндекс Услуг»):
// круг с буквой или логотип, имя, что делает, отметка доверия и оценка, услуга с ценой «от», «ещё N услуг»,
// две кнопки «Позвонить» и WhatsApp (номер открывается тем же кодом из SMS, что в поиске). partials/pcard.ejs и
// тот же вид в поиске (partials/find-bar.ejs, person()). Отметки только правдивые: «на xtender» — сам заполнил
// профиль; «из объявления» — данные из открытого объявления; «проверено модератором» — подтверждённая компания.
// Грузинский текст вычитывает владелец.
const word = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && !(b >= 12 && b <= 14) ? few : many; };
const COPY = {
  ka: { call: 'დარეკვა', wa: 'WhatsApp', card: 'ბარათი', onXtender: 'xtender-ზე', fromAd: 'განცხადებიდან', company: 'კომპანია', checked: 'შემოწმებულია', aboutTitle: 'ხელოსნის შესახებ',
    rateCta: 'დაურეკეთ? შეაფასეთ', leave: 'შეფასების დატოვება', review: { title: 'შეფასებები', none: 'შეფასებები ჯერ არ არის — იყავით პირველი', your: 'თქვენი შეფასება', comment: 'რა მოგეწონათ ან არ მოგეწონათ? (არასავალდებულო)', send: 'შეფასების გაგზავნა', rule: 'შეფასებას ტოვებს ის, ვინც xtender-ზე გახსნა ხელოსნის ნომერი. ვაქვეყნებთ შემოწმების შემდეგ.', sent: 'გმადლობთ! შეფასება გამოჩნდება შემოწმების შემდეგ.', errors: { invalid: 'აირჩიეთ შეფასება — 1-დან 5 ვარსკვლავამდე.', no_contact: 'ჯერ გახსენით ხელოსნის ნომერი ღილაკით „დარეკვა“ — შემდეგ შეძლებთ შეფასებას.', already: 'ამ ხელოსანს უკვე შეაფასეთ.', phone_in_text: 'ამოიღეთ ტელეფონის ნომერი ტექსტიდან.', send: 'ვერ გაიგზავნა. სცადეთ თავიდან.' } },
    reviews: n => `${n} შეფასება`, more: n => `კიდევ ${n} სერვისი` },
  ru: { call: 'Позвонить', wa: 'WhatsApp', card: 'Карточка', onXtender: 'на xtender', fromAd: 'из объявления', company: 'компания', checked: 'проверено', aboutTitle: 'О мастере',
    rateCta: 'Звонили? Оцените', leave: 'Оставить отзыв', review: { title: 'Отзывы', none: 'Отзывов пока нет — будьте первым', your: 'Ваша оценка', comment: 'Что понравилось или нет? (необязательно)', send: 'Отправить отзыв', rule: 'Отзыв оставляет тот, кто открыл номер мастера на xtender. Публикуем после проверки.', sent: 'Спасибо! Отзыв появится после проверки.', errors: { invalid: 'Выберите оценку — от 1 до 5 звёзд.', no_contact: 'Сначала откройте номер мастера кнопкой «Позвонить» — потом можно оставить отзыв.', already: 'Вы уже оставили отзыв этому мастеру.', phone_in_text: 'Уберите номер телефона из текста.', send: 'Не получилось отправить. Попробуйте ещё раз.' } },
    reviews: n => `${n} ${word(n, 'отзыв', 'отзыва', 'отзывов')}`, more: n => `Ещё ${n} ${word(n, 'услуга', 'услуги', 'услуг')}` },
  en: { call: 'Call', wa: 'WhatsApp', card: 'Profile', onXtender: 'on xtender', fromAd: 'from an ad', company: 'company', checked: 'verified', aboutTitle: 'About',
    rateCta: 'Called? Rate them', leave: 'Leave a review', review: { title: 'Reviews', none: 'No reviews yet — be the first', your: 'Your rating', comment: 'What did you like or not? (optional)', send: 'Send review', rule: 'Only people who opened this number on xtender can leave a review. Published after a check.', sent: 'Thank you! The review will appear after a check.', errors: { invalid: 'Choose a rating from 1 to 5 stars.', no_contact: 'First open the number with the “Call” button — then you can leave a review.', already: 'You have already reviewed this tradesperson.', phone_in_text: 'Remove the phone number from the text.', send: 'Could not send. Try again.' } },
    reviews: n => `${n} ${n === 1 ? 'review' : 'reviews'}`, more: n => `${n} more ${n === 1 ? 'service' : 'services'}` },
};
// Цвет круга с буквой — от имени, чтобы у одного человека он был всегда одинаковым.
const hue = name => [...String(name || '')].reduce((s, ch) => (s * 31 + ch.codePointAt(0)) % 360, 7);
const initial = name => (String(name || '?').replace(/^[^\p{L}\p{N}]+/u, '')[0] || '?').toUpperCase();
// Строка услуг под именем и строка «что ещё» у компаний часто одинаковы (разные знаки между словами) — тогда вторую не показываем.
const differs = (a, b) => { const n = x => String(x || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); return Boolean(n(a)) && n(a) !== n(b); };
module.exports = { COPY, hue, initial, differs };
