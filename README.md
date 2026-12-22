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
├── motion.js / motion.css  Scroll animations on Home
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

## Scroll animations (Home)

`motion.js` and `motion.css` add the scroll effects, and `index.html` calls `Motion.init()` once the content is rendered.

- **Scroll-triggered:** section titles rise word by word, the photo opens from the bottom, and stats, skill chips and service rows appear one after another.
- **Scroll-driven:** the name in the hero slides apart, the intro text lights up word by word, the photo moves with a parallax effect, the marquee speeds up with scroll speed, and Selected works is a horizontal gallery that moves as you scroll down.
- **Interactive:** buttons follow the cursor slightly (mouse only).
- **Smooth scrolling:** mouse wheel scrolling glides (in `app.js`).
- **Reduced motion:** all of this is skipped and Selected works becomes a normal swipeable row.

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
