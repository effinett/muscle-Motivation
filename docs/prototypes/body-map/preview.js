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

  /* The checks only a real phone can answer. Same list as docs/progress-2-acceptance.md. */
  var CHECKS = [
    'Tap: every label selects its own muscle, front and back',
    'Scroll: a swipe that starts on the figure, a label or the graph moves the page',
    'Graph: sliding a finger along it changes the date and number',
    'Log: the Save button stays reachable with the keyboard open',
    'Feel: buttons press in and let go, nothing stays stuck',
    'Large text: with the page enlarged to 150% in Safari, nothing is cut off',
    'VoiceOver: each label says its name and number, and that it is selected',
    'VoiceOver: you can log a measurement from start to finish',
  ], answers = {};
  $('checks').innerHTML = CHECKS.map(function (text, i) {
    return '<li><span id="ck' + i + '">' + text + '</span><div role="group" aria-labelledby="ck' + i + '">' +
      '<button type="button" data-i="' + i + '" data-a="Works" aria-pressed="false">Works</button>' +
      '<button type="button" data-i="' + i + '" data-a="Problem" aria-pressed="false">Problem</button></div></li>';
  }).join('');
  $('checks').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    answers[b.dataset.i] = answers[b.dataset.i] === b.dataset.a ? null : b.dataset.a;
    Array.prototype.forEach.call(b.parentNode.children, function (o) { o.setAttribute('aria-pressed', String(answers[b.dataset.i] === o.dataset.a)); });
  });
  $('checkCopy').addEventListener('click', function () {
    var box = $('checkText');
    box.value = 'Progress 2.0, iPhone check\n' + CHECKS.map(function (text, i) { return (i + 1) + '. ' + (answers[i] || 'Not checked') + ': ' + text; }).join('\n') + '\n' + navigator.userAgent;
    function byHand() { box.hidden = false; box.focus(); box.select(); toast('Select the text below to copy it'); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(box.value).then(function () { toast('Results copied'); }, byHand); else byHand();
  });
  window.bodyMapPreview = page;
})();
