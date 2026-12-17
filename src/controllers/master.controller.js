const serviceMessage = require('../config/service-message-copy');
const masterSession = require('../services/masterSession.service');
const consentService = require('../services/consent.service');
const providerBilling = require('../services/providerBilling.service');
const topupService = require('../services/topup.service');
const receiptService = require('../services/receipt.service');
const masterService = require('../services/master.service');
const reviewService = require('../services/review.service');
const otpService = require('../services/otp.service');
const telegramService = require('../services/telegram.service');
const smsService = require('../services/sms.service');
const promoService = require('../services/promo.service');
const supportService = require('../services/support.service');
const settingsService = require('../services/settings.service');
const catalogSession = require('../services/catalogSession.service');
const catalogStats = require('../services/catalogStats.service');
const technicalService = require('../services/technical.service');
const redis = require('../config/redis');
const { toE164 } = require('../config/phone');
const { getBaseUrl } = require('../config/url');
const { clientStrings, normalizeLang, translate } = require('../config/i18n');
const { requestMeta } = require('../config/requestMeta');
const legalContentService = require('../services/legalContent.service');
const liveFeed = require('../services/liveFeed.service');
const payment = require('../config/payment');

const { isGeorgianPhone, georgianPhoneError } = require('../config/phone');
const RECEIPT_RATE_MAX = 5;
const RECEIPT_RATE_WINDOW_SECONDS = 3600;
const MASTER_LOGIN_PURPOSE = 'master_login';
const BOT_USERNAME = process.env.TELEGRAM_BOT_USERNAME || 'xtendergebot';
// Revocable device session; the cookie contains an opaque random ID.
const MASTER_COOKIE = masterSession.COOKIE;
const OTP_PURPOSE = 'master';

// --- Раскрытие номера в публичном каталоге (клиент звонит мастеру напрямую, минуя
// подачу заявки) — отдельная OTP-«авторизация» звонящего + платное раскрытие номера.
// «Запомненная» сессия звонящего (cookie catalog_verified) — в catalogSession.service,
// т.к. её теперь ставит и order.controller после подтверждения телефона на заявке.
const CATALOG_OTP_PURPOSE = 'catalog';
const CATALOG_REVEAL_RATE_MAX = 20;
const CATALOG_OPEN_REVEAL_MAX = 40; // без кода из SMS — по адресу, в час
const CATALOG_REVEAL_RATE_WINDOW_SECONDS = 3600;

function isChecked(v) {
  return v === true || v === 'true' || v === 'on' || v === '1';
}

async function list(req, res) {
  const serviceType = req.query.serviceType || req.query.category;
  const masters = await masterService.listMasters({ serviceType, language: req.lang });
  // Номер, баланс и платный режим — только для server-side рендера каталога (index.ejs). Эта JSON-ручка
  // публичная и без неё платный gate «Показать номер» тривиально обходится curl'ом.
  const safe = masters.map(({ phone, balance_tetri, paid_mode, ...rest }) => rest);
  return res.json({ success: true, masters: safe });
}

async function catalogOtpSend(req, res) {
  const rawPhone = (typeof req.body.phone === 'string' ? req.body.phone : '').replace(/\s+/g, '');
  if (!rawPhone || !isGeorgianPhone(rawPhone)) {
    return res.status(400).json({ success: false, message: georgianPhoneError(req.lang) });
  }
  const result = await otpService.sendCode(toE164(rawPhone), CATALOG_OTP_PURPOSE, null, { meta: requestMeta(req), language: req.lang });
  if (!result.success) {
    if (result.reason === 'rate_limited') {
      return res.status(429).json({ success: false, message: serviceMessage('rateLimit', req.lang) });
    }
    return res.status(500).json({ success: false, message: serviceMessage('sendFailed', req.lang) });
  }
  return res.json({ success: true });
}

async function catalogOtpVerify(req, res) {
  const rawPhone = (typeof req.body.phone === 'string' ? req.body.phone : '').replace(/\s+/g, '');
  const { code } = req.body;
  if (!rawPhone || !isGeorgianPhone(rawPhone) || !code) {
    return res.status(400).json({ success: false, message: serviceMessage('invalidPhoneCode', req.lang) });
  }
  const phone = toE164(rawPhone);
  const ok = await otpService.verifyCode(phone, code, CATALOG_OTP_PURPOSE, { meta: requestMeta(req), language: req.lang });
  if (!ok) return res.status(400).json({ success: false, message: serviceMessage('invalidCode', req.lang) });

  await catalogSession.issue(res, phone);
  return res.json({ success: true });
}

// Платное раскрытие номера мастера из публичного каталога. Требует «запомненный»
// подтверждённый телефон звонящего (см. catalogOtpVerify) — если его ещё нет, отдаём
// needsVerification, а не ошибку: фронт открывает модалку с OTP и повторяет запрос.
async function revealPhone(req, res) {
  res.set('Cache-Control', 'no-store');
  const masterId = parseInt(req.params.id, 10);
  if (!Number.isInteger(masterId)) {
    return res.status(400).json({ success: false, message: 'Invalid master id' });
  }

  // Which button started it (show/call/whatsapp/…) — only for statistics.
  const action = catalogStats.channel(req.body && req.body.action);
  const callerPhone = await catalogSession.getPhone(req);
  if (!callerPhone) {
    // Номера без кода из SMS (settings.service.getCatalogOpenContacts): номер отдаём сразу, ничего не списываем и «доступ» не пишем —
    // у звонящего нет подтверждённого номера. Лимит — по адресу, чтобы базу номеров не выкачали скриптом.
    if (await settingsService.getCatalogOpenContacts()) {
      const key = `catalog_reveal_limit:ip:${req.ip || 'unknown'}`, count = await redis.incr(key);
      if (count === 1) await redis.expire(key, CATALOG_REVEAL_RATE_WINDOW_SECONDS);
      if (count > CATALOG_OPEN_REVEAL_MAX) {
        await catalogStats.record({ masterId, type: 'rate_limited', channel: action });
        return res.status(429).json({ success: false, message: serviceMessage('rateLimit', req.lang) });
      }
      const found = await masterService.phoneForOpenCatalog(masterId);
      if (!found) {
        await catalogStats.record({ masterId, type: 'unavailable', channel: action });
        return res.json({ success: false, reason: 'unavailable' });
      }
      await catalogStats.record({ masterId, type: 'reveal', channel: action, charged: false });
      liveFeed.fromRequest(req, async () => liveFeed.clickLine(action || 'show', 'карточка на главной ' + await liveFeed.masterLabel(masterId), liveFeed.OPENED), { loud: true, count: { click: action || 'show', opened: true, where: 'Мастер №' + masterId } });
      const catalogContacts = require('../config/catalogContacts');
      return res.json({ success: true, phone: found.phone, phoneDisplay: catalogContacts.formattedPhone(found.phone), contacts: catalogContacts.links(found), alreadyOpened: false });
    }
    await catalogStats.record({ masterId, type: 'sms_gate', channel: action });
    liveFeed.fromRequest(req, async () => liveFeed.clickLine(action || 'show', 'карточка на главной ' + await liveFeed.masterLabel(masterId), liveFeed.NEEDS_CODE), { loud: true, count: { click: action || 'show', gate: true, where: 'Мастер №' + masterId } });
    return res.json({ success: false, needsVerification: true });
  }
  const technical = await technicalService.isClientPhone(callerPhone).catch(() => false);

  const opened = (await masterService.contactHistory(callerPhone)).some(row => row.master_id === masterId);
  if (!opened) {
    const key = `catalog_reveal_limit:${callerPhone}`;
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, CATALOG_REVEAL_RATE_WINDOW_SECONDS);
    if (count > CATALOG_REVEAL_RATE_MAX) {
      await catalogStats.record({ masterId, callerPhone, type: 'rate_limited', channel: action, technical });
      return res.status(429).json({ success: false, message: serviceMessage('rateLimit', req.lang) });
    }
  }

  const price = await settingsService.getCatalogCallPriceTetri();
  // Test phones from /admin/technical open numbers like customers do, without charging the provider.
  const master = await masterService.revealPhoneForCall(masterId, price, callerPhone, { free: technical });
  if (!master) {
    await catalogStats.record({ masterId, callerPhone, type: 'unavailable', channel: action, technical });
    return res.json({ success: false, reason: 'unavailable' });
  }
  await catalogStats.record({ masterId, callerPhone, type: 'reveal', channel: action, charged: master.charged, technical });
  if (!technical) liveFeed.fromRequest(req, async () => liveFeed.clickLine(action || 'show', 'карточка на главной ' + await liveFeed.masterLabel(masterId), liveFeed.OPENED + (master.alreadyOpened ? ' (открывал и раньше)' : '')), { loud: true, count: { click: action || 'show', opened: true, where: 'Мастер №' + masterId } });
  res.set('Cache-Control', 'no-store');
  const catalogContacts = require('../config/catalogContacts');
  return res.json({ success: true, phone: master.phone, phoneDisplay: catalogContacts.formattedPhone(master.phone), contacts: catalogContacts.links(master), alreadyOpened: master.alreadyOpened });
}

// The customer tapped Call/WhatsApp/Viber/Telegram after the number was opened. Statistics only:
// counted for a verified caller who has actually opened this provider, anything else is ignored.
async function contactClick(req, res) {
  const masterId = parseInt(req.params.id, 10);
  const channel = catalogStats.channel(req.body && req.body.channel);
  const callerPhone = await catalogSession.getPhone(req);
  if (Number.isInteger(masterId) && channel && channel !== 'show' && callerPhone
    && (await masterService.contactHistory(callerPhone)).some(row => row.master_id === masterId)) {
    const technical = await technicalService.isClientPhone(callerPhone).catch(() => false);
    await catalogStats.record({ masterId, callerPhone, type: 'contact', channel, place: req.body.place, technical });
    if (!technical) liveFeed.fromRequest(req, async () => liveFeed.clickLine(channel, 'карточка на главной ' + await liveFeed.masterLabel(masterId), '📲 Перешёл в звонок или мессенджер'), { loud: true });
  }
  return res.status(204).end();
}

function existingProfileResponse(req, res) {
  return res.status(409).json({ success: false, code: 'MASTER_ALREADY_REGISTERED',
    message: clientStrings(req.lang).join_existing_profile, loginUrl: '/master' });
}

async function sendOtp(req, res) {
  const rawPhone = (typeof req.body.phone === 'string' ? req.body.phone : '').replace(/\s+/g, '');
  if (!rawPhone || !isGeorgianPhone(rawPhone)) {
    return res.status(400).json({ success: false, message: georgianPhoneError(req.lang) });
  }

  if (await masterService.getMasterByPhone(toE164(rawPhone))) return existingProfileResponse(req, res);

  const acceptance = await consentService.acceptedRequest(req, 'provider');
  if (acceptance.error) return res.status(acceptance.status).json({ success: false, message: acceptance.error });
  const result = await otpService.sendCode(toE164(rawPhone), OTP_PURPOSE, null, { meta: requestMeta(req), consent: acceptance.consent });
  if (!result.success) {
    if (result.reason === 'rate_limited') {
      return res.status(429).json({ success: false, message: serviceMessage('rateLimit', req.lang) });
    }
    return res.status(500).json({ success: false, message: serviceMessage('sendFailed', req.lang) });
  }

  return res.json({ success: true, message: serviceMessage('sent', req.lang), challengeId: result.challengeId });
}

async function verifyOtp(req, res) {
  const rawPhone = (typeof req.body.phone === 'string' ? req.body.phone : '').replace(/\s+/g, '');
  const { code } = req.body;
  const termsAccepted = req.body.termsAccepted === true;
  const privacyAccepted = req.body.privacyAccepted === true;

  if (!rawPhone || !isGeorgianPhone(rawPhone) || !code) {
    return res.status(400).json({ success: false, message: serviceMessage('invalidPhoneCode', req.lang) });
  }
  // Оба согласия обязательны: их же и снимаем в журнал этим подтверждением кода.
  if (!termsAccepted || !privacyAccepted) {
    return res.status(400).json({ success: false, message: serviceMessage('consentRequired', req.lang) });
  }

  // The OTP service uses the immutable snapshot captured when this challenge was sent.
  // Фолбэк-версия ниже почти всегда перекрыта тем снимком — нужна лишь на случай его отсутствия.
  const { version: termsVersionFallback } = await legalContentService.getTerms();
  const isValid = await otpService.verifyCode(toE164(rawPhone), code, OTP_PURPOSE, {
    meta: requestMeta(req),
    language: req.lang,
    termsVersion: termsVersionFallback,
    strict: true,
    challengeId: req.body.challengeId,
  });
  if (!isValid) {
    return res.status(400).json({ success: false, message: serviceMessage('invalidCode', req.lang) });
  }

  return res.json({ success: true, message: serviceMessage('verified', req.lang) });
}

async function register(req, res) {
  // Форма /join теперь multipart (для фото), поэтому все значения — строки, чекбоксы —
  // 'true'/'on'/отсутствуют, cityIds — строка или массив строк.
  const rawPhone = (typeof req.body.phone === 'string' ? req.body.phone : '').replace(/\s+/g, '');
  const name = (req.body.name || '').trim();
  const description = (req.body.description || '').trim();
  const spokenLanguages = require('../config/spokenLanguages').parse(req.body.spokenLanguages);
  if (!spokenLanguages) return res.status(400).json({ success: false, message: clientStrings(req.lang).join_languages_required });
  // «Кто вы?»: подсказка модератору. Без поля (страница, открытая до выкладки) — пустой список.
  const signupKinds = require('../config/providerKinds').parse(req.body.kinds);
  if (!signupKinds) return res.status(400).json({ success: false, message: clientStrings(req.lang).join_kind_required });
  const serviceType = null;
  if (!description || description.length > 2000) return res.status(400).json({ success: false, message: clientStrings(req.lang).join_services_required });
  if (require('../config/phoneInText').hasPhone(description)) return res.status(400).json({ success: false, message: clientStrings(req.lang).join_description_phone });
  const termsAccepted = isChecked(req.body.termsAccepted);
  const privacyAccepted = isChecked(req.body.privacyAccepted);

  if (!rawPhone || !isGeorgianPhone(rawPhone)) {
    return res.status(400).json({ success: false, message: georgianPhoneError(req.lang) });
  }
  if (!name) {
    return res.status(400).json({ success: false, message: serviceMessage('nameRequired', req.lang) });
  }
  if (!termsAccepted || !privacyAccepted) {
    return res.status(400).json({ success: false, message: serviceMessage('consentRequired', req.lang) });
  }

  const attributes = {};

  const cities = await masterService.getActiveCities();
  let rawCityIds = req.body.cityIds || [];
  if (!Array.isArray(rawCityIds)) rawCityIds = [rawCityIds];
  const cityIds = [...new Set(rawCityIds.map(id => typeof id === 'string' && /^\d+$/.test(id) ? Number(id) : NaN))];
  if (!cityIds.length || cityIds.some(id => !cities.some(c => c.id === id))) {
    return res.status(400).json({ success: false, message: clientStrings(req.lang).join_work_cities_required });
  }
  const cityId = cityIds[0];

  const phone = toE164(rawPhone);
  const verified = await otpService.getConsentGrant(phone, OTP_PURPOSE, req.body.challengeId);
  if (!verified) {
    return res.status(400).json({ success: false, message: serviceMessage('unverified', req.lang) });
  }

  let master;
  try {
    master = await masterService.registerMaster({
      createOnly: true,
      name,
      phone,
      description,
      serviceType,
      attributes,
      spokenLanguages,
      vehicleTypeText: null,
      cityId,
      cityIds,
      photoUrl: req.file ? `/uploads/${req.file.filename}` : null,
      consentGrant: verified, requestMeta: requestMeta(req),
      referralToken: req.cookies.partner_ref || null, referralPromoCode: req.body.promoCode || null,
      language: req.lang,
      signupKinds,
    });
  } catch (err) {
    if (err.code === 'MASTER_ALREADY_REGISTERED') return existingProfileResponse(req, res);
    throw err;
  }
  await afterRegistration(master, phone, verified, req.body.challengeId, req);

  // Промокод: welcome-бонус на баланс. Ошибка/невалидный код не ломает регистрацию.
  let promoBonusGel = 0;
  const promoInput = (req.body.promoCode || '').trim().toUpperCase();
  if (promoInput) {
    try {
      const bonusTetri = await promoService.apply(master.id, promoInput);
      if (bonusTetri) promoBonusGel = bonusTetri / 100;
    } catch (err) {
      console.error('Promo apply failed:', err.message);
    }
  }

  const link = await announceRegistration(master, phone, req, res, req.lang);
  return res.json({ success: true, link, promoBonusGel, welcomeBonusGel: master.welcomeBonusTetri / 100 });
}

// Общие шаги после создания профиля — для /join и для анкеты от бота (/c/<token>, outreachDraft.routes):
// две отметки SMS в журнал (smsPermissions.service), грант кода гасится, описание уходит на перевод.
async function afterRegistration(master, phone, grant, challengeId, req) {
  await require('../services/smsPermissions.service').applyRegistration(master.id, phone, grant, requestMeta(req));
  await otpService.clearConsentGrant(phone, OTP_PURPOSE, challengeId);
  require('../services/descriptionTranslation.service').queue(master.id);
}

// Модератору в Telegram, исполнителю SMS со ссылкой на кабинет и «Stop», вход в кабинет на этом устройстве.
async function announceRegistration(master, phone, req, res, lang) {
  const link = `${getBaseUrl()}/master/${master.master_token}`;

  liveFeed.fromRequest(req, async () => '👷 <b>Зарегистрировался исполнитель</b> ' + await liveFeed.masterLabel(master.id), { loud: true, count: { signup: true } });
  telegramService.notifyModeratorNewMaster(master).catch((err) => {
    console.error('Failed to notify moderator about new master:', err.message);
  });
  try {
    const stop = await require('../services/leadStop.service').linkFor(master);
    smsService.sendOrderNotification(
      phone,
      clientStrings(lang).sms_registration_accepted.replace('{link}', link).replace('{stop}', stop),
      { masterId: master.id, purpose: OTP_PURPOSE, meta: requestMeta(req) }
    ).catch((err) => {
      console.error('Failed to send registration confirmation SMS:', err.message);
    });
  } catch (err) {
    console.error('Failed to send registration confirmation SMS:', err.message);
  }

  await masterSession.start(req, res, master.master_token);
  return link;
}

// Cabinet access requires a revocable device session established by SMS verification.
async function statusPage(req, res) {
  masterSession.noStore(res);
  const sessionToken = await masterSession.token(req);
  const master = sessionToken ? await masterService.getMasterByToken(sessionToken) : null;
  if (master && req.params.token && req.params.token !== sessionToken) return res.redirect('/master');
  // Уже вошёл, а пришёл со страницы заявки — сразу обратно на заявку.
  if (master && !req.params.token && orderReturn(req.query?.next, master.id)) return res.redirect(orderReturn(req.query.next, master.id));
  // Личный кабинет открывают по ссылке из SMS — часто в другом браузере/устройстве,
  // без куки `lang` этого сайта (или с чужой, унаследованной куки). Язык мастера,
  // записанный при регистрации, надёжнее: переключатель в кабинете обновляет именно
  // его (см. switchLanguage), не общую куку.
  if (master) {
    req.lang = normalizeLang(master.language);
    res.locals.lang = req.lang;
    res.locals.t = translate(req.lang);
  }
  const strings = clientStrings(req.lang);
  if (!master) {
    res.clearCookie(MASTER_COOKIE, { path: '/' });
    return res.render('master-status', {
      master: null, badToken: Boolean(req.params.token), reviews: [], activity: null, history: [], leads: [], supportMessages: [], receipts: [], topups: [],
      leadPriceTetri: 0, catalogCallPriceTetri: 0, payment: null, botUsername: BOT_USERNAME, clientStrings: strings,
    });
  }
  const payment = await topupService.getDetails();
  const billingState = await providerBilling.state(master.id, req.lang);
  const catalogCallPriceTetri = billingState.catalog_call_price_tetri;
  const leadPriceTetri = billingState.lead_price_tetri;

  const [reviews, activity, history, leads, supportMessages, receipts, topups] = await Promise.all([
    reviewService.listApprovedForMasters([master.id]),
    masterService.getMasterActivity(master.id),
    masterService.getMasterBalanceHistory(master.id),
    masterService.getMasterLeads(master.id, master.category),
    supportService.listForMaster(master.id),
    receiptService.listForMaster(master.id),
    topupService.list(master.id),
  ]);

  const category = await require('../services/category.service').get(master.category);
  master.category_label = category?.['name_'+req.lang] || category?.name_ru || '';
  master.description = masterService.descriptionFor(master, req.lang);
  res.render('master-status', {
    master, badToken: false, reviews, activity, history, leads, supportMessages, receipts, topups,
    publicName: require('../config/providerName').resolve(master),
    leadPriceTetri, catalogCallPriceTetri, payment, billingState, botUsername: BOT_USERNAME, clientStrings: strings,
    freePeriodStart: require('../config/freePeriod').STARTED_AT,
  });
}

// Переключатель языка внутри кабинета — в отличие от общего /lang/:code (кука),
// обновляет сохранённый язык мастера (см. statusPage), чтобы дальше сработало
// на любом устройстве, а не только в этом браузере.
async function switchLanguage(req, res) {
  const master = await masterService.getMasterByToken(req.params.token);
  if (!master) return res.redirect('/master');
  const lang = normalizeLang(req.params.code);
  await masterService.setMasterLanguage(master.id, lang);
  res.cookie('lang', lang, { maxAge: 365 * 24 * 60 * 60 * 1000, sameSite: 'lax' });
  res.redirect('/master/' + req.params.token);
}

const SUPPORT_RATE_MAX = 15;
const SUPPORT_RATE_WINDOW_SECONDS = 3600;
const PROMO_RATE_MAX = 10;
const PROMO_RATE_WINDOW_SECONDS = 3600;

// Активация промокода из кабинета — для тех, кто не ввёл его при регистрации
// (опечатался, получил код позже). Одно применение на профиль (promo_code_used).
async function activatePromo(req, res) {
  const master = await masterService.getMasterByToken(req.params.token);
  if (!master) return res.status(404).json({ success: false });
  if (master.is_banned) return res.status(403).json({ success: false });
  if (master.promo_code_used) return res.json({ success: false, reason: 'already' });

  const code = (req.body.code || '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,40}$/.test(code)) return res.status(400).json({ success: false, reason: 'invalid' });

  const key = `promo_rate:${master.id}`;
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, PROMO_RATE_WINDOW_SECONDS);
  if (count > PROMO_RATE_MAX) return res.status(429).json({ success: false, reason: 'rate' });

  const bonusTetri = await promoService.apply(master.id, code);
  if (!bonusTetri) return res.json({ success: false, reason: 'invalid' });
  return res.json({ success: true, bonusGel: bonusTetri / 100 });
}

async function sendSupportMessage(req, res) {
  const master = await masterService.getMasterByToken(req.params.token);
  if (!master) return res.status(404).json({ success: false, message: serviceMessage('notFound', req.lang) });

  const body = (req.body.body || '').trim().slice(0, 2000);
  if (!body) return res.status(400).json({ success: false, message: serviceMessage('emptyMessage', req.lang) });

  const key = `support_rate:${master.id}`;
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, SUPPORT_RATE_WINDOW_SECONDS);
  if (count > SUPPORT_RATE_MAX) return res.status(429).json({ success: false, message: serviceMessage('rateLimit', req.lang) });

  await supportService.forwardQuestion(master, body);
  return res.json({ success: true });
}

// Открытый кабинет раз в 20 секунд спрашивает, нет ли нового вопроса поддержки (появится первым на экране без перезагрузки).
async function supportPending(req, res) {
  res.set('Cache-Control', 'no-store');
  const master = await masterService.getMasterByToken(req.params.token);
  if (!master) return res.status(404).json({ success: false });
  return res.json({ success: true, messages: await supportService.pendingForMaster(master.id) });
}

// Кабинет показал блок поддержки — сообщения модератора отмечаются увиденными («Открыл» в /admin/outreach).
async function markSupportSeen(req, res) {
  const master = await masterService.getMasterByToken(req.params.token);
  if (!master) return res.status(404).json({ success: false });
  return res.json({ success: true, marked: await supportService.markSeen(master.id) });
}

// Revoke only this device, including copies of its old cookie.
async function logout(req, res) {
  masterSession.noStore(res);
  await masterSession.revoke(req);
  res.clearCookie(MASTER_COOKIE, { path: '/' });
  res.redirect('/master');
}

// Вход в кабинет по телефону: код отправляем только если на номер есть профиль.
async function loginRequestCode(req, res) {
  const phone = (typeof req.body.phone === 'string' ? req.body.phone : '').replace(/\s+/g, '');
  if (!isGeorgianPhone(phone)) {
    return res.status(400).json({ success: false, message: georgianPhoneError(req.lang) });
  }

  const master = await masterService.getMasterByPhone(phone);
  if (!master) {
    return res.status(404).json({ success: false, message: 'not_registered' });
  }

  const result = await otpService.sendCode(phone, MASTER_LOGIN_PURPOSE, null, { meta: requestMeta(req), language: req.lang });
  if (!result.success) {
    if (result.reason === 'rate_limited') {
      return res.status(429).json({ success: false, message: serviceMessage('rateLimit', req.lang) });
    }
    return res.status(500).json({ success: false, message: serviceMessage('sendFailed', req.lang) });
  }
  return res.json({ success: true });
}

async function loginVerify(req, res) {
  const phone = (typeof req.body.phone === 'string' ? req.body.phone : '').replace(/\s+/g, '');
  const { code } = req.body;
  if (!isGeorgianPhone(phone) || !code) {
    return res.status(400).json({ success: false, message: serviceMessage('invalidInput', req.lang) });
  }

  const master = await masterService.getMasterByPhone(phone);

  // Вход не переподтверждает согласие (см. docs/consent-and-legal.md) — снимка
  // нет вовсе, поэтому здесь фолбэк-версия реально используется, а не перекрывается.
  const { version: termsVersion } = await legalContentService.getTerms();
  const ok = await otpService.verifyCode(phone, code, MASTER_LOGIN_PURPOSE, {
    meta: requestMeta(req),
    language: req.lang,
    masterId: master && master.id,
    termsVersion,
  });
  if (!ok) return res.status(400).json({ success: false, message: serviceMessage('invalidCode', req.lang) });

  if (!master || !master.master_token) {
    return res.status(404).json({ success: false, message: 'not_registered' });
  }

  await otpService.clearVerified(phone, MASTER_LOGIN_PURPOSE);
  await masterSession.start(req, res, master.master_token);
  return res.json({ success: true, link: orderReturn(req.body.next, master.id) || '/master' });
}

// Исполнитель пришёл на вход со страницы заявки (нажал «Позвонить» без входа) — после входа
// возвращаем его на эту заявку, а не в кабинет. Принимается только адрес страницы заявки.
function orderReturn(next, masterId) {
  return typeof next === 'string' && /^\/order\/[A-Za-z0-9_-]{1,40}$/.test(next) ? next + '?master=' + masterId : null;
}

// Исполнитель прикрепляет чек о банковском переводе — файл уходит модератору в
// Telegram (sendPhoto/sendDocument по URL из public/uploads). Начисление баланса
// остаётся ручным: модератор смотрит чек и делает /topup.
async function unlinkTelegram(req, res) {
  const master = await masterService.getMasterByToken(req.params.token);
  if (!master) return res.status(404).json({ success: false, message: serviceMessage('notFound', req.lang) });
  await masterService.unlinkTelegram(req.params.token);
  return res.json({ success: true });
}

// «Больше не присылать мне заявки» / «Снова получать заявки» из кабинета (leadSubscription.service).
async function setLeadSubscription(req, res) {
  const master = await masterService.getMasterByToken(req.params.token);
  if (!master) return res.status(404).json({ success: false, message: serviceMessage('notFound', req.lang) });
  // Текст согласия в кабинете показан на языке исполнителя (statusPage): его же и пишем в журнал.
  const subscribed = await require('../services/leadSubscription.service').set(master.id, req.body.subscribed === true,
    { source: 'cabinet', meta: requestMeta(req), language: normalizeLang(master.language) });
  if (subscribed === null) return res.status(403).json({ success: false });
  return res.json({ success: true, subscribed });
}

// «Предложения Xtender» в кабинете: включение — только этой отметкой с показанным текстом (smsPermissions.service).
async function setMarketing(req, res) {
  const master = await masterService.getMasterByToken(req.params.token);
  if (!master) return res.status(404).json({ success: false, message: serviceMessage('notFound', req.lang) });
  const marketing = await require('../services/smsPermissions.service').setMarketing(master.id, req.body.subscribed === true,
    { language: normalizeLang(master.language), source: 'cabinet', meta: requestMeta(req) });
  if (marketing === null) return res.status(403).json({ success: false });
  return res.json({ success: true, subscribed: marketing });
}

// Пауза SMS о заявках снимается только новым кодом на номер исполнителя (leadPause.service).
const RESUME_OTP_PURPOSE = 'lead_resume';
async function sendResumeCode(req, res) {
  const master = await masterService.getMasterByToken(req.params.token);
  if (!master) return res.status(404).json({ success: false, message: serviceMessage('notFound', req.lang) });
  if (!master.lead_sms_paused_at) return res.status(409).json({ success: false });
  const result = await otpService.sendCode(master.phone, RESUME_OTP_PURPOSE, null, { meta: requestMeta(req) });
  if (!result.success) return res.status(result.reason === 'rate_limited' ? 429 : 500).json({ success: false, message: serviceMessage(result.reason === 'rate_limited' ? 'rateLimit' : 'sendFailed', req.lang) });
  return res.json({ success: true });
}
async function verifyResumeCode(req, res) {
  const master = await masterService.getMasterByToken(req.params.token);
  if (!master) return res.status(404).json({ success: false, message: serviceMessage('notFound', req.lang) });
  const code = typeof req.body.code === 'string' ? req.body.code.trim() : '';
  const valid = code && await otpService.verifyCode(master.phone, code, RESUME_OTP_PURPOSE, { meta: requestMeta(req), masterId: master.id, language: req.lang });
  if (!valid) return res.status(400).json({ success: false, message: clientStrings(normalizeLang(master.language)).pause_error });
  const result = await require('../services/leadPause.service').resume(master.id, { meta: requestMeta(req) });
  return res.json({ success: true, resumed: Boolean(result && result.resumed) });
}

async function submitTopupReceipt(req, res) {
  const master = await masterService.getMasterByToken(req.params.token);
  if (!master) return res.status(404).json({ success: false, message: serviceMessage('notFound', req.lang) });
  if (!req.file) return res.status(400).json({ success: false, message: serviceMessage('noFile', req.lang) });

  const key = `topup_receipt_limit:${master.id}`;
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, RECEIPT_RATE_WINDOW_SECONDS);
  if (count > RECEIPT_RATE_MAX) {
    return res.status(429).json({ success: false, message: serviceMessage('rateLimit', req.lang) });
  }

  const fileUrl = `${getBaseUrl()}/uploads/${req.file.filename}`;
  try {
    await receiptService.create(master.id, req.file.filename, req.body.topupId ? Number(req.body.topupId) : null);
  } catch (error) {
    await require('fs').promises.unlink(req.file.path).catch(()=>{});
    return res.status(400).json({success:false, message:res.locals.t('pay_error')});
  }
  telegramService.sendTopupReceipt(master, fileUrl, req.file.mimetype.startsWith('image/')).catch(err => console.error('Receipt saved; moderator notification failed:', err.message));

  return res.json({ success: true });
}

async function acceptBilling(req, res) {
  masterSession.noStore(res);
  const token = await masterSession.token(req);
  if (!token || token !== req.params.token) return res.status(401).json({ success: false, message: clientStrings(req.lang).contact_login });
  if (req.get?.('sec-fetch-site') === 'cross-site') return res.status(403).json({ success: false });
  const result = await providerBilling.accept(token, req.body, requestMeta(req));
  return res.status(result.status).json({ success: result.status === 200, code: result.code,
    message: result.code ? clientStrings(req.body.language || req.lang)[result.code] : null });
}

async function saveContacts(req, res) {
  if (req.params.token !== await masterSession.token(req)) return res.status(401).json({ success: false });
  if (req.get?.('sec-fetch-site') === 'cross-site') return res.status(403).json({ success: false });
  const contacts = require('../config/catalogContacts').parse(req.body);
  const languages = require('../config/spokenLanguages').parse(req.body.spokenLanguages);
  if (!contacts || !languages) return res.status(400).json({ success: false, message: clientStrings(req.lang).contacts_invalid });
  const saved = await masterService.saveContacts(req.params.token, contacts, languages);
  return res.status(saved ? 200 : 404).json({ success: Boolean(saved) });
}
module.exports = {
  saveContacts,
  acceptBilling,
  list,
  sendOtp,
  verifyOtp,
  register,
  afterRegistration,
  announceRegistration,
  statusPage,
  switchLanguage,
  logout,
  loginRequestCode,
  loginVerify,
  unlinkTelegram,
  setLeadSubscription,
  setMarketing,
  sendResumeCode,
  verifyResumeCode,
  sendSupportMessage,
  markSupportSeen,
  supportPending,
  activatePromo,
  submitTopupReceipt,
  catalogOtpSend,
  catalogOtpVerify,
  revealPhone,
  contactClick,
};
