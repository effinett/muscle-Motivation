/* Body map preview: runs the app's own page logic on invented data. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, now = new Date(), timer, store;
  var today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  store = BodyDemo.store('full', today);
  function toast(text) {
    $('toast').textContent = text; $('toast').classList.add('is-on');
    clearTimeout(timer); timer = setTimeout(function () { $('toast').classList.remove('is-on'); }, 2600);
  }
  var through = {};
  Object.keys(store).forEach(function (k) { through[k] = function () { return store[k].apply(null, arguments); }; });
  var page = BodyProgress.mount({ store: through, today: function () { return today; }, toast: toast, onLogs: null });
  page.refresh();

  function wire(id, fn) {
    $(id).addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      Array.prototype.forEach.call(this.children, function (o, i) { o.setAttribute('aria-pressed', String(o === b)); if (o === b) $(id).style.setProperty('--mm-seg-i', i); });
      fn(b.dataset.value);
    });
  }
  wire('demo', function (d) { store = BodyDemo.store(d, today); page.state.side = {}; page.state.lift = {}; page.refresh(); });
  wire('palette', function (p) { document.documentElement.dataset.palette = p; });
  wire('callout', function (c) { document.documentElement.dataset.callout = c; });
  window.bodyMapPreview = page;
})();
