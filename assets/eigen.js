/* Pagina "Extra afleveringen": leest eigen.json en toont de afleveringen die online zijn */
(function () {
  'use strict';

  var DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  var MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli',
    'augustus', 'september', 'oktober', 'november', 'december'];
  var SPEEDS = [1, 1.25, 1.5, 1.75, 2, 0.75];

  var $ = function (id) { return document.getElementById(id); };
  var audio = $('audio');
  var playBtn = $('play');
  var seek = $('seek');
  var episodes = [];
  var byId = {};
  var current = null;
  var speedIdx = 0;

  function longDate(s) {
    var p = s.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return DAGEN[d.getDay()] + ' ' + d.getDate() + ' ' + MAANDEN[d.getMonth()] + ' ' + d.getFullYear();
  }
  function clock(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.floor(sec);
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function renderList() {
    var ul = $('lijst');
    ul.textContent = '';
    episodes.forEach(function (ep) {
      var li = el('li');
      var b = el('button');
      b.type = 'button';
      b.dataset.id = ep.id;
      b.setAttribute('aria-pressed', 'false');
      b.appendChild(el('span', 'd', longDate(ep.date)));
      var txt = el('span', 'tekst');
      txt.appendChild(el('span', 't', ep.title));
      if (ep.description) txt.appendChild(el('span', 'o', ep.description));
      b.appendChild(txt);
      b.addEventListener('click', select.bind(null, ep.id, true));
      li.appendChild(b);
      ul.appendChild(li);
    });
  }

  function markPressed() {
    var nodes = document.querySelectorAll('[data-id][aria-pressed]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].setAttribute('aria-pressed', current && nodes[i].dataset.id === current.id ? 'true' : 'false');
    }
  }

  function select(id, autoplay) {
    var ep = byId[id];
    if (!ep) return;
    var same = current && current.id === ep.id;
    current = ep;
    markPressed();
    if (same) { if (autoplay && audio.paused) audio.play(); return; }

    $('cur-date').textContent = longDate(ep.date);
    $('cur-title').textContent = ep.title;
    $('cur-desc').textContent = ep.description || '';
    audio.src = ep.file;
    audio.playbackRate = SPEEDS[speedIdx];
    $('download').hidden = false;
    $('download').href = ep.file;
    $('download').setAttribute('download', ep.id + '.mp3');
    $('time-total').textContent = clock(ep.duration);
    $('time-now').textContent = '0:00';
    seek.max = ep.duration || 100;
    seek.value = 0;
    $('fill').style.width = '0%';
    playBtn.disabled = false;
    seek.disabled = false;
    if (history.replaceState) history.replaceState(null, '', '#' + ep.id);
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: ep.title,
        artist: 'AI op de Jobmarkt',
        album: 'Extra afleveringen',
        artwork: [{ src: 'assets/cover.jpg', sizes: '1400x1400', type: 'image/jpeg' }]
      });
    }
    if (autoplay) audio.play();
    else updatePlayState();
  }

  function updatePlayState() {
    var playing = !audio.paused && !audio.ended;
    playBtn.classList.toggle('is-playing', playing);
    $('play-label').textContent = playing ? 'Pauzeer' : 'Beluister';
  }

  function updateProgress() {
    var dur = isFinite(audio.duration) ? audio.duration : (current ? current.duration : 0);
    if (dur && +seek.max !== Math.round(dur)) seek.max = Math.round(dur);
    seek.value = Math.floor(audio.currentTime);
    seek.setAttribute('aria-valuetext', clock(audio.currentTime) + ' van ' + clock(dur));
    $('time-now').textContent = clock(audio.currentTime);
    if (dur) $('time-total').textContent = clock(dur);
    $('fill').style.width = (dur ? Math.min(100, audio.currentTime / dur * 100) : 0) + '%';
  }

  playBtn.addEventListener('click', function () {
    if (audio.paused) audio.play(); else audio.pause();
  });
  $('speed').addEventListener('click', function () {
    speedIdx = (speedIdx + 1) % SPEEDS.length;
    audio.playbackRate = SPEEDS[speedIdx];
    this.textContent = String(SPEEDS[speedIdx]).replace('.', ',') + '×';
  });
  seek.addEventListener('input', function () {
    audio.currentTime = +seek.value;
    updateProgress();
  });
  ['play', 'pause', 'ended'].forEach(function (ev) { audio.addEventListener(ev, updatePlayState); });
  ['timeupdate', 'loadedmetadata', 'seeked'].forEach(function (ev) { audio.addEventListener(ev, updateProgress); });

  if ('mediaSession' in navigator) {
    var ms = navigator.mediaSession;
    ms.setActionHandler('play', function () { audio.play(); });
    ms.setActionHandler('pause', function () { audio.pause(); });
    try {
      ms.setActionHandler('seekbackward', function () { audio.currentTime = Math.max(0, audio.currentTime - 15); });
      ms.setActionHandler('seekforward', function () { audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 30); });
    } catch (e) { /* niet elke browser kent deze acties */ }
  }

  fetch('eigen.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      var today = window.EIGEN.vandaag();
      episodes = (data.episodes || [])
        .filter(function (e) { return window.EIGEN.status(e, today) === 'online'; })
        .sort(function (a, b) { return a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.added < b.added ? 1 : -1); });
      episodes.forEach(function (e) { byId[e.id] = e; });

      if (!episodes.length) {
        $('cur-title').textContent = 'Er staan nu geen extra afleveringen online';
        $('cur-desc').textContent = 'Kom later nog eens kijken.';
        $('lijst-wrap').hidden = true;
        return;
      }
      renderList();
      var wanted = location.hash.slice(1);
      select(byId[wanted] ? wanted : episodes[0].id, false);
    })
    .catch(function () {
      $('cur-title').textContent = 'De afleveringen konden niet geladen worden';
      $('lijst-wrap').hidden = true;
    });
})();
