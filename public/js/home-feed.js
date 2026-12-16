/* Лента видео на главной (docs/home-reels.md, «Лента по категориям»): кнопки категорий прячут плитки других категорий,
   кнопка «Показать ещё» открывает ленту порциями (без JS видны все плитки). Окно просмотра (home-reels.js) берёт очередь
   из всех плиток выбранной категории, кроме скрытых кнопкой категории (li[hidden]); порция на очередь не влияет. */
(function () {
  var feed = document.querySelector('[data-hv-feed]');
  if (!feed) return;
  var chips = feed.querySelectorAll('[data-feed-cat]'), items = [].slice.call(feed.querySelectorAll('.hv-feed-li'));
  var grid = feed.querySelector('.hv-feed-grid'), more = feed.querySelector('[data-feed-more]');
  var cat = 'all', limit = 0;
  // Порция — два ряда плиток минимум (на телефоне 8, на компьютере по числу столбцов).
  function page() { var cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length; return Math.max(8, cols * 2); }
  function render() {
    var shown = 0, total = 0;
    items.forEach(function (li) {
      var match = cat === 'all' || li.getAttribute('data-cat') === cat;
      li.hidden = !match;
      if (!match) return;
      total++;
      var over = total > limit;
      li.classList.toggle('hv-feed-over', over);
      if (!over) shown++;
    });
    if (more) more.hidden = shown >= total;
  }
  // Строка категорий прилипает под шапкой: её высота разная на телефоне и компьютере.
  var bar = feed.querySelector('.hv-feed-chips'), head = document.querySelector('.home-header');
  function stick() { if (bar && head) bar.style.top = head.offsetHeight + 'px'; }
  stick(); window.addEventListener('resize', stick);
  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      cat = chip.getAttribute('data-feed-cat'); limit = page();
      chips.forEach(function (c) { c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'); });
      render();
      if (chip.scrollIntoView) chip.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    });
  });
  if (more) more.addEventListener('click', function () { limit += page(); render(); });
  limit = page(); render();
})();
