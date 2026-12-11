// Загрузка справочника компаний на сайт (docs/directory.md): пачки из scripts/build-directory.js → POST /api/outreach/directory.
//   $env:OUTREACH_KEY = '<ключ бота>'; node scripts/load-directory.js <папка-с-batch-*.json> [https://xtender.ge]
// Ключ только из переменной окружения: в файлы и историю команд он не попадает. Повтор безопасен: известные номера сайт пропускает.
const fs = require('fs');
const path = require('path');
const [dir, site = 'https://xtender.ge'] = process.argv.slice(2).filter(a => a !== 'retag');
const key = process.env.OUTREACH_KEY;
if (!dir || !key) { console.error('usage: OUTREACH_KEY=<key> node scripts/load-directory.js <dir> [site]'); process.exit(1); }
(async () => {
  // Режим переноса: node scripts/load-directory.js <папка> [сайт] retag — переносит уже загруженные записи по retag.json (раздел «Архитекторы и дизайн»).
  if (process.argv.includes('retag')) {
    const { retag } = JSON.parse(fs.readFileSync(path.join(dir, 'retag.json'), 'utf8'));
    let changed = 0; const skipped = {};
    for (let i = 0; i < retag.length; i += 25) {
      const res = await fetch(site + '/api/outreach/directory/retag', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify({ retag: retag.slice(i, i + 25) }) });
      const part = await res.json().catch(() => ({}));
      if (!res.ok) { console.error(i, res.status, part.error || '', part.message || ''); process.exit(1); }
      changed += part.changed || 0; for (const s of part.skipped || []) skipped[s.reason] = (skipped[s.reason] || 0) + 1;
    }
    console.log(JSON.stringify({ changed, skipped }));
    return;
  }
  const files = fs.readdirSync(dir).filter(f => /^batch-\d+\.json$/.test(f)).sort();
  const total = { created: 0, skipped: {} };
  for (const f of files) {
    // Пачка в 500 за один запрос не проходит (сервер отвечает ошибкой, пока строит страницы): шлём по 25. Что вставлено до ошибки, остаётся; повтор пропускает известное.
    const list = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const json = { created: 0, skipped: [] };
    for (let i = 0; i < list.directory.length; i += 25) {
      const res = await fetch(site + '/api/outreach/directory', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body: JSON.stringify({ source: list.source, directory: list.directory.slice(i, i + 25) }) });
      const part = await res.json().catch(() => ({}));
      if (!res.ok) { console.error(f, i, res.status, part.error || '', part.message || ''); process.exit(1); }
      json.created += part.created || 0; json.skipped.push(...(part.skipped || []));
    }
    total.created += json.created;
    for (const s of json.skipped) total.skipped[s.reason] = (total.skipped[s.reason] || 0) + 1;
    console.log(f, 'created', json.created, 'skipped', json.skipped.length);
  }
  console.log(JSON.stringify(total));
})();
