/* Googlebot, Bingbot, dan bot pratinjau tautan menerima HTML yang meta-nya sudah diisi dari panel admin.
   Middleware berjalan sebelum file statis; pengunjung biasa tidak terpengaruh. */
const BOTS = /googlebot|google-inspectiontool|bingbot|facebookexternalhit|facebot|whatsapp|twitterbot|telegrambot|linkedinbot|slackbot|discordbot|pinterest|skypeuripreview|embedly|redditbot/i;
const PAGES = { '/': 'home', '/project': 'project', '/journey': 'journey', '/bio': 'bio' };

export const config = { matcher: ['/', '/project', '/journey', '/bio', '/work/:slug'] };

export default function middleware(req) {
  if (!BOTS.test(req.headers.get('user-agent') || '')) return;
  const url = new URL(req.url);
  const lang = url.searchParams.get('lang');
  const work = url.pathname.match(/^\/work\/([^/]+)\/?$/);
  const page = work ? 'case' : PAGES[url.pathname];
  if (!page) return;
  const to = new URL('/api/og', url);
  to.searchParams.set('page', page);
  if (work) { let slug = work[1]; try { slug = decodeURIComponent(slug); } catch (e) { /* URL rusak: pakai apa adanya */ } to.searchParams.set('slug', slug); }
  if (lang) to.searchParams.set('lang', lang);
  return new Response(null, { headers: { 'x-middleware-rewrite': to.toString() } });
}
