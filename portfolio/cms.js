/* Mengambil konten dari Supabase lalu menampilkannya di halaman.
   Kalau database belum disambungkan / sedang gangguan, dipakai salinan terakhir
   di browser pengunjung, atau isi awal di content-default.js. */
(function(){
  const cfg = window.CMS_CONFIG || {}, DEF = window.CMS_DEFAULT || {};
  const BASE = String(cfg.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const KEY = String(cfg.SUPABASE_KEY || '').trim();
  const params = new URLSearchParams(location.search);
  const preview = params.has('preview');
  const root = document.documentElement;

  /* sembunyikan isi sebentar supaya konten lama tidak "berkedip" */
  const st = document.createElement('style');
  st.textContent = '.cms-wait main,.cms-wait footer{visibility:hidden}[hidden]{display:none!important}';
  document.head.appendChild(st);
  root.classList.add('cms-wait');
  /* pasang tema gelap sejak awal supaya tidak berkedip saat pindah halaman */
  try { const t = localStorage.getItem('theme'); if (t) root.dataset.theme = t; else if (matchMedia('(prefers-color-scheme: dark)').matches) root.dataset.theme = 'dark'; } catch (e) {}
  const reveal = () => root.classList.remove('cms-wait');
  setTimeout(reveal, 8000);

  /* ---------- helper ---------- */
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  /* *kata* = huruf berwarna (em), **kata** = tebal */
  const fmt = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>');
  const plain = t => String(t == null ? '' : t).replace(/\*/g, '');
  /* tolak tautan berbahaya (javascript: dll) */
  const safeUrl = u => {
    u = String(u || '').trim();
    const scheme = u.replace(/[\u0000- ]/g, '').match(/^([a-z][a-z0-9+.-]*):/i);
    return scheme && !/^(https?|mailto|tel)$/i.test(scheme[1]) ? '#' : u;
  };
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  /* gabungkan data tersimpan di atas isi awal, dan jaga tipe datanya */
  const merge = (def, val) => {
    if (val === undefined || val === null) return def;
    if (Array.isArray(def)) return Array.isArray(val) ? val : def;
    if (isObj(def)) {
      if (!isObj(val)) return def;
      const out = Object.assign({}, val);
      Object.keys(def).forEach(k => out[k] = merge(def[k], val[k]));
      return out;
    }
    return typeof val === typeof def ? val : def;
  };
  const get = (o, path) => path.split('.').reduce((a, k) => a == null ? a : a[k], o);

  /* ---------- ambil konten ---------- */
  const CACHE = 'cms_cache:' + BASE;
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };

  async function load(){
    if (preview) { const d = read('cms_preview'); if (d) return merge(DEF, d); }
    if (!BASE || !KEY) return DEF;
    const cached = read(CACHE);
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), cached ? 3000 : 6000);
    try {
      const headers = { apikey: KEY };
      if (KEY.startsWith('eyJ')) headers.Authorization = 'Bearer ' + KEY;
      const r = await fetch(BASE + '/rest/v1/site_content?id=eq.main&select=data', { headers, signal: ctl.signal, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const rows = await r.json();
      const d = rows[0] && rows[0].data;
      try { d ? localStorage.setItem(CACHE, JSON.stringify(d)) : localStorage.removeItem(CACHE); } catch (e) {}
      return merge(DEF, d);
    } catch (e) {
      console.warn('CMS: memakai konten cadangan.', e);
      return merge(DEF, cached);
    } finally { clearTimeout(timer); }
  }
  const ready = load();

  /* ---------- tempel ke HTML ---------- */
  const link = (a, url) => {
    url = safeUrl(url);
    a.setAttribute('href', url || '#');
    if (/^https?:/i.test(url)) { a.target = '_blank'; a.rel = 'noopener'; }
    else { a.removeAttribute('target'); }
  };

  function apply(C){
    const each = (attr, fn) => document.querySelectorAll('[' + attr + ']').forEach(el => fn(el, get(C, el.getAttribute(attr)), el.getAttribute(attr)));
    each('data-cms', (el, v) => { if (v != null) el.innerHTML = fmt(v); });
    each('data-cms-href', (el, v) => { if (v != null) link(el, v); });
    /* gambar hanya diganti kalau berbeda dari isi awal, supaya gambar cadangan di HTML tetap berfungsi */
    each('data-cms-src', (el, v, path) => { if (!v) el.removeAttribute('src'); else if (v !== get(DEF, path)) el.setAttribute('src', v); el.hidden = !v; });
    document.querySelectorAll('[data-cms-extra]').forEach(n => n.remove());
    each('data-cms-paras', (first, items) => {
      (items || []).forEach(t => {
        const n = first.cloneNode(false);
        n.removeAttribute('data-cms-paras');
        n.innerHTML = fmt(t);
        first.parentNode.insertBefore(n, first);
      });
      first.remove();
    });

    /* footer */
    const mail = String(C.site.email || '').trim();
    document.querySelectorAll('.conn-mail').forEach(a => { a.textContent = mail; a.href = 'mailto:' + mail; });
    const word = document.getElementById('connText');
    if (word) { word.textContent = C.site.footerWord; word.setAttribute('aria-label', plain(C.site.footerWord)); }
    const so = document.querySelector('.conn-links ul');
    if (so) {
      so.textContent = '';
      C.site.socials.forEach(s => {
        const li = document.createElement('li'), a = document.createElement('a');
        a.textContent = s.label; link(a, s.url); li.appendChild(a); so.appendChild(li);
      });
    }
  }

  /* logo: kalau namanya tanpa ekstensi, coba .svg lalu .png */
  const hasExt = u => /\.(svg|png|jpe?g|gif|webp|avif)(\?.*)?$/i.test(u || '');
  const logoSrc = u => !u ? '' : hasExt(u) ? u : u + '.svg';
  function logoFallback(img, onFail){
    const base = img.dataset.base || '';
    const list = !base ? [] : hasExt(base) ? [base] : [base + '.svg', base + '.png'];
    let k = 0;
    if (!list.length) { onFail(); return; }
    img.addEventListener('error', () => { k++; if (k < list.length) img.src = list[k]; else onFail(); });
    img.src = list[0];
  }

  function start(render){
    ready.then(C => {
      apply(C);
      render(C);
      if (preview) {
        const b = document.createElement('div');
        b.textContent = 'Mode pratinjau: perubahan belum dipublikasikan';
        b.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:200;background:#b4540a;color:#fff;padding:8px 14px;border-radius:999px;font:600 13px system-ui';
        document.body.appendChild(b);
        document.querySelectorAll('a[href]').forEach(a => {
          const m = a.getAttribute('href').match(/^((?:index|me|project|journey)\.html)(#.*)?$/);
          if (m) a.setAttribute('href', m[1] + '?preview=1' + (m[2] || ''));
        });
      }
      reveal();
      dispatchEvent(new Event('resize'));
      if (location.hash.length > 1) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
    }).catch(e => { console.error(e); reveal(); });
  }

  window.CMS = { start, esc, fmt, plain, safeUrl, logoSrc, logoFallback };
})();
