const serviceMessage = require('../config/service-message-copy');
const consentService = require('../services/consent.service');
const otpService = require('../services/otp.service');
const orderService = require('../services/order.service');
const managerService = require('../services/manager.service');
const { requestMeta } = require('../config/requestMeta');
const legalContentService = require('../services/legalContent.service');
const { parseSource } = require('../services/siteAnalytics.service');
const { DRAFT_SOURCE } = require('../config/agentApi');

const { isGeorgianPhone, georgianPhoneError } = require('../config/phone');

async function send(req, res) {
  const { description, districtName } = req.body;
  const phone = (typeof req.body.phone === 'string' ? req.body.phone : '').replace(/\s+/g, '');

  if (!phone || !isGeorgianPhone(phone)) {
    return res.status(400).json({ success: false, message: georgianPhoneError(req.lang) });
  }
  if (!description || !description.trim()) {
    return res.status(400).json({ success: false, message: serviceMessage('descriptionRequired', req.lang) });
  }

  const acceptance = await consentService.acceptedRequest(req, 'client');
  if (acceptance.error) return res.status(acceptance.status).json({ success: false, message: acceptance.error });

  // Пришёл по ссылке менеджера — привязываем заявку к нему.
  let managerId = null;
  let inviteToken = null;
  const cookieInvite = req.cookies && req.cookies.order_invite;
  if (cookieInvite) {
    const invite = await managerService.getClientInvite(cookieInvite);
    if (invite) {
      managerId = invite.manager_id;
      inviteToken = invite.token;
    }
  }

  // Откуда заказчик пришёл на сайт: метку ссылки или сайт-источник присылает форма
  // (public/js/visit.js). Пустая строка — прямой заход; null — форма источник не прислала.
  const entry = req.body.entry && typeof req.body.entry === 'object' ? req.body.entry : null;
  // Форма, открытая по ссылке-черновику от ИИ-ассистента (/draft), присылает draft: источник — ассистент.
  const source = req.body.draft === true ? DRAFT_SOURCE + (/^[a-z0-9-]{1,40}$/.test(req.body.draftFrom || '') ? ' · ' + req.body.draftFrom : '') : entry ? (parseSource(entry.r, entry.us, req.hostname) || '') : null;

  // Заявка с кнопки на странице компании (?company=<slug>): запоминаем компанию, если её страница публична.
  const companySlug = typeof req.body.company === 'string' ? req.body.company : '';
  const companyPages = require('../services/companyPage.service');
  const preferredMasterId = companyPages.SLUG_RE.test(companySlug) && companySlug.length <= 60 ? await companyPages.masterIdBySlug(companySlug) : null;

  // Форма просит код повторно по своей заявке (token) — черновик остаётся тот же.
  let order = await orderService.reusePendingOrder(req.body.token, phone, description);
  if (!order) {
    order = await orderService.createPendingOrder({
      phone,
      description,
      districtName: districtName || '',
      managerId,
      source,
      preferredMasterId,
    });
    if (inviteToken) {
      managerService.linkInviteToOrder(inviteToken, order.id).catch(() => {});
    }
  }

  // В этой SMS только код. Ссылка на заявку уходит отдельной SMS после подтверждения
  // (order.controller.create): раньше её открывали вместо ввода кода.
  const result = await otpService.sendCode(phone, 'order', order.id, { meta: requestMeta(req), consent: acceptance.consent });

  if (!result.success) {
    if (result.reason === 'rate_limited') {
      return res.status(429).json({ success: false, message: serviceMessage('rateLimit', req.lang) });
    }
    return res.status(500).json({ success: false, message: serviceMessage('sendFailed', req.lang) });
  }

  return res.json({ success: true, message: serviceMessage('sent', req.lang), token: order.token, challengeId: result.challengeId });
}

async function verify(req, res) {
  const { code } = req.body;
  const phone = (typeof req.body.phone === 'string' ? req.body.phone : '').replace(/\s+/g, '');

  if (!phone || !isGeorgianPhone(phone) || !code) {
    return res.status(400).json({ success: false, message: serviceMessage('invalidPhoneCode', req.lang) });
  }

  // Фолбэк-версия — почти всегда перекрывается снимком, сохранённым send()'ом
  // (protectedFlow для purpose='order'); нужна лишь на случай отсутствия снимка.
  const { version: termsVersion } = await legalContentService.getTerms();
  const isValid = await otpService.verifyCode(phone, code, 'order', {
    meta: requestMeta(req),
    language: req.lang,
    termsVersion,
    challengeId: req.body.challengeId, strict: true,
  });

  if (!isValid) {
    return res.status(400).json({ success: false, message: serviceMessage('invalidCode', req.lang) });
  }

  return res.json({ success: true, message: serviceMessage('verified', req.lang) });
}

module.exports = {
  send,
  verify,
};
