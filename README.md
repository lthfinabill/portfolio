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

All pages use one scroll-triggered animation: elements fade in and rise when they come into view. Use class `rv` for a single element and `rvg` for a group whose children appear one after another (set up in `app.js` and `style.css`). Elements that appear together are delayed by 90 ms each. To change the style, edit the `.rv` rule in `style.css`.

- **Selected works (Home):** a fan of cards. Swipe, drag, use the arrows or the keyboard. The project title and link below change with the active card. Card shape is set by `--fw` and `aspect-ratio` in the `.fan` rules in `style.css`.
- **Project page:** two staggered columns of cards with number, title and category under each image.
- **Scroll snapping:** the main sections (hero, About, Services, Works, Clients, Connect) snap to the top of the screen. On phones this is CSS `scroll-snap`; on desktop `app.js` snaps when the mouse wheel stops. The list of sections is the `snaps` selector at the bottom of `app.js`.
- **Parallax:** some elements (hero name and badge, section titles, the photo, the fan of cards, project images) move at a different speed than the page. Speeds are in the `top`, `view` and `imgs` lists at the bottom of `app.js`.
- **Reduced motion:** animations are skipped for visitors who turn on "reduce motion" on their device.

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
