# Mumin Build Connect

**Your trusted bridge to a better home.** Mumin Build Connect (MBC) is the intermediary between people who want to build and verified construction companies in Somaliland. A customer submits an inquiry; the MBC admin maps it to a construction company; the company approves, adjusts or rejects the budget; once a budget is agreed the company posts progress photos and videos the customer can follow. Companies stay anonymous to customers throughout, and MBC takes 3% commission from each side on the approved budget.

The design and reasoning behind the current version are in [plan.md](plan.md). The API contract is in [backend/API.md](backend/API.md).

## Stack

- **Frontend:** React 19 + TypeScript 6 + Vite 8, React Router 8, Tailwind CSS 4 (navy `#0f2b5b`, gold `#c9a227`, Montserrat + Inter), lucide-react, Recharts
- **Backend:** Python 3.12, Flask, Flask-SQLAlchemy, Flask-Migrate, Flask-Login, PyMySQL, pytest
- **Database:** MySQL 8 (`mumin_build_connect`, utf8mb4)

## Run it locally

Requirements: Node 20.19+ or 22.12+ (`.nvmrc` pins 22), Python 3.12, MySQL 8.

```bash
# 1. Backend (first time: see backend/README.md for venv, .env and database creation)
cd backend
source .venv/bin/activate
flask db upgrade
flask seed               # loads demo data (wipes existing rows)
flask run --debug        # http://127.0.0.1:5000

# 2. Frontend, in a second terminal
npm install
npm run dev              # http://localhost:5173 — /api is proxied to Flask
```

Checks: `npm run lint`, `npm run build`, and `backend/.venv/bin/pytest` (uses the `mumin_build_connect_test` database).

## Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@muminbuildconnect.com` | `Admin@123` |
| Customer | `amina@example.com` (also yusuf, hodan, faisal, sahra `@example.com`) | `Demo@123` |
| Company | `daryeel@company.example` (every company: `<first word of name>@company.example`) | `Company@123` |


## How it works

**Inquiry workflow:** Submitted → Under review → Builder reviewing (mapped to a company) → Budget agreed → In progress → Completed. If the company proposes an amount outside the customer's range, the customer must accept or decline it. A rejection or a decline sends the inquiry back to the admin to map to another company, and that company is excluded.

**Commission:** set when the budget is approved: customer fee = 3% and company fee = 3% of the approved budget. The admin sets the rates, the land commission, the fixed rent service fee and the registration fee under **Admin > Commission & fees** (the values in `backend/.env` are only the starting defaults). The rate used is stored on each inquiry. The admin marks each side as paid.

**Anonymity:** enforced by the API, not just the UI. Customers never receive any company identity, and companies never receive customer contact details. Customer and company each message only the MBC admin.

| Area | Path | What it does |
| --- | --- | --- |
| Public site | `/` | Home, How it works, Services, About, Contact. No company listings. |
| Customer | `/app` | Dashboard, inquiry wizard, budget offer accept/decline, fee, progress gallery, messages with MBC, profile |
| Company | `/company` | Dashboard, mapped inquiries, approve / adjust / reject, progress updates with images and videos, messages with MBC |
| Admin | `/admin` | Dashboard with charts, inquiries, map to company, commission tracking, both message threads, notes, companies (incl. their logins), customers |

## Project layout

```
backend/            Flask API (app/, migrations/, tests/) — see backend/README.md
src/
  components/
    dashboard/      KPI cards and Recharts charts
    inquiry/        Progress feed/composer, project details
    layout/ sections/ ui/ brand/
  lib/              types (API shapes), api client, constants, formatting, hooks, useStats
  store/            StoreProvider (API-backed state and actions), toasts
  pages/            public/, auth/, customer/, company/, admin/
```

## Deploying

Netlify only hosts static files, so it cannot run the Flask API. Recommended setup: one server (Render, Railway or a VPS) with MySQL. Run `npm run build`, then `gunicorn -w 3 -b 0.0.0.0:8000 wsgi:app` from `backend/`. Flask serves the API and the built site from one origin, which keeps the login cookie and uploads simple. Store `backend/uploads/` on persistent disk.

**Railway:** the root `Dockerfile` builds the site and runs gunicorn. `.railway/railway.ts` (Railway Infrastructure as Code; `railway config plan` / `railway config apply`) runs `flask db upgrade` before each deploy, health-checks `/api/health` and mounts the uploads volume at `/data`. The app service needs `DATABASE_URL` (`mysql+pymysql://…?charset=utf8mb4`, built from the MySQL service's variables), `SECRET_KEY`, and `UPLOAD_DIR` pointing into a mounted volume. Create the first admin with `flask create-admin` (reads `ADMIN_EMAIL` / `ADMIN_PASSWORD` or prompts); it does not touch other data, unlike `flask seed`.

TypeScript is pinned to `~6.0.3` because `typescript-eslint` supports `<6.1` and the tsconfig needs ≥5.8. Don't add `--legacy-peer-deps`.
