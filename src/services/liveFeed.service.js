const axios = require('axios');
const redis = require('../config/redis');

// Лента посетителей в Telegram в реальном времени (отдельный бот, не рабочий бот модерации).
// Включается двумя переменными: LIVE_FEED_BOT_TOKEN и LIVE_FEED_CHAT_ID; без них молчит.
// Работает внутри сайта, поэтому идёт круглосуточно, пока работает сайт. Отдельного процесса нет.
// Что отправляется: сокращённый код гостя (4 знака от хэша дня), источник и ключевое слово из ссылки,
// страница, устройство, страна, нажатия в каталоге и созданные заявки. Телефонов и IP нет.
// Сотрудники (метка xt_staff в браузере) и роботы в ленту не попадают.
// Одна «нить» на гостя: первое событие создаёт сообщение, остальные приходят ответами на него.

const THREAD_TTL = 30 * 60; // секунд тишины, после чего гость считается новым визитом
const MIN_GAP_MS = 1100; // Telegram позволяет примерно сообщение в секунду в один чат
const QUEUE_LIMIT = 150;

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
const DEVICE = { mobile: '📱', tablet: '📱', desktop: '💻' };
const CHANNEL = { call: '📞 Позвонить', whatsapp: '💬 WhatsApp', viber: '💬 Viber', telegram: '✈️ Telegram', show: '👁 Показать номер' };

// Что за страница. Только известные адреса (без токенов заявок и кабинетов), у карточек — ссылка на саму карточку.
const SECTIONS = [
  [/^\/$/, () => '🏠 Главная'],
  [/^\/s\/([a-z0-9-]{1,80})$/, (m) => '🎯 Страница под рекламу/поиск: ' + link('/s/' + m[1], m[1])],
  [/^\/company\/([a-z0-9-]{1,80})$/, (m) => '🏢 <b>Карточка компании</b> ' + link('/company/' + m[1], m[1])],
  [/^\/khelosani\/([A-Za-z0-9_-]{1,40})$/, (m) => '👷 <b>Карточка мастера</b> ' + link('/khelosani/' + m[1], '№' + m[1])],
  [/^\/catalog$/, () => '📚 Каталог компаний'],
  [/^\/catalog\/([a-z0-9-]{1,80})$/, (m) => '📚 Раздел каталога ' + link('/catalog/' + m[1], m[1])],
  [/^\/khelosnebi((?:\/[a-z0-9-]{1,60}){0,4})$/, (m) => '👷 Раздел мастеров ' + link('/khelosnebi' + m[1], m[1] || 'все')],
  [/^\/fasebi\/([a-z0-9-]{1,80})$/, (m) => '💰 Цены: ' + link('/fasebi/' + m[1], m[1])],
  [/^\/search$/, (m, q) => '🔎 Поиск' + (q ? ': «' + esc(q) + '»' : '')],
  [/^\/find$/, () => '🔎 Подбор мастера'],
  [/^\/join$/, () => '➕ Регистрация исполнителя'],
  [/^\/guides\/request$/, () => '📖 Гайд «Как оставить заявку»'],
  [/^\/(terms|privacy)$/, (m) => m[1] === 'terms' ? '📜 Оферта' : '📜 Политика конфиденциальности'],
];
const baseUrl = () => String(process.env.BASE_URL || 'https://xtender.ge').replace(/\/$/, '');
const link = (path, text) => '<a href="' + baseUrl() + esc(path) + '">' + esc(text) + '</a>';

function describePage(rawPath, query, fallback) {
  let path = String(rawPath || '/').split(/[?#]/)[0].replace(/\/{2,}/g, '/').replace(/^\/(ru|en)(?=\/|$)/, '') || '/';
  if (path.length > 1) path = path.replace(/\/$/, '');
  for (const [re, make] of SECTIONS) {
    const m = re.exec(path);
    if (m) return make(m, query);
  }
  return '📄 ' + esc(fallback || 'Другая страница');
}

// Первое сообщение нити: откуда пришёл и что открыл.
function headerText(visitor, info) {
  const lines = [`🆕 <b>Гость ${esc(short(visitor))}</b>`];
  const from = [];
  if (info.source) from.push(esc(info.source));
  if (info.campaign) from.push('кампания «' + esc(info.campaign) + '»');
  lines.push('Откуда: ' + (from.length ? from.join(', ') : 'прямой заход' + (info.gclid ? ' (клик по рекламе Google)' : '')));
  if (info.term) lines.push('🔑 Ключ: <b>' + esc(info.term) + '</b>');
  else if (info.gclid) lines.push('🔑 Ключ: Google не передал (нужна метка utm_term={keyword} в ссылке объявления)');
  const tail = [DEVICE[info.device] || '', info.browser, COUNTRY[info.country] || info.country, info.lang].filter(Boolean).join(' · ');
  if (tail) lines.push(tail);
  return lines.join('\n');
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
  } else text = headerText(item.visitor, item.info || {}) + (item.text ? '\n' + item.text : '');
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
  push(visitor, page, { info: { source, campaign, term, gclid, device, browser, country, lang } });
}

// Действие гостя вне просмотра страницы: нажатие в каталоге, заявка, регистрация.
async function action(visitor, text, { loud = false } = {}) {
  if (!isEnabled() || !visitor || await isStaff(visitor)) return;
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

const channelLabel = channel => CHANNEL[channel] || esc(channel || '');

module.exports = { describePage, link, isEnabled, pageview, action, fromRequest, masterLabel, channelLabel, short, _queue: queue };
