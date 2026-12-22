/*!
 * motion.js — animasi scroll untuk halaman Home
 *
 *   Scroll-triggered : judul naik per kata, foto terbuka, statistik/chip/layanan muncul bertingkat
 *   Scroll-driven    : nama di hero bergeser, teks "lead" menyala per kata, foto bergeser (parallax),
 *                      galeri Selected works bergerak horizontal mengikuti scroll, marquee mengikuti kecepatan scroll
 *   Interaktif       : tombol magnetis
 *   Scroll halus     : sudah ada di app.js (roda mouse meluncur lalu melambat)
 *
 * Dipanggil dari index.html setelah konten dirender:  Motion.init()
 * Mati otomatis jika pengunjung memilih "kurangi gerakan" (galeri tetap bisa digeser biasa).
 */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var root = document.documentElement;

  /* pecah teks jadi kata. wrap(word, index) mengembalikan elemen pembungkus kata */
  function splitWords(el, wrap) {
    var n = 0;
    (function walk(node) {
      [].slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 3) {
          var parts = c.nodeValue.split(/(\s+)/), frag = document.createDocumentFragment();
          parts.forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) frag.appendChild(document.createTextNode(' '));
            else frag.appendChild(wrap(p, n++));
          });
          c.parentNode.replaceChild(frag, c);
        } else if (c.nodeType === 1 && !/^(script|style|svg)$/i.test(c.nodeName)) walk(c);
      });
    })(el);
    return n;
  }

  function init() {
    var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm) return;                       // semua tampil biasa
    root.classList.add('mo');

    /* ---------- 1. judul bagian: kata naik ---------- */
    $$('.sec-head h2').forEach(function (h) {
      splitWords(h, function (w, i) {
        var m = document.createElement('span'), s = document.createElement('span');
        m.className = 'wm'; s.className = 'wi'; s.style.setProperty('--i', i); s.textContent = w;
        m.appendChild(s); return m;
      });
    });

    /* ---------- 2. teks lead: kata menyala mengikuti scroll ---------- */
    var lead = $('.about-text .lead'), leadWords = [];
    if (lead) {
      splitWords(lead, function (w) { var s = document.createElement('span'); s.className = 'sw'; s.textContent = w; return s; });
      leadWords = $$('.sw', lead);
    }

    /* ---------- 3. stagger: beri nomor urut ---------- */
    ['#stats .stat', '#skills .chip'].forEach(function (sel) {
      $$(sel).forEach(function (el, i) { el.style.setProperty('--i', Math.min(i, 14)); });
    });
    // container perlu .in agar anak-anaknya muncul (stats & skills sudah punya .rv)

    /* ---------- 4. galeri Selected works ---------- */
    var pin = $('#workPin'), stick = $('#workStick'), track = $('#wkTrack');
    var cards = track ? $$('.wk-card', track) : [];
    var wkOn = !!(pin && stick && track && cards.length);
    var maxShift = 0, centers = [], widths = [], x = 0, tx = 0;
    var cnt = $('#wkCount'), barEl = $('#wkBar');
    if (wkOn) root.classList.add('wk-on');

    function measureGallery() {
      if (!wkOn) return;
      track.style.transform = 'none';
      maxShift = Math.max(0, track.scrollWidth - innerWidth);
      pin.style.height = (maxShift + stick.offsetHeight) + 'px';
      centers = cards.map(function (c) { return c.offsetLeft + c.offsetWidth / 2; });
      widths = cards.map(function (c) { return c.offsetWidth; });
    }

    var lastIdx = -1;
    function drawGallery(snap) {
      if (!wkOn) return 0;
      var r = pin.getBoundingClientRect();
      var p = maxShift > 0 ? clamp(-r.top / maxShift, 0, 1) : 0;
      tx = p * maxShift;
      x = snap ? tx : x + (tx - x) * 0.16;
      if (Math.abs(tx - x) < 0.3) x = tx;
      track.style.transform = 'translate3d(' + (-x).toFixed(1) + 'px,0,0)';
      var half = innerWidth / 2;
      for (var i = 0; i < cards.length; i++) {
        var d = clamp((centers[i] - x - half) / (innerWidth * 0.62), -1.4, 1.4), a = Math.abs(d);
        var c = cards[i];
        c.style.transform = 'scale(' + (1 - 0.1 * Math.min(a, 1)).toFixed(3) + ') rotate(' + (d * 2.2).toFixed(2) + 'deg)';
        c.style.opacity = (1 - 0.55 * Math.min(a, 1)).toFixed(2);
        var img = c.querySelector('.wk-img img');
        if (img) { img.style.scale = '1.18'; img.style.translate = (-d * 7).toFixed(2) + '% 0'; }
      }
      stick.style.setProperty('--wp', p.toFixed(4));
      if (barEl) barEl.style.setProperty('--wp', p.toFixed(4));
      var idx = Math.round(p * (cards.length - 1));
      if (idx !== lastIdx && cnt) {
        lastIdx = idx;
        var n = cards.length - 1;   // kartu terakhir = "See all"
        cnt.textContent = idx >= n ? 'All' : String(idx + 1).padStart(2, '0') + ' / ' + String(n).padStart(2, '0');
      }
      return Math.abs(tx - x);
    }

    /* ---------- 5. loop scroll tunggal ---------- */
    var hero = $('.hero'), portrait = $('.portrait'), portImg = portrait && $('img', portrait);
    var marq = $('#marq'), lastY = scrollY, lastT = performance.now(), vel = 0, rate = 1;
    var dirty = true, raf = 0, firstDraw = true;

    function update(now) {
      raf = 0;
      var y = scrollY, vh = innerHeight;

      // hero
      if (hero) {
        var hp = clamp(y / (hero.offsetHeight * 0.9), 0, 1);
        hero.style.setProperty('--hp', hp.toFixed(4));
      }
      // foto: parallax
      if (portImg) {
        var pr = portrait.getBoundingClientRect();
        if (pr.bottom > -50 && pr.top < vh + 50) {
          var k = clamp((pr.top + pr.height / 2 - vh / 2) / vh, -1, 1);
          portImg.style.setProperty('--py', (k * -7).toFixed(2) + '%');
        }
      }
      // lead: kata menyala
      if (leadWords.length) {
        var lr = lead.getBoundingClientRect();
        var start = vh * 0.88, end = vh * 0.42;
        var lp = clamp((start - lr.top) / (start - end + lr.height * 0.6), 0, 1);
        var on = Math.round(lp * leadWords.length);
        for (var i = 0; i < leadWords.length; i++) {
          var want = i < on;
          if (leadWords[i]._on !== want) { leadWords[i]._on = want; leadWords[i].classList.toggle('on', want); }
        }
      }
      // marquee: lebih cepat saat scroll cepat
      var dt = Math.max(1, now - lastT);
      var v = Math.abs(y - lastY) / dt * 1000;     // px/detik
      vel += (v - vel) * 0.12; lastY = y; lastT = now;
      if (marq) {
        var an = marq.getAnimations && marq.getAnimations()[0];
        if (an) {
          rate += (clamp(1 + vel / 700, 1, 7) - rate) * 0.12;
          an.playbackRate = rate;
        }
      }
      // galeri
      var gap = drawGallery(firstDraw);
      firstDraw = false;

      if (gap > 0 || vel > 4 || Math.abs(rate - 1) > 0.02) raf = requestAnimationFrame(update);
    }
    function kick() { if (!raf) raf = requestAnimationFrame(update); }

    function relayout() { measureGallery(); firstDraw = true; kick(); }
    addEventListener('scroll', kick, { passive: true });
    addEventListener('resize', relayout);
    addEventListener('load', relayout);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
    relayout();

    /* ---------- 6. tombol magnetis ---------- */
    if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
      $$('.btn, .icon-btn').forEach(function (b) {
        var s = b.classList.contains('icon-btn') ? 0.3 : 0.22;
        b.addEventListener('pointermove', function (e) {
          var r = b.getBoundingClientRect();
          var dx = (e.clientX - (r.left + r.width / 2)) * s, dy = (e.clientY - (r.top + r.height / 2)) * s;
          b.style.transition = 'transform .15s ease-out';
          b.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
        });
        b.addEventListener('pointerleave', function () {
          b.style.transition = 'transform .6s cubic-bezier(.3,1.5,.4,1)';
          b.style.transform = '';
        });
      });
    }
  }

  window.Motion = { init: init };
})();
