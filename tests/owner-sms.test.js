// Подтверждение страницы компании кодом по SMS (services/ownerSms.service.js): код только на мобильный номер компании
// со страницы, неверный код не проходит, после верного — выбор «всё верно / заявки / удалить», шаги в журнале,
// модератору сообщения; без пропуска выбор не принимается; стационарный номер — кнопки SMS нет.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const db = require('pg-mem').newDb(); db.public.none(fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8'));
const { Pool } = db.adapters.createPg(), pool = new Pool();
const stub = (p, exports) => require.cache[require.resolve(p)] = { exports };
stub('../src/config/db', pool); stub('../src/config/redis', new (require('ioredis-mock'))());
const told = [], texts = [];
stub('../src/services/telegram.service', { notifyModeratorText: async text => { told.push(text); } });
stub('../src/services/sms.service', { sendOrderNotification: async (phone, text) => { texts.push({ phone, text }); return {}; }, sendOtp: async () => ({}) });

const sms = require('../src/services/ownerSms.service');

(async () => {
  await pool.query("INSERT INTO outreach_prospects (name, display_name, phone, website, slug, listed_at) VALUES ('davitiani.ge', 'Davitiani', '+995597060000', 'https://davitiani.ge', 'davitiani', NOW())");
  await pool.query("INSERT INTO outreach_prospects (name, phone, phones_extra, website, slug, listed_at) VALUES ('office.ge', '+995322054141', '', 'https://office.ge', 'office', NOW())");
  const id = (await pool.query("SELECT id FROM outreach_prospects WHERE slug = 'davitiani'")).rows[0].id;

  // Номер для кода: только мобильный.
  assert.equal(sms.mobileOf({ phone: '+995597060000' }), '+995597060000');
  assert.equal(sms.mobileOf({ phone: '+995322054141', phones_extra: '+995322000000,+995555123456' }), '+995555123456');
  assert.equal(sms.mobileOf({ phone: '+995322054141' }), null);
  assert.deepEqual(await sms.send('office', '1.1.1.1'), { error: 'no_mobile' });
  assert.deepEqual(await sms.send('nobody', '1.1.1.1'), { error: 'not_found' });

  // Код уходит на номер компании, латиницей, с кодом из 4 цифр.
  assert.deepEqual(await sms.send('davitiani', '1.1.1.1'), { ok: true });
  assert.equal(texts[0].phone, '+995597060000');
  const code = /code: (\d{4})\./.exec(texts[0].text)[1];
  assert.match(texts[0].text, /^Xtender code: \d{4}\. Enter it on your company page/);
  assert.match(told[0], /^Davitiani: запросил код по SMS на номер компании, \d\d:\d\d$/);

  // Неверный код не проходит; выбор без пропуска — нет.
  assert.deepEqual(await sms.verify('davitiani', code === '1111' ? '2222' : '1111', 'ru'), { error: 'wrong_code' });
  assert.deepEqual(await sms.choose('davitiani', 'a'.repeat(48), 'ok'), { error: 'expired' });

  const ok = await sms.verify('davitiani', code, 'ru');
  assert.ok(ok.ok && /^[a-f0-9]{48}$/.test(ok.token));
  const owner = (await pool.query('SELECT * FROM listing_owners WHERE prospect_id = $1', [id])).rows[0];
  assert.equal(owner.telegram_id, 'sms'); assert.equal(owner.verified, true); assert.equal(owner.phone, '+995597060000');

  assert.deepEqual(await sms.choose('davitiani', ok.token, 'ok'), { ok: true });
  assert.deepEqual(await sms.choose('davitiani', ok.token, 'leads'), { ok: true });
  assert.deepEqual(await sms.choose('davitiani', ok.token, 'hack'), { error: 'invalid' });
  assert.deepEqual(await sms.choose('office', ok.token, 'ok'), { error: 'expired' }, 'пропуск только для своей компании');
  const after = (await pool.query('SELECT * FROM listing_owners WHERE prospect_id = $1', [id])).rows[0];
  assert.ok(after.confirmed_at); assert.equal(after.wants_leads, true);

  // Код одноразовый.
  assert.deepEqual(await sms.verify('davitiani', code, 'ru'), { error: 'wrong_code' });

  const steps = (await pool.query('SELECT step FROM owner_events ORDER BY id')).rows.map(r => r.step);
  assert.deepEqual(steps, ['sms_sent', 'sms_verified', 'confirmed', 'wants_leads']);
  assert.ok(told.some(t => /по SMS, номер компании\nПодтвердили страницу кодом из SMS/.test(t)));
  assert.ok(told.some(t => /Данные верны\./.test(t)) && told.some(t => /Хотят получать заявки/.test(t)));

  // Лимит: с одного адреса не больше 6 запросов кода в час.
  const results = [];
  for (let i = 0; i < 7; i++) results.push((await sms.send('davitiani', '2.2.2.2')).error || 'ok');
  assert.equal(results[6], 'rate_limited');
  console.log('owner-sms: ok');
})().catch(err => { console.error(err); process.exit(1); });
