// gitgit embeddable widget: read-only public pool, swipe inside the widget.
(function () {
  var feed = document.getElementById('feed');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function stars(n) { n = +n || 0; return n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1) + 'k' : String(n); }
  fetch('/feed.json').then(function (r) { return r.json(); }).then(function (d) {
    var items = (d.items || []).slice(0, 60);
    feed.innerHTML = items.map(function (it) {
      var hook = it.hook_zh || it.hook || it.description || '';
      return '<article class="card" data-name="' + esc(it.full_name) + '">' +
        '<div class="owner">' + esc(it.owner || '') + '</div>' +
        '<div class="name">' + esc(it.name || it.full_name || '') + '</div>' +
        '<p class="hook">' + esc(hook) + '</p>' +
        '<div class="meta"><span><b>★</b> ' + stars(it.stars) + '</span>' +
        (it.language ? '<span>' + esc(it.language) + '</span>' : '') + '</div></article>';
    }).join('') || '<article class="card"><p class="hook">暂时没有项目，稍后再来。</p></article>';
  }).catch(function () {
    feed.innerHTML = '<article class="card"><p class="hook">加载失败，检查网络后刷新。</p></article>';
  });
  feed.addEventListener('click', function (e) {
    var card = e.target.closest('.card');
    if (!card || !card.dataset.name) return;
    var target = new URL('https://gitgit.songsong.win/');
    target.searchParams.set('repo', card.dataset.name);
    window.open(target.href, '_blank', 'noopener');
  });
})();
