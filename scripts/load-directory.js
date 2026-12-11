// Загрузка справочника компаний на сайт (docs/directory.md): пачки из scripts/build-directory.js → POST /api/outreach/directory.
//   $env:OUTREACH_KEY = '<ключ бота>'; node scripts/load-directory.js <папка-с-batch-*.json> [https://xtender.ge]
// Ключ только из переменной окружения: в файлы и историю команд он не попадает. Повтор безопасен: известные номера сайт пропускает.
const fs = require('fs');
const path = require('path');
const [dir, site = 'https://xtender.ge'] = process.argv.slice(2);
const key = process.env.OUTREACH_KEY;
if (!dir || !key) { console.error('usage: OUTREACH_KEY=<key> node scripts/load-directory.js <dir> [site]'); process.exit(1); }
(async () => {
  const files = fs.readdirSync(dir).filter(f => /^batch-\d+\.json$/.test(f)).sort();
  const total = { created: 0, skipped: {} };
  for (const f of files) {
    const body = fs.readFileSync(path.join(dir, f), 'utf8');
    const res = await fetch(site + '/api/outreach/directory', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key }, body });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { console.error(f, res.status, json.error || '', json.message || ''); process.exit(1); }
    total.created += json.created || 0;
    for (const s of json.skipped || []) total.skipped[s.reason] = (total.skipped[s.reason] || 0) + 1;
    console.log(f, 'created', json.created, 'skipped', (json.skipped || []).length);
  }
  console.log(JSON.stringify(total));
})();
