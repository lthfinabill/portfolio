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
    each('data-cms-src', (el, v, path) => { if (v === 'assets/logobook.png') v = 'assets/logobook.webp'; if (!v) el.removeAttribute('src'); else if (v !== get(DEF, path)) el.setAttribute('src', v); el.hidden = !v; });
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
    if (word) { word.textContent = C.site.footerWord; word.setAttribute('aria-label', t('aria.connect')); }
    const so = document.querySelector('.conn-links ul');
    if (so) {
      so.textContent = '';
      C.site.socials.forEach(s => {
        const li = document.createElement('li'), a = document.createElement('a');
        a.textContent = s.label; link(a, s.url); li.appendChild(a); so.appendChild(li);
      });
    }
  }

  /* ---------- bahasa (ID / EN) ---------- */
  let UI = DEF.ui || { en: {}, id: {} };
  let lang = 'en';
  const t = (k, v) => {
    let s = (UI[lang] && UI[lang][k]) || (UI.en && UI.en[k]) || k;
    if (v) Object.keys(v).forEach(n => s = s.replace('{' + n + '}', v[n]));
    return s;
  };
  const pickLang = C => {
    const q = params.get('lang');
    if (q === 'id' || q === 'en') { try { localStorage.setItem('lang', q); } catch (e) {} return q; }
    try { const l = localStorage.getItem('lang'); if (l === 'id' || l === 'en') return l; } catch (e) {}
    const d = C && C.seo && C.seo.defaultLang;
    return d === 'id' ? 'id' : 'en';
  };
  /* timpa teks Inggris dengan terjemahan; yang kosong tetap Inggris */
  const overlay = (base, ov) => {
    if (ov == null) return base;
    if (Array.isArray(base)) return Array.isArray(ov) ? base.map((b, i) => overlay(b, ov[i])) : base;
    if (isObj(base)) {
      if (!isObj(ov)) return base;
      const out = Object.assign({}, base);
      Object.keys(ov).forEach(k => { if (k in base) out[k] = overlay(base[k], ov[k]); });
      return out;
    }
    return typeof base === 'string' && typeof ov === 'string' && ov.trim() ? ov : base;
  };
  function applyUi(){
    document.querySelectorAll('[data-i18n]').forEach(el => { el.innerHTML = t(el.getAttribute('data-i18n')); });
    document.querySelectorAll('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'))));
    root.lang = lang;
  }
  function setLang(l){
    if (l !== 'id' && l !== 'en') return;
    try { localStorage.setItem('lang', l); sessionStorage.setItem('pl_skip', '1'); } catch (e) {}
    const u = new URL(location.href);
    u.searchParams.delete('lang');
    if (u.href === location.href) location.reload(); else location.href = u.href;
  }
  function langButton(){
    const theme = document.getElementById('theme');
    if (!theme || document.getElementById('lang')) return;
    const b = document.createElement('button');
    b.className = 'icon-btn'; b.id = 'lang'; b.type = 'button';
    b.textContent = lang.toUpperCase();   // menampilkan bahasa yang sedang dipakai
    b.style.cssText = 'font:600 12px/1 inherit;letter-spacing:.04em';
    b.setAttribute('aria-label', t('aria.lang'));
    b.title = lang === 'id' ? 'Switch to English' : 'Ganti ke Bahasa Indonesia';
    b.onclick = () => setLang(lang === 'id' ? 'en' : 'id');
    theme.parentNode.insertBefore(b, theme);
  }

  /* ---------- SEO ---------- */
  const PAGES = { '': 'home', 'index': 'home', 'index.html': 'home', 'project': 'project', 'project.html': 'project', 'journey': 'journey', 'journey.html': 'journey', 'bio': 'bio', 'bio.html': 'bio' };
  const pageKey = () => PAGES[location.pathname.replace(/^\/+|\/+$/g, '')];
  function meta(sel, create, val){
    let el = document.head.querySelector(sel);
    if (!el) { el = create(); document.head.appendChild(el); }
    el.setAttribute(el.tagName === 'LINK' ? 'href' : 'content', val);
    return el;
  }
  const mk = (tag, attrs) => () => { const e = document.createElement(tag); Object.keys(attrs).forEach(k => e.setAttribute(k, attrs[k])); return e; };
  const absUrl = (u, site) => /^https?:/i.test(u) ? u : site + '/' + String(u).replace(/^\/+/, '');
  function applySeo(C){
    const key = pageKey(), S = C.seo || {};
    if (!key || !S[key]) return;
    const site = String(S.siteUrl || location.origin).replace(/\/+$/, '');
    const pg = S[key], path = key === 'home' ? '/' : '/' + key;
    const url = site + path + (lang === 'id' ? '?lang=id' : '');
    const img = S.ogImage ? absUrl(S.ogImage, site) : '';
    document.title = pg.title;
    const m = (name, val, prop) => meta('meta[' + (prop ? 'property' : 'name') + '="' + name + '"]', mk('meta', { [prop ? 'property' : 'name']: name }), val);
    m('description', pg.description);
    if (S.keywords) m('keywords', S.keywords);
    if (S.author) m('author', S.author);
    m('robots', S.noindex ? 'noindex, nofollow' : 'index, follow');
    if (S.verification) m('google-site-verification', S.verification);
    m('og:title', pg.title, 1); m('og:description', pg.description, 1); m('og:url', url, 1);
    m('og:type', key === 'home' ? 'website' : 'article', 1);
    if (S.siteName) m('og:site_name', S.siteName, 1);
    m('og:locale', lang === 'id' ? 'id_ID' : 'en_US', 1);
    m('twitter:card', img ? 'summary_large_image' : 'summary'); m('twitter:title', pg.title); m('twitter:description', pg.description);
    if (img) { m('og:image', img, 1); m('twitter:image', img); }
    meta('link[rel="canonical"]', mk('link', { rel: 'canonical' }), url);
    document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach(n => n.remove());
    [['en', site + path], ['id', site + path + '?lang=id'], ['x-default', site + path]].forEach(a => {
      const l = document.createElement('link'); l.rel = 'alternate'; l.hreflang = a[0]; l.href = a[1]; document.head.appendChild(l);
    });
    /* data terstruktur (Person) */
    const same = ((C.site && C.site.socials) || []).map(s => s.url).filter(u => /^https?:/i.test(u) && !/wa\.me/i.test(u));
    const person = { '@type': 'Person', name: S.siteName || 'Luthfi Nabil Ramadhan', jobTitle: S.jobTitle, url: site + '/', sameAs: same,
      address: { '@type': 'PostalAddress', addressLocality: S.city, addressCountry: S.country }, inLanguage: lang };
    if (img) person.image = img;
    const ld = { '@context': 'https://schema.org', '@graph': [person, { '@type': 'WebSite', name: S.siteName || 'Luthfi Nabil Ramadhan', url: site + '/', inLanguage: lang }] };
    let sc = document.head.querySelector('script[type="application/ld+json"]');
    if (!sc) { sc = document.createElement('script'); sc.type = 'application/ld+json'; document.head.appendChild(sc); }
    sc.textContent = JSON.stringify(ld);
  }

  /* logo: kalau namanya tanpa ekstensi, coba .svg lalu .png */
  const hasExt = u => /\.(svg|png|jpe?g|gif|webp|avif)(\?.*)?$/i.test(u || '');
  const logoSrc = u => !u ? '' : hasExt(u) ? u : u + '.svg';
  function logoFallback(img, onFail){
    const base = img.dataset.base || '';
    const list = !base ? [] : hasExt(base) ? [base] : (img.dataset.pref === 'png' ? [base + '.webp', base + '.png', base + '.svg'] : [base + '.svg', base + '.png']);
    let k = 0;
    if (!list.length) { onFail(); return; }
    img.addEventListener('error', () => { k++; if (k < list.length) img.src = list[k]; else onFail(); });
    img.src = list[0];
  }

  /* email dan WhatsApp: pesan pembuka sudah terisi, dan email otomatis di-CC */
  function composeLinks(C){
    const cc = String(C.site.ccEmail || '').trim(), own = String(C.site.email || '').trim().toLowerCase();
    document.querySelectorAll('a[href^="mailto:"]').forEach(a => {
      const href = a.getAttribute('href');
      if (href.includes('?') || href.slice(7).toLowerCase() !== own) return;
      a.href = 'mailto:' + href.slice(7) + '?' + (cc ? 'cc=' + encodeURIComponent(cc) + '&' : '') +
        'subject=' + encodeURIComponent(t('mailSubject')) + '&body=' + encodeURIComponent(t('mailBody'));
    });
    document.querySelectorAll('a[href*="wa.me/"]').forEach(a => {
      const href = a.getAttribute('href');
      if (href.includes('?')) return;
      a.href = href + '?text=' + encodeURIComponent(t('waText'));
    });
  }

  function start(render){
    ready.then(C0 => {
      lang = pickLang(C0);
      if (C0.ui) UI = C0.ui;
      const C = lang === 'id' ? overlay(C0, C0.id) : C0;
      applyUi(); langButton();
      apply(C);
      try { applySeo(C); } catch (e) { console.warn('SEO:', e); }
      render(C);
      try { composeLinks(C); } catch (e) { console.warn('links:', e); }
      if (preview) {
        const b = document.createElement('div');
        b.textContent = 'Mode pratinjau: perubahan belum dipublikasikan';
        b.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:200;background:#b4540a;color:#fff;padding:8px 14px;border-radius:999px;font:600 13px system-ui';
        document.body.appendChild(b);
        document.querySelectorAll('a[href]').forEach(a => {
          const m = a.getAttribute('href').match(/^((?:index|project|journey)\.html)(#.*)?$/);
          if (m) a.setAttribute('href', m[1] + '?preview=1' + (m[2] || ''));
        });
      }
      reveal();
      dispatchEvent(new Event('resize'));
      if (location.hash.length > 1) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
    }).catch(e => { console.error(e); reveal(); });
  }

  const slugify = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const caseUrl = p => p && p.case && p.case.enabled ? '/work/' + (slugify(p.slug) || slugify(p.title)) : '';
  /* foto selalu ditampilkan dari file aslinya (GitHub atau Supabase): tanpa resize atau kompresi, termasuk untuk fitur baru */
  const opt = u => u;
  const optSet = () => '';
  document.addEventListener('error', e => { const i = e.target; if (!i || i.tagName !== 'IMG' || !i.dataset) return; if (i.dataset.o && !i.dataset.f && i.getAttribute('src') !== i.dataset.o) { i.dataset.f = '1'; i.removeAttribute('srcset'); i.src = i.dataset.o; return; } if (i.dataset.cv) { const b = i.closest('.fan-card,.im,.pj-img,.cs-cover') || i.parentElement; if (b) b.classList.add('ph'); } }, true);
  /* belum ada foto (atau foto gagal dimuat): wadahnya diberi class .ph, CSS menampilkan logo di tengah */
  const phBox = i => i.closest('.fan-card,.im,.pj-img,.cs-cover') || i.parentElement;
  function setCover(img, url, alt){
    const box = phBox(img);
    img.alt = alt || '';
    if (!url) { img.removeAttribute('src'); box.classList.add('ph'); return; }
    box.classList.remove('ph'); img.dataset.cv = '1'; img.src = url;
  }
  window.CMS = { opt, optSet, setCover, caseUrl, slugify, start, esc, fmt, plain, safeUrl, logoSrc, logoFallback, t, setLang, applyUi, langButton, pickLang, overlay, get lang(){ return lang; } };
})();
