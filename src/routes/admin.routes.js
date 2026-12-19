const express = require('express');
const multer = require('multer');
const adminController = require('../controllers/admin.controller');
const asyncHandler = require('../middleware/asyncHandler');
const { requireAdmin, verifyCsrf } = require('../middleware/requireAdmin');

const router = express.Router();

// Bank statements carry account numbers and counterparties — memory storage only
// (never written to public/uploads, unlike src/config/upload.js's receipt images),
// parsed once per request and discarded.
const statementUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => cb(null, /\.xlsx$/i.test(file.originalname || '') || file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
});

router.get('/login', adminController.showLogin);
router.post('/login', asyncHandler(adminController.login));
router.post('/verify-2fa', asyncHandler(adminController.verify2fa));
router.post('/verify-2fa/resend', asyncHandler(adminController.resend2fa));

router.use(requireAdmin);
// Цифры на вкладках меню: сколько нового с прошлого захода (см. adminNav.service).
router.use(require('../middleware/adminNavCounts'));
router.get('/nav-counts', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await require('../services/adminNav.service').counts());
}));
const cityController = require('../controllers/city.controller');
router.get('/cities', asyncHandler(cityController.index));
router.post('/cities', verifyCsrf, asyncHandler(cityController.create));
router.post('/cities/:id/status', verifyCsrf, asyncHandler(cityController.setStatus));
// «Сейчас на сайте»: кто открыт на xtender.ge и на какой странице (liveVisitors.service).
router.get('/live', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.render('admin/live', { live: await require('../services/liveVisitors.service').list() });
}));
// Плагин ИИ-ассистентов: поиски, показанные исполнители, нажатия «позвонить» и WhatsApp (assistantProviders.service.stats).
router.get('/assistant', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.render('admin/assistant', { stats: await require('../services/assistantProviders.service').stats() });
}));
router.get('/live.json', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await require('../services/liveVisitors.service').list());
}));
// Переписка с исполнителем для окна сообщения в «Сейчас на сайте» (обновляется каждые 10 секунд, пока окно открыто).
router.get('/live/thread/:masterId', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const id = parseInt(req.params.masterId, 10);
  if (!id) return res.status(404).json({ success: false });
  res.json({ success: true, messages: await require('../services/support.service').listForMaster(id, 50) });
}));
// «Написать» из «Сейчас на сайте»: сообщение исполнителю в кабинет (и SMS по галочке) — рассылка на одного.
router.post('/live/message', verifyCsrf, asyncHandler(async (req, res) => {
  try {
    const campaign = await require('../services/outreach.service').sendOne({
      masterId: req.body.masterId, body: req.body.body, withSms: req.body.sms === 'on' });
    res.json({ success: true, campaignId: campaign.id });
  } catch (error) {
    if (!error.status) throw error;
    res.status(error.status).json({ success: false, message: error.message });
  }
}));
const outreach = require('../controllers/outreach.controller');
router.get('/outreach', asyncHandler(outreach.index));
router.get('/outreach/new', asyncHandler(outreach.form));
// Анкеты от SMS-бота владельца (docs/outreach-bot-drafts.md) — до /outreach/:id.
const draftAdmin = require('../controllers/providerDraftAdmin.controller');
router.get('/outreach/drafts', asyncHandler(draftAdmin.index));
router.post('/outreach/drafts/key', verifyCsrf, asyncHandler(draftAdmin.issueKey));
// Страницы компаний: кто подключился в бот и правка страницы (services/listingEdit.service.js).
const companyAdmin = require('../controllers/companyAdmin.controller');
const companyUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: require('../services/listingEdit.service').MAX_BYTES, files: 1, fields: 4 } }).single('file');
const companyImage = (req, res, next) => companyUpload(req, res, err => (err ? res.redirect(`/admin/companies/${Number(req.params.id) || 0}?error=file`) : next()));
router.get('/companies', asyncHandler(companyAdmin.index));
router.get('/companies/:id', asyncHandler(companyAdmin.show));
router.post('/companies/:id', verifyCsrf, asyncHandler(companyAdmin.save));
router.post('/companies/:id/media', companyImage, verifyCsrf, asyncHandler(companyAdmin.addMedia));
router.post('/companies/:id/media/:mediaId/delete', verifyCsrf, asyncHandler(companyAdmin.removeMedia));
// Компании для обзвона (docs/outreach-prospects.md) — тоже до /outreach/:id.
const prospectAdmin = require('../controllers/prospectAdmin.controller');
router.get('/outreach/prospects', asyncHandler(prospectAdmin.index));
router.get('/outreach/prospects/:id(\\d+)', asyncHandler(prospectAdmin.show));
router.post('/outreach/prospects/:id(\\d+)/call', verifyCsrf, asyncHandler(prospectAdmin.call));
router.post('/outreach/prospects/:id(\\d+)/note', verifyCsrf, asyncHandler(prospectAdmin.note));
router.post('/outreach/prospects/:id(\\d+)/link', verifyCsrf, asyncHandler(prospectAdmin.link));
router.post('/outreach/prospects/:id(\\d+)/delete', verifyCsrf, asyncHandler(prospectAdmin.remove));
router.post('/outreach', verifyCsrf, asyncHandler(outreach.create));
router.get('/outreach/:id', asyncHandler(outreach.show));
router.post('/outreach/:id/sms', verifyCsrf, asyncHandler(outreach.updateSms));
router.post('/outreach/:id/test', verifyCsrf, asyncHandler(outreach.sendTest));
router.post('/outreach/:id/send', verifyCsrf, asyncHandler(outreach.send));
router.post('/outreach/:id/items/:itemId', verifyCsrf, asyncHandler(outreach.updateBody));
router.post('/outreach/:id/items/:itemId/skip', verifyCsrf, asyncHandler(outreach.skip));
const categories = require('../controllers/category.controller');
router.get('/categories', asyncHandler(categories.index));
router.get('/categories/new', asyncHandler(categories.form));
router.get('/categories/:slug', asyncHandler(categories.form));
router.post('/categories', verifyCsrf, asyncHandler(categories.save));
router.post('/categories/:slug', verifyCsrf, asyncHandler(categories.save));
router.post('/categories/:slug/delete', verifyCsrf, asyncHandler(categories.remove));
router.post('/categories/:slug/size-thresholds', verifyCsrf, asyncHandler(categories.saveVanSizes));
// Страницы под рекламу и поиск (/s/<slug>).
const landings = require('../controllers/landing.controller');
router.get('/landings', asyncHandler(landings.index));
router.get('/landings/new', asyncHandler(landings.form));
router.get('/landings/:id(\\d+)', asyncHandler(landings.form));
router.post('/landings', verifyCsrf, asyncHandler(landings.save));
router.post('/landings/:id(\\d+)', verifyCsrf, asyncHandler(landings.save));
router.post('/landings/:id(\\d+)/delete', verifyCsrf, asyncHandler(landings.remove));
// Источники заявок: площадки со своей ссылкой (/go/<code>).
const sources = require('../controllers/trafficSource.controller');
router.get('/sources', asyncHandler(sources.index));
router.post('/sources', verifyCsrf, asyncHandler(sources.create));
router.post('/sources/:id(\\d+)/name', verifyCsrf, asyncHandler(sources.rename));
router.post('/sources/:id(\\d+)/delete', verifyCsrf, asyncHandler(sources.remove));
router.post('/orders/:token/refresh-categories', verifyCsrf, asyncHandler(categories.refreshOrder));
const crm=require('../controllers/crm.controller');
router.get('/processes',asyncHandler(crm.show));
router.post('/crm',verifyCsrf,asyncHandler(crm.create));
router.get('/crm/:id',asyncHandler(crm.card));
router.post('/crm/:id/sent',verifyCsrf,asyncHandler(crm.sent));
router.post('/crm/:id/note',verifyCsrf,asyncHandler(crm.note));
router.post('/managers/:id/plan',verifyCsrf,asyncHandler(crm.plan));

router.post('/logout', verifyCsrf, adminController.logout);

router.get('/', asyncHandler(adminController.overview));

router.get('/masters', asyncHandler(adminController.mastersList));
router.get('/masters/:id', asyncHandler(adminController.masterDetail));
router.post('/masters/:id/update', verifyCsrf, asyncHandler(adminController.updateMaster));
router.post('/masters/:id/messengers', verifyCsrf, asyncHandler(adminController.updateMasterMessengers));
router.post('/masters/:id/display-name', verifyCsrf, asyncHandler(adminController.updateMasterDisplayName));
router.post('/masters/:id/approve', verifyCsrf, asyncHandler(adminController.approveMaster));
router.post('/masters/:id/unapprove', verifyCsrf, asyncHandler(adminController.unapproveMaster));
router.post('/masters/:id/ban', verifyCsrf, asyncHandler(adminController.banMaster));
router.post('/masters/:id/unban', verifyCsrf, asyncHandler(adminController.unbanMaster));
router.post('/masters/:id/paid-mode', verifyCsrf, asyncHandler(adminController.setMasterPaidMode));
router.post('/masters/:id/lead-subscription', verifyCsrf, asyncHandler(adminController.setMasterLeadSubscription));
router.post('/masters/:id/note', verifyCsrf, asyncHandler(adminController.addMasterNote));
router.post('/masters/:id/followup', verifyCsrf, asyncHandler(adminController.setMasterFollowup));
router.post('/masters/:id/delete', verifyCsrf, asyncHandler(adminController.deleteMaster));
router.post('/masters/:id/balance-correction', verifyCsrf, asyncHandler(adminController.correctBalance));

router.get('/receipts', asyncHandler(adminController.receiptsList));
router.post('/receipts/:id/review', verifyCsrf, asyncHandler(adminController.receiptReview));
router.post('/receipts/:id/confirm', verifyCsrf, asyncHandler(adminController.confirmTopup));
router.post('/receipts/:id/cancel', verifyCsrf, asyncHandler(adminController.cancelTopup));
router.post('/receipts/import-statement', statementUpload.single('statement'), verifyCsrf, asyncHandler(adminController.importStatement));
router.post('/receipts/assign-statement-credit', verifyCsrf, asyncHandler(adminController.assignStatementCredit));
router.post('/receipts/dismiss-statement-credit', verifyCsrf, asyncHandler(adminController.dismissStatementCredit));

router.get('/orders', asyncHandler(adminController.ordersList));
router.post('/orders/:token/needs', verifyCsrf, asyncHandler(adminController.saveOrderNeeds));
router.post('/orders/:token/retry-dispatch', verifyCsrf, asyncHandler(adminController.retryDispatch));
router.get('/orders/:token/dispatch', asyncHandler(adminController.dispatchPreview));
router.post('/orders/:token/dispatch', verifyCsrf, asyncHandler(adminController.dispatchOrder));
router.get('/orders/:token', asyncHandler((req, res) => adminController.orderDetail(req, res)));
// Экран заявки — те же действия, что в кабинете менеджера (см. managerPortal.routes.js).
router.post('/orders/:token/preview', verifyCsrf, asyncHandler(adminController.orderPreview));
router.post('/orders/:token/send', verifyCsrf, asyncHandler(adminController.orderSend));
router.post('/orders/:token/newcomers', verifyCsrf, asyncHandler(adminController.orderNewcomers));
router.post('/orders/:token/text', verifyCsrf, asyncHandler(adminController.orderText));
router.post('/orders/:token/note', verifyCsrf, asyncHandler(adminController.orderNote));
router.post('/orders/:token/brief', verifyCsrf, asyncHandler(adminController.orderBrief));
router.post('/orders/:token/vehicle-hint', verifyCsrf, asyncHandler(adminController.orderVehicleHint));
router.post('/orders/:token/tools-hint', verifyCsrf, asyncHandler(adminController.orderToolsHint));
router.post('/orders/:token/retry', verifyCsrf, asyncHandler(adminController.orderRetry));
router.post('/orders/:token/request-revision', verifyCsrf, asyncHandler(adminController.requestOrderRevision));
router.post('/orders/:token/close', verifyCsrf, asyncHandler(adminController.closeOrder));
router.post('/orders/:token/close-category', verifyCsrf, asyncHandler(adminController.closeOrderCategory));
router.post('/orders/:token/delete', verifyCsrf, asyncHandler(adminController.deleteOrder));

router.get('/reviews', asyncHandler(adminController.reviewsQueue));
router.post('/reviews/:id/approve', verifyCsrf, asyncHandler(adminController.approveReview));
router.post('/reviews/:id/reject', verifyCsrf, asyncHandler(adminController.rejectReview));

router.get('/consent', asyncHandler(adminController.consentLog));
router.get('/consent/export', asyncHandler(adminController.consentExport));
router.post('/consent/lead-gate', verifyCsrf, asyncHandler(adminController.updateLeadGate));
router.post('/consent/verify-chain', verifyCsrf, asyncHandler(adminController.verifyConsentChain));
// Архив доказательств по номеру или профилю: только администратор, повторный код из SMS, журнал выгрузок.
const evidenceController = require('../controllers/evidence.controller');
router.get('/evidence', asyncHandler(evidenceController.show));
router.post('/evidence/request', verifyCsrf, asyncHandler(evidenceController.request));
router.post('/evidence/download', verifyCsrf, asyncHandler(evidenceController.download));
router.get('/evidence/receipt/:id', asyncHandler(evidenceController.receipt));

router.get('/legal', asyncHandler(adminController.legalPage));
router.post('/legal/terms', verifyCsrf, asyncHandler(adminController.updateLegalTerms));
router.post('/legal/privacy', verifyCsrf, asyncHandler(adminController.updateLegalPrivacy));

router.get('/support', asyncHandler(adminController.supportList));
router.get('/support/:masterId', asyncHandler(adminController.supportThread));
router.post('/support/:masterId/reply', verifyCsrf, asyncHandler(adminController.supportReply));

router.get('/promo', asyncHandler(adminController.promoList));
router.post('/promo', verifyCsrf, asyncHandler(adminController.promoCreate));
router.get('/promo/:code', asyncHandler(adminController.promoDetail));
router.post('/promo/:id/toggle', verifyCsrf, asyncHandler(adminController.promoToggle));

router.get('/partner-payouts', asyncHandler(require('../controllers/partner.controller').show));
router.post('/managers/:id/partner-link', verifyCsrf, asyncHandler(require('../controllers/partner.controller').createLink));
router.post('/managers/:id/partner-rate', verifyCsrf, asyncHandler(require('../controllers/partner.controller').setRate));
router.post('/managers/:id/partner-bind', verifyCsrf, asyncHandler(require('../controllers/partner.controller').bind));
router.post('/managers/:id/partner-payment', verifyCsrf, asyncHandler(require('../controllers/partner.controller').pay));
router.post('/managers/:id/partner-payment/:paymentId/void', verifyCsrf, asyncHandler(require('../controllers/partner.controller').voidPayment));
router.get('/managers', asyncHandler(adminController.managersList));
router.post('/managers/:id/web-access', verifyCsrf, asyncHandler(async (req,res) => {
  try {
    await require('../services/managerPortal.service').provision(req.params.id,req.body.login,req.body.password,req.body.enabled === 'on');
    res.redirect('/admin/managers/'+encodeURIComponent(req.params.id));
  } catch(e) { if (!e.status) throw e; res.status(e.status).render('manager/error',{error:e.message}); }
}));
router.post('/managers', verifyCsrf, asyncHandler(adminController.managerCreate));
router.get('/managers/:id', asyncHandler(adminController.managerDetail));
router.post('/managers/:id/update', verifyCsrf, asyncHandler(adminController.managerUpdate));
router.post('/managers/:id/client-link', verifyCsrf, asyncHandler(adminController.managerClientLink));
router.post('/masters/:id/assign-manager', verifyCsrf, asyncHandler(adminController.assignManager));

router.post('/settings/welcome-bonus', verifyCsrf, asyncHandler(adminController.updateWelcomeBonus));
router.post('/settings/order-code-autofill', verifyCsrf, asyncHandler(adminController.updateOrderCodeAutofill));
router.post('/settings/review-request', verifyCsrf, asyncHandler(adminController.updateReviewRequestSms));
router.post('/settings/open-contacts', verifyCsrf, asyncHandler(adminController.updateCatalogOpenContacts));
router.post('/settings/payment-details', verifyCsrf, asyncHandler(adminController.updatePaymentDetails));
const technicalController = require('../controllers/technical.controller');
router.get('/settings/technical', asyncHandler(technicalController.show));
router.post('/settings/technical', verifyCsrf, asyncHandler(technicalController.update));
router.get('/settings', asyncHandler(adminController.settingsPage));
router.post('/settings/lead-price', verifyCsrf, asyncHandler(adminController.updateLeadPrice));
router.post('/settings/catalog-call-price', verifyCsrf, asyncHandler(adminController.updateCatalogCallPrice));

module.exports = router;
