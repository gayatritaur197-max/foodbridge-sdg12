# FoodBridge — Surplus Food Rescue Platform (UN SDG 12)

> Connecting restaurants, bakeries, corporate cafeterias, and organic markets with verified NGOs, shelters, and volunteer riders to rescue edible surplus food before it becomes landfill waste.

![UN SDG 12](https://img.shields.io/badge/UN%20SDG-12%20Responsible%20Consumption-bf8b2e?style=flat-square)
![Node.js](https://img.shields.io/badge/Backend-Node.js%20%2B%20SQLite-1b4332?style=flat-square)
![Zero Dependencies](https://img.shields.io/badge/Runtime%20Dependencies-0%20External-2d6a4f?style=flat-square)
![License: MIT](https://img.shields.io/badge/License-MIT-c9641b?style=flat-square)

**Author:** Gayatri Taur  
**Repository:** https://github.com/gayatritaur197-max/foodbridge-sdg12

---

## Problem & SDG Alignment

FoodBridge addresses **United Nations Sustainable Development Goal 12 — Responsible Consumption and Production (Target 12.3)**: *halving per-capita global food waste at the retail and consumer levels by 2030.*

Urban food businesses discard large volumes of freshly prepared, safe surplus food daily simply because they lack a fast, trusted coordination channel with nearby NGOs, night shelters, and community kitchens. FoodBridge solves this gap with real-time listings, instant claim reservation, pickup verification codes, volunteer dispatch, and automated CO₂e & water-footprint impact accounting.

---

## Key Features

- **Live Surplus Marketplace** — Browse active donations filtered by category, neighborhood, dietary tag (`Vegetarian`, `Vegan`, `Halal`, `Gluten-Free`, `Nut-Free`), search keyword, and expiry urgency (`< 4 hrs`).
- **60-Second Donor Listing & Live Impact Estimator** — Donors post batches with allergens, dietary tags, and pickup instructions while seeing estimated meals provided, CO₂e avoided, and water saved update live.
- **Role-Based Authentication & Security** — Supports `Donor`, `NGO / Recipient`, `Volunteer`, and `Admin` roles with `scrypt` salted password hashing, `HttpOnly` cookie sessions (and Bearer token support), prepared SQLite statements, and server-side validation.
- **End-to-End Rescue Workflow & Pickup Codes** — Atomic claiming reserves a batch immediately and generates a unique verification code (e.g., `FB-K4M9`). Volunteer riders accept open transport tasks and advance status (`available → claimed → picked_up → completed`).
- **Role-Aware Operations Dashboard** — Tailored dashboards for donors, NGOs, and volunteers showing active pickups, pending tasks, status actions, and personal environmental savings.
- **Real-Time SDG 12 Impact Analytics & CSV Export** — Live SQLite aggregations powering category breakdown bars, 4-week momentum chart, ecological equivalents (car km offset, trees/month, showers saved, methane diverted), leaderboards, activity feed, and one-click CSV download.
- **Food Safety Guidelines & SDG 12 Guide** — Built-in handling standards for temperature control, allergen disclosure, packaging, and impact methodology.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | HTML5, CSS3 (Responsive Custom Design System), Modular Vanilla JavaScript (SPA) |
| **Backend** | Node.js v22.5+ / v24 (`node:http`, `node:crypto`, `node:sqlite`, `node:fs`) |
| **Database** | SQLite (via built-in `node:sqlite` `DatabaseSync`, WAL mode, foreign keys) |
| **Security** | `crypto.scryptSync` + per-user salt, `timingSafeEqual`, HttpOnly `SameSite=Lax` sessions, RBAC, XSS escaping, CSV formula neutralization |
| **Testing & Docs** | In-process smoke test suite (`npm test`), headless Chrome CDP screenshot & PDF pipeline |

Zero external `npm` runtime dependencies are required — it runs instantly on any machine with Node.js 22.5+!

---

## Quick Start

```bash
# 1. Verify Node.js version (22.5+ or 24+)
node -v

# 2. Start the application (auto-creates & seeds data/foodbridge.db on first launch)
npm start

# 3. Open in your browser
# http://127.0.0.1:3000
```

### Useful Scripts

| Command | Description |
| --- | --- |
| `npm start` | Start the FoodBridge server on `http://127.0.0.1:3000` |
| `npm run dev` | Start with auto-restart (`node --watch`) |
| `npm run seed` | Seed database if empty |
| `npm run reset-db` | Reset and re-seed fresh demo data |
| `npm test` | Run 10 end-to-end API, RBAC, workflow, impact & CSV tests |

---

## Demo Accounts

All seeded demo accounts use the password **`Demo@123`**:

| Role | Organization | Email |
| --- | --- | --- |
| Donor | GreenBite Artisan Bakery | `donor@foodbridge.org` |
| Recipient (NGO) | Hope Community Kitchen | `ngo@foodbridge.org` |
| Volunteer Rider | FoodBridge Rescue Rider | `volunteer@foodbridge.org` |
| Admin | FoodBridge Operations | `admin@foodbridge.org` |

---

## Screenshots

| Home Overview | Surplus Marketplace |
| --- | --- |
| ![Home](docs/screenshots/01-home.png) | ![Marketplace](docs/screenshots/02-marketplace.png) |

| Listing Claim Modal | Post Surplus Form & Live CO₂e Estimator |
| --- | --- |
| ![Listing Detail](docs/screenshots/04-listing-detail.png) | ![Post Surplus](docs/screenshots/06-post-surplus.png) |

| Donor Operations Dashboard | NGO Pickup Dashboard |
| --- | --- |
| ![Donor Dashboard](docs/screenshots/07-dashboard-donor.png) | ![NGO Dashboard](docs/screenshots/05-dashboard-ngo.png) |

| SDG 12 Impact Analytics | Food Safety & SDG 12 Guidelines |
| --- | --- |
| ![Impact Analytics](docs/screenshots/08-impact-analytics.png) | ![Guidelines](docs/screenshots/09-guidelines.png) |

---

## REST API Overview

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server health check |
| `POST` | `/api/auth/register` | Public | Create new donor / NGO / volunteer account |
| `POST` | `/api/auth/login` | Public | Authenticate and create session |
| `POST` | `/api/auth/logout` | Auth | Destroy current session |
| `GET` | `/api/auth/me` | Auth | Retrieve current authenticated user |
| `GET` | `/api/listings` | Public | Query surplus listings with filters & sorting |
| `GET` | `/api/listings/:id` | Public/Auth | Listing detail (pickup code visible to authorized parties) |
| `POST` | `/api/listings` | Donor/Admin | Create a new surplus food listing |
| `DELETE` | `/api/listings/:id` | Owner/Admin | Remove an unclaimed listing |
| `POST` | `/api/listings/:id/claim` | NGO/Admin | Atomically reserve a batch and issue pickup code |
| `POST` | `/api/claims/:id/assign` | Volunteer/Admin | Volunteer accepts transport task |
| `POST` | `/api/claims/:id/pickup` | Authorized | Mark batch picked up (`in_transit`) |
| `POST` | `/api/claims/:id/complete` | Authorized | Confirm delivery (`completed`) and update impact stats |
| `POST` | `/api/claims/:id/cancel` | NGO/Donor/Admin | Release reservation back to `available` |
| `GET` | `/api/dashboard` | Auth | Role-specific dashboard listings, claims, tasks & stats |
| `GET` | `/api/impact` | Public | Live SDG 12 analytics, trends, equivalents & leaderboards |
| `GET` | `/api/export/rescues.csv` | Public | Download completed rescues report (CSV) |

---

## Project Structure

```text
foodbridge-sdg12/
├── server.js                      # HTTP server entry point
├── package.json                   # Project metadata & npm scripts
├── src/
│   ├── db.js                      # SQLite schema, indexes & demo seed data
│   ├── auth.js                    # scrypt hashing, sessions & pickup code generator
│   ├── validation.js              # Input validation & CO2e/water impact formulas
│   ├── routes.js                  # REST API router, CSV export & static server
│   └── seed.js                    # Standalone seed/reset CLI
├── public/
│   ├── index.html                 # App shell & navigation
│   ├── css/styles.css             # Responsive sustainability design system
│   └── js/
│       ├── api.js                 # Fetch API client wrapper
│       ├── views.js               # HTML template renderers & category SVGs
│       └── app.js                 # SPA router, modals, filters & state management
├── scripts/
│   ├── smoke-test.js              # In-process end-to-end API test suite
│   ├── capture-screenshots.mjs    # Automated headless Chrome screenshot capture
│   └── build-pdf.ps1              # Regenerate submission PDF from HTML report
├── docs/
│   ├── submission_report.html     # Print-ready A4 assignment report source
│   └── screenshots/               # Captured live application screenshots
├── SDG_foodBridge_ gayatri_taur.pdf  # Final project submission PDF
├── LICENSE                        # MIT License
└── README.md
```

---

## Future Scope

1. **Interactive Maps & Route Optimization** — Integrate Leaflet/OpenStreetMap geofencing and multi-stop volunteer pickup routing.
2. **Real-Time Alerts (SMS / WhatsApp / Push)** — Notify nearby NGOs instantaneously when urgent (`< 2h`) hot-meal batches are posted.
3. **AI Surplus Prediction & Spoilage Check** — Help kitchens forecast recurring surplus and screen food photo freshness.
4. **Progressive Web App (PWA) & Native Mobile** — Offline-first mobile scanner for QR pickup verification codes.
5. **Multilingual Accessibility & Corporate ESG Certificates** — Localized Indian/global languages and automated monthly tax/ESG impact PDF certificates.

---

## License

Released under the [MIT License](LICENSE).
