// Кадры-превью и формат роликов для плиток-рилсов на главной (docs/home-reels.md). Берёт со страницы плеера Facebook:
//  1) кадр — копия в public/img/reels/r<номер ролика в 36-ричной записи>.jpg (ссылки Facebook живут недолго, поэтому храним свою копию);
//  2) формат (ширина ÷ высота) — строка в config/video-ratios.js (окно просмотра ставит по нему ролик по центру экрана).
// Запуск вручную после добавления ролика в config/company-profiles.js:  node scripts/fetch-reel-thumbs.js [--force]
// Уже скачанные кадры и записанные форматы пропускаются; потом закоммитить public/img/reels/* и config/video-ratios.js. Не больше одного запроса за раз и пауза между ними, чтобы Facebook не ограничил адрес.
const fs = require('fs'), path = require('path');
const { PROFILES, REEL_RE, embedSrc, thumbName } = require('../src/config/company-profiles');

const OUT = path.join(__dirname, '../public/img/reels'), RATIO_FILE = path.join(__dirname, '../src/config/video-ratios.js');
const ratios = { ...require('../src/config/video-ratios') };
const force = process.argv.includes('--force');
const UA = 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const unescape = s => s.split('\\/').join('/').split('&amp;').join('&');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const seen = new Set(), report = { saved: 0, skipped: 0, failed: [] };
  for (const [slug, p] of Object.entries(PROFILES)) {
    for (const v of p.videos || []) {
      if (!REEL_RE.test(v.url)) continue;
      const id = (v.url.match(/(?:reel|videos)\/(\d+)/) || [])[1];
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const file = path.join(OUT, thumbName(id));
      if (!force && fs.existsSync(file) && ratios[id]) { report.skipped++; continue; }
      try {
        const page = await (await fetch(embedSrc(v.url), { headers: { 'user-agent': UA, 'accept-language': 'en' } })).text();
        // Кадр видео — картинка вида .../t15.5256-10/...jpg (аватарки страниц — t39.30808, они нам не нужны).
        const w = page.match(/original_width":(\d+)/), h = page.match(/original_height":(\d+)/);
        if (w && h) ratios[id] = Math.round(w[1] / h[1] * 10000) / 10000;
        const m = page.match(/https:[^"' <>]*scontent[^"' <>]*\/t15\.5256-10\/[^"' <>]*/);
        if (!m) throw new Error('в странице плеера нет кадра');
        const res = await fetch(unescape(m[0]), { headers: { 'user-agent': UA } });
        const buf = Buffer.from(await res.arrayBuffer());
        if (!res.ok || buf.length < 2000 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error('кадр не скачался: ' + res.status);
        fs.writeFileSync(file, buf);
        report.saved++;
        console.log('ok', slug, id, buf.length);
      } catch (e) {
        report.failed.push(slug + ' ' + id + ': ' + e.message);
      }
      await sleep(600);
    }
  }
  const body = '// Формат роликов Facebook (ширина ÷ высота), снято со страницы плеера скриптом scripts/fetch-reel-thumbs.js. Окно просмотра на главной по нему'
    + String.fromCharCode(10) + '// ставит ролик по центру экрана: вертикальные — на весь экран, горизонтальные — полосой посередине. Нет в списке — 9:16.'
    + String.fromCharCode(10) + 'module.exports = ' + JSON.stringify(ratios, null, 2).replace(/"(\d+)":/g, "'$1':").split('"').join("'") + ';' + String.fromCharCode(10);
  if (JSON.stringify(ratios) !== JSON.stringify(require('../src/config/video-ratios'))) fs.writeFileSync(RATIO_FILE, body);
  console.log(JSON.stringify(report, null, 1));
})();
