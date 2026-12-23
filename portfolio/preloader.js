/*!
 * preloader.js v7 — loading logo SVG untuk luthfinabilramadhan.my.id
 *
 * Kapan tampil: saat web dikunjungi (dibuka dari alamat/link luar) dan saat halaman
 *   mana pun di-refresh. Pindah antarhalaman lewat menu web tidak memutar animasi.
 *
 * Urutan animasi:
 *   1) garis logo digambar
 *   2) logo terisi redup, lalu penuh
 *   3) lubang bundar melebar dari tengah dan menyingkap halaman
 *
 * Warna otomatis mengikuti tema web:
 *   mode gelap  : latar #171717, logo #ECDCCC
 *   mode terang : latar #ECDCCC, logo #171717
 *
 * Cara pakai:
 *   1. Upload file ini dan Logo.svg (mis. /assets/Logo.svg).
 *   2. Tambahkan SATU baris ini di <head>, paling atas, sebelum script/CSS lain:
 *        <script src="preloader.js"></script>
 *   Tidak ada kode lain di webmu yang perlu diubah.
 */
(function () {
  // ========== PENGATURAN (ubah di sini saja) ==========
  var CFG = {
    logo: '/assets/logo.svg',   // path file logo SVG
    inline: '',                 // ATAU tempel kode <svg>...</svg> langsung di sini (tanpa fetch)
    theme: 'auto',              // 'auto' (ikuti web), 'dark', atau 'light'
    dark:  { bg: '#171717', ink: '#ECDCCC' },
    light: { bg: '#ECDCCC', ink: '#171717' },
    size: 'min(56vh, 400px)',   // tinggi logo (lebarnya mengikuti bentuk logo)
    drawMs: 1500,               // lama menggambar garis
    progress: false             // tampilkan bar progres 0-100% di bawah logo
  };
  // =====================================================

  var doc = document, root = doc.documentElement;
  // setelah ganti bahasa (halaman dimuat ulang) animasi tidak diputar lagi
  try { if (sessionStorage.getItem('pl_skip')) { sessionStorage.removeItem('pl_skip'); return; } } catch (x) {}
  var force = /[?&]preloader=1(&|$)/.test(location.search);   // uji: buka halaman dengan ?preloader=1

  // tampil hanya saat dikunjungi atau di-refresh (bukan saat pindah halaman lewat menu web)
  var navType = '';
  try { var ne = performance.getEntriesByType('navigation')[0]; navType = ne ? ne.type : ''; } catch (x) {}
  var internal = false;
  try { internal = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (x) {}
  var show = navType === 'reload' || (navType === 'navigate' && !internal) || (navType === '' && !internal);
  if (!show && !force) return;

  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (force) console.info('[preloader] dilewati: perangkat memakai "kurangi gerakan" (prefers-reduced-motion).');
      return;
    }
  } catch (e) {}

  // ---------- deteksi tema ----------
  function detectTheme() {
    if (CFG.theme === 'dark' || CFG.theme === 'light') return CFG.theme;
    function read(v) {
      v = String(v || '').toLowerCase();
      if (v.indexOf('dark') > -1 || v === 'true') return 'dark';
      if (v.indexOf('light') > -1 || v === 'false') return 'light';
      return '';
    }
    // 1) pilihan tema yang tersimpan (tombol tema di webmu): cek semua key yang mirip "theme/dark/mode/scheme"
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/theme|dark|mode|scheme/i.test(k)) { var r = read(localStorage.getItem(k)); if (r) return r; }
      }
    } catch (e) {}
    // 2) atribut atau class di <html> / <body>
    var nodes = [root, doc.body], attrs = ['data-theme', 'data-mode', 'data-bs-theme', 'data-color-scheme'];
    for (var a = 0; a < nodes.length; a++) {
      var n = nodes[a]; if (!n) continue;
      for (var j = 0; j < attrs.length; j++) { var t = read(n.getAttribute(attrs[j])); if (t) return t; }
      var c = ' ' + (n.className || '') + ' ';
      if (/\s(dark|dark-mode|theme-dark)\s/.test(c)) return 'dark';
      if (/\s(light|light-mode|theme-light)\s/.test(c)) return 'light';
    }
    // 3) pengaturan mode perangkat
    try { return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch (e) {}
    return 'dark';
  }
  var P = CFG[detectTheme()];

  // campur dua warna hex: a * t + b * (1 - t)
  function mix(a, b, t) {
    function p(h) { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/(.)/g, '$1$1'); return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
    var x = p(a), y = p(b);
    return '#' + [0, 1, 2].map(function (i) { var v = Math.round(x[i] * t + y[i] * (1 - t)); return (v < 16 ? '0' : '') + v.toString(16); }).join('');
  }
  var DIM = mix(P.ink, P.bg, 0.38);

  var css =
    '#pl{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;overflow:hidden;transition:opacity .45s ease}' +
    '#pl.out{opacity:0;pointer-events:none}' +
    '#pl .pl-bg{position:absolute;inset:0;background:' + P.bg + '}' +
    '#pl .pl-logo{position:relative;height:' + CFG.size + ';max-width:80vw;aspect-ratio:1/1;transition:transform .9s cubic-bezier(.7,0,.2,1),opacity .6s ease}' +
    '#pl.wipe .pl-logo{transform:scale(1.12);opacity:0}' +
    '#pl .pl-prog{position:absolute;left:50%;top:calc(50% + (' + CFG.size + ') / 2 + 26px);transform:translateX(-50%);width:min(220px,60vw);text-align:center;transition:opacity .4s ease}' +
    '#pl.wipe .pl-prog{opacity:0}' +
    '#pl .pl-track{height:3px;border-radius:3px;background:' + DIM + ';overflow:hidden}' +
    '#pl .pl-fill{height:100%;width:0;border-radius:3px;background:' + P.ink + '}' +
    '#pl .pl-pct{margin-top:10px;font:500 13px/1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.08em;color:' + P.ink + ';font-variant-numeric:tabular-nums}' +
    '#pl .pl-logo svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;display:block}' +
    '#pl .pl-sh{fill:transparent!important;stroke:' + P.ink + '!important;stroke-dasharray:1!important;stroke-dashoffset:1;' +
      'transition:stroke-dashoffset ' + CFG.drawMs + 'ms cubic-bezier(.6,0,.3,1),fill .35s ease}' +
    '#pl.draw .pl-sh{stroke-dashoffset:0}' +
    '#pl.g .pl-sh{fill:' + DIM + '!important}' +
    '#pl.w .pl-sh{fill:' + P.ink + '!important}' +
    'html.pl-lock,html.pl-lock body{overflow:hidden!important}';

  var st = doc.createElement('style');
  st.id = 'pl-style';
  st.textContent = css;
  (doc.head || root).appendChild(st);

  var el = doc.createElement('div');
  el.id = 'pl';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-label', 'Memuat halaman');
  el.innerHTML = '<div class="pl-bg"></div><div class="pl-logo"></div>' +
    (CFG.progress ? '<div class="pl-prog"><div class="pl-track"><div class="pl-fill"></div></div><div class="pl-pct">0%</div></div>' : '');
  root.appendChild(el);
  root.classList.add('pl-lock');

  var box = el.querySelector('.pl-logo'), bgEl = el.querySelector('.pl-bg');
  var loaded = false, finished = false, ready = false, wiped = false;

  // bar progres: mengikuti waktu animasi, tertahan di 90% sampai halaman benar-benar selesai dimuat
  var fillEl = el.querySelector('.pl-fill'), pctEl = el.querySelector('.pl-pct');
  var plStart = performance.now(), plTotal = CFG.drawMs + 1500, shown = 0;
  function paint() {
    if (finished) return;
    var t = Math.min(1, (performance.now() - plStart) / plTotal);
    var target = Math.min(t * 100, loaded ? 100 : 90);
    if (target > shown) shown = target;
    if (wiped) shown = 100;
    if (fillEl) { fillEl.style.width = shown.toFixed(1) + '%'; pctEl.textContent = Math.floor(shown) + '%'; }
    requestAnimationFrame(paint);
  }
  if (CFG.progress) requestAnimationFrame(paint);

  function onLoaded() { loaded = true; tryWipe(); }
  if (doc.readyState === 'complete') loaded = true;
  else window.addEventListener('load', onLoaded);

  function finish(completed) {
    if (finished) return;
    finished = true;
    el.classList.add('out');
    setTimeout(function () {
      root.classList.remove('pl-lock');
      if (el.parentNode) el.parentNode.removeChild(el);
      if (st.parentNode) st.parentNode.removeChild(st);
      try { window.dispatchEvent(new Event('preloader:done')); } catch (e) {}
    }, 550);
  }

  // lubang bundar yang melebar dari tengah (mask), menyingkap halaman di bawahnya
  function iris(done) {
    var maxR = Math.hypot(innerWidth, innerHeight) / 2 + 24, D = 950, t0 = performance.now();
    function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function step(now) {
      var t = Math.min(1, (now - t0) / D), r = Math.round(ease(t) * maxR);
      var m = 'radial-gradient(circle at 50% 50%, transparent ' + r + 'px, #000 ' + (r + 1) + 'px)';
      bgEl.style.webkitMaskImage = m; bgEl.style.maskImage = m;
      if (t < 1) requestAnimationFrame(step); else done();
    }
    requestAnimationFrame(step);
  }

  function tryWipe() {
    if (wiped || !ready || !loaded || finished) return;
    wiped = true;
    el.classList.add('wipe');
    iris(function () { finish(true); });
    setTimeout(function () { finish(true); }, 1700); // pengaman jika animasi tertahan
  }

  // ---- siapkan SVG ----
  function prepare(text) {
    var d = new DOMParser().parseFromString(text, 'image/svg+xml');
    var svg = d.documentElement;
    if (!svg || svg.nodeName.toLowerCase() !== 'svg' || d.querySelector('parsererror')) throw new Error('svg');
    [].forEach.call(svg.querySelectorAll('script,foreignObject'), function (n) { n.remove(); });
    svg = doc.importNode(svg, true);

    if (!svg.getAttribute('viewBox')) {
      var w = parseFloat(svg.getAttribute('width')), h = parseFloat(svg.getAttribute('height'));
      if (w > 0 && h > 0) svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    }
    svg.removeAttribute('width'); svg.removeAttribute('height');
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('aria-hidden', 'true');
    box.appendChild(svg);

    // jika viewBox tetap tidak ada, ukur dari isi gambar
    if (!svg.getAttribute('viewBox')) {
      try { var b = svg.getBBox(); svg.setAttribute('viewBox', [b.x, b.y, b.width, b.height].join(' ')); } catch (e) {}
    }
    var vb = (svg.getAttribute('viewBox') || '0 0 100 100').split(/[\s,]+/).map(Number);
    var sw = Math.max(vb[2], vb[3]) * 0.0055;
    if (vb[2] > 0 && vb[3] > 0) box.style.aspectRatio = vb[2] + ' / ' + vb[3];

    var shapes = svg.querySelectorAll('path,rect,circle,ellipse,polygon,polyline,line');
    var n = 0;
    [].forEach.call(shapes, function (s) {
      if (s.closest('defs,clipPath,mask,symbol,pattern,marker')) return;
      s.setAttribute('pathLength', '1');
      s.setAttribute('stroke-width', sw);
      s.setAttribute('stroke-linejoin', 'round');
      s.setAttribute('stroke-linecap', 'round');
      s.classList.add('pl-sh');
      s.style.transitionDelay = Math.min(n * 70, 420) + 'ms, 0ms';
      n++;
    });
    if (!n) throw new Error('empty');
  }

  function start() {
    void el.offsetWidth; // paksa reflow agar transisi dimulai dari keadaan awal
    setTimeout(function () { el.classList.add('draw'); }, 30);
    setTimeout(function () { el.classList.add('g'); }, CFG.drawMs + 450);
    setTimeout(function () { el.classList.remove('g'); el.classList.add('w'); }, CFG.drawMs + 900);
    setTimeout(function () { ready = true; tryWipe(); }, CFG.drawMs + 1500);
  }

  function fail(why) {
    try { console.warn('[preloader] logo tidak bisa dimuat dari "' + CFG.logo + '" (' + (why && why.message || why) + '). Cek path dan huruf besar-kecil nama file.'); } catch (e) {}
    finish(false);
  }

  if (CFG.inline) {
    try { prepare(CFG.inline); start(); } catch (e) { fail(e); }
  } else {
    fetch(CFG.logo)
      .then(function (r) { if (!r.ok) throw new Error('http'); return r.text(); })
      .then(function (t) { prepare(t); start(); })
      .catch(fail);
  }

  // pengaman: jangan pernah terjebak di layar loading
  setTimeout(function () { finish(false); }, 10000);
})();
