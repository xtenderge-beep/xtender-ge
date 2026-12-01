// Кнопка «Решить с ChatGPT» (ТЗ владельца 2026-10-21, docs/ai-agent-api.md, раздел 11): сайт собирает запрос и
// открывает chatgpt.com/?q=<запрос> — собственный ChatGPT человека, без API OpenAI. Части запроса: контекст страницы,
// как помогать (с правилом «ссылку я открою и подтвержу сам»), инструкция xtender.ge — agentApi.promptGuide, тот же
// источник и тот же каталог, что у /llms.txt. Личных данных в запросе нет: тема страницы, город и открытый адрес
// страницы без параметров (адрес chatgpt.com с запросом остаётся в истории браузера).
const copy = require('./ai-solve-copy');
const scenarios = require('./ai-scenarios');
const agentApi = require('./agentApi');
const facts = require('./ai-facts-copy');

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
  { id: 'grok', label: 'Grok', short: 'Gr', url: 'https://grok.com/', prefill: true, color: '#444444' },
  { id: 'claude', label: 'Claude', short: 'Cl', url: 'https://claude.ai/new', prefill: true, color: '#b5533c' },
];
function assistantUrl(assistant, prompt) {
  if (!assistant.prefill) return assistant.url;
  const url = new URL(assistant.url);
  url.searchParams.set('q', prompt);
  return url.toString();
}

// Подходящие компании: не больше восьми, подтверждённые первыми, с пометкой о неподтверждённых.
function companyLines(words, companies, base) {
  if (!companies || !companies.length) return [];
  const list = companies.slice().sort((a, b) => Number(!!a.unconfirmed) - Number(!!b.unconfirmed)).slice(0, 8);
  return ['', words.companies, ...list.map(c => `- ${c.name}: ${c.services}${c.unconfirmed ? ` (${words.unconfirmed})` : ''}, ${base}${c.href}`), ...(companies.length > list.length ? [words.more] : [])];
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
    ...companyLines(facts[lang], companies, base),
    '',
    words.how,
    ...rules.map((rule, index) => `${index + 1}. ${rule}`),
    '',
    words.guide,
    agentApi.promptGuide(base, catalog, lang),
  ].join('\n');
}

function shortText(lang, scenario, { base, catalog, place }) {
  return copy[lang].prompt.short.replace('{goal}', scenario.goal).replace('{place}', place)
    + '\n\n' + facts[lang].heading + '\n' + facts[lang].facts.map(line => `- ${line}`).join('\n')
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
