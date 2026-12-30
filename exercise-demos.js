// Only the reviewed publication manifest is consumed here. Procurement candidates
// never become playback URLs. The same manifest is shared across this page.
(function (root) {
  'use strict';
  var base = '/exercise-media/';
  var manifest;
  var sequence = 0;
  var uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

  function key(ref) {
    return ref && ref.customId == null && typeof ref.exerciseId === 'string' &&
      uuid.test(ref.exerciseId) ? ref.exerciseId : null;
  }

  function asset(data, id) {
    if (!key({ exerciseId: id }) || !data || !Object.prototype.hasOwnProperty.call(data, id)) return null;
    var row = data[id];
    if (!row || row.paidAppApproved !== true || row.motionReviewed !== true ||
        typeof row.licenseRef !== 'string' || !row.licenseRef.trim() ||
        typeof row.version !== 'string' || !/^[a-zA-Z0-9_-]{1,60}$/.test(row.version)) return null;
    var path = base + id + '/' + row.version;
    return { poster: path + '.webp', movie: path + '.mp4' };
  }

  function lookup(ref) {
    var id = key(ref);
    if (!id) return Promise.resolve(null);
    if (!manifest) {
      manifest = Promise.resolve().then(function () {
        return fetch(base + 'manifest.json', { mode: 'same-origin', cache: 'no-store', redirect: 'error' });
      }).then(function (response) {
        return response.ok ? response.json() : null;
      }).catch(function () { return null; });
    }
    return manifest.then(function (data) { return asset(data, id); });
  }

  function thumbnail(host, ref) {
    if (!host) return;
    lookup(ref).then(function (media) {
      if (!media || !host.isConnected) return;
      // Use the existing 44px info control. A late image must never shift a
      // set or move a tap target while someone is logging.
      var image = document.createElement('img');
      image.alt = '';
      image.width = image.height = 44;
      image.loading = 'lazy';
      image.className = 'demo-poster';
      image.onload = function () {
        if (!host.isConnected) return;
        host.classList.add('has-demo');
        host.setAttribute('aria-label', 'View demo and details for ' + ref.name);
      };
      image.onerror = function () { image.remove(); };
      host.appendChild(image);
      image.src = media.poster;
    });
  }

  function close(host) {
    sequence++;
    var video = host.querySelector('video');
    if (video) {
      video.onerror = null;
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    host.replaceChildren();
  }

  function show(host, ref) {
    close(host);
    var current = sequence;
    lookup(ref).then(function (media) {
      if (!media || current !== sequence || !host.isConnected) return;
      var video = document.createElement('video');
      video.className = 'exercise-demo';
      video.controls = true;
      video.playsInline = true;
      video.muted = true;
      video.preload = 'none';
      video.poster = media.poster;
      video.setAttribute('aria-label', (ref.name || 'Exercise') + ' demonstration');
      video.onerror = function () {
        if (current !== sequence) return;
        close(host);
        var note = document.createElement('p');
        note.className = 'detail-note';
        note.setAttribute('role', 'status');
        note.textContent = 'Video unavailable.';
        host.appendChild(note);
      };
      video.src = media.movie;
      host.appendChild(video);
    });
  }

  var api = { thumbnail: thumbnail, show: show, close: close };
  if (typeof module !== 'undefined' && module.exports) module.exports = { key, asset, ...api };
  else root.ExerciseDemos = api;
})(typeof window !== 'undefined' ? window : globalThis);
