/* Memberi pratinjau tautan (WhatsApp, Facebook, X, LinkedIn, Telegram, dll.) isi dari panel admin.
   Crawler mereka tidak menjalankan JavaScript, jadi tag <meta> harus sudah benar di HTML.
   vercel.json mengarahkan hanya permintaan dari crawler ke fungsi ini; pengunjung biasa tetap
   dilayani file statis. Kalau ada yang gagal, HTML aslinya dikirim apa adanya. */
const FILES = { home: '/index.html', project: '/project.html', journey: '/journey.html', bio: '/bio.html', case: '/case.html' };
const slugify = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

/* terjemahan menimpa English; yang kosong tetap English (sama dengan cms.js) */
function overlay(base, ov){
  if (ov == null) return base;
  if (Array.isArray(base)) return Array.isArray(ov) ? base.map((b, i) => overlay(b, ov[i])) : base;
  if (isObj(base)) {
    if (!isObj(ov)) return base;
    const out = Object.assign({}, base);
    Object.keys(ov).forEach(k => { if (k in base) out[k] = overlay(base[k], ov[k]); });
    return out;
  }
  return typeof base === 'string' && typeof ov === 'string' && ov.trim() ? ov : base;
}

function setTag(html, attr, name, value){
  const tag = '<meta ' + attr + '="' + name + '" content="' + esc(value) + '">';
  const re = new RegExp('<meta\\s+[^>]*' + attr + '=["\']' + name.replace(/[:.]/g, '\\$&') + '["\'][^>]*>', 'i');
  return re.test(html) ? html.replace(re, () => tag) : html.replace('</head>', () => tag + '\n</head>');
}

function inject(html, page, S, lang, site, extra, socials){
  const pg = extra ? { title: extra.title, description: extra.description } : S[page] || {}, path = extra ? extra.path : page === 'home' ? '/' : '/' + page;
  const url = site + path + (lang === 'id' ? '?lang=id' : '');
  const rawImg = (extra && extra.image) || S.ogImage;
  const img = rawImg ? (/^https?:/i.test(rawImg) ? rawImg : site + '/' + String(rawImg).replace(/^\/+/, '')) : '';
  if (pg.title) {
    html = html.replace(/<title>[\s\S]*?<\/title>/i, () => '<title>' + esc(pg.title) + '</title>');
    html = setTag(html, 'property', 'og:title', pg.title); html = setTag(html, 'name', 'twitter:title', pg.title);
  }
  if (pg.description) {
    html = setTag(html, 'name', 'description', pg.description);
    html = setTag(html, 'property', 'og:description', pg.description); html = setTag(html, 'name', 'twitter:description', pg.description);
  }
  html = setTag(html, 'property', 'og:url', url);
  html = setTag(html, 'property', 'og:locale', lang === 'id' ? 'id_ID' : 'en_US');
  if (S.siteName) html = setTag(html, 'property', 'og:site_name', S.siteName);
  if (img && extra && extra.image) html = html.replace(/<meta\s+[^>]*property=["']og:image:(width|height|type|alt)["'][^>]*>\s*/gi, '');  /* ukuran bawaan 1200x630 tidak berlaku untuk gambar proyek */
  if (img) { html = setTag(html, 'property', 'og:image', encodeURI(decodeURI(img))); html = setTag(html, 'name', 'twitter:image', img); html = setTag(html, 'name', 'twitter:card', 'summary_large_image'); }
  html = setTag(html, 'name', 'robots', S.noindex ? 'noindex, nofollow' : 'index, follow');
  /* semua tag lain juga diambil dari admin (sama dengan cms.js), supaya mesin pencari yang tidak menjalankan JavaScript melihat isi yang sama */
  if (S.keywords) html = setTag(html, 'name', 'keywords', S.keywords);
  if (S.author) html = setTag(html, 'name', 'author', S.author);
  if (S.verification) html = setTag(html, 'name', 'google-site-verification', S.verification);
  html = setTag(html, 'property', 'og:type', page === 'home' ? 'website' : 'article');
  if (!img) html = setTag(html, 'name', 'twitter:card', 'summary');
  /* canonical + hreflang */
  const base = site + path;
  html = html.replace(/<link\s+[^>]*rel=["']canonical["'][^>]*>\s*/gi, '').replace(/<link\s+[^>]*rel=["']alternate["'][^>]*hreflang[^>]*>\s*/gi, '');
  const links = '<link rel="canonical" href="' + esc(url) + '">\n' + [['en', base], ['id', base + '?lang=id'], ['x-default', base]].map(a => '<link rel="alternate" hreflang="' + a[0] + '" href="' + esc(a[1]) + '">').join('\n') + '\n';
  /* data terstruktur: Person + WebSite (nama situs di hasil pencarian) */
  const same = (socials || []).map(x => x && x.url).filter(u => /^https?:/i.test(u || '') && !/wa\.me/i.test(u));
  const person = { '@type': 'Person', name: S.siteName || '', jobTitle: S.jobTitle, url: site + '/', sameAs: same, address: { '@type': 'PostalAddress', addressLocality: S.city, addressCountry: S.country }, inLanguage: lang };
  if (img) person.image = img;
  const website = { '@type': 'WebSite', name: S.siteName || '', url: site + '/', inLanguage: lang };
  const ld = '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@graph': [person, website] }).replace(/</g, '\\u003c') + '</script>\n';
  html = html.replace(/<script\s+type=["']application\/ld\+json["']>[\s\S]*?<\/script>\s*/gi, '');
  html = html.replace('</head>', () => links + ld + '</head>');
  return html.replace(/<html lang="[^"]*"/i, '<html lang="' + lang + '"');
}

module.exports = async (req, res) => {
  const page = FILES[req.query && req.query.page] ? req.query.page : 'home';
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0];
  const origin = proto + '://' + req.headers.host;
  let html;
  try {
    const r = await fetch(origin + FILES[page], { redirect: 'follow', headers: { 'user-agent': 'og-internal' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    html = await r.text();
  } catch (e) { res.statusCode = 502; return res.end('Bad gateway'); }

  try {
    let url = process.env.SUPABASE_URL, key = process.env.SUPABASE_KEY;
    if (!url || !key) {
      const cfg = await (await fetch(origin + '/config.js', { headers: { 'user-agent': 'og-internal' } })).text();
      url = url || (cfg.match(/SUPABASE_URL:\s*'([^']+)'/) || [])[1];
      key = key || (cfg.match(/SUPABASE_KEY:\s*'([^']+)'/) || [])[1];
    }
    url = String(url || '').trim().replace(/\/+$/, ''); key = String(key || '').trim();
    if (url && key) {
      const headers = { apikey: key }; if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 4000);
      const rows = await (await fetch(url + '/rest/v1/site_content?id=eq.main&select=data', { headers, signal: ctl.signal })).json();
      clearTimeout(timer);
      const d = rows && rows[0] && rows[0].data;
      if (d && d.seo) {
        const q = req.query && req.query.lang;
        const lang = q === 'id' || q === 'en' ? q : (d.seo.defaultLang === 'id' ? 'id' : 'en');
        const S = lang === 'id' ? overlay(d.seo, d.id && d.id.seo) : d.seo;
        let extra = null;
        if (page === 'case') {
          const projects = lang === 'id' ? overlay(d.projects || [], d.id && d.id.projects) : (d.projects || []);
          const want = slugify(decodeURIComponent(String((req.query && req.query.slug) || '')));
          const p = projects.find(x => x && x.case && x.case.enabled && (slugify(x.slug) || slugify(x.title)) === want);
          if (!p) throw new Error('no case');
          const text = String(p.case.intro || p.desc || '').replace(/\*/g, '').slice(0, 200);
          extra = { title: p.title + ' | ' + (S.siteName || ''), description: text, image: (p.case && p.case.hero) || p.cover, path: '/work/' + want };
        }
        html = inject(html, page, S, lang, String(S.siteUrl || origin).replace(/\/+$/, ''), extra, d.site && d.site.socials);
      }
    }
  } catch (e) { /* pakai HTML asli */ }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  res.statusCode = 200;
  res.end(html);
};
