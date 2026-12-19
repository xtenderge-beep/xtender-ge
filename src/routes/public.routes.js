const consentService = require('../services/consent.service');
const express = require('express');
const { normalizeLang, translate, clientStrings } = require('../config/i18n');
const serviceTypes = require('../config/serviceTypes');
const { buildSeo, localizedPath, sitemapXml } = require('../config/seo');
const landingPages = require('../services/landingPage.service');
const servicePages = require('../services/servicePages.service');
const { SERVICE_REQUISITES } = require('../config/legal');
const legalContent = require('../config/legal-content');
const legalContentService = require('../services/legalContent.service');
const masterService = require('../services/master.service');
const managerService = require('../services/manager.service');
const reviewService = require('../services/review.service');
const promoService = require('../services/promo.service');
const settingsService = require('../services/settings.service');
const asyncHandler = require('../middleware/asyncHandler');
const draftLink = require('../config/draftLink');
const agentApi = require('../config/agentApi');
const chatgptPrompt = require('../config/chatgptPrompt');
const aiScenarios = require('../config/ai-scenarios');
const assistantCatalog = require('../services/assistantCatalog.service');
const { getBaseUrl } = require('../config/url');

const LEGAL_LOCALS = {
  requisites: SERVICE_REQUISITES,
  reqLabels: legalContent.REQUISITE_LABELS,
  reqPending: legalContent.REQUISITE_PENDING,
  labels: legalContent.LABELS,
};

const router = express.Router({ mergeParams: true });
const LANG_COOKIE_OPTS = { maxAge: 365 * 24 * 60 * 60 * 1000, sameSite: 'lax' };

function resolveLocale(req, res, suffix) {
  const locale = normalizeLang(req.params.locale);
  res.locals.lang = locale;
  res.locals.t = translate(locale);
  res.locals.seo = buildSeo(locale, suffix);
  res.cookie('lang', locale, LANG_COOKIE_OPTS);
  return locale;
}

// Пришли на публичную страницу БЕЗ языкового префикса, но в куке уже выбран ru/en —
// уводим на префиксную версию (напр. /join → /ru/join), чтобы весь путь был на одном
// языке. Googlebot куку не шлёт → всегда видит ka на «голых» URL, SEO не страдает.
//
// ?lang=ka — явный клик по грузинскому флагу в переключателе (единственный язык без
// префикса в URL, поэтому его ссылка неотличима от «просто зашёл на голый /» — без этой
// метки кука ru/en тут же перебивала бы обратно и на ka было невозможно переключиться).
function redirectToCookieLocale(req, res, path) {
  if (req.params.locale) return false;
  if (req.query.lang === 'ka') return false;
  const cookieLang = normalizeLang(req.cookies.lang);
  if (cookieLang === 'ka') return false;
  const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
  res.redirect(302, `/${cookieLang}${path}${qs}`);
  return true;
}

// Сбой в страницах задач не должен ронять главную и карту сайта: тогда они выходят без этих страниц.
async function publishedLandings() {
  try {
    return await landingPages.published();
  } catch (error) {
    console.error('Landing pages unavailable:', error.message);
    return [];
  }
}

// Адреса всех страниц задач, включённых и нет: автоматическая страница с таким же адресом не показывается,
// потому что /s/<slug> сначала ищет страницу задачи.
async function landingSlugs() {
  try {
    return new Set((await landingPages.list()).map(item => item.slug));
  } catch (error) {
    console.error('Landing pages unavailable:', error.message);
    return new Set();
  }
}

// Главная, страницы задач (/s/<slug> из админки) и страницы «услуга + город» — один шаблон и один стандарт
// (владелец 2026-10-16): поле задачи, ряд хэштегов, каталог, внизу заголовок страницы и общий SEO-текст. У
// страницы свои заголовок вкладки, описание для поиска, пример в поле, нажатый хэштег и текст внизу.
// page — строка landing_pages или null. options.simple — эта вёрстка (без него — прежняя, сейчас её никто не
// вызывает). options.auto — страница «услуга + город» ({ category, city } из servicePages.find); false —
// у услуги в городе нет исполнителей, страницы нет. options.draft — ссылка-черновик от ИИ-ассистента
// (draftLink.parse): текст в поле задачи, её услуги в каталоге первыми, город — из места в ссылке.
async function renderHome(req, res, locale, page, options = {}) {
  const catalogCities = await masterService.getActiveCities();
  const catalogCity = (options.auto && catalogCities.find(city => city.id === options.auto.city.id))
    || (options.draft && draftLink.city(options.draft.loc, catalogCities))
    || catalogCities.find(city => city.slug === req.query.city) || catalogCities.find(city => city.slug === 'tbilisi') || catalogCities[0];
  const [masters, catalogCallPriceTetri] = await Promise.all([
    masterService.listMasters({ language: locale, cityId: catalogCity?.id }),
    settingsService.getCatalogCallPriceTetri(),
  ]);
  res.set('Cache-Control', 'private, no-store');
  // ИИ-агентам: где описание для моделей, без разбора страницы (config/agentApi.js, тот же адрес — в <head>).
  res.set('Link', `<${getBaseUrl()}/llms.txt>; rel="help"; type="text/plain"`);
  res.set('X-Agentic-Protocol', agentApi.AGENT_PROTOCOL);
  const callerPhone = await require('../services/catalogSession.service').getPhone(req);
  const history = new Map((await masterService.contactHistory(callerPhone)).map(h => [h.master_id, h.opened_at]));
  const { formattedPhone } = require('../config/catalogContacts');
  masters.forEach(m => {
    m.contact_opened = history.has(m.id);
    // Full number only for a caller who already opened this provider; everyone else sees the masked start.
    m.phone_display = m.contact_opened ? formattedPhone(m.phone) : m.phone_masked;
    // Whether the card shows contact buttons or «temporarily unavailable». Providers in the free period
    // (paid mode off) are always reachable: opening their number charges nothing.
    m.reachable = m.contact_opened || m.paid_mode !== true || (m.billing_accepted === true && m.balance_tetri >= catalogCallPriceTetri);
  });
  // Reachable providers go first, so a row of cards rarely mixes a tall card with buttons and a short
  // «unavailable» one. The sort is stable: the language order from listMasters is kept inside each half.
  masters.sort((a, b) => Number(b.reachable) - Number(a.reachable));
  const reviews = await reviewService.listApprovedForMasters(masters.map((m) => m.id));
  const reviewsByMaster = new Map();
  reviews.forEach((rv) => {
    if (!reviewsByMaster.has(rv.master_id)) reviewsByMaster.set(rv.master_id, []);
    reviewsByMaster.get(rv.master_id).push(rv);
  });
  masters.forEach((m) => { m.reviews = reviewsByMaster.get(m.id) || []; });
  const t = translate(locale);
  const categoryService = require('../services/category.service');
  const categories = await categoryService.list();
  categoryService.decorateForCatalog(masters, categories, locale);

  // Страницы «услуга + город» этого города: ссылки с главной и сама страница, если открыта она.
  const cityPages = options.simple && catalogCity ? servicePages.forCity(categories, catalogCity, masters, await landingSlugs()) : [];
  let servicePage = null;
  if (options.auto) {
    const current = cityPages.find(item => item.category.slug === options.auto.category.slug);
    if (!current) return false;
    servicePage = servicePages.view(current, locale, masters, cityPages, t);
  }
  // Услуги, на которых стоит страница: у страницы услуги — её услуга, у страницы задачи — отмеченные группы
  // («transport» в группах рассылки — это услуга van). Их исполнители первыми, внутри — прежний порядок.
  // У ссылки-черновика — коды услуг, которые выбрал ассистент; неизвестные и выключенные отбрасываются.
  const draftServices = options.draft
    ? [...new Set(options.draft.cats.map(categoryService.toType))].filter(key => categories.some(c => c.is_active && c.slug === key)) : [];
  const focusServices = servicePage ? [servicePage.key] : page ? [...new Set((page.categories || []).map(categoryService.toType))]
    : draftServices.length ? draftServices : null;
  const servesKey = (m, key) => m.service_type === key || (m.services || []).some(s => s.service_type === key);
  if (focusServices) {
    const serves = m => focusServices.some(key => servesKey(m, key));
    masters.sort((a, b) => Number(serves(b)) - Number(serves(a)));
  }
  // Над полем — что текст подготовил ассистент и сколько исполнителей его услуг в каталоге города (живые
  // числа; кому отправить заявку, решает модератор, как всегда).
  // Компании для готовой заявки: выбранные в ссылке, иначе подходящие по разделам. Подтверждённая (connected) получает
  // заявку через модератора; неподтверждённая показана отдельно.
  let draftFirms = [];
  if (options.draft) {
    try {
      const all = [...await require('../services/companyPage.service').homeCards(locale, 60), ...await require('../services/listing.service').homeCards(locale, 60)];
      const slugOf = c => c.href.split('/').pop();
      draftFirms = options.draft.firms.length ? all.filter(c => options.draft.firms.includes(slugOf(c)))
        : draftServices.length ? all.filter(c => (c.codes || []).some(code => draftServices.includes(code))).slice(0, 8) : [];
    } catch (err) { console.error('draftFirms:', err.message); }
  }
  const draftRecipients = require('../config/draft-recipients-copy')[locale];
  const draft = options.draft ? {
    from: options.draft.from,
    recipients: { copy: draftRecipients, chosen: options.draft.firms.length > 0, connected: draftFirms.filter(c => !c.unconfirmed), pending: draftFirms.filter(c => c.unconfirmed) },
    // Выбранные компании — строкой в тексте: её видит модератор.
    text: draftLink.text(options.draft, locale) + (options.draft.firms.length && draftFirms.length ? `\n${draftRecipients.field}: ${draftFirms.map(c => c.name).join(', ')}` : ''),
    review: draftLink.review(options.draft),
    card: draftLink.card(options.draft, locale),
    city: catalogCity ? servicePages.inCity(catalogCity, locale) : '',
    services: draftServices.map(key => ({ category: categories.find(c => c.slug === key), count: masters.filter(m => servesKey(m, key)).length }))
      .filter(item => item.count).map(item => ({ label: item.category['name_' + locale] || item.category.name_ru, count: item.count })),
  } : null;

  // Кнопка «Решить с ChatGPT» (config/chatgptPrompt.js): сценарий — по адресу страницы, иначе по её заголовку. Пока
  // только по адресу с ?gpt=1: проверка на настоящих страницах до показа всем (на них ведёт тестовая страница /chatgpt).
  let aiSolve = null;
  if (!options.draft) {
    const slug = servicePage ? servicePage.slug : page ? page.slug : '';
    const content = page && page.content && page.content[locale];
    let aiCompanies = [], aiFirst = [];
    try {
      aiCompanies = [...await require('../services/companyPage.service').homeCards(locale, 60), ...await require('../services/listing.service').homeCards(locale, 200)];
      const pageSlug = servicePage ? servicePage.slug : page ? page.slug : '';
      aiFirst = pageSlug ? await listings.slugsForPage(pageSlug) : [];
      if (!aiFirst.length && focusServices) aiFirst = aiCompanies.filter(c => (c.codes || []).some(code => focusServices.includes(code))).map(c => c.href.split('/').pop());
    } catch (err) { console.error('aiCompanies:', err.message); }
    const title = servicePage ? servicePage.h1 : content ? [content.title, content.accent].filter(Boolean).join(' ') : '';
    aiSolve = chatgptPrompt.build({
      base: getBaseUrl(), lang: locale, catalog: await assistantCatalog.getOrEmpty(), city: catalogCity,
      scenario: chatgptPrompt.scenarioFor(locale, { slug, title }),
      source: getBaseUrl() + localizedPath(locale, slug ? '/s/' + slug : '/'),
      companies: aiCompanies, all: aiCompanies, first: aiFirst, from: slug || 'home',
    });
  }

  // Пришёл по ссылке менеджера (/z/<token>) — подставим телефон в форму заявки.
  let prefillPhone = '';
  const inviteToken = req.cookies.order_invite;
  if (inviteToken) {
    const invite = await managerService.getClientInvite(inviteToken);
    if (invite) prefillPhone = invite.phone;
  }

  // Ссылки на страницы задач: с главной и между собой, чтобы поисковик и человек находили их все.
  const landingLinks = (await publishedLandings())
    .filter(item => item.id !== page?.id && item.languages.includes(locale))
    .map(item => ({ href: localizedPath(locale, '/s/' + item.slug), title: [item.content[locale].title, item.content[locale].accent].filter(Boolean).join(' ') }));

  // На странице услуги или задачи — только её исполнители, не больше 30 (весь список — на главной): иначе все страницы
  // для поиска почти одинаковы и весят 750 КБ. Числа в тексте считаются по всем.
  const FOCUS_CARDS = 30;
  const cardMasters = (servicePage || page) && focusServices ? masters.filter(m => focusServices.some(key => servesKey(m, key))).slice(0, FOCUS_CARDS) : masters;
  const moreMasters = cardMasters.length < masters.length ? { href: localizedPath(locale, '/') + '#masters-section', count: masters.length } : null;

  // Хэштеги главной: у каждого исполнителя каталога этого города свои, в ряду — самые частые, с числом.
  const simpleSearch = options.simple ? require('../config/service-search-words').forPage(categories, locale, cardMasters) : null;
  // Хэштег страницы первый в ряду и нажат сразу: каталог открывается её исполнителями. У страницы задачи из
  // двух услуг — хэштег группы с теми же услугами (грузчики и перевозка — #переезд), иначе — первой услуги.
  let pageFocus = null;
  if (simpleSearch && focusServices) {
    const same = tag => tag.kind !== 'feature' && tag.services.length === focusServices.length && focusServices.every(key => tag.services.includes(key));
    const tag = simpleSearch.tags.find(same) || simpleSearch.tags.find(item => item.key === focusServices[0]);
    pageFocus = { services: focusServices, preset: tag ? { key: tag.key, label: '#' + tag.label } : null };
    if (tag) simpleSearch.rowTags = [tag, ...simpleSearch.rowTags.filter(item => item.key !== tag.key)].slice(0, 10);
  }
  // На странице услуги к отметкам её исполнителей добавляются особенности-хэштеги (#сборка мебели, #демонтаж) с
  // числом: те же, что на их карточках, — у грузчиков отметок нет, а это единственные живые данные о работах.
  if (servicePage && simpleSearch) {
    const keysOf = m => simpleSearch.byMaster.get(m.id)?.keys || [];
    simpleSearch.tags.filter(tag => tag.kind === 'feature').forEach(tag => {
      const count = servicePage.providers.filter(m => keysOf(m).includes(tag.key)).length;
      if (count) servicePage.features.push({ name: tag.label, count });
    });
  }

  // Компания или частный исполнитель: у компании своя страница /company/<slug>.
  try {
    const own = new Map((await require('../config/db').query('SELECT id, public_slug FROM masters WHERE public_slug IS NOT NULL')).rows.map(r => [r.id, r.public_slug]));
    masters.forEach(m => { m.isCompany = own.has(m.id); if (m.isCompany) m.companyHref = localizedPath(locale, '/company/' + own.get(m.id)); });
  } catch (err) { console.error('isCompany:', err.message); }
  // Своя страница у подключённого исполнителя (services/khelosnebi.service.js): имя на карточке ведёт на неё.
  try {
    const pages = await require('../services/khelosnebi.service').registeredPages();
    masters.forEach(m => { if (!m.isCompany && pages.has(m.id)) m.pageHref = localizedPath(locale, '/khelosani/m' + m.id); });
  } catch (err) { console.error('master pages:', err.message); }
  // Разделы главной: только на самой главной (не на страницах задач, услуг и черновиков).
  let sectors = null;
  if (options.simple && !page && !servicePage && !options.draft) {
    const copy = require('../config/home-sectors-copy')[locale], icons = { van: 'fa-truck', movers: 'fa-people-carry-box', junk: 'fa-trash-can' };
    let companies = [];
    try {
      const confirmed = await require('../services/companyPage.service').homeCards(locale);
      companies = [...confirmed, ...await require('../services/listing.service').homeCards(locale)];
    } catch (err) { console.error('homeCards:', err.message); }
    // Задачи — только те, чья страница открыта: автоматическая с исполнителями или страница задачи.
    const open = new Set(cityPages.filter(item => item.indexable).map(item => item.slug));
    landingLinks.forEach(item => open.add(item.href.split('/').pop()));
    const tasks = require('../config/tasks-map').filter(x => open.has(x.page)).map(x => ({ title: x[locale], href: localizedPath(locale, '/s/' + x.page) }));
    let catalogList = [];
    try { catalogList = await require('../services/catalogPages.service').index(locale); } catch (err) { console.error('home catalog:', err.message); }
    // Плитки разделов: частные мастера Тбилиси (вместе с подключёнными) и разделы компаний; одноимённые — один раз.
    let cats = [], mastersTotal = 0;
    try {
      const kh = require('../services/khelosnebi.service');
      cats = ((await kh.index(locale)).find(c => c.city === 'tbilisi') || { cats: [] }).cats;
      mastersTotal = (await kh.stats()).masters;
    } catch (err) { console.error('home masters:', err.message); }
    const seen = new Set(cats.map(c => c.name.toLowerCase()));
    cats = [...cats, ...catalogList.filter(p => !seen.has(p.name.toLowerCase())).map(p => ({ name: p.name, n: p.n, href: p.href }))].sort((a, b) => b.n - a.n);
    const home = { ka: { title: 'ხელოსნები და კომპანიები კატეგორიებით', allCats: 'ყველა კატეგორია', masters: 'კერძო ხელოსნები', people: 'xtender-ზე დაკავშირებული', prices: 'რა ღირს:' },
      ru: { title: 'Мастера и компании по разделам', allCats: 'Все разделы', masters: 'Частные мастера', people: 'Подключены к xtender', prices: 'Сколько стоит:' },
      en: { title: 'Tradespeople and companies by category', allCats: 'All categories', masters: 'Independent tradespeople', people: 'On xtender', prices: 'How much:' } }[locale] || {};
    sectors = { copy, catalogList, cats, home, prices: require('../config/prices').PAGES.map(p => ({ name: p.short[locale] || p.short.ka, href: localizedPath(locale, '/fasebi/' + p.slug) })), masters: mastersTotal, mastersHref: localizedPath(locale, '/khelosnebi'), catalogHref: localizedPath(locale, '/catalog'), catalogCopy: require('../config/catalog-pages-copy')[locale], tasks, companies, people: masters.filter(m => !m.isCompany).length, joinHref: localizedPath(locale, '/join'), items: ['van', 'movers', 'junk'].map(key => {
      const slug = cityPages.find(item => item.indexable && item.category.slug === key)?.slug;
      return { icon: icons[key], title: copy.items[key][0], text: copy.items[key][1], count: masters.filter(m => servesKey(m, key)).length,
        href: slug ? localizedPath(locale, '/s/' + slug) : '#masters-section' };
    }) };
  }

  // Новая главная (config/home-groups.js): шесть групп разделов, популярное, подключённые компактно.
  let homeV2 = null;
  if (sectors) {
    try {
      const HG = require('../config/home-groups'), kh = require('../services/khelosnebi.service'), { CATS } = require('../config/khelosnebi');
      const k = HG.COPY[locale] || HG.COPY.ka;
      const open = new Set(sectors.cats.map(c => c.href));
      const pages = new Map(sectors.catalogList.map(p => [p.slug, p]));
      // Компании в списке раздела (listing.service.countsByCategory) — рядом с числом мастеров, как в самом списке.
      let firmsBy = {};
      try { firmsBy = await require('../services/listing.service').countsByCategory(); } catch (err) { console.error('home firms:', err.message); }
      const item = async code => { const c = CATS.find(x => x.code === code), href = kh.listHref(code, locale), n = await kh.countIn(code);
        const firm = pages.get(HG.COMPANY_OF[code]);
        return c && n && open.has(href) ? { name: c[locale] || c.ka, n, fn: firmsBy[code] || 0, href, firms: firm ? { n: firm.n, href: firm.href } : null } : null; };
      const groups = [];
      for (const g of HG.GROUPS) {
        const items = g.key === 'shops' ? HG.SHOPS.map(slug => pages.get(slug)).filter(Boolean).map(p => ({ name: p.name, n: p.n, href: p.href, firms: null }))
          : (await Promise.all(g.codes.map(item))).filter(Boolean).sort((a, b) => (b.n + b.fn * 4) - (a.n + a.fn * 4));
        if (items.length) groups.push({ key: g.key, icon: g.icon, title: k.groups[g.key], items });
      }
      let companiesTotal = 0;
      try { companiesTotal = (await require('../services/catalogPages.service').cards(locale)).length; } catch (err) { console.error('home total:', err.message); }
      // Новые компании из Facebook — кружками, как сторис (listing.service.stories).
      let stories = [];
      try { stories = await require('../services/listing.service').stories(locale); } catch (err) { console.error('home stories:', err.message); }
      // Ряды предложений по разделам каталога (listing.service.offers): товарные группы компаний, ссылка на страницу компании.
      let offers = [];
      try { offers = await require('../services/listing.service').offers(locale); } catch (err) { console.error('home offers:', err.message); }
      const total = sectors.masters + companiesTotal, cg = await categoryService.catalogGroups(locale);
      const confirmed = new Set(sectors.companies.filter(c => !c.unconfirmed).map(c => c.href));
      // Сначала компании с карточкой на главной (лого, описание), потом подключённые мастера со своей страницей.
      const peopleAll = [...masters.filter(m => m.companyHref && confirmed.has(m.companyHref)), ...masters.filter(m => !m.isCompany && m.pageHref)].map(m => ({ id: m.id, name: m.display_name || m.name, what: [...new Set([m.service_type, ...(m.services || []).map(x => x.service_type)])].map(key => (cg.find(g => g.key === key) || {}).label).filter(Boolean).slice(0, 2).join(', '), href: m.pageHref || m.companyHref, company: !m.pageHref && Boolean(m.companyHref) }));
      // На главной — мастера из разных видов работ (первый по каждому виду), потом остальные: не шесть грузчиков подряд.
      const kindOf = p => String(p.what || '').split(', ')[0], seenKind = new Set();
      const firstOfKind = peopleAll.filter(p => !seenKind.has(kindOf(p)) && seenKind.add(kindOf(p)));
      const people = [...firstOfKind, ...peopleAll.filter(p => !firstOfKind.includes(p))].slice(0, 6);
      homeV2 = { k, hints: HG.hints(locale), pc: require('../config/person-card'), groups, total: (total >= 100 ? Math.floor(total / 100) * 100 : total).toLocaleString('ru-RU'), people, peopleN: sectors.people, peopleHref: localizedPath(locale, '/khelosnebi'),
        urgent: (await Promise.all(HG.URGENT.map(item))).filter(Boolean),
        popular: HG.POPULAR.map(code => ({ label: k.chips[code], icon: HG.POPULAR_ICONS[code], href: kh.listHref(code === 'van' ? 'movers' : code, locale) })),
        cardsTitle: (require('../config/khelosnebi').UI[locale] || require('../config/khelosnebi').UI.ka).homeCards,
        // Под поиском — большие карточки разделов (как «Поручите дела специалистам» у Яндекса), до восьми открытых.
        cards: (await Promise.all(HG.CARDS.map(async ([code, icon]) => { const c = CATS.find(x => x.code === code), n = await kh.countIn(code), href = kh.listHref(code, locale);
          return c && n >= 3 && open.has(href) ? { text: c[locale] || c.ka, icon, n, href } : null; }))).filter(Boolean).slice(0, 8),
        firms: sectors.catalogList.filter(p => p.n >= 3).sort((a, b) => b.n - a.n).map(p => ({ name: p.name, n: p.n, href: p.href })),
        prices: sectors.prices, joinHref: sectors.joinHref, stories: stories.length >= 3 ? stories : [], storiesHref: sectors.catalogHref, offers };
    } catch (err) { console.error('homeV2:', err.message); }
  }

  // Страницы услуг и задач: мастера — тем же блоком, что в разделе мастеров (карточки, переход на карточку, фильтр, подразделы).
  let xm = null;
  if (options.simple && focusServices && focusServices.length) {
    try { xm = await require('../services/khelosnebi.service').forService(focusServices, catalogCity?.slug || 'tbilisi', locale); }
    catch (err) { console.error('xm list:', err.message); }
  }
  // Страница «услуга + город» — верх как у новой главной (partials/service-hero.ejs): тексты общие с главной.
  const serviceHero = options.simple && options.auto ? { k: require('../config/home-groups').COPY[locale] || require('../config/home-groups').COPY.ka } : null;
  res.render('index', {
    xm,
    homeV2,
    serviceHero,
    homeLayout: req.query.v === '2' ? 2 : 1,   // ?v=2 — «идеальный» расклад главной (макет, не для поиска)
    sectors,
    kindCopy: options.simple ? require('../config/home-sectors-copy')[locale] : null,
    consent: await consentService.bundle('client', locale),
    landing: page ? await landingPages.view(page, locale, catalogCity?.id) : null,
    landingLinks,
    masters,
    cardMasters,
    moreMasters,
    catalogCities,
    catalogCity,
    catalogCallPriceTetri,
    prefillPhone,
    clientStrings: clientStrings(locale),
    catalogGroups: await categoryService.catalogGroups(locale),
    // Таблица «Компании и цены» (каталог компаний, docs/company-catalog.md) — на страницах услуг и задач Тбилиси.
    listingTable: (servicePage || page) && focusServices && catalogCity?.slug === 'tbilisi' ? await listings.forPage(servicePage ? servicePage.slug : page.slug, focusServices, locale) : [],
    listingCopy: require('../config/listing-copy')[locale] || require('../config/listing-copy').ka,
    catalogServiceConfig: await categoryService.configForView(locale),
    simpleHome: Boolean(options.simple),
    simpleSearch,
    servicePage,
    pageFocus,
    draft,
    llmsUrl: getBaseUrl() + '/llms.txt',
    agentHint: agentApi.agentHint(getBaseUrl()),
    // Блок «For AI assistants» внизу страницы: правило, формат ссылки, коды услуг с исполнителями.
    aiGuide: agentApi.homeGuide(getBaseUrl(), await assistantCatalog.getOrEmpty()),
    aiSolve,
    // Параметры ссылки-черновика, которые переключатель языка уносит с собой (partials/lang-switch).
    switchQuery: options.switchQuery || '',
    // Ссылки внизу каждой страницы: открытые поиску страницы «услуга + город» (на странице услуги — остальные,
    // соседние первыми), затем страницы задач.
    serviceLinks: servicePage ? servicePage.others : cityPages.filter(item => item.indexable).map(item => ({ href: localizedPath(locale, '/s/' + item.slug), title: servicePages.title(item, locale) })),
    linksTitle: catalogCity ? t('seo_links_title').replace('{city}', servicePages.inCity(catalogCity, locale)) : t('home_services_title'),
    // Подбор по смыслу (ИИ) пока включается только ссылкой с ?ai=1 — для проверки владельцем на проде.
    aiMatch: Boolean(options.simple && req.query.ai === '1' && require('../services/taskMatch.service').enabled()),
  });
}

router.get('/', asyncHandler(async (req, res) => {
  if (redirectToCookieLocale(req, res, '')) return;
  // Главная по эскизу владельца 2026-10-16: поле задачи, вкладки услуг, поиск, каталог, SEO-текст;
  // пояснения убраны за «Как это работает?». Страницы задач и услуг (/s/<slug>) — в той же вёрстке.
  await renderHome(req, res, resolveLocale(req, res, '/'), null, { simple: true });
}));

// Ссылка-черновик от ИИ-ассистента (config/draftLink.js, docs/ai-agent-api.md): главная с вписанным в поле
// текстом задачи, дальше обычная форма. Язык — из адреса (/ru/draft), иначе параметр lang, иначе по тексту.
// Страница закрыта от поиска; адрес в карточке предпросмотра — полный, с параметрами.
router.get('/draft', asyncHandler(async (req, res) => {
  const draft = draftLink.parse(req.query);
  if (!draft) return res.redirect(302, localizedPath(normalizeLang(req.params.locale), '/'));
  const locale = normalizeLang(req.params.locale || draft.lang);
  res.locals.lang = locale;
  res.locals.t = translate(locale);
  res.cookie('lang', locale, LANG_COOKIE_OPTS);
  const seo = buildSeo(locale, '/draft');
  seo.canonical = getBaseUrl() + req.originalUrl;
  // Подсказка «есть версия на вашем языке» вела бы на пустой /draft: выключена. Переключатель языка уносит
  // параметры ссылки, кроме lang, — язык решает адрес.
  seo.hreflang = {};
  res.locals.seo = seo;
  const carried = new URLSearchParams(req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?') + 1) : '');
  carried.delete('lang');
  await renderHome(req, res, locale, null, { simple: true, draft, switchQuery: carried.toString() });
}));

// Тестовая страница кнопки «Решить с ChatGPT» (владелец 2026-10-21): три сценария первого этапа — проверка на телефонах
// и компьютере до того, как кнопка встанет на настоящие страницы. Закрыта от поиска, в карте сайта и в ссылках её нет.
router.get('/chatgpt', asyncHandler(async (req, res) => {
  if (redirectToCookieLocale(req, res, '/chatgpt')) return;
  const locale = resolveLocale(req, res, '/chatgpt');
  res.set('Cache-Control', 'private, no-store');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  const base = getBaseUrl();
  const [catalog, cities] = await Promise.all([assistantCatalog.getOrEmpty(), masterService.getActiveCities()]);
  const city = cities.find(item => item.slug === 'tbilisi') || cities[0];
  // У сценария со своей страницей — ссылка на неё с ?gpt=1 (там кнопка тоже видна); у ремонта страницы нет.
  const items = chatgptPrompt.TEST_SCENARIOS.map(id => {
    const slug = aiScenarios[id].pages[0];
    const path = localizedPath(locale, slug ? '/s/' + slug : '/');
    const ai = chatgptPrompt.build({ base, lang: locale, catalog, city, scenario: chatgptPrompt.scenarioFor(locale, { id }), source: base + path });
    return { ai, page: slug ? path + (locale === 'ka' ? '?lang=ka&gpt=1' : '?gpt=1') : null };
  });
  res.render('chatgpt-test', { items, maxUrl: chatgptPrompt.MAX_URL });
}));

// Адрес, по которому эта главная проверялась до выкладки (2026-10-16): ведёт на главную того же языка.
router.get('/demo', (req, res) => {
  res.redirect(301, localizedPath(normalizeLang(req.params.locale || req.query.lang), '/'));
});

// Страница под рекламу и поиск. Параметры адреса (gclid, utm_*) при переадресациях сохраняются:
// по ним Google связывает клик с заявкой.
router.get('/s/:slug', asyncHandler(async (req, res, next) => {
  const page = await landingPages.getBySlug(req.params.slug);
  if (!page) {
    // Нет страницы задачи — может быть автоматическая «услуга + город» (/s/mushebi-tbilisi). Она есть на всех
    // трёх языках; язык выбирается так же, как у остальных страниц.
    const auto = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(req.params.slug) ? await servicePages.find(req.params.slug) : null;
    if (!auto) return next();
    const path = '/s/' + req.params.slug;
    if (redirectToCookieLocale(req, res, path)) return;
    if (await renderHome(req, res, resolveLocale(req, res, path), null, { simple: true, auto }) === false) return next();
    return;
  }
  const path = '/s/' + page.slug;
  const wanted = normalizeLang(req.params.locale);
  const query = new URLSearchParams(req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?') + 1) : '');
  const to = (lang, suffix) => {
    if (lang === 'ka') query.set('lang', 'ka'); else query.delete('lang');
    const rest = query.toString();
    return localizedPath(lang, suffix) + (rest ? '?' + rest : '');
  };
  const langs = page.is_active ? landingPages.languages(page) : [];
  // Выключенная страница не тупик для рекламы: ведёт на главную.
  if (!langs.length) return res.redirect(302, to(wanted, '/'));
  // Тот же порядок, что у остальных страниц (redirectToCookieLocale): адрес без языка и запомненный
  // ru/en — уводим на языковую версию, но только если страница на этом языке есть.
  if (!req.params.locale && req.query.lang !== 'ka') {
    const remembered = normalizeLang(req.cookies.lang);
    if (remembered !== 'ka' && langs.includes(remembered)) return res.redirect(302, to(remembered, path));
  }
  if (!langs.includes(wanted)) return res.redirect(302, to(langs.includes('ka') ? 'ka' : langs[0], path));

  const locale = resolveLocale(req, res, path);
  const seo = res.locals.seo, homeLinks = buildSeo(locale, '/').alternates;
  // Поисковикам объявляем только языки, на которых страница есть; переключатель языка с остальных
  // ведёт на главную.
  seo.hreflang = Object.fromEntries(langs.map(lang => [lang, seo.alternates[lang]]));
  seo.xDefault = seo.hreflang.ka || seo.hreflang[langs[0]];
  for (const lang of Object.keys(seo.alternates)) if (!langs.includes(lang)) seo.alternates[lang] = homeLinks[lang];
  await renderHome(req, res, locale, page, { simple: true });
}));

// Мини-страница компании (docs/company-pages.md). Предпросмотр по закрытой ссылке — до подтверждения, не индексируется;
// публичная — у исполнителя, подтвердившего анкету и прошедшего модерацию. Язык — префикс адреса (/ru, /en), как везде.
const liveFeed = require('../services/liveFeed.service');
const companyPages = require('../services/companyPage.service');
router.get('/company/preview/:token', asyncHandler(async (req, res, next) => {
  const lang = normalizeLang(req.params.locale || req.query.lang);
  const c = await companyPages.byPreviewToken(req.params.token, lang);
  if (!c) return next();
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  res.render('company', { c, seo: null, langHref: code => `/company/preview/${req.params.token}?lang=${code}` });
}));
router.get('/company/:slug', asyncHandler(async (req, res, next) => {
  const lang = normalizeLang(req.params.locale);
  const c = await companyPages.bySlug(req.params.slug, lang);
  if (c) {
    const seo = buildSeo(lang, '/company/' + c.slug);
    return res.render('company', { c, seo, langHref: code => seo.alternates[code] });
  }
  // Компания ещё не на xtender: карточка каталога по фактам с её сайта (docs/company-catalog.md).
  const asked = req.query.k ? await require('../services/reviewRequest.service').byToken(req.params.slug, req.query.k) : null;
  const l = await listings.bySlug(req.params.slug, lang, { visitor: asked ? asked.visitor : req.cookies?.xv });
  if (!l) return next();
  l.reviewRequestOn = await settingsService.getReviewRequestSms().catch(() => false);
  res.set('Cache-Control', 'private, no-cache');
  const seo = buildSeo(lang, '/company/' + l.slug);
  // Значки ассистентов на карточке (с 2026-12-02 — для всех).
  let ai = null;
  {
    const services = l.items.map(i => i.title).join(', ');
    ai = chatgptPrompt.build({ base: getBaseUrl(), lang, catalog: await assistantCatalog.getOrEmpty(), source: seo.canonical,
      scenario: { ...chatgptPrompt.scenarioFor(lang, { slug: 'company-' + l.slug, title: `${l.name} — ${services}` }), id: 'company' },
      first: [l.slug], from: l.slug, companies: [{ name: l.name, services, codes: l.items.map(i => i.code), extras: l.extraCodes || [], href: new URL(seo.canonical).pathname, unconfirmed: true, confirmed: Boolean(l.confirmed) }] });
  }
  res.render('listing', { l, seo, ai, langHref: code => seo.alternates[code] });
}));

// Кнопки связи на карточке каталога: считаем нажатие и уводим в телефон / WhatsApp / Viber. Поиску не нужно.
const listings = require('../services/listing.service');
// Кука xv — метка браузера: кто связался с компанией с её карточки, тот может оставить отзыв (не номер и не имя).
router.get('/go/:slug/:channel', (req, res, next) => {
  // Прежние прямые ссылки: номер теперь открывается на странице компании после кода из SMS.
  if (!/^[a-z0-9-]{1,80}$/.test(req.params.slug)) return next();
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' });
  res.redirect(302, localizedPath(normalizeLang(req.params.locale), '/company/' + req.params.slug) + '#contact');
});
// Плеер ролика компании: адрес Facebook в коде страницы не светится, плеер приходит переадресацией отсюда.
router.get('/company/:slug/video/:n([0-9])', asyncHandler(async (req, res, next) => {
  const embed = await listings.videoEmbed(req.params.slug, req.params.n);
  if (!embed) return next();
  res.set({ 'Cache-Control': 'public, max-age=3600', 'X-Robots-Tag': 'noindex, nofollow' });
  // ?autoplay=1 — из окна рилсов на главной: человек сам нажал, ролик стартует сразу.
  res.redirect(302, req.query.autoplay === '1' ? embed + '&autoplay=true' : embed);
}));
const LISTING_CONTACTS_PER_HOUR = 20;
// Без кода из SMS (settings.service.getCatalogOpenContacts): лимит считаем по адресу, чтобы базу номеров нельзя было выкачать скриптом.
const OPEN_CONTACTS_PER_HOUR = 40;
async function contactGate(req) {
  const phone = await require('../services/catalogSession.service').getPhone(req);
  if (!phone && !(await require('../services/settings.service').getCatalogOpenContacts())) return { needsVerification: true };
  const redis = require('../config/redis'), key = phone ? `listing_contact_limit:${phone}` : `listing_contact_limit:ip:${req.ip || 'unknown'}`, count = await redis.incr(key);
  if (count === 1) await redis.expire(key, 3600);
  return { phone, limited: count > (phone ? LISTING_CONTACTS_PER_HOUR : OPEN_CONTACTS_PER_HOUR) };
}
router.post('/company/:slug/contact', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const gate = await contactGate(req), phone = gate.phone;
  const feedLine = (outcome, gated) => liveFeed.fromRequest(req, async () => liveFeed.clickLine(req.body?.channel, 'карточка компании ' + liveFeed.link('/company/' + req.params.slug, req.params.slug), outcome),
    { loud: true, count: { click: req.body?.channel, gate: gated, opened: !gated, where: 'Компания ' + req.params.slug } });
  if (gate.needsVerification) { feedLine(liveFeed.NEEDS_CODE, true); return res.json({ success: false, needsVerification: true }); }
  if (gate.limited) return res.status(429).json({ success: false });
  let visitor = /^[a-f0-9]{32}$/.test(req.cookies?.xv || '') ? req.cookies.xv : null;
  if (!visitor) visitor = require('crypto').randomBytes(16).toString('hex');
  const result = await listings.contact(req.params.slug, req.body?.channel, normalizeLang(req.params.locale), visitor);
  if (!result) return res.status(404).json({ success: false });
  feedLine(liveFeed.OPENED, false);
  res.cookie('xv', visitor, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 365 * 24 * 3600 * 1000 });
  // Просьба об отзыве через 2 дня (выключатель в админке; пока выключено — ничего не пишет); без номера звонящего (открыто без кода) слать некому.
  if (phone) require('../services/reviewRequest.service').schedule({ slug: req.params.slug, phone, visitor, lang: normalizeLang(req.params.locale) }).catch(err => console.error('[review-request] schedule:', err.message));
  res.json({ success: true, href: result.href, phone: result.phone, ...(req.body?.channel === 'whatsapp' ? { wa: result.wa } : {}) });
}));
// Отзыв с карточки каталога: нужен номер, подтверждённый кодом (сессия каталога, /api/catalog/otp/*), и нажатие
// кнопки связи с этой карточки в этом браузере. Публикует модератор кнопкой в Telegram.
router.post('/company/:slug/review', asyncHandler(async (req, res) => {
  const phone = await require('../services/catalogSession.service').getPhone(req);
  const input = { ...(req.body || {}), visitor: req.cookies?.xv, phone, lang: normalizeLang(req.params.locale) };
  // Личная ссылка из SMS с просьбой об отзыве: знает, кто и кому звонил, второй код не нужен.
  const rr = require('../services/reviewRequest.service'), asked = req.body?.k ? await rr.byToken(req.params.slug, req.body.k) : null;
  if (asked) { input.visitor = asked.visitor; input.phone = asked.phone; }
  const result = await companyPages.submitReview(req.params.slug, input) || await listings.submitReview(req.params.slug, input);
  if (!result) return res.status(404).json({ success: false });
  if (result.error === 'phone') return res.status(401).json({ success: false, error: 'phone' });
  if (result.error) return res.status(400).json({ success: false, error: result.error });
  if (asked) await rr.markDone(asked.id).catch(() => {});
  res.json({ success: true });
}));
// «Это моя компания» / «удалить страницу» с карточки каталога.
// Шаги владельца со страницы (открыл по своей ссылке, нажал «Подтвердить»): в журнал, ответ всегда пустой 204.
router.post('/company/:slug/owner-step', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const body = req.body || {};
  await require('../services/ownerEvents.service').fromPage(req.params.slug, { step: body.step, detail: body.detail || '', utm: body.utm, ua: req.get('user-agent') });
  res.status(204).end();
}));
// Подтверждение страницы кодом по SMS на мобильный номер компании (services/ownerSms.service.js): код → выбор.
const OWNER_SMS_STATUS = { not_found: 404, rate_limited: 429, expired: 410 };
function ownerSmsReply(res, result) {
  res.set('Cache-Control', 'no-store');
  if (result.error) return res.status(OWNER_SMS_STATUS[result.error] || 400).json({ success: false, error: result.error });
  res.json({ success: true, ...(result.token ? { token: result.token } : {}) });
}
router.post('/company/:slug/owner-sms/send', asyncHandler(async (req, res) => {
  ownerSmsReply(res, await require('../services/ownerSms.service').send(req.params.slug, req.ip));
}));
router.post('/company/:slug/owner-sms/verify', asyncHandler(async (req, res) => {
  ownerSmsReply(res, await require('../services/ownerSms.service').verify(req.params.slug, req.body?.code, normalizeLang(req.params.locale)));
}));
router.post('/company/:slug/owner-sms/choose', asyncHandler(async (req, res) => {
  ownerSmsReply(res, await require('../services/ownerSms.service').choose(req.params.slug, req.body?.token, req.body?.action));
}));
router.post('/company/:slug/request', asyncHandler(async (req, res) => {
  const result = await listings.request(req.params.slug, req.body?.kind, { contact: req.body?.contact, note: req.body?.note });
  if (!result) return res.status(404).json({ success: false });
  if (result.error) return res.status(400).json({ success: false, error: result.error });
  res.json({ success: true });
}));
// Каталог категорий и поиск для людей; результаты поиска закрыты от Google (владелец 2026-12-02).
const catalogPages = require('../services/catalogPages.service');
async function catalogLocals(req, lang, suffix, topic) {
  const seo = buildSeo(lang, suffix);
  const open = new Set([...(await publishedLandings()).filter(p => p.languages.includes(lang)).map(p => p.slug), ...(await servicePages.published(await landingSlugs())).map(p => p.slug)]);
  const tasks = require('../config/tasks-map').filter(x => open.has(x.page)).map(x => ({ title: x[lang], href: localizedPath(lang, '/s/' + x.page) }));
  let ai = null;
  try {
    const all = await listings.homeCards(lang);
    ai = chatgptPrompt.build({ base: getBaseUrl(), lang, catalog: await assistantCatalog.getOrEmpty(), source: seo.canonical, from: topic.from, all, companies: all, first: topic.first || [],
      scenario: { ...chatgptPrompt.scenarioFor(lang, { slug: topic.from, title: topic.title }), id: 'catalog' } });
  } catch (err) { console.error('catalog ai:', err.message); }
  return { lang, seo, tasks, ai, base: lang === 'ka' ? '' : '/' + lang, k: require('../config/catalog-pages-copy')[lang], pc: require('../config/person-card') };
}
router.get('/catalog', asyncHandler(async (req, res) => {
  const lang = normalizeLang(req.params.locale), q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
  const k = require('../config/catalog-pages-copy')[lang];
  const l = await catalogLocals(req, lang, '/catalog', { from: 'catalog', title: k.title });
  const result = q ? await catalogPages.search(q, lang) : null;
  if (q) await catalogPages.remember(q, result.categories.length + result.tasks.length + result.companies.length);
  // Частные мастера Тбилиси (services/khelosnebi.service.js): разделы с 3+ мастерами — ссылками со страницы каталога.
  let masters = [];
  try { masters = ((await require('../services/khelosnebi.service').index(lang)).find(c => c.city === 'tbilisi') || { cats: [] }).cats; } catch (err) { console.error('catalog masters:', err.message); }
  res.render('catalog', { ...l, q, result, cat: null, list: await catalogPages.index(lang), title: k.title + ' | xtender.ge', metaDescription: k.lead, indexable: !q,
    masters, mastersTitle: require('../config/khelosnebi').COPY[lang].masters });
}));
// Поиск «на два шага вперёд» (docs/search-journey.md): задача человека → кто сделает и что понадобится дальше.
// Результат закрыт от Google (адрес с ?q), пустая страница — тоже, пока владелец не решил, чем она станет.
const searchLocals = (lang, q, r) => { const journeys = require('../config/search-journeys'); return { lang, base: lang === 'ka' ? '' : '/' + lang, k: journeys.COPY[lang], r, q, examples: journeys.EXAMPLES.map(e => e[lang]), Q: journeys,
  pc: require('../config/person-card'), orderHref: (lang === 'ka' ? '/' : '/' + lang) + '#post-section' }; };
const searchQuery = req => (typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 200) : '');
// Страница отдаётся сразу: задача из таблицы — целиком, остальные — главный блок и «загрузка», остальное дозагружает /search/body
// (там ждём ИИ). wait=1 — то же одним куском, для браузера без скрипта.
router.get('/search', asyncHandler(async (req, res) => {
  const lang = normalizeLang(req.params.locale), q = searchQuery(req), r = await require('../services/journey.service').search(q, lang, { ai: req.query.wait === '1' });
  const goods = q ? await require('../services/products.service').match(q, lang, 4).catch(() => []) : [];
  if (goods.length) r.found = true;
  if (q && !r.pending) await catalogPages.remember(q, r.found ? 1 : 0);
  const k = require('../config/search-journeys').COPY[lang];
  res.set('Cache-Control', 'no-store');
  const rankSrc = q && req.query.rank !== '0' && require('../services/rank.service').enabled() ? (lang === 'ka' ? '' : '/' + lang) + '/search/rank?q=' + encodeURIComponent(q) : '';
  res.render('search', { ...searchLocals(lang, q, r), goods, rankSrc, seo: buildSeo(lang, '/search'), title: k.title + ' | xtender.ge', metaDescription: k.lead });
}));
// Выбор моделью (прототип, services/rank.service.js): только по ссылке с rank=1; отдаёт один блок, страница вставляет его сама.
router.get('/search/rank', asyncHandler(async (req, res) => {
  const lang = normalizeLang(req.params.locale), q = searchQuery(req), rk = await require('../services/rank.service').rank(q, lang);
  const none = { q, found: true, journey: null, main: null, steps: [], remember: [], sections: [], shops: [], tender: false, ai: false, pending: false, hl: require('../services/journey.service').stems(q), rank: rk || { items: [], failed: true } };
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
  // Модель не ответила — посетителю нечего показывать: пустой ответ, страница убирает заглушку (владелец 2026-12-15).
  if (!rk || rk.failed) return res.status(204).end();
  res.render('partials/search-body', searchLocals(lang, q, none));
}));
router.get('/search/body', asyncHandler(async (req, res) => {
  const lang = normalizeLang(req.params.locale), q = searchQuery(req), r = await require('../services/journey.service').search(q, lang, { ai: true });
  if (q && !r.found && (await require('../services/products.service').match(q, lang, 1).catch(() => [])).length) r.found = true;
  if (q) await catalogPages.remember(q, r.found ? 1 : 0);
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
  res.render('partials/search-body', searchLocals(lang, q, r));
}));
router.get('/catalog/:slug', asyncHandler(async (req, res, next) => {
  const lang = normalizeLang(req.params.locale), cat = await catalogPages.category(req.params.slug, lang);
  if (!cat) return next();
  // Справочник: сотни компаний в разделе — постранично (24 на странице). Первая страница открыта поиску, следующие — нет.
  const PER_PAGE = 24, total = cat.rows.length, pages = Math.max(1, Math.ceil(total / PER_PAGE)), page = Math.min(pages, Math.max(1, Number.parseInt(req.query.page, 10) || 1));
  cat.rows = cat.rows.slice((page - 1) * PER_PAGE, page * PER_PAGE); cat.total = total; cat.pages = pages; cat.page = page;
  const l = await catalogLocals(req, lang, '/catalog/' + cat.slug, { from: cat.slug, title: cat.h1, first: cat.rows.map(r => r.slug).filter(Boolean) });
  res.render('catalog-category', { ...l, q: '', cat, title: `${cat.h1} — ${l.k.n(total)}${page > 1 ? ' · ' + page : ''} | xtender.ge`, metaDescription: cat.intro + ' ' + l.k.requestText, indexable: cat.indexable && page === 1 });
}));
// Частные мастера из открытых объявлений (демо 2026-12-04, services/khelosnebi.service.js): списки и карточки.
const khelosnebi = require('../services/khelosnebi.service');
router.get('/khelosnebi', asyncHandler(async (req, res, next) => {
  const lang = normalizeLang(req.params.locale), cities = await khelosnebi.index(lang);
  if (!cities.length) return next();
  const seo = buildSeo(lang, '/khelosnebi'), k = require('../config/khelosnebi').COPY[lang];
  const cat = await khelosnebi.catalog(lang);
  res.render('khelosnebi', { lang, k, seo, cities, cat, l: null, langHref: code => seo.alternates[code] });
}));
// Разделы мастеров по иерархии как у Яндекс Исполнителей: /khelosnebi[/<город>]/<большой раздел>/<раздел>[/<услуга>];
// старые адреса /khelosnebi/<раздел>[/<город>] — переадресация 301 с сохранением ?p и ?q.
router.get(/^\/khelosnebi\/(.+)$/, asyncHandler(async (req, res, next) => {
  const lang = normalizeLang(req.params.locale), r = khelosnebi.parsePath(String(req.params[0] || '').split('/'));
  if (!r) return next();
  const qs = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
  if (r.old) return res.redirect(301, localizedPath(lang, khelosnebi.listPath(r.cat, r.city)) + qs);
  const l = await khelosnebi.list(r.cat.slug, r.city, lang, { page: req.query.p, q: typeof req.query.q === 'string' ? req.query.q : '', svc: r.svc, filters: khelosnebi.readFilters(req.query) });
  if (!l) return next();
  // Компании раздела — над частными мастерами, по умолчанию (config/category-companies.js): только на первой странице раздела
  // в Тбилиси, без поиска и фильтра (поиск и фильтры — про частных мастеров).
  l.companies = [];
  if (!r.svc && r.city === 'tbilisi' && !l.q && !l.filtered && l.page === 1) {
    try { l.companies = await listings.forCategory(r.cat.code, lang); } catch (err) { console.error('khelosnebi companies:', err.message); }
  }
  l.companyOrder = khelosnebi.orderHref(lang, r.cat);
  l.firmCopy = require('../config/firm-card-copy')[lang] || require('../config/firm-card-copy').ka;
  const seo = buildSeo(lang, l.path);
  // Страница 2, 3… — своя каноническая (как у Яндекс Исполнителей); поиск внутри раздела (?q) и фильтры закрыты от поиска,
  // canonical — на сам раздел.
  seo.canonical = seo.canonical.split('/').slice(0, 3).join('/') + l.canonical;
  l.prices = r.svc || r.city !== 'tbilisi' ? [] : require('../config/prices').PAGES.filter(p => p.cat === r.cat.code).map(p => ({ name: p[lang].h1, href: localizedPath(lang, '/fasebi/' + p.slug) }));
  res.render('khelosnebi', { lang, k: l.k, seo, cities: null, cat: null, l, langHref: code => seo.alternates[code] });
}));
// Ссылка из ответа ИИ-ассистента (services/assistantProviders.service.js): пишем нажатие и перекидываем на звонок или в WhatsApp.
// Адрес /to/<код> (не /go: он у площадок «Источники»). Ссылки выдаёт только плагин, по одной на исполнителя и канал; чужой код — 404. Роботов (предпросмотр ссылок, поисковики) не считаем.
const GO_BOT = /bot|crawl|spider|preview|facebookexternalhit|slurp|fetch|curl|python|headless|chatgpt|openai|whatsapp|telegram|slack|discord|embedly/i;
router.get('/to/:code', asyncHandler(async (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  if (GO_BOT.test(req.get('user-agent') || '')) return res.status(200).type('text/plain').send('xtender.ge');
  const to = await require('../services/assistantProviders.service').follow(req.params.code);
  if (to) liveFeed.fromRequest(req, async () => `🤖 <b>Перешёл из ответа ИИ-ассистента</b>: ${liveFeed.channelLabel(to.channel)}`, { loud: true });
  if (!to) return res.status(404).type('text/plain').send('Link expired. Search again at https://xtender.ge/search');
  if (to.href.startsWith('tel:')) {
    // tel: открывается страницей, а не переадресацией: не все браузеры принимают Location: tel:.
    const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    return res.type('html').send('<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=' + esc(to.href) + '"><title>' + esc(to.phone) + '</title></head><body style="font:20px sans-serif;text-align:center;padding:40px"><p><a href="' + esc(to.href) + '">' + esc(to.phone) + '</a></p></body></html>');
  }
  res.redirect(302, to.href);
}));
router.get('/khelosani/:id', asyncHandler(async (req, res, next) => {
  const lang = normalizeLang(req.params.locale), m = await khelosnebi.card(req.params.id, lang);
  if (!m) return next();
  // Ссылка из ответа ИИ-ассистента (?v=<код>, services/assistantProviders.service.js): номер человеку уже выдан и записан с этим
  // кодом — признаём код своим, чтобы отзыв (только после открытия номера) можно было оставить с этой же ссылки.
  const v = typeof req.query.v === 'string' ? req.query.v : '';
  if (/^[a-f0-9]{32}$/.test(v) && req.cookies?.xv !== v) {
    const given = await require('../config/db').query("SELECT 1 FROM khelosani_events WHERE master_id = $1 AND kind = 'contact' AND visitor = $2 LIMIT 1", [m.id, v]).catch(() => ({ rows: [] }));
    if (given.rows.length) res.cookie('xv', v, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 365 * 24 * 3600 * 1000 });
  }
  const seo = buildSeo(lang, '/khelosani/' + m.id);
  res.render('khelosani', { m, seo, langHref: code => seo.alternates[code] });
}));
router.post('/khelosani/:id/contact', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const gate = await contactGate(req);
  const feedLine = (outcome, gated) => liveFeed.fromRequest(req, async () => liveFeed.clickLine('call', 'карточка мастера ' + liveFeed.link('/khelosani/' + req.params.id, '№' + req.params.id), outcome),
    { loud: true, count: { click: 'call', gate: gated, opened: !gated, where: 'Мастер №' + req.params.id } });
  if (gate.needsVerification) { feedLine(liveFeed.NEEDS_CODE, true); return res.json({ success: false, needsVerification: true }); }
  if (gate.limited) return res.status(429).json({ success: false });
  // Метка браузера (как у компаний): по ней потом можно оставить отзыв — только тому, кто открыл номер.
  const visitor = /^[a-f0-9]{32}$/.test(req.cookies?.xv || '') ? req.cookies.xv : require('crypto').randomBytes(16).toString('hex');
  const result = await khelosnebi.contact(req.params.id, visitor);
  if (!result) return res.status(404).json({ success: false });
  feedLine(liveFeed.OPENED, false);
  res.cookie('xv', visitor, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 365 * 24 * 3600 * 1000 });
  res.json({ success: true, href: result.href, phone: result.phone });
}));
// Отзыв о мастере каталога (services/masterReview.service.js): номер подтверждён кодом и номер мастера открывали.
router.post('/khelosani/:id/review', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const lang = normalizeLang(req.params.locale), m = await khelosnebi.card(req.params.id, lang);
  if (!m) return res.status(404).json({ success: false });
  const phone = await require('../services/catalogSession.service').getPhone(req);
  const result = await require('../services/masterReview.service').save(m.id, m.name, { ...(req.body || {}), phone, visitor: req.cookies?.xv, lang });
  if (result.error === 'phone') return res.status(401).json({ success: false, error: 'phone' });
  if (result.error) return res.status(400).json({ success: false, error: result.error });
  res.json({ success: true });
}));
router.post('/khelosani/:id/request', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const result = await khelosnebi.request(req.params.id, req.body?.kind, { contact: req.body?.contact, note: req.body?.note });
  if (!result) return res.status(404).json({ success: false });
  res.status(result.error ? 400 : 200).json(result.error ? { success: false, error: result.error } : { success: true });
}));
// Фото и примеры работ мастера (services/masterMedia.service.js). Хозяин страницы — тот, кто подтвердил кодом из SMS
// номер этой карточки; загруженное публикуется после модератора (Telegram). Картинки — из базы, по адресу с ключом.
const masterMedia = require('../services/masterMedia.service');
const mediaUpload = require('multer')({ storage: require('multer').memoryStorage(), limits: { fileSize: masterMedia.MAX_BYTES, files: 1, fields: 6 } }).single('file');
router.get(/^\/media\/(\d{1,9})-([a-f0-9]{16})\.(?:jpg|png|webp)$/, asyncHandler(async (req, res, next) => {
  if (req.params.locale) return next();
  const f = await masterMedia.file(req.params[0], req.params[1]);
  if (!f) return next();
  res.set({ 'Content-Type': f.mime, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': f.approved ? 'public, max-age=604800' : 'private, no-store', 'X-Robots-Tag': f.approved ? 'all' : 'noindex' });
  res.send(f.data);
}));
// Фото и логотипы компаний, добавленные модератором (services/listingEdit.service.js).
router.get(/^\/company-media\/(\d{1,9})-([a-f0-9]{16})\.(?:jpg|png|webp)$/, asyncHandler(async (req, res, next) => {
  if (req.params.locale) return next();
  const f = await require('../services/listingEdit.service').file(req.params[0], req.params[1]);
  if (!f) return next();
  res.set({ 'Content-Type': f.mime, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=604800' });
  res.send(f.data);
}));
router.get('/khelosani/:id/own', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const phone = await require('../services/catalogSession.service').getPhone(req);
  if (!phone) return res.json({ success: false, needsVerification: true });
  const m = await khelosnebi.ownerOf(req.params.id, phone);
  if (!m) return res.status(403).json({ success: false, error: 'not_owner' });
  res.json({ success: true, items: await masterMedia.mine(m.id), maxWorks: masterMedia.MAX_WORKS });
}));
router.post('/khelosani/:id/media', (req, res, next) => mediaUpload(req, res, err => (err ? res.status(400).json({ success: false, error: 'file' }) : next())),
  asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const phone = await require('../services/catalogSession.service').getPhone(req);
    if (!phone) return res.status(401).json({ success: false, needsVerification: true });
    const m = await khelosnebi.ownerOf(req.params.id, phone);
    if (!m) return res.status(403).json({ success: false, error: 'not_owner' });
    const redis = require('../config/redis'), key = `master_media_limit:${m.id}`, count = await redis.incr(key);
    if (count === 1) await redis.expire(key, 3600);
    if (count > 30) return res.status(429).json({ success: false, error: 'limit' });
    const result = await masterMedia.add(m.id, m.name || m.id, '/khelosani/' + m.id, { kind: req.body?.kind, file: req.file, caption: req.body?.caption, price: req.body?.price });
    if (result.error) return res.status(400).json({ success: false, error: result.error });
    res.json({ success: true, items: await masterMedia.mine(m.id) });
  }));
router.post('/khelosani/:id/media/:mid/delete', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const phone = await require('../services/catalogSession.service').getPhone(req);
  const m = phone && await khelosnebi.ownerOf(req.params.id, phone);
  if (!m) return res.status(403).json({ success: false, error: 'not_owner' });
  const ok = await masterMedia.remove(m.id, req.params.mid);
  if (ok) khelosnebi.reset();
  res.json({ success: ok, items: await masterMedia.mine(m.id) });
}));
// Поиск в шапке (services/find.service.js): разделы и люди по мере ввода; номера — отдельно, кнопкой после кода.
router.get('/find', asyncHandler(async (req, res, next) => {
  if (req.params.locale) return next();
  const lang = normalizeLang(req.query.lang), q = typeof req.query.q === 'string' ? req.query.q : '';
  res.set('Cache-Control', 'no-store');
  const result = await require('../services/find.service').find(q, lang);
  if (req.query.log === '1') await catalogPages.remember(q, result.sections.length + result.people.length);
  res.json(result);
}));
// «Дозвонились?» после звонка из поиска: только от того, кто открыл номера кодом (сессия каталога); одна отметка
// на человека и мастера в сутки. Потом поднимает живые номера выше (khelosani_events).
router.post('/find/outcome', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const phone = await require('../services/catalogSession.service').getPhone(req);
  const ref = String(req.body?.ref || ''), ok = req.body?.ok === true;
  if (!phone || !/^(?:k[a-f0-9]{10}|m\d{1,7}|c[a-z0-9-]{1,60})$/.test(ref)) return res.status(400).json({ success: false });
  const id = ref[0] === 'k' ? ref.slice(1) : ref.slice(0, 16), who = phone.replace(/\D/g, '').slice(-9);
  const db = require('../config/db');
  const seen = await db.query("SELECT 1 AS x FROM khelosani_events WHERE master_id = $1 AND contact = $2 AND kind IN ('reached', 'noanswer') AND created_at > NOW() - INTERVAL '1 day' LIMIT 1", [id, who]);
  if (!seen.rows.length) await db.query('INSERT INTO khelosani_events (master_id, kind, contact) VALUES ($1, $2, $3)', [id, ok ? 'reached' : 'noanswer', who]);
  res.json({ success: true });
}));
// Страницы цен «Сколько стоит … в Тбилиси» (config/prices.js): цены по заявкам mushebi.ge и из объявлений мастеров.
router.get('/fasebi/:slug', asyncHandler(async (req, res, next) => {
  const { PAGES, COPY } = require('../config/prices');
  const lang = normalizeLang(req.params.locale), page = PAGES.find(p => p.slug === req.params.slug);
  if (!page) return next();
  const t = page[lang], k = COPY[lang], stats = await khelosnebi.catStats(page.cat).catch(() => null);
  const seo = buildSeo(lang, '/fasebi/' + page.slug), home = localizedPath(lang, '/');
  res.render('prices', { lang, k, t, page, stats, seo, langHref: code => seo.alternates[code],
    home, list: khelosnebi.listHref(page.cat, lang) || localizedPath(lang, page.list), service: localizedPath(lang, page.service),
    others: PAGES.filter(p => p !== page).map(p => ({ name: p[lang].h1, href: localizedPath(lang, '/fasebi/' + p.slug) })),
    crumbs: [{ name: k.home, href: home }, { name: k.prices }, { name: t.h1 }] });
}));
// Текстовый слой для ИИ-ассистентов: обычные GET-страницы без вёрстки. От Google закрыты (дубли страниц для людей).
const sendText = (res, body) => res.set({ 'X-Robots-Tag': 'noindex', 'Cache-Control': 'public, max-age=600', 'Access-Control-Allow-Origin': '*' }).type('text/plain; charset=utf-8').send(body);
router.get('/ai', asyncHandler(async (req, res, next) => (req.params.locale ? next() : sendText(res, await catalogPages.aiIndex(getBaseUrl())))));
router.get('/ai/search', asyncHandler(async (req, res, next) => (req.params.locale ? next() : sendText(res, await catalogPages.aiSearch(typeof req.query.q === 'string' ? req.query.q : '', getBaseUrl())))));
router.get('/ai/:slug', asyncHandler(async (req, res, next) => {
  if (req.params.locale) return next();
  const body = await catalogPages.aiCategory(req.params.slug, getBaseUrl());
  return body ? sendText(res, body) : next();
}));

// Карта сайта собирается на лету: постоянные страницы, включённые страницы задач и открытые поиску страницы
// «услуга + город» (они есть на всех трёх языках). Сбой подсчёта страниц услуг карту не роняет.
router.get('/sitemap.xml', asyncHandler(async (req, res, next) => {
  if (req.params.locale) return next();
  let services = [];
  try {
    services = (await servicePages.published(await landingSlugs())).map(item => ({ slug: item.slug, languages: ['ka', 'ru', 'en'] }));
  } catch (error) {
    console.error('Service pages unavailable:', error.message);
  }
  let companies = [];
  try {
    companies = [...await companyPages.published(), ...await listings.published()].map(slug => ({ path: '/company/' + slug, languages: ['ka', 'ru', 'en'] }));
  } catch (error) {
    console.error('Company pages unavailable:', error.message);
  }
  let catalog = [];
  try {
    catalog = ['/catalog', ...await catalogPages.published()].map(path => ({ path, languages: ['ka', 'ru', 'en'] }));
  } catch (error) {
    console.error('Catalog pages unavailable:', error.message);
  }
  let masters = [];
  try {
    masters = (await khelosnebi.published()).map(path => ({ path, languages: ['ka', 'ru', 'en'] }));
  } catch (error) {
    console.error('Master pages unavailable:', error.message);
  }
  const prices = require('../config/prices').PAGES.map(p => ({ path: '/fasebi/' + p.slug, languages: ['ka', 'ru', 'en'] }));
  res.type('application/xml').send(sitemapXml([...(await publishedLandings()), ...services, ...catalog, ...companies, ...masters, ...prices]));
}));

// Персональная ссылка менеджера для заказчика. Ставим куку с токеном приглашения,
// отмечаем открытие, отправляем на форму заявки.
router.get('/z/:token', asyncHandler(async (req, res) => {
  const invite = await managerService.getClientInvite(req.params.token);
  if (!invite) return res.redirect('/');
  await managerService.markInviteOpened(invite.token);
  res.cookie('order_invite', invite.token, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  const locale = req.cookies.lang && ['ru', 'en'].includes(req.cookies.lang) ? '/' + req.cookies.lang : '';
  res.redirect(`${locale}/#post-section`);
}));

// Ссылка площадки из раздела «Источники» в админке: ведёт на выбранную страницу с меткой, по которой
// считаются визиты и заявки (trafficSource.service.js).
router.get('/go/:code', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.redirect(302, await require('../services/trafficSource.service').target(req.params.code));
}));

// Ссылка /join в нужном языковом варианте: ru/en получают префикс, ka — явную метку
// ?lang=ka (без неё голый /join, если в куке остался ru/en с прошлого визита БРАУЗЕРА,
// тут же уведёт обратно — см. redirectToCookieLocale/lang-switch.ejs). Без hint — как
// раньше: решает кука посетителя, а если её нет, дефолт ka.
function joinUrl(ref, lang) {
  const qs = 'ref=' + encodeURIComponent(ref);
  if (lang === 'ru' || lang === 'en') return `/${lang}/join?${qs}`;
  if (lang === 'ka') return `/join?${qs}&lang=ka`;
  return `/join?${qs}`;
}

// Public referral alias; the manager ID prevents collisions between token prefixes.
// ?lang=ru|ka|en — менеджер знает язык получателя и явно выбирает вариант ссылки
// (см. /admin/managers/:id и /manager — три варианта вместо одной ссылки), это
// надёжнее, чем гадать по куке браузера получателя (её обычно вообще нет — первый визит).
router.get('/p/:code', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const match = /^([1-9a-z][0-9a-z]{0,6})-([a-f0-9]{8})$/.exec(req.params.code);
  const id = match ? parseInt(match[1], 36) : 0;
  if (!id || id > 2147483647 || id.toString(36) !== match[1]) return res.status(404).send('Ссылка не найдена');
  const manager = await require('../services/partner.service').getManager(id);
  if (!manager?.is_active || !manager.referral_token || manager.referral_token.slice(0, 8) !== match[2]) return res.status(404).send('Ссылка не найдена');
  const lang = ['ru', 'ka', 'en'].includes(req.query.lang) ? req.query.lang : null;
  res.redirect(joinUrl(manager.referral_token, lang));
}));

router.get('/join', asyncHandler(async (req, res) => {
  if (redirectToCookieLocale(req, res, '/join')) return;
  const locale = resolveLocale(req, res, '/join');
  const partner = require('../services/partner.service');
  const incomingRef = typeof req.query.ref === 'string' ? req.query.ref : '';
  const incomingReferrer = incomingRef ? await partner.findReferrer(incomingRef, null) : null;
  const cookieReferrer = await partner.findReferrer(req.cookies.partner_ref, null);
  if (incomingReferrer && !cookieReferrer) {
    res.cookie('partner_ref', incomingRef, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 30 * 24 * 3600000, path: '/' });
  }
  const codeParam = (typeof req.query.promo === 'string' ? req.query.promo : '').trim().toUpperCase().slice(0, 40);
  let promo = null;
  if (codeParam) {
    const valid = await promoService.peek(codeParam);
    promo = valid
      ? { code: valid.code, amountGel: valid.amount_tetri / 100, valid: true }
      : { code: codeParam, valid: false };
  }

  const t = translate(locale);
  const nameKey = { ka: 'name_ka', ru: 'name_ru', en: 'name_en' }[locale] || 'name_ru';
  const cities = await masterService.getActiveCities();

  const [leadPriceTetri, catalogCallPriceTetri] = await Promise.all([settingsService.getLeadPriceTetri(), settingsService.getCatalogCallPriceTetri()]);
  const welcomeBonusTetri = await settingsService.getWelcomeBonusTetri();
  // Someone who arrives by a manager's referral link or a promo link already knows why they came.
  // For them the page is the registration form and nothing else. Organic visitors keep the full page.
  const focused = Boolean(incomingReferrer || cookieReferrer || codeParam);
  // The language switcher points at clean URLs, so the link parameters are carried explicitly.
  // Otherwise a language change would drop the promo code and the focused mode.
  const carried = new URLSearchParams();
  if (incomingReferrer) carried.set('ref', incomingRef);
  if (codeParam) carried.set('promo', codeParam);
  res.render('join', {
    consent: await consentService.bundle('provider', locale),
    legalDoc: await legalContentService.getTerms(), ...LEGAL_LOCALS,
    welcomeBonusTetri, leadPriceTetri, catalogCallPriceTetri,
    focused, switchQuery: carried.toString(),
    clientStrings: clientStrings(locale),
    promo,
    cities: cities.map((c) => ({ id: c.id, name: c[nameKey] || c.name_ka })),
  });
}));

// Короткая реферальная ссылка: /r/КОД → форма регистрации с подставленным промокодом.
router.get('/r/:code', (req, res) => {
  res.redirect(`/join?promo=${encodeURIComponent((req.params.code || '').toUpperCase())}`);
});

router.get('/guides/request', (req, res) => {
  if (redirectToCookieLocale(req, res, '/guides/request')) return;
  const locale = resolveLocale(req, res, '/guides/request');
  res.render('customer-guide', {guide: require('../config/customer-guide-copy')[locale], home: locale === 'ka' ? '/?lang=ka' : '/' + locale});
});

router.get('/terms', asyncHandler(async (req, res) => {
  if (redirectToCookieLocale(req, res, '/terms')) return;
  resolveLocale(req, res, '/terms');
  res.render('terms', { legalDoc: await legalContentService.getTerms(), ...LEGAL_LOCALS });
}));

router.get('/privacy', asyncHandler(async (req, res) => {
  if (redirectToCookieLocale(req, res, '/privacy')) return;
  resolveLocale(req, res, '/privacy');
  res.render('privacy', { legalDoc: await legalContentService.getPrivacy(), ...LEGAL_LOCALS });
}));

module.exports = router;
