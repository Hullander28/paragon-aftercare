/* Paragon Aftercare — static PWA, no server, no dependencies. */
(function () {
  'use strict';

  var APP_BASE = 'https://hullander28.github.io/paragon-aftercare/';
  var LS_KEY = 'pt-aftercare-v1';
  var DB_NAME = 'pt-aftercare-photos';
  var TOUCHUP_DAY = 42;

  var APP_NAME = 'Paragon Aftercare';
  var PARAGON = {
    shop: 'Paragon Tattoos',
    mono: 'PT',
    tag: 'Custom tattoo & piercing · Cartersville, GA',
    phone: '(678) 792-8122',
    email: 'paragontattoos@gmail.com',
    addr: '1243 Joe Frank Harris Pkwy SE, Cartersville, GA 30120',
    hours: 'Open daily, 10:00 AM – 6:00 PM',
    book: 'https://paragon-demo-live.fly.dev/request',
    accent: '#c8102e'
  };
  var ARTISTS = ['Steven Hullander', 'Alex Payne', 'Adam Smith', 'Abigail Ellison', 'Logan Polick', 'Megan Stiles'];
  var PLACEMENTS = ['Forearm', 'Upper arm', 'Shoulder', 'Wrist / hand', 'Chest', 'Back', 'Ribs / side', 'Stomach', 'Thigh', 'Calf / shin', 'Ankle / foot', 'Neck', 'Other'];
  var PARAM_KEYS = ['shop', 'accent', 'phone', 'book', 'tag', 'addr', 'hours', 'mono', 'email'];

  /* ---------------- utils ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDate(s) { var p = String(s || '').split('-').map(Number); return new Date(p[0], (p[1] || 1) - 1, p[2] || 1); }
  function addDays(s, n) { var d = parseDate(s); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 86400000); }
  function fmtDate(s) { try { return parseDate(s).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return s; } }
  function fmtShort(s) { try { return parseDate(s).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); } catch (e) { return s; } }
  function telDigits(p) { var d = String(p || '').replace(/[^\d+]/g, ''); if (d && d[0] !== '+' && d.length === 10) d = '+1' + d; else if (d && d[0] !== '+') d = '+' + d; return d; }
  function safeUrl(u) { u = String(u || '').trim(); if (!u) return ''; if (/^https?:\/\//i.test(u)) return u; if (/^[\w.-]+\.[a-z]{2,}/i.test(u)) return 'https://' + u; return ''; }
  function hexOk(h) { return /^#?[0-9a-f]{6}$/i.test(String(h || '').trim()) || /^#?[0-9a-f]{3}$/i.test(String(h || '').trim()); }
  function normHex(h) { h = String(h || '').trim().replace('#', ''); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; return '#' + h.toLowerCase(); }
  function rgb(h) { h = normHex(h).slice(1); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function toHex(c) { return '#' + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return v.toString(16).padStart(2, '0'); }).join(''); }
  function lum(h) { var c = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function contrast(a, b) { var l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return toHex(x.map(function (v, i) { return v + (y[i] - v) * t; })); }
  function onAccent(h) { return contrast(h, '#ffffff') >= contrast(h, '#0e0e0f') ? '#ffffff' : '#0e0e0f'; }
  function lightenForDark(h) { var c = h, i = 0; while (contrast(c, '#17171e') < 4.5 && i < 20) { c = mix(c, '#ffffff', 0.12); i++; } return c; }

  var toastTimer;
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 2600); }

  /* ---------------- state ---------------- */
  function load() {
    try { var s = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (s && typeof s === 'object') { s.tattoos = s.tattoos || []; return s; } } catch (e) {}
    return { tattoos: [], activeId: null, studio: null };
  }
  function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { toast('Could not save on this device.'); } }
  var state = load();

  // White-label query params (?shop=&accent=&phone=&book=&tag=&addr=&hours=&mono=)
  (function readParams() {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    var found = {}, any = false;
    PARAM_KEYS.forEach(function (k) { if (q.has(k) && q.get(k).trim()) { found[k] = q.get(k).trim().slice(0, 200); any = true; } });
    if (q.get('reset') === '1') { state.studio = null; save(); return; }
    if (any) {
      if (found.accent && !hexOk(found.accent)) delete found.accent; else if (found.accent) found.accent = normHex(found.accent);
      state.studio = found; save();
    }
  })();

  function studio() {
    var s = {}, k;
    for (k in PARAGON) s[k] = PARAGON[k];
    if (state.studio) {
      for (k in state.studio) if (state.studio[k]) s[k] = state.studio[k];
      if (state.studio.shop && state.studio.shop !== PARAGON.shop) {
        // Other studio: don't carry Paragon's details unless they were provided.
        ['tag', 'phone', 'email', 'addr', 'hours', 'book'].forEach(function (f) { if (!state.studio[f]) s[f] = ''; });
        if (!state.studio.mono) s.mono = state.studio.shop.split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 3).toUpperCase();
      }
    }
    s.accent = hexOk(s.accent) ? normHex(s.accent) : PARAGON.accent;
    return s;
  }
  function applyTheme() {
    var s = studio(), r = document.documentElement.style;
    r.setProperty('--accent', s.accent);
    r.setProperty('--accent-deep', mix(s.accent, '#000000', 0.22));
    r.setProperty('--accent-light', lightenForDark(s.accent));
    r.setProperty('--on-accent', onAccent(s.accent));
    document.title = s.shop === PARAGON.shop ? APP_NAME : s.shop + ' · Aftercare';
  }
  function mapsUrl(s) {
    if (s.shop === PARAGON.shop && s.addr === PARAGON.addr) return 'https://www.google.com/maps/dir/?api=1&destination=Paragon+Tattoos%2C+1243+Joe+Frank+Harris+Pkwy+SE%2C+Cartersville%2C+GA+30120';
    return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent((s.shop ? s.shop + ', ' : '') + s.addr);
  }

  function active() { return state.tattoos.filter(function (t) { return t.id === state.activeId; })[0] || state.tattoos[0] || null; }
  function healDay(t, on) { return daysBetween(t.date, on || todayStr()) + 1; }
  function isSecond(t) { return t.wrap === 'secondskin'; }

  /* ---------------- healing content ---------------- */
  var PHASES = [
    { id: 1, from: 1, to: 3, label: 'Days 1–3', title: 'Fresh Ink & Wrap Care',
      desc: 'Your tattoo is an open wound. Keep it clean, protected and lightly moisturized.',
      dos: ['Wash your hands before touching it', 'Wash gently with lukewarm water and antibacterial, fragrance-free soap', 'Pat dry with a clean paper towel', 'Wear loose, clean clothing'],
      ssDos: ['Wash your hands before touching it', 'Change SecondSkin on Day 1 and Day 3', 'When changing it, wash gently with antibacterial, fragrance-free soap and pat dry', 'Wear loose, clean clothing'],
      donts: ['No soaking: baths, pools, hot tubs, lakes', 'No picking, scratching or peeling', 'No gym sweat or heavy workouts', 'No direct sun or tanning'],
      ss: 'We advise changing SecondSkin 1 day, 3 days, and 5 days after the tattoo (Day 1, Day 3, and Day 5). Never wear a piece longer than 1 week. Do not apply lotion before applying a piece of SecondSkin. Peel the old piece of SecondSkin off like a Command strip, not like a Band-Aid. Fluid, ink and plasma pooling under the film is normal.',
      tr: 'Remove the bandage after the time your artist gave you (often 2–4 hours, sometimes overnight), then start gentle washing.' },
    { id: 2, from: 4, to: 10, label: 'Days 4–10', title: 'Peeling & Itching',
      desc: 'The top layer dries, flakes and itches like a sunburn. This is normal healing.',
      dos: ['Wash 2 times a day', 'Moisturize with a thin layer of unscented lotion', 'Tap or pat itches instead of scratching', 'Keep sleeping on clean sheets'],
      ssDos: ['Change SecondSkin on Day 5', 'Once the film is off, wash gently and moisturize with a thin layer of unscented lotion', 'Tap or pat itches instead of scratching', 'Keep sleeping on clean sheets'],
      donts: ['Don\'t peel or pick flakes', 'Don\'t scratch with nails', 'No swimming or soaking', 'Avoid tight or rough fabric rubbing it'],
      ss: 'Change SecondSkin on Day 5, the last scheduled change. After that, keep the piece on only as long as your artist advised, and never wear a piece longer than 1 week. To remove or change it, peel the old piece of SecondSkin off like a Command strip, not like a Band-Aid. Pull it back slowly over itself in a warm shower, never straight up. Do not apply lotion before applying a piece of SecondSkin.',
      tr: 'Expect flaking and light peeling. Keep moisturizing lightly so it doesn\'t crack.' },
    { id: 3, from: 11, to: 21, label: 'Days 11–21', title: 'Surface Settled & UV Care',
      desc: 'The surface looks healed and may look dull, cloudy or shiny. Deeper layers are still healing.',
      dos: ['Moisturize daily', 'Protect from the sun with clothing', 'Keep using gentle, fragrance-free products', 'Stay hydrated'],
      donts: ['No tanning beds', 'Don\'t scrub or exfoliate the area', 'Avoid harsh products, retinoids or perfume on it', 'Don\'t pick any remaining dry spots'],
      ss: 'The SecondSkin should be off by now, since no piece should be worn longer than 1 week. If it is still on, peel the old piece of SecondSkin off like a Command strip, not like a Band-Aid. Once the film is off and skin has closed, treat it like any healing tattoo: gentle wash with antibacterial, fragrance-free soap and a thin layer of unscented lotion.',
      tr: 'Keep the routine light: wash, dry, thin moisturizer.' },
    { id: 4, from: 22, to: 999, label: 'Weeks 4–6', title: 'Deep Healing & Touch-Up Window',
      desc: 'Fully settled around week 6. Check for light spots or gaps that may need a touch-up.',
      dos: ['Moisturize regularly', 'Use SPF 30+ on healed tattoos in the sun', 'Check for faded spots or gaps around week 6', 'Reach out to the studio about a touch-up if needed'],
      donts: ['Don\'t skip sunscreen long-term', 'Don\'t judge final color before week 6', 'Avoid abrasive scrubs on fresh-looking areas'],
      ss: 'Color can look slightly muted until the skin fully settles.',
      tr: 'Color can look slightly muted until the skin fully settles.' }
  ];
  function productNote(s) {
    return '<aside class="card disclaimer" role="note"><p class="callout-label">Shop guidance</p><p><b>Note:</b> ' + esc(s.shop) + ' advises against using Aquaphor or A&amp;D ointment. Use antibacterial, fragrance-free soap to wash and unscented lotion to moisturize.</p></aside>';
  }

  function ssNote() {
    return '<aside class="card disclaimer" role="note"><p class="callout-label">SecondSkin / Saniderm schedule</p><p><b>We advise changing SecondSkin 1 day, 3 days, and 5 days after the tattoo (Day 1, Day 3, and Day 5).</b> Never wear a piece longer than 1 week. Do not apply lotion before applying a piece of SecondSkin. <b>Peel the old piece of SecondSkin off like a Command strip, not like a Band-Aid.</b></p></aside>';
  }

  function phaseFor(day) { for (var i = 0; i < PHASES.length; i++) if (day <= PHASES[i].to) return PHASES[i]; return PHASES[3]; }

  function tasksFor(t, day) {
    var ss = isSecond(t), L = [];
    function a(id, title, d) { L.push({ id: id, title: title, d: d }); }
    var SS_CHANGE = 'We advise changing SecondSkin 1 day, 3 days, and 5 days after the tattoo (Day 1, Day 3, and Day 5). Peel the old piece of SecondSkin off like a Command strip, not like a Band-Aid. Pull it back slowly over itself in a warm shower, wash gently with antibacterial, fragrance-free soap and pat dry, then apply a fresh piece. Do not apply lotion before applying a piece of SecondSkin. Never wear a piece longer than 1 week.';
    if (day < 1) return [];
    if (day <= 3) {
      if (ss) {
        if (day === 1 || day === 3) a('ss-change', 'Change your SecondSkin today', SS_CHANGE);
        else a('ss-check', 'Check the SecondSkin seal', 'Edges lifting a little is okay. If fluid leaks out past the edge, change the piece: peel the old piece of SecondSkin off like a Command strip, not like a Band-Aid, then wash, pat dry and apply a fresh piece without lotion underneath. Your next scheduled change is Day 3.');
        a('wash-hands', 'Wash hands before touching', 'Only touch the area with clean hands.');
        a('shower', 'Shower normally, no soaking', 'The film is water-resistant, but don\'t soak it in a bath, pool or hot tub.');
        a('pat', 'Pat the film dry', 'Gently pat with a clean towel after showering.');
        a('loose', 'Wear loose, clean clothing', 'Avoid rubbing and tight waistbands or straps.');
        a('nosun', 'Keep it out of the sun', 'Cover with loose clothing when outdoors.');
      } else {
        if (day === 1) a('tr-remove', 'Remove the bandage when advised', 'Usually 2–4 hours after your session, or as your artist said.');
        a('wash-hands', 'Wash hands before touching', 'Only touch the area with clean hands.');
        a('wash', day === 1 ? 'Wash gently with antibacterial, fragrance-free soap' : 'Wash gently 2–3 times today', 'Lukewarm water, antibacterial, fragrance-free soap, fingertips only. Rinse well.');
        a('dry', 'Pat dry with a clean paper towel', 'Don\'t rub. Let it air dry a few minutes.');
        a('moist', 'Apply a very thin layer of unscented lotion', 'A little goes a long way.');
        a('loose', 'Wear loose, clean clothing', 'Avoid rubbing and tight waistbands or straps.');
        a('nosun', 'Keep it out of the sun', 'Cover with loose clothing when outdoors.');
      }
    } else if (day <= 10) {
      if (ss && day === 4) a('ss-check', 'Check the SecondSkin seal', 'Edges lifting a little is okay. If fluid leaks out past the edge, change the piece: peel the old piece of SecondSkin off like a Command strip, not like a Band-Aid, then wash, pat dry and apply a fresh piece without lotion underneath. Your next scheduled change is Day 5.');
      if (ss && day === 5) a('ss-change', 'Change your SecondSkin today', SS_CHANGE);
      if (ss && day > 5) a('ss-remove', 'Remove SecondSkin before this piece has been on for 1 week', 'Day 5 was the last scheduled change. Never wear a piece longer than 1 week. When it comes off, peel the old piece of SecondSkin off like a Command strip, not like a Band-Aid, pulling it back slowly over itself in a warm shower.');
      if (!(ss && day <= 5)) {
        a('wash-hands', 'Wash hands before touching', 'Clean hands only.');
        a('wash', 'Wash gently twice today', 'Lukewarm water and antibacterial, fragrance-free soap.');
        a('moist', 'Moisturize with a thin layer', ss ? 'Once the SecondSkin is off, use unscented lotion 2–3 times a day, especially when it feels tight. Do not apply lotion before applying a piece of SecondSkin.' : 'Unscented lotion 2–3 times a day, especially when it feels tight.');
      } else {
        a('wash-hands', 'Wash hands before touching', 'Only touch the area with clean hands.');
        a('shower', 'Shower normally, no soaking', 'The film is water-resistant, but don\'t soak it in a bath, pool or hot tub.');
        a('pat', 'Pat the film dry', 'Gently pat with a clean towel after showering.');
      }
      a('nopick', 'Don\'t scratch or pick peeling skin', ss && day <= 10 ? 'Itching and flaking are normal. Tap or pat it gently. If the SecondSkin is still on, pat through the film; once it is off, you can add a little unscented lotion. Do not apply lotion before applying a piece of SecondSkin.' : 'Itching and flaking are normal. Tap it or add a little lotion.');
      a('nosun', 'Keep it out of the sun', 'No tanning. Cover with loose clothing.');
      a('noswim', 'Skip swimming and soaking', 'No pools, hot tubs, baths or lakes until healed.');
    } else if (day <= 21) {
      if (ss && day <= 12) a('ss-remove', 'Make sure the SecondSkin is off', 'Never wear a piece longer than 1 week, so the piece applied on Day 5 should be off by now. If it is still on, peel the old piece of SecondSkin off like a Command strip, not like a Band-Aid, pulling it back slowly over itself in a warm shower.');
      a('wash', 'Wash gently once or twice', 'Keep it clean with antibacterial, fragrance-free soap.');
      a('moist', 'Moisturize daily', 'The surface can feel dry or look cloudy while deeper layers heal.');
      a('uv', 'Protect from UV', 'Cover with clothing. Once fully closed, sunscreen is okay if you\'ll be outside.');
      a('gentle', 'Skip scrubs and harsh products', 'No exfoliating, retinoids or perfumed lotions on the tattoo.');
      a('noswim', 'Avoid pools and hot tubs', 'Wait until it\'s fully healed, around 4 weeks.');
    } else {
      a('moist', 'Keep it moisturized', 'Healthy, hydrated skin keeps color looking rich.');
      a('spf', 'Use SPF 30+ in the sun', 'UV is the biggest cause of fading.');
      if (day < TOUCHUP_DAY) a('look', 'Check for light spots or gaps', 'Around week 6 is the touch-up window if anything healed unevenly.');
      else a('touchup', 'Do your 6-week touch-up check', 'Look for faded spots, gaps or blowouts. Use the Care tab to book or text the studio.');
      a('habit', 'Make sun care a habit', 'Protect your tattoo long-term to keep it sharp.');
    }
    return L;
  }

  function dayDone(t, ds) {
    var day = healDay(t, ds); if (day < 1 || ds > todayStr()) return false;
    var tasks = tasksFor(t, day), done = (t.checks && t.checks[ds]) || [];
    return tasks.length > 0 && tasks.every(function (k) { return done.indexOf(k.id) >= 0; });
  }
  function streak(t) {
    var d = todayStr(), n = 0;
    if (healDay(t) < 1) return 0;
    if (!dayDone(t, d)) d = addDays(d, -1);
    while (d >= t.date && dayDone(t, d)) { n++; d = addDays(d, -1); }
    return n;
  }

  var NORMAL = [
    ['ok', 'Normal', 'Clear or slightly colored fluid, ink or plasma under SecondSkin in the first 1–3 days. It can look like a little "ink packet" — that\'s expected.'],
    ['ok', 'Normal', 'Redness, warmth, tenderness and mild swelling for the first 2–3 days.'],
    ['ok', 'Normal', 'Light oozing that dries into a thin film or light scabbing in the first few days.'],
    ['ok', 'Normal', 'Itching, tightness, flaking and peeling like a sunburn, usually days 3–10.'],
    ['ok', 'Normal', 'A dull, cloudy, shiny or slightly faded look during weeks 2–4 while the new skin settles.'],
    ['ok', 'Normal', 'Small raised bumps that come and go, especially with friction.'],
    ['warn', 'Call the shop', 'SecondSkin leaking fluid out past the edges, or the film coming off in the first day.'],
    ['warn', 'Call the shop', 'Redness or swelling that gets worse after day 3, or thick scabs and heavy cracking.'],
    ['warn', 'Call the shop', 'Patchy ink loss, gaps or blurred lines once healed — a touch-up may help.'],
    ['warn', 'Call the shop', 'A rash, lots of small bumps, or itching that doesn\'t settle (possible product or ink reaction).'],
    ['bad', 'See a doctor', 'Pus (thick yellow or green), a bad smell, red streaks spreading from the tattoo, or fever and chills.'],
    ['bad', 'See a doctor', 'Severe pain, swelling that keeps growing, or signs of an allergic reaction like hives or trouble breathing (call emergency services).']
  ];

  /* ---------------- IndexedDB photos ---------------- */
  var dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('no idb'));
      var r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains('photos')) { var s = d.createObjectStore('photos', { keyPath: 'id' }); s.createIndex('tattooId', 'tattooId'); } };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    return dbP;
  }
  function idbReq(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction('photos', mode), st = tx.objectStore('photos'), rq = fn(st);
        tx.oncomplete = function () { res(rq ? rq.result : undefined); };
        tx.onerror = function () { rej(tx.error); };
        tx.onabort = function () { rej(tx.error); };
      });
    });
  }
  function photosFor(tid) {
    return idbReq('readonly', function (st) { return st.index('tattooId').getAll(tid); }).then(function (list) {
      list = list || [];
      list.sort(function (a, b) { return a.day - b.day || a.ts - b.ts; });
      return list;
    }).catch(function () { return []; });
  }
  function photoPut(p) { return idbReq('readwrite', function (st) { return st.put(p); }); }
  function photoDel(id) { return idbReq('readwrite', function (st) { return st.delete(id); }); }
  function photosDelTattoo(tid) {
    return photosFor(tid).then(function (l) { return Promise.all(l.map(function (p) { return photoDel(p.id); })); });
  }

  function loadImage(file) {
    return new Promise(function (res, rej) {
      if (window.createImageBitmap) {
        createImageBitmap(file, { imageOrientation: 'from-image' }).then(res, function () { fallback(); });
      } else fallback();
      function fallback() {
        var url = URL.createObjectURL(file), img = new Image();
        img.onload = function () { res(img); setTimeout(function () { URL.revokeObjectURL(url); }, 5000); };
        img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('decode')); };
        img.src = url;
      }
    });
  }
  function compress(file, max) {
    max = max || 1080;
    return loadImage(file).then(function (img) {
      var w = img.width || img.naturalWidth, h = img.height || img.naturalHeight;
      var sc = Math.min(1, max / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * sc)), ch = Math.max(1, Math.round(h * sc));
      var c = document.createElement('canvas'); c.width = cw; c.height = ch;
      var ctx = c.getContext('2d'); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(img, 0, 0, cw, ch);
      if (img.close) try { img.close(); } catch (e) {}
      return new Promise(function (res, rej) {
        if (c.toBlob) c.toBlob(function (b) { b ? res({ blob: b, w: cw, h: ch }) : rej(new Error('blob')); }, 'image/jpeg', 0.82);
        else { try { var u = c.toDataURL('image/jpeg', 0.82); res({ blob: dataURLtoBlob(u), w: cw, h: ch }); } catch (e) { rej(e); } }
      });
    });
  }
  function dataURLtoBlob(u) { var p = u.split(','), bin = atob(p[1]), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); return new Blob([arr], { type: 'image/jpeg' }); }

  /* ---------------- calendar .ics ---------------- */
  function icsEsc(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function fold(line) { // RFC 5545: fold at 75 octets
    var out = '', bytes = 0, cur = '';
    for (var i = 0; i < line.length; i++) {
      var ch = line[i], b = unescape(encodeURIComponent(ch)).length;
      if (bytes + b > 74) { out += cur + '\r\n '; cur = ''; bytes = 1; }
      cur += ch; bytes += b;
    }
    return out + cur;
  }
  function stampUTC() { var d = new Date(); return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z'; }
  function buildICS(t) {
    var s = studio(), today = todayStr(), start = t.date > today ? t.date : today;
    var end = addDays(t.date, TOUCHUP_DAY - 1), touch = end;
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//' + s.shop + '//Aftercare//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + icsEsc(s.shop === PARAGON.shop ? APP_NAME : s.shop + ' Aftercare')];
    var stamp = stampUTC();
    function alarm(desc) { return ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(desc), 'TRIGGER:PT0M', 'END:VALARM']; }
    if (start <= end) {
      var n = daysBetween(start, end) + 1;
      var phase = phaseFor(healDay(t, start));
      var tasks = tasksFor(t, healDay(t, start)).map(function (k) { return '• ' + k.title; }).join('\n');
      lines = lines.concat([
        'BEGIN:VEVENT', 'UID:' + t.id + '-daily@paragon-aftercare', 'DTSTAMP:' + stamp,
        'DTSTART:' + start.replace(/-/g, '') + 'T090000', 'DTEND:' + start.replace(/-/g, '') + 'T091500',
        'RRULE:FREQ=DAILY;COUNT=' + n,
        'SUMMARY:' + icsEsc((s.shop === PARAGON.shop ? APP_NAME : s.shop + ' aftercare') + ': ' + t.name),
        'DESCRIPTION:' + icsEsc('Daily healing check for "' + t.name + '". Starting phase: ' + phase.title + '.\n' + tasks + '\nOpen ' + (s.shop === PARAGON.shop ? APP_NAME : 'your aftercare tracker') + ' to check off today\'s tasks.'),
        'TRANSP:TRANSPARENT'
      ], alarm((s.shop === PARAGON.shop ? APP_NAME : s.shop + ' aftercare') + ': ' + t.name), ['END:VEVENT']);
    }
    if (touch >= today) {
      lines = lines.concat([
        'BEGIN:VEVENT', 'UID:' + t.id + '-touchup@paragon-aftercare', 'DTSTAMP:' + stamp,
        'DTSTART:' + touch.replace(/-/g, '') + 'T100000', 'DTEND:' + touch.replace(/-/g, '') + 'T103000',
        'SUMMARY:' + icsEsc('6-week touch-up check: ' + t.name),
        'DESCRIPTION:' + icsEsc('Your tattoo "' + t.name + '" is 6 weeks healed today. Check for light spots or gaps. Questions or touch-up? ' + s.shop + (s.phone ? ' ' + s.phone : '') + (s.book ? ' · Book: ' + s.book : '')),
        'TRANSP:TRANSPARENT'
      ], alarm('6-week touch-up check: ' + t.name), ['END:VEVENT']);
    }
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }
  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = filename; a.rel = 'noopener';
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 4000);
  }
  function isNativeShell() {
    try {
      if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) return true;
    } catch (e) {}
    var ua = navigator.userAgent || '';
    if (/; wv\)/.test(ua) || /Capacitor/i.test(ua)) return true;
    var ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return !!(ios && !/Safari\//.test(ua));
  }
  function fileFromBlob(blob, filename, type) {
    try { return new File([blob], filename, { type: type || blob.type || 'application/octet-stream' }); } catch (e) { return null; }
  }
  function canShareFiles(file) {
    try { return !!(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (e) { return false; }
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (res, rej) {
      var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.left = '-9999px'; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? res() : rej(new Error('copy')); } catch (e) { rej(e); }
      document.body.removeChild(ta);
    });
  }
  function hideSheet() { var el = $('#sheet'); if (el) { el.hidden = true; el.innerHTML = ''; } }
  function showSheet(html) {
    var el = $('#sheet'); if (!el) return;
    el.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
    el.hidden = false;
    el.onclick = function (e) { if (e.target === el) hideSheet(); };
    var close = $('#sheetClose'); if (close) close.onclick = hideSheet;
  }
  function reminderScheduleText(t) {
    var s = studio(), today = todayStr(), start = t.date > today ? t.date : today;
    var touch = addDays(t.date, TOUCHUP_DAY - 1);
    var lines = [
      (s.shop === PARAGON.shop ? APP_NAME : s.shop + ' aftercare') + ' reminders for "' + t.name + '"',
      'Daily 9:00 AM check-in from ' + fmtDate(start) + ' through ' + fmtDate(addDays(t.date, TOUCHUP_DAY - 1)) + '.',
      '6-week touch-up check: ' + fmtDate(touch) + ' at 10:00 AM.'
    ];
    if (s.phone) lines.push('Studio: ' + s.shop + ' ' + s.phone);
    return lines.join('\n');
  }

  /* ---------------- views ---------------- */
  var app = $('#app'), nav = $('#nav');
  var tab = 'today';
  var ui = { adding: false, editing: null, pendingPhoto: null, openNormal: false };

  function header(sub) {
    var s = studio();
    return '<header class="top"><div class="mono" aria-hidden="true">' + esc(s.mono) + '</div><div class="brand"><h1>' + esc(s.shop === PARAGON.shop ? APP_NAME : s.shop) + '</h1><p>' + esc(sub || s.tag || 'Aftercare') + '</p></div></header>';
  }
  function footer() {
    return '<p class="foot">' + esc(studio().shop === PARAGON.shop ? APP_NAME : studio().shop + ' · Aftercare') + ' · <a href="#shop" id="shopLink">Studio QR</a></p>';
  }

  function render() {
    applyTheme();
    var isShop = location.hash === '#shop';
    if (isShop || tab !== 'messages') stopChatWork();
    document.body.classList.toggle('shop', isShop);
    document.body.classList.remove('parlor');
    if (isShop) { nav.hidden = true; document.body.classList.add('no-nav'); loadQR(renderShop); window.scrollTo(0, 0); return; }
    var t = active();
    if (!t || ui.adding || ui.editing) { nav.hidden = true; document.body.classList.add('no-nav'); renderOnboarding(ui.editing ? active() : null); window.scrollTo(0, 0); return; }
    document.body.classList.remove('no-nav');
    nav.hidden = false;
    $$('.nav button').forEach(function (b) { var on = b.dataset.tab === tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (tab === 'today') renderToday(t);
    else if (tab === 'timeline') renderTimeline(t);
    else if (tab === 'journal') renderJournal(t);
    else if (tab === 'parlor') renderParlor();
    else if (tab === 'messages') renderMessages(t);
    else renderCare(t);
  }

  /* Paragon Parlor game: the iframe is mounted only while this tab is open, so leaving the tab
     removes it and stops the game audio. The game keeps its save in localStorage on this origin. */
  var PARLOR_URL = './parlor/index.html';
  var qrLoader = null;
  function loadQR(cb) {
    if (typeof qrcode === 'function') { cb(); return; }
    if (!qrLoader) {
      qrLoader = new Promise(function (res, rej) {
        var s = document.createElement('script');
        s.src = './vendor/qrcode.js';
        s.onload = function () { res(); };
        s.onerror = function () { qrLoader = null; rej(new Error('qr')); };
        document.head.appendChild(s);
      });
    }
    qrLoader.then(cb, function () { toast('QR generator could not be loaded.'); });
  }
  function renderParlor() {
    document.body.classList.add('parlor');
    var native = isNativeShell();
    app.innerHTML =
      '<section class="parlor-bar"><h1>Paragon <span>Parlor</span></h1>' +
      '<a class="parlor-full" href="' + PARLOR_URL + '"' + (native ? '' : ' target="_blank" rel="noopener"') + ' aria-label="Open Paragon Parlor fullscreen">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>Fullscreen</a></section>' +
      '<iframe class="parlor-frame" id="parlorFrame" src="' + PARLOR_URL + '" title="Paragon Parlor game" allow="autoplay; fullscreen; web-share" loading="eager"></iframe>';
  }

  function switcher() {
    var t = active();
    var opts = state.tattoos.map(function (x) { return '<option value="' + x.id + '"' + (x.id === t.id ? ' selected' : '') + '>' + esc(x.name) + (x.placement ? ' · ' + esc(x.placement) : '') + '</option>'; }).join('');
    return '<div class="switcher"><label class="sr" for="tatSel">Active tattoo</label><select id="tatSel">' + opts + '</select><button type="button" class="btn small-btn" id="addTat">+ New</button></div>';
  }
  function bindSwitcher() {
    var sel = $('#tatSel'); if (sel) sel.onchange = function () { state.activeId = sel.value; save(); render(); };
    var add = $('#addTat'); if (add) add.onclick = function () { ui.adding = true; render(); };
  }

  /* onboarding */
  function renderOnboarding(edit) {
    var s = studio(), first = !state.tattoos.length && !edit;
    var v = edit || { name: '', placement: '', wrap: '', date: todayStr(), artist: '', client: '' };
    var artistKnown = ARTISTS.indexOf(v.artist) >= 0;
    var artistSel = v.artist ? (artistKnown ? v.artist : '__other') : '';
    var isParagon = s.shop === PARAGON.shop;
    var artistOpts = '<option value="">Choose your artist (optional)</option>' + (isParagon ? ARTISTS.map(function (a) { return '<option' + (artistSel === a ? ' selected' : '') + '>' + a + '</option>'; }).join('') : '') + '<option value="__other"' + (artistSel === '__other' ? ' selected' : '') + '>Other / type a name</option>';
    app.innerHTML = header() +
      (first
        ? '<section class="welcome"><p class="kicker">' + esc(studio().shop === PARAGON.shop ? APP_NAME : studio().shop + ' · Aftercare') + '</p><h2>Welcome' + (v.client ? ', ' + esc(v.client) : '') + '. Let’s heal that tattoo right.</h2><p class="lede">Set up your healing plan in about 20 seconds. Your daily checklist, timeline, photo journal and 6-week touch-up reminder are built from these answers.</p><ul class="welcome-points"><li><span class="welcome-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 11.5 11 13.5 15.5 9"/><rect x="4" y="4" width="16" height="16" rx="3"/></svg></span><div><b>Daily checklist</b><span>Phase-aware care for every healing day</span></div></li><li><span class="welcome-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.2"/></svg></span><div><b>Photo journal</b><span>Private check-ins that stay on this phone</span></div></li><li><span class="welcome-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 1.5"/></svg></span><div><b>6-week reminder</b><span>Touch-up window, calendar file, studio contact</span></div></li></ul></section>'
        : '<section class="card hero"><p class="kicker">' + (edit ? 'Edit tattoo' : 'New tattoo') + '</p><h2>' + (edit ? 'Update this tattoo' : 'Add another tattoo') + '</h2></section>') +
      '<form class="card setup-card" id="obForm" novalidate>' +
      '<h2>' + (first ? 'Your healing plan' : (edit ? 'Tattoo details' : 'New tattoo details')) + '</h2>' +
      '<p class="muted small setup-lead">A few details so Today, Timeline and Care stay accurate.</p>' +
      '<div class="field"><label for="fName">Tattoo name</label><input type="text" id="fName" maxlength="60" placeholder="e.g. Rose on forearm" value="' + esc(v.name) + '" autocomplete="off"><p class="hint">Any name you\'ll recognize.</p></div>' +
      '<div class="field"><label for="fPlace">Body placement</label><select id="fPlace"><option value="">Choose placement (optional)</option>' + PLACEMENTS.map(function (p) { return '<option' + (v.placement === p ? ' selected' : '') + '>' + p + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><span class="lbl">Wrap type</span><div class="choice" role="radiogroup" aria-label="Wrap type">' +
      '<label class="' + (v.wrap === 'secondskin' ? 'on' : '') + '"><input type="radio" name="wrap" value="secondskin"' + (v.wrap === 'secondskin' ? ' checked' : '') + '><span class="choice-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></span><div>SecondSkin / Saniderm<span>Clear adhesive film</span></div></label>' +
      '<label class="' + (v.wrap === 'traditional' ? 'on' : '') + '"><input type="radio" name="wrap" value="traditional"' + (v.wrap === 'traditional' ? ' checked' : '') + '><span class="choice-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 4h10v4H7zM6 8h12v12H6z"/><path d="M9 12h6"/></svg></span><div>Traditional wrap<span>Bandage / plastic wrap</span></div></label>' +
      '</div></div>' +
      '<div class="field"><label for="fDate">Tattoo date</label><input type="date" id="fDate" value="' + esc(v.date || todayStr()) + '"></div>' +
      '<div class="field"><label for="fArtist">Artist</label><select id="fArtist">' + artistOpts + '</select>' +
      '<input type="text" id="fArtistOther" maxlength="60" placeholder="Artist name" style="margin-top:8px" value="' + esc(artistKnown ? '' : v.artist) + '"' + (artistSel === '__other' ? '' : ' hidden') + '></div>' +
      '<div class="field"><label for="fClient">Your name (optional)</label><input type="text" id="fClient" maxlength="60" value="' + esc(v.client || '') + '" autocomplete="given-name"></div>' +
      '<p class="err" id="obErr" hidden></p>' +
      '<button type="submit" class="btn primary block">' + (edit ? 'Save changes' : 'Start my healing plan') + '</button>' +
      ((ui.adding || edit) && state.tattoos.length ? '<button type="button" class="btn block" id="obCancel" style="margin-top:10px">Cancel</button>' : '') +
      '</form>' +
      (first && (s.phone || s.addr) ? '<section class="card"><h3>' + esc(s.shop) + '</h3><ul class="info-list">' +
        (s.phone ? '<li><span class="k">Phone</span><a href="tel:' + telDigits(s.phone) + '">' + esc(s.phone) + '</a></li>' : '') +
        (s.addr ? '<li><span class="k">Address</span>' + esc(s.addr) + '</li>' : '') +
        (s.hours ? '<li><span class="k">Hours</span>' + esc(s.hours) + '</li>' : '') + '</ul></section>' : '') +
      footer();

    $$('.choice input').forEach(function (r) { r.onchange = function () { $$('.choice label').forEach(function (l) { l.classList.toggle('on', l.querySelector('input').checked); }); }; });
    var as = $('#fArtist'); as.onchange = function () { var o = $('#fArtistOther'); o.hidden = as.value !== '__other'; if (!o.hidden) o.focus(); };
    var c = $('#obCancel'); if (c) c.onclick = function () { ui.adding = false; ui.editing = null; render(); };
    $('#obForm').onsubmit = function (e) {
      e.preventDefault();
      var wrap = ($('.choice input:checked') || {}).value || '';
      var name = $('#fName').value.trim();
      var date = $('#fDate').value || todayStr();
      var err = $('#obErr');
      if (!wrap) { err.textContent = 'Please choose your wrap type.'; err.hidden = false; return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = todayStr();
      var artist = as.value === '__other' ? $('#fArtistOther').value.trim() : as.value;
      var data = { name: name || 'My tattoo', placement: $('#fPlace').value, wrap: wrap, date: date, artist: artist, client: $('#fClient').value.trim() };
      if (edit) { for (var k in data) edit[k] = data[k]; ui.editing = null; }
      else { var t = { id: uid(), checks: {}, created: Date.now() }; for (var k2 in data) t[k2] = data[k2]; state.tattoos.push(t); state.activeId = t.id; ui.adding = false; }
      save(); tab = 'today'; render(); window.scrollTo(0, 0);
      if (navigator.storage && navigator.storage.persist) try { navigator.storage.persist(); } catch (x) {}
    };
  }

  /* today */
  function renderToday(t) {
    var s = studio(), day = healDay(t), today = todayStr();
    var future = day < 1;
    var phase = phaseFor(Math.max(1, day));
    var tasks = tasksFor(t, day);
    var done = (t.checks && t.checks[today]) || [];
    var nDone = tasks.filter(function (k) { return done.indexOf(k.id) >= 0; }).length;
    var pct = tasks.length ? Math.round(nDone / tasks.length * 100) : 0;
    var html = header() + switcher() +
      '<section class="card hero today-hero"><p class="kicker">' + esc(t.name) + (t.placement ? ' · ' + esc(t.placement) : '') + '</p>' +
      '<div class="today-stage"><div class="ring" id="stRing" style="--p:' + pct + '" aria-hidden="true"><div class="ring-core"><span class="ring-day">' + (future ? '–' : day) + '</span><span class="ring-sub" id="stPct">' + pct + '%</span></div></div>' +
      '<div class="today-copy">' +
      (future ? '<h2>Appointment on ' + esc(fmtDate(t.date)) + '</h2><p class="phase-line">Your daily checklist starts on tattoo day.</p>'
        : '<h2>Healing Day ' + day + (day > TOUCHUP_DAY ? ' · Healed' : '') + '</h2><p class="phase-line">' + esc(phase.label + ' · ' + phase.title) + '</p>') +
      '<p class="small muted" id="stMsg" style="margin:8px 0 0">' + (pct === 100 ? 'All done for today. Nice work!' : nDone + ' of ' + tasks.length + ' tasks done today') + '</p></div></div>' +
      '<div class="stats"><div class="stat"><b id="stDay">' + (future ? '–' : day) + '</b><span>Healing day</span></div>' +
      '<div class="stat"><b id="stStreak">' + streak(t) + '</b><span>Day streak</span></div>' +
      '<div class="stat"><b id="stCount">' + nDone + '/' + (tasks.length || 0) + '</b><span>Tasks today</span></div></div>' +
      '<div class="bar" aria-hidden="true"><i id="stBar" style="width:' + pct + '%"></i></div></section>';
    if (tasks.length) {
      html += '<section class="card"><h2>Today\'s checklist</h2><p class="small muted" style="margin:0">' + esc(fmtDate(today)) + ' · ' + (isSecond(t) ? 'SecondSkin / Saniderm' : 'Traditional wrap') + '</p><ul class="tasks">' +
        tasks.map(function (k) { var on = done.indexOf(k.id) >= 0; return '<li><label class="task' + (on ? ' done' : '') + '"><input type="checkbox" data-task="' + k.id + '"' + (on ? ' checked' : '') + '><span class="box" aria-hidden="true"></span><span class="task-copy"><span class="t">' + esc(k.title) + '</span><span class="d">' + esc(k.d) + '</span></span></label></li>'; }).join('') +
        '</ul></section>';
    }
    html += productNote(s);
    if (isSecond(t)) html += ssNote();
    html += '<section class="card"><h3>' + esc(phase.title) + '</h3><p class="note">' + esc(isSecond(t) ? phase.ss : phase.tr) + '</p><p class="muted" style="margin:0">' + esc(phase.desc) + '</p></section>' +
      '<section class="card"><h3>Care reminders</h3><p class="muted small">Add a daily 9:00 AM aftercare reminder through day 42, plus your 6-week touch-up check on ' + esc(fmtDate(addDays(t.date, TOUCHUP_DAY - 1))) + '.</p>' +
      '<button type="button" class="btn primary block" id="icsBtn">Add Reminders to Calendar</button><p class="small muted" style="margin:6px 0 0">Share or save a calendar file. If this phone cannot open calendar files, you can copy the reminder schedule instead.</p></section>' +
      '<p class="small muted" style="text-align:center"><button type="button" class="link-btn" id="editTat">Edit this tattoo</button>' + (state.tattoos.length ? ' · <button type="button" class="link-btn" id="delTat">Remove</button>' : '') + '</p>' +
      footer();
    app.innerHTML = html;
    bindSwitcher();
    $$('input[data-task]').forEach(function (cb) {
      cb.onchange = function () {
        t.checks = t.checks || {}; var arr = t.checks[today] || [];
        var id = cb.dataset.task, i = arr.indexOf(id);
        if (cb.checked && i < 0) arr.push(id); if (!cb.checked && i >= 0) arr.splice(i, 1);
        t.checks[today] = arr; save();
        cb.closest('.task').classList.toggle('done', cb.checked);
        var nd = tasks.filter(function (k) { return arr.indexOf(k.id) >= 0; }).length, p = Math.round(nd / tasks.length * 100);
        $('#stPct').textContent = p + '%'; $('#stBar').style.width = p + '%'; $('#stStreak').textContent = streak(t);
        var count = $('#stCount'); if (count) count.textContent = nd + '/' + tasks.length;
        var ring = $('#stRing'); if (ring) ring.style.setProperty('--p', p);
        $('#stMsg').textContent = p === 100 ? 'All done for today. Nice work!' : nd + ' of ' + tasks.length + ' tasks done today';
      };
    });
    $('#icsBtn').onclick = function () {
      var ics = buildICS(t);
      var filename = (s.shop.replace(/[^\w]+/g, '-') + '-aftercare-' + t.name.replace(/[^\w]+/g, '-')).toLowerCase() + '.ics';
      var text = reminderScheduleText(t);
      var blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      function showReminderSheet() {
        showSheet('<h2>Aftercare reminders</h2><p class="muted">This phone cannot always open calendar files from the app. Copy the schedule, or share it into Calendar, Notes, or Mail.</p>' +
          '<pre id="icsText">' + esc(text) + '</pre>' +
          '<div class="btn-col" style="margin-top:12px"><button type="button" class="btn primary" id="icsCopy">Copy reminder schedule</button>' +
          '<button type="button" class="btn" id="icsShareText">Share reminder text</button>' +
          '<button type="button" class="btn" id="sheetClose">Close</button></div>');
        $('#icsCopy').onclick = function () { copyText(text).then(function () { toast('Reminder schedule copied.'); }, function () { toast('Could not copy. Select the text and copy it.'); }); };
        $('#icsShareText').onclick = function () {
          if (navigator.share) navigator.share({ title: 'Aftercare reminders', text: text }).catch(function () {});
          else copyText(text).then(function () { toast('Reminder schedule copied.'); });
        };
      }
      var file = fileFromBlob(blob, filename, 'text/calendar');
      if (canShareFiles(file)) {
        navigator.share({ files: [file], title: 'Aftercare reminders', text: text }).catch(function (e) {
          if (e && e.name === 'AbortError') return;
          showReminderSheet();
        });
        return;
      }
      if (!isNativeShell()) {
        downloadBlob(blob, filename);
        toast('Calendar file ready. Open it to add reminders.');
        return;
      }
      showReminderSheet();
      if (navigator.share) navigator.share({ title: 'Aftercare reminders', text: text }).catch(function () {});
    };
    $('#editTat').onclick = function () { ui.editing = true; render(); };
    var del = $('#delTat'); if (del) del.onclick = function () {
      if (!confirm('Remove "' + t.name + '" and its photo check-ins from this phone?')) return;
      photosDelTattoo(t.id).then(function () {
        state.tattoos = state.tattoos.filter(function (x) { return x.id !== t.id; });
        state.activeId = state.tattoos.length ? state.tattoos[0].id : null; save(); render();
      });
    };
  }

  /* timeline */
  function renderTimeline(t) {
    var day = healDay(t);
    var currentPhase = day < 1 ? null : phaseFor(day);
    app.innerHTML = header() + switcher() +
      '<section class="card hero"><p class="kicker">Healing timeline</p><h2>' + esc(t.name) + '</h2><p class="muted">Tattooed ' + esc(fmtDate(t.date)) + ' · ' + (day < 1 ? 'Coming up' : 'Day ' + day) + ' · ' + (isSecond(t) ? 'SecondSkin / Saniderm' : 'Traditional wrap') + '</p></section>' +
      productNote(studio()) +
      (isSecond(t) ? ssNote() : '') +
      '<div class="phase-rail" role="tablist" aria-label="Healing phases">' + PHASES.map(function (p) {
        var cls = day > p.to ? 'past' : (day >= p.from && day >= 1 ? 'current' : '');
        return '<button type="button" class="' + cls + '" data-phase="' + p.id + '"' + (cls === 'current' ? ' aria-current="true"' : '') + '>' + esc(p.label) + '</button>';
      }).join('') + '</div>' +
      (currentPhase ? '<p class="now-phase"><b>Now</b> ' + esc(currentPhase.label + ' · ' + currentPhase.title) + '</p>' : '') +
      (currentPhase ? '<section class="card current-feature"><span class="badge">You are here</span><p class="kicker">' + esc(currentPhase.label) + '</p><h2>' + esc(currentPhase.title) + '</h2><p class="muted">' + esc(currentPhase.desc) + '</p><p class="small" style="margin:0"><b>' + (isSecond(t) ? 'SecondSkin: ' : 'Wrap: ') + '</b>' + esc(isSecond(t) ? currentPhase.ss : currentPhase.tr) + '</p></section>' : '') +
      '<section class="card"><h2>Full timeline</h2><ol class="phases">' + PHASES.map(function (p) {
        var cls = day > p.to ? 'past' : (day >= p.from && day >= 1 ? 'current' : 'upcoming');
        return '<li class="phase ' + cls + '" id="phase-' + p.id + '"><div class="ph">' + (cls === 'current' ? '<span class="badge">You are here</span>' : '') +
          '<p class="kicker" style="margin:0">' + esc(p.label) + '</p><h3>' + esc(p.title) + '</h3><p class="muted small" style="margin:0 0 6px">' + esc(p.desc) + '</p>' +
          '<p class="small" style="margin:0 0 8px"><b>' + (isSecond(t) ? 'SecondSkin: ' : 'Wrap: ') + '</b>' + esc(isSecond(t) ? p.ss : p.tr) + '</p>' +
          '<div class="dd"><div class="do"><h4>Do</h4><ul>' + (isSecond(t) && p.ssDos ? p.ssDos : p.dos).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' +
          '<div class="dont"><h4>Don\'t</h4><ul>' + p.donts.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div></div></div></li>';
      }).join('') + '</ol></section>' +
      '<section class="card"><h2>Is This Normal?</h2><p class="muted small">Tap a line to read more. When in doubt, call the studio.</p>' +
      NORMAL.map(function (n) { return '<details><summary><span><span class="tag ' + n[0] + '">' + n[1] + '</span>' + esc(n[2].split(/[.:—]/)[0].slice(0, 60)) + (n[2].length > 60 ? '…' : '') + '</span></summary><div class="body">' + esc(n[2]) + '</div></details>'; }).join('') +
      '</section>' +
      '<p class="small muted">General guidance only. Always follow the instructions your artist gave you, and contact a medical professional for signs of infection.</p>' + footer();
    bindSwitcher();
    $$('.phase-rail button').forEach(function (btn) {
      btn.onclick = function () {
        var el = $('#phase-' + btn.dataset.phase);
        if (el) el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      };
    });
  }

  /* journal */
  var objUrls = [];
  function urlFor(blob) { var u = URL.createObjectURL(blob); objUrls.push(u); return u; }
  function renderJournal(t) {
    objUrls.forEach(function (u) { URL.revokeObjectURL(u); }); objUrls = [];
    app.innerHTML = header() + switcher() +
      '<section class="card hero"><p class="kicker">Photo check-ins</p><h2>Healing journal</h2><p class="muted">Snap your tattoo every few days in the same light to watch it heal. Photos stay on this phone.</p>' +
      '<input type="file" accept="image/*" id="photoIn" class="sr" tabindex="-1">' +
      '<button type="button" class="btn primary block" id="photoBtn" style="margin-top:10px">Add Photo Check-In</button>' +
      '<div id="pendingBox" hidden style="margin-top:12px"><div class="field"><label for="photoNote">Note (optional)</label><input type="text" id="photoNote" maxlength="140" placeholder="e.g. Starting to peel"></div>' +
      '<div class="btn-row"><button type="button" class="btn primary" id="photoSave">Save check-in</button><button type="button" class="btn" id="photoCancel">Cancel</button></div><p class="small muted" id="photoStat"></p></div></section>' +
      '<section class="card" id="compareCard" hidden><h2>Day 1 vs Latest</h2><div class="compare" id="compareBox"></div></section>' +
      '<section class="card"><h2>Check-in timeline</h2><div id="photoList"><p class="empty">Loading…</p></div></section>' + footer();
    bindSwitcher();
    var input = $('#photoIn');
    $('#photoBtn').onclick = function () { input.click(); };
    input.onchange = function () {
      var f = input.files && input.files[0]; if (!f) return;
      $('#pendingBox').hidden = false; $('#photoStat').textContent = 'Preparing photo…';
      compress(f).then(function (r) {
        ui.pendingPhoto = r; $('#photoStat').textContent = 'Ready · ' + r.w + '×' + r.h + ' · ' + Math.round(r.blob.size / 1024) + ' KB';
      }).catch(function () { ui.pendingPhoto = null; $('#photoStat').textContent = 'Sorry, that photo couldn\'t be read. Try a JPEG or PNG.'; });
      input.value = '';
    };
    $('#photoCancel').onclick = function () { ui.pendingPhoto = null; $('#pendingBox').hidden = true; };
    $('#photoSave').onclick = function () {
      if (!ui.pendingPhoto) { toast('Photo not ready yet.'); return; }
      var p = { id: uid(), tattooId: t.id, ts: Date.now(), date: todayStr(), day: Math.max(1, healDay(t)), note: $('#photoNote').value.trim(), blob: ui.pendingPhoto.blob, w: ui.pendingPhoto.w, h: ui.pendingPhoto.h };
      photoPut(p).then(function () { ui.pendingPhoto = null; toast('Check-in saved.'); renderJournal(t); }).catch(function () { toast('Could not save the photo on this device.'); });
    };
    photosFor(t.id).then(function (list) {
      if (active() !== t || tab !== 'journal' || !$('#photoList')) return;
      var box = $('#photoList');
      if (!list.length) { box.innerHTML = '<div class="empty"><div class="empty-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.2"/></svg></div><b>No check-ins yet</b><p>Add your first photo today. Same light, same angle, every few days.</p></div>'; return; }
      if (list.length >= 2) {
        var a = list[0], b = list[list.length - 1];
        $('#compareCard').hidden = false;
        $('#compareBox').innerHTML = '<figure><img alt="First check-in" src="' + urlFor(a.blob) + '"><figcaption>Day ' + a.day + ' · ' + esc(fmtShort(a.date)) + '</figcaption></figure>' +
          '<figure><img alt="Latest check-in" src="' + urlFor(b.blob) + '"><figcaption>Day ' + b.day + ' · ' + esc(fmtShort(b.date)) + '</figcaption></figure>';
      }
      box.innerHTML = '<div class="photo-grid">' + list.slice().reverse().map(function (p) {
        return '<div class="shot" data-id="' + p.id + '"><div class="shot-img"><img alt="Check-in day ' + p.day + '" src="' + urlFor(p.blob) + '"><span class="shot-day">Day ' + p.day + '</span></div><div class="meta"><b>' + esc(fmtDate(p.date)) + '</b>' + (p.note ? esc(p.note) : '') + '<br><button type="button" class="del" data-del="' + p.id + '">Delete</button></div></div>';
      }).join('') + '</div>';
      $$('button[data-del]', box).forEach(function (b) { b.onclick = function () { if (confirm('Delete this photo check-in?')) photoDel(b.dataset.del).then(function () { renderJournal(t); }); }; });
    });
  }

  /* care */
  function smsHref(t, s) {
    var day = healDay(t);
    var msg = 'Hi ' + s.shop + '! ' + (t.client ? 'This is ' + t.client + '. ' : '') + 'Question about my tattoo "' + t.name + '"' + (t.artist ? ' by ' + t.artist : '') + (day >= 1 ? ' (healing day ' + day + ')' : '') + '.';
    if (day >= TOUCHUP_DAY - 7) msg += ' I\'d like to ask about a touch-up.';
    var num = telDigits(s.phone);
    var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return 'sms:' + num + (ios ? '&' : '?') + 'body=' + encodeURIComponent(msg);
  }
  function renderCare(t) {
    var s = studio(), day = healDay(t), left = TOUCHUP_DAY - day, touch = addDays(t.date, TOUCHUP_DAY - 1);
    var book = safeUrl(s.book);
    var cd = day < 1 ? '<b>' + (1 - day) + '</b><span>days until your appointment</span>' : left > 0 ? '<b id="cdNum">' + left + '</b><span>day' + (left === 1 ? '' : 's') + ' until 6 weeks healed</span>' : '<b id="cdNum">✓</b><span>6 weeks healed — touch-up window is open</span>';
    app.innerHTML = header() + switcher() +
      '<section class="card hero"><p class="kicker">6-week touch-up</p><div class="count">' + cd + '</div>' +
      '<div class="bar" aria-hidden="true"><i style="width:' + Math.max(0, Math.min(100, Math.round(day / TOUCHUP_DAY * 100))) + '%"></i></div>' +
      '<p class="muted small" style="margin:4px 0 0">Day 42 for "' + esc(t.name) + '": ' + esc(fmtDate(touch)) + '</p></section>' +
      '<section class="card studio-card"><h2>' + esc(s.shop) + '</h2><ul class="info-list">' +
      (s.phone ? '<li><span class="k">Phone</span><a href="tel:' + telDigits(s.phone) + '">' + esc(s.phone) + '</a></li>' : '') +
      (s.email ? '<li><span class="k">Email</span><a href="mailto:' + esc(s.email) + '">' + esc(s.email) + '</a></li>' : '') +
      (s.addr ? '<li><span class="k">Address</span>' + esc(s.addr) + '</li>' : '') +
      (s.hours ? '<li><span class="k">Hours</span>' + esc(s.hours) + '</li>' : '') +
      (t.artist ? '<li><span class="k">Your artist</span>' + esc(t.artist) + '</li>' : '') + '</ul></section>' +
      '<section class="card"><h2>Touch-up check</h2><p class="muted">Around 6 weeks, look for light spots, gaps or lines that healed unevenly. Many studios offer a touch-up — reach out if something looks off.</p><div class="btn-col">' +
      (book ? '<a class="btn primary block" id="bookBtn" href="' + esc(book) + '" target="_blank" rel="noopener">Book Touch-Up</a>' : '') +
      (s.phone ? '<a class="btn' + (book ? '' : ' primary') + ' block" id="smsBtn" href="' + esc(smsHref(t, s)) + '">Text the Shop</a>' : '') +
      '<div class="btn-row">' + (s.phone ? '<a class="btn" id="callBtn" href="tel:' + telDigits(s.phone) + '">Call Studio</a>' : '') + (s.addr ? '<a class="btn" id="dirBtn" href="' + esc(mapsUrl(s)) + '" target="_blank" rel="noopener">Directions</a>' : '') + '</div>' +
      '</div></section>' +
      '<section class="card"><h3>Quick reminders</h3><ul class="plain"><li>Keep it clean, lightly moisturized and out of the sun.</li><li>Never pick or scratch peeling skin.</li><li>No soaking or swimming until fully healed.</li><li>Wear SPF on healed tattoos.</li></ul></section>' + footer();
    bindSwitcher();
  }

  /* ---------------- studio QR / counter card ---------------- */
  var shopDraft = null;
  function shareUrl(s) {
    var custom = PARAM_KEYS.some(function (k) { return s[k] && s[k] !== PARAGON[k]; });
    if (!custom) return APP_BASE;
    var q = [];
    ['shop', 'mono', 'tag', 'accent', 'phone', 'book', 'addr', 'hours', 'email'].forEach(function (k) {
      if (s[k] && s[k] !== PARAGON[k]) q.push(k + '=' + encodeURIComponent(s[k]).replace(/%20/g, '+'));
    });
    return APP_BASE + '?' + q.join('&');
  }
  function makeQR(text) {
    if (typeof qrcode !== 'function') return null;
    try { qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8']; } catch (e) {}
    for (var type = 1; type <= 40; type++) {
      try { var q = qrcode(type, 'M'); q.addData(text); q.make(); return q; } catch (e) { /* too big, try larger */ }
    }
    return null;
  }
  function drawQR(canvas, text, px) {
    var q = makeQR(text); if (!q || !canvas) return false;
    var n = q.getModuleCount(), margin = 4, total = n + margin * 2;
    var cell = Math.max(2, Math.floor((px || 640) / total)), size = cell * total;
    canvas.width = size; canvas.height = size;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#000000';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) ctx.fillRect((c + margin) * cell, (r + margin) * cell, cell, cell);
    canvas.setAttribute('data-modules', n);
    return true;
  }
  function renderShop() {
    var s = shopDraft || studio();
    var url = shareUrl(s);
    function fld(id, label, val, type, ph) { return '<div class="field"><label for="' + id + '">' + label + '</label><input type="' + (type || 'text') + '" id="' + id + '" value="' + esc(val || '') + '" placeholder="' + esc(ph || '') + '" autocomplete="off"></div>'; }
    app.innerHTML = '<header class="top no-print"><div class="mono" aria-hidden="true">' + esc(s.mono) + '</div><div class="brand"><h1>Studio QR &amp; Counter Card</h1><p>White-label this aftercare app for your studio</p></div><a class="link-btn" href="#" id="backApp" style="text-decoration:none">← App</a></header>' +
      '<div class="shop-grid">' +
      '<section class="card no-print"><h2>Studio branding</h2>' +
      fld('sShop', 'Studio name', s.shop) + fld('sMono', 'Monogram', s.mono) + fld('sTag', 'Tagline', s.tag) +
      '<div class="field"><label for="sAccent">Accent color</label><div class="color-row"><input type="color" id="sAccentPick" value="' + esc(s.accent) + '" aria-label="Pick accent color"><input type="text" id="sAccent" value="' + esc(s.accent) + '" maxlength="7"></div><p class="hint" id="contrastHint"></p></div>' +
      fld('sPhone', 'Phone', s.phone, 'tel') + fld('sBook', 'Booking link', s.book, 'url') + fld('sAddr', 'Address', s.addr) + fld('sHours', 'Hours', s.hours) +
      '<div class="btn-row"><button type="button" class="btn" id="dlQR">Download QR PNG</button><button type="button" class="btn primary" id="printCard">Print Counter Card</button></div>' +
      '<div class="btn-row" style="margin-top:10px"><button type="button" class="btn small-btn" id="previewWL">Open client preview</button><button type="button" class="btn small-btn" id="resetWL">Reset to Paragon</button></div>' +
      '<p class="small muted" style="margin:10px 0 0">QR code links to:</p><div class="url-box" id="wlUrl">' + esc(url) + '</div>' +
      '<div class="qr-wrap"><canvas id="qrCanvas" aria-label="QR code" hidden></canvas><img class="qr-save" id="qrImg" alt="Studio QR code"></div>' +
      '<p class="small muted">Scans open the aftercare app with this studio\'s name, colors and contact info. Everything runs in the browser — no account needed.</p></section>' +
      '<div class="print-only-wrap"><div class="counter" id="counterCard">' +
      '<div class="c-mono" id="cMono">' + esc(s.mono) + '</div><h2 id="cShop">' + esc(s.shop) + '</h2><p class="c-tag" id="cTag">' + esc(s.tag) + '</p>' +
      '<h3 id="cScan">Scan for ' + esc(s.shop === PARAGON.shop ? APP_NAME : 'your tattoo aftercare guide') + '</h3><p class="c-steps">Point your phone camera at the code and tap the link.</p>' +
      '<div class="c-qr"><canvas id="qrCanvasCard" aria-label="QR code for counter card"></canvas></div>' +
      '<p class="c-steps"><b>Daily healing checklist · Photo journal · 6-week touch-up reminder</b></p>' +
      '<div class="c-info" id="cInfo"></div></div></div></div>' +
      '<p class="foot no-print">QR generator: qrcode-generator by Kazuhiko Arase (MIT).</p>';

    function readForm() {
      var acc = $('#sAccent').value.trim();
      return {
        shop: $('#sShop').value.trim() || PARAGON.shop, mono: $('#sMono').value.trim().slice(0, 3).toUpperCase(),
        tag: $('#sTag').value.trim(), accent: hexOk(acc) ? normHex(acc) : s.accent,
        phone: $('#sPhone').value.trim(), book: $('#sBook').value.trim(), addr: $('#sAddr').value.trim(), hours: $('#sHours').value.trim(),
        email: s.email && $('#sShop').value.trim() === PARAGON.shop ? s.email : ''
      };
    }
    function refresh(fromPick) {
      var d = readForm(); shopDraft = d;
      if (fromPick) $('#sAccent').value = d.accent;
      $('.top .mono').textContent = d.mono; $('#cMono').textContent = d.mono;
      $('#cShop').textContent = d.shop; $('#cTag').textContent = d.tag;
      $('#cScan').textContent = 'Scan for ' + (d.shop === PARAGON.shop ? APP_NAME : 'your tattoo aftercare guide');
      $('#cInfo').innerHTML = [d.phone, d.addr, d.hours].filter(Boolean).map(esc).join('<br>');
      var card = $('#counterCard'); card.style.borderColor = d.accent; $('#cMono').style.background = d.accent; $('#cMono').style.color = onAccent(d.accent);
      card.querySelector('h3').style.color = contrast(d.accent, '#ffffff') >= 3 ? d.accent : mix(d.accent, '#000000', 0.4);
      $('#contrastHint').textContent = 'Button text: ' + (onAccent(d.accent) === '#ffffff' ? 'white' : 'dark') + ' (contrast ' + contrast(d.accent, onAccent(d.accent)).toFixed(1) + ':1)';
      var u = shareUrl(d); $('#wlUrl').textContent = u;
      drawQR($('#qrCanvas'), u, 640); drawQR($('#qrCanvasCard'), u, 720);
      var qrImg = $('#qrImg'); if (qrImg && $('#qrCanvas')) qrImg.src = $('#qrCanvas').toDataURL('image/png');
    }
    ['sShop', 'sMono', 'sTag', 'sAccent', 'sPhone', 'sBook', 'sAddr', 'sHours'].forEach(function (id) { $('#' + id).addEventListener('input', function () { refresh(false); }); });
    $('#sAccentPick').addEventListener('input', function () { $('#sAccent').value = $('#sAccentPick').value; refresh(true); });
    refresh(false);
    $('#backApp').onclick = function () { shopDraft = null; };
    function qrBlob(cb) {
      var c = $('#qrCanvasCard');
      if (c.toBlob) c.toBlob(function (b) { cb(b || dataURLtoBlob(c.toDataURL('image/png'))); }, 'image/png');
      else cb(dataURLtoBlob(c.toDataURL('image/png')));
    }
    function showQRSheet(dataUrl, link) {
      showSheet('<h2>Studio QR code</h2><p class="muted">Save or share this code. On a phone, press and hold the image, or take a screenshot.</p>' +
        '<img class="qr-save" alt="Studio QR code" src="' + dataUrl + '">' +
        '<p class="small muted" style="word-break:break-all">' + esc(link) + '</p>' +
        '<div class="btn-col"><button type="button" class="btn primary" id="qrShare">Share QR code</button>' +
        '<button type="button" class="btn" id="qrCopy">Copy studio link</button>' +
        '<button type="button" class="btn" id="sheetClose">Close</button></div>');
      $('#qrCopy').onclick = function () { copyText(link).then(function () { toast('Studio link copied.'); }, function () { toast('Could not copy the link.'); }); };
      $('#qrShare').onclick = function () {
        qrBlob(function (b) {
          var name = (readForm().shop || 'studio').replace(/[^\w]+/g, '-').toLowerCase() + '-aftercare-qr.png';
          var file = fileFromBlob(b, name, 'image/png');
          if (canShareFiles(file)) navigator.share({ files: [file], title: 'Studio QR code', text: link }).catch(function () {});
          else if (navigator.share) navigator.share({ title: 'Studio QR code', text: link }).catch(function () {});
          else copyText(link).then(function () { toast('Studio link copied.'); });
        });
      };
    }
    $('#dlQR').onclick = function () {
      var name = (readForm().shop || 'studio').replace(/[^\w]+/g, '-').toLowerCase() + '-aftercare-qr.png';
      var link = $('#wlUrl').textContent;
      var dataUrl = $('#qrCanvasCard').toDataURL('image/png');
      qrBlob(function (b) {
        var file = fileFromBlob(b, name, 'image/png');
        if (canShareFiles(file)) {
          navigator.share({ files: [file], title: 'Studio QR code', text: link }).catch(function (e) {
            if (e && e.name === 'AbortError') return;
            showQRSheet(dataUrl, link);
          });
          return;
        }
        if (!isNativeShell()) { downloadBlob(b, name); toast('QR PNG downloaded.'); return; }
        showQRSheet(dataUrl, link);
      });
    };
    $('#printCard').onclick = function () {
      if (!isNativeShell()) { window.print(); return; }
      var link = $('#wlUrl').textContent;
      showQRSheet($('#qrCanvasCard').toDataURL('image/png'), link);
      toast('Printing is limited in the app. Screenshot or share the counter QR.');
    };
    $('#previewWL').onclick = function () { var u = shareUrl(readForm()); shopDraft = null; location.href = u; };
    $('#resetWL').onclick = function () { shopDraft = null; state.studio = null; save(); history.replaceState(null, '', location.pathname + '#shop'); render(); toast('Reset to Paragon Tattoos.'); };
  }


  /* ---------------- Messages (v8): free 2-way chat with your artist or Camille at the Front Desk ----------------
     Talks to Paragon Ink at https://paragon-demo-live.fly.dev/api/aftercare. The private thread token stays in
     localStorage on this device only. No SMS, no email, no account needed. */
  var CHAT_API = 'https://paragon-demo-live.fly.dev/api/aftercare';
  var CHAT_KEY = 'pt-aftercare-chat-v1';
  var CHAT_CACHE_KEY = 'pt-aftercare-chat-cache-v1';
  var CHAT_FALLBACK_ARTISTS = [
    { id: null, name: 'Steven Hullander' }, { id: null, name: 'Adam Smith' }, { id: null, name: 'Megan Janisch' },
    { id: null, name: 'Abigail Ellison' }, { id: null, name: 'Logan Polick (Sharkbait)' }, { id: null, name: 'Alex Payne' },
    { id: null, name: 'Lily Morley' }
  ];
  var DESK_OPTION = 'No artist chosen (Camille · Front Desk)';
  var chat = { artists: null, thread: null, messages: [], timer: null, pending: null, starting: false, sending: false, loading: false, abort: null, error: '', loaded: false, missing: false };
  var chatUrls = [];
  function isOffline() { return navigator.onLine === false; }
  function revokeChatUrls() { chatUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} }); chatUrls = []; }
  function chatCacheLoad() { try { var s = JSON.parse(localStorage.getItem(CHAT_CACHE_KEY) || 'null'); return s && typeof s === 'object' ? s : null; } catch (e) { return null; } }
  function chatCacheSave() {
    try { localStorage.setItem(CHAT_CACHE_KEY, JSON.stringify({ thread: chat.thread, messages: chat.messages })); } catch (e) {}
  }
  function chatCacheClear() { try { localStorage.removeItem(CHAT_CACHE_KEY); } catch (e) {} }
  function restoreChatCache() {
    var cached = chatCacheLoad();
    if (!cached) return false;
    chat.thread = cached.thread || chat.thread;
    chat.messages = cached.messages || [];
    chat.loaded = true;
    return true;
  }

  function chatSaved() { try { var s = JSON.parse(localStorage.getItem(CHAT_KEY) || 'null'); return s && s.thread_id && s.token ? s : null; } catch (e) { return null; } }
  function chatSave(s) { try { if (s) localStorage.setItem(CHAT_KEY, JSON.stringify(s)); else { localStorage.removeItem(CHAT_KEY); chatCacheClear(); } } catch (e) {} }
  function chatReq(method, path, body, token) {
    if (isOffline()) { var off = new Error('You are offline. Studio Messages needs a connection. Aftercare, Journal, and Parlor still work on this phone.'); off.offline = true; return Promise.reject(off); }
    var opt = { method: method, headers: {}, mode: 'cors', credentials: 'omit', cache: 'no-store' };
    if (method === 'GET' && chat.abort) opt.signal = chat.abort.signal;
    if (token) opt.headers['X-Aftercare-Token'] = token;
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(CHAT_API + path, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.error || ('Request failed (' + r.status + ')')); e.status = r.status; throw e; }
        return j;
      });
    }, function () { var e = new Error('Could not reach the studio. Check your connection and try again.'); e.offline = true; throw e; });
  }
  function chatArtists() {
    if (chat.artists) return Promise.resolve(chat.artists);
    return chatReq('GET', '/artists').then(function (j) { chat.artists = (j.artists && j.artists.length) ? j.artists : CHAT_FALLBACK_ARTISTS; return chat.artists; },
      function () { return CHAT_FALLBACK_ARTISTS; });
  }
  function deskLabel(label) {
    label = String(label || '');
    return /front desk/i.test(label) ? 'Camille · Front Desk' : label;
  }
  function chatTime(s) {
    try { var d = new Date(s); if (isNaN(d)) return ''; return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; }
  }
  function blobToDataURL(b) { return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = rej; fr.readAsDataURL(b); }); }

  function chatPhotoInto(img, path, token) {
    fetch(CHAT_API.replace(/\/api\/aftercare$/, '') + path, { headers: { 'X-Aftercare-Token': token }, mode: 'cors', credentials: 'omit', cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('photo'); return r.blob(); })
      .then(function (b) { var u = URL.createObjectURL(b); chatUrls.push(u); img.src = u; img.onclick = function () { window.open(u, '_blank', 'noopener'); }; })
      .catch(function () { img.alt = 'Photo unavailable'; img.classList.add('broken'); });
  }

  function offlineBanner() {
    return '<aside class="offline-banner" role="status"><b>You are offline</b>Studio Messages needs a connection. Your checklist, journal, and Parlor still work on this phone.</aside>';
  }
  function renderMessages(t) {
    stopChatPoll();
    var saved = chatSaved();
    if (saved && !chat.starting) { renderChatThread(t, saved); return; }
    if (isOffline()) {
      app.innerHTML = header('Messages') + offlineBanner() +
        '<section class="card hero"><p class="kicker">Free messaging</p><h2>Message your artist</h2>' +
        '<p class="muted">Reconnect to start a conversation with your artist or Camille at the Front Desk. You can still call or text the studio from the Care tab.</p></section>' + footer();
      return;
    }
    chatArtists().then(function (artists) {
      if (tab !== 'messages') return;
      var pick = '';
      var mine = String(t.artist || '').trim().toLowerCase();
      var opts = '<option value="">' + esc(DESK_OPTION) + '</option>' + artists.map(function (a, i) {
        var nm = String(a.name || '');
        var sel = mine && (nm.toLowerCase() === mine || nm.toLowerCase().split(' ')[0] === mine.split(' ')[0] || (mine === 'megan stiles' && /megan/.test(nm.toLowerCase()))) ? ' selected' : '';
        return '<option value="' + i + '"' + sel + '>' + esc(nm) + '</option>';
      }).join('');
      app.innerHTML = header('Messages') +
        '<section class="card hero"><p class="kicker">Free messaging</p><h2>Message your artist</h2>' +
        '<p class="muted">Send a question or a healing photo straight to your artist. If you don\'t pick an artist, your message goes to Camille at the Front Desk, who can help or pass it to your artist.</p></section>' +
        '<section class="card"><div class="field"><label for="chName">Your name</label><input type="text" id="chName" maxlength="80" value="' + esc(t.client || '') + '" placeholder="Your name" autocomplete="name"></div>' +
        '<div class="field"><label for="chTat">Tattoo</label><input type="text" id="chTat" maxlength="120" value="' + esc(t.name || '') + '"></div>' +
        '<div class="field"><label for="chArtist">Who should get your message?</label><select id="chArtist">' + opts + '</select></div>' +
        '<div class="field"><label for="chBody">Message</label><textarea id="chBody" maxlength="2000" rows="4" placeholder="Hi! I have a question about my tattoo…"></textarea></div>' +
        '<input type="file" accept="image/*" id="chPhotoIn" class="sr" tabindex="-1">' +
        '<div class="btn-row"><button type="button" class="btn" id="chPhotoBtn">📷 Add photo</button><button type="button" class="btn primary" id="chStart">Start conversation</button></div>' +
        '<div id="chPending" class="chat-pending" hidden></div><p class="small muted" id="chStat" role="status"></p>' +
        (saved ? '<p class="small"><button type="button" class="link-btn" id="chBack">Back to my conversation</button></p>' : '') +
        '</section>' + footer();
      bindChatPhoto('#chPhotoIn', '#chPhotoBtn', '#chPending');
      $('#chStart').onclick = function () {
        var name = $('#chName').value.trim();
        if (!name) { toast('Please enter your name.'); $('#chName').focus(); return; }
        var body = $('#chBody').value.trim();
        if (!body && !chat.pending) { toast('Type a message or add a photo.'); return; }
        var idx = $('#chArtist').value;
        var a = idx === '' ? null : artists[Number(idx)];
        var payload = { client_name: name, tattoo_name: $('#chTat').value.trim(), body: body };
        if (a) { if (a.id) payload.artist_id = a.id; payload.artist_name = a.name; }
        var btn = $('#chStart'); btn.disabled = true; $('#chStat').textContent = 'Sending…';
        (chat.pending ? blobToDataURL(chat.pending.blob) : Promise.resolve(null)).then(function (durl) {
          if (durl) payload.photo_data = durl;
          return chatReq('POST', '/threads', payload);
        }).then(function (j) {
          chatSave({ thread_id: j.thread_id, token: j.token });
          chat.pending = null; chat.starting = false; chat.thread = j; chat.messages = j.messages || []; chat.loaded = true;
          render();
        }).catch(function (e) { btn.disabled = false; $('#chStat').textContent = e.message; });
      };
      if ($('#chBack')) $('#chBack').onclick = function () { chat.starting = false; chat.pending = null; render(); };
    });
  }

  function bindChatPhoto(inSel, btnSel, boxSel) {
    var input = $(inSel); if (!input) return;
    $(btnSel).onclick = function () { input.click(); };
    input.onchange = function () {
      var f = input.files && input.files[0]; if (!f) return;
      var box = $(boxSel); box.hidden = false; box.textContent = 'Preparing photo…';
      compress(f, 1400).then(function (r) {
        chat.pending = r;
        var preview = URL.createObjectURL(r.blob); chatUrls.push(preview);
        box.innerHTML = '<img alt="Photo to send" src="' + preview + '"><span class="small muted">' + Math.round(r.blob.size / 1024) + ' KB</span> <button type="button" class="link-btn" id="chPhotoClear">Remove</button>';
        $('#chPhotoClear').onclick = function () { chat.pending = null; box.hidden = true; box.innerHTML = ''; };
      }).catch(function () { chat.pending = null; box.textContent = 'Sorry, that photo couldn\'t be read. Try a JPEG or PNG.'; });
      input.value = '';
    };
  }

  function chatBubbles(saved) {
    if (!chat.messages.length) return '<div class="empty"><b>No messages yet</b><p>Say hello and the studio will reply here.</p></div>';
    return chat.messages.map(function (m) {
      var me = m.sender_type === 'client';
      return '<div class="bubble ' + (me ? 'me' : 'them') + '"><div class="b-meta">' + esc(me ? 'You' : (m.sender_name || 'Paragon')) + ' · ' + esc(chatTime(m.created_at)) + '</div>' +
        (m.body ? '<div class="b-body">' + esc(m.body) + '</div>' : '') +
        (m.photo_url ? '<img class="b-photo" alt="Photo from ' + esc(me ? 'you' : (m.sender_name || 'Paragon')) + '" data-photo="' + esc(m.photo_url.split('?')[0]) + '">' : '') + '</div>';
    }).join('');
  }
  function fillChatPhotos(saved) {
    $$('img[data-photo]').forEach(function (img) { if (!img.getAttribute('src')) chatPhotoInto(img, img.dataset.photo, saved.token); });
  }

  function renderChatThread(t, saved) {
    if (!chat.loaded) restoreChatCache();
    app.innerHTML = header('Messages') + (isOffline() ? offlineBanner() : '') +
      '<section class="card chat-head"><div><p class="kicker" style="margin:0">Your conversation</p><h2 id="chWith" style="margin:2px 0 0">' + (chat.thread ? 'Messaging ' + esc(deskLabel(chat.thread.assigned_label)) : 'Loading…') + '</h2>' +
      '<p class="small muted" id="chSub" style="margin:4px 0 0"></p></div><button type="button" class="btn small-btn" id="chRefresh">Refresh</button></section>' +
      '<section class="card chat-log" id="chLog" aria-live="polite"><p class="empty">Loading…</p></section>' +
      '<section class="card chat-compose"><label class="sr" for="chReply">Your message</label><textarea id="chReply" maxlength="2000" rows="2" placeholder="Write a message…"></textarea>' +
      '<input type="file" accept="image/*" id="chPhotoIn" class="sr" tabindex="-1">' +
      '<div class="btn-row" style="margin-top:8px"><button type="button" class="btn" id="chPhotoBtn">📷 Add photo</button><button type="button" class="btn primary" id="chSend">Send</button></div>' +
      '<div id="chPending" class="chat-pending" hidden></div><p class="small muted" id="chStat" role="status"></p>' +
      '<p class="small muted" style="margin-bottom:0">Free messaging over the internet. For emergencies or signs of infection, contact a medical professional. <button type="button" class="link-btn" id="chNew">Start a new conversation</button></p></section>' + footer();
    bindChatPhoto('#chPhotoIn', '#chPhotoBtn', '#chPending');
    $('#chRefresh').onclick = function () { chatLoad(saved, true); };
    $('#chSend').onclick = function () { chatSend(saved); };
    $('#chReply').onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 820) { e.preventDefault(); chatSend(saved); } };
    $('#chNew').onclick = function () { if (confirm('Start a new conversation? Your current conversation stays with the studio, but this phone will open a fresh one.')) { chatSave(null); chat.thread = null; chat.messages = []; chat.loaded = false; chat.pending = null; render(); } };
    if (chat.loaded) paintChat(saved);
    if (isOffline()) {
      var st = $('#chStat'); if (st) st.textContent = 'Reconnect to refresh or send new messages.';
      var send = $('#chSend'); if (send) send.disabled = true;
    } else {
      chatLoad(saved, false);
      startChatPoll(saved);
    }
  }
  function chatCanPoll() { return tab === 'messages' && !document.hidden && !isOffline() && !!chatSaved(); }
  function startChatPoll(saved) {
    stopChatPoll();
    if (!chatCanPoll()) return;
    chat.timer = setInterval(function () {
      if (!chatCanPoll()) { stopChatPoll(); return; }
      chatLoad(saved, false);
    }, 10000);
  }
  function stopChatPoll() {
    if (chat.timer) { clearInterval(chat.timer); chat.timer = null; }
  }
  function stopChatWork() {
    stopChatPoll();
    if (chat.abort) { try { chat.abort.abort(); } catch (e) {} chat.abort = null; }
    chat.loading = false;
  }

  function paintChat(saved) {
    var log = $('#chLog'); if (!log) return;
    var nearBottom = true;
    if (chat.thread) {
      $('#chWith').textContent = 'Messaging ' + deskLabel(chat.thread.assigned_label);
      $('#chSub').textContent = (chat.thread.tattoo_name ? chat.thread.tattoo_name + ' · ' : '') + (chat.thread.status === 'closed' ? 'Closed by the studio' : 'Replies show up here');
    }
    var html = chatBubbles(saved);
    if (log.innerHTML !== html && !log.querySelector('.chat-err-only')) { revokeChatUrls(); log.innerHTML = html; fillChatPhotos(saved); if (nearBottom) log.scrollTop = log.scrollHeight; }
    else fillChatPhotos(saved);
  }

  function chatLoad(saved, manual) {
    if (chat.loading && !manual) return Promise.resolve();
    chat.loading = true;
    if (!chat.abort) chat.abort = typeof AbortController === 'function' ? new AbortController() : null;
    return chatReq('GET', '/threads/' + encodeURIComponent(saved.thread_id) + '/messages', undefined, saved.token).then(function (j) {
      chat.loading = false;
      chat.thread = j; chat.messages = j.messages || []; chat.loaded = true; chatCacheSave();
      if (tab === 'messages') paintChat(saved);
      if (manual) toast('Up to date.');
    }).catch(function (e) {
      chat.loading = false;
      if (e && e.name === 'AbortError') return;
      if (e.status === 403 || e.status === 404) {
        var log = $('#chLog'); if (log) log.innerHTML = '<p class="empty chat-err-only">This conversation is no longer available on this device. <button type="button" class="link-btn" id="chRestart">Start a new conversation</button></p>';
        if ($('#chRestart')) $('#chRestart').onclick = function () { chatSave(null); chat.loaded = false; render(); };
        stopChatWork();
        return;
      }
      if (restoreChatCache() && tab === 'messages') paintChat(saved);
      if (manual || !chat.loaded) { var st = $('#chStat'); if (st) st.textContent = e.message; }
      else if (e.offline) { var st2 = $('#chStat'); if (st2) st2.textContent = e.message; }
    });
  }

  function chatSend(saved) {
    if (chat.sending) return;
    var body = $('#chReply').value.trim();
    if (!body && !chat.pending) { toast('Type a message or add a photo.'); return; }
    if (isOffline()) { toast('Reconnect to send a message.'); return; }
    chat.sending = true; $('#chSend').disabled = true; $('#chStat').textContent = 'Sending…';
    (chat.pending ? blobToDataURL(chat.pending.blob) : Promise.resolve(null)).then(function (durl) {
      var payload = { body: body }; if (durl) payload.photo_data = durl;
      return chatReq('POST', '/threads/' + encodeURIComponent(saved.thread_id) + '/messages', payload, saved.token);
    }).then(function () {
      chat.sending = false; chat.pending = null; $('#chReply').value = ''; $('#chStat').textContent = '';
      var box = $('#chPending'); if (box) { box.hidden = true; box.innerHTML = ''; }
      return chatLoad(saved, false);
    }).catch(function (e) { chat.sending = false; var b = $('#chSend'); if (b) b.disabled = false; var st = $('#chStat'); if (st) st.textContent = e.message; });
  }

  /* ---------------- boot ---------------- */
  nav.addEventListener('click', function (e) { var b = e.target.closest('button[data-tab]'); if (!b) return; if (tab === 'messages' && b.dataset.tab !== 'messages') { stopChatWork(); revokeChatUrls(); } tab = b.dataset.tab; render(); window.scrollTo(0, 0); });
  window.addEventListener('hashchange', function () { render(); });
  var lastToday = todayStr();
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stopChatWork(); return; }
    if (tab === 'messages' && chatSaved() && !chat.starting) {
      var saved = chatSaved();
      if (!isOffline()) { chatLoad(saved, false); startChatPoll(saved); }
      return;
    }
    if (location.hash !== '#shop' && active() && !ui.adding && !ui.editing && tab === 'today' && todayStr() !== lastToday) {
      lastToday = todayStr(); render();
    }
  });
  window.addEventListener('offline', function () { stopChatWork(); if (tab === 'messages') render(); });
  window.addEventListener('online', function () { if (tab === 'messages') render(); });

  if (state.tattoos.length && !state.activeId) state.activeId = state.tattoos[0].id;
  render();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.getRegistrations().then(function (regs) {
        return Promise.all(regs.map(function (reg) {
          var worker = reg.active || reg.waiting || reg.installing;
          var script = worker && worker.scriptURL || '';
          return script.indexOf('/parlor/sw.js') !== -1 ? reg.unregister() : null;
        }));
      }).catch(function () {}).then(function () {
        return navigator.serviceWorker.register('./sw.js');
      }).catch(function () {});
    });
  }

  // Exposed for testing only.
  window.PTAftercare = { buildICS: buildICS, state: function () { return state; }, tasksFor: tasksFor, healDay: healDay };
})();
