/* Рилсы на главной (макет 2026-12-06): плитки в рядах «Предложения по категориям» открывают окно просмотра на весь экран.
   Очередь = все ролики компаний одного ряда; из окна — кнопка «Страница компании». Плеер — наш адрес
   /company/<slug>/video/<n>?autoplay=1 (Facebook в коде страницы не виден). Адрес Facebook закрыт нашей шапкой сверху
   и «заглушкой» в правом нижнем углу: нажатие на них ведёт на страницу компании, а не на Facebook. */
(function () {
  var box = document.getElementById('hv-reels');
  if (!box) return;
  var L = { page: box.dataset.lPage, close: box.dataset.lClose, prev: box.dataset.lPrev, next: box.dataset.lNext, of: box.dataset.lOf };
  var queue = [], at = 0, built = false, lastFocus = null, el = {};

  function node(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }
  function icon(name) { var i = node('i', 'fa-solid fa-' + name); i.setAttribute('aria-hidden', 'true'); return i; }
  function button(cls, label, ic) {
    var b = node('button', cls); b.type = 'button'; b.setAttribute('aria-label', label); b.appendChild(icon(ic)); return b;
  }

  function build() {
    if (built) return;
    built = true;
    var bg = node('div', 'hv-reels-bg'); bg.setAttribute('data-reels-close', '');
    var frame = node('div', 'hv-reels-frame');
    var stage = node('div', 'hv-reels-stage');
    el.iframe = node('iframe', 'hv-reels-iframe');
    el.iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation');
    el.iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
    el.iframe.setAttribute('allowfullscreen', '');
    el.iframe.setAttribute('scrolling', 'no');
    el.iframe.title = '';
    // Шапка закрывает верх плеера Facebook (название и ссылка на страницу Facebook), вместо него — наша компания.
    var head = node('div', 'hv-reels-head');
    el.co = node('a', 'hv-reels-co');
    el.ava = node('span', 'hv-reels-ava');
    el.name = node('b');
    el.co.appendChild(el.ava); el.co.appendChild(el.name);
    el.count = node('span', 'hv-reels-count');
    el.x = button('hv-reels-x', L.close, 'xmark'); el.x.setAttribute('data-reels-close', '');
    head.appendChild(el.co); head.appendChild(el.count); head.appendChild(el.x);
    el.corner = node('a', 'hv-reels-corner'); el.corner.setAttribute('aria-hidden', 'true'); el.corner.tabIndex = -1;
    stage.appendChild(el.iframe); stage.appendChild(head); stage.appendChild(el.corner);
    var foot = node('div', 'hv-reels-foot');
    el.cap = node('p', 'hv-reels-cap');
    var act = node('div', 'hv-reels-act');
    el.prev = button('hv-reels-step', L.prev, 'chevron-up'); el.prev.setAttribute('data-reels-step', '-1');
    el.next = button('hv-reels-step', L.next, 'chevron-down'); el.next.setAttribute('data-reels-step', '1');
    el.page = node('a', 'hv-reels-page'); el.page.appendChild(node('span', '', L.page)); el.page.appendChild(icon('arrow-right'));
    act.appendChild(el.prev); act.appendChild(el.page); act.appendChild(el.next);
    foot.appendChild(el.cap); foot.appendChild(act);
    frame.appendChild(stage); frame.appendChild(foot);
    // На компьютере стрелки стоят сбоку от окна (как в Facebook), на телефоне — в нижней строке.
    var side = node('div', 'hv-reels-side');
    var sp = button('hv-reels-step', L.prev, 'chevron-up'); sp.setAttribute('data-reels-step', '-1');
    var sn = button('hv-reels-step', L.next, 'chevron-down'); sn.setAttribute('data-reels-step', '1');
    el.sp = sp; el.sn = sn;
    side.appendChild(sp); side.appendChild(sn);
    box.appendChild(bg); box.appendChild(frame); box.appendChild(side);
  }

  function show() {
    var q = queue[at];
    if (!q) return;
    el.iframe.title = q.title;
    el.iframe.src = '/company/' + encodeURIComponent(q.slug) + '/video/' + q.n + '?autoplay=1';
    el.name.textContent = q.name;
    el.ava.textContent = '';
    if (q.logo) { var im = node('img'); im.src = q.logo; im.alt = ''; el.ava.appendChild(im); } else el.ava.textContent = q.initials;
    el.co.href = q.href; el.corner.href = q.href; el.page.href = q.href;
    el.cap.textContent = q.title;
    el.count.textContent = (at + 1) + L.of + queue.length;
    [el.prev, el.sp].forEach(function (b) { b.disabled = at === 0; });
    [el.next, el.sn].forEach(function (b) { b.disabled = at === queue.length - 1; });
  }

  function step(d) {
    var n = at + d;
    if (n < 0 || n >= queue.length) return;
    at = n; show();
  }

  function open(row, card) {
    queue = [];
    var start = 0;
    row.querySelectorAll('[data-reel]').forEach(function (c) {
      var vids = [];
      try { vids = JSON.parse(c.dataset.videos || '[]'); } catch (e) { vids = []; }
      if (c === card) start = queue.length;
      vids.forEach(function (v) {
        queue.push({ slug: c.dataset.slug, name: c.dataset.name, href: c.dataset.href, initials: c.dataset.initials, logo: c.dataset.logo || '', n: v.n, title: v.t });
      });
    });
    if (!queue.length) return;
    build();
    at = start;
    lastFocus = document.activeElement;
    box.hidden = false;
    document.documentElement.classList.add('hv-reels-open');
    show();
    try { history.pushState({ hvReels: 1 }, ''); } catch (e) { /* без истории окно просто закрывается кнопкой */ }
    el.x.focus();
  }

  function close(fromPop) {
    if (box.hidden) return;
    box.hidden = true;
    document.documentElement.classList.remove('hv-reels-open');
    if (el.iframe) el.iframe.removeAttribute('src');   // остановить ролик
    if (!fromPop && history.state && history.state.hvReels) history.back();
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  document.addEventListener('click', function (e) {
    var card = e.target.closest('[data-reel]');
    if (card) { e.preventDefault(); open(card.closest('.hv-offers-row'), card); return; }
    var arr = e.target.closest('[data-offers-scroll]');
    if (arr) {
      var ul = arr.closest('.hv-offers-row').querySelector('.hv-offers');
      ul.scrollBy({ left: Number(arr.getAttribute('data-offers-scroll')) * Math.max(240, ul.clientWidth * 0.8), behavior: 'smooth' });
      return;
    }
    if (box.hidden) return;
    var st = e.target.closest('[data-reels-step]');
    if (st) { step(Number(st.getAttribute('data-reels-step'))); return; }
    if (e.target.closest('[data-reels-close]')) close(false);
  });

  document.addEventListener('keydown', function (e) {
    if (box.hidden) return;
    if (e.key === 'Escape') close(false);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  });
  window.addEventListener('popstate', function () { close(true); });

  // Свайп вверх/вниз по шапке и нижней панели (по самому плееру жесты забирает Facebook).
  var y0 = null;
  box.addEventListener('touchstart', function (e) { y0 = e.touches[0].clientY; }, { passive: true });
  box.addEventListener('touchend', function (e) {
    if (y0 === null) return;
    var d = e.changedTouches[0].clientY - y0; y0 = null;
    if (Math.abs(d) > 60 && !e.target.closest('.hv-reels-iframe')) step(d < 0 ? 1 : -1);
  }, { passive: true });

  // Стрелки ряда: гасим на краях.
  function sync(ul) {
    var row = ul.closest('.hv-offers-row'), prev = row.querySelector('[data-offers-scroll="-1"]'), next = row.querySelector('[data-offers-scroll="1"]');
    if (prev) prev.disabled = ul.scrollLeft < 4;
    if (next) next.disabled = ul.scrollLeft + ul.clientWidth >= ul.scrollWidth - 4;
  }
  document.querySelectorAll('.hv-offers').forEach(function (ul) { sync(ul); ul.addEventListener('scroll', function () { sync(ul); }, { passive: true }); });
  window.addEventListener('resize', function () { document.querySelectorAll('.hv-offers').forEach(sync); });
})();
