const axios = require('axios');

// Машинный перевод текста заявки на ka/ru/en через OpenRouter. Модель выбрана бенчмарком
// (см. HANDOFF / _bench): gemini-2.5-flash-lite — чисто по всем направлениям, ~0.6с,
// ~$0.14 за 1000 заявок. Промпт с глоссарием терминов спецтехники и жёстким правилом:
// адреса/имена/числа не трогать, названия писать в алфавите целевого языка.
//
// Без OPENROUTER_API_KEY сервис работает вхолостую (как sms/telegram в деве) — заявка
// создаётся нормально, везде показывается оригинал.

const MODEL = process.env.OPENROUTER_TRANSLATION_MODEL || 'google/gemini-2.5-flash-lite';
const KEY = process.env.OPENROUTER_API_KEY;
const CALL_TIMEOUT_MS = 6000;

const LANGS = ['ka', 'ru', 'en'];
const LANG_NAME = { ka: 'Georgian', ru: 'Russian', en: 'English' };

// Определение языка оригинала по преобладающему алфавиту: грузинский → ka, кириллица → ru,
// латиница → en. Считаем буквы, а не ищем «хоть одну»: русский текст с грузинским названием
// улицы не должен стать «грузинским». Ничья — в пользу ka, затем ru; без букв — en, как раньше.
function detectLang(text) {
  const s = String(text || '');
  const count = (re) => (s.match(re) || []).length;
  const ka = count(/[Ⴀ-ჿ]/g);
  const ru = count(/[Ѐ-ӿ]/g);
  const en = count(/[A-Za-z]/g);
  if (ka && ka >= ru && ka >= en) return 'ka';
  if (ru && ru >= en) return 'ru';
  return 'en';
}

function buildPrompt(text, target, kind = 'request') {
  return `You translate a ${kind === 'provider' ? 'provider service description' : 'short service request'} for a Tbilisi marketplace (moving, loaders, junk removal, tow trucks, aerial lifts). Translate the text into ${LANG_NAME[target]}.

HARD RULES:
- Street names, place names, district names, metro stations, personal names, company names, phone numbers and every number/quantity/date/time: reproduce EXACTLY. Never replace a place with a different place. Never drop or change a digit.
- Write place and street names in the target language's script using standard transliteration (Georgian <-> Cyrillic <-> Latin). Do not leave them in the source script.
- Keep the register: casual stays casual, typos stay (but readable). Do not add or invent details.
- Output ONLY the translation - no notes, quotes or explanations.

DOMAIN GLOSSARY (use the correct term):
- tow truck / эвакуатор = ევაკუატორი
- aerial work platform / bucket lift / "жираф" = ავტოამწე (კალათიანი ამწე) / автовышка
- knuckle-boom crane truck = მანიპულატორი / манипулятор
- loaders / movers (no vehicle) = მუშები (დამტვირთავები) / грузчики
- flatbed / open-sided body = ბორტიანი / борт
- enclosed van = დახურული ფურგონი / закрытый фургон
- tail lift / hydraulic lift-gate = ჰიდრობორტი / гидроборт
- slide-back tow platform ("ломаная платформа") = გადამტეხი პლატფორმა
- wheel-lift / partial-load tow ("паук") = ობობა (ნაწილობრივი დატვირთვა)

Text:
${text}`;
}

async function callModel(text, target, kind = 'request') {
  const res = await axios.post(
    'https://openrouter.ai/api/v1/chat/completions',
    {
      model: MODEL,
      messages: [{ role: 'user', content: buildPrompt(text, target, kind) }],
      temperature: 0.2,
      max_tokens: 1200,
    },
    {
      headers: {
        Authorization: `Bearer ${KEY}`,
        'HTTP-Referer': 'https://xtender.ge',
        'X-Title': 'xtender.ge',
      },
      timeout: CALL_TIMEOUT_MS,
    }
  );
  return (res.data.choices?.[0]?.message?.content || '').trim();
}

// Возвращает { sourceLang, translations: { <lang>: text, ... } } или null.
// translations — только языки, отличные от исходного. Сбой одного языка не роняет
// остальные. НЕ выбрасывает — вызывающий код не должен зависеть от результата.
async function translateOrder(text) {
  if (!KEY) {
    console.log('[translation] пропущено — нет OPENROUTER_API_KEY');
    return null;
  }
  const clean = String(text || '').trim();
  if (!clean) return null;

  const sourceLang = detectLang(clean);
  const targets = LANGS.filter((l) => l !== sourceLang);
  const translations = {};

  await Promise.all(
    targets.map(async (t) => {
      try {
        const out = await callModel(clean, t);
        if (out) translations[t] = out;
      } catch (err) {
        console.error(`[translation] ${sourceLang}->${t} failed:`, err.response?.status || '', err.message);
      }
    })
  );

  if (!Object.keys(translations).length) return null;
  return { sourceLang, translations };
}

// Описание услуг публикуется сразу на трёх языках. Частичный результат не
// возвращаем: менеджер может повторить сохранение, а сайт не покажет устаревший
// перевод одного из языков после правки оригинала.
async function translateProviderDescription(text, sourceLangRaw) {
  const clean = String(text || '').trim();
  if (!clean || !KEY) return null;
  const sourceLang = LANGS.includes(sourceLangRaw) ? sourceLangRaw : detectLang(clean);
  const targets = LANGS.filter(l => l !== sourceLang);
  try {
    const translated = await Promise.all(targets.map(async target => {
      const output = await callModel(clean, target, 'provider');
      if (!output) throw new Error(`Empty ${target} translation`);
      if (!fits(output, target)) throw new Error(`${target} translation came back untranslated`);
      return [target, output];
    }));
    return { sourceLang, translations: Object.fromEntries(translated) };
  } catch (err) {
    console.error('[translation] provider description failed:', err.response?.status || '', err.message);
    return null;
  }
}

// Короткие заголовки объявлений частных мастеров — списком за один запрос (services/titleTranslation.service.js).
// Возвращает массив той же длины или null; пустая строка — перевода нет.
async function translateList(texts, target) {
  if (!KEY || !texts.length) return null;
  const prompt = `Translate each item of the JSON array into ${LANG_NAME[target]}. Items are short ad titles of tradespeople and services in Tbilisi (moving, loaders, repairs, plumbing, cranes, cleaning).
Rules: keep names, brands, numbers and units exactly; write place names in the target script; no notes; keep it short like a service title.
Glossary: эвакуатор = ევაკუატორი; автовышка = ავტოამწე (კალათიანი ამწე); манипулятор = მანიპულატორი; грузчики = მუშები (დამტვირთავები); гидроборт = ჰიდრობორტი.
Return ONLY a JSON array of ${texts.length} strings in the same order.

${JSON.stringify(texts)}`;
  try {
    const res = await axios.post('https://openrouter.ai/api/v1/chat/completions',
      { model: MODEL, messages: [{ role: 'user', content: prompt }], temperature: 0.2, max_tokens: 4000 },
      { headers: { Authorization: `Bearer ${KEY}`, 'HTTP-Referer': 'https://xtender.ge', 'X-Title': 'xtender.ge' }, timeout: 45000 });
    const raw = (res.data.choices?.[0]?.message?.content || '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
    const out = JSON.parse(raw);
    return Array.isArray(out) && out.length === texts.length ? out.map(x => String(x || '').trim().slice(0, 200)) : null;
  } catch (err) {
    console.error('[translation] list failed:', err.response?.status || '', err.message);
    return null;
  }
}

// Перевод годится, если написан алфавитом своего языка: грузинский «перевод» на русский — это непереведённый оригинал
// (бывает у модели). Для английского достаточно, что это не грузинский и не кириллица.
const fits = (text, lang) => Boolean(String(text || '').trim()) && detectLang(text) === lang;

module.exports = { translateOrder, translateProviderDescription, translateList, detectLang, fits };
