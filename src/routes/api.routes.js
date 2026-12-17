const express = require('express');
const otpController = require('../controllers/otp.controller');
const orderController = require('../controllers/order.controller');
const masterController = require('../controllers/master.controller');
const reviewController = require('../controllers/review.controller');
const { upload } = require('../config/upload');
const asyncHandler = require('../middleware/asyncHandler');

const router = express.Router();

// Просмотр страницы для вкладки «Посещаемость» (public/js/visit.js). Всегда 204: сбор
// аналитики не должен ни ломать страницу, ни подсказывать, записали просмотр или нет.
router.post('/v', (req, res) => {
  // Человек для ленты в Telegram (liveFeed.service): куки xt_v, пока лента включена и это не робот.
  const feedId = require('../services/siteAnalytics.service').isBot(req.headers['user-agent']) ? null : require('../services/liveFeed.service').identify(req, res);
  res.status(204).end();
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  require('../services/siteAnalytics.service').record({
    path: b.p, referrer: b.r, utmSource: b.us, utmMedium: b.um, utmCampaign: b.uc, utmTerm: b.ut, gclid: b.g === 1, query: b.sq, feedId, lang: b.l, width: b.w, staff: b.s === 1,
    ip: req.headers['cf-connecting-ip'] || req.ip, userAgent: String(req.headers['user-agent'] || '').slice(0, 400),
    host: req.hostname, country: req.headers['cf-ipcountry'],
  }).catch(err => console.error('[site-analytics]', err.message));
  require('../services/liveVisitors.service').touch(req, b, { view: true }).catch(err => console.error('[live]', err.message));
});
// «Сейчас на сайте» (/admin/live): вкладка на экране — сигнал раз в 30 секунд; закрыли — «ушёл». Всегда 204.
router.post('/v/live', (req, res) => {
  res.status(204).end();
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  require('../services/liveVisitors.service').touch(req, b).catch(err => console.error('[live]', err.message));
});
router.post('/v/leave', (req, res) => {
  res.status(204).end();
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  require('../services/liveVisitors.service').leave(b).catch(err => console.error('[live]', err.message));
});

// Подбор исполнителей по смыслу задачи на главной (taskMatch.service.rank): разбор задачи, кандидаты из
// каталога города, порядок по смыслу. 204 — ИИ выключен, текст короткий, лимит или сбой: страница остаётся на
// подборе по словарю.
router.post('/task-match', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const result = await require('../services/taskMatch.service').rank({
    text: body.text, ip: req.headers['cf-connecting-ip'] || req.ip,
    locale: require('../config/i18n').normalizeLang(body.lang), citySlug: typeof body.city === 'string' ? body.city : '',
  });
  if (!result) return res.status(204).end();
  res.json(result);
}));

router.post('/otp/send', asyncHandler(otpController.send));
router.post('/otp/verify', asyncHandler(otpController.verify));

router.post('/orders', upload.array('files', 5), asyncHandler(orderController.create));
router.post('/orders/:token/resubmit', asyncHandler(orderController.resubmit));
router.post('/orders/:token/close', asyncHandler(orderController.close));
router.post('/orders/:token/close-category', asyncHandler(orderController.closeCategory));
router.post('/orders/:token/log-view', asyncHandler(orderController.logView));
router.post('/orders/:token/contact', asyncHandler(orderController.revealContact));
router.post('/orders/:token/lead-subscription', asyncHandler(orderController.setLeadSubscription));

router.get('/masters', asyncHandler(masterController.list));
router.post('/masters/otp/send', asyncHandler(masterController.sendOtp));
router.post('/masters/otp/verify', asyncHandler(masterController.verifyOtp));
router.post('/masters/register', upload.single('photo'), asyncHandler(masterController.register));
router.post('/masters/:id/reveal-phone', asyncHandler(masterController.revealPhone));
router.post('/masters/:id/contact-click', asyncHandler(masterController.contactClick));

// Раскрытие номера мастера в публичном каталоге — своя OTP-«авторизация» звонящего,
// отдельная от регистрации исполнителя (purpose 'catalog', не 'master').
router.post('/catalog/otp/send', asyncHandler(masterController.catalogOtpSend));
router.post('/catalog/otp/verify', asyncHandler(masterController.catalogOtpVerify));
router.post('/master/login/request-code', asyncHandler(masterController.loginRequestCode));
router.post('/master/login/verify', asyncHandler(masterController.loginVerify));
router.use('/master/:token', asyncHandler(require('../services/masterSession.service').requireSession));
router.post('/master/:token/contacts', asyncHandler(masterController.saveContacts));
router.post('/master/:token/billing/accept', asyncHandler(masterController.acceptBilling));
router.post('/master/:token/telegram/unlink', asyncHandler(masterController.unlinkTelegram));
router.post('/master/:token/lead-subscription', asyncHandler(masterController.setLeadSubscription));
router.post('/master/:token/marketing', asyncHandler(masterController.setMarketing));
router.post('/master/:token/sms-resume/send', asyncHandler(masterController.sendResumeCode));
router.post('/master/:token/sms-resume/verify', asyncHandler(masterController.verifyResumeCode));
router.post('/master/:token/support', asyncHandler(masterController.sendSupportMessage));
router.post('/master/:token/support/seen', asyncHandler(masterController.markSupportSeen));
router.get('/master/:token/support/pending', asyncHandler(masterController.supportPending));
router.post('/master/:token/promo', asyncHandler(masterController.activatePromo));
router.post('/master/:token/topups', asyncHandler(require('../controllers/topup.controller').create));
router.post('/master/:token/topup-receipt', upload.single('receipt'), asyncHandler(masterController.submitTopupReceipt));

router.post('/telegram/webhook', asyncHandler(orderController.telegramWebhook));

router.post('/reviews/request-code', asyncHandler(reviewController.requestCode));
router.post('/reviews/verify', asyncHandler(reviewController.verifyForMaster));
router.post('/reviews', asyncHandler(reviewController.submit));

module.exports = router;
