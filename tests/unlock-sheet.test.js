// Шторка подтверждения номера на карточке компании (docs/company-catalog.md): тексты на трёх языках, разметка и поведение кода.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const copy = require('../src/config/company-contact-copy');
for (const lang of ['ka', 'ru', 'en']) {
  for (const key of ['sheetTitle', 'phoneLabel', 'change', 'legalPre', 'legalTerms', 'legalAnd', 'legalPrivacy', 'getCode', 'code', 'open', 'whyCode', 'error'])
    assert.ok(copy[lang][key], lang + ': ' + key);
}
const view = fs.readFileSync(path.join(__dirname, '../src/views/listing.ejs'), 'utf8');
// Поля и кнопки, с которыми работает прежний скрипт, остались.
for (const needle of ['id="unlock"', 'name="cphone"', 'name="ccode"', 'data-ccode', 'data-cverify', 'data-crow', 'data-cresult', 'data-lstep1', 'data-lback', 'data-lclose'])
  assert.ok(view.includes(needle), 'нет ' + needle);
assert.ok(view.includes('role="dialog"') && view.includes('aria-modal="true"'), 'шторка — диалог');
assert.ok(view.includes('/terms') && view.includes('/privacy'), 'под кнопкой ссылки на Оферту и Политику');
// Код из четырёх цифр уходит сам; Esc и касание по затемнению закрывают.
assert.ok(view.includes('slice(0, 4)') && view.includes('length === 4'), 'автоотправка на четвёртой цифре');
assert.ok(view.includes("e.key === 'Escape'"), 'Esc закрывает');
// Запросы кода — прежние адреса.
assert.ok(view.includes('/api/catalog/otp/send') && view.includes('/api/catalog/otp/verify'));
console.log('unlock-sheet ok');
