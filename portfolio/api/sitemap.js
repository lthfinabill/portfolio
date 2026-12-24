/* sitemap.xml dibuat otomatis dari data admin: halaman utama + halaman studi kasus yang aktif.
   Kalau database tidak terjangkau, tetap dikirim daftar halaman utama. */
const slugify = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

module.exports = async (req, res) => {
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0];
  const origin = proto + '://' + req.headers.host;
  let site = origin, stamp = new Date().toISOString().slice(0, 10), cases = [];
  try {
    let url = process.env.SUPABASE_URL, key = process.env.SUPABASE_KEY;
    if (!url || !key) {
      const cfg = await (await fetch(origin + '/config.js', { headers: { 'user-agent': 'sitemap-internal' } })).text();
      url = url || (cfg.match(/SUPABASE_URL:\s*'([^']+)'/) || [])[1];
      key = key || (cfg.match(/SUPABASE_KEY:\s*'([^']+)'/) || [])[1];
    }
    url = String(url || '').trim().replace(/\/+$/, ''); key = String(key || '').trim();
    if (url && key) {
      const headers = { apikey: key }; if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 4000);
      const rows = await (await fetch(url + '/rest/v1/site_content?id=eq.main&select=data,updated_at', { headers, signal: ctl.signal })).json();
      clearTimeout(timer);
      const row = rows && rows[0], d = row && row.data;
      if (d) {
        if (d.seo && d.seo.siteUrl) site = String(d.seo.siteUrl).replace(/\/+$/, '');
        if (row.updated_at) stamp = String(row.updated_at).slice(0, 10);
        cases = (d.projects || []).filter(p => p && p.case && p.case.enabled && p.showProject !== false)
          .map(p => slugify(p.slug) || slugify(p.title)).filter(Boolean);
      }
    }
  } catch (e) { /* daftar dasar saja */ }

  const paths = ['/', '/project', '/journey'].concat([...new Set(cases)].map(s => '/work/' + s));
  const entry = p => {
    const u = site + p, id = u + '?lang=id';
    return '  <url>\n    <loc>' + esc(u) + '</loc>\n    <lastmod>' + stamp + '</lastmod>\n' +
      '    <xhtml:link rel="alternate" hreflang="en" href="' + esc(u) + '"/>\n' +
      '    <xhtml:link rel="alternate" hreflang="id" href="' + esc(id) + '"/>\n  </url>';
  };
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    paths.map(entry).join('\n') + '\n</urlset>\n';
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=86400');
  res.statusCode = 200;
  res.end(xml);
};
