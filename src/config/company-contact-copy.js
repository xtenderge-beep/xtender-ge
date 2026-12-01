// Тексты кнопок связи на мини-странице компании. Грузинский — вычитать владельцу.
// Вопросы отзыва — общие с карточкой каталога (listing-copy.js).
module.exports = {
  ka: { call: 'დარეკვა', price: 'ფასი', why: ['კომპანიასთან პირდაპირ დაკავშირება', 'ფასზე პირდაპირ თანხმდებით', 'კლიენტისთვის უფასოა'],
    phone: 'თქვენი ტელეფონი — გამოგიგზავნით კოდს', getCode: 'კოდის მიღება', code: 'კოდი SMS-იდან', open: 'ნომრის გახსნა', error: 'ვერ მოხერხდა. სცადეთ კიდევ ერთხელ.', kind: 'კომპანიის ნომერი ღია წყაროებიდან', whyCode: 'კოდი კომპანიებს სპამისგან იცავს. შემდეგ ნომერი მაშინვე გაიხსნება.' },
  ru: { call: 'Позвонить', price: 'Цена', why: ['Связь с компанией напрямую', 'О цене договариваетесь сами', 'Для клиента бесплатно'],
    phone: 'Ваш телефон — пришлём код', getCode: 'Получить код', code: 'Код из SMS', open: 'Открыть номер', error: 'Не получилось. Попробуйте ещё раз.', kind: 'Номер компании из открытых источников', whyCode: 'Код нужен, чтобы защитить компании от спама. После него номер откроется сразу.' },
  en: { call: 'Call', price: 'Price', why: ['Contact the company directly', 'Agree the price yourself', 'Free for the client'],
    phone: 'Your phone — we will send a code', getCode: 'Get code', code: 'SMS code', open: 'Show number', error: 'Something went wrong. Please try again.', kind: 'Company number from open sources', whyCode: 'The code protects companies from spam. The number opens right after it.' },
};
