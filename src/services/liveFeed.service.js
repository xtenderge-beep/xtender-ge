const axios = require('axios');
const redis = require('../config/redis');

// Лента посетителей в Telegram в реальном времени (отдельный бот, не рабочий бот модерации).
// Включается двумя переменными: LIVE_FEED_BOT_TOKEN и LIVE_FEED_CHAT_ID; без них молчит.
// Работает внутри сайта, поэтому идёт круглосуточно, пока работает сайт. Отдельного процесса нет.
// Читается сверху вниз: Источник → Ключ → Страница → Смотрит карточку → Нажал «Позвонить» / WhatsApp.
// Что отправляется: сокращённый код гостя (4 знака от хэша дня), источник и ключ из ссылки, страницы, карточки,
// нажатия на связь и созданные заявки. Телефонов и IP нет. Сотрудники (метка xt_staff) и роботы в ленту не попадают.
// Одна «нить» на гостя: первое событие создаёт сообщение, остальные приходят ответами на него.
// Раз в сутки в 21:00 (Тбилиси) приходит «Итог дня» из счётчиков в Redis.

const THREAD_TTL = 30 * 60; // секунд тишины, после чего гость считается новым визитом
const MIN_GAP_MS = 1100; // Telegram позволяет примерно сообщение в секунду в один чат
const QUEUE_LIMIT = 150;
const DIGEST_HOUR = 21;
const LINE = '━━━━━━━━━━━━';

const queue = [];
let working = false;
let dropped = 0;

function config() {
  const token = process.env.LIVE_FEED_BOT_TOKEN, chatId = process.env.LIVE_FEED_CHAT_ID;
  if (!token || !chatId) return null;
  return { token, chatId };
}
const isEnabled = () => Boolean(config());

const esc = value => String(value ?? '').replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]);
const short = visitor => String(visitor || '').slice(0, 4);
const COUNTRY = { GE: '🇬🇪', RU: '🇷🇺', US: '🇺🇸', UA: '🇺🇦', AM: '🇦🇲', AZ: '🇦🇿', TR: '🇹🇷', DE: '🇩🇪', GB: '🇬🇧' };
const DEVICE = { mobile: '📱 Телефон', tablet: '📱 Планшет', desktop: '💻 Компьютер' };
// Кнопки связи: как называем в ленте.
const CHANNEL = {
  call: ['📞', 'Позвонить'], whatsapp: ['💬', 'WhatsApp'], viber: ['💬', 'Viber'], telegram: ['✈️', 'Telegram'],
  facebook: ['📘', 'Facebook'], messenger: ['💬', 'Messenger'], show: ['👁', 'Показать номер'],
};
const channelName = channel => (CHANNEL[String(channel).split(':')[0]] || ['🖱', String(channel || 'кнопка')])[1];
const channelIcon = channel => (CHANNEL[String(channel).split(':')[0]] || ['🖱'])[0];
const channelLabel = channel => channelIcon(channel) + ' ' + esc(channelName(channel));

const baseUrl = () => String(process.env.BASE_URL || 'https://xtender.ge').replace(/\/$/, '');
const link = (path, text) => '<a href="' + baseUrl() + esc(path) + '">' + esc(text) + '</a>';

// Что за страница. Только известные адреса (без токенов заявок и кабинетов); у карточек — ссылка на саму карточку.
// Третье поле — как карточка называется в «Итоге дня» (нет — это не карточка).
const SECTIONS = [
  [/^\/$/, () => '🏠 Главная'],
  [/^\/s\/([a-z0-9-]{1,80})$/, (m) => '🎯 Страница под рекламу и поиск: ' + link('/s/' + m[1], m[1])],
  [/^\/company\/([a-z0-9-]{1,80})$/, (m) => '🏢 Компания ' + link('/company/' + m[1], m[1]), (m) => 'Компания ' + m[1]],
  [/^\/khelosani\/([A-Za-z0-9_-]{1,40})$/, (m) => '👷 Мастер ' + link('/khelosani/' + m[1], '№' + m[1]), (m) => 'Мастер №' + m[1]],
  [/^\/catalog$/, () => '📚 Каталог компаний'],
  [/^\/catalog\/([a-z0-9-]{1,80})$/, (m) => '📚 Раздел каталога ' + link('/catalog/' + m[1], m[1])],
  [/^\/khelosnebi((?:\/[a-z0-9-]{1,60}){0,4})$/, (m) => '👷 Раздел мастеров ' + link('/khelosnebi' + m[1], m[1] || 'все')],
  [/^\/fasebi\/([a-z0-9-]{1,80})$/, (m) => '💰 Цены: ' + link('/fasebi/' + m[1], m[1])],
  [/^\/search$/, (m, q) => '🔎 Поиск' + (q ? ': «' + esc(q) + '»' : '')],
  [/^\/find$/, () => '🔎 Подбор мастера'],
  [/^\/join$/, () => '➕ Регистрация исполнителя'],
  [/^\/guides\/request$/, () => '📖 Гайд «Как оставить заявку»'],
  [/^\/(terms|privacy)$/, (m) => (m[1] === 'terms' ? '📜 Оферта' : '📜 Политика конфиденциальности')],
];

function matchPage(rawPath) {
  let path = String(rawPath || '/').split(/[?#]/)[0].replace(/\/{2,}/g, '/').replace(/^\/(ru|en)(?=\/|$)/, '') || '/';
  if (path.length > 1) path = path.replace(/\/$/, '');
  for (const section of SECTIONS) {
    const m = section[0].exec(path);
    if (m) return { m, make: section[1], card: section[2] };
  }
  return null;
}

// Строка про страницу. Карточка компании или мастера — «👁 Смотрит карточку», остальное — «📄 Страница».
function describePage(rawPath, query, fallback) {
  const hit = matchPage(rawPath);
  if (!hit) return '📄 Страница: ' + esc(fallback || 'другая');
  return (hit.card ? '👁 Смотрит карточку: ' : '📄 Страница: ') + hit.make(hit.m, query);
}
const cardName = rawPath => { const hit = matchPage(rawPath); return hit && hit.card ? hit.card(hit.m) : null; };

// Строка про нажатие: что нажал, где, чем кончилось.
function clickLine(channel, where, outcome) {
  return `${channelIcon(channel)} <b>НАЖАЛ «${esc(channelName(channel))}»</b>\n   Где: ${where}\n   ${outcome}`;
}
const OPENED = '✅ Номер открыт';
const NEEDS_CODE = '⏳ Номер пока закрыт: просим код из SMS';

// Первое сообщение нити: откуда пришёл, по какому ключу, с чего устройства.
function sourceName(info) {
  const src = info.source ? String(info.source) : '';
  const pretty = src ? src.charAt(0).toUpperCase() + src.slice(1) : (info.gclid ? 'Google (реклама)' : 'Прямой заход');
  return esc(pretty) + (info.campaign ? ' · кампания «' + esc(info.campaign) + '»' : '');
}
function headerText(visitor, info) {
  const lines = [`🆕 <b>Новый гость · ${esc(short(visitor))}</b>`, LINE, '📍 <b>Источник:</b> ' + sourceName(info)];
  if (info.term) lines.push('🔑 <b>Ключ:</b> ' + esc(info.term));
  else if (info.gclid) lines.push('🔑 <b>Ключ:</b> Google не передал (нужна метка utm_term={keyword} в ссылке объявления)');
  const tail = [DEVICE[info.device] || '', info.browser, COUNTRY[info.country] || info.country, info.lang].filter(Boolean).join(' · ');
  if (tail) lines.push(tail);
  lines.push(LINE);
  return lines.join('\n');
}

// Счётчики дня для «Итога дня»: хранятся в Redis три дня, личных данных нет.
const tbilisiDate = ms => new Date(ms + 4 * 3600000).toISOString().slice(0, 10);
async function tally(...fields) {
  const key = 'livefeed:day:' + tbilisiDate(Date.now());
  for (const field of fields.filter(Boolean)) await redis.hincrby(key, String(field).slice(0, 120), 1).catch(() => {});
  await redis.expire(key, 3 * 86400).catch(() => {});
}

async function tg(cfg, method, payload) {
  return axios.post(`https://api.telegram.org/bot${cfg.token}/${method}`, payload, { timeout: 10000 });
}

async function deliver(item) {
  const cfg = config();
  if (!cfg) return;
  const key = 'livefeed:thread:' + item.visitor;
  const state = await redis.get(key).catch(() => null);
  const thread = state ? JSON.parse(state) : null;
  let text = item.text;
  const payload = { chat_id: cfg.chatId, parse_mode: 'HTML', disable_web_page_preview: true, disable_notification: !item.loud };
  if (thread && thread.mid) {
    payload.reply_to_message_id = thread.mid;
    payload.allow_sending_without_reply = true;
  } else {
    const info = item.info || {};
    text = headerText(item.visitor, info) + (item.text ? '\n' + item.text : '');
    await tally('visits', 'src:' + sourceName(info).replace(/ · кампания.*$/, ''), info.term && 'key:' + info.term);
  }
  payload.text = text;
  const { data } = await tg(cfg, 'sendMessage', payload);
  const mid = thread && thread.mid ? thread.mid : data?.result?.message_id;
  await redis.set(key, JSON.stringify({ mid }), 'EX', THREAD_TTL).catch(() => {});
}

async function work() {
  if (working) return;
  working = true;
  try {
    while (queue.length) {
      const item = queue.shift();
      try {
        await deliver(item);
      } catch (err) {
        const wait = Number(err.response?.data?.parameters?.retry_after);
        if (wait > 0 && wait < 60) { queue.unshift(item); await new Promise(r => setTimeout(r, wait * 1000)); continue; }
        console.error('[live-feed]', err.response?.data?.description || err.message);
      }
      if (dropped && !queue.length) {
        const cfg = config(), count = dropped;
        dropped = 0;
        if (cfg) await tg(cfg, 'sendMessage', { chat_id: cfg.chatId, text: `⚠️ Из-за наплыва пропущено событий: ${count}`, disable_notification: true }).catch(() => {});
      }
      await new Promise(r => setTimeout(r, MIN_GAP_MS));
    }
  } finally { working = false; }
}

// Поставить событие в очередь. Ничего не ждёт и не бросает ошибок: лента не должна замедлять сайт.
function push(visitor, text, { info, loud = false } = {}) {
  if (!isEnabled() || !visitor) return;
  if (queue.length >= QUEUE_LIMIT) { queue.shift(); dropped++; }
  queue.push({ visitor, text, info, loud });
  work().catch(err => console.error('[live-feed]', err.message));
}

async function isStaff(visitor) {
  return Boolean(await redis.get('livefeed:staff:' + visitor).catch(() => null));
}

// Просмотр страницы (из siteAnalytics.record). Первый — открывает нить, следующие — ответы в ней.
async function pageview({ visitor, staff, page: pageType, path, query, source, campaign, term, gclid, device, browser, country, lang }) {
  if (!isEnabled()) return;
  if (staff) { await redis.set('livefeed:staff:' + visitor, '1', 'EX', 2 * 86400).catch(() => {}); return; }
  if (await isStaff(visitor)) return;
  const page = describePage(path, query, require('./siteAnalytics.service').PAGE_LABELS[pageType]);
  const card = cardName(path);
  if (card) tally('card:' + card).catch(() => {});
  push(visitor, page, { info: { source, campaign, term, gclid, device, browser, country, lang } });
}

// Действие гостя вне просмотра страницы: нажатие в каталоге, заявка, регистрация.
// count — что записать в «Итог дня»: { click: 'call', where: 'Компания megobroba' } или { order: true }.
async function action(visitor, text, { loud = false, count } = {}) {
  if (!isEnabled() || !visitor || await isStaff(visitor)) return;
  if (count) {
    // Одно нажатие = одна запись: просьба кода и открытие после кода — одно и то же нажатие (метка на 10 минут).
    let first = true;
    if (count.click) {
      const mark = `livefeed:gate:${visitor}:${count.click}:${count.where || ''}`;
      if (count.gate) await redis.set(mark, '1', 'EX', 600).catch(() => {});
      else if (await redis.get(mark).catch(() => null)) { first = false; await redis.del(mark).catch(() => {}); }
    }
    tally(count.click && first && 'click:' + channelName(count.click), count.click && count.opened && 'open:' + channelName(count.click),
      count.click && first && count.where && 'clickcard:' + count.where, count.order && 'orders', count.signup && 'signups').catch(() => {});
  }
  push(visitor, text, { loud });
}

// События из запросов (каталог, заявка, регистрация): код гостя считается так же, как для просмотров.
// Ничего не ждёт и не бросает ошибок, чтобы не влиять на ответ сайта.
function fromRequest(req, build, opts) {
  if (!isEnabled()) return;
  (async () => {
    const visitor = await require('./siteAnalytics.service').visitorOf(
      req.headers['cf-connecting-ip'] || req.ip, String(req.headers['user-agent'] || '').slice(0, 400));
    const text = await build();
    if (visitor && text) await action(visitor, text, opts);
  })().catch(err => console.error('[live-feed]', err.message));
}

// Карточка исполнителя в каталоге: имя и раздел показываем, телефон гостя и исполнителя не отправляем.
async function masterLabel(masterId) {
  const master = await require('./master.service').getMasterById(masterId).catch(() => null);
  return master ? '«' + esc(master.name) + '»' + (master.category ? ' (' + esc(master.category) + ')' : '') : '№' + esc(masterId);
}

// «Итог дня»: сколько визитов, откуда, по каким ключам, какие карточки смотрели, куда нажимали.
function topOf(counts, prefix, limit = 5) {
  return Object.entries(counts).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), Number(v)])
    .sort((a, b) => b[1] - a[1]).slice(0, limit);
}
async function digestText(date) {
  const counts = (await redis.hgetall('livefeed:day:' + date).catch(() => null)) || {};
  const list = (rows, empty) => (rows.length ? rows.map(([name, n]) => `   • ${esc(name)}: ${n}`).join('\n') : '   ' + empty);
  const clicks = topOf(counts, 'click:', 10), opened = topOf(counts, 'open:', 10);
  return [`📊 <b>Итог дня ${esc(date.split('-').reverse().join('.'))}</b>`, LINE,
    `👥 Визитов: <b>${Number(counts.visits || 0)}</b>`,
    '📍 <b>Откуда пришли:</b>', list(topOf(counts, 'src:'), 'нет данных'),
    '🔑 <b>По каким ключам:</b>', list(topOf(counts, 'key:'), 'ключи не передавались'),
    '👁 <b>Какие карточки смотрели:</b>', list(topOf(counts, 'card:', 8), 'пока никто'),
    '🔥 <b>Нажали «связаться»:</b>', list(clicks, 'пока никто'),
    '✅ <b>Из них открыли номер:</b>', list(opened, 'пока никто'),
    '🏆 <b>На какие карточки нажимали чаще:</b>', list(topOf(counts, 'clickcard:', 5), 'пока никто'),
    `📝 Заявок: <b>${Number(counts.orders || 0)}</b> · 👷 Регистраций исполнителей: <b>${Number(counts.signups || 0)}</b>`].join('\n');
}
async function sendDigest(date) {
  const cfg = config();
  if (!cfg) return;
  await tg(cfg, 'sendMessage', { chat_id: cfg.chatId, parse_mode: 'HTML', text: await digestText(date) });
}

// Раз в минуту проверяем время: после 21:00 по Тбилиси «Итог дня» уходит один раз (метка в Redis от повторов).
function start() {
  if (!isEnabled()) return;
  const tick = async () => {
    const now = Date.now();
    if (new Date(now + 4 * 3600000).getUTCHours() < DIGEST_HOUR) return;
    const date = tbilisiDate(now);
    if (await redis.set('livefeed:digest:' + date, '1', 'EX', 2 * 86400, 'NX')) await sendDigest(date);
  };
  setInterval(() => tick().catch(err => console.error('[live-feed] digest:', err.message)), 60 * 1000).unref();
}

module.exports = { describePage, cardName, clickLine, OPENED, NEEDS_CODE, link, isEnabled, pageview, action, fromRequest, masterLabel,
  channelLabel, short, digestText, sendDigest, start, _queue: queue };
