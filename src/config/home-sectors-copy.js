// Три раздела главной (решение владельца 2026-12-01): переезд с машиной, грузчики, вывоз строительного мусора — с живым
// числом исполнителей и ссылкой на страницу услуги. Ниже — подтверждённые компании с логотипом. Грузинский — вычитать.
const word = (n, one, few, many) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && !(b >= 12 && b <= 14) ? few : many; };
module.exports = {
  ka: { title: 'რა გჭირდებათ?', text: 'აღწერეთ დავალება ერთხელ — შემსრულებლები ფასს შემოგთავაზებენ.', companies: 'კომპანიები', open: 'გვერდის ნახვა', unconfirmed: 'მფლობელს ჯერ არ დაუდასტურებია',
    count: n => `${n} შემსრულებელი`, join: 'კომპანია ხართ? დაემატეთ უფასოდ',
    items: { van: ['გადაზიდვა მანქანით', 'ავეჯი, ტექნიკა, ტვირთი'], movers: ['მუშები და მტვირთავები', 'ჩატვირთვა, გადმოტვირთვა, სართულზე ატანა'], junk: ['სამშენებლო ნარჩენების გატანა', 'რემონტის შემდეგ, ძველი ავეჯი'] } },
  ru: { title: 'Что вам нужно?', text: 'Опишите задачу один раз — исполнители предложат цену.', companies: 'Компании', open: 'Открыть страницу', unconfirmed: 'владелец ещё не подтвердил',
    count: n => `${n} ${word(n, 'исполнитель', 'исполнителя', 'исполнителей')}`, join: 'Вы компания? Добавьтесь бесплатно',
    items: { van: ['Переезд с машиной', 'Мебель, техника, грузы'], movers: ['Грузчики', 'Погрузка, разгрузка, подъём на этаж'], junk: ['Вывоз строительного мусора', 'После ремонта, старая мебель'] } },
  en: { title: 'What do you need?', text: 'Describe the job once — providers will offer a price.', companies: 'Companies', open: 'Open page', unconfirmed: 'not yet confirmed by owner',
    count: n => `${n} ${n === 1 ? 'provider' : 'providers'}`, join: 'Are you a company? Join for free',
    items: { van: ['Moving by van', 'Furniture, appliances, cargo'], movers: ['Movers', 'Loading, unloading, carrying upstairs'], junk: ['Construction waste removal', 'After renovation, old furniture'] } },
};
