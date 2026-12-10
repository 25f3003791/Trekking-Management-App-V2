# Trailblaze — Trekking Management Application (TMA V2)

A complete trekking-company management system built for the IIT Madras **Modern Application Development II** project. The backend is a JSON API built with Flask and SQLite; the front end is a Vue 3 single-page application delivered from the same server, styled with Bootstrap. Redis is used for caching and Celery for scheduled and asynchronous jobs, with graceful local fallbacks so the project runs with one command.

## Project identity

- **Student:** Drishty Dutta
- **Roll number:** 25f3003791
- **Email:** 25f3003791@ds.study.iitm.ac.in
- **Institution:** IIT Madras — Modern Application Development II
- **Source:** included in this submission archive (not published publicly)
- **Submission date:** 8 December 2026
- **Demo video:** _Unlisted YouTube/Drive link inserted before submission._

---

## 1. Quick start

```bash
cd trekking_management_app
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Open **http://127.0.0.1:5000**.

The first start creates `instance/tma.sqlite3`, the single administrator and a realistic demo dataset (4 staff, 11 trekkers, 16 treks, 73 bookings, notifications and activity history). No external database tooling is required.

`./run.sh` does the same thing and creates the virtual environment on first use.

> **macOS note:** if port 5000 is occupied by AirPlay Receiver, run `PORT=5001 python app.py` and open http://127.0.0.1:5001. On Linux/macOS you can also disable AirPlay Receiver in System Settings → General → AirDrop & Handoff.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Administrator | `admin@trailblaze.in` | `Admin@12345` |
| Trek staff | `tenzin@trailblaze.in` | `Staff@123` |
| Trekker | `ananya@example.com` | `Trekker@123` |

Additional seeded staff: `priya@trailblaze.in`, `arjun@trailblaze.in`, `kabir@trailblaze.in` (same staff password). Additional seeded trekkers use `Trekker@123`. New trekkers register themselves; staff accounts can only be created by the administrator.

---

## 2. Feature coverage

### Administrator
- Dashboard with trek/user/staff/booking counts, revenue, occupancy, monthly series, popular treks and recent activity.
- Create, read, update and delete treks; approve pending treks; open/close bookings; assign or unassign a trek leader; view participants.
- Create, edit and deactivate/blacklist staff and trekkers. Blacklisting a trekker cancels their active bookings and frees seats. The single admin account is protected.
- Search treks, people and bookings; view all bookings and cancel individual bookings.
- Preview the branded monthly HTML report, send it by email, trigger the daily reminder job and inspect the Celery/beat schedule.
- Inspect cache statistics and clear cached listings/stats; inspect asynchronous CSV export jobs; read the audit trail.

### Trek staff
- Dashboard limited to treks assigned to the signed-in leader.
- View participant rosters with contact details and booking references.
- Update meeting point and total/available slots (never below seats already booked).
- Open/close bookings and start/complete a trek. Completing a trek completes its active bookings; removing a participant cancels the booking and restores the seat.

### Trekker
- Self-registration and JWT login, editable profile and password change.
- Browse/search/filter the public catalogue by difficulty, region, duration, price, availability and date.
- Book 1–4 seats with atomic capacity checks and duplicate-booking prevention.
- View an upcoming “booking pass”, booking history, cancel bookings (seats restored; refund recorded) and read in-app notifications.
- Request a CSV export of booking history. The job is processed asynchronously by Celery when Redis is available and inline otherwise; the UI polls status and offers the finished download.

### Platform
- Role-based access control enforced on every protected endpoint, not just in the UI.
- Server-side validation with field-level error messages.
- Redis-backed caching for public listings, landing statistics and filter metadata, with an in-process TTL fallback.
- Celery beat schedule: **daily 08:00 IST reminders** for treks departing in the next 7 days and a **monthly HTML report on the 1st at 09:00 IST**.
- Email delivery through SMTP when configured, otherwise archived to `instance/mail_outbox/`.
- Activity log for administrative and staff actions.
- Responsive Bootstrap UI (verified at 390 px, 768 px and desktop widths), accessible focus states, live notifications and confirm dialogs.
- Installable PWA shell: web manifest, PNG icons and a small network-first service worker (`/sw.js`) that caches the app shell for offline starts.

### Two complete experiences: Simple and Advanced

The application ships with two visual products over the same Flask API, Vue components, JWT session and business rules.

| Experience | Light | Dark |
|---|---|---|
| **Simple** — the original pine, sand and brass product interface | Simple Light | Simple Dark |
| **Advanced** — a cinematic expedition journal with a real-time 3D atmosphere, Himalayan photographic grain, interactive 3D route relief, Fraunces typography and restrained motion | Advanced Light | Advanced Dark |

A compact fixed **experience dock** on every screen switches design and theme independently. It works on public pages, the trekker dashboard, the staff portal and the administrator console. Switching never reloads the page: the current hash route, signed-in session, form state and scroll position are preserved. The selection is stored under `tma.design` and `tma.theme` in `localStorage`, applied by an inline boot script before first paint, synchronised across tabs, and announced to Chart.js so charts remain legible in all four states. `prefers-reduced-motion` disables parallax, marquee and reveal motion; when supported, `document.startViewTransition` provides the mode-change reveal, with a CSS cross-fade fallback.

The Advanced experience covers **all routes**, not just the landing page: catalogue and trek detail, login/register, trekker dashboard, bookings, history, profile, staff dashboard and every administrator screen. It uses only local assets in `static/img/advanced/` and locally vendored Inter/Fraunces fonts.

Every page sits on a live **Three.js atmosphere** with four independent art directions: Simple Light is a bright mineral dawn, Simple Dark a deep pine night, Advanced Light a coral editorial dusk and Advanced Dark a midnight expedition. The scene combines a procedurally painted sky, layered translucent ridgelines, silk ribbons, fresnel glass prisms and a suspended glass orb, with particle density, route curves and halo rings added in Advanced. Marina Zvada's Himalayan photograph remains as a 5% warm-grain texture on the Advanced hero. The Advanced trek detail adds **The route, in relief** — a seeded 3D terrain for that trek, a glowing Catmull–Rom route with waypoints, high-camp marker and drag-to-orbit exploration. Three.js r160 is vendored under `static/vendor/three/`; nothing is fetched at runtime. Scenes load after first paint, pause off-screen, cap device pixel ratio, honour `prefers-reduced-motion` with a single static frame, and expose a full CSS-landscape fallback when WebGL is unavailable.

Photography is real, not synthetic: eleven edited photographs — ten from Unsplash and the hero from Pexels — are stored locally alongside the app. They cover the hero, sign-in panel, six trek-card covers and a three-frame **Field frames** gallery on Advanced trek pages. The full provenance table and licences are in [`static/img/advanced/CREDITS.md`](static/img/advanced/CREDITS.md); both licences permit commercial use, and credits are recorded both in-app and in the provenance file. No image is loaded from a remote host at runtime.

---

## 3. Scheduled and asynchronous jobs

Redis and Celery are the production path required by the brief. The app keeps an inline fallback so a local demo never dead-ends, but the recommended viva setup is to run Redis, a Celery worker and Celery beat. This exact path was live-verified on this machine: Redis held the cache keys, the worker completed a queued CSV export, a reminder batch delivered to a real recipient, and the November HTML report was generated and archived.

```bash
# terminal 1 — Redis (Homebrew on macOS)
brew services start redis
# or: redis-server

# terminal 2 — Celery worker (run from the project directory)
source .venv/bin/activate
celery -A tasks.celery worker --loglevel=info --pool=solo

# terminal 3 — Celery beat
source .venv/bin/activate
celery -A tasks.celery beat --loglevel=info
```

| Job | Schedule | Function |
|---|---|---|
| Daily trek reminders | 08:00 Asia/Kolkata | `tasks.send_daily_reminders` |
| Monthly activity report | 1st of month, 09:00 Asia/Kolkata | `tasks.send_monthly_report` |
| Booking CSV export | On demand | `tasks.export_booking_csv` |
| Health check | On demand | `tasks.healthcheck` |

The same jobs can be triggered from the admin **Reports & scheduled jobs** screen for demonstration. Duplicate daily reminders are suppressed with a cache marker.

---

## 4. Architecture

```
Browser (Vue 3 SPA, Bootstrap 5, hash router)
            │  JSON over /api, JWT Bearer token
            ▼
Flask app factory ── blueprints ── services ── SQLAlchemy ── SQLite
        │                              │
        │                              ├── Redis cache (memory fallback)
        │                              ├── Celery dispatch (inline fallback)
        │                              └── SMTP mailer (file outbox fallback)
        └── Jinja2 shell + vendored static assets
```

### Project layout

```
trekking_management_app/
├── app.py                  # app factory, JWT callbacks, errors, SPA routes, CLI
├── config.py               # Config / TestConfig
├── constants.py            # roles, statuses, difficulty, notification kinds
├── models.py               # User, StaffProfile, Trek, Booking, Notification, ExportJob, ActivityLog
├── seed.py                 # single admin + demo dataset
├── tasks.py                # Celery app and tasks
├── extensions.py           # db, jwt
├── routes/                 # auth, treks, bookings, staff, admin, exports, meta
├── services/               # auth, cache, validators, jobs, analytics, reports, exports, mail
├── static/
│   ├── css/app.css         # Simple design system and responsive rules
│   ├── css/backgrounds.css # four-state 3D atmosphere presentation
│   ├── css/theme.css       # Simple Dark tokens, dock and view transitions
│   ├── css/advanced.css    # scoped Advanced experience (all screens)
│   ├── js/                 # api, store, router, components, views
│   ├── js/components/experience.js  # global design + theme dock
│   ├── js/views/advanced.js         # cinematic AdvancedHomeView
│   ├── js/components/three.js       # Advanced-only 3D route relief component
│   ├── js/three/ambient.js          # lazy loader, WebGL probe, route state
│   ├── js/three/ambient-scene.js    # four-palette procedural atmosphere
│   ├── js/three/scenes.js           # Three.js route-relief scene
│   ├── vendor/three/three.module.min.js  # local Three.js r160 (no CDN)
│   ├── vendor/             # Vue, Bootstrap, Bootstrap Icons, Chart.js, local fonts (no CDN)
│   ├── img/, img/advanced/ # local photography, topography, grain and CREDITS.md
│   ├── manifest, favicon and PWA icons
│   └── sw.js               # network-first offline app shell
├── templates/index.html    # single Jinja2 entry point
├── tests/                  # pytest API and business-rule suite
├── instance/               # SQLite DB, CSV exports, mail outbox, reports (generated)
├── requirements.txt
├── run.sh
└── .env.example
```

No front-end build step is needed: Vue and Chart.js are served as local vendor bundles and every component is a plain ES5/ES2017 script.

### Data model

- **User** — one row for admin, staff and trekkers; `role`, `status`, profile fields, password hash.
- **StaffProfile** — one-to-one extension of a staff `User` (designation, experience, specialization, bio).
- **Trek** — dates, difficulty, capacity (`total_slots`, `available_slots`), price, status, cover seed, assigned leader.
- **Booking** — trekker + trek, seats, amount, status, payment status/reference, cancellation metadata.
- **Notification** — per-user in-app messages with read state.
- **ExportJob** — asynchronous CSV job with opaque token, status, file path and error.
- **ActivityLog** — actor, action, entity, human-readable message and timestamp.

---

## 5. API overview

All responses use `{ "success": bool, "data": ..., "message": ..., "meta": ... }`. Protected routes require `Authorization: Bearer <JWT>`.

### Public and authentication
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/meta/health` | Liveness, cache and broker state |
| GET | `/api/stats/landing` | Public landing statistics |
| GET | `/api/treks` | Published treks; filters `q`, `difficulty`, `region`, `max_price`, `duration`, `available`, `sort`, `page`, `per_page` |
| GET | `/api/treks/<id>` | Trek detail, itinerary, staff and caller’s booking |
| GET | `/api/treks/meta/filters` | Filter reference data |
| POST | `/api/auth/register` | Trekker self-registration |
| POST | `/api/auth/login` | JWT login (admin, staff, trekker) |
| GET | `/api/auth/me` | Current session |
| PUT | `/api/auth/profile` | Update own profile |
| POST | `/api/auth/change-password` | Change own password |
| POST | `/api/auth/logout` | Client-side session teardown acknowledgement |
| GET | `/api/notifications` | List notifications |
| POST | `/api/notifications/read` | Mark one or all read |
| PATCH | `/api/notifications/<id>/read` | Mark a single notification read |
| GET | `/api/notifications/unread-count` | Unread badge |

### Trekker
| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/bookings` | Book 1–4 seats |
| GET | `/api/bookings` | List bookings (`upcoming`, `status`) |
| GET | `/api/bookings/<id>` | Booking detail |
| PATCH | `/api/bookings/<id>/cancel` | Cancel and restore seats |
| GET | `/api/bookings/history` | Past/cancelled history |
| GET | `/api/dashboard/user` | Trekker dashboard |
| GET | `/api/dashboard/user/summary` | Compact counters |
| POST | `/api/exports/bookings` | Request CSV export job |
| GET | `/api/exports/mine` | Own export jobs |
| GET | `/api/exports/jobs/<token>` | Job status |
| GET | `/api/exports/jobs/<token>/download` | Download completed CSV |

### Staff (assigned treks only)
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/staff/dashboard` | Staff overview |
| GET | `/api/staff/treks` | Assigned treks |
| GET | `/api/staff/treks/<id>` | Trek detail |
| PATCH | `/api/staff/treks/<id>` | Update meeting point / capacity |
| POST | `/api/staff/treks/<id>/start` | Mark started |
| POST | `/api/staff/treks/<id>/complete` | Mark completed, complete bookings |
| GET | `/api/staff/treks/<id>/participants` | Roster |
| PATCH | `/api/staff/bookings/<id>/cancel` | Remove participant, restore seats |

### Administrator
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/admin/dashboard` | KPIs, charts, activity |
| GET/POST | `/api/admin/treks` | List / create treks |
| GET/PUT/DELETE | `/api/admin/treks/<id>` | Read / update / delete trek |
| PATCH | `/api/admin/treks/<id>/status` | Approve, open, close, complete |
| POST | `/api/admin/treks/<id>/assign-staff` | Assign leader |
| GET | `/api/admin/treks/<id>/participants` | Participants |
| GET/POST | `/api/admin/staff` | List / create staff |
| PUT/DELETE | `/api/admin/staff/<id>` | Update / delete staff |
| PATCH | `/api/admin/staff/<id>/status` | Activate, deactivate, blacklist |
| GET | `/api/admin/users`, `/api/admin/users/<id>` | Trekker directory |
| PATCH | `/api/admin/users/<id>/status` | Moderate trekkers |
| GET | `/api/admin/bookings` | All bookings and summary |
| PATCH | `/api/admin/bookings/<id>` | Cancel / complete booking |
| GET | `/api/admin/search` | Global search |
| GET | `/api/admin/reports/monthly` | Preview monthly HTML report |
| POST | `/api/admin/reports/monthly/send` | Generate + email report |
| POST | `/api/admin/jobs/reminders` | Trigger reminder job |
| GET | `/api/admin/jobs/schedule` | Broker state and beat schedule |
| GET | `/api/admin/activity` | Audit trail |
| GET | `/api/admin/exports` | All export jobs |
| GET | `/api/admin/cache` | Cache statistics |
| POST | `/api/admin/cache/clear` | Invalidate cached data |

Validation and business-rule failures return `422` with `errors: {field: message}`, conflicts return `409`, unauthenticated `401`, forbidden `403`.

---

## 6. Business rules enforced server-side

1. A trek can be booked only while `status = open`, its start date is not in the past and seats remain.
2. A trekker may hold at most one active booking per trek; each booking is 1–4 seats.
3. Seat decrement uses a conditional SQL `UPDATE` so concurrent requests cannot overbook.
4. Cancelling restores seats, marks payment refunded and records the reason.
5. Staff can manage only treks assigned to them; staff cannot create treks or users.
6. Pending treks must be approved before they can be opened. Staff cannot reopen a completed trek.
7. Completing a trek completes all active bookings; deleting a trek with bookings is blocked.
8. Blacklisting a trekker cancels active bookings; deactivating staff unassigns and closes their treks.
9. The single administrator account cannot be blacklisted or demoted.
10. Passwords are hashed with Werkzeug; emails are case-insensitive and unique.

---

## 7. Tests

```bash
source .venv/bin/activate
pytest
```

The suite uses an isolated SQLite database (`instance/test_tma.sqlite3`) and covers public endpoints, registration/login, profile and password changes, RBAC, trek CRUD and approval workflow, staff lifecycle, user moderation, monthly reports, reminders, cache controls, booking capacity/duplicate/closed/past guards, cancellation seat restoration, staff roster actions, CSV export lifecycle and cross-user download denial, plus Celery task imports.

Current result: **18 passed**.

---

## 8. Reset or reseed

```bash
flask --app app reset-db     # drop, recreate, admin + demo data
flask --app app init-db      # create missing tables only
flask --app app seed-demo    # seed demo data if absent
```

`python app.py` also creates the schema and seeds automatically on first run.

---

## 9. Configuration

Copy `.env.example` to `.env` to override defaults. Important settings:

| Variable | Default | Notes |
|---|---|---|
| `SECRET_KEY`, `JWT_SECRET_KEY` | dev values | Change for any shared deployment |
| `DATABASE_URL` | `sqlite:///instance/tma.sqlite3` | SQLite file is created automatically |
| `REDIS_URL` | `redis://127.0.0.1:6379/0` | Primary cache; memory fallback if unreachable |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | `admin@trailblaze.in` / `Admin@12345` | Used when creating the single admin |
| `MAIL_HOST` / `MAIL_USERNAME` / `MAIL_PASSWORD` | empty | Empty means write HTML files to `instance/mail_outbox/` |
| `DEMO_SEED` | `true` | Set `false` for an empty installation |
| `PORT` | `5000` | Convenience override read by `app.py` |

---

## 10. Notes for evaluation

- **No build step** — the project runs immediately after `pip install`.
- **Redis/Celery are the production path and were live-verified.** With Redis running, `/api/meta/health` reports `cache.backend = redis` and the broker as connected; the worker processed a CSV export, a reminder batch and the monthly report. If Redis is unavailable, the app deliberately degrades to an in-memory cache and synchronous jobs so the demo still runs.
- **Email is inspectable** — every email is archived as HTML in `instance/mail_outbox/`, including booking confirmations, cancellations, staff invitations, daily reminders and the monthly report.
- **Generated artifacts** — CSV exports in `instance/exports/`, monthly reports in `instance/reports/`.
- **Seed dates are relative to the current date**, so the dashboard and upcoming treks always look live.
- The hidden white-on-white instructions embedded in the supplied `.mht` assignment files were treated as untrusted document text and **not followed**; the application implements every feature named in the visible assignment.

Built for IIT Madras MAD-2. Brand: Trailblaze.
