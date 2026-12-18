(function () {
  'use strict';

  var DAGEN = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  var KORT = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
  var MAANDEN = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli',
    'augustus', 'september', 'oktober', 'november', 'december'];
  var SPEEDS = [1, 1.25, 1.5, 1.75, 2, 0.75];

  var $ = function (id) { return document.getElementById(id); };
  var audio = $('audio');
  var playBtn = $('play');
  var seek = $('seek');
  var episodes = [];
  var byDate = {};
  var current = null;
  var speedIdx = 0;

  function parseDate(s) {
    var p = s.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  function iso(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function monday(d) {
    var m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
    return m;
  }
  function addDays(d, n) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  }
  function longDate(d) {
    return DAGEN[d.getDay()] + ' ' + d.getDate() + ' ' + MAANDEN[d.getMonth()];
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

  /* Weekrij met vijf tegels (ma–vr) vanaf een maandag */
  function renderWeek(container, mon, today) {
    container.textContent = '';
    for (var i = 0; i < 5; i++) {
      var d = addDays(mon, i);
      var key = iso(d);
      var ep = byDate[key];
      var b = el('button', 'tile');
      b.type = 'button';
      b.dataset.date = key;
      var day = el('span', 'tile__day');
      day.appendChild(el('span', 'lang', DAGEN[d.getDay()]));
      day.appendChild(el('span', 'kort', KORT[d.getDay()]));
      b.appendChild(day);
      b.appendChild(el('span', 'tile__num', String(d.getDate())));
      if (ep) {
        b.appendChild(el('span', 'tile__title', ep.title));
        b.setAttribute('aria-label', longDate(d) + ': ' + ep.title);
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', select.bind(null, key, true));
      } else {
        var future = d > today;
        b.appendChild(el('span', 'tile__title', future ? 'Nog niet' : 'Geen aflevering'));
        b.setAttribute('aria-label', longDate(d) + ': ' + (future ? 'nog geen aflevering' : 'geen aflevering'));
        b.disabled = true;
      }
      container.appendChild(b);
    }
  }

  function renderOlder(list) {
    var ul = $('older');
    ul.textContent = '';
    list.forEach(function (ep) {
      var li = el('li');
      var b = el('button');
      b.type = 'button';
      b.dataset.date = ep.date;
      b.setAttribute('aria-pressed', 'false');
      b.appendChild(el('span', 'd', longDate(parseDate(ep.date))));
      b.appendChild(el('span', 't', ep.title));
      b.addEventListener('click', select.bind(null, ep.date, true));
      li.appendChild(b);
      ul.appendChild(li);
    });
    $('older-wrap').hidden = list.length === 0;
  }

  function markPressed() {
    var nodes = document.querySelectorAll('[data-date][aria-pressed]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].setAttribute('aria-pressed', current && nodes[i].dataset.date === current.date ? 'true' : 'false');
    }
  }

  function select(date, autoplay) {
    var ep = byDate[date];
    if (!ep) return;
    var same = current && current.date === ep.date;
    current = ep;
    markPressed();
    if (same) { if (autoplay && audio.paused) audio.play(); return; }

    var d = parseDate(ep.date);
    $('cur-date').textContent = longDate(d);
    $('cur-title').textContent = ep.title;
    var ul = $('stories');
    ul.textContent = '';
    ep.stories.forEach(function (s) {
      var li = el('li');
      li.appendChild(el('span', 't', s.t));
      li.appendChild(el('span', 'src', s.src));
      ul.appendChild(li);
    });
    audio.src = ep.file;
    audio.playbackRate = SPEEDS[speedIdx];
    $('download').href = ep.file;
    $('download').setAttribute('download', 'AI-op-de-Jobmarkt-' + ep.date + '.mp3');
    $('time-total').textContent = clock(ep.duration);
    $('time-now').textContent = '0:00';
    seek.max = ep.duration || 100;
    seek.value = 0;
    $('fill').style.width = '0%';
    playBtn.disabled = false;
    seek.disabled = false;
    if (history.replaceState) history.replaceState(null, '', '#' + ep.date);
    setMediaSession(ep);
    if (autoplay) audio.play();
    else updatePlayState();
  }

  function setMediaSession(ep) {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: ep.title,
      artist: 'AI op de Jobmarkt',
      album: longDate(parseDate(ep.date)),
      artwork: [{ src: 'assets/cover.jpg', sizes: '1400x1400', type: 'image/jpeg' }]
    });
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

  /* Knop in de kop: nieuwste aflevering afspelen en naar de speler gaan */
  $('hero-play').addEventListener('click', function () {
    if (!episodes.length) return;
    select(episodes[0].date, true);
    $('speler').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  /* RSS-link kopiëren */
  var feedUrl = new URL('feed.xml', location.href).href;
  $('copy-rss').addEventListener('click', function () {
    var status = $('copy-status');
    function done() { status.textContent = 'Gekopieerd: ' + feedUrl; }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(feedUrl).then(done, function () { status.textContent = feedUrl; });
    } else {
      status.textContent = feedUrl;
    }
  });

  fetch('episodes.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (data) {
      episodes = (data.episodes || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      episodes.forEach(function (e) { byDate[e.date] = e; });

      var now = new Date();
      var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      var thisMon = monday(today);
      var prevMon = addDays(thisMon, -7);
      renderWeek($('week-this'), thisMon, today);
      renderWeek($('week-prev'), prevMon, today);
      renderOlder(episodes.filter(function (e) { return e.date < iso(prevMon); }));

      if (!episodes.length) {
        $('cur-title').textContent = 'Nog geen afleveringen';
        return;
      }
      var wanted = location.hash.slice(1);
      select(byDate[wanted] ? wanted : episodes[0].date, false);
    })
    .catch(function () {
      $('cur-title').textContent = 'De afleveringen konden niet geladen worden';
    });
})();
