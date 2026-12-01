// Кнопка «Решить с ChatGPT» (ТЗ владельца 2026-10-21, docs/ai-agent-api.md, раздел 11): сайт собирает запрос и
// открывает chatgpt.com/?q=<запрос> — собственный ChatGPT человека, без API OpenAI. Части запроса: контекст страницы,
// как помогать (с правилом «ссылку я открою и подтвержу сам»), инструкция xtender.ge — agentApi.promptGuide, тот же
// источник и тот же каталог, что у /llms.txt. Личных данных в запросе нет: тема страницы, город и открытый адрес
// страницы без параметров (адрес chatgpt.com с запросом остаётся в истории браузера).
const copy = require('./ai-solve-copy');
const scenarios = require('./ai-scenarios');
const agentApi = require('./agentApi');
const facts = require('./ai-facts-copy');
const ABILITIES = require('./company-abilities');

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
function assistantUrl(assistant, prompt) {
  if (!assistant.prefill) return assistant.url;
  const url = new URL(assistant.url);
  url.searchParams.set('q', prompt);
  return url.toString();
}

// Навык для ассистента — по-английски (коротко в адресе): какие задачи решаем, какие компании чем помогут, как собрать заявку.
const SECTORS = [['van', 'moving furniture, appliances and cargo with a van and driver'], ['movers', 'loading, unloading, carrying upstairs, packing help'], ['junk', 'construction waste and old furniture removal']];
function skill(companies, base) {
  const tasks = require('./tasks-map').map(x => x.skill);
  const lines = ['xtender.ge skill:', 'xtender.ge routes a request: one request, several services, checked by a moderator and sent to suitable providers. Tasks it solves: ' + tasks.join('; ') + '. Split a big job into these tasks and put all matching cats in one link.', ...SECTORS.map(([key, tasks]) => {
    const names = (companies || []).filter(c => (c.codes || []).includes(key)).slice(0, 8).map(c => c.href.split('/').pop() + (c.unconfirmed ? '*' : ''));
    return `- ${key}: ${tasks}${names.length ? '. Companies: ' + names.join(', ') : ''}`;
  })];
  // Другие услуги: на странице одной компании — только её, иначе всех.
  if ((companies || []).length) lines.push(`Company page: ${base}/company/NAME (names above, without *).`);
  const only = companies && companies.length === 1 ? companies[0].name : null;
  const other = Object.entries(ABILITIES).map(([service, names]) => [service, only ? names.filter(n => n === only) : names]).filter(([, names]) => names.length);
  if (other.length) lines.push('Other services these companies offer (from their sites): ' + other.map(([service, names]) => `${service}: ${names.join(', ')}`).join('; ') + '.');
  lines.push('Why it helps: one request can go to several suitable connected providers; they offer their own prices, I compare and choose. If my job needs several services (for example moving, waste removal and cleaning), plan them in order and use one request.');
  if ((companies || []).some(c => c.unconfirmed)) lines.push('* listed from open sources, the owner has not confirmed the page: not yet connected to request notifications, I can call them from their page.');
  lines.push('Steps: understand the job; ask for what is missing (what, from, to, floors and lift, volume, date, photos); tell me honestly which type of provider fits and what to check; then build the request link.',
    'Build text from blocks, one per line, "Label: value" in my language, only what I told you: What, From, To, Floor and lift, Volume, When, Loaders, Budget, Extra. Skip empty ones.',
    'The request is a plain GET link: opening it shows the blocks, the sections (cats) and the companies; I check and press Confirm. Choose every section the job needs. If I prefer companies, add &firms=slug,slug (slugs above, without *) after cats. A moderator checks the request and decides who gets it.');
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

function fullText(lang, scenario, { base, catalog, place, source, companies }) {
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
    skill(companies, base),
    '',
    words.how,
    ...rules.map((rule, index) => `${index + 1}. ${rule}`),
    '',
    words.guide,
    agentApi.promptGuide(base, catalog, lang),
  ].join('\n');
}

function shortText(lang, scenario, { base, catalog, place, companies }) {
  return copy[lang].prompt.short.replace('{goal}', scenario.goal).replace('{place}', place)
    + '\n\n' + facts[lang].heading + '\n' + facts[lang].facts.map(line => `- ${line}`).join('\n')
    + '\n\n' + skill(companies, base)
    + '\n\n' + agentApi.promptGuideShort(base, catalog, lang);
}

// Всё для кнопки: тексты, полный и короткий запрос, адрес chatgpt.com. source — адрес страницы без параметров.
function build({ base, lang, catalog, scenario, city, source, companies }) {
  lang = langOf(lang);
  const place = placeOf(lang, city);
  const options = { base, catalog: catalog || [], place, source: source || base, companies };
  const full = fullText(lang, scenario, options);
  const short = shortText(lang, scenario, options);
  const fullUrl = chatgptUrl(full), shortUrl = chatgptUrl(short);
  const variant = fullUrl.length <= MAX_URL ? 'full' : 'short';
  const words = copy[lang];
  return {
    scenario: scenario.id, title: scenario.title, lang,
    full, short, fullUrl, shortUrl, variant, href: variant === 'full' ? fullUrl : shortUrl,
    title2: facts[lang].title, iconsHint: facts[lang].hint, taskLabel: facts[lang].task,
    assistants: ASSISTANTS.map(a => ({ ...a, href: assistantUrl(a, variant === 'full' ? full : short) })),
    button: words.button, hint: words.hint, copy: words.copy, opened: words.opened, copied: words.copied, copyFailed: words.copyFailed,
  };
}

module.exports = { ASSISTANTS, assistantUrl, CHATGPT, MAX_URL, TEST_SCENARIOS, chatgptUrl, scenarioFor, build };
