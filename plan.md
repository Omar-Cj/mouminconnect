# Mumin Build Connect — Backend, anonymous companies, company portal, commission, dashboard refresh

## Context

The site today is a client-only MVP: React 19 + Vite + Tailwind, with every user, company and inquiry kept in the browser's `localStorage` through `src/store/StoreProvider.tsx`. There are two roles (customer, admin), companies are listed publicly, and the customer sees the matched company's name and phone number.

The business model is changing to a true brokerage:

- Data moves to a real **Python Flask** backend.
- **Companies are anonymous.** Only the admin sees them. Customers never learn which company is handling their project.
- The admin **maps** each inquiry to a company. The company logs in, sees its mapped inquiries, and **approves, rejects, or adjusts the budget**.
- MBC earns **3% from the customer and 3% from the company**, both calculated on the approved budget.
- After approval the company **posts progress updates (status, photos, videos)** that the customer can follow.
- Dashboards get **modern cards and real charts**.

## Decisions already confirmed

| Topic | Decision |
| --- | --- |
| Company identity | Never shown to the customer, at any stage |
| Budget | Customer still gives a range; company answers with **one amount** |
| Adjusted budget | Goes back to the customer, who must accept or decline |
| Company logins | Created by the admin when adding a company; no public sign-up |
| Progress updates | Company posts status + images/videos after approval; customer sees them |
| Database | **MySQL** (local server on `localhost:33061`, user `root`) |

## Assumptions to confirm

1. **Company does not see the customer's identity either** (name, phone, email). It sees project details only; the admin is the go-between on both sides. This stops the two sides bypassing MBC.
2. **The old "Meeting" and "Agreement" stages are removed.** A face-to-face meeting would reveal the company. They are replaced by the approval flow below.
3. **Hosting:** Netlify cannot run Flask. Recommended: one server (Render, Railway or a VPS) running Flask behind gunicorn, which also serves the built React site. This keeps login cookies and video uploads simple. Netlify would be retired, or kept only if uploads go straight to the API domain.
4. **Commission payment tracking:** the system calculates the amounts and lets the admin tick each side as "paid". No online payment.

## 1. New inquiry workflow

```
submitted → under_review → assigned ──approve (amount inside range)──→ approved → in_progress → completed
                 ▲             │
                 │             ├─adjust (amount outside range)→ budget_proposed ─customer accepts→ approved
                 │             │                                       │
                 └─────────────┴──── company rejects ──────────────────┴─ customer declines
(any open stage → cancelled)
```

- **assigned**: admin mapped a company; customer sees "A builder is reviewing your project".
- **approve**: company enters an amount within the customer's range → approved immediately.
- **adjust**: company enters an amount outside the range plus a reason → customer accepts or declines.
- **reject / decline**: inquiry returns to `under_review` with no company, so the admin can map another. The history of who rejected is kept so the admin does not map the same company again.
- **in_progress**: set automatically when the company posts its first progress update.
- **completed**: set by the admin.

## 2. Commission

Calculated on the server at the moment the inquiry becomes `approved`, and stored on the inquiry (so later rate changes do not rewrite history):

- `customer_commission = approved_budget × 3%`
- `company_commission = approved_budget × 3%`
- MBC total = 6% of the approved budget

Example: approved budget $80,000 → customer pays $2,400, company pays $2,400, MBC earns $4,800.

Rates live in backend config (`CUSTOMER_COMMISSION_RATE`, `COMPANY_COMMISSION_RATE`, default `0.03`). Money is stored as `Numeric(12,2)` and computed with `Decimal`. Who sees what: customer sees only their fee, company sees only its fee, admin sees both plus paid/unpaid.

## 3. Backend (new `backend/` folder)

**Stack:** Flask (app factory + blueprints), Flask-SQLAlchemy, Flask-Migrate, Flask-Login (httpOnly session cookie), Werkzeug password hashing, python-dotenv, pytest. No Django-style extras.

**Database: MySQL**

- Driver: **PyMySQL** (pure Python, so there is nothing to compile). Connection string: `mysql+pymysql://root:<password>@localhost:33061/mumin_build_connect?charset=utf8mb4`.
- Database `mumin_build_connect`, created once with `CREATE DATABASE mumin_build_connect CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`. utf8mb4 keeps Somali text and emoji in messages safe.
- Tables are created and changed only through Flask-Migrate (`flask db upgrade`), never by hand.
- Engine options `pool_pre_ping=True` and `pool_recycle=280`, so dropped MySQL connections are reconnected instead of causing errors.
- Use `String(n)` with explicit lengths and `Text` for long fields; money as `Numeric(12,2)` (MySQL `DECIMAL`); timestamps stored in UTC.
- **Credentials stay out of git.** The real password goes only in `backend/.env` as `DATABASE_URL`; `.env` is added to `.gitignore` (it is not there today); `backend/.env.example` holds the same line with a `<password>` placeholder.
- Tests use a separate database, `mumin_build_connect_test`, on the same server, rebuilt at the start of each test run.

```
backend/
  app/__init__.py        create_app, config, error handlers
  app/models.py          tables below
  app/serializers.py     role-aware JSON output (anonymity is enforced here)
  app/workflow.py        allowed status transitions + commission calculation
  app/auth.py            login / register / logout / me / profile / password
  app/inquiries.py       customer, admin and company inquiry endpoints
  app/companies.py       admin-only company CRUD + company login creation
  app/progress.py        progress updates + media upload/serving
  app/stats.py           dashboard numbers per role
  app/seed.py            `flask seed` (ports the demo data from src/lib/seed.ts)
  tests/
  requirements.txt, .env.example
```

**Tables**

- `users` — name, email, phone, city, role (`customer` | `admin` | `company`), password_hash, `company_id` (company users only)
- `companies` — the existing fields from `Company` in `src/lib/types.ts`
- `inquiries` — existing project fields, `budget_min/max`, `status`, `company_id`, `proposed_budget`, `approved_budget`, `customer_commission`, `company_commission`, the two rates, `customer_commission_paid_at`, `company_commission_paid_at`
- `assignments` — inquiry, company, outcome (pending / approved / adjusted / rejected / declined), amount, reason, timestamps
- `activities` — neutral `text` (safe for everyone) plus `admin_detail` (company names etc., admin only)
- `messages` — with a `channel`: `customer` (customer ↔ admin) or `company` (company ↔ admin). Customer and company never message each other directly.
- `notes` (admin internal), `contact_messages`
- `progress_updates` — inquiry, stage, title, note, created_at; `progress_media` — update, kind (image / video), file path, mime, size

**Endpoints (all under `/api`)**

| Area | Endpoints |
| --- | --- |
| Auth | `POST auth/register` (customers only), `POST auth/login`, `POST auth/logout`, `GET auth/me`, `PATCH auth/profile`, `POST auth/password` |
| Customer | `GET/POST inquiries`, `GET inquiries/:id`, `POST inquiries/:id/cancel`, `POST inquiries/:id/budget-response` (accept / decline), `POST inquiries/:id/messages` |
| Admin | `GET inquiries` (all), `POST inquiries/:id/review`, `POST inquiries/:id/assign`, `POST inquiries/:id/complete`, `POST inquiries/:id/reopen`, `POST inquiries/:id/notes`, `POST inquiries/:id/commission-paid`, company CRUD, `POST companies/:id/login`, `GET customers` |
| Company | `GET inquiries` (only those mapped to it), `POST inquiries/:id/decision` (approve / adjust / reject + amount + reason), `POST inquiries/:id/progress` (multipart), `POST inquiries/:id/messages` |
| Shared | `GET inquiries/:id/progress`, `GET media/:id`, `GET stats`, `POST contact` |

**Anonymity is enforced on the server, not just hidden in the UI:**

- There is no public companies endpoint at all.
- The customer serializer never includes `company_id`, company name, assignment history or `admin_detail`.
- The company serializer never includes customer name, phone or email.
- Progress updates reach the customer labelled "Your construction team".
- `GET media/:id` checks that the requester is the inquiry's customer, its assigned company, or an admin.

**Uploads:** saved to `UPLOAD_DIR` on disk with random filenames; allowed types jpg / png / webp and mp4 / webm / mov; limits 10 MB per image, 100 MB per video (`MAX_CONTENT_LENGTH`); videos served with range support so they can be scrubbed.

## 4. Frontend changes

**Data layer** — keep the `useStore()` shape so pages change as little as possible:

- New `src/lib/api.ts`: small `fetch` wrapper (`credentials: 'include'`, JSON, error handling). No new library.
- Rewrite `src/store/StoreProvider.tsx`: load the signed-in user from `auth/me`, fetch role-scoped data, and turn each action (`createInquiry`, `matchCompany` → `assignCompany`, …) into an API call that updates state from the response. Actions become async; add loading and error states.
- Delete `src/lib/seed.ts`, `src/lib/storage.ts`, the client hashing in `src/lib/auth.ts` (keep `passwordStrength`), the "Reset demo data" button in `src/pages/admin/AdminShell.tsx`, and `ensureSeeded()` in `src/main.tsx`.
- Update `src/lib/types.ts` and `src/lib/constants.ts` (new `company` role, new statuses, labels and customer hints, new inquiry fields, `ProgressUpdate`).
- `vite.config.ts`: dev proxy `/api` → `http://localhost:5000`.

**Remove companies from the public site**

- Delete routes `companies` and `companies/:slug` in `src/App.tsx`, and the pages `src/pages/public/Companies.tsx`, `src/pages/public/CompanyDetail.tsx`.
- Remove `src/components/sections/FeaturedCompanies.tsx` from `src/pages/public/Home.tsx`.
- Remove company links and wording from `Navbar.tsx`, `Footer.tsx`, `Hero.tsx`, `CtaBand.tsx`, and the "preferred company" step in `src/pages/customer/NewInquiry.tsx`.
- `src/pages/customer/InquiryDetail.tsx` and `src/components/ui/InquiryCard.tsx`: replace the matched-company card with a neutral status card.

**Customer area**

- Inquiry detail: budget offer card (accept / decline) when status is `budget_proposed`; approved budget and "MBC service fee (3%)" once approved; **Progress** timeline with photo gallery and video player.

**Admin area**

- `src/pages/admin/InquiryDetail.tsx`: reuse the existing match modal as "Map to company" (hide companies that already rejected this inquiry); show the company's decision, assignment history, commission card (customer 3%, company 3%, total, paid toggles), two message threads (customer / company), progress feed. Remove the meeting and agreement modals.
- `src/pages/admin/CompanyForm.tsx`: add login email and password for the company user.
- `src/pages/admin/Inquiries.tsx`, `Companies.tsx`: new statuses, commission column.

**Company portal (new, `/company`)**

- `src/pages/company/CompanyShell.tsx` (reuses `DashboardLayout`), `Dashboard.tsx`, `Inquiries.tsx`, `InquiryDetail.tsx`.
- Inquiry detail: project details without customer identity; Approve / Adjust budget / Reject actions; its own commission amount; progress composer (stage, title, note, multiple image/video upload with previews).
- Add `company` to `RequireAuth` in `src/components/RequireAuth.tsx` and `homeFor` in `src/lib/routes.ts`.

## 5. Dashboard UI refresh

- Add **Recharts** as the chart library, styled with the brand tokens in `src/index.css` (navy / gold).
- Redesign `StatCard` in `src/components/ui/Misc.tsx`: large number, change versus last month, small sparkline, softer shadow and rounded icon chip. Used on all three dashboards.
- **Admin** (`src/pages/admin/Dashboard.tsx`): KPI row (inquiries, awaiting action, approved value, commission earned, commission outstanding); area chart of inquiries per month; bar chart of commission per month split customer / company; donut by project type; the pipeline bars become a proper funnel chart. Keep "Needs attention" and "Latest activity".
- **Company**: KPIs (awaiting my decision, active projects, approved value, commission due to MBC) and a status chart.
- **Customer** (`src/pages/customer/Dashboard.tsx`): same new cards, no charts needed.
- Numbers come from `GET /api/stats` so they are calculated once on the server.

## 6. Order of work

1. Backend skeleton, models, migrations, seed, auth — with tests.
2. Inquiry workflow, assignment, commission calculation, role-aware serializers — with tests.
3. Frontend data layer swap (API client + StoreProvider), login/register against the API.
4. Remove public company pages; anonymise customer screens.
5. Admin mapping + commission UI; company portal.
6. Progress updates with media upload and customer view.
7. Dashboard redesign and charts.
8. Deployment setup, README update.

## 7. How to verify

- **Backend tests (`pytest`)**: commission maths (e.g. $80,000 → $2,400 + $2,400); every allowed and forbidden status transition; a customer's inquiry JSON contains no company data; a company's JSON contains no customer contact data; a company cannot read an inquiry mapped to another company; media access rules; upload type and size limits.
- **Frontend**: `npm run lint` and `npm run build` pass.
- **Database**: `flask db upgrade` then `flask seed` against MySQL on port 33061; confirm the tables and demo rows exist (`SHOW TABLES;` in `mumin_build_connect`).
- **End-to-end in the browser** (`flask run` + `npm run dev`), using three accounts:
  1. Public site shows no companies; `/companies` returns the 404 page.
  2. Customer submits an inquiry with a $50k–$100k range.
  3. Admin maps it to a company; customer sees "builder reviewing", no company name anywhere (also check the Network tab responses).
  4. Company adjusts to $110,000; customer accepts; all three screens show the right commission ($3,300 each side, $6,600 for admin).
  5. Repeat with a reject → inquiry returns to the admin for re-mapping.
  6. Company posts an update with a photo and a video; customer sees and plays them.
  7. Admin dashboard cards and charts reflect the new totals.
