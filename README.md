# Luthfi Nabil Ramadhan Portfolio

Personal portfolio website of **Luthfi Nabil Ramadhan**, Graphic Designer & Branding Specialist based in Bogor, Indonesia.

**Live site:** [luthfinabilramadhan.my.id](https://www.luthfinabilramadhan.my.id/)

## Pages

| Page | Content |
|---|---|
| Home | Introduction, about, services, selected works, and clients |
| Project | Project gallery with category filters and detail pop-ups |
| Journey | Work experience, education, skills, and downloadable PDF |
| 404 | Custom "page not found" screen |

## Features

- Responsive layout for desktop and mobile
- Light and dark mode
- Animated skill and client marquees
- Logo loading animation that follows light and dark mode (see [Loading animation](#loading-animation))
- Clean URLs without `.html` (`/project`, `/journey`)
- Private admin panel for updating text, projects, journey entries, and media without editing code

## Built with

- HTML, CSS, and vanilla JavaScript
- [Supabase](https://supabase.com) for authentication, content, and media storage
- [Vercel](https://vercel.com) for hosting

## Structure

```
portfolio/
├── index.html           Home page
├── project.html         Project page
├── journey.html         Journey page
├── 404.html             Not found page
├── style.css            Styles
├── app.js               Shared interactions
├── preloader.js         Logo loading animation
├── cms.js               Loads published content
├── content-default.js   Fallback content
├── config.js            Public connection settings
├── vercel.json          Hosting settings (clean URLs)
├── sitemap.xml          Sitemap for search engines
├── robots.txt           Crawler rules
├── og-image.jpg         Preview image for shared links
├── admin/               Admin panel
└── assets/              Images, logos, and PDF
```

## Project case study pages

Every project can have its own page at `/work/<slug>` (template: `case.html`). In the admin, open a project (tab Project) and turn on "Enable case study page". Clicking that project on the Project page then opens its page instead of the pop-up. Selected works on Home and the Journey list always keep the pop-up; projects without a case study keep the pop-up everywhere.

- **Fixed layout, free photo arrangement.** Title, intro, text blocks and the details list at the bottom look the same for every project. You choose the photo arrangement per block: 1 full-width photo, 2 or 3 side by side, or one big + one small (either side).
- A **Share** button copies the page link (or opens the phone's share sheet).
- **Testimonial** (optional): quote, name, job title and photo. Without a photo a person icon is shown; leave the quote empty to hide it.
- **Details list** (The work, Design notes, Client, Scope, ...) is free: add as many label + text rows as you need.
- The address comes from the "Page address" field, or the project title when empty. The page also gets its own title, description, preview image and a "Next project" link.
- Fully bilingual: switch the admin to "Indonesia" to translate the intro, text blocks and details.
- `vercel.json` rewrites `/work/:slug` to `case.html` (and gives link-preview crawlers the right tags through `api/og.js`). `/sitemap.xml` is generated automatically by `api/sitemap.js` (home, Project, Journey and every enabled case study, with EN/ID alternates), so new case studies are listed without editing any file.

## Contact links

Email and WhatsApp links open with a ready message: email gets the subject "Your name - Short purpose" and body "Hi Luthfi! (write your purpose here)", and is automatically CC'd to the address in admin → Contact & Footer → "CC email"; WhatsApp opens with "Hi Luthfi! (write your purpose here)". The wording (English and Indonesian) is editable in admin → Fixed texts (`mailSubject`, `mailBody`, `waText`).

## SEO and languages

- **Two languages (EN / ID).** A round `ID` / `EN` button next to the dark-mode toggle switches the whole site. The choice is remembered; the first visit follows `SEO → Bahasa awal pengunjung` (default: the visitor's browser language). A link ending in `?lang=id` opens the Indonesian version directly.
- **Translations live in the admin panel.** In any content tab, choose `Indonesian` under "Language being edited" and type the translation. An empty field falls back to English. Names, project titles, categories, organisations and client names are intentionally not translated. Lists (services, experience, ...) are matched to the English list by position; adding, deleting or moving an item in the English list moves its translation along automatically.
- **Fixed interface words** (menu, buttons, aria labels, the 404 page) are editable in the admin tab "Fixed texts" (English and Indonesian columns). Defaults live in `content-default.js` under `ui`.
- **SEO tab in the admin.** Per-page title and description (with character counters and a Google preview), keywords, share image, Search Console verification code, `noindex`, and the profile data used for Google's structured data. Page titles, descriptions, canonical, `hreflang`, Open Graph / Twitter tags and JSON-LD are updated by `cms.js` on every page load.
- **Link previews (WhatsApp, Facebook, X, LinkedIn, Telegram, ...)** also follow the admin values: `vercel.json` sends only those crawlers to `api/og.js`, which fills the `<meta>` tags from the database. Normal visitors still get the static files. Previews are cached by the platforms and by Vercel for a few minutes, and WhatsApp may keep an old preview for days; use the Facebook Sharing Debugger to refresh. Optional env vars `SUPABASE_URL` / `SUPABASE_KEY` override the values read from `config.js`.
- Switching language reloads the page without replaying the loading animation.

## Loading animation

`preloader.js` shows the logo when the site is visited or any page is refreshed: the outline is drawn, filled in, and then a circle opens to reveal the page. It loads the logo from `assets/logo.svg` and is added to the `<head>` of `index.html`, `project.html`, and `journey.html`:

```html
<script src="preloader.js"></script>
```

| Mode | Background | Logo |
|---|---|---|
| Dark | `#171717` | `#ECDCCC` |
| Light | `#ECDCCC` | `#171717` |

- **Theme:** follows the saved theme first, then the `data-theme` attribute, then the device setting.
- **Plays** when the site is opened (typed address or a link from outside) and when any page is refreshed.
- **No animation** when moving between pages with the site's own menu or logo, including the Home link.
- **Progress bar (off by default):** set `progress: true` in `CFG` (top of `preloader.js`) to show a 0-100% bar under the logo.
- **Testing:** open any page with `?preloader=1` (for example `/?preloader=1`) to force it.
- **Skipped** when the device uses reduced motion, to respect accessibility settings.
- **Logo not showing?** Open the browser console. A failed load logs a `[preloader]` message with the path it tried. File names are case-sensitive on Vercel, so use `assets/logo.svg` in lowercase.
- To change the logo, replace `assets/logo.svg`. Use a single-color shape made of paths, because text elements are not drawn.

## Animations

Scrolling uses two things only:

- **Smooth scrolling:** on desktop the mouse wheel glides and slows down (`app.js`; the `HALUS` value sets how long it glides). On phones the browser's own scrolling is used.
- **Scroll-driven animation:** elements fade in as they move into the screen, tied to the scroll position (scroll down shows them, scroll up hides them again). Each kind of element has its own motion, and every element of that kind moves the same way on all pages:
  - section titles and their numbers have no scroll effect
  - paragraphs rise gently
  - photos and cards grow while rising
  - service rows, stats and timeline items rise further
  - buttons and skill chips pop in
  - the moving text (skills marquee) and client logos have no scroll effect

  The motions are listed in `TYPES` in `app.js`. Use class `rv` for a single element and `rvg` for a group. The scroll progress bar at the top and the stretching "Connect!" word in the footer also follow the scroll position.

Other details:

- **Pinned scroll and scrubbing:**
  - The top of every page (Home hero, Project and Journey headers) stays pinned while the rest of the page slides over it; it shrinks and fades as it gets covered.
  - Home: the opening sentence of About stays pinned on screen and its words light up one by one as you scroll, like typing. The paragraphs below light up the same way without pinning.
  - Home: the About photo zooms in slightly as you scroll down.
  - Journey: the timeline line fills as you scroll.
- **Selected works (Home):** a fan of cards. Swipe, drag, use the arrows or the keyboard. The project title and link below change with the active card. Card shape is set by `--fw` and `aspect-ratio` in the `.fan` rules in `style.css`.
- **Project page:** two staggered columns of cards with number, title and category under each image.
- **Reduced motion:** all of this is skipped for visitors who turn on "reduce motion" on their device.

## Deployment

The site is hosted on Vercel with the `portfolio/` folder as the project's Root Directory. `vercel.json` turns on clean URLs, so `/project.html` redirects to `/project` and `/index.html` redirects to `/`. Internal links to `.html` files keep working.

## License

Copyright © 2026 Luthfi Nabil Ramadhan. **All rights reserved.**
This is not an open-source project. See [LICENSE.md](LICENSE.md).

## Contact

- Email: luthfinabilramadhan@gmail.com
- Behance: [lthfinabill](https://www.behance.net/lthfinabill)
- LinkedIn: [luthfinabilramadhan](https://www.linkedin.com/in/luthfinabilramadhan/)
- Instagram: [@lthfinabill](https://www.instagram.com/lthfinabill/)

## Font size guideline

All text sizes come from tokens at the end of `portfolio/style.css` (`--fs-hero`, `--fs-page`, `--fs-title`, `--fs-h2`, `--fs-h3`, `--fs-lead`, `--fs-intro`, `--fs-body`, `--fs-ui`, `--fs-label`). Change a value in `:root` and every page follows. New components should use these tokens instead of writing a new `font-size`.

## Halaman link-in-bio (`/bio`)

- Alamat: `https://www.luthfinabilramadhan.my.id/bio` (tidak ada di menu dan tidak ada di sitemap).
- Semua isi diatur di admin: tab **Bio Link** (foto, ikon sosial, kartu unggulan, tombol link, kotak mailing list) dan tab **SEO**.
- Mailing list: jalankan sekali `supabase/mailing-list.sql` di Supabase → SQL Editor. Email masuk terlihat di tab **Subscribers** di admin (bisa salin semua / unduh CSV / hapus).
