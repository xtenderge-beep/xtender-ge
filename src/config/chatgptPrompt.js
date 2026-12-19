// Кнопка «Решить с ChatGPT» (ТЗ владельца 2026-10-21, docs/ai-agent-api.md, раздел 11): сайт собирает запрос и
// открывает chatgpt.com/?q=<запрос> — собственный ChatGPT человека, без API OpenAI. Части запроса: контекст страницы,
// как помогать (с правилом «ссылку я открою и подтвержу сам»), инструкция xtender.ge — agentApi.promptGuide, тот же
// источник и тот же каталог, что у /llms.txt. Личных данных в запросе нет: тема страницы, город и открытый адрес
// страницы без параметров (адрес chatgpt.com с запросом остаётся в истории браузера).
const copy = require('./ai-solve-copy');
const scenarios = require('./ai-scenarios');
const agentApi = require('./agentApi');
const facts = require('./ai-facts-copy');
const { EXTRA } = require('./catalog-terms');

const CHATGPT = 'https://chatgpt.com/';
const LANGS = ['ka', 'ru', 'en'];
// Адрес длиннее — уходит короткий вариант запроса; скопированный текст всегда полный. 2026-10-21 сервер chatgpt.com
// отвечал и на адрес в 20 тыс. знаков; вставляет ли приложение ChatGPT на телефоне весь текст — проверка на /chatgpt.
const MAX_URL = 12000;
// Сценарии первого этапа (ТЗ, п. 11) — на тестовой странице /chatgpt.
const TEST_SCENARIOS = ['apartment_renovation', 'construction_waste', 'movers'];

// Тот же способ, что в ТЗ: new URL + searchParams.set (пробел — «+»), так владелец проверял на Android.
function chatgptUrl(prompt) {
  const url = new URL(CHATGPT);
  url.searchParams.set('q', prompt);
  return url.toString();
}

// Значки ассистентов (владелец 2026-12-01). prefill — адрес принимает готовый текст; у Gemini такого адреса нет: текст
// копируется, человек вставляет. Если другой ассистент откроется без текста — то же самое (ai-solve.js копирует всегда).
const ASSISTANTS = [
  { id: 'chatgpt', label: 'ChatGPT', short: 'GPT', url: CHATGPT, prefill: true, color: '#0d0d0d' },
  { id: 'gemini', label: 'Gemini', short: 'G', url: 'https://gemini.google.com/app', prefill: false, color: '#3367d6' },
  // Режим ИИ в поиске Google: адрес с запросом принимает текст (проверяется на телефоне).
  { id: 'google', label: 'Google AI', short: 'AI', url: 'https://www.google.com/search?udm=50', prefill: true, color: '#0b8043' },
  { id: 'grok', label: 'Grok', short: 'Gr', url: 'https://grok.com/', prefill: true, color: '#444444' },
  { id: 'claude', label: 'Claude', short: 'Cl', url: 'https://claude.ai/new', prefill: true, color: '#b5533c' },
];
// На сайте пока один ChatGPT (владелец 2026-12-02); вернуть другие — дописать их id сюда.
const ACTIVE = ['chatgpt'];
function assistantUrl(assistant, prompt) {
  if (!assistant.prefill) return assistant.url;
  const url = new URL(assistant.url);
  url.searchParams.set('q', prompt);
  return url.toString();
}

// Навык для ассистента — по-английски (коротко в адресе): какие задачи решаем, какие компании чем помогут, как собрать заявку.
const SECTORS = [['van', 'moving furniture, appliances and cargo with a van and driver'], ['movers', 'loading, unloading, carrying upstairs, packing help'], ['junk', 'construction waste and old furniture removal']];
// Этапы с числом подключённых исполнителей по каталогу: «demolition [svc_x: 7]», нет услуги или исполнителей — «[none yet]».
function journeys(catalog, all) {
  const count = new Map();
  (catalog || []).forEach(city => city.services.forEach(s => count.set(s.code, (count.get(s.code) || 0) + Number(s.count || 0))));
  return require('./journeys').map(j => `- ${j.name}: ` + j.stages.map(([title, cats, extra]) => {
    const have = cats.split(',').filter(code => count.get(code));
    const call = extra ? (all || []).filter(c => (c.extras || []).includes(extra)).slice(0, 4).map(slugOf) : [];
    return `${title} [${have.length ? have.map(code => `${code}: ${count.get(code)}`).join(', ') : 'none yet'}${call.length ? '; listed to call: ' + call.join(', ') : ''}]`;
  }).join(' > ')).join('\n');
}
const GUIDE = 'Lead me to the end like a project manager: make a short plan of stages, ask what is already done, and start with the next stage. In brackets: service code and providers connected now; "none yet" means nobody is connected: say so; "listed to call" are companies or shops with a page on xtender.ge that I can call myself. '
  + 'Works on the same day go in one link; works on different days get separate links, each starting with "Stage: N of M". After each stage I come back here, you check what is done and prepare the next link. Do not promise prices, dates or results, and remind me to check who is responsible for each work.';

const slugOf = c => c.href.split('/').pop();
function skill(companies, base, { all, first, catalog, from } = {}) {
  const tasks = require('./tasks-map').map(x => x.skill);
  const lines = ['xtender.ge skill:', 'xtender.ge routes a request: one request, several services, checked by a moderator and sent to suitable providers. Tasks it solves: ' + tasks.join('; ') + '. Split a big job into these tasks and put all matching cats in one link.', ...SECTORS.map(([key, tasks]) => {
    const names = (all || companies || []).filter(c => (c.codes || []).includes(key)).slice(0, 8).map(c => c.href.split('/').pop() + (c.unconfirmed ? '*' : ''));
    return `- ${key}: ${tasks}${names.length ? '. Companies: ' + names.join(', ') : ''}`;
  })];
  // Другие услуги — из карточек: новая услуга в карточке сама попадает в навык. На странице компании — только её.
  const byExtra = new Map();
  (all || companies || []).forEach(c => (c.extras || []).filter(code => EXTRA[code] && code !== 'construction_waste').forEach(code => byExtra.set(code, [...(byExtra.get(code) || []), slugOf(c)])));
  if (byExtra.size) lines.push('Other services (from company pages): ' + [...byExtra].sort((x, y) => y[1].length - x[1].length).slice(0, 34).map(([code, names]) => `${EXTRA[code].en}: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ' +' + (names.length - 3) : ''}`).join('; ') + '.');
  if (first && first.length) lines.push('Best match for the page I came from: ' + first.slice(0, 8).join(', ') + '.');
  lines.push('Match what I have told you with these tasks and services, suggest what fits and what I may have missed (for example after a move: old furniture removal, cleaning), and say plainly what the service cannot do.');
  if (catalog && catalog.length) lines.push('Complete projects, stage by stage:', journeys(catalog, all || companies), GUIDE);
  lines.push('Why it helps: one request can go to several suitable connected providers; they offer their own prices, I compare and choose. If my job needs several services (for example moving, waste removal and cleaning), plan them in order and use one request.');
  // Подтверждённые тоже со звёздочкой (заявки им не приходят), но «не подтвердил» про них не пишем.
  const starred = (companies || []).filter(c => c.unconfirmed);
  if (starred.length) lines.push(`* listed from open sources, ${starred.some(c => c.confirmed) ? '' : 'the owner has not confirmed the page: '}not yet connected to request notifications, I can call them from their page.`);
  lines.push('Steps: understand the job; ask for what is missing (what, from, to, floors and lift, volume, date, photos); tell me honestly which type of provider fits and what to check; then build the request link.',
    'Build text from blocks, one per line, "Label: value" in my language, only what I told you: What, From, To, Floor and lift, Volume, When, Loaders, Budget, Extra. Skip empty ones.',
    'The request is a plain GET link: opening it shows the blocks, the sections (cats) and the companies; I check and press Confirm. Choose every section the job needs. If I prefer companies, add &firms=slug,slug (slugs above, without *) after cats. A moderator checks the request and decides who gets it.' + (from ? ` Add &from=${from} to the link.` : ''));
  return lines.join('\n');
}

const langOf = (lang) => (LANGS.includes(lang) ? lang : 'ka');

// Сценарий страницы: свой — по адресу страницы (ai-scenarios.js); у главной — home; у остальных — тема из заголовка
// страницы и общая цель. id уходит в статистику как ai_scenario.
function scenarioFor(lang, { id, slug, title } = {}) {
  lang = langOf(lang);
  const key = id && scenarios[id] ? id : slug ? Object.keys(scenarios).find((name) => scenarios[name].pages.includes(slug)) : null;
  if (key) return { id: key, ...scenarios[key][lang] };
  if (slug && title) return { id: 'page:' + slug, title, topic: title, goal: copy[lang].genericGoal };
  return { id: 'home', ...scenarios.home[lang] };
}

function placeOf(lang, city) {
  const name = city ? city['name_' + lang] || city.name_en || city.name_ru : '';
  return [name, copy[lang].country].filter(Boolean).join(', ');
}

function fullText(lang, scenario, { base, catalog, place, source, companies, all, first, from }) {
  const words = copy[lang].prompt;
  const rules = [...words.rules, ...(scenario.note ? [scenario.note] : [])];
  return [
    words.ask,
    '',
    words.context,
    `- ${words.topic}: ${scenario.topic}.`,
    `- ${words.place}: ${place}.`,
    `- ${words.source}: ${source}`,
    `- ${words.goal}: ${scenario.goal}.`,
    '',
    facts[lang].heading,
    ...facts[lang].facts.map(line => `- ${line}`),
    `- ${facts[lang].advice}`,
    '',
    skill(companies, base, { all, first, catalog, from }),
    '',
    words.how,
    ...rules.map((rule, index) => `${index + 1}. ${rule}`),
    '',
    words.guide,
    agentApi.promptGuide(base, catalog, lang),
  ].join('\n');
}

function shortText(lang, scenario, { base, catalog, place, companies, all, first, from }) {
  return `${copy[lang].prompt.topic}: ${scenario.topic}.\n` + copy[lang].prompt.short.replace('{goal}', scenario.goal).replace('{place}', place)
    + '\n\n' + facts.en.heading + '\n' + facts.en.facts.map(line => `- ${line}`).join('\n') + '\nAnswer me in the language of my first lines.'
    + '\n\n' + skill(companies, base, { all, first, catalog, from })
    + '\n\n' + agentApi.promptGuideShort(base, catalog, lang);
}

// Всё для кнопки: тексты, полный и короткий запрос, адрес chatgpt.com. source — адрес страницы без параметров.
// companies — для страницы; all — все карточки; first — адреса компаний, подходящих под тему страницы.
function build({ base, lang, catalog, scenario, city, source, companies, all, first, from }) {
  lang = langOf(lang);
  const place = placeOf(lang, city);
  const options = { base, catalog: catalog || [], place, source: source || base, companies, all, first, from };
  const full = fullText(lang, scenario, options);
  const short = shortText(lang, scenario, options);
  const fullUrl = chatgptUrl(full), shortUrl = chatgptUrl(short);
  const variant = fullUrl.length <= MAX_URL ? 'full' : 'short';
  const words = copy[lang];
  return {
    scenario: scenario.id, title: scenario.title, lang,
    full, short, fullUrl, shortUrl, variant, href: variant === 'full' ? fullUrl : shortUrl,
    title2: facts[lang].title, iconsHint: facts[lang].hint, taskLabel: facts[lang].task,
    assistants: ASSISTANTS.filter(a => ACTIVE.includes(a.id)).map(a => ({ ...a, href: assistantUrl(a, variant === 'full' ? full : short) })),
    button: words.button, hint: words.hint, copy: words.copy, opened: words.opened, copied: words.copied, copyFailed: words.copyFailed,
  };
}

module.exports = { ASSISTANTS, assistantUrl, CHATGPT, MAX_URL, TEST_SCENARIOS, chatgptUrl, scenarioFor, build };
