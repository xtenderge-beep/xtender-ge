// Журнал шагов владельца компании после нашего SMS/WhatsApp/письма (владелец сайта 2026-12-02): открыл страницу по своей
// ссылке, нажал «Подтвердить страницу», запустил бота, поделился номером, подтвердил данные / попросил заявки, модератор
// одобрил профиль. Каждый шаг пишется один раз на компанию (повторы и вторые открытия не считаем). Личных данных нет:
// ни номеров, ни имён, ни адресов — только компания, шаг, канал ссылки и короткая пометка.
// Читает GET /api/outreach/owner-events?since= (ключ «Анкеты от бота»), новые шаги со страницы — строкой модератору в Telegram.
const pool = require('../config/db');

// Шаг → номер по порядку и строка для модератора.
const STEPS = {
  page_open: { n: 1, text: e => `открыл страницу${CHANNEL_TEXT[e.channel] ? ' из ' + CHANNEL_TEXT[e.channel] : ''}` },
  claim_click: { n: 2, text: e => `нажал на странице кнопку подтверждения (${CLICK_TEXT[e.detail] || e.detail}) — это ещё не подтверждение` },
  claim_form: { n: 2, text: () => 'оставил номер, просит перезвонить для подтверждения' },
  bot_start: { n: 3, text: () => 'запустил бота владельцев' },
  sms_sent: { n: 3, text: () => 'запросил код по SMS на номер компании' },
  phone_shared: { n: 4, text: e => e.detail === 'matched' ? 'поделился номером — совпал с номером компании' : 'поделился номером — не совпал, нужно позвонить' },
  sms_verified: { n: 4, text: () => 'ввёл код из SMS — номер компании подтверждён' },
  confirmed: { n: 5, text: () => 'подтвердил, что данные верны' },
  wants_leads: { n: 5, text: () => 'хочет получать заявки' },
  remove_request: { n: 5, text: () => 'просит удалить страницу' },
  page_confirmed: { n: 6, text: () => 'модератор подтвердил страницу' },
  approved: { n: 6, text: () => 'модератор одобрил профиль' },
};
const CHANNELS = { sms: 'sms', wa: 'wa', mail: 'mail' };
const CHANNEL_TEXT = { sms: 'SMS', wa: 'WhatsApp', mail: 'письма' };
const CLICK_TEXT = { top: 'верхняя кнопка Telegram', sms: 'верхняя кнопка SMS', bottom: 'нижняя кнопка Telegram', call: '«нет Telegram, перезвоните»' };
// Со страницы приходят только эти шаги; шаги бота, SMS-кода и модератора пишет сервер.
const PAGE_STEPS = { page_open: [''], claim_click: ['top', 'sms', 'bottom', 'call'] };
// Сканеры ссылок, превью мессенджеров и роботы — не человек.
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|viber|skype|slack|discord|curl|wget|python|java\/|go-http|okhttp|axios|node-fetch|headless|lighthouse|phantom|scanner|monitor/i;

const isBot = ua => !ua || BOT_UA.test(String(ua));
// utm_source=sms-own-davitiani → 'sms', только если адрес в метке совпадает со страницей.
function channelOf(utm, slug) {
  const m = /^(sms|wa|mail)-own-([a-z0-9-]+)$/.exec(String(utm || ''));
  return m && m[2] === slug ? CHANNELS[m[1]] : '';
}

const time = at => new Date(at).toLocaleTimeString('ru-RU', { timeZone: 'Asia/Tbilisi', hour: '2-digit', minute: '2-digit' });
const line = (company, e) => `${company}: ${STEPS[e.step].text(e)}, ${time(e.created_at)}`;

// Записать шаг; true — новый (такой ещё не было). notify — строка модератору (для шагов, о которых он иначе не узнает).
async function record(prospectId, step, { channel = '', detail = '', notify = false } = {}) {
  if (!prospectId || !STEPS[step]) return false;
  const values = [prospectId, step, CHANNELS[channel] || '', String(detail || '').slice(0, 24)];
  try {
    // Такой шаг уже есть — не пишем. Одновременную вторую запись остановит уникальный индекс (ошибка 23505 ниже).
    if ((await pool.query('SELECT 1 AS x FROM owner_events WHERE prospect_id = $1 AND step = $2 AND channel = $3 AND detail = $4', values)).rows.length) return false;
    const saved = (await pool.query('INSERT INTO owner_events (prospect_id, step, channel, detail) VALUES ($1, $2, $3, $4) RETURNING id, step, channel, detail, created_at', values)).rows[0];
    if (notify) {
      const p = (await pool.query('SELECT slug, COALESCE(display_name, name) AS company FROM outreach_prospects WHERE id = $1', [prospectId])).rows[0];
      if (p) await require('./telegram.service').notifyModeratorText(line(p.company, saved));
    }
    return true;
  } catch (err) {
    // Журнал никогда не ломает страницу, бота или одобрение.
    if (err.code !== '23505') console.error('owner events:', err.message);
    return false;
  }
}

// Шаг со страницы компании (скрипт в listing.ejs). Робот, чужая метка или неизвестный шаг — тихо пропускаем.
async function fromPage(slug, { step, detail = '', utm = '', ua = '' } = {}) {
  if (!PAGE_STEPS[step] || !PAGE_STEPS[step].includes(detail) || isBot(ua)) return false;
  if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return false;
  const channel = channelOf(utm, slug);
  // Открытие считаем только по нашей ссылке: остальные открытия — обычные посетители.
  if (step === 'page_open' && !channel) return false;
  const p = (await pool.query('SELECT id FROM outreach_prospects WHERE slug = $1 AND removed_at IS NULL', [slug])).rows[0];
  if (!p) return false;
  return record(p.id, step, { channel, detail, notify: true });
}

// Модератор одобрил профиль: компания та же, если совпадает номер или адрес страницы.
async function onMasterApproved(master) {
  if (!master) return;
  try {
    const find = async (column, value) => value ? (await pool.query(`SELECT id FROM outreach_prospects WHERE ${column} = $1 ORDER BY id LIMIT 1`, [value])).rows[0] : null;
    const p = await find('phone', master.phone) || await find('slug', master.public_slug);
    if (p) await record(p.id, 'approved');
  } catch (err) { console.error('owner events:', err.message); }
}

// Выдача для скрипта переговоров: шаги после since (ISO), по порядку, до 1000 за раз.
async function since(value) {
  const from = new Date(value);
  if (!value || Number.isNaN(from.getTime())) throw require('./providerDraft.service').fail('invalid_field', 'Query "since" must be an ISO date, e.g. 2026-12-02T00:00:00Z.', 400, { field: 'since' });
  const rows = (await pool.query(`SELECT e.id, e.step, e.channel, e.detail, e.created_at, p.slug, COALESCE(p.display_name, p.name) AS company
    FROM owner_events e JOIN outreach_prospects p ON p.id = e.prospect_id WHERE e.created_at > $1 ORDER BY e.created_at, e.id LIMIT 1000`, [from])).rows;
  return rows.map(r => ({ id: r.id, at: new Date(r.created_at).toISOString(), slug: r.slug, company: r.company, step: r.step, step_no: STEPS[r.step].n,
    channel: r.channel || null, detail: r.detail || null, text: line(r.company, r) }));
}

module.exports = { STEPS, isBot, channelOf, record, fromPage, onMasterApproved, since };
