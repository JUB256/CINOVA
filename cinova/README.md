# CINOVA — Your World of Cinema

A production-oriented movie streaming platform: a cinematic React front end, a secure Node.js API, a real SQLite database, accounts with watchlists and resume playback, a full admin dashboard, and server-side TMDB integration.

![CINOVA homepage](docs/screenshots/home.png)

## What is included

| Area | What works |
| --- | --- |
| **Homepage** | Cinematic hero carousel, Trending Now, Popular Movies, Recently Added, Top Rated Movies, genre collections, smooth horizontal carousels, poster hover actions, skeleton loading and empty states. |
| **Catalogue** | Movies page with search, genre filters, "ready to stream" filter, sorting and load-more. Genres page with collections. Dedicated movie details pages with backdrop, poster, synopsis, release date, runtime, genres, director, cast, rating, trailer, Watch Now, My List and similar films. |
| **Player** | Custom HTML5 player for MP4 and HLS (hls.js): play/pause, seek bar, volume, mute, playback speed, fullscreen, keyboard shortcuts, subtitles (WebVTT), skip ±10s, resume from last position, and progress saving every few seconds. |
| **Accounts** | Register, sign in, sign out, profile details, avatar colour, password change, personal watchlist, recently watched, continue watching, clear history. |
| **Admin dashboard** | Platform statistics; add, edit and delete films; upload poster and backdrop artwork; attach authorised MP4/HLS video URLs and subtitles; manage genres; manage users and roles; configure featured hero films, homepage sections and genre collections; TMDB search, import and sync. |
| **TMDB** | Server-side TMDB v3/v4 integration for search, movie details, import, sync and TV discovery. Keys never reach the browser. Without a key, TV discovery shows an honest empty state and no shows are invented. |
| **Auto updates** | Daily server jobs keep the catalogue fresh. One finds new public-domain and Creative Commons feature films with full video from Internet Archive. The other finds new and trending TMDB films (now playing, upcoming, trending, popular) with real posters, details and trailers. Found films wait in an approval queue; an administrator approves or rejects each one before it loads into the live catalogue. Administrators are prompted when they sign in. |
| **Security** | bcrypt password hashing, opaque session tokens hashed in the database, HTTP-only cookies, CSRF double-submit protection, Helmet CSP and security headers, Zod validation, rate limits on sign-in and registration, role-protected admin API, upload type and size checks. |
| **Deployment** | Multi-stage Dockerfile, Render blueprint, persistent data volume, health check, environment template and production checklist. |

### Screenshots

| Movie details | Player |
| --- | --- |
| ![Movie details](docs/screenshots/movie-details.png) | ![Player](docs/screenshots/player.png) |

| Admin dashboard | Mobile |
| --- | --- |
| ![Admin dashboard](docs/screenshots/admin.png) | ![Mobile homepage](docs/screenshots/mobile-home.png) |

## Tech stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, lucide-react, hls.js, self-hosted Manrope and Bebas Neue fonts.
- **Backend:** Node.js 20.19+ (Docker uses Node 22), Express 5, better-sqlite3, Zod, bcryptjs, Helmet, express-rate-limit, Multer, cookie-parser.
- **Database:** SQLite in WAL mode with foreign keys. Tables: `users`, `sessions`, `movies`, `genres`, `movie_genres`, `watchlist`, `watch_progress`, `settings`.
- **Video:** Direct MP4 and HLS playback. The player is ready for any CORS-enabled video delivery service (Cloudflare Stream/R2, Mux, Bunny, S3 + CDN) — paste the MP4 or HLS URL in the admin editor.

The app is deliberately self-contained: it runs with no external account or API key. TMDB activates as soon as a key is added. The API layer is separated so SQLite can be replaced with a managed database and video URLs can point at a managed delivery service later.

## Quick start

Requirements: Node.js 20.19 or newer and npm.

```bash
npm install
npm run dev
```

- Web app (Vite): http://localhost:5173
- API (Express): http://localhost:3000 (Vite proxies `/api` and `/uploads`)

The first start creates `data/cinova.db`, imports the 18-film licensed catalogue and seeds two demo accounts.

### Production-style run locally

```bash
npm run build
NODE_ENV=production npm start
# open http://localhost:3000
```

### Demo accounts

When the database is empty and `SEED_DEMO_USERS` is not `false`, CINOVA seeds:

| Role | Email | Password |
| --- | --- | --- |
| Administrator | `admin@cinova.example` | `CinovaAdmin!2026` |
| Viewer | `demo@cinova.example` | `CinovaDemo!2026` |

In demo mode the sign-in page shows one-click demo buttons. **Before a public deployment, set `SEED_DEMO_USERS=false` and `VITE_DEMO_ACCOUNTS=false`.** If the database has no users and demo seeding is off, the first account registered becomes the administrator. If demo users already exist in an existing database, remove them from the admin Users tab (or start with a fresh data directory).

## Environment variables

Copy `.env.example` to `.env` for local overrides. Never commit `.env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | API and production web server port. |
| `NODE_ENV` | `development` | Set `production` when serving the built app. |
| `APP_URL` | `http://localhost:3000` | Canonical public origin. |
| `DATA_DIR` | `./data` | Directory for `cinova.db` and uploaded artwork. Use a persistent disk in production. |
| `DB_FILE` | `$DATA_DIR/cinova.db` | Optional explicit SQLite file path. |
| `TRUST_PROXY` | unset | Set to `1` behind a reverse proxy (automatically enabled when `NODE_ENV=production`). |
| `CSP_UPGRADE_INSECURE` | unset | Set to `1` to add `upgrade-insecure-requests` to the CSP when TLS terminates at a proxy. |
| `TMDB_API_KEY` | unset | TMDB v3 API key (server-side only). |
| `TMDB_ACCESS_TOKEN` | unset | TMDB v4 read access token (alternative to the v3 key). |
| `TMDB_LANGUAGE` | `en-US` | TMDB metadata language. |
| `AUTO_FEED` | `true` | Set `false` to turn off the automatic catalogue update jobs. |
| `AUTO_FEED_HOURS` | `24` | How often the automatic jobs run, in hours (1–168). |
| `AUTO_FEED_ARCHIVE_LIMIT` | `8` | Maximum new Internet Archive films added per run (1–20). |
| `AUTO_FEED_TMDB_LIMIT` | `12` | Maximum new TMDB titles added per run (1–30). |
| `SEED_DEMO_USERS` | `true` | Set `false` in production to disable demo accounts and demo credentials in `/api/config`. |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | demo values | Override the seeded administrator credentials. |
| `SEED_USER_EMAIL` / `SEED_USER_PASSWORD` | demo values | Override the seeded viewer credentials. |
| `VITE_DEMO_ACCOUNTS` | `true` | Build-time flag for the demo buttons on the sign-in page. Set `false` for production builds. |

## TMDB integration

1. Create a free API key or read access token at <https://www.themoviedb.org/settings/api>.
2. Add it to the server environment:
   ```bash
   TMDB_API_KEY=your_v3_key
   # or
   TMDB_ACCESS_TOKEN=your_v4_read_token
   ```
3. Restart the server. The TV Shows page and the admin **TMDB** tab switch to live data automatically.

What TMDB provides: titles, descriptions, posters and backdrops, genres, release dates, cast, ratings and trailers. Imported films without an authorised video URL are clearly marked **Trailer only** and never pretend to stream. Add a licensed video URL in the admin Movies tab to make an imported title streamable.

TMDB attribution: *This product uses the TMDB API but is not endorsed or certified by TMDB.* The TMDB key is read only on the server and is never included in API responses or front-end bundles.

## Automatic catalogue updates

Two server jobs run automatically (default: once per day, then checked every 15 minutes). They also run shortly after the server starts if they have never run before or are due.

1. **Internet Archive — free films with full video.** The job searches the Internet Archive `feature_films` collection for feature films that carry a public-domain or Creative Commons licence and have an MP4 video file. Each new film is added with its full video stream, poster, synopsis, year, runtime, cast and licence. When a matching IMDb record exists, higher-quality artwork, cast, rating and trailer are filled in from Cinemeta. Existing films are never added twice. New films appear in **Recently Added** straight away.
2. **TMDB — new films with trailer only.** When TMDB is connected, the job checks trending (today and this week), now playing, upcoming, popular and top rated films. New titles with a trailer are imported with real posters, descriptions, cast, ratings and trailers. They are marked **Trailer only** and never pretend to stream a full film. Attach a licensed video URL in the admin Movies tab to make one streamable. Without a TMDB key this job waits and does nothing; CINOVA never invents movie data.

**Nothing goes live without approval.** Each job stages the films it finds in a waiting queue (`pending_movies` table) instead of adding them to the catalogue. When an administrator signs in, CINOVA opens the dashboard and prompts them to review the waiting films. The admin **Auto updates** tab (`/admin?tab=feeds`) lists each waiting film with its poster, details, licence and whether it has a full film or trailer only. Approve adds it to the live catalogue; Reject removes it from the queue. There are also **Approve all** and **Reject** buttons. Newly found films never appear on the public site until approved.

The last run time, next check, counts and recent additions are saved in the database, so a restart does not repeat a run that already happened. Each run queues up to 8 free films and 12 TMDB titles by default; tune this with the `AUTO_FEED_*` variables above.

What the updates cannot do: copy or stream copyrighted films from sites like cineby.tw. Full films are only added when they are public domain, Creative Commons, or a licensed video URL is attached by an administrator.

Note: the Internet Archive job trusts the licence recorded on each Internet Archive item (`licenseurl`). Most are accurate, but uploads can be mislabelled. If you need strict legal clearance, review newly added titles in the admin Movies tab and remove any you do not want.

CINOVA ships with **18 real films** that are in the public domain or released under Creative Commons licences. Every seeded title has a real, full-length stream from the Internet Archive. No movie information is fabricated.

| Title | Year | Licence |
| --- | --- | --- |
| The General | 1926 | Public domain |
| Nosferatu | 1922 | Public domain (Public Domain Mark 1.0) |
| Metropolis | 1927 | Public domain (Public Domain Mark 1.0) |
| The Gold Rush | 1925 | Public domain (Public Domain Mark 1.0) |
| The Phantom of the Opera | 1925 | Public domain (Public Domain Mark 1.0) |
| Sherlock Jr. | 1924 | Public domain (Public Domain Mark 1.0) |
| His Girl Friday | 1940 | Public domain (CC0 1.0) |
| Detour | 1945 | Public domain |
| D.O.A. | 1950 | Public domain |
| Plan 9 from Outer Space | 1959 | Public domain (CC0 1.0) |
| The Little Shop of Horrors | 1960 | Public domain (Public Domain Mark 1.0) |
| Carnival of Souls | 1962 | Public domain |
| Charade | 1963 | Public domain (Public Domain Mark 1.0) |
| The Last Man on Earth | 1964 | Public domain (CC0 1.0) |
| Night of the Living Dead | 1968 | Public domain |
| Sintel | 2010 | CC BY 3.0 (Blender Foundation) |
| Tears of Steel | 2012 | CC BY 3.0 (Blender Foundation) |
| Sita Sings the Blues | 2008 | CC BY-SA 3.0 (Nina Paley) |

- Metadata, ratings and cast come from Cinemeta and Internet Archive metadata; TMDB IDs are retained where available.
- Posters and backdrops are stored locally in `public/images/seed/` so the catalogue does not depend on third-party image hosts.
- Subtitles for *Night of the Living Dead*, *Carnival of Souls* and *Sita Sings the Blues* are WebVTT files in `public/subtitles/`, generated from the Internet Archive caption tracks.
- Each film's details page shows its licence and source link. Keep those notices when you redistribute the catalogue.
- `npm run seed:refresh` (Python 3 with Pillow and numpy) rebuilds the seed JSON, artwork and subtitles from the upstream sources. It is not needed to run the app.

Only attach video URLs that you are authorised to stream. The admin editor reminds operators of this.

## Admin guide

Open **Admin dashboard** from the profile menu (administrators only), or visit `/admin`.

- **Overview:** library size, streamable count, registered users, watchlist saves, genres, recent films and users.
- **Movies:** search the library, add or edit films, upload poster/backdrop images (JPEG, PNG, WebP or GIF, up to 8 MB), set MP4 or HLS video URLs, add subtitle tracks, choose homepage placement, and delete films.
- **Genres:** add genres, rename a genre (linked films update automatically), and delete genres that no film uses.
- **Users:** promote viewers to administrators or demote them, and delete accounts. You cannot demote or delete yourself.
- **Homepage:** reorder featured hero films (up to six), rename or hide homepage sections, set section sizes, and choose genre collections.
- **Auto updates:** approve or reject films waiting in the queue (individually or all at once), see when the daily jobs last ran and when they run next, and run the Internet Archive or TMDB searches by hand. Shows how many films are waiting, skipped and failed.
- **TMDB:** see connection status, search TMDB, import films and sync existing TMDB-linked films.

## API overview

All responses are JSON. State-changing requests require the `cinova_csrf` cookie value in an `X-CSRF-Token` header. The front-end API helper handles this automatically.

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health check. |
| `GET` | `/api/config` | Public | Brand, TMDB status and demo mode. |
| `GET` | `/api/home` | Public | Hero, homepage sections, genre collections and continue watching. |
| `GET` | `/api/movies` | Public | Search, filter, sort and paginate the catalogue. |
| `GET` | `/api/movies/:slug` | Public | Film details, similar films and viewer state. |
| `GET` | `/api/genres` | Public | Genres with film counts. |
| `GET` | `/api/tv/:category`, `/api/tv/show/:id` | Public | TMDB TV discovery proxy (503 when TMDB is not configured). |
| `POST` | `/api/auth/register`, `/login`, `/logout` | Public | Account and session endpoints. |
| `GET` | `/api/auth/me` | Public | Current user and CSRF token. |
| `PATCH` | `/api/account`, `/api/account/password` | Signed in | Profile and password. |
| `GET` | `/api/me/watchlist`, `/api/me/history` | Signed in | Personal watchlist and watch history (continue watching is also returned by `/api/home`). |
| `POST` | `/api/me/watchlist/toggle` | Signed in | Add or remove a film from the watchlist. |
| `DELETE` | `/api/me/watchlist/:movieId` | Signed in | Remove a film from the watchlist. |
| `POST` | `/api/me/progress` | Signed in | Save playback position and completion state. |
| `DELETE` | `/api/me/history`, `/api/me/history/:movieId` | Signed in | Remove history entries. |
| `GET` | `/api/admin/stats`, `/movies`, `/genres`, `/users`, `/homepage`, `/tmdb/status` | Admin | Dashboard data. |
| `POST` / `PATCH` / `DELETE` | `/api/admin/movies...` | Admin | Film CRUD. |
| `POST` | `/api/admin/upload` | Admin | Artwork upload. |
| `POST` / `PATCH` / `DELETE` | `/api/admin/genres...` | Admin | Genre management. |
| `PATCH` / `DELETE` | `/api/admin/users/:id` | Admin | Role and account management. |
| `PUT` | `/api/admin/homepage` | Admin | Save homepage layout. |
| `GET` | `/api/admin/tmdb/search?q=`, `/api/admin/tmdb/movie/:id` | Admin | TMDB search and details. |
| `POST` | `/api/admin/tmdb/import`, `/api/admin/tmdb/sync` | Admin | Import a TMDB film or sync linked films. |
| `GET` | `/api/admin/feeds/status` | Admin | Automatic update status for the Internet Archive and TMDB jobs, plus the waiting count. |
| `POST` | `/api/admin/feeds/run` | Admin | Run the `archive`, `tmdb` or `all` search job by hand. Found films go to the approval queue. |
| `GET` | `/api/admin/feeds/pending` | Admin | Films waiting for approval. |
| `POST` | `/api/admin/feeds/pending/:id/approve`, `/pending/approve-all` | Admin | Approve one or all waiting films and load them into the catalogue. |
| `DELETE` | `/api/admin/feeds/pending/:id` | Admin | Reject one waiting film. |

## Security notes

- Passwords are hashed with bcrypt (cost 12) and never returned by the API.
- Sessions use a random 256-bit token; only its SHA-256 hash is stored. The cookie is `HttpOnly`, `SameSite=Lax`, and `Secure` on HTTPS requests.
- CSRF uses a readable random cookie paired with the `X-CSRF-Token` header on every `POST`, `PATCH`, `PUT` and `DELETE`.
- Helmet sets a strict Content Security Policy, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and related headers.
- Sign-in is rate-limited to 20 failed attempts per 15 minutes per IP; registration is limited to 10 accounts per hour per IP.
- Uploads are restricted by MIME type and size and stored outside the web root, then served read-only from `/uploads`.
- Admin routes enforce both authentication and the `admin` role on the server; the front-end guard is only a convenience.
- Error responses do not expose stack traces or secrets.

## Deployment

The production server serves the built front end and the API from one process on port 3000. The only stateful directory is `DATA_DIR` (`/app/data` in Docker), which holds the SQLite database and uploaded artwork. **Mount a persistent disk there** or uploaded artwork and accounts will be lost on redeploy.

### Docker

```bash
docker build -t cinova .
docker run -d --name cinova -p 3000:3000 \
  -e NODE_ENV=production \
  -e SEED_DEMO_USERS=false \
  -e VITE_DEMO_ACCOUNTS=false \
  -e APP_URL=https://cinema.example.com \
  -e TMDB_API_KEY=your_key \
  -v cinova-data:/app/data \
  cinova
```

The image runs as a non-root user and includes a health check against `/api/health`.

### Render

`render.yaml` defines a Docker web service with a 1 GB persistent disk mounted at `/app/data` and a health check at `/api/health`. The blueprint sets `SEED_DEMO_USERS=false` and `VITE_DEMO_ACCOUNTS=false`, so no demo accounts exist on the live site. A Starter instance and a persistent disk are paid Render resources.

1. Push this project to a GitHub repository (the `main` branch works by default).
2. In the Render dashboard, choose **New → Blueprint** and select the repository. Render reads `render.yaml` and creates the web service and disk.
3. When prompted for secret values, set:
   - `APP_URL` — your live HTTPS address (for example `https://cinova.onrender.com`, or your custom domain).
   - `TMDB_ACCESS_TOKEN` — your TMDB v4 Read Access Token. You can leave `TMDB_API_KEY` blank. Without a token, the TMDB job stays idle and the Internet Archive job still runs.
4. Click **Apply** / **Deploy**. The health check at `/api/health` must return OK.
5. Open the site and register the first account. Because demo accounts are off, the first registered account becomes the administrator.
6. Log in as the administrator. The approval prompt opens; review the waiting films in **Admin → Auto updates**. The daily Internet Archive and TMDB jobs start by themselves, and the waiting list stays empty until films pass your approval.

Notes: the disk keeps the SQLite database and uploaded artwork, so keep the service at one instance. Adding a disk stops zero-downtime deploys, so expect a short outage during each deploy. If the browser address changes later, update `APP_URL` in the Render dashboard.

### Fly.io, Railway or a VPS

- Build with `npm ci && npm run build`, run `node server/index.js` with `NODE_ENV=production`.
- Attach a volume at `/app/data` (or set `DATA_DIR` to your mounted path).
- Put HTTPS in front of the app and set `APP_URL` to the public HTTPS origin. `trust proxy` is enabled automatically in production.
- Set `CSP_UPGRADE_INSECURE=1` if your proxy terminates TLS and you want the browser to upgrade any stray HTTP subresources.

### Production checklist

- [ ] Set `NODE_ENV=production` and `APP_URL` to your HTTPS domain.
- [ ] Set `SEED_DEMO_USERS=false` and build with `VITE_DEMO_ACCOUNTS=false`.
- [ ] Register the first administrator (or create one, then remove demo users).
- [ ] Mount a persistent disk at `DATA_DIR` and back up `cinova.db` and `uploads/`.
- [ ] Add `TMDB_API_KEY` or `TMDB_ACCESS_TOKEN` if you want TMDB import and TV discovery.
- [ ] Only add video URLs you are licensed to distribute.
- [ ] Serve over HTTPS so session cookies are marked `Secure`.
- [ ] Run one application instance per SQLite database file. For horizontal scaling, move to a managed database and object storage.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run the API with watch mode and Vite dev server together. |
| `npm run build` | Build the production front end into `dist/`. |
| `npm start` | Start the Express server (serves `dist/` when present). |
| `npm run typecheck` | TypeScript check with `tsc --noEmit`. |
| `npm run seed:refresh` | Rebuild seed metadata, artwork and subtitles (Python 3 + Pillow + numpy). |

## Known limitations

- SQLite is ideal for a single instance; it is not shared across multiple servers.
- TMDB live calls and the daily TMDB job require your own key. The TMDB job stays idle until a key is added; the Internet Archive job works without any key.
- Automatic updates only find candidate films and queue them. They do not add films to the live catalogue without an administrator's approval, and they do not edit or remove films you changed by hand.
- TV Shows is a TMDB discovery experience. Series playback is not part of the film catalogue.
- HLS streams must be served with CORS headers that allow your CINOVA origin. Direct MP4 streams do not require CORS for playback.
- YouTube trailer embeds can show YouTube's own sign-in or bot check in some browsers or headless environments; this is controlled by YouTube, not CINOVA.
- There is no payment or subscription system; the brief did not ask for one.
