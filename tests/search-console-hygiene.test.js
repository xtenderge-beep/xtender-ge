// Search Console 2026-12-14: адреса звёзд ?rate=N закрыты от роботов, адрес компании с дефисом на конце открывается.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');

const robots = fs.readFileSync(path.join(__dirname, '../public/robots.txt'), 'utf8');
assert.match(robots, /^Disallow: \/\*\?rate=$/m);
assert.match(robots, /^Disallow: \/\*&rate=$/m);
// Закрытые разделы остались закрытыми, а карта сайта указана.
for (const line of ['Disallow: /api/', 'Disallow: /master/', 'Disallow: /order/']) assert.ok(robots.includes(line), line);
assert.match(robots, /^Sitemap: https:\/\/xtender\.ge\/sitemap\.xml$/m);

const { SLUG_RE } = require('../src/services/listing.service');
for (const ok of ['boxmove', 'new-gio-company', 'kitayskaya-atomnaya-promyshlennost-23-stroitelnyy-filial-co-', 'otkrytoe-aktsionernoe-obshchestvo-stroitelno-promyshlennaya-']) assert.ok(SLUG_RE.test(ok), ok);
for (const bad of ['', '-', '-abc', 'a--b', 'a b', 'A', 'a/b', '../x']) assert.ok(!SLUG_RE.test(bad), JSON.stringify(bad));
console.log('search-console-hygiene ok');
