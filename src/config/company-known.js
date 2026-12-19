// «Что мы знаем о компании» (владелец 2026-12-14): на карточке короткий честный список — что можно проверить по открытым
// источникам и чего мы не знаем. Только факты с источником и датой проверки; ничего не додумываем.
//   site     — дата регистрации домена сайта компании (реестр доменов: .ge — whois.nic.ge, .com — RDAP). Это НЕ дата основания
//              компании, поэтому в тексте всегда «сайт зарегистрирован». Имя владельца домена из реестра не публикуем.
//   facebook — дата создания страницы компании в Facebook («Прозрачность страницы»), если у компании есть страница.
//   checked  — когда сверяли. Блок показывается только компаниям, у которых есть хотя бы одна из дат.
const KNOWN = {
  'gadazide-brm': { site: '2025-01-31', checked: '2026-12-14' },
  pereezdge: { site: '2026-02-02', checked: '2026-12-14' },
  nagvisgatana: { site: '2026-05-23', checked: '2026-12-14' },
  avejisgadatana: { site: '2025-06-02', checked: '2026-12-14' },
  avejisgadazidva: { site: '2019-12-08', checked: '2026-12-14' },
};

const MONTH_IN = {
  ka: ['იანვარში', 'თებერვალში', 'მარტში', 'აპრილში', 'მაისში', 'ივნისში', 'ივლისში', 'აგვისტოში', 'სექტემბერში', 'ოქტომბერში', 'ნოემბერში', 'დეკემბერში'],
  ru: ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const MONTH_OF = {
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  en: MONTH_IN.en,
};
const parts = iso => { const [y, m, d] = String(iso).split('-').map(Number); return { y, m: m - 1, d }; };
// «январе 2025» / «January 2025» — месяц и год: точный день регистрации домена читателю ничего не добавляет.
const monthYear = (iso, lang) => { const { y, m } = parts(iso); return lang === 'ka' ? `${y} წლის ${MONTH_IN.ka[m]}` : lang === 'ru' ? `${MONTH_IN.ru[m]} ${y} года` : `${MONTH_IN.en[m]} ${y}`; };
const fullDate = (iso, lang) => { const { y, m, d } = parts(iso); return lang === 'ka' ? `${String(d).padStart(2, '0')}.${String(m + 1).padStart(2, '0')}.${y}` : lang === 'ru' ? `${d} ${MONTH_OF.ru[m]} ${y}` : `${d} ${MONTH_OF.en[m]} ${y}`; };

const COPY = {
  ka: {
    title: 'რა ვიცით კომპანიის შესახებ',
    site: (when, checked) => `კომპანიის საიტი რეგისტრირებულია ${when} (დომენების რეესტრი, შემოწმებულია ${checked}).`,
    facebook: (when, checked) => `კომპანიას აქვს Facebook-გვერდი, შექმნილია ${when} (გვერდის მონაცემებით, შემოწმებულია ${checked}).`,
    own: list => `კომპანია თავად წერს: ${list}.`,
    services: list => `საიტზე მითითებული მომსახურება: ${list}.`,
    prices: 'ფასები „-დან“ აღებულია კომპანიის საიტიდან; საბოლოო თანხა დავალებაზეა დამოკიდებული.',
    noPrices: 'კომპანიის საიტზე ფასები არ არის მითითებული, ღირებულება დააზუსტეთ.',
    unknown: 'არ გადაგვიმოწმებია, რამდენი ხანია კომპანია რეალურად მუშაობს; მფლობელს გვერდი ჯერ არ დაუდასტურებია.',
    noReviews: ' xtender-ზე შეფასებები ჯერ არ არის.',
  },
  ru: {
    title: 'Что мы знаем о компании',
    site: (when, checked) => `Сайт компании зарегистрирован в ${when} (реестр доменов, проверено ${checked}).`,
    facebook: (when, checked) => `У компании есть страница в Facebook, создана ${when} (по данным страницы, проверено ${checked}).`,
    own: list => `По её собственным словам: ${list}.`,
    services: list => `Услуги, которые она называет на своём сайте: ${list}.`,
    prices: 'Цены «от» взяты с сайта компании; итоговая сумма зависит от задачи.',
    noPrices: 'Цен на сайте компании нет, стоимость нужно уточнять.',
    unknown: 'Мы не проверяли, как давно компания работает на деле; владелец пока не подтвердил страницу.',
    noReviews: ' Отзывов на xtender пока нет.',
  },
  en: {
    title: 'What we know about the company',
    site: (when, checked) => `The company's website was registered in ${when} (domain registry, checked ${checked}).`,
    facebook: (when, checked) => `The company has a Facebook page, created on ${when} (from the page data, checked ${checked}).`,
    own: list => `In its own words: ${list}.`,
    services: list => `Services it names on its website: ${list}.`,
    prices: 'The “from” prices come from the company’s website; the final amount depends on the job.',
    noPrices: 'The company’s website lists no prices, so ask for a quote.',
    unknown: 'We have not checked how long the company has actually been working; the owner has not confirmed the page yet.',
    noReviews: ' There are no reviews on xtender yet.',
  },
};

// card: { experience: [..], items: [{ title }], prices: [..], reviewsN }. Нет дат по компании — null, блока на странице нет.
function knownOf(slug, lang, card = {}) {
  const k = KNOWN[slug];
  if (!k || !(k.site || k.facebook)) return null;
  lang = COPY[lang] ? lang : 'ka';
  const c = COPY[lang], checked = fullDate(k.checked, lang), lines = [];
  if (k.site) lines.push(c.site(monthYear(k.site, lang), checked));
  if (k.facebook) lines.push(c.facebook(fullDate(k.facebook, lang), checked));
  if ((card.experience || []).length) lines.push(c.own(card.experience.join(', ')));
  if ((card.items || []).length) lines.push(c.services(card.items.map(i => i.title).join(', ')));
  lines.push((card.prices || []).length ? c.prices : c.noPrices);
  // Подтверждённая страница: вторая половина фразы («владелец не подтвердил») неверна.
  lines.push((card.confirmed ? c.unknown.split(';')[0] + '.' : c.unknown) + (card.reviewsN ? '' : c.noReviews));
  return { title: c.title, lines };
}

// Значки на карточке в выдаче поиска (макет владельца 2026-12-14): «сайт зарегистрирован» — факт из реестра, «пишут» — слова самой
// компании, «отзывов нет» — только если их правда нет. Нет проверенной даты — null: карточка остаётся как была.
const MONTH_SHORT = {
  ka: ['იან.', 'თებ.', 'მარ.', 'აპრ.', 'მაი.', 'ივნ.', 'ივლ.', 'აგვ.', 'სექ.', 'ოქტ.', 'ნოე.', 'დეკ.'],
  ru: ['янв.', 'февр.', 'март', 'апр.', 'май', 'июнь', 'июль', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};
const SHORT = { ka: { site: 'საიტი', say: 'წერენ', none: 'შეფასებები არ არის' }, ru: { site: 'Сайт', say: 'Пишут', none: 'Отзывов нет' }, en: { site: 'Site', say: 'They say', none: 'No reviews' } };
const monthShort = (iso, lang) => { const { y, m } = parts(iso); return `${MONTH_SHORT[lang][m]} ${y}`; };
const CARD = {
  ka: { site: w => `საიტი რეგისტრირებულია ${w}`, say: t => `წერენ: ${t}`, none: 'xtender-ზე შეფასებები ჯერ არ არის', src: (c, ok) => `მონაცემები კომპანიის საიტიდან, შემოწმებულია ${c}.${ok ? '' : ' მფლობელს გვერდი არ დაუდასტურებია.'}` },
  ru: { site: w => `Сайт зарегистрирован в ${w}`, say: t => `Пишут: ${t}`, none: 'Отзывов на xtender нет', src: (c, ok) => `Данные с сайта компании, проверено ${c}.${ok ? '' : ' Владелец страницу не подтвердил.'}` },
  en: { site: w => `Website registered in ${w}`, say: t => `They say: ${t}`, none: 'No reviews on xtender yet', src: (c, ok) => `Data from the company's website, checked ${c}.${ok ? '' : ' The owner has not confirmed the page.'}` },
};
function cardOf(slug, lang, { experience = [], reviewsN = 0, confirmed = false } = {}) {
  const k = KNOWN[slug];
  if (!k || !(k.site || k.facebook)) return null;
  const l = CARD[lang] ? lang : 'ka', c = CARD[l], sh = SHORT[l], badges = [];
  if (k.site) badges.push({ kind: 'fact', text: c.site(monthYear(k.site, lang)), short: `${sh.site}: ${monthShort(k.site, lang)}` });
  if (experience.length) badges.push({ kind: 'claim', text: c.say(experience.join(', ')), short: `${sh.say}: ${experience[0]}` });
  if (!reviewsN) badges.push({ kind: 'gap', text: c.none, short: sh.none });
  return { badges, source: c.src(fullDate(k.checked, lang), confirmed) };
}

module.exports = { KNOWN, knownOf, cardOf, monthYear, fullDate };
