const serviceMessage = require('../config/service-message-copy');
const { requestMeta } = require('../config/requestMeta');
const orderService = require('../services/order.service');
const otpService = require('../services/otp.service');
const telegramService = require('../services/telegram.service');
const masterService = require('../services/master.service');
const reviewService = require('../services/review.service');
const smsService = require('../services/sms.service');
const promoService = require('../services/promo.service');
const supportService = require('../services/support.service');
const managerService = require('../services/manager.service');
const settingsService = require('../services/settings.service');
const translationService = require('../services/translation.service');
const catalogSession = require('../services/catalogSession.service');
const masterSession = require('../services/masterSession.service');
const orderContact = require('../services/orderContact.service');
const leadLink = require('../services/leadLink.service');
const redis = require('../config/redis');
const { clientStrings, translate } = require('../config/i18n');
const { toE164 } = require('../config/phone');
const { getBaseUrl } = require('../config/url');
const requestLanguage = require('../config/requestLanguage');
const vehicleHint = require('../config/vehicleHint');
const toolsHint = require('../config/toolsHint');
const { parseDispatchLanguage } = require('../config/spokenLanguages');

// Заготовка сообщения для WhatsApp-кнопки исполнителя: приветствие на языке заказчика
// (он сам писал заявку) + текст заявки в оригинале. Уходит в wa.me/<номер>?text=...
// Карточка «Кратко» для страницы заявки: по языкам, и только если менеджер разрешил показ исполнителям.
function briefCardFor(order) {
  const briefs = require('../services/orderBrief.service'), brief = briefs.read(order);
  return brief?.shared ? Object.fromEntries(['ka', 'ru', 'en'].map((lang) => [lang, briefs.lines(brief, lang)])) : null;
}

// Город заявки для подсказок исполнителю. Заявка без города — прежняя тбилисская, как и в подборе.
const citySlugOf = async (order) => (order.city_id ? (await masterService.getWorkCities()).find((item) => item.id === order.city_id)?.slug : 'tbilisi');

// Подсказка грузчику о машине (config/vehicleHint.js). Город заявки читается, только когда она нужна.
async function vehicleHintFor(order, closedCategories, matched, master, lang) {
  const open = (order.target_categories || []).filter((category) => !closedCategories.includes(category));
  const wanted = vehicleHint.flagged(order);
  const ownsVehicle = wanted && master ? (await require('../services/serviceMatching.service').servicesFor(master)).some((service) => service.service_type === 'van') : false;
  if (!vehicleHint.needed(open, matched, wanted, ownsVehicle)) return null;
  return vehicleHint.available(await citySlugOf(order)) ? { url: vehicleHint.guideUrl(lang) } : null;
}

// Подсказка о прокате инструмента (config/toolsHint.js) исполнителю услуги, у которой стоит отметка менеджера.
async function toolsHintFor(order, matched) {
  if (!toolsHint.needed(order, matched)) return null;
  return toolsHint.available(await citySlugOf(order)) ? { url: toolsHint.catalogUrl } : null;
}

function buildWhatsappText(order) {
  const lang = requestLanguage.ofOrder(order) || 'ru';
  return translate(lang)('order_wa_template').replace('{text}', order.description || '');
}

// Сколько прошло с момента создания заявки, для плашки на странице заявки:
// «создана N назад» всем + для исполнителя на его личной ссылке — подсказка,
// быстро или поздно он открыл лид (см. tasks.md, запрос владельца 2026-09-15).
function minutesSince(date) {
  return Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 60000));
}

// Подписи категорий для страницы заявки, когда категорий больше одной и нужно
// показать клиенту, что именно закрывать (см. order.ejs) — {slug: label}. Только
// активные категории попадают в configForView; для неактивной (админ выключил
// категорию, пока заявка ещё висит) view сам подставит голый slug.
async function categoryLabelMap(lang) {
  return require('../services/category.service').labelMap(lang);
}

const TOPUP_REGEX = /^\/topup\s+(\+?\d{9,15})\s+([\d.]+)$/;
// /promo КОД 5 [100] [метка]  — код, сумма GEL, необяз. лимит, необяз. метка (агент/канал)
const PROMO_REGEX = /^\/promo\s+(\S+)\s+([\d.]+)(?:\s+(\d+))?(?:\s+(.+))?$/;
const INVITE_HELP =
  'Формат: /invite 5 Имя\n5 — бонус в GEL, «Имя» (необязательно) — кому ссылка (видно в дашборде).\nКод создастся сам, ссылка одноразовая.';
const REF_MAX_GEL = 20; // потолок бонуса, который менеджер ставит сам в /ref
const SUPPORT_HEADER_REGEX = /^💬 #(\d+) /;
const ADMIN_FLOW_TTL_SECONDS = 300;

const { isGeorgianPhone, georgianPhoneError } = require('../config/phone');
const COOKIE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
// transport/movers/junk/flatbed — старые; tow/bucket_lift — спецтехника (у мастеров
// masters.category = сам тип, см. serviceTypes.legacyColumnsFor). Кнопки — telegram.service.
const ALLOWED_CATEGORIES = new Set(['transport', 'movers', 'junk', 'flatbed', 'tow', 'bucket_lift']);
const ALLOWED_SIZES = new Set(require('../config/serviceTypes').VAN_SIZE_ORDER);
const MY_ORDERS_COOKIE = 'my_orders';
const MY_ORDERS_MAX = 20;

function ownerCookieName(token) {
  return `order_${token}`;
}

// Язык страницы заказчика — тот, на котором был сайт при оформлении заявки (записан при
// подтверждении SMS). Общая кука `lang` для этого не годится: её ставит любая открытая страница
// сайта, и ссылка из SMS открывалась на языке последней такой страницы или по-грузински.
// Флажок в шапке — явный выбор: он запоминается для этой заявки и дальше главнее.
const PAGE_LANGS = ['ka', 'ru', 'en'];
const LANG_COOKIE_OPTS = { maxAge: 365 * 24 * 60 * 60 * 1000, sameSite: 'lax' };
const ownerLangCookie = token => `olang_${token}`;
async function ownerLanguage(req, order) {
  const chosen = req.cookies[ownerLangCookie(order.token)];
  if (PAGE_LANGS.includes(chosen)) return chosen;
  return orderService.getCustomerLanguage(order, PAGE_LANGS.includes(order.source_lang) ? order.source_lang : req.lang);
}
function chooseOwnerLanguage(req, res, order, page) {
  if (!PAGE_LANGS.includes(req.query.lang)) return false;
  res.cookie(ownerLangCookie(order.token), req.query.lang, LANG_COOKIE_OPTS);
  res.cookie('lang', req.query.lang, LANG_COOKIE_OPTS);
  res.redirect(page);
  return true;
}

function readMyOrderTokens(req) {
  try {
    const raw = req.cookies[MY_ORDERS_COOKIE];
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function rememberOrderToken(req, res, token) {
  const tokens = [token, ...readMyOrderTokens(req).filter((t) => t !== token)].slice(0, MY_ORDERS_MAX);
  res.cookie(MY_ORDERS_COOKIE, JSON.stringify(tokens), {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: COOKIE_MAX_AGE_MS,
  });
}

async function create(req, res) {
  const { token } = req.body;
  const phone = (typeof req.body.phone === 'string' ? req.body.phone : '').replace(/\s+/g, '');

  if (!phone || !isGeorgianPhone(phone)) {
    return res.status(400).json({ success: false, message: georgianPhoneError(req.lang) });
  }
  if (!token) {
    return res.status(400).json({ success: false, message: 'Order token is required' });
  }

  const verified = await otpService.getConsentGrant(phone, 'order', req.body.challengeId);
  if (!verified) {
    return res.status(400).json({ success: false, message: serviceMessage('unverified', req.lang) });
  }

  const order = await orderService.activateOrder(token, phone, verified, requestMeta(req), req.files);
  if (!order) {
    return res.status(404).json({ success: false, message: serviceMessage('orderNotFound', req.lang) });
  }
  await otpService.clearConsentGrant(phone, 'order', req.body.challengeId);
  require('../services/liveFeed.service').fromRequest(req, async () => '📝 <b>Оставил заявку №' + order.id + '</b> (на проверке)', { loud: true, count: { order: true } });

  res.cookie(ownerCookieName(order.token), order.owner_token, {
    secure: req.secure,
    httpOnly: true,
    sameSite: 'lax',
    maxAge: COOKIE_MAX_AGE_MS,
  });
  rememberOrderToken(req, res, order.token);
  // Телефон только что подтверждён по SMS ради заявки — этого достаточно и для
  // платного показа номера в каталоге: не гоняем клиента через SMS повторно.
  await catalogSession.issue(res, toE164(phone));

  announceConfirmed(order);

  return res.json({
    success: true,
    token: order.token,
    id: order.id,
    ownerLink: `/o/${order.owner_token}`,
  });
}

// Заявка подтверждена кодом — с формы на сайте или через API для ИИ-ассистентов (rfq.controller).
// Всё в фоне, ответ заказчику не ждёт.
function announceConfirmed(order) {
  // Ссылка на заявку — отдельной SMS и только теперь, когда телефон подтверждён: по ней заказчик
  // вернётся посмотреть статус и закрыть заявку. В SMS с кодом её нет намеренно (см.
  // service-message-copy.js). Сбой отправки заявку не трогает: страница заявки уже открывается сама.
  Promise.resolve()
    .then(() => smsService.sendOrderNotification(order.phone,
      serviceMessage.sms('orderLink', { id: order.id, link: `${getBaseUrl()}/o/${order.owner_token}` }),
      { orderId: order.id, kind: 'transactional' }))
    .catch((err) => console.error('Order link SMS failed:', err.message));

  // Перевод текста заявки + уведомление модератора — в фоне, ответ клиенту не ждёт.
  // Перевод с общим таймаутом 7с; сбой/таймаут → заявка и рассылка идут с оригиналом.
  // Модератору сообщение уходит уже с переводом (если успел).
  (async () => {
    let enriched = order;
    try {
      const tr = await Promise.race([
        translationService.translateOrder(order.description),
        new Promise((resolve) => setTimeout(() => resolve(null), 7000)),
      ]);
      if (tr) {
        await orderService.saveTranslations(order.id, tr.sourceLang, tr.translations);
        enriched = { ...order, source_lang: tr.sourceLang, description_translations: tr.translations };
      }
    } catch (err) {
      console.error('translateOrder failed:', err.message);
    }
    try {
      const messageId = await telegramService.notifyModerator(enriched);
      if (messageId) await orderService.setModerationMessageId(order.id, messageId);
    } catch (err) {
      console.error('Failed to notify moderator:', err.message);
    }
    // Карточка «Кратко» для менеджера — после уведомления, чтобы его не задерживать. Не бросает.
    await require('../services/orderBrief.service').refresh(order.id);
  })();
}

function adminFlowKey(chatId) {
  return `admin_flow:${chatId}`;
}

async function getAdminFlow(chatId) {
  const raw = await redis.get(adminFlowKey(chatId));
  return raw ? JSON.parse(raw) : null;
}

async function setAdminFlow(chatId, state) {
  await redis.set(adminFlowKey(chatId), JSON.stringify(state), 'EX', ADMIN_FLOW_TTL_SECONDS);
}

async function clearAdminFlow(chatId) {
  await redis.del(adminFlowKey(chatId));
}

async function applyTopUp(phone, amountGel) {
  const amountTetri = Math.round(amountGel * 100);
  const master = await masterService.topUpBalance(phone, amountTetri);
  if (!master) {
    await telegramService.sendMessageToModerator(`Исполнитель с номером ${phone} не найден`);
    return;
  }
  await telegramService.sendMessageToModerator(
    `💰 Баланс пополнен: ${master.name} (${master.phone}) +${amountGel} GEL → баланс ${(master.balance_tetri / 100).toFixed(2)} GEL`
  );
}

async function formatMasterInfo(master) {
  const category = (await require('../services/category.service').get(master.category))?.name_ru || master.category || 'Не назначена';
  const status = master.is_active ? '✅ активен' : '⏳ на модерации';
  return [
    `👤 ${master.name} (${master.phone})`,
    `Категория: ${category}${master.vehicle_type ? ' — ' + master.vehicle_type : ''}`,
    `Статус: ${status}`,
    `Баланс: ${(master.balance_tetri / 100).toFixed(2)} GEL`,
  ].join('\n');
}

// Ответ модератора исполнителю в поддержку из бота — native-reply или кнопка «Ответить».
async function deliverSupportReply(chatId, masterId, body) {
  const master = await supportService.postModeratorReply(masterId, body);
  await telegramService.sendToChat(
    chatId,
    master ? `✅ Ответ отправлен: ${master.name} (#${masterId})` : `Исполнитель #${masterId} не найден`
  );
}

// Ответ модератора компании из каталога — свайпом на сообщении о ней или после кнопки «✍️ Ответить»: текст, фото, голосовое.
async function deliverOwnerReply(chatId, ownerId, message) {
  const result = ownerId ? await require('../services/ownerBot.service').reply(ownerId, message) : null;
  await telegramService.sendToChat(chatId, !result ? 'Не отправлено: у этой компании нет чата с ботом — позвоните им.'
    : result.sent ? `✅ Отправлено: ${result.company}` : `⚠️ Не доставлено: ${result.company}. Возможно, они остановили бота — позвоните.`);
}

async function handleAdminFlowStep(chatId, flow, rawText, message) {
  if (flow.action === 'owner_reply') {
    await clearAdminFlow(chatId);
    await deliverOwnerReply(chatId, flow.ownerId, message);
    return;
  }
  if (flow.action === 'support_reply') {
    await clearAdminFlow(chatId);
    await deliverSupportReply(chatId, flow.masterId, rawText);
    return;
  }

  if (flow.step === 'phone') {
    const phoneDigits = rawText.replace(/\s+/g, '');
    if (!isGeorgianPhone(phoneDigits)) {
      await telegramService.askModerator(chatId, 'Это не похоже на номер телефона. Введите номер телефона исполнителя:');
      return;
    }
    const phone = toE164(phoneDigits);

    if (flow.action === 'balance') {
      await clearAdminFlow(chatId);
      const master = await masterService.getMasterByPhone(phone);
      await telegramService.sendToChat(chatId, master ? await formatMasterInfo(master) : `Исполнитель с номером ${phone} не найден`);
      return;
    }

    await setAdminFlow(chatId, { action: 'topup', step: 'amount', phone });
    await telegramService.askModerator(chatId, 'Введите сумму пополнения в GEL (например 10):');
    return;
  }

  if (flow.step === 'amount') {
    const amountGel = parseFloat(rawText.replace(',', '.'));
    if (!Number.isFinite(amountGel) || amountGel <= 0) {
      await telegramService.askModerator(chatId, 'Некорректная сумма. Введите сумму пополнения в GEL:');
      return;
    }
    await clearAdminFlow(chatId);
    await applyTopUp(flow.phone, amountGel);
  }
}

async function handleModeratorMessage(message) {
  // Доступ уже проверен в telegramWebhook (env-модератор или менеджер с is_moderator).
  const chatId = String((message.chat || {}).id);
  const text = (message.text || '').trim();

  // Native-reply на вопрос в поддержку («💬 #<id> …») — самый естественный жест.
  const repliedText = message.reply_to_message && message.reply_to_message.text;
  const supportMatch = repliedText && repliedText.match(SUPPORT_HEADER_REGEX);
  if (supportMatch && text) {
    await clearAdminFlow(chatId);
    await deliverSupportReply(chatId, parseInt(supportMatch[1], 10), text);
    return;
  }

  // Свайп «Ответить» на любом сообщении о компании из каталога.
  const ownerId = require('../services/ownerBot.service').ownerIdFromReply(message.reply_to_message);
  if (ownerId !== null && !text.startsWith('/')) {
    await clearAdminFlow(chatId);
    await deliverOwnerReply(chatId, ownerId, message);
    return;
  }

  if (text === '/start' || text === '/menu') {
    await clearAdminFlow(chatId);
    await telegramService.sendToChat(
      chatId,
      'Меню модератора 👇\n\n' +
        '/invite 5 Имя — ссылка для регистрации с бонусом\n' +
        '/promo КОД 5 100 — код-кампания\n' +
        '/support — открытые вопросы\n' +
        '/topup +995… 10 — пополнить баланс\n' +
        '/id — узнать ID чата\n\n' +
        '(/ref и /mystats — для менеджеров: заведите себя в /admin/managers)'
    );
    return;
  }

  // /ref и /mystats долетают сюда только от env-модератора (у менеджера их
  // перехватывает webhook раньше). Подсказываем правильную команду.
  if (text === '/mystats' || text === '/ref' || text.startsWith('/ref ')) {
    await telegramService.sendToChat(chatId, 'Это команды менеджера. Ваша ссылка без привязки: /invite 5 Имя');
    return;
  }

  if (text === '/support') {
    await clearAdminFlow(chatId);
    const open = await supportService.openThreads();
    if (!open.length) {
      await telegramService.sendToChat(chatId, 'Открытых вопросов нет ✅');
      return;
    }
    const lines = open.map((t) => {
      const mins = Math.round((Date.now() - new Date(t.created_at).getTime()) / 60000);
      const ago = mins < 60 ? `${mins} мин` : `${Math.round(mins / 60)} ч`;
      return `#${t.master_id} ${t.name} — ${ago} назад:\n«${(t.body || '').slice(0, 80)}»`;
    });
    await telegramService.sendToChat(chatId, `Открытые вопросы (${open.length}):\n\n${lines.join('\n\n')}`);
    return;
  }

  const promoMatch = PROMO_REGEX.exec(text);
  if (promoMatch) {
    await clearAdminFlow(chatId);
    const code = promoMatch[1].toUpperCase();
    const amountGel = parseFloat(promoMatch[2].replace(',', '.'));
    const maxRedemptions = promoMatch[3] ? parseInt(promoMatch[3], 10) : null;
    const label = (promoMatch[4] || '').trim().slice(0, 120) || null;
    if (!Number.isFinite(amountGel) || amountGel <= 0) {
      await telegramService.sendToChat(chatId, 'Некорректная сумма. Пример: /promo START5 5 100 Агент Гиорги');
      return;
    }
    const saved = await promoService.createCode({
      code,
      amountTetri: Math.round(amountGel * 100),
      maxRedemptions,
      label,
    });
    await telegramService.sendToChat(chatId,
      `🎟 Промокод ${saved.code}: ${(saved.amount_tetri / 100).toFixed(2)} GEL за регистрацию` +
        `${saved.max_redemptions ? `, лимит ${saved.max_redemptions}` : ', без лимита'}` +
        `${saved.label ? `\nМетка: ${saved.label}` : ''}` +
        `\nСсылка: ${getBaseUrl()}/join?promo=${saved.code}`
    );
    return;
  }

  if (text === '/invite' || text.startsWith('/invite ')) {
    await clearAdminFlow(chatId);
    const rest = text.slice('/invite'.length).trim();
    const m = rest.match(/^([\d.,]+)(?:\s+(.+))?$/);
    const amountGel = m ? parseFloat(m[1].replace(',', '.')) : NaN;
    if (!Number.isFinite(amountGel) || amountGel <= 0) {
      await telegramService.sendToChat(chatId, INVITE_HELP);
      return;
    }
    const label = (m[2] || '').trim().slice(0, 120) || null;
    const saved = await promoService.createCode({
      code: await promoService.generateCode(),
      amountTetri: Math.round(amountGel * 100),
      maxRedemptions: 1,
      label,
    });
    await telegramService.sendToChat(chatId,
      `🎟 Ссылка для регистрации${saved.label ? ` — ${saved.label}` : ''}:\n` +
        `${getBaseUrl()}/join?promo=${saved.code}\n\n` +
        `+${amountGel.toFixed(2)} GEL на баланс, одноразовая.`
    );
    return;
  }

  if (text === '/promo') {
    await clearAdminFlow(chatId);
    const codes = (await promoService.listCodes()).filter((c) => c.is_active);
    if (!codes.length) {
      await telegramService.sendToChat(chatId, 'Активных промокодов нет.\nЛичная ссылка: /invite 5 Имя\nКампания: /promo КОД 5 100');
      return;
    }
    const lines = codes.map((c) => {
      const limit = c.max_redemptions ? `${c.redeemed_count}/${c.max_redemptions}` : `${c.redeemed_count}/∞`;
      return `${c.code} — ${(c.amount_tetri / 100).toFixed(2)} GEL · использован ${limit}`;
    });
    await telegramService.sendToChat(chatId, `Промокоды:\n\n${lines.join('\n')}`);
    return;
  }

  if (text === '💰 Пополнить баланс') {
    await setAdminFlow(chatId, { action: 'topup', step: 'phone' });
    await telegramService.askModerator(chatId, 'Введите номер телефона исполнителя:');
    return;
  }

  if (text === '🔍 Проверить баланс') {
    await setAdminFlow(chatId, { action: 'balance', step: 'phone' });
    await telegramService.askModerator(chatId, 'Введите номер телефона исполнителя:');
    return;
  }

  // Фото или голосовое понимает только ответ компании; остальные шаги ждут текст.
  const flow = await getAdminFlow(chatId);
  if (flow && (text || flow.action === 'owner_reply')) {
    await handleAdminFlowStep(chatId, flow, text, message);
    return;
  }

  const match = TOPUP_REGEX.exec(text);
  if (match) {
    await applyTopUp(toE164(match[1]), parseFloat(match[2]));
    return;
  }

  // Молча ронять нельзя: модератор думает, что написал компании. В группах бот молчит.
  const content = text || message.photo || message.voice || message.document || message.video || message.video_note || message.audio;
  if (content && message.chat.type === 'private') {
    await telegramService.sendToChat(chatId, 'Это никому не отправлено. Чтобы написать компании, смахните её сообщение («Ответить») или нажмите под ним «✍️ Ответить».');
  }
}

async function handleMasterApproval(callback) {
  const masterId = parseInt(callback.data.split(':')[1], 10);
  const master = await masterService.approveMaster(masterId);

  if (!master) {
    await telegramService.answerCallback(callback.id, 'Сначала назначьте категорию и характеристики в админке. Профиль должен быть без блокировки.');
    return;
  }

  const audit = require('../services/masterAudit.service');
  await audit.record(masterId, { ...(await audit.telegramActor(callback.from)), action: 'approve', body: 'Одобрен кнопкой в Telegram' });
  await telegramService.answerCallback(callback.id, 'Одобрено');
  await telegramService.confirmMasterApproved(callback.message.chat.id, callback.message.message_id, master);
}

// === Исполнитель в боте: привязка Telegram-чата + кнопки на лиде ===

const TG_LINK_OK = (master) => serviceMessage('telegramConnected', master.language);

async function handleMasterStart(message) {
  const payload = (message.text || '').trim().split(/\s+/)[1];
  if (payload) {
    const master = await masterService.linkTelegram({ masterToken: payload, telegramId: message.from.id });
    if (master) {
      await telegramService.sendToChat(message.chat.id, TG_LINK_OK(master), { remove_keyboard: true });
      return;
    }
  }
  // Before a profile is linked, the Telegram app language is the only language signal we have.
  const language = serviceMessage.telegramLanguage(message.from);
  await telegramService.sendToChat(message.chat.id, serviceMessage('tgLinkPrompt', language),
    telegramService.contactKeyboard(serviceMessage('tgContactButton', language)));
}

async function handleContactShared(message) {
  const contact = message.contact || {};
  // request_contact гарантирует, что это собственный номер отправителя (user_id === from.id);
  // пересланный чужой контакт отсекаем.
  if (!contact.phone_number || contact.user_id !== message.from.id) {
    const language = serviceMessage.telegramLanguage(message.from);
    await telegramService.sendToChat(message.chat.id,
      serviceMessage('tgOwnNumber', language, { button: serviceMessage('tgContactButton', language) }));
    return;
  }
  const phone = toE164(contact.phone_number);

  // Сначала — менеджер (админ завёл по этому номеру в /admin/managers).
  const manager = await managerService.getByPhone(phone);
  if (manager) {
    const linked = await managerService.linkTelegram(manager.id, message.from.id);
    const lines = [`✅ Готово, ${linked.name}! Вы менеджер xtender.`, ''];
    lines.push(
      '/link — ваши ссылки для регистрации исполнителя (на 3 языках)',
      '/ref 5 Имя — одноразовая ссылка регистрации с бонусом (5 GEL)',
      '/link +995… — ссылка для заказчика (телефон позвонившего клиента)',
      '/mystats — ваша статистика и воронка'
    );
    if (linked.is_moderator) lines.push('', 'Вы также модератор — заявки на модерацию будут приходить сюда.');
    await telegramService.sendToChat(message.chat.id, lines.join('\n'), { remove_keyboard: true });
    return;
  }

  // Владелец карточки компании из каталога.
  if (await require('../services/ownerBot.service').onContact(message, phone)) return;

  // Иначе — исполнитель.
  const master = await masterService.linkTelegram({ phone, telegramId: message.from.id });
  if (master) {
    await telegramService.sendToChat(message.chat.id, TG_LINK_OK(master), { remove_keyboard: true });
  } else {
    const language = serviceMessage.telegramLanguage(message.from);
    const joinPath = language === 'ka' ? '/join?lang=ka' : `/${language}/join`;
    await telegramService.sendToChat(
      message.chat.id,
      serviceMessage('tgNotRegistered', language, { link: `${getBaseUrl()}${joinPath}` }),
      { remove_keyboard: true }
    );
  }
}

// Команды менеджера (в т.ч. модератора): /ref, /mystats.
async function handleManagerCommand(message, manager) {
  const chatId = String(message.chat.id);
  const text = (message.text || '').trim();

  if (text === '/mystats') {
    const s = await managerService.getStats(manager.id);
    const f = await managerService.getClientFunnel(manager.id);
    await telegramService.sendToChat(
      chatId,
      `Ваши исполнители: ${s.total}\nАктивных: ${s.active}\nВыдано бонусов: ${(s.bonusPaidTetri / 100).toFixed(2)} ₾\n\n` +
        `Клиентские ссылки: ${f.linksSent}\nОткрыли: ${f.linksOpened}\nЗаявок: ${f.ordersCreated}\n` +
        `Разослано: ${f.ordersDispatched}\nСвязались: ${f.ordersContacted}\nЗакрыто: ${f.ordersClosed}`
    );
    return;
  }

  if (text === '/link' || text.startsWith('/link ')) {
    const raw = text.slice('/link'.length).trim().replace(/\s+/g, '');
    // Голое /link (без номера) раньше просто показывало формат и ничего не делало —
    // используем это под постоянную реферальную ссылку регистрации исполнителя на
    // 3 языках (та же ссылка, что в /admin/managers/:id и веб-кабинете менеджера, см.
    // partner.service.createLink — создаёт токен при первом обращении, если ещё нет).
    // /link +995... (с номером) — прежнее поведение, ссылка для заказчика, не тронуто.
    if (!raw) {
      const token = await require('../services/partner.service').createLink(manager.id);
      const base = manager.id.toString(36) + '-' + token.slice(0, 8);
      const variants = [['ka', '🇬🇪 Грузинский'], ['ru', '🇷🇺 Русский'], ['en', '🇬🇧 English']]
        .map(([code, label]) => `${label}:\n${getBaseUrl()}/p/${base}?lang=${code}`)
        .join('\n\n');
      await telegramService.sendToChat(
        chatId,
        `🔗 Ваши ссылки для регистрации исполнителя — выберите вариант под язык получателя:\n\n${variants}\n\n` +
          `Ссылка для заказчика по номеру телефона: /link +995XXXXXXXXX`
      );
      return;
    }
    if (!isGeorgianPhone(raw)) {
      await telegramService.sendToChat(chatId, 'Формат: /link +995XXXXXXXXX\nТелефон позвонившего клиента. В ответ — ссылка, которую отправляете ему.\n\nПросто /link (без номера) — ваши ссылки для регистрации исполнителя.');
      return;
    }
    const token = await managerService.createClientInvite(manager.id, raw);
    await telegramService.sendToChat(
      chatId,
      `🔗 Ссылка для клиента ${toE164(raw)}:\n${getBaseUrl()}/z/${token}\n\n` +
        `Отправьте её клиенту. Он опишет задачу — телефон уже подставлен. Заявка привяжется к вам, воронка — в /mystats.`
    );
    return;
  }

  if (text === '/ref' || text.startsWith('/ref ')) {
    const rest = text.slice('/ref'.length).trim();
    const m = rest.match(/^([\d.,]+)(?:\s+(.+))?$/);
    const amountGel = m ? parseFloat(m[1].replace(',', '.')) : NaN;
    if (!Number.isFinite(amountGel) || amountGel <= 0 || amountGel > REF_MAX_GEL) {
      await telegramService.sendToChat(
        chatId,
        `Формат: /ref 5 Имя\nСумма 1–${REF_MAX_GEL} GEL, «Имя» (необязательно) — кому ссылка.`
      );
      return;
    }
    const label = (m[2] || '').trim().slice(0, 120) || null;
    const saved = await promoService.createCode({
      code: await promoService.generateCode(),
      amountTetri: Math.round(amountGel * 100),
      maxRedemptions: 1,
      managerId: manager.id,
      label: label || manager.name,
    });
    await telegramService.sendToChat(
      chatId,
      `🎟 Ссылка для регистрации${label ? ` — ${label}` : ''}:\n${getBaseUrl()}/join?promo=${saved.code}\n\n` +
        `+${amountGel.toFixed(2)} GEL на баланс, одноразовая.`
    );
    return;
  }

  await telegramService.sendToChat(chatId, `${manager.name}, команды: /link · /ref 5 Имя · /link +995… · /mystats`);
}

// Обычный текст боту от привязанного исполнителя — это вопрос в поддержку.
async function handleMasterText(message) {
  const master = await masterService.getMasterByTelegramId(message.from.id);
  if (!master) return; // незнакомый чат — молчим
  const body = message.text.trim().slice(0, 2000);
  if (!body) return;
  await supportService.forwardQuestion(master, body);
  await telegramService.sendToChat(message.chat.id, serviceMessage('tgQuestionSent', master.language));
}

async function handleSupportReplyCallback(callback) {
  const chatId = String(callback.message.chat.id);
  const fromId = (callback.from || {}).id;
  const allowed =
    chatId === String(process.env.TELEGRAM_MODERATOR_CHAT_ID) || (await managerService.isActiveModerator(fromId));
  if (!allowed) {
    await telegramService.answerCallback(callback.id, '');
    return;
  }
  const masterId = parseInt(callback.data.split(':')[1], 10);
  const master = await masterService.getMasterById(masterId);
  await telegramService.answerCallback(callback.id, 'Введите ответ');
  await setAdminFlow(chatId, { action: 'support_reply', masterId });
  await telegramService.askModerator(chatId, `Ответ для ${master ? master.name : 'исполнителя'} (#${masterId}):`);
}

async function telegramWebhook(req, res) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (expectedSecret && req.headers['x-telegram-bot-api-secret-token'] !== expectedSecret) {
    return res.sendStatus(401);
  }

  try {
    const update = req.body;

    if (update.message) {
      const message = update.message;
      const text = (message.text || '').trim();
      const fromId = (message.from || {}).id;

      // /id — работает в любом чате (узнать свой ID / ID группы).
      if (text === '/id') {
        await telegramService.sendToChat(message.chat.id, `Ваш ID: ${fromId}\nЭтот чат: ${(message.chat || {}).id}`);
        return res.sendStatus(200);
      }

      const isEnvModerator = String((message.chat || {}).id) === String(process.env.TELEGRAM_MODERATOR_CHAT_ID);
      const manager = fromId ? await managerService.getByTelegramId(fromId) : null;
      const isModerator = isEnvModerator || (manager && manager.is_moderator && manager.is_active);
      const isManagerCmd = manager && manager.is_active &&
    (text === '/mystats' || text === '/ref' || text.startsWith('/ref ') || text === '/link' || text.startsWith('/link '));

      const ownerBot = require('../services/ownerBot.service');
      if (ownerBot.isStart(text)) {
        // Владелец карточки компании по ссылке из письма (docs/company-catalog.md).
        await ownerBot.start(message);
      } else if (message.contact) {
        await handleContactShared(message);
      } else if (isManagerCmd) {
        await handleManagerCommand(message, manager);
      } else if (isModerator) {
        await handleModeratorMessage(message);
      } else if (manager && manager.is_active && text) {
        await handleManagerCommand(message, manager);
      } else if (text.startsWith('/start')) {
        await handleMasterStart(message);
      } else if (!isModerator && await ownerBot.onMessage(message)) {
        // Сообщение владельца карточки ушло модераторам.
      } else if (text) {
        await handleMasterText(message);
      }
      return res.sendStatus(200);
    }

    const callback = update.callback_query;
    if (!callback || !callback.data) {
      return res.sendStatus(200);
    }

    // Отзыв на странице компании (docs/company-pages.md): опубликовать или скрыть — только модератор.
    if (callback.data.startsWith('lr:')) {
      const chat = String(callback.message?.chat?.id || '');
      const allowed = chat === String(process.env.TELEGRAM_MODERATOR_CHAT_ID) || await managerService.isActiveModerator(callback.from?.id);
      if (!allowed) { await telegramService.answerCallback(callback.id, 'Нет доступа'); return res.sendStatus(200); }
      const [, action, id] = callback.data.split(':');
      const done = await require('../services/companyReview.service').moderate(id, action);
      await telegramService.answerCallback(callback.id, done === 'approved' ? 'Опубликован' : done === 'hidden' ? 'Скрыт' : 'Отзыв не найден');
      return res.sendStatus(200);
    }

    // Отзыв о мастере каталога (services/masterReview.service.js): опубликовать или скрыть — только модератор.
    if (callback.data.startsWith('kr:')) {
      const chat = String(callback.message?.chat?.id || '');
      const allowed = chat === String(process.env.TELEGRAM_MODERATOR_CHAT_ID) || await managerService.isActiveModerator(callback.from?.id);
      if (!allowed) { await telegramService.answerCallback(callback.id, 'Нет доступа'); return res.sendStatus(200); }
      const [, action, id] = callback.data.split(':');
      const done = await require('../services/masterReview.service').moderate(id, action);
      await telegramService.answerCallback(callback.id, done === 'approved' ? 'Опубликован' : done === 'hidden' ? 'Скрыт' : 'Отзыв не найден');
      return res.sendStatus(200);
    }

    // Фото мастера и примеры работ, загруженные им самим (services/masterMedia.service.js): опубликовать или скрыть.
    if (callback.data.startsWith('mm:')) {
      const chat = String(callback.message?.chat?.id || '');
      const allowed = chat === String(process.env.TELEGRAM_MODERATOR_CHAT_ID) || await managerService.isActiveModerator(callback.from?.id);
      if (!allowed) { await telegramService.answerCallback(callback.id, 'Нет доступа'); return res.sendStatus(200); }
      const [, action, id] = callback.data.split(':');
      const done = await require('../services/masterMedia.service').moderate(id, action);
      await telegramService.answerCallback(callback.id, done === 'approved' ? 'Опубликовано' : done === 'hidden' ? 'Скрыто' : 'Не найдено');
      return res.sendStatus(200);
    }

    // Подтверждение страницы компании (services/ownerBot.service.js): только модератор.
    if (callback.data.startsWith('ow:confirm:') || callback.data.startsWith('ow:unconfirm:')) {
      const chat = String(callback.message?.chat?.id || '');
      const allowed = chat === String(process.env.TELEGRAM_MODERATOR_CHAT_ID) || await managerService.isActiveModerator(callback.from?.id);
      if (!allowed) { await telegramService.answerCallback(callback.id, 'Нет доступа'); return res.sendStatus(200); }
      const [, action, prospectId, ownerId] = callback.data.split(':');
      const done = await require('../services/ownerBot.service').setConfirmed(prospectId, ownerId, action === 'confirm');
      await telegramService.answerCallback(callback.id, !done ? 'Уже сделано' : action === 'confirm' ? 'Подтверждена' : 'Снято');
      return res.sendStatus(200);
    }

    // Картинка от компании на её страницу («На страницу», «Это логотип», «Убрать»): только модератор.
    if (/^ow:(photo|logo|unmedia):/.test(callback.data)) {
      const chat = String(callback.message?.chat?.id || '');
      const allowed = chat === String(process.env.TELEGRAM_MODERATOR_CHAT_ID) || await managerService.isActiveModerator(callback.from?.id);
      if (!allowed) { await telegramService.answerCallback(callback.id, 'Нет доступа'); return res.sendStatus(200); }
      await require('../services/ownerBot.service').onPageImage(callback);
      return res.sendStatus(200);
    }

    // Владелец карточки: его кнопки и «Ответить» у модератора.
    if (callback.data.startsWith('ow:reply:')) {
      const chat = String(callback.message.chat.id);
      const allowed = chat === String(process.env.TELEGRAM_MODERATOR_CHAT_ID) || await managerService.isActiveModerator(callback.from?.id);
      await telegramService.answerCallback(callback.id, allowed ? 'Введите ответ' : '');
      if (allowed) {
        const ownerId = callback.data.split(':')[2];
        await setAdminFlow(chat, { action: 'owner_reply', ownerId });
        await telegramService.askModerator(chat, `Ответ для ${await require('../services/ownerBot.service').companyOf(ownerId) || 'компании'}:`);
      }
      return res.sendStatus(200);
    }
    if (callback.data.startsWith('ow:')) {
      await require('../services/ownerBot.service').onButton(callback);
      return res.sendStatus(200);
    }

    if (callback.data.startsWith('support:')) {
      await handleSupportReplyCallback(callback);
      return res.sendStatus(200);
    }

    if (callback.data.startsWith('master_approve:')) {
      await handleMasterApproval(callback);
      return res.sendStatus(200);
    }

    if (callback.data.startsWith('report:')) {
      const chat = String(callback.message?.chat?.id || '');
      const allowed = chat === String(process.env.TELEGRAM_MODERATOR_CHAT_ID) || await managerService.isActiveModerator(callback.from?.id);
      if (!allowed) { await telegramService.answerCallback(callback.id,'Нет доступа'); return res.sendStatus(200); }
      const order = await orderService.getOrderByToken(callback.data.split(':')[1]);
      if (!order) { await telegramService.answerCallback(callback.id,'Заявка не найдена'); return res.sendStatus(200); }
      await telegramService.answerCallback(callback.id);
      // Кто получил заявку, открыл ссылку и нажал «Позвонить» / WhatsApp — по каждому исполнителю;
      // у открытой заявки — кому её можно дослать и кто подходит, но не получил.
      const recipientReport=require('../services/recipientReport.service'), dispatchService=require('../services/dispatch.service');
      const open=['pending_review','new'].includes(order.status) && order.first_dispatched_at;
      const plan=open ? await dispatchService.planNeeds(order.token,require('../services/orderNeeds.service').storedInput(order)).catch(()=>null) : null;
      const text=recipientReport.telegramText({ order, runs:await orderService.getOrderDispatches(order.id), report:await recipientReport.build(order.id),
        byCategory:await orderService.getOrderFunnelByCategory(order.id), labels:await require('../services/category.service').groups(true),
        newcomers:open ? await dispatchService.newcomers(order.token) : null, missed:dispatchService.missedOf(plan) });
      await telegramService.sendToChat(chat,text);
      return res.sendStatus(200);
    }
    if (callback.data.startsWith('retry:')) {
      const chat = String(callback.message?.chat?.id || '');
      const allowed = chat === String(process.env.TELEGRAM_MODERATOR_CHAT_ID) || await managerService.isActiveModerator(callback.from?.id);
      if (!allowed) { await telegramService.answerCallback(callback.id,'Нет доступа'); return res.sendStatus(200); }
      const [,token,runId] = callback.data.split(':');
      await telegramService.answerCallback(callback.id,'Проверяем ошибки и повторяем подходящим получателям…');
      try { await require('../services/dispatch.service').retry(token,runId,'telegram:'+String(callback.from?.id || '')); }
      catch(e) { await telegramService.sendToChat(chat,'Повтор рассылки: '+e.message); }
      return res.sendStatus(200);
    }
    if (callback.data.startsWith('cats_refresh:') || callback.data.startsWith('cats_page:')) {
      const callbackChat = String(callback.message?.chat?.id || '');
      const allowed = callbackChat === String(process.env.TELEGRAM_MODERATOR_CHAT_ID) || await managerService.isActiveModerator(callback.from?.id);
      if (!allowed) { await telegramService.answerCallback(callback.id, 'Нет доступа'); return res.sendStatus(200); }
      const order = await orderService.getOrderByToken(callback.data.split(':')[1]);
      if (!order) { await telegramService.answerCallback(callback.id, 'Заявка не найдена'); return res.sendStatus(200); }
      await telegramService.refreshCategories(order, callback.message.chat.id, callback.message.message_id, Number(callback.data.split(':')[2] || 0));
      await telegramService.answerCallback(callback.id, 'Категории обновлены');
      return res.sendStatus(200);
    }
    // Заголовок и справка выбора адресата: кнопки без действия, отвечаем подсказкой.
    if (callback.data.startsWith('pick_head:') || callback.data.startsWith('lang_info:')) {
      const [kind, , count] = callback.data.split(':');
      await telegramService.answerCallback(callback.id, kind === 'lang_info'
        ? `У ${Number(count) || 0} исполнителей язык не указан: они получат заявку только при выборе «Все».`
        : 'Выберите язык или «Все».');
      return res.sendStatus(200);
    }

    // Нажатие на категорию открывает выбор адресата: «Все» или язык. Рассылка ещё не идёт.
    if (callback.data.startsWith('pick:')) {
      const pickChat = String(callback.message?.chat?.id || '');
      const pickAllowed = pickChat === String(process.env.TELEGRAM_MODERATOR_CHAT_ID) || await managerService.isActiveModerator(callback.from?.id);
      if (!pickAllowed) { await telegramService.answerCallback(callback.id, 'Нет доступа'); return res.sendStatus(200); }
      const [, pickToken, pickCategoryRaw, pickSizeRaw, pickRevisionRaw] = callback.data.split(':');
      const pickCategory = (await require('../services/category.service').get(pickCategoryRaw))?.is_active ? pickCategoryRaw : null;
      const pickSize = pickSizeRaw && ALLOWED_SIZES.has(pickSizeRaw) ? pickSizeRaw : null;
      const pickOrder = await orderService.getOrderByToken(pickToken);
      if (!pickCategory) { await telegramService.answerCallback(callback.id, 'Некорректная категория'); return res.sendStatus(200); }
      if (!pickOrder || !['pending_review','new'].includes(pickOrder.status) || Number(pickRevisionRaw || 0) !== Number(pickOrder.revision_version || 0)) {
        await telegramService.answerCallback(callback.id, 'Заявка закрыта или не найдена');
        return res.sendStatus(200);
      }
      try {
        await telegramService.showLanguagePicker(pickOrder, pickChat, callback.message.message_id, pickCategory, pickSize || '');
        await telegramService.answerCallback(callback.id);
      } catch (err) {
        console.error('Language picker failed:', err.message);
        await telegramService.answerCallback(callback.id, err.message);
        await telegramService.refreshCategories(pickOrder, pickChat, callback.message.message_id).catch(() => {});
      }
      return res.sendStatus(200);
    }

    if (!callback.data.startsWith('cat:')) {
      return res.sendStatus(200);
    }

    const callbackChat = String(callback.message?.chat?.id || '');
    const allowedModerator = callbackChat === String(process.env.TELEGRAM_MODERATOR_CHAT_ID) || await managerService.isActiveModerator(callback.from?.id);
    if (!allowedModerator) { await telegramService.answerCallback(callback.id, 'Нет доступа'); return res.sendStatus(200); }
    const [, token, categoryRaw, sizeRaw, revisionRaw, languageRaw] = callback.data.split(':');
    const category = (await require('../services/category.service').get(categoryRaw))?.is_active ? categoryRaw : null;
    const vehicleSize = sizeRaw && ALLOWED_SIZES.has(sizeRaw) ? sizeRaw : null;
    // Кнопки из старых сообщений (до выбора языка) приходят без языка — это «всем», как и раньше.
    const language = parseDispatchLanguage(languageRaw);

    if (!category) {
      await telegramService.answerCallback(callback.id, 'Некорректная категория');
      return res.sendStatus(200);
    }
    if (language === null) {
      await telegramService.answerCallback(callback.id, 'Некорректный язык рассылки');
      return res.sendStatus(200);
    }

    const order = await orderService.getOrderByToken(token);
    if (!order || !['pending_review','new'].includes(order.status) || Number(revisionRaw || 0) !== Number(order.revision_version || 0)) {
      await telegramService.answerCallback(callback.id, 'Заявка закрыта или не найдена');
      return res.sendStatus(200);
    }

    // После успешной рассылки клавиатура вернётся к категориям сама (updateMessage); при отказе
    // возвращаем её здесь, иначе у модератора остаётся выбор языка.
    let answered = false;
    const answer = (text) => { answered = true; return telegramService.answerCallback(callback.id, text); };
    const restoreCategories = () => telegramService.refreshCategories(order, callbackChat, callback.message?.message_id)
      .catch(err => console.error('Category keyboard restore failed:', err.message));
    try {
      const dispatchService = require('../services/dispatch.service');
      const plan = await dispatchService.preview(token, category, vehicleSize, language);
      if (plan.alreadySent || !plan.count) {
        await answer(plan.alreadySent ? 'Рассылка этой группе уже запускалась' : dispatchService.emptyReason(plan));
        await restoreCategories();
        return res.sendStatus(200);
      }
      await answer('Запускаем рассылку…');
      const result = await dispatchService.dispatch(token, category, vehicleSize, { price: plan.price, count: plan.count, revision: Number(revisionRaw || 0) }, language, {actor:'telegram:'+String(callback.from?.id || '')});
      console.log('Dispatch completed:', token, result.count);
    } catch (err) {
      console.error('Dispatch rejected or incomplete:', err.message);
      if (!answered) await answer(err.message);
      else await telegramService.sendToChat(callbackChat, 'Рассылка не завершена: ' + err.message + '. Проверьте результаты в карточке заявки.');
      await telegramService.updateMessage(order).catch(()=>{});
      await restoreCategories();
    }

    return res.sendStatus(200);
  } catch (err) {
    console.error('Telegram webhook handler failed:', err.message);
    return res.sendStatus(200);
  }
}

function revisionLocals(order, lang) {
  return { revisionCopy: require('../config/order-revision-copy')(lang), revisionCsrf: order ? require('../services/orderRevision.service').csrfFor(order) : '' };
}

async function resubmit(req, res) {
  const existing = await orderService.getOrderByToken(req.params.token);
  const copy = require('../config/order-revision-copy')(req.lang);
  if (!existing || !existing.owner_token || req.cookies[ownerCookieName(req.params.token)] !== existing.owner_token ||
      req.body.revisionCsrf !== require('../services/orderRevision.service').csrfFor(existing)) return res.status(403).json({ success: false, message: copy.stale });
  if (!Number.isSafeInteger(Number(req.body.version))) return res.status(400).json({ success: false, message: copy.stale });
  let order;
  try {
    order = await require('../services/orderRevision.service').resubmit(req.params.token, existing.owner_token, Number(req.body.version),
      req.body.description, req.body.district || '', ['ka','ru','en'].includes(req.lang) ? req.lang : 'ka', requestMeta(req));
  } catch (error) { if (error.message === 'INVALID_DETAILS') return res.status(400).json({ success: false, message: copy.invalid }); throw error; }
  if (!order) return res.status(409).json({ success: false, message: copy.stale });
  // The admin queue is authoritative even when the external notification fails.
  telegramService.notifyModerator(order).catch(error => console.error('Resubmission notification failed:', error.message));
  return res.json({ success: true, message: copy.sent });
}

async function show(req, res) {
  masterSession.noStore(res);
  const { token } = req.params;
  const order = await orderService.getOrderByToken(token);

  if (!order) {
    return res.status(404).render('order', {
      order: null,
      files: [],
      isOwner: false,
      masterId: null,
      masterCategory: null,
      funnel: null,
      masterAccount: null,
      targetCategories: [],
      closedCategories: [],
      clientStrings: clientStrings(req.lang),
    });
  }

  const sessionToken = await masterSession.token(req);
  const sessionMaster = sessionToken ? await masterService.getMasterByToken(sessionToken) : null;
  // Исполнителя определяет вход в кабинет или личный ключ из ссылки лида (?k=, leadLink.service):
  // ключ действует, пока ссылкой не воспользовались в другом браузере. Вход главнее чужой ссылки.
  // Номер исполнителя в ссылке (?master=<id>) сам ничего не даёт.
  const link = await leadLink.look(req, order, req.query.k);
  const linkMaster = !sessionMaster && link && link.state !== 'taken' ? await masterOfLink(link.masterId) : null;
  const provider = sessionMaster || linkMaster;
  // В одном браузере могут быть и кука заказчика этой заявки, и исполнитель. Своя ссылка лида
  // открывает страницу исполнителя, а не заказчика.
  const ownLead = Boolean(linkMaster) || (Boolean(sessionMaster) && (String(req.query.master || '') === String(sessionMaster.id) || link?.masterId === sessionMaster.id));
  const isOwner = !ownLead && req.cookies[ownerCookieName(token)] === order.owner_token;
  if (isOwner && chooseOwnerLanguage(req, res, order, '/order/' + order.token)) return;
  // Исполнитель открывает ссылку из SMS часто в браузере без куки языка — тогда язык его кабинета.
  // То же для ссылки, уже привязанной к другому браузеру: подсказку о входе читает, скорее всего, он сам.
  const speaker = provider || (link && !req.cookies.lang ? await masterService.getMasterById(link.masterId) : null);
  const pageLang = isOwner ? await ownerLanguage(req, order)
    : speaker && !req.cookies.lang && PAGE_LANGS.includes(speaker.language) ? speaker.language : req.lang;
  if (pageLang !== req.lang) {
    res.locals.lang = pageLang;
    res.locals.t = translate(pageLang);
  }
  const masterId = !isOwner && provider ? provider.id : null;
  const files = await orderService.getOrderFiles(order.id);
  const funnel = isOwner ? await orderService.getOrderFunnelStats(order.id) : null;
  const closedCategories = (order.target_categories || []).length ? await orderService.getClosedCategories(order.id) : [];
  const categoryLabels = (order.target_categories || []).length ? await categoryLabelMap(pageLang) : {};

  // Плашка «баланс · мой аккаунт» + предупреждение о низком балансе — только для мастера,
  // вошедшего в кабинет: по ключу из ссылки баланс и кабинет не показываются. Категорию
  // мастера передаём отдельно от masterAccount (тот остаётся null для забаненных) — она
  // нужна, чтобы понять, закрыта ли именно ЕГО категория заявки, независимо от бана.
  let masterAccount = null;
  let masterCategory = null;
  let m = null;
  if (masterId && !isOwner) {
    m = provider;
    if (m) {
      masterCategory = m.category;
      if (sessionMaster && !m.is_banned) {
        const leadPriceTetri = await settingsService.getLeadPriceTetri();
        masterAccount = {
          token: m.master_token,
          balanceTetri: m.balance_tetri,
          leadsLeft: Math.floor(m.balance_tetri / leadPriceTetri),
          // Бесплатный период: предупреждения о балансе нет.
          free: m.paid_mode !== true,
        };
      }
    }
  }

  // Язык заявки — метка для всех, кроме владельца; совет «пишите на языке заявки» — только
  // исполнителю, у которого этого языка нет (см. config/requestLanguage.js).
  const requestLang = isOwner ? null : requestLanguage.ofOrder(order);
  // Услуги заявки, по которым исполнитель ей сейчас подходит.
  const matched = m ? await require('../services/serviceMatching.service').openMatches(m, order) : [];

  return res.render('order', {
    ...revisionLocals(order, pageLang),
    order,
    files,
    isOwner,
    masterId,
    masterCategory,
    langHref: isOwner ? '/order/' + order.token + '?lang=' : null,
    linkTaken: !isOwner && !provider && link?.state === 'taken',
    noMatchingNeeds: !!m && !matched.length,
    vehicleHint: await vehicleHintFor(order, closedCategories, matched, m, pageLang),
    toolsHint: await toolsHintFor(order, matched),
    // «Больше не присылать мне заявки» внизу страницы — исполнителю, которого страница узнала.
    leadSubscription: m && !m.is_banned ? { subscribed: m.is_subscribed !== false } : null,
    funnel,
    masterAccount,
    requestLang,
    noteTexts: require('../services/orderText.service').noteTexts(order),
    briefCard: briefCardFor(order),
    langAdvice: requestLanguage.needsAdvice(requestLang, m),
    targetCategories: order.target_categories || [],
    closedCategories,
    categoryLabels,
    createdMinutesAgo: minutesSince(order.created_at),
    whatsappText: buildWhatsappText(order),
    clientStrings: clientStrings(pageLang),
  });
}

async function showByOwnerToken(req, res) {
  masterSession.noStore(res);
  const { ownerToken } = req.params;
  const order = await orderService.getOrderByOwnerToken(ownerToken);

  if (!order) {
    return res.status(404).render('order', {
      order: null,
      files: [],
      isOwner: false,
      masterId: null,
      masterCategory: null,
      funnel: null,
      masterAccount: null,
      targetCategories: [],
      closedCategories: [],
      categoryLabels: {},
      clientStrings: clientStrings(req.lang),
    });
  }

  res.cookie(ownerCookieName(order.token), order.owner_token, {
    secure: req.secure,
    httpOnly: true,
    sameSite: 'lax',
    maxAge: COOKIE_MAX_AGE_MS,
  });
  rememberOrderToken(req, res, order.token);
  if (chooseOwnerLanguage(req, res, order, '/o/' + order.owner_token)) return;

  const files = await orderService.getOrderFiles(order.id);
  const funnel = await orderService.getOrderFunnelStats(order.id);
  const closedCategories = (order.target_categories || []).length ? await orderService.getClosedCategories(order.id) : [];

  const ownerLang = await ownerLanguage(req, order);
  res.locals.lang = ownerLang;
  res.locals.t = translate(ownerLang);
  const categoryLabels = (order.target_categories || []).length ? await categoryLabelMap(ownerLang) : {};

  return res.render('order', {
    ...revisionLocals(order, ownerLang),
    order,
    files,
    isOwner: true,
    masterId: null,
    masterCategory: null,
    funnel,
    masterAccount: null,
    targetCategories: order.target_categories || [],
    closedCategories,
    categoryLabels,
    createdMinutesAgo: minutesSince(order.created_at),
    whatsappText: buildWhatsappText(order),
    noteTexts: require('../services/orderText.service').noteTexts(order),
    recipientsCount: (await orderService.getChargedMasterIds(order.id)).size,
    langHref: '/o/' + order.owner_token + '?lang=',
    clientStrings: clientStrings(ownerLang),
  });
}

async function myOrders(req, res) {
  const tokens = readMyOrderTokens(req);
  const orders = await orderService.getOrdersByTokens(tokens);
  return res.render('my-orders', {
    revisionCopy: require('../config/order-revision-copy')(req.lang),
    orders,
    clientStrings: clientStrings(req.lang),
  });
}

async function close(req, res) {
  const { token } = req.params;
  const existing = await orderService.getOrderByToken(token);
  const isOwner = existing && req.cookies[ownerCookieName(token)] === existing.owner_token;

  if (!isOwner) {
    return res.status(403).json({ success: false, message: serviceMessage('notAllowed', req.lang) });
  }

  const reason = req.body.reason || 'no_longer_needed';
  if (!['found_provider', 'no_longer_needed'].includes(reason)) return res.status(400).json({ success: false, message: serviceMessage('closingReason', req.lang) });
  if (existing.status === 'closed') return res.json({ success: true, message: serviceMessage('closed', req.lang) });
  const order = await orderService.closeOrder(token, { actor: 'client', reason, meta: requestMeta(req) });

  if (!order) {
    return res.status(404).json({ success: false, message: serviceMessage('orderNotFound', req.lang) });
  }

  telegramService.updateMessage(order).catch((err) => {
    console.error('Failed to update Telegram message on close:', err.message);
  });

  reviewService.getEligibleMasters(order.id).then(async (masters) => {
    if (!masters.length) return null;
    const link = `${getBaseUrl()}/review/${order.owner_token}`;
    return smsService.sendOrderNotification(
      order.phone,
      serviceMessage.sms('reviewInvite', { id: order.id, link }),
      { orderId: order.id }
    );
  }).catch((err) => {
    console.error('Failed to send review invite SMS:', err.message);
  });

  return res.json({ success: true, message: serviceMessage('closed', req.lang) });
}

// Закрытие одной категории многокатегорийной заявки (см. order.service.closeOrderCategory) —
// заявка остаётся активной для остальных категорий, если закрываемая не последняя.
async function closeCategory(req, res) {
  const { token } = req.params;
  const existing = await orderService.getOrderByToken(token);
  const isOwner = existing && req.cookies[ownerCookieName(token)] === existing.owner_token;

  if (!isOwner) {
    return res.status(403).json({ success: false, message: serviceMessage('notAllowed', req.lang) });
  }

  const reason = req.body.reason || 'no_longer_needed';
  if (!['found_provider', 'no_longer_needed'].includes(reason)) return res.status(400).json({ success: false, message: serviceMessage('closingReason', req.lang) });
  const category = String(req.body.category || '');
  if (!(existing.target_categories || []).includes(category)) return res.status(400).json({ success: false, message: serviceMessage('invalidCategory', req.lang) });
  if (existing.status === 'closed') return res.json({ success: true, message: serviceMessage('closed', req.lang) });

  const order = await orderService.closeOrderCategory(token, category, { actor: 'client', reason, meta: requestMeta(req) });
  if (!order) {
    return res.status(404).json({ success: false, message: serviceMessage('orderNotFound', req.lang) });
  }

  telegramService.updateMessage(order).catch((err) => {
    console.error('Failed to update Telegram message on category close:', err.message);
  });

  // Приглашение оценить исполнителя — как и при полном close(), но только когда эта
  // категория оказалась последней и заявка в итоге закрылась целиком; пока активна
  // хотя бы одна другая категория, приглашать оценивать рано.
  if (order.status === 'closed') {
    reviewService.getEligibleMasters(order.id).then(async (masters) => {
      if (!masters.length) return null;
      const link = `${getBaseUrl()}/review/${order.owner_token}`;
      return smsService.sendOrderNotification(
        order.phone,
        serviceMessage.sms('reviewInvite', { id: order.id, link }),
        { orderId: order.id }
      );
    }).catch((err) => {
      console.error('Failed to send review invite SMS:', err.message);
    });
  }

  return res.json({ success: true, closedCategory: category, fullyClosed: order.status === 'closed' });
}


// Исполнитель по личной ссылке: те же поля, что у вошедшего в кабинет.
async function masterOfLink(masterId) {
  const found = await masterService.getMasterById(masterId);
  return found?.master_token ? masterService.getMasterByToken(found.master_token) : null;
}

// Кто действует на странице заявки как исполнитель: вошедший в кабинет или владелец личной ссылки.
// Действие со страницы привязывает свободную ссылку к этому браузеру. Вход главнее: чужая ссылка
// не даёт вошедшему исполнителю действовать за другого.
async function leadActor(req, res, order) {
  const sessionToken = await masterSession.token(req);
  const sessionMaster = sessionToken ? await masterService.getMasterByToken(sessionToken) : null;
  const key = req.body?.key;
  if (sessionMaster) {
    // Своя ссылка привязывается и при входе, чтобы пересланная копия уже не открылась.
    if ((await leadLink.look(req, order, key))?.masterId === sessionMaster.id) await leadLink.claim(req, res, order, key);
    return { master: sessionMaster, access: 'session' };
  }
  const masterId = await leadLink.claim(req, res, order, key);
  const master = masterId ? await masterOfLink(masterId) : null;
  return master ? { master, access: 'link' } : null;
}

async function logView(req, res) {
  masterSession.noStore(res);
  const { token } = req.params;
  const order = await orderService.getOrderByToken(token);
  const master = (await leadActor(req, res, order))?.master;
  if (!master || master.is_banned) return res.status(401).json({ success: false });
  // Contact actions are recorded only by the server when it actually releases a contact.
  if (req.body.eventType !== 'view') return res.status(400).json({ success: false });

  if (!order) {
    return res.status(404).json({ success: false, message: serviceMessage('orderNotFound', req.lang) });
  }

  await orderService.logView(order.id, master.id, 'view');
  telegramService.updateMessage(order).catch(() => {});

  return res.json({ success: true });
}

async function revealContact(req, res) {
  masterSession.noStore(res);
  const order = await orderService.getOrderByToken(req.params.token);
  const actor = await leadActor(req, res, order);
  const result = await orderContact.reveal(req.params.token, actor?.master.master_token || null, req.body.channel, requestMeta(req), actor?.access);
  // Ссылкой уже воспользовались в другом браузере — говорим об этом, а не просто «войдите».
  const code = result.code === 'login' && (await leadLink.look(req, order, req.body.key))?.state === 'taken' ? 'link_taken' : result.code;
  if (result.status !== 200) return res.status(result.status).json({ success: false, code,
    message: clientStrings(req.lang)['contact_' + code] });
  const phone = toE164(result.order.phone);
  const url = req.body.channel === 'call' ? `tel:${phone}`
    : `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(buildWhatsappText(result.order))}`;
  return res.json({ success: true, url });
}

// «Больше не присылать мне заявки» / «Снова получать заявки» со страницы заявки (leadSubscription.service).
// Действует тот же исполнитель, что и для «Позвонить»: вошедший в кабинет или владелец личной ссылки.
async function setLeadSubscription(req, res) {
  masterSession.noStore(res);
  const order = await orderService.getOrderByToken(req.params.token);
  if (!order) return res.status(404).json({ success: false, message: serviceMessage('orderNotFound', req.lang) });
  // Отказаться можно и по ссылке из SMS. Снова включить — это согласие: только войдя в кабинет по коду из SMS,
  // ключ ссылки для этого не годится (его можно переслать, а в старых записях журнала он лежит открытым).
  const on = req.body.subscribed === true;
  if (on && !await masterSession.token(req)) return res.status(401).json({ success: false, code: 'login', message: clientStrings(req.lang).lead_sub_login });
  const actor = await leadActor(req, res, order);
  if (!actor || actor.master.is_banned || (on && actor.access !== 'session')) return res.status(401).json({ success: false, code: 'login', message: clientStrings(req.lang).lead_sub_login });
  const subscribed = await require('../services/leadSubscription.service').set(actor.master.id, on,
    { source: 'order', orderToken: order.token, orderId: order.id, meta: requestMeta(req), language: req.lang });
  if (subscribed === null) return res.status(401).json({ success: false, code: 'login', message: clientStrings(req.lang).lead_sub_login });
  return res.json({ success: true, subscribed });
}

module.exports = {
  revealContact,
  setLeadSubscription,
  create,
  announceConfirmed,
  show,
  showByOwnerToken,
  close,
  closeCategory,
  resubmit,
  logView,
  telegramWebhook,
  myOrders,
};
