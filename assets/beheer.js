/*
 * Beheerpagina voor de extra afleveringen.
 *
 * De site heeft geen server. Aanmelden gebeurt daarom in de browser:
 * - beheer-config.json bevat het e-mailadres, een willekeurig zout en twee versleutelde blokken
 *   (een controleblok en de GitHub-sleutel). Het paswoord zelf staat nergens.
 * - Uit het paswoord wordt met PBKDF2 (SHA-256, 600 000 rondes) een AES-GCM-sleutel afgeleid.
 *   Lukt het ontsleutelen van het controleblok, dan klopt het paswoord.
 * - Met de ontsleutelde GitHub-sleutel schrijft de pagina via de GitHub API naar de map eigen/
 *   en naar eigen.json op main. De sleutel blijft alleen in het geheugen van dit tabblad.
 */
(function () {
  'use strict';

  var MAX_BYTES = 20 * 1024 * 1024;
  var MAX_SECONDS = 30 * 60;
  var LIJST = 'eigen.json';
  var MAP = 'eigen';
  var CONFIG = 'beheer-config.json';

  var $ = function (id) { return document.getElementById(id); };
  var config = null;
  var sessie = null; // { key: CryptoKey, token: string }
  var bezig = false;

  /* ---------- hulpjes ---------- */

  function bytesToB64(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 0x8000) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(s);
  }
  function b64ToBytes(b64) {
    var s = atob(b64.replace(/\s/g, ''));
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function textToB64(text) { return bytesToB64(new TextEncoder().encode(text)); }
  function b64ToText(b64) { return new TextDecoder().decode(b64ToBytes(b64)); }

  function melding(id, tekst, soort) {
    var p = $(id);
    p.textContent = tekst || '';
    p.className = 'melding' + (soort ? ' melding--' + soort : '');
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function langeDatum(s) {
    var p = s.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('nl-BE', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  }
  function slug(t) {
    return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'aflevering';
  }
  function randomHex(n) {
    var b = crypto.getRandomValues(new Uint8Array(n));
    return Array.prototype.map.call(b, function (x) { return x.toString(16).padStart(2, '0'); }).join('');
  }

  /* ---------- versleuteling ---------- */

  function deriveKey(password, kdf) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return crypto.subtle.deriveKey(
          { name: 'PBKDF2', hash: kdf.hash, iterations: kdf.iterations, salt: b64ToBytes(kdf.salt) },
          base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }
  function encrypt(key, text) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(text))
      .then(function (buf) { return { iv: bytesToB64(iv), data: bytesToB64(new Uint8Array(buf)) }; });
  }
  function decrypt(key, blob) {
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(blob.iv) }, key, b64ToBytes(blob.data))
      .then(function (buf) { return new TextDecoder().decode(buf); });
  }

  /* ---------- GitHub API ---------- */

  function api(method, path, body) {
    return fetch('https://api.github.com/repos/' + config.repo + path, {
      method: method,
      cache: 'no-store',
      headers: {
        'Authorization': 'Bearer ' + sessie.token,
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28'
      },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      if (r.status === 404 && method === 'GET') return null;
      if (!r.ok) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          var err = new Error((j && j.message) || ('HTTP ' + r.status));
          err.status = r.status;
          throw err;
        });
      }
      return r.status === 204 ? {} : r.json();
    });
  }
  function contentsUrl(path) {
    return '/contents/' + path.split('/').map(encodeURIComponent).join('/');
  }
  function leesJson(path) {
    return api('GET', contentsUrl(path) + '?ref=' + encodeURIComponent(config.branch)).then(function (r) {
      if (!r) return { data: null, sha: null };
      return { data: JSON.parse(b64ToText(r.content)), sha: r.sha };
    });
  }
  function schrijf(path, b64, boodschap, sha) {
    var body = { message: boodschap, content: b64, branch: config.branch };
    if (sha) body.sha = sha;
    return api('PUT', contentsUrl(path), body);
  }
  function wis(path, sha, boodschap) {
    return api('DELETE', contentsUrl(path), { message: boodschap, sha: sha, branch: config.branch });
  }
  function lijstMap() {
    return api('GET', contentsUrl(MAP) + '?ref=' + encodeURIComponent(config.branch)).then(function (r) {
      return Array.isArray(r) ? r : [];
    });
  }

  /* eigen.json lezen, aanpassen met fn en terugschrijven; bij een botsing één keer opnieuw */
  function pasLijstAan(fn, boodschap, poging) {
    poging = poging || 0;
    return leesJson(LIJST).then(function (res) {
      var data = res.data || { episodes: [] };
      data.episodes = data.episodes || [];
      var veranderd = fn(data);
      if (veranderd === false) return data;
      data.episodes.sort(function (a, b) { return a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.added < b.added ? 1 : -1); });
      return schrijf(LIJST, textToB64(JSON.stringify(data, null, 2) + '\n'), boodschap, res.sha)
        .then(function () { return data; });
    }).catch(function (e) {
      if ((e.status === 409 || e.status === 422) && poging < 2) return pasLijstAan(fn, boodschap, poging + 1);
      throw e;
    });
  }

  /* ---------- aanmelden ---------- */

  function laadConfig() {
    return fetch(CONFIG, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('config');
      return r.json();
    });
  }

  $('login-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (bezig) return;
    var email = $('login-email').value.trim().toLowerCase();
    var pw = $('login-pw').value;
    if (!email || !pw) { melding('login-melding', 'Vul je e-mailadres en paswoord in.', 'fout'); return; }
    bezig = true;
    $('login-knop').disabled = true;
    melding('login-melding', 'Even geduld…');
    var fout = function () { melding('login-melding', 'Het e-mailadres of het paswoord klopt niet.', 'fout'); };
    laadConfig().then(function (c) {
      config = c;
      return deriveKey(pw, c.kdf).then(function (key) {
        return decrypt(key, c.check).then(function (tekst) {
          if (tekst !== 'ok' || email !== c.email.toLowerCase()) throw new Error('fout');
          sessie = { key: key, token: null };
          if (!c.token) return null;
          return decrypt(key, c.token);
        });
      });
    }).then(function (token) {
      $('login-pw').value = '';
      melding('login-melding', '');
      $('stap-login').hidden = true;
      $('afmelden').hidden = false;
      if (token) {
        sessie.token = token;
        toonBeheer();
      } else {
        $('stap-sleutel').hidden = false;
        $('sleutel').focus();
      }
    }).catch(function (e) {
      if (e && e.message === 'config') melding('login-melding', 'De instellingen konden niet geladen worden. Probeer later opnieuw.', 'fout');
      else fout();
    }).then(function () {
      bezig = false;
      $('login-knop').disabled = false;
    });
  });

  $('afmelden').addEventListener('click', function () {
    sessie = null;
    location.reload();
  });

  /* ---------- GitHub-sleutel bewaren ---------- */

  $('sleutel-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (bezig) return;
    var token = $('sleutel').value.trim();
    if (!token) { melding('sleutel-melding', 'Plak eerst de sleutel.', 'fout'); return; }
    bezig = true;
    $('sleutel-knop').disabled = true;
    melding('sleutel-melding', 'Sleutel testen en bewaren…');
    sessie.token = token;
    var nieuw = JSON.parse(JSON.stringify(config));
    encrypt(sessie.key, token).then(function (blob) {
      nieuw.token = blob;
      return api('GET', contentsUrl(CONFIG) + '?ref=' + encodeURIComponent(config.branch));
    }).then(function (r) {
      if (!r) throw new Error('Het bestand ' + CONFIG + ' werd niet gevonden op ' + config.branch + '.');
      return schrijf(CONFIG, textToB64(JSON.stringify(nieuw, null, 2) + '\n'), 'Beheer: GitHub-sleutel ingesteld', r.sha);
    }).then(function () {
      config = nieuw;
      $('sleutel').value = '';
      $('stap-sleutel').hidden = true;
      toonBeheer();
      melding('lijst-melding', 'De sleutel is bewaard. Je kunt nu afleveringen toevoegen.', 'ok');
    }).catch(function (e) {
      sessie.token = null;
      var uitleg = e.status === 401 ? 'GitHub kent deze sleutel niet. Kijk na of je hem volledig gekopieerd hebt.'
        : (e.status === 403 || e.status === 404) ? 'Deze sleutel mag de repository niet aanpassen. Geef hem toegang tot ' + config.repo + ' met Contents: Read and write.'
        : 'Bewaren lukte niet: ' + e.message;
      melding('sleutel-melding', uitleg, 'fout');
    }).then(function () {
      bezig = false;
      $('sleutel-knop').disabled = false;
    });
  });

  /* ---------- beheren ---------- */

  function toonBeheer() {
    $('stap-beheer').hidden = false;
    $('n-datum').value = window.EIGEN.vandaag();
    vernieuw(true);
  }

  function tekenLijst(eps) {
    var ul = $('beheerlijst');
    ul.textContent = '';
    if (!eps.length) {
      ul.appendChild(el('li', 'leeg', 'Nog geen extra afleveringen.'));
      return;
    }
    var today = window.EIGEN.vandaag();
    eps.forEach(function (ep) {
      var st = window.EIGEN.status(ep, today);
      var li = el('li');
      var info = el('div', 'info');
      var kop = el('p', 'kop');
      kop.appendChild(el('span', 'label label--' + st, st === 'gepland' ? 'Gepland' : st === 'online' ? 'Online' : 'Verlopen'));
      kop.appendChild(el('span', 'd', langeDatum(ep.date)));
      info.appendChild(kop);
      info.appendChild(el('p', 't', ep.title));
      if (ep.description) info.appendChild(el('p', 'o', ep.description));
      info.appendChild(el('p', 'tot', st === 'verlopen' ? 'Wordt opgeruimd.' : 'Online tot en met ' + langeDatum(window.EIGEN.laatsteDag(ep)) + '.'));
      li.appendChild(info);

      var acties = el('div', 'acties');
      var wisKnop = el('button', 'knop-wis', 'Verwijder');
      wisKnop.type = 'button';
      wisKnop.addEventListener('click', function () {
        if (wisKnop.dataset.zeker !== '1') {
          wisKnop.dataset.zeker = '1';
          wisKnop.textContent = 'Zeker? Klik opnieuw';
          return;
        }
        verwijder(ep, wisKnop);
      });
      acties.appendChild(wisKnop);
      li.appendChild(acties);
      ul.appendChild(li);
    });
  }

  /* Lijst laden; met opruimen=true worden verlopen afleveringen en losse bestanden gewist */
  function vernieuw(opruimen) {
    melding('lijst-melding', 'Lijst laden…');
    return leesJson(LIJST).then(function (res) {
      var eps = (res.data && res.data.episodes) || [];
      tekenLijst(eps);
      melding('lijst-melding', '');
      if (opruimen) return ruimOp();
    }).catch(function (e) {
      melding('lijst-melding', 'De lijst kon niet geladen worden: ' + e.message, 'fout');
    });
  }

  function ruimOp() {
    var today = window.EIGEN.vandaag();
    var gewist = 0;
    return pasLijstAan(function (data) {
      var voor = data.episodes.length;
      data.episodes = data.episodes.filter(function (e) { return window.EIGEN.status(e, today) !== 'verlopen'; });
      gewist = voor - data.episodes.length;
      return gewist > 0;
    }, 'Extra afleveringen: verlopen afleveringen opgeruimd').then(function (data) {
      var nodig = {};
      data.episodes.forEach(function (e) { nodig[e.file] = true; });
      return lijstMap().then(function (bestanden) {
        var weg = bestanden.filter(function (f) { return f.type === 'file' && /\.mp3$/i.test(f.name) && !nodig[f.path]; });
        return weg.reduce(function (p, f) {
          return p.then(function () { return wis(f.path, f.sha, 'Extra afleveringen: ' + f.name + ' opgeruimd'); });
        }, Promise.resolve()).then(function () {
          tekenLijst(data.episodes);
          if (gewist) melding('lijst-melding', gewist === 1 ? 'Eén verlopen aflevering werd opgeruimd.' : gewist + ' verlopen afleveringen werden opgeruimd.', 'ok');
        });
      });
    }).catch(function (e) {
      melding('lijst-melding', 'Opruimen lukte niet: ' + e.message, 'fout');
    });
  }

  function duur(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var a = new Audio();
      var klaar = false;
      var stop = function (fn, v) { if (klaar) return; klaar = true; URL.revokeObjectURL(url); fn(v); };
      a.preload = 'metadata';
      a.addEventListener('loadedmetadata', function () { stop(resolve, a.duration); });
      a.addEventListener('error', function () { stop(reject, new Error('Dit bestand kan niet als mp3 gelezen worden.')); });
      setTimeout(function () { stop(reject, new Error('De lengte van het bestand kon niet bepaald worden.')); }, 15000);
      a.src = url;
    });
  }
  function leesBestand(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result).split(',')[1]); };
      r.onerror = function () { reject(new Error('Het bestand kon niet gelezen worden.')); };
      r.readAsDataURL(file);
    });
  }

  $('nieuw-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (bezig) return;
    var titel = $('n-titel').value.trim();
    var omschrijving = $('n-omschrijving').value.trim();
    var datum = $('n-datum').value;
    var file = $('n-bestand').files[0];

    if (!titel) { melding('nieuw-melding', 'Geef de aflevering een titel.', 'fout'); $('n-titel').focus(); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datum)) { melding('nieuw-melding', 'Kies een datum.', 'fout'); $('n-datum').focus(); return; }
    if (window.EIGEN.status({ date: datum }) === 'verlopen') { melding('nieuw-melding', 'Die datum ligt meer dan tien dagen terug; de aflevering zou meteen verlopen zijn.', 'fout'); return; }
    if (!file) { melding('nieuw-melding', 'Kies een mp3-bestand.', 'fout'); return; }
    if (!/\.mp3$/i.test(file.name) && file.type !== 'audio/mpeg') { melding('nieuw-melding', 'Alleen mp3-bestanden zijn toegelaten.', 'fout'); return; }
    if (file.size > MAX_BYTES) { melding('nieuw-melding', 'Het bestand is ' + (file.size / 1048576).toFixed(1).replace('.', ',') + ' MB. Hoogstens 20 MB is toegelaten.', 'fout'); return; }

    bezig = true;
    $('nieuw-knop').disabled = true;
    melding('nieuw-melding', 'Bestand nakijken…');
    var seconden = 0;
    var id = datum + '-' + slug(titel) + '-' + randomHex(2);
    var pad = MAP + '/' + id + '.mp3';

    duur(file).then(function (s) {
      if (!isFinite(s) || s <= 0) throw new Error('De lengte van het bestand kon niet bepaald worden.');
      if (s > MAX_SECONDS) throw new Error('De aflevering duurt ' + Math.round(s / 60) + ' minuten. Hoogstens 30 minuten is toegelaten.');
      seconden = Math.round(s);
      melding('nieuw-melding', 'Uploaden… dit kan even duren.');
      return leesBestand(file);
    }).then(function (b64) {
      return schrijf(pad, b64, 'Extra aflevering: ' + titel);
    }).then(function () {
      melding('nieuw-melding', 'Lijst bijwerken…');
      return pasLijstAan(function (data) {
        data.episodes.push({
          id: id,
          date: datum,
          title: titel,
          description: omschrijving,
          file: pad,
          duration: seconden,
          bytes: file.size,
          added: new Date().toISOString()
        });
      }, 'Extra aflevering toegevoegd: ' + titel);
    }).then(function (data) {
      $('nieuw-form').reset();
      $('n-datum').value = window.EIGEN.vandaag();
      tekenLijst(data.episodes);
      var st = window.EIGEN.status({ date: datum });
      melding('nieuw-melding', st === 'gepland'
        ? 'Opgeslagen. De aflevering verschijnt op ' + langeDatum(datum) + ' op de pagina Extra afleveringen.'
        : 'Opgeslagen. Binnen een à twee minuten staat de aflevering op de pagina Extra afleveringen.', 'ok');
    }).catch(function (e) {
      melding('nieuw-melding', e.status ? 'Uploaden lukte niet (GitHub zegt: ' + e.message + ').' : e.message, 'fout');
    }).then(function () {
      bezig = false;
      $('nieuw-knop').disabled = false;
    });
  });

  function verwijder(ep, knop) {
    if (bezig) return;
    bezig = true;
    knop.disabled = true;
    knop.textContent = 'Verwijderen…';
    melding('lijst-melding', '');
    pasLijstAan(function (data) {
      var voor = data.episodes.length;
      data.episodes = data.episodes.filter(function (e) { return e.id !== ep.id; });
      return data.episodes.length !== voor;
    }, 'Extra aflevering verwijderd: ' + ep.title).then(function (data) {
      return lijstMap().then(function (bestanden) {
        var f = bestanden.filter(function (x) { return x.path === ep.file; })[0];
        return f ? wis(f.path, f.sha, 'Extra aflevering verwijderd: ' + ep.title) : null;
      }).then(function () {
        tekenLijst(data.episodes);
        melding('lijst-melding', 'Verwijderd. Binnen een à twee minuten is ze ook van de pagina verdwenen.', 'ok');
      });
    }).catch(function (e) {
      knop.disabled = false;
      knop.dataset.zeker = '';
      knop.textContent = 'Verwijder';
      melding('lijst-melding', 'Verwijderen lukte niet: ' + e.message, 'fout');
    }).then(function () { bezig = false; });
  }

  /* ---------- paswoord wijzigen ---------- */

  $('pw-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (bezig) return;
    var pw = $('pw-nieuw').value;
    if (pw.length < 12) { melding('pw-melding', 'Kies een paswoord van minstens 12 tekens.', 'fout'); return; }
    if (pw !== $('pw-herhaal').value) { melding('pw-melding', 'De twee paswoorden zijn niet gelijk.', 'fout'); return; }
    bezig = true;
    $('pw-knop').disabled = true;
    melding('pw-melding', 'Paswoord wijzigen…');
    var nieuw = JSON.parse(JSON.stringify(config));
    nieuw.kdf = { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: bytesToB64(crypto.getRandomValues(new Uint8Array(16))) };
    var key;
    deriveKey(pw, nieuw.kdf).then(function (k) {
      key = k;
      return encrypt(key, 'ok');
    }).then(function (check) {
      nieuw.check = check;
      return encrypt(key, sessie.token);
    }).then(function (tok) {
      nieuw.token = tok;
      return api('GET', contentsUrl(CONFIG) + '?ref=' + encodeURIComponent(config.branch));
    }).then(function (r) {
      return schrijf(CONFIG, textToB64(JSON.stringify(nieuw, null, 2) + '\n'), 'Beheer: paswoord gewijzigd', r && r.sha);
    }).then(function () {
      config = nieuw;
      sessie.key = key;
      $('pw-form').reset();
      melding('pw-melding', 'Paswoord gewijzigd. Binnen een à twee minuten werkt het nieuwe paswoord bij het aanmelden.', 'ok');
    }).catch(function (e) {
      melding('pw-melding', 'Wijzigen lukte niet: ' + e.message, 'fout');
    }).then(function () {
      bezig = false;
      $('pw-knop').disabled = false;
    });
  });
})();
