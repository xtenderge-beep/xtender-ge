// Перевод подписей сайтов (config/company-terms.json) на русский и английский, чтобы русский запрос находил грузинский сайт.
// Нужен ключ OpenRouter в переменной OPENROUTER_API_KEY (модель — OPENROUTER_TRANSLATION_MODEL или gemini-2.5-flash-lite).
// Только короткие названия товаров и разделов, по 15 компаний за запрос; уже переведённые пропускаются. Повтор безопасен.
//   OPENROUTER_API_KEY=... node scripts/translate-company-terms.js
const fs = require('fs'), path = require('path');
const file = path.join(__dirname, '../src/config/company-terms.json');
const MODEL = process.env.OPENROUTER_TRANSLATION_MODEL || 'google/gemini-2.5-flash-lite';
const key = process.env.OPENROUTER_API_KEY;
if (!key) { console.error('нужен OPENROUTER_API_KEY'); process.exit(1); }
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const todo = Object.keys(data).filter(s => !data[s].ru || data[s].ru.length !== data[s].terms.length);
async function ask(batch) {
  const input = Object.fromEntries(batch.map(s => [s, data[s].terms]));
  const body = { model: MODEL, temperature: 0, max_tokens: 8000, messages: [{ role: 'user', content:
    'Translate each short product or section name (from company websites in Georgia: Georgian, Russian or English) into Russian and English. ' +
    'Keep brand names and model codes as they are. Keep the order and the exact number of items. Return ONLY JSON: {"<key>": {"ru": [...], "en": [...]}, ...}\n\n' + JSON.stringify(input) }] };
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://xtender.ge', 'X-Title': 'xtender.ge' }, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const text = (await r.json()).choices?.[0]?.message?.content || '';
  const m = /\{[\s\S]*\}/.exec(text);
  return m ? JSON.parse(m[0]) : {};
}
(async () => {
  let done = 0;
  for (let i = 0; i < todo.length; i += 15) {
    const batch = todo.slice(i, i + 15);
    try {
      const got = await ask(batch);
      for (const s of batch) { const g = got[s]; if (g && Array.isArray(g.ru) && Array.isArray(g.en) && g.ru.length === data[s].terms.length && g.en.length === data[s].terms.length) { data[s].ru = g.ru.map(String); data[s].en = g.en.map(String); done++; } }
      fs.writeFileSync(file, JSON.stringify(data, null, 1));
    } catch (e) { console.error('пачка', i / 15 + 1, 'не удалась:', e.message); }
  }
  console.log('переведено компаний:', done, 'из', todo.length);
})();
