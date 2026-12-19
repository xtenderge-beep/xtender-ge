// /admin/companies: кто подключился в бот и правка страницы компании модератором (services/listingEdit.service.js).
const edits = require('../services/listingEdit.service');
const terms = require('../config/catalog-terms');
const LOGOS = require('../config/company-logos');

const NOTICES = { saved: 'Сохранено. Страница уже обновлена.', half: 'Сохранено, но перевод не получился: проверьте остальные языки.', added: 'Картинка добавлена на страницу.', removed: 'Картинка убрана.' };
const ERRORS = {
  phone: 'Не понял номер телефона.', phone_taken: 'Этот номер уже записан за другой компанией.',
  phone_in_text: 'Уберите номер телефона из описания: посетитель открывает его только после SMS.',
  file: 'Нужна картинка JPG, PNG или WebP до 2,5 МБ.', limit: `Уже ${edits.MAX_PHOTOS} фото: уберите лишние.`, kind: 'Не понял, что это за картинка.',
};
const json = (value, fallback) => {
  if (value && typeof value === 'object') return value;
  try { return JSON.parse(value) ?? fallback; } catch (_) { return fallback; }
};
const page = (id, key, value) => `/admin/companies/${id}?${key}=${value}`;

exports.index = async (req, res) => {
  const q = String(req.query.q || '').slice(0, 100);
  res.render('admin/companies', { connected: await edits.connected(), found: await edits.search(q), q });
};

// Что стоит в форме: из карточки или (после отказа в сохранении) из только что набранного.
function formOf(row) {
  return { name: row.display_name || '', typedPhone: row.phone || '', facts: json(row.facts, {}), services: json(row.services, []), about: edits.shownAbout(row) };
}

async function render(res, row, { draft = null, error = null, notice = null } = {}) {
  const media = (await edits.media()).get(row.id) || { logo: null, photos: [] };
  // Карточки может не быть на сайте: не выложена, скрыта или компания зарегистрировалась сама (тогда у неё своя страница).
  const shown = Boolean(row.slug && row.listed_at && await require('../services/listing.service').rowBySlug(row.slug));
  res.render('admin/company', {
    c: row, form: draft || formOf(row), media, logo: media.logo || LOGOS[row.slug] || null,
    owners: (await edits.connected()).filter(o => o.prospect_id === row.id),
    terms, services: await require('../services/providerDraft.service').services(),
    url: shown ? `/ru/company/${row.slug}` : null,
    autoWhatsapp: Boolean(require('../services/ownerSms.service').mobileOf(row)),
    flash: { error, notice },
  });
}

exports.show = async (req, res, next) => {
  const row = await edits.get(req.params.id);
  if (!row) return next();
  const pick = (dict, key) => (typeof key === 'string' && Object.hasOwn(dict, key) ? dict[key] : null);
  return render(res, row, { error: pick(ERRORS, req.query.error), notice: pick(NOTICES, req.query.notice) });
};

exports.save = async (req, res, next) => {
  const result = await edits.save(req.params.id, req.body || {});
  if (result.error === 'not_found') return next();
  // При отказе не перенаправляем: набранное остаётся в полях.
  if (result.error) return render(res, await edits.get(req.params.id), { draft: result.draft, error: ERRORS[result.error] });
  return res.redirect(page(Number(req.params.id), 'notice', result.translationFailed ? 'half' : 'saved'));
};

exports.addMedia = async (req, res, next) => {
  const result = await edits.addMedia(req.params.id, req.body.kind, req.file && req.file.buffer);
  if (result.error === 'not_found') return next();
  return res.redirect(page(Number(req.params.id), result.error ? 'error' : 'notice', result.error || 'added'));
};

exports.removeMedia = async (req, res) => {
  await edits.removeMedia(req.params.mediaId, req.params.id);
  res.redirect(page(Number(req.params.id), 'notice', 'removed'));
};
