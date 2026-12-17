const axios = require('axios');
const redis = require('../config/redis');

// Лента посетителей в Telegram в реальном времени (отдельный бот, не рабочий бот модерации).
// Включается двумя переменными: LIVE_FEED_BOT_TOKEN и LIVE_FEED_CHAT_ID; без них молчит.
// Работает внутри сайта, поэтому идёт круглосуточно, пока работает сайт. Отдельного процесса нет.
// Человек узнаётся по куки xt_v (ставится, только пока лента включена): одно сообщение на человека, оно растёт по ходу пути:
// зашёл → искал «…» → открыл карточку X → нажал «Позвонить» / WhatsApp. Вернувшегося видно: «визит №3, впервые 15.12».
// Что отправляется: сокращённый код гостя (4 знака от хэша дня), источник и ключ из ссылки, страницы, карточки,
// нажатия на связь и созданные заявки. Телефонов и IP нет. Сотрудники (метка xt_staff) и роботы в ленту не попадают.
// Важные события (нажатие связи, заявка) дополнительно приходят коротким сообщением со звуком — правка сообщения не звенит.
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
  [/^\/company\/([a-z0-9-]{1,80})$/, (m) => '🏢 компания ' + link('/company/' + m[1], m[1]), (m) => 'Компания ' + m[1]],
  [/^\/khelosani\/([A-Za-z0-9_-]{1,40})$/, (m) => '👷 мастер ' + link('/khelosani/' + m[1], '№' + m[1]), (m) => 'Мастер №' + m[1]],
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
  if (!hit) return '📄 ' + esc(fallback || 'Другая страница');
  return (hit.card ? '👁 Карточка: ' : '') + hit.make(hit.m, query);
}
const cardName = rawPath => { const hit = matchPage(rawPath); return hit && hit.card ? hit.card(hit.m) : null; };

// Строка про нажатие в пути человека: что нажал, где, чем кончилось.
function clickLine(channel, where, outcome) {
  return `${channelIcon(channel)} <b>Нажал «${esc(channelName(channel))}»</b> · ${where} → ${outcome}`;
}
const OPENED = '✅ номер открыт';
const NEEDS_CODE = '⏳ просим код из SMS';

// Первое сообщение нити: откуда пришёл, по какому ключу, с чего устройства.
function sourceName(info) {
  const src = info.source ? String(info.source) : '';
  const pretty = src ? src.charAt(0).toUpperCase() + src.slice(1) : (info.gclid ? 'Google (реклама)' : 'Прямой заход');
  return esc(pretty) + (info.campaign ? ' · кампания «' + esc(info.campaign) + '»' : '');
}
function headerText(visitor, info, who) {
  const title = who && who.visits > 1
    ? `🔁 <b>Вернулся · гость ${esc(short(visitor))}</b> · визит №${who.visits}, впервые ${esc(who.first)}`
    : `🆕 <b>Новый гость · ${esc(short(visitor))}</b>`;
  const lines = [title, LINE, '📍 <b>Источник:</b> ' + sourceName(info)];
  if (info.term) lines.push('🔑 <b>Ключ:</b> ' + esc(info.term));
  else if (info.gclid) lines.push('🔑 <b>Ключ:</b> Google не передал (нужна метка utm_term={keyword} в ссылке объявления)');
  const tail = [DEVICE[info.device] || '', info.browser, COUNTRY[info.country] || info.country, info.lang].filter(Boolean).join(' · ');
  if (tail) lines.push(tail);
  lines.push(LINE, '<b>Путь:</b>');
  return lines.join('\n');
}
const clock = () => new Date(Date.now() + 4 * 3600000).toISOString().slice(11, 16);
// Сообщение целиком: шапка и пронумерованный путь; очень длинный путь сокращаем с середины (лимит Telegram — 4096 знаков).
function render(header, steps) {
  const rows = steps.map((step, i) => `${i + 1}. <code>${step.at}</code> ${step.text}`);
  let body = rows.join('\n');
  while (header.length + body.length > 3800 && rows.length > 6) {
    rows.splice(2, 1);
    body = rows.slice(0, 2).join('\n') + '\n… <i>часть шагов скрыта</i>\n' + rows.slice(2).join('\n');
  }
  return header + '\n' + body;
}

// Кто это: по куки xt_v человек узнаётся в разные дни. Запись «визитов» живёт 400 дней, личных данных в ней нет.
const WHO_TTL = 400 * 86400;
async function noteVisit(visitor) {
  const key = 'livefeed:who:' + visitor;
  const old = JSON.parse((await redis.get(key).catch(() => null)) || 'null');
  const who = old ? { first: old.first, visits: old.visits + 1 } : { first: tbilisiDate(Date.now()).slice(5).split('-').reverse().join('.'), visits: 1 };
  await redis.set(key, JSON.stringify(who), 'EX', WHO_TTL).catch(() => {});
  return who;
}

// Счётчики дня для «Итога дня»: хранятся в Redis три дня, личных данных нет.
const tbilisiDate = ms => new Date(ms + 4 * 3600000).toISOString().slice(0, 10);
async function tally(...fields) {
  const key = 'livefeed:day:' + tbilisiDate(Date.now());
  for (const field of fields.filter(Boolean)) await redis.hincrby(key, String(field).slice(0, 120), 1).catch(() => {});
  await redis.expire(key, 3 * 86400).catch(() => {});
}

// Только IPv4 и повторное соединение: с Railway Telegram иногда не отвечает по IPv6 и обрывает первое соединение
// (в логе «ETIMEDOUT … ENETUNREACH»), без этого событие терялось.
const agent = new (require('https').Agent)({ family: 4, keepAlive: true });
async function tg(cfg, method, payload) {
  return axios.post(`https://api.telegram.org/bot${cfg.token}/${method}`, payload, { timeout: 15000, httpsAgent: agent });
}
const RETRY_WAIT_MS = [1500, 5000, 15000];
const isNetworkError = err => !err.response;

const NOT_MODIFIED = /message is not modified/i;
async function deliver(item) {
  const cfg = config();
  if (!cfg) return;
  const key = 'livefeed:thread:' + item.visitor;
  const state = await redis.get(key).catch(() => null);
  let thread = state ? JSON.parse(state) : null;
  const step = { at: clock(), text: (item.first && !thread ? '🚪 Зашёл: ' : '') + item.text };
  const common = { chat_id: cfg.chatId, parse_mode: 'HTML', disable_web_page_preview: true };
  if (thread && thread.mid) {
    // Тот же шаг подряд (перезагрузка страницы) в путь не добавляем.
    if (!thread.steps.length || thread.steps[thread.steps.length - 1].text !== step.text) thread.steps.push(step);
    try {
      await tg(cfg, 'editMessageText', { ...common, message_id: thread.mid, text: render(thread.header, thread.steps) });
    } catch (err) {
      const why = String(err.response?.data?.description || '');
      if (!NOT_MODIFIED.test(why)) {
        if (!/message to edit not found|can't be edited/i.test(why)) throw err;
        thread = null; // сообщение удалили: начинаем путь заново
      }
    }
  }
  if (!thread || !thread.mid) {
    const info = item.info || {}, who = await noteVisit(item.visitor);
    const header = headerText(item.visitor, info, who);
    const steps = [step];
    const { data } = await tg(cfg, 'sendMessage', { ...common, disable_notification: true, text: render(header, steps) });
    thread = { mid: data?.result?.message_id, header, steps };
    await tally('visits', who.visits > 1 ? 'returning' : 'new', 'src:' + sourceName(info).replace(/ · кампания.*$/, ''), info.term && 'key:' + info.term);
  }
  await redis.set(key, JSON.stringify(thread), 'EX', THREAD_TTL).catch(() => {});
  // Правка не звенит: важное (нажал связь, заявка) дополнительно коротким сообщением со звуком, ответом на путь человека.
  if (item.loud) {
    await tg(cfg, 'sendMessage', { ...common, reply_to_message_id: thread.mid, allow_sending_without_reply: true,
      text: `🔔 <b>Гость ${esc(short(item.visitor))}</b>: ${item.text}` });
  }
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
        // Сеть не дошла до Telegram — пробуем ещё до трёх раз с паузой, событие не теряем.
        item.tries = (item.tries || 0) + 1;
        if (isNetworkError(err) && item.tries <= RETRY_WAIT_MS.length) {
          queue.unshift(item);
          await new Promise(r => setTimeout(r, RETRY_WAIT_MS[item.tries - 1]));
          continue;
        }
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
function push(visitor, text, { info, loud = false, first = false } = {}) {
  if (!isEnabled() || !visitor) return;
  if (queue.length >= QUEUE_LIMIT) { queue.shift(); dropped++; }
  queue.push({ visitor, text, info, loud, first });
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
  push(visitor, page, { info: { source, campaign, term, gclid, device, browser, country, lang }, first: true });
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

// Куки человека: случайный код, ставится только пока лента включена и только людям (не роботам).
const COOKIE = 'xt_v';
const cookieId = req => (/^[a-f0-9]{16}$/.test(req.cookies?.[COOKIE] || '') ? req.cookies[COOKIE] : null);
function identify(req, res) {
  if (!isEnabled()) return null;
  let id = cookieId(req);
  if (!id) {
    id = require('crypto').randomBytes(8).toString('hex');
    res.cookie(COOKIE, id, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 400 * 86400 * 1000 });
  }
  return id;
}

// События из запросов (каталог, заявка, регистрация): код гостя считается так же, как для просмотров.
// Ничего не ждёт и не бросает ошибок, чтобы не влиять на ответ сайта.
function fromRequest(req, build, opts) {
  if (!isEnabled()) return;
  (async () => {
    const visitor = cookieId(req) || await require('./siteAnalytics.service').visitorOf(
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
    `👥 Визитов: <b>${Number(counts.visits || 0)}</b> (новых ${Number(counts.new || 0)}, вернувшихся ${Number(counts.returning || 0)})`,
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

module.exports = { identify, describePage, cardName, clickLine, OPENED, NEEDS_CODE, link, isEnabled, pageview, action, fromRequest, masterLabel,
  channelLabel, short, digestText, sendDigest, start, _queue: queue };
