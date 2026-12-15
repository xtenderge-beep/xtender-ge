// Профили компаний из Facebook (config/company-profiles.js): каждый заполнен на трёх языках и годится для поиска —
// заголовок до 70 знаков, описание до 160, ссылки и видео только с Facebook, профиль привязан к карточке из списка.
const assert = require('node:assert/strict');
const { PROFILES, profileOf, REEL_RE, LANGS } = require('../src/config/company-profiles');
const seed = require('../src/config/company-listings-seed');
const { EXTRA } = require('../src/config/catalog-terms');
const { PAGES } = require('../src/config/catalog-pages');

// Как companyPage.baseSlug: первая часть домена, без сайта — название латиницей.
const slugOf = item => (item.website ? new URL(item.website).hostname.replace(/^www\./, '').split('.')[0] : item.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
for (const [slug, p] of Object.entries(PROFILES)) {
  const item = seed.find(s => slugOf(s) === slug);
  assert.ok(item, `${slug}: компании нет в company-listings-seed.js (или slug не совпал с доменом сайта)`);
  const codes = (item.facts && item.facts.extras) || [];
  assert.ok(item.services.length || codes.some(c => EXTRA[c]), `${slug}: нет ни услуги, ни доп. услуги — карточка закрыта от поиска`);
  assert.ok(item.services.length || codes.some(c => PAGES.some(pg => (pg.extras || []).includes(c))), `${slug}: доп. услуга не ведёт ни в один раздел каталога`);
  for (const lang of LANGS) {
    const v = profileOf(slug, lang), name = item.name;
    assert.ok(v.about.length >= 2 && v.about.every(t => t.length >= 120), `${slug}/${lang}: «О компании» — от двух абзацев своими словами`);
    assert.ok(v.directions.length >= 3, `${slug}/${lang}: направлений меньше трёх`);
    assert.equal(v.directions.length, p.directions.length, `${slug}/${lang}: у направления нет перевода`);
    assert.ok(v.lead && (p.plain || v.label), `${slug}/${lang}: нет label или lead`);
    // Текстовый профиль (plain) заголовок не меняет — label ему не нужен.
    if (!p.plain) { const title = v.copy.title(name, v.label); assert.ok(title.length <= 75, `${slug}/${lang}: заголовок длиннее 75 знаков: ${title}`); }
    assert.ok(v.lead.length >= 70 && v.lead.length <= 160, `${slug}/${lang}: lead 70–160 знаков, сейчас ${v.lead.length}`);
    assert.ok(!/\+?\d[\d\s-]{7,}\d/.test([...v.about, v.lead].join(' ')), `${slug}/${lang}: номер телефона в тексте`);
    assert.equal(v.videos.length, (p.videos || []).length, `${slug}: видео не с Facebook`);
    assert.ok(v.videos.every(x => x.title), `${slug}/${lang}: у видео нет подписи`);
  }
  assert.ok((p.videos || []).every(x => REEL_RE.test(x.url)), `${slug}: видео не с Facebook`);
  assert.ok((p.extras || []).every(c => EXTRA[c]), `${slug}: в extras профиля неизвестный код`);
  { const { GOODS } = require('../src/config/catalog-goods'); assert.ok((p.goods || []).every(c => GOODS[c] && GOODS[c].ka && GOODS[c].ru && GOODS[c].en), `${slug}: в goods профиля неизвестный код или нет перевода`); }
  assert.ok(!p.facebook || profileOf(slug, 'ka').facebook, `${slug}: ссылка Facebook не прошла проверку`);
}
console.log('company-profiles: ok', Object.keys(PROFILES).length);
