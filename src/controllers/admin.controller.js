const topupService = require('../services/topup.service');
const dispatchService = require('../services/dispatch.service');
const receiptService = require('../services/receipt.service');
const bankStatementService = require('../services/bankStatement.service');
const redis = require('../config/redis');
const adminAuth = require('../config/adminAuth');
const otpService = require('../services/otp.service');
const { requestMeta } = require('../config/requestMeta');
const pool = require('../config/db');
const masterService = require('../services/master.service');
const adminService = require('../services/admin.service');
const adminNav = require('../services/adminNav.service');
const trafficSources = require('../services/trafficSource.service');
const audit = require('../services/masterAudit.service');
const reviewService = require('../services/review.service');
const orderService = require('../services/order.service');
const telegramService = require('../services/telegram.service');
const supportService = require('../services/support.service');
const promoService = require('../services/promo.service');
const managerService = require('../services/manager.service');
const consentLogService = require('../services/consentLog.service');
const settingsService = require('../services/settings.service');
const legalContentService = require('../services/legalContent.service');
const { renderDocBody } = require('../config/legalTextFormat');
const { toE164 } = require('../config/phone');

// junk оставлен для легаси-профилей; tow/bucket_lift — чтобы редактирование профиля
// нового типа в админке не сбрасывало category (полноценная форма из конфига — Фаза 5).
const ALLOWED_CATEGORIES = new Set(['transport', 'movers', 'junk', 'tow', 'bucket_lift']);
const ALLOWED_SIZES = new Set(require('../config/serviceTypes').VAN_SIZE_ORDER);

const LOGIN_RATE_LIMIT_MAX = 10; // на один IP
const LOGIN_RATE_LIMIT_WINDOW_SECONDS = 15 * 60;
// Лимит по IP легко обходится перебором с разных адресов (ботнет/прокси-пул) — общий
// счётчик поверх него ловит именно распределённый перебор пароля, откуда бы он ни шёл.
const LOGIN_RATE_LIMIT_GLOBAL_MAX = 30;
const LOGIN_ALERT_THROTTLE_SECONDS = 15 * 60; // не спамить в Telegram чаще раза в окно

async function incrWithExpiry(key, windowSeconds) {
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, windowSeconds);
  return count;
}

async function checkLoginRateLimit(ip) {
  const [ipCount, globalCount] = await Promise.all([
    incrWithExpiry(`admin_login_limit:${ip}`, LOGIN_RATE_LIMIT_WINDOW_SECONDS),
    incrWithExpiry('admin_login_limit:global', LOGIN_RATE_LIMIT_WINDOW_SECONDS),
  ]);
  const allowed = ipCount <= LOGIN_RATE_LIMIT_MAX && globalCount <= LOGIN_RATE_LIMIT_GLOBAL_MAX;
  if (!allowed) {
    const alreadyAlerted = await redis.get('admin_login_alert_sent');
    if (!alreadyAlerted) {
      await redis.set('admin_login_alert_sent', '1', 'EX', LOGIN_ALERT_THROTTLE_SECONDS);
      telegramService
        .sendSecurityAlert(`⚠️ /admin: превышен лимит попыток входа (IP ${ip}). Похоже на подбор пароля.`)
        .catch(() => {});
    }
  }
  return allowed;
}

const ADMIN_OTP_PURPOSE = 'admin';
// Окно то же, что у pending-куки (10 мин) — после истечения кода всё равно придётся
// начинать заново с пароля, отдельный TTL только запутал бы.
const ADMIN_2FA_ATTEMPT_MAX = 8;
const ADMIN_2FA_ATTEMPT_WINDOW_SECONDS = 10 * 60;

const cookieOpts = (expiresAt) => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV !== 'development',
  expires: new Date(expiresAt),
});

function showLogin(req, res) {
  res.render('admin/login', { error: null });
}

function issueAdminSession(req, res, viaText) {
  const session = adminAuth.createSessionValue();
  res.cookie(adminAuth.SESSION_COOKIE, session.cookieValue, cookieOpts(session.expiresAt));
  telegramService
    .sendSecurityAlert(`✅ Вход в /admin (${viaText})\nIP: ${req.ip}\nUA: ${(req.get('user-agent') || '—').slice(0, 150)}`)
    .catch(() => {});
}

// Пароль подтверждён. Если SMS-2FA не включена (нет ADMIN_PHONE) — прежнее поведение,
// сессия выдаётся сразу. Если включена — либо это уже доверенное устройство (пропускаем
// код), либо шлём SMS и показываем экран ввода кода вместо кабинета.
async function login(req, res) {
  const allowed = await checkLoginRateLimit(req.ip);
  if (!allowed) {
    return res.status(429).render('admin/login', { error: 'Слишком много попыток. Попробуйте позже.' });
  }

  if (!adminAuth.verifyPassword(req.body.password || '')) {
    return res.status(401).render('admin/login', { error: 'Неверный пароль' });
  }

  if (!adminAuth.is2faEnabled()) {
    issueAdminSession(req, res, 'пароль');
    return res.redirect('/admin');
  }

  if (adminAuth.verifyTrustedDevice(req.cookies[adminAuth.TRUSTED_DEVICE_COOKIE])) {
    issueAdminSession(req, res, 'пароль, доверенное устройство');
    return res.redirect('/admin');
  }

  const phone = toE164(process.env.ADMIN_PHONE);
  const sent = await otpService.sendCode(phone, ADMIN_OTP_PURPOSE, null, { meta: requestMeta(req) });
  if (!sent.success) {
    return res.status(500).render('admin/login', { error: 'Не удалось отправить SMS-код. Попробуйте позже.' });
  }

  const pending = adminAuth.createPending2fa();
  res.cookie(adminAuth.PENDING_2FA_COOKIE, pending.cookieValue, cookieOpts(pending.expiresAt));
  res.render('admin/verify-2fa', { error: null, resent: false });
}

// Код из SMS ИЛИ резервный код из ADMIN_2FA_RECOVERY_CODE — любой из двух подходит,
// вводятся в одно и то же поле. Резервным кодом доверенное устройство НЕ создаём: раз
// его использовали, значит обычный путь (телефон) был недоступен, и мы не знаем,
// свой ли это компьютер — безопаснее спросить код ещё раз в следующий вход тоже.
async function verify2fa(req, res) {
  const pending = adminAuth.verifyPending2fa(req.cookies[adminAuth.PENDING_2FA_COOKIE]);
  if (!pending) {
    return res.redirect('/admin/login');
  }

  const attempts = await incrWithExpiry(`admin_2fa_attempts:${pending.nonce}`, ADMIN_2FA_ATTEMPT_WINDOW_SECONDS);
  if (attempts > ADMIN_2FA_ATTEMPT_MAX) {
    res.clearCookie(adminAuth.PENDING_2FA_COOKIE);
    telegramService.sendSecurityAlert(`⚠️ /admin: превышен лимит попыток ввода 2FA-кода (IP ${req.ip}).`).catch(() => {});
    return res.status(429).render('admin/login', { error: 'Слишком много неверных попыток. Войдите заново.' });
  }

  const code = (req.body.code || '').trim();
  const phone = toE164(process.env.ADMIN_PHONE);
  // recordConsent: false — это аутентификация владельца, а не согласие на SMS-рассылку,
  // не нужно писать строку в sms_consent_logs.
  const otpOk = Boolean(code) && (await otpService.verifyCode(phone, code, ADMIN_OTP_PURPOSE, { recordConsent: false }));
  const recoveryOk = !otpOk && adminAuth.verifyRecoveryCode(code);

  if (!otpOk && !recoveryOk) {
    return res.status(401).render('admin/verify-2fa', { error: 'Неверный код', resent: false });
  }

  res.clearCookie(adminAuth.PENDING_2FA_COOKIE);
  if (otpOk) {
    const trusted = adminAuth.createTrustedDevice();
    res.cookie(adminAuth.TRUSTED_DEVICE_COOKIE, trusted.cookieValue, cookieOpts(trusted.expiresAt));
  } else {
    telegramService
      .sendSecurityAlert(`⚠️ Вход в /admin через РЕЗЕРВНЫЙ код, не SMS. Если это не ты — срочно смени ADMIN_2FA_RECOVERY_CODE и ADMIN_PASSWORD в Railway.\nIP: ${req.ip}`)
      .catch(() => {});
  }
  issueAdminSession(req, res, otpOk ? 'SMS-код' : 'резервный код');
  res.redirect('/admin');
}

async function resend2fa(req, res) {
  const pending = adminAuth.verifyPending2fa(req.cookies[adminAuth.PENDING_2FA_COOKIE]);
  if (!pending) return res.redirect('/admin/login');

  const phone = toE164(process.env.ADMIN_PHONE);
  const sent = await otpService.sendCode(phone, ADMIN_OTP_PURPOSE, null, { meta: requestMeta(req) });
  if (!sent.success) {
    return res.render('admin/verify-2fa', { error: 'Не удалось отправить код повторно. Подождите немного.', resent: false });
  }
  res.render('admin/verify-2fa', { error: null, resent: true });
}

function logout(req, res) {
  res.clearCookie(adminAuth.SESSION_COOKIE);
  res.redirect('/admin/login');
}

async function overview(req, res) {
  let dashboard;
  try { dashboard = await require('../services/dashboard.service').getDashboard(req.query); }
  catch (error) { if (error.code === 'INVALID_RANGE') return res.status(400).send(error.message); throw error; }
  dashboard.tab = ['providers', 'managers', 'finance', 'traffic'].includes(req.query.tab) ? req.query.tab : 'overview';
  if (dashboard.tab === 'traffic') {
    const dashboardService = require('../services/dashboard.service');
    dashboard.traffic = await require('../services/siteAnalytics.service').report(dashboardService.windowFor(req.query));
  }
  dashboard.managerFilter = /^\d+$/.test(req.query.manager || '') ? String(req.query.manager) : '';
  res.set('Cache-Control', 'no-store');
  if (req.query.format === 'json') {
    return res.render('admin/_dashboard', { dashboard }, (error, html) => {
      if (error) return res.status(500).json({ error: 'Dashboard render failed' });
      res.json({ html, generatedAt: dashboard.generatedAt });
    });
  }
  res.render('admin/overview', { dashboard });
}

// Заход на вкладку меню: то, что было новым, страница помечает, а в цифре вкладки остаётся только
// ждущее обработки (adminNav.service). Сбой отметки список не роняет — страница откроется без пометок.
async function openNavSection(res, section) {
  let found;
  try { found = await adminNav.open(section); }
  catch (error) { console.error('Admin nav mark failed:', error.message); return []; }
  if (res.locals?.navCounts) res.locals.navCounts[section] = found.waiting.length;
  return found.fresh;
}

async function mastersList(req, res) {
  const newMasters = await openNavSection(res, 'masters');
  const masters = await adminService.listMastersAdmin();
  const labels = await require('../services/category.service').groups(true);
  masters.forEach(m=>m.category_label=labels[m.category] || m.category || 'Категория не назначена');
  const { options, ruNames } = require('../config/spokenLanguages');
  // Фильтры приходят из адресной строки — принимаем только известные коды.
  const known = (value, codes) => (typeof value === 'string' && (value === 'none' || codes.includes(value)) ? value : '');
  const filter = { status: ['pending', 'active', 'banned', 'followup'].includes(req.query.status) ? req.query.status : '', lang: known(req.query.lang, Object.keys(options)), site: known(req.query.site, ['ka', 'ru', 'en']) };
  const statusOf = m => m.is_banned ? 'banned' : m.is_active ? 'active' : 'pending';
  // Отложенные «на уточнение» живут на своей вкладке и в остальные вкладки и их числа не входят.
  const working = masters.filter(m => !m.followup_at);
  const parked = masters.filter(m => m.followup_at);
  const statusSummary = { all: working.length, pending: 0, active: 0, banned: 0, followup: parked.length };
  working.forEach(m => statusSummary[statusOf(m)]++);
  const scoped = filter.status === 'followup' ? parked : filter.status ? working.filter(m => statusOf(m) === filter.status) : working;
  const managerSummary = adminService.managerSummary(scoped);
  filter.manager = known(req.query.manager, managerSummary.managers.map(m => String(m.id)));
  const shown = adminService.filterByManager(adminService.filterByLanguage(scoped, filter), filter.manager);
  res.render('admin/masters', { masters: shown, languageSummary: adminService.languageSummary(masters), managerSummary, statusSummary, languageNames: ruNames, filter,
    newIds: newMasters.map(m => m.id), newItems: newMasters.map(m => ({ href: '/admin/masters/' + m.id, label: m.name + ' · ' + m.phone })) });
}

async function masterDetail(req, res) {
  const id = parseInt(req.params.id, 10);
  const master = await adminService.getMasterDetail(id);
  if (!master) return res.status(404).send('Мастер не найден');
  const history = await adminService.getMasterBalanceHistory(id);
  const responseStats = await adminService.getResponseStats(id);
  const catalogStats = await require('../services/catalogStats.service').summary(id);
  const promoOrigin = master.promo_code_used ? await promoService.getCode(master.promo_code_used) : null;
  const managers = await managerService.list();
  const currentManager = master.manager_id ? await managerService.getById(master.manager_id) : null;
  const partnerReferrer = master.referral_manager_id ? await require('../services/partner.service').getManager(master.referral_manager_id) : null;
  const { vanSizeSpec, MAX_VAN_VEHICLES } = require('../config/serviceTypes');
  const vanSizeThresholds = await settingsService.getVanSizeThresholds();
  res.render('admin/master-detail', {
    serviceConfig: await require('../services/category.service').configForView('ru'),
    workCities: await masterService.getWorkCities(),
    vanSizes: vanSizeThresholds.map(t => ({ ...t, spec: vanSizeSpec(t.code, vanSizeThresholds) })),
    maxVanVehicles: MAX_VAN_VEHICLES,
    languageNames: require('../config/spokenLanguages').ruNames,
    signupKinds: require('../config/providerKinds').labelsRu(master),
    signupHint: require('../config/signupHint').linesRu(master, await require('../config/signupHint').namesRu()),
    autoDisplayName: require('../config/providerName').displayName(master.name),
    publicName: require('../config/providerName').resolve(master),
    messengersSaved: req.query.saved === 'messengers',
    displayNameSaved: req.query.saved === 'displayname',
    notes: await adminService.masterNotes(id),
    followup: await adminService.isMasterFollowup(id),
    master, history, responseStats, catalogStats, promoOrigin, managers, currentManager, partnerReferrer, error: req.query.error || null,
  });
}

async function approveMaster(req, res) {
  const id = parseInt(req.params.id, 10);
  const approved = await masterService.approveMaster(id);
  if (!approved) return res.redirect('/admin/masters/' + id + '?error=service_required');
  await audit.record(id, { action: 'approve', body: 'Профиль одобрен' });
  res.redirect('/admin/masters');
}

async function unapproveMaster(req, res) {
  const id = parseInt(req.params.id, 10);
  if (await masterService.unapproveMaster(id)) await audit.record(id, { action: 'unapprove', body: 'Возвращён на модерацию' });
  res.redirect(`/admin/masters/${id}`);
}

async function updateMaster(req, res) {
  const id = parseInt(req.params.id, 10);
  const name = (req.body.name || '').trim();
  const phoneRaw = (req.body.phone || '').trim();
  const selectedTypes = [].concat(req.body.services || []).filter(t=>typeof t === 'string');
  const category = selectedTypes.length ? (selectedTypes[0] === 'van' ? 'transport' : selectedTypes[0]) : req.body.category;
  const vehicleType = (req.body.vehicleType || '').trim();
  const priceText = (req.body.priceText || '').trim();
  const description = (req.body.description || '').trim();

  if (!name || !phoneRaw || !(await require('../services/category.service').get(category))?.is_active) {
    return res.redirect(`/admin/masters/${id}?error=invalid_fields`);
  }

  const vehicleSize = (category === 'transport' || selectedTypes.includes('van')) && ALLOWED_SIZES.has(req.body.vehicleSize) ? req.body.vehicleSize : null;
  const isFlatbed = category === 'transport' && req.body.isFlatbed === 'on';

  try {
    await masterService.updateMasterProfile(id, {
      changedBy: 'admin', meta: requestMeta(req),
      name,
      phone: toE164(phoneRaw),
      category,
      vehicleType,
      vehicleSize,
      isFlatbed,
      priceText,
      description,
      cityIds: [].concat(req.body.cityIds || []).map(Number),
      spokenLanguages: [].concat(req.body.spokenLanguages || []),
      services: req.body.servicesForm ? selectedTypes.map(type=>({ type,
        requiresOwnTransport: type === 'movers' && req.body.moversOwnTransport === 'on',
        attributes: Object.fromEntries(Object.entries(req.body).filter(([key])=>key.startsWith(type+'_')).map(([key,value])=>[key.slice(type.length+1),value])) })) : undefined,
      serviceAttributes: Object.fromEntries(Object.entries(req.body).filter(([key]) => key.startsWith((category === 'transport' ? 'van' : category) + '_')).map(([key, value]) => [key.slice((category === 'transport' ? 'van' : category).length + 1), value])),
    });
  } catch (err) {
    if (err.code === 'INVALID_SERVICE') return res.redirect(`/admin/masters/${id}?error=service_required`);
    if (err.code === 'INVALID_CITY') return res.redirect(`/admin/masters/${id}?error=invalid_city`);
    if (err.code === 'INVALID_LANGUAGE') return res.redirect(`/admin/masters/${id}?error=invalid_language`);
    if (err.code === 'DESCRIPTION_HAS_PHONE') return res.redirect(`/admin/masters/${id}?error=description_phone`);
    if (err.code === '23505') {
      return res.redirect(`/admin/masters/${id}?error=phone_taken`);
    }
    throw err;
  }
  // Правка описания обнуляет переводы — переводим новый текст в фоне.
  require('../services/descriptionTranslation.service').queue(id);
  await audit.record(id, { action: 'edit', body: 'Профиль изменён' });

  // "Сохранить и одобрить" — второй submit-button той же формы (name=thenApprove).
  // Раньше приходилось отдельно ходить в общий список /admin/masters, чтобы одобрить
  // уже сохранённую заявку — теперь можно одним действием с карточки специалиста.
  if (req.body.thenApprove === '1') {
    const approved = await masterService.approveMaster(id);
    if (!approved) return res.redirect(`/admin/masters/${id}?error=service_required`);
    await audit.record(id, { action: 'approve', body: 'Профиль одобрен' });
  }

  res.redirect(`/admin/masters/${id}`);
}

async function updateMasterMessengers(req, res) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).send('Некорректный ID специалиста');
  try {
    const updated = await masterService.updateMasterMessengers(id, { whatsapp: req.body.whatsapp, viber: req.body.viber, telegram: req.body.telegram });
    if (!updated) return res.status(404).send('Специалист не найден');
    await audit.record(id, { action: 'edit_contact', body: masterService.messengerSummary(updated.contact_channels) });
  } catch (error) {
    if (error.code === 'INVALID_CONTACT') return res.redirect(`/admin/masters/${id}?error=invalid_messengers#customer-messengers`);
    throw error;
  }
  return res.redirect(`/admin/masters/${id}?saved=messengers#customer-messengers`);
}

async function updateMasterDisplayName(req, res) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).send('Некорректный ID специалиста');
  try {
    const updated = await masterService.updateMasterDisplayNameOverride(id, req.body.displayName);
    if (!updated) return res.status(404).send('Специалист не найден');
  } catch (error) {
    if (error.code === 'INVALID_DISPLAY_NAME') return res.redirect(`/admin/masters/${id}?error=invalid_displayname#customer-name`);
    throw error;
  }
  return res.redirect(`/admin/masters/${id}?saved=displayname#customer-name`);
}

async function banMaster(req, res) {
  const id = parseInt(req.params.id, 10);
  const reason = (req.body.reason || '').trim() || null;
  await adminService.setMasterBanned(id, true, reason);
  await audit.record(id, { action: 'ban', body: reason || 'Без причины' });
  res.redirect(`/admin/masters/${id}`);
}

// Заметка администратора: форма есть в списке специалистов и в карточке. Возвращаем туда, откуда
// её отправили (с теми же фильтрами списка), адрес возврата — только страницы специалистов.
function mastersReturn(value) {
  return typeof value === 'string' && /^\/admin\/masters(\/\d+)?(\?[\w=&%.~-]*)?$/.test(value) ? value : '/admin/masters';
}
const isMasterCard = (back) => /^\/admin\/masters\/\d+/.test(back);

// Кнопка «Сохранить и отложить» (park=1) заодно уводит специалиста на вкладку «На уточнении»:
// тогда в списке его уже нет, возвращаем в список без якоря.
async function addMasterNote(req, res) {
  const id = parseInt(req.params.id, 10);
  try {
    await audit.addNote(id, req.body.body);
  } catch (err) {
    if (err.status === 400 || err.status === 404) return res.status(err.status).send(err.message);
    throw err;
  }
  const park = req.body.park === '1';
  if (park) await adminService.setMasterFollowup(id, true);
  const back = mastersReturn(req.body.returnTo);
  res.redirect(back + (isMasterCard(back) ? '#master-notes' : park ? '' : '#master-' + id));
}

// «На уточнение» / «Вернуть в список»: специалист переходит между рабочим списком и вкладкой
// «На уточнении». Только порядок в админке — заявки и каталог исполнителя не меняются.
async function setMasterFollowup(req, res) {
  const id = parseInt(req.params.id, 10);
  if (!(await adminService.setMasterFollowup(id, req.body.on === '1'))) return res.status(404).send('Специалист не найден.');
  const back = mastersReturn(req.body.returnTo);
  res.redirect(back + (isMasterCard(back) ? '#master-notes' : ''));
}

// Платный режим: с этого момента заявки и показ номера в каталоге списываются с баланса (если тарифы
// подтверждены или на балансе только подарок), без него — бесплатный период.
async function setMasterPaidMode(req, res) {
  const id = parseInt(req.params.id, 10);
  const paid = req.body.paid === '1';
  if (!await adminService.setMasterPaidMode(id, paid)) return res.status(404).send('Мастер не найден');
  await audit.record(id, { action: paid ? 'paid_mode_on' : 'paid_mode_off', body: paid ? 'Включён платный режим' : 'Возвращён бесплатный режим' });
  res.redirect(`/admin/masters/${id}`);
}

// Вернуть исполнителя в рассылку заявок или снять с неё по его просьбе (leadSubscription.service).
async function setMasterLeadSubscription(req, res) {
  const id = parseInt(req.params.id, 10);
  const result = await require('../services/leadSubscription.service').setByAdmin(id, req.body.subscribed === '1', { meta: requestMeta(req) });
  if (result === null) return res.status(404).send('Мастер не найден');
  res.redirect(`/admin/masters/${id}` + (result === 'no_consent' ? '?error=no_lead_consent' : ''));
}

async function unbanMaster(req, res) {
  const id = parseInt(req.params.id, 10);
  await adminService.setMasterBanned(id, false, null);
  await audit.record(id, { action: 'unban', body: 'Блокировка снята' });
  res.redirect(`/admin/masters/${id}`);
}

async function deleteMaster(req, res) {
  const id = parseInt(req.params.id, 10);
  const master = await masterService.deleteMaster(id, { meta: requestMeta(req) });
  if (!master) return res.status(404).send('Мастер не найден');
  res.redirect('/admin/masters?deleted=1');
}

async function correctBalance(req, res) {
  const id = parseInt(req.params.id, 10);
  const amountGel = parseFloat(String(req.body.amountGel || '').replace(',', '.'));
  if (!Number.isFinite(amountGel) || amountGel === 0) {
    return res.redirect(`/admin/masters/${id}?error=invalid_amount`);
  }
  const note = (req.body.note || '').trim() || null;
  await pool.withTransaction((client) =>
    masterService.adjustBalance(
      { masterId: id, amountTetri: Math.round(amountGel * 100), reason: 'admin_correction', note },
      client
    )
  );
  res.redirect(`/admin/masters/${id}`);
}

async function ordersList(req, res) {
  const newOrders = await openNavSection(res, 'orders');
  const orders = await adminService.listOrdersAdmin();
  // Источник заявки — названием площадки из раздела «Источники».
  const sources = await trafficSources.list();
  orders.forEach(o => { o.source_label = trafficSources.label(o.source, sources); });
  const q = String(req.query.q || '').trim().slice(0,100);
  const status = ['waiting','active','closed','needs_revision','unverified'].includes(req.query.status) ? req.query.status : '';
  const kind = ['real','technical'].includes(req.query.kind) ? req.query.kind : '';
  const filtered = orders.filter(o=>(!kind || (kind === 'technical' ? o.is_technical : !o.is_technical)) && (!q || [o.id,o.token,o.description,o.manager_name].join(' ').toLowerCase().includes(q.toLowerCase())) && (!status || (['closed','needs_revision','unverified'].includes(status) ? o.status === status : status === 'waiting' ? o.status === 'pending_review' && !o.first_dispatched_at : o.status === 'new' && o.first_dispatched_at)));
  const page = Math.min(Math.max(1, Math.ceil(filtered.length/30)), Math.max(1, parseInt(req.query.page,10)||1));
  res.render('admin/orders', { orders: filtered.slice((page-1)*30,page*30), q, status, kind, page, total: filtered.length,
    newIds: newOrders.map(o => o.id), newItems: newOrders.map(o => ({ href: '/admin/orders/' + o.token, label: '№ ' + o.id + ' · ' + String(o.description || '').slice(0, 90) })) });
}

// Страница заявки у администратора — тот же экран, что в кабинете менеджера (partials/order-screen):
// слева заявка, справа услуги с расчётом «кто получит» и одна кнопка отправки. Ниже — то, что есть
// только у администратора: возврат на доработку, закрытие, удаление, телефоны получивших и списания.
async function orderDetail(req, res, result = null) {
  const screen = await dispatchService.screen(req.params.token, require('../config/spokenLanguages').parseDispatchLanguage(req.query.language) || '');
  if (!screen) return res.status(404).send('Заявка не найдена');
  const detail = await adminService.getOrderDetailAdmin(req.params.token);
  res.render('admin/order-detail', { ...screen, result, error: req.query.error || req.query.dispatchError || null,
    notifiedMasters: detail.notifiedMasters,
    sourceLabel: trafficSources.label(detail.source, await trafficSources.list()),
    revisionNotice: ['failed', 'sent'].includes(req.query.revisionNotice) ? req.query.revisionNotice : null,
    date: value => value ? new Date(value).toLocaleString('ru-RU', { timeZone: 'Asia/Tbilisi' }) : '—' });
}
const orderPage = token => '/admin/orders/' + encodeURIComponent(token);
// Пересчёт при каждом изменении формы: ничего не сохраняет и не отправляет.
async function orderPreview(req, res) {
  try { res.json(await dispatchService.previewForm(req.params.token, req.body)); }
  catch (e) { res.status(400).json({ error: e.message }); }
}
// Одна кнопка: сохранить потребности и отправить заявку всем отмеченным услугам.
async function orderSend(req, res) {
  let result;
  try { result = await dispatchService.sendForm(req.params.token, req.body, 'admin'); }
  catch (e) { return res.redirect(orderPage(req.params.token) + '?error=' + encodeURIComponent(e.message)); }
  return orderDetail(req, res, result);
}
// «Дослать новым»: исполнителям, которым уже отправленная услуга подходит, а заявка не уходила.
async function orderNewcomers(req, res) {
  let result;
  try { result = await dispatchService.sendNewcomers(req.params.token, { total: req.body.expectedTotal, price: req.body.expectedPrice }, 'admin'); }
  catch (e) { return res.redirect(orderPage(req.params.token) + '?error=' + encodeURIComponent(e.message)); }
  return orderDetail(req, res, result);
}
const orderAction = action => async (req, res) => {
  try { await action(req); res.redirect(orderPage(req.params.token)); }
  catch (e) { if (e.status === 404) return res.status(404).send(e.message); res.redirect(orderPage(req.params.token) + '?error=' + encodeURIComponent(e.message)); }
};
const orderText = orderAction(req => require('../services/orderText.service').edit(req.params.token, req.body.description, 'admin', requestMeta(req)));
const orderNote = orderAction(req => require('../services/orderText.service').clarify(req.params.token, req.body.note, 'admin', requestMeta(req)));
const orderBrief = orderAction(req => require('../services/orderBrief.service').act(req.params.token, req.body.action));
const orderVehicleHint = orderAction(req => require('../services/orderNeeds.service').setMoversVehicle(req.params.token, req.body.vehicleHint === 'on'));
// Кнопка называет услугу и новое состояние: «<услуга>:on».
const orderToolsHint = orderAction(req => {
  const [category, state] = String(req.body.toolsHint || '').split(':');
  return require('../services/orderNeeds.service').setToolsNeeded(req.params.token, category, state === 'on');
});
const orderRetry = orderAction(req => dispatchService.retry(req.params.token, req.body.runId, 'admin'));

// Закрытие от лица модератора — намеренно без SMS клиенту с приглашением оценить
// исполнителя (в отличие от orderController.close): это административное действие,
// а не подтверждение клиента, что работа сделана.
async function requestOrderRevision(req, res) {
  let order;
  try { order = await require('../services/orderRevision.service').requestRevision(req.params.token, req.body.reason, requestMeta(req)); }
  catch (error) { if (/символов/.test(error.message)) return res.status(400).send(error.message); throw error; }
  if (!order) return res.status(409).send('Заявка уже распределена, закрыта или возвращена на доработку. Обновите страницу.');
  let notified = true;
  try {
    await require('../services/sms.service').sendOrderNotification(order.phone,
      require('../config/service-message-copy').sms('revision', { link: baseUrl(req) + '/o/' + order.owner_token }),
      { orderId: order.id, kind: 'transactional' });
  } catch (error) { notified = false; console.error('Revision SMS failed:', error.message); }
  await telegramService.updateMessage(order).catch(error => console.error('Revision moderation update failed:', error.message));
  res.redirect('/admin/orders/' + encodeURIComponent(order.token) + '?revisionNotice=' + (notified ? 'sent' : 'failed'));
}

async function closeOrder(req, res) {
  const { token } = req.params;
  const order = await orderService.closeOrder(token, { actor: 'admin', reason: 'admin_closed', meta: require('../config/requestMeta').requestMeta(req) });
  if (!order) return res.status(404).send('Заявка не найдена');

  telegramService.updateMessage(order).catch((err) => {
    console.error('Failed to update Telegram message on admin close:', err.message);
  });

  res.redirect(`/admin/orders/${token}`);
}

// Закрытие одной категории многокатегорийной заявки — см. order.service.closeOrderCategory.
async function closeOrderCategory(req, res) {
  const { token } = req.params;
  const category = String(req.body.category || '');
  const order = await orderService.closeOrderCategory(token, category, { actor: 'admin', reason: 'admin_closed', meta: require('../config/requestMeta').requestMeta(req) });
  if (!order) return res.status(404).send('Заявка не найдена');

  telegramService.updateMessage(order).catch((err) => {
    console.error('Failed to update Telegram message on admin category close:', err.message);
  });

  res.redirect(`/admin/orders/${token}`);
}

async function deleteOrder(req, res) {
  const { token } = req.params;
  const order = await orderService.deleteOrder(token, { meta: require('../config/requestMeta').requestMeta(req) });
  if (!order) return res.status(404).send('Заявка не найдена');
  res.redirect('/admin/orders?deleted=1');
}

async function reviewsQueue(req, res) {
  const newIds = (await openNavSection(res, 'reviews')).map(r => r.id);
  const pending = await reviewService.listPending();
  res.render('admin/reviews', { pending, newIds });
}

async function supportList(req, res) {
  const newIds = (await openNavSection(res, 'support')).map(t => t.id);
  const threads = await supportService.listThreads();
  res.render('admin/support', { threads, newIds });
}

async function supportThread(req, res) {
  const masterId = parseInt(req.params.masterId, 10);
  const master = await masterService.getMasterById(masterId);
  if (!master) return res.status(404).send('Исполнитель не найден');
  const messages = await supportService.listForMaster(masterId, 200);
  res.render('admin/support-thread', { master, messages });
}

async function supportReply(req, res) {
  const masterId = parseInt(req.params.masterId, 10);
  const body = (req.body.body || '').trim().slice(0, 2000);
  if (body) await supportService.postModeratorReply(masterId, body);
  res.redirect(`/admin/support/${masterId}`);
}

function baseUrl(req) {
  return `${req.protocol}://${req.get('host')}`;
}

async function promoList(req, res) {
  const codes = await promoService.listCodes();
  res.render('admin/promo', { codes, error: req.query.error || null, baseUrl: baseUrl(req) });
}

async function promoCreate(req, res) {
  let code = (req.body.code || '').trim().toUpperCase();
  const amountGel = parseFloat(String(req.body.amountGel || '').replace(',', '.'));
  const maxRedemptions = req.body.maxRedemptions ? parseInt(req.body.maxRedemptions, 10) : null;
  const expiresAt = req.body.expiresAt ? new Date(req.body.expiresAt) : null;
  const label = (req.body.label || '').trim().slice(0, 120) || null;

  if (!Number.isFinite(amountGel) || amountGel <= 0) {
    return res.redirect('/admin/promo?error=invalid');
  }
  if (!code) code = await promoService.generateCode(); // пустой код → генерируем сами
  else if (!/^[A-Z0-9_-]{2,40}$/.test(code)) return res.redirect('/admin/promo?error=invalid');
  if (maxRedemptions !== null && (!Number.isFinite(maxRedemptions) || maxRedemptions < 1)) {
    return res.redirect('/admin/promo?error=invalid');
  }

  await promoService.createCode({
    code,
    amountTetri: Math.round(amountGel * 100),
    maxRedemptions,
    expiresAt: expiresAt && !isNaN(expiresAt.getTime()) ? expiresAt : null,
    label,
  });
  res.redirect('/admin/promo');
}

async function promoDetail(req, res) {
  const stats = await promoService.getCodeStats((req.params.code || '').toUpperCase());
  if (!stats) return res.status(404).send('Промокод не найден');
  res.render('admin/promo-detail', { stats, baseUrl: baseUrl(req) });
}

async function managersList(req, res) {
  const managers = await managerService.list();
  res.render('admin/managers', { managers, error: req.query.error || null });
}

async function managerCreate(req, res) {
  const name = (req.body.name || '').trim();
  const phoneRaw = (req.body.phone || '').trim();
  if (!name || !/^\+?\d{9,15}$/.test(phoneRaw.replace(/\s+/g, ''))) {
    return res.redirect('/admin/managers?error=invalid');
  }
  await managerService.create({ name, phone: phoneRaw, isModerator: req.body.isModerator === 'on' });
  res.redirect('/admin/managers');
}

async function managerUpdate(req, res) {
  const id = parseInt(req.params.id, 10);
  await managerService.update(id, {
    isModerator: req.body.isModerator === 'true',
    isActive: req.body.isActive === 'true',
    isHeadModerator: req.body.isHeadModerator === 'true',
  });
  res.redirect('/admin/managers');
}

async function managerDetail(req, res) {
  const id = parseInt(req.params.id, 10);
  const manager = await managerService.getById(id);
  if (!manager) return res.status(404).send('Менеджер не найден');
  const [stats, clientFunnel] = await Promise.all([
    managerService.getStats(id),
    managerService.getClientFunnel(id),
  ]);
  const partner = await require('../services/partner.service').getManager(id);
  const portalEvents = (await require('../config/db').query('SELECT master_id,action,body,created_at FROM manager_portal_events WHERE manager_id=$1 ORDER BY created_at DESC,id DESC LIMIT 100',[id])).rows;
  res.render('admin/manager-detail', {
    crmRequestKey: require('crypto').randomUUID(),
    portalEvents,
    partner,
    manager, stats, clientFunnel, baseUrl: baseUrl(req),
    newInviteLink: req.query.link || null,
  });
}

async function managerClientLink(req, res) {
  const id = parseInt(req.params.id, 10);
  const phone = (req.body.phone || '').replace(/\s+/g, '');
  if (!/^\+?\d{9,15}$/.test(phone)) {
    return res.redirect(`/admin/managers/${id}?error=phone`);
  }
  const item = await require('../services/crm.service').invite(id,{kind:'client',phone,requestKey:req.body.requestKey||require('crypto').randomUUID()},'admin');
  res.redirect('/admin/crm/'+item.id);
}

async function assignManager(req, res) {
  const masterId = parseInt(req.params.id, 10);
  const managerId = req.body.managerId ? parseInt(req.body.managerId, 10) : null;
  await managerService.assignProvider(masterId, managerId);
  res.redirect(`/admin/masters/${masterId}`);
}

async function promoToggle(req, res) {
  const id = parseInt(req.params.id, 10);
  await promoService.setActive(id, req.body.active === 'true');
  res.redirect('/admin/promo');
}

async function approveReview(req, res) {
  await reviewService.approve(parseInt(req.params.id, 10));
  res.redirect('/admin/reviews');
}

// Журнал согласий на SMS. Без ?phone — последние подтверждённые согласия;
// с ?phone — все события журнала по этому номеру + карточка Double Opt-In.
async function consentLog(req, res) {
  const phoneQuery = (req.query.phone || '').trim();
  const report = phoneQuery ? await consentLogService.exportForPhone(phoneQuery) : null;
  const recent = phoneQuery ? [] : await consentLogService.listRecentConsents(150);
  const leadGate = phoneQuery ? null : await require('../services/leadSmsConsent.service').summary();
  const chain = phoneQuery ? null : await require('../services/consentChain.service').status();
  const chainCheck = req.query.chain ? { ok: req.query.chain === 'ok', checked: Number(req.query.checked) || 0, problems: Number(req.query.problems) || 0, unchained: Number(req.query.unchained) || 0 } : null;
  res.render('admin/consent', { phoneQuery, report, recent, leadGate, chain, chainCheck });
}

// «Проверить сейчас»: пересчитать цепочку отпечатков журнала (consentChain.service). Только чтение.
async function verifyConsentChain(req, res) {
  const service = require('../services/consentChain.service');
  await service.extend();
  const result = await service.verify();
  if (!result.ok) console.error('[consent-chain] verify problems:', JSON.stringify(result.problems.slice(0, 10)));
  res.redirect(`/admin/consent?chain=${result.ok ? 'ok' : 'broken'}&checked=${result.checked}&problems=${result.problems.length}&unchained=${result.unchained}#journal-chain`);
}

// «Заявки только с согласием» (leadSmsConsent.service): выключенный переключатель ничего не меняет в рассылке.
async function updateLeadGate(req, res) {
  await require('../services/leadSmsConsent.service').setRequired(req.body.enabled === '1');
  res.redirect('/admin/consent#lead-gate');
}

// Прежняя выгрузка журнала файлом JSON отдавала записи как есть — с ключами ссылок из старых SMS и без кода
// из SMS. Выгрузка теперь только через /admin/evidence (цель, причина, код, запись в журнал): старый адрес ведёт туда.
async function consentExport(req, res) {
  const phoneQuery = String(req.query.phone || '').trim().slice(0, 40);
  res.redirect('/admin/evidence' + (phoneQuery ? '?q=' + encodeURIComponent(phoneQuery) : ''));
}

async function rejectReview(req, res) {
  await reviewService.reject(parseInt(req.params.id, 10));
  res.redirect('/admin/reviews');
}

// Настройки приложения: цена лида с рассылки (app_settings.lead_price_tetri) и цена
// раскрытия номера в публичном каталоге (catalog_call_price_tetri) — раньше первая была
// захардкожена в коде, второй канал монетизации вообще не существовал.
async function settingsPage(req, res) {
  const [leadPriceTetri, catalogCallPriceTetri, welcomeBonusTetri] = await Promise.all([
    settingsService.getLeadPriceTetri(),
    settingsService.getCatalogCallPriceTetri(),
    settingsService.getWelcomeBonusTetri(),
  ]);
  const paymentDetails = await topupService.getDetails();
  res.render('admin/settings', {
    paymentDetails,
    leadPriceTetri, catalogCallPriceTetri, welcomeBonusTetri,
    orderCodeAutofill: await settingsService.getOrderCodeAutofill(),
    reviewRequestSms: await settingsService.getReviewRequestSms(),
    catalogOpenContacts: await settingsService.getCatalogOpenContacts(),
    siteHost: new URL(require('../config/url').getBaseUrl()).host,
    error: req.query.error || null, saved: req.query.saved || null,
  });
}

// Номера каталога без кода из SMS (settings.service.getCatalogOpenContacts).
async function updateCatalogOpenContacts(req, res) {
  await settingsService.setCatalogOpenContacts(req.body.enabled === '1');
  res.redirect('/admin/settings?saved=open-contacts#open-contacts');
}

// Просьба об отзыве через 2 дня после обращения к компании (reviewRequest.service).
async function updateReviewRequestSms(req, res) {
  await settingsService.setReviewRequestSms(req.body.enabled === '1');
  res.redirect('/admin/settings?saved=review-request#review-request');
}

// Служебная строка «@сайт #код» в SMS с кодом заявки (settings.service.getOrderCodeAutofill).
async function updateOrderCodeAutofill(req, res) {
  await settingsService.setOrderCodeAutofill(req.body.enabled === '1');
  res.redirect('/admin/settings?saved=autofill#order-code-autofill');
}

async function updateLeadPrice(req, res) {
  const tetri = parseInt(req.body.leadPriceTetri, 10);
  if (!Number.isInteger(tetri) || tetri <= 0 || tetri > 10000) {
    return res.redirect('/admin/settings?error=invalid_lead');
  }
  await settingsService.setLeadPriceTetri(tetri);
  res.redirect('/admin/settings?saved=lead');
}

async function updateCatalogCallPrice(req, res) {
  const tetri = parseInt(req.body.catalogCallPriceTetri, 10);
  if (!Number.isInteger(tetri) || tetri <= 0 || tetri > 10000) {
    return res.redirect('/admin/settings?error=invalid_catalog');
  }
  await settingsService.setCatalogCallPriceTetri(tetri);
  res.redirect('/admin/settings?saved=catalog');
}

async function receiptsWithPurpose(topups = null) {
  const list = topups || await receiptService.list();
  return list.map(t => ({ ...t, purposeText: topupService.purpose(t) }));
}
async function receiptsList(req, res) {
  const q = String(req.query.q || '').trim().slice(0, 100);
  // Поиск показывает часть списка — новое при нём просмотренным не считаем.
  const newIds = q ? [] : (await openNavSection(res, 'receipts')).map(t => t.id);
  let receipts = await receiptsWithPurpose();
  if (q) {
    const needle = q.toLowerCase();
    receipts = receipts.filter(t => [t.reference, t.name, t.phone].some(v => String(v || '').toLowerCase().includes(needle)));
  }
  res.render('admin/receipts', { receipts, error: null, q, statementSummary: null, unmatchedCredits: [], newIds });
}
async function importStatement(req, res) {
  try {
    if (!req.file) throw new Error('Прикрепите файл выписки (.xlsx)');
    const credits = await bankStatementService.parseCredits(req.file.buffer);
    const processedDocNumbers = await bankStatementService.getProcessedDocNumbers(credits.map(c => c.docNumber));
    const { topups, matched, totalCredits, skipped, unmatched } = bankStatementService.matchCredits(await receiptService.list(), credits, processedDocNumbers);
    // Surface matches first — that's the whole point of uploading the statement.
    topups.sort((a, b) => (b.statementMatch ? 1 : 0) - (a.statementMatch ? 1 : 0));
    res.render('admin/receipts', { receipts: await receiptsWithPurpose(topups), error: null, q: '', statementSummary: { matched, totalCredits, skipped, unmatched: unmatched.length }, unmatchedCredits: unmatched });
  } catch (error) {
    res.status(400).render('admin/receipts', { receipts: await receiptsWithPurpose(), error: error.message, q: '', statementSummary: null, unmatchedCredits: [] });
  }
}
async function assignStatementCredit(req, res) {
  try {
    const topupId = Number(req.body.topupId);
    if (!topupId) throw new Error('Выберите счёт для привязки платежа');
    const amountTetri = Number(req.body.amountTetri);
    const date = String(req.body.date || '').trim().slice(0, 40);
    const comment = String(req.body.comment || '').trim().slice(0, 300);
    const docNumber = String(req.body.docNumber || '').trim().slice(0, 50) || null;
    const note = `Вручную привязано из выписки${date ? ' (' + date + ')' : ''}: ${comment}`.trim();
    await receiptService.confirmPayment(topupId, amountTetri, note);
    await bankStatementService.recordProcessed({ docNumber, amountTetri, date, comment, topupId });
    res.redirect('/admin/receipts');
  } catch (error) {
    res.status(400).render('admin/receipts', { receipts: await receiptsWithPurpose(), error: error.message, q: '', statementSummary: null, unmatchedCredits: [] });
  }
}
async function dismissStatementCredit(req, res) {
  try {
    const docNumber = String(req.body.docNumber || '').trim().slice(0, 50);
    if (!docNumber) throw new Error('У этой строки нет номера документа — пропустить вручную нельзя, обратитесь к разработчику');
    const amountTetri = Number(req.body.amountTetri);
    const date = String(req.body.date || '').trim().slice(0, 40);
    const comment = String(req.body.comment || '').trim().slice(0, 300);
    await bankStatementService.recordProcessed({ docNumber, amountTetri, date, comment, topupId: null });
    res.redirect('/admin/receipts');
  } catch (error) {
    res.status(400).render('admin/receipts', { receipts: await receiptsWithPurpose(), error: error.message, q: '', statementSummary: null, unmatchedCredits: [] });
  }
}
async function receiptReview(req, res) {
  try {
    await receiptService.review(Number(req.params.id), req.body.status, String(req.body.note || '').trim().slice(0, 500));
    res.redirect('/admin/receipts');
  } catch (error) {
    res.status(400).render('admin/receipts', { receipts: await receiptsWithPurpose(), error: error.message });
  }
}
async function confirmTopup(req, res) {
  try {
    const amountGel = parseFloat(String(req.body.amountGel || '').replace(',', '.'));
    if (!Number.isFinite(amountGel) || amountGel <= 0 || amountGel > 1000) throw new Error('Укажите сумму от 0 до 1000 ₾');
    const amountTetri = Math.round(amountGel * 100);
    await receiptService.confirmPayment(Number(req.params.id), amountTetri, req.body.note);
    // Present only when this confirm came from a statement auto-match — records it so a
    // re-uploaded, overlapping statement doesn't offer the same payment again.
    const docNumber = String(req.body.docNumber || '').trim().slice(0, 50) || null;
    if (docNumber) await bankStatementService.recordProcessed({ docNumber, amountTetri, date: req.body.statementDate, comment: req.body.statementComment, topupId: Number(req.params.id) });
    res.redirect('/admin/receipts');
  } catch (error) {
    res.status(400).render('admin/receipts', { receipts: await receiptsWithPurpose(), error: error.message });
  }
}
async function cancelTopup(req, res) {
  try {
    await receiptService.cancel(Number(req.params.id), req.body.note);
    res.redirect('/admin/receipts');
  } catch (error) {
    res.status(400).render('admin/receipts', { receipts: await receiptsWithPurpose(), error: error.message });
  }
}
async function saveOrderNeeds(req,res) {
  const token=req.params.token;
  try {
    await require('../services/orderNeeds.service').save(token,req.body.needs,req.body.transportSize,req.body.needAttributes,req.body.cityId);
    res.redirect('/admin/orders/'+encodeURIComponent(token));
  } catch(e) {res.redirect('/admin/orders/'+encodeURIComponent(token)+'?dispatchError='+encodeURIComponent(e.message));}
}
async function retryDispatch(req,res) {
  try {
    await require('../services/dispatch.service').retry(req.params.token,req.body.runId,'admin');
    res.redirect('/admin/orders/'+encodeURIComponent(req.params.token)+'#dispatch-results');
  } catch(e) {res.redirect('/admin/orders/'+encodeURIComponent(req.params.token)+'?dispatchError='+encodeURIComponent(e.message)+'#dispatch-results');}
}

async function dispatchPreview(req,res) {
  let plan=null, error=null;
  try { plan=await dispatchService.preview(req.params.token, req.query.category, req.query.size || '', req.query.language || ''); } catch(err) { error=err.message; }
  res.status(error ? 400 : 200).render('admin/dispatch',{token:req.params.token,plan,error,result:null,groups:await require('../services/category.service').groups(),speakLabels:require('../config/spokenLanguages').speakLabels,emptyReason:dispatchService.emptyReason});
}
async function dispatchOrder(req,res) {
  let result=null,error=null;
  try { result=await dispatchService.dispatch(req.params.token,req.body.category,req.body.size || '',{price:req.body.price,count:req.body.count,revision:req.body.revision},req.body.language || '',{actor:'admin'}); } catch(err) { error=err.message; }
  res.status(error ? 409 : 200).render('admin/dispatch',{token:req.params.token,plan:null,error,result,groups:await require('../services/category.service').groups(),speakLabels:require('../config/spokenLanguages').speakLabels,emptyReason:dispatchService.emptyReason});
}
async function updateWelcomeBonus(req, res) {
  const raw = String(req.body.welcomeBonusGel || '').trim();
  const tetri = Math.round(Number(raw) * 100);
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw) || !Number.isSafeInteger(tetri) || tetri < 0 || tetri > 100000) {
    return res.redirect('/admin/settings?error=invalid_welcome');
  }
  await settingsService.setWelcomeBonusTetri(tetri);
  res.redirect('/admin/settings?saved=welcome');
}
async function updatePaymentDetails(req,res) {
  try { await topupService.saveDetails(req.body); } catch(error) { return res.redirect('/admin/settings?error=payment'); }
  res.redirect('/admin/settings?saved=payment');
}

// Оферта/Политика — редактируются как plain text (legalTextFormat.js), хранятся в
// app_settings через legalContent.service.js. Версия документа поднимается автоматически
// на каждое сохранение — см. legalContent.service.js bumpVersion().
async function legalPage(req, res) {
  const [terms, privacy] = await Promise.all([legalContentService.getTerms(), legalContentService.getPrivacy()]);
  const toText = (doc) => ({ ka: renderDocBody(doc.body.ka), ru: renderDocBody(doc.body.ru), en: renderDocBody(doc.body.en) });
  res.render('admin/legal', {
    terms, privacy,
    termsText: toText(terms), privacyText: toText(privacy),
    errorDoc: req.query.doc || null, error: req.query.error || null, saved: req.query.saved || null,
  });
}
async function updateLegalTerms(req, res) {
  try {
    await legalContentService.saveTerms({ ka: req.body.ka, ru: req.body.ru, en: req.body.en });
  } catch (error) {
    return res.redirect('/admin/legal?doc=terms&error=' + encodeURIComponent(error.message));
  }
  res.redirect('/admin/legal?saved=terms');
}
async function updateLegalPrivacy(req, res) {
  try {
    await legalContentService.savePrivacy({ ka: req.body.ka, ru: req.body.ru, en: req.body.en });
  } catch (error) {
    return res.redirect('/admin/legal?doc=privacy&error=' + encodeURIComponent(error.message));
  }
  res.redirect('/admin/legal?saved=privacy');
}

module.exports = {
  updateMasterMessengers,
  updateMasterDisplayName,
  updatePaymentDetails,
  updateWelcomeBonus,
  updateOrderCodeAutofill,
  updateReviewRequestSms,
  updateCatalogOpenContacts,
  saveOrderNeeds,
  retryDispatch,
  dispatchPreview, dispatchOrder,
  receiptsList, receiptReview, confirmTopup, cancelTopup, importStatement, assignStatementCredit, dismissStatementCredit,
  showLogin,
  login,
  verify2fa,
  resend2fa,
  logout,
  overview,
  mastersList,
  masterDetail,
  setMasterPaidMode,
  setMasterLeadSubscription,
  updateMaster,
  approveMaster,
  unapproveMaster,
  banMaster,
  addMasterNote,
  setMasterFollowup,
  unbanMaster,
  deleteMaster,
  correctBalance,
  ordersList,
  orderDetail,
  orderPreview,
  orderSend,
  orderNewcomers,
  orderText,
  orderNote,
  orderBrief,
  orderVehicleHint,
  orderToolsHint,
  orderRetry,
  closeOrder,
  closeOrderCategory,
  deleteOrder,
  requestOrderRevision,
  reviewsQueue,
  approveReview,
  rejectReview,
  consentLog,
  consentExport,
  updateLeadGate,
  verifyConsentChain,
  supportList,
  supportThread,
  supportReply,
  promoList,
  promoCreate,
  promoDetail,
  promoToggle,
  managersList,
  managerCreate,
  managerUpdate,
  managerDetail,
  managerClientLink,
  assignManager,
  settingsPage,
  updateLeadPrice,
  updateCatalogCallPrice,
  legalPage,
  updateLegalTerms,
  updateLegalPrivacy,
};
