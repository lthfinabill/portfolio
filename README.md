# Luthfi Nabil Ramadhan Portfolio

Personal portfolio website of **Luthfi Nabil Ramadhan**, Graphic Designer & Branding Specialist based in Bogor, Indonesia.

**Live site:** <https://luthfinabilramadhan.my.id>

> **License:** proprietary, all rights reserved. See [LICENSE.md](LICENSE.md).

## Features

- Responsive layout for desktop and mobile
- Light and dark mode
- Animated skill and client marquees
- Logo loading animation that follows light and dark mode (see [Loading animation](#loading-animation))
- Clean URLs without `.html` (`/project`, `/journey`, `/bio`)
- English / Indonesian switch, with translations edited in the admin
- SEO controlled from the admin (titles, descriptions, link previews, structured data)
- Projects without a photo show the logo on a theme-matching background (see [Projects without a photo](#projects-without-a-photo))
- Private admin panel for updating text, projects, journey entries, the link-in-bio page, mailing list subscribers, and media without editing code (see [Admin panel](#admin-panel))

## Built with

- HTML, CSS, and vanilla JavaScript
- [Supabase](https://supabase.com) for authentication, content, and media storage
- [Vercel](https://vercel.com) for hosting

## Project structure

```
portfolio/                 (Vercel Root Directory)
├── index.html             Home page
├── project.html           Project page
├── journey.html           Journey page
├── case.html              Case study template (/work/<slug>)
├── bio.html, bio.css      Link-in-bio page (/bio)
├── 404.html               Not found page
├── style.css              Styles and design tokens (colors, font sizes)
├── app.js                 Shared interactions (theme, scroll effects, pop-ups)
├── preloader.js           Logo loading animation
├── cms.js                 Loads published content, language, SEO tags
├── content-default.js     Fallback content and default texts (EN + ID)
├── config.js              Public connection settings
├── middleware.js          Sends link-preview and search crawlers to api/og
├── vercel.json            Hosting settings (clean URLs, rewrites)
├── api/og.js              Fills meta tags from admin data for crawlers
├── api/sitemap.js         Generates /sitemap.xml
├── robots.txt             Crawler rules
├── og-image.jpg           Default preview image for shared links
├── admin/                 Admin panel
└── assets/                Images, logos, and PDF
supabase/
└── mailing-list.sql       Run once to create the subscribers table
```

## Pages

| Page | Content |
|---|---|
| Home | Introduction, about, services, selected works, and clients |
| Project | Project gallery with category filters and detail pop-ups |
| Journey | Work experience, education, skills, and downloadable PDF |
| Case study (`/work/<slug>`) | Full page for a single project (see [Project case study pages](#project-case-study-pages)) |
| Bio (`/bio`) | Link-in-bio page: profile, social icons, link buttons, mailing list. Not in the menu or sitemap (see [Link-in-bio page](#link-in-bio-page-bio)) |
| 404 | Custom "page not found" screen |

## Admin panel

Open `/admin` and sign in. Everything on the website is edited here; nothing needs a code change.

- **Tabs:** Project, Journey, Home, Contact & Footer, Bio Link, SEO, Subscribers, Fixed texts, Media, Settings.
- **Save & publish** writes the content to Supabase. **Preview** shows unpublished changes on the real pages (`?preview=1`).
- **Reordering:** every list (projects, experience, links, ...) can be reordered by dragging the `⋮⋮` handle (mouse, touch or pen), or with the ↑ / ↓ buttons. The Indonesian translation moves along with the English item.
- **Sign-in:** "Keep me signed in on this device" and "Remember my username" are optional. Settings → This device shows the current session and can sign out every other device.
- **Appearance:** the admin uses the site colors (cream `#ECDCCC`, dark `#171717`, green `#1B5352`) and has its own dark mode.
- **Images are never compressed or resized.** Uploads keep their original size and quality, and the website serves the original files.

## Projects without a photo

If a project has no cover photo (or the photo fails to load), its card shows the logo centered on a background that follows the theme: dark in dark mode, cream in light mode. This applies to the Home slider, the Project grid, the pop-up and the case study cover. Adding a photo in the admin replaces it automatically.

## Project case study pages

Every project can have its own page at `/work/<slug>` (template: `case.html`). In the admin, open a project (tab Project) and turn on "Enable case study page". Clicking that project on the Project page then opens its page instead of the pop-up. Selected works on Home and the Journey list always keep the pop-up; projects without a case study keep the pop-up everywhere.

- **Fixed layout, free photo arrangement.** Title, intro, text blocks and the details list at the bottom look the same for every project. You choose the photo arrangement per block: 1 full-width photo, 2 or 3 side by side, or one big + one small (either side).
- A **Share** button copies the page link (or opens the phone's share sheet).
- **Testimonial** (optional): quote, name, job title and photo. Without a photo a person icon is shown; leave the quote empty to hide it.
- **Details list** (The work, Design notes, Client, Scope, ...) is free: add as many label + text rows as you need.
- The address comes from the "Page address" field, or the project title when empty. The page also gets its own title, description, preview image and a "Next project" link.
- Fully bilingual: switch the admin to "Indonesia" to translate the intro, text blocks and details.
- `vercel.json` rewrites `/work/:slug` to `case.html` (and gives link-preview crawlers the right tags through `api/og.js`). `/sitemap.xml` is generated automatically by `api/sitemap.js` (home, Project, Journey and every enabled case study, with EN/ID alternates; `/bio` is intentionally left out), so new case studies are listed without editing any file.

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

## Font size guideline

All text sizes come from tokens at the end of `portfolio/style.css` (`--fs-hero`, `--fs-page`, `--fs-title`, `--fs-h2`, `--fs-h3`, `--fs-lead`, `--fs-intro`, `--fs-body`, `--fs-ui`, `--fs-label`). Change a value in `:root` and every page follows. New components should use these tokens instead of writing a new `font-size`.

## Link-in-bio page (`/bio`)

A mobile-first page of buttons for Instagram bios and similar places: `https://www.luthfinabilramadhan.my.id/bio`. It is not in the menu or the sitemap. On desktop the profile card stays on the left and the links scroll on the right.

- **Everything is edited in admin → Bio Link:** top photo, name, role and description, social icons, a featured card, link buttons (text, small description, address, optional picture), and the mailing list box. Icons are picked automatically from the address (Instagram, Behance, LinkedIn, WhatsApp, TikTok, YouTube, X, Facebook, GitHub, email). Use `https://…` for websites, `mailto:name@email.com` for email, or `/journey` for pages on this site.
- **Bilingual and themed:** follows the EN / ID switch and the light / dark mode, and uses the same loading animation and scroll effects as the other pages.
- **SEO:** its own title and description in admin → SEO → Bio Link page.
- **Mailing list:** run `supabase/mailing-list.sql` once in Supabase → SQL Editor. Visitors can only add their email (a duplicate counts as already subscribed; there is a hidden field to catch bots). Only the admin can read or delete them: admin → Subscribers lets you copy all emails, download a CSV, or delete one.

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
