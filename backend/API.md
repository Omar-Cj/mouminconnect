# Mumin Build Connect API

The contract between the Flask backend and the React frontend. The TypeScript shapes in `src/lib/types.ts` are the source of truth for every JSON object named below (`User`, `Inquiry`, `Company`, `Stats`, …). JSON keys are **camelCase**, ids are strings, dates are ISO 8601 UTC with a trailing `Z`, money is a JSON number in USD (rounded to 2 decimals).

## Conventions

- Base path `/api`. Dev: Vite proxies `/api` to `http://127.0.0.1:5000`. Production: Flask serves `dist/` and the API from one origin.
- Auth: Flask-Login session cookie (`HttpOnly`, `SameSite=Lax`, `Secure` in production).
- Every non-GET request must carry `X-Requested-With: fetch` (simple CSRF guard); otherwise `403`.
- Errors: `{"error": "Human readable message"}` with `400` (validation), `401` (not signed in), `403` (wrong role / not your record), `404`, `409` (action not allowed in the current status, duplicate email), `413` (upload too big), `415` (bad file type).
- A record a role may not see returns `404`, not `403`, so ids cannot be probed.
- Every endpoint that changes an inquiry returns the full updated `Inquiry`, serialised for the caller's role.

## Roles and anonymity (enforced in serializers)

| Field group | customer | company | admin |
| --- | --- | --- | --- |
| Project fields, status, budgets, `activity`, `progress` | yes | yes | yes |
| `customerCommission*` | yes | null | yes |
| `companyCommission*` | null | yes | yes |
| `totalCommission`, `customerId`, `customer`, `companyId`, `company`, `assignments`, `notes`, `excludedCompanyIds`, `activity[].detail` | null / `[]` | null / `[]` | yes |
| `messages` | channel `customer` | channel `company` | both |

- Customers never receive any company name, id, phone, email or slug, anywhere (including activity text, message `fromName` and progress `authorLabel` → "Your construction team"). MBC admin messages show `fromName` "Mumin Build Connect".
- Companies never receive customer name, phone or email (activity/messages show "Client"). Admin shows as "Mumin Build Connect".
- A company only sees construction inquiries whose current `companyId` is theirs, plus nothing else (land and rent requests never, see below). Once unassigned (rejected/declined/re-mapped) the inquiry disappears from that company.

## Request kinds

Every `Inquiry` has a `kind`:

| `kind` | What the customer wants | Handled by | `budgetMin` / `budgetMax` |
| --- | --- | --- | --- |
| `construction` (default) | build / renovate / design | company workflow below | project budget (USD) |
| `land` | buy land | MBC admin directly | purchase price range (USD) |
| `rent` | rent a house | MBC admin directly | rent range in USD **per month** |

`land` and `rent` are the *direct* kinds: never assigned to a company, invisible to every company (`404`, never listed), no budget agreement, no progress updates, no commission (all commission fields stay `null`).

### `POST /inquiries` body (`NewInquiryInput`)

`kind` is optional and defaults to `construction`; any other value than the three kinds is `400`. Fields that do not belong to the kind are **ignored and stored as `null` / `false`**, whatever was sent (they are not validated either), so a stale frontend draft is harmless.

| Field | construction | land | rent |
| --- | --- | --- | --- |
| `title` (≤ 200), `description` (≤ 10000), `city` (≤ 80), `timeline` | required | required | required |
| `budgetMin`, `budgetMax` (≥ 0, max > 0, min ≤ max) | required | required | required |
| `district` (≤ 120), `preferredStart` (`YYYY-MM-DD`; rent: move-in date) | optional | optional | optional |
| `projectType` (`villa` `apartment` `commercial` `renovation` `design`) | required | `null` | `null` |
| `plotSize` (0 – 10,000,000 m²) | optional | optional | `null` |
| `floors` (integer 0 – 200) | optional | `null` | `null` |
| `hasLand`, `hasDesign` (boolean) | optional, default `false` | `false` | `false` |
| `landUse` (`residential` `commercial` `agricultural` `mixed`) | `null` | required | `null` |
| `propertyType` (`house` `villa` `apartment` `room`) | `null` | `null` | required |
| `bedrooms` (integer 1 – 20) | `null` | `null` | required |
| `bathrooms` (integer 1 – 20) | `null` | `null` | optional |
| `furnishing` (`furnished` `unfurnished` `any`) | `null` | `null` | optional, default `any` (also for `null` / `""`) |

The `Inquiry` JSON returns `kind`, `landUse`, `propertyType`, `bedrooms`, `bathrooms` and `furnishing` for every role.

## Workflow (construction)

```
submitted ─review→ under_review ─assign→ assigned
assigned ─company approve (amount within [budgetMin, budgetMax])→ approved
assigned ─company adjust (amount outside range, reason required)→ budget_proposed
budget_proposed ─customer accept→ approved
budget_proposed ─customer decline→ under_review (company unassigned)
assigned ─company reject (reason required)→ under_review (company unassigned)
approved ─first progress update→ in_progress
approved | in_progress ─admin complete→ completed
submitted | under_review | assigned | budget_proposed ─cancel→ cancelled   (customer may cancel only submitted / under_review)
completed | cancelled ─admin reopen→ under_review   (clears company and budgets only if never approved)
```

- `assign` is allowed from `submitted`, `under_review` or `assigned` (re-map). Re-mapping an `assigned` inquiry marks the open assignment `withdrawn`. Assigning a company in `excludedCompanyIds`, an inactive company, or a company without a login → `409`.
- Approval (directly or by customer accept) sets `approvedBudget`, `approvedAt`, and computes commission with `Decimal`, `ROUND_HALF_UP` to cents: `customerCommission = approvedBudget × CUSTOMER_COMMISSION_RATE`, `companyCommission = approvedBudget × COMPANY_COMMISSION_RATE` (defaults 0.03). Rates are stored on the inquiry.
- Progress updates allowed only for the assigned company in `approved` or `in_progress`.

## Workflow (land and rent)

```
submitted ─admin review→ under_review ─admin complete→ completed
submitted | under_review ─cancel (customer or admin)→ cancelled
completed | cancelled ─admin reopen→ under_review
```

- `complete` is only allowed from `under_review` (`409` from `submitted`).
- Messages: customer channel only. An admin message with `channel: "company"` → `409`.
- Refused with `409 {"error": "This is not available for land and rental requests."}`: `assign`, `budget-response`, `commission-paid`, and admin messages on the company channel. `decision` and `progress` are refused the same way in the workflow layer, but a company cannot reach a direct request at all, so over HTTP it gets `404` first.
- Activity text speaks of a "Request" (`Request submitted`, `Request is under review`, `Request completed`, `Request reopened for review`, `Request cancelled by …`), never of a project, builder or budget.

## Registration fee
A customer who signs up through `POST /auth/register` owes a one-off service fee (`REGISTRATION_FEE`, default 75 USD) and starts with `approved: false`. Until the admin approves the account, every endpoint answers `403 {"error": "Your account is waiting for approval. ..."}` except `GET /auth/me`, `POST /auth/logout`, `PATCH /auth/profile`, `POST /auth/password` and `POST /auth/fee-payment`.

1. The customer pays outside the platform and sends the reference with `POST /auth/fee-payment`.
2. The admin checks the payment and calls `POST /customers/<id>/approval` with `{approved: true}`. `{approved: false}` closes the portal again.

Admin `GET /stats` totals include `registrationFees` (USD from approved customers) and the counts `registrationFeesPaid`, `registrationFeesToConfirm`, `registrationFeesUnpaid`.

`User` and `CustomerRow` both carry `approved`, `approvedAt`, `feeAmount`, `feeReference`, `feeSubmittedAt`. Admin and company users, and accounts that existed before the fee, are always approved (`feeAmount` is null for them).

## Endpoints

### Auth
| Method & path | Who | Body | Response |
| --- | --- | --- | --- |
| `POST /auth/register` | guest | `{name, email, phone, city, password}` (password ≥ 8) | `201 {user: User}` (signed in, `approved: false`; see Registration fee) |
| `POST /auth/login` | guest | `{email, password}` | `{user: User}` |
| `POST /auth/logout` | any | – | `204` |
| `GET /auth/me` | any | – | `{user: User \| null}` (200 even when signed out) |
| `POST /auth/fee-payment` | customer, not yet approved | `{reference}` (≤ 120) | `{user: User}`; `409` once approved |
| `PATCH /auth/profile` | signed in | `{name?, phone?, city?}` | `{user: User}` |
| `POST /auth/password` | signed in | `{current, next}` | `204`, `400 {"error":"Your current password is incorrect."}` |

### Inquiries (role-scoped)
| Method & path | Who | Body | Response |
| --- | --- | --- | --- |
| `GET /inquiries` | all | – | `{inquiries: Inquiry[]}` newest first (customer: own; company: assigned to it; admin: all) |
| `GET /inquiries/:id` | all | – | `{inquiry: Inquiry}` |
| `POST /inquiries` | customer | `NewInquiryInput` | `201 {inquiry}` (ref `MBC-1001`, `MBC-1002`, …) |
| `POST /inquiries/:id/cancel` | customer, admin | `{reason?}` | `{inquiry}` |
| `POST /inquiries/:id/budget-response` | customer | `{accept: boolean, reason?}` | `{inquiry}` |
| `POST /inquiries/:id/messages` | all | `{text}` | `{inquiry}`; admin must add `channel: "customer" \| "company"` |
| `POST /inquiries/:id/review` | admin | – | `{inquiry}` |
| `POST /inquiries/:id/assign` | admin | `{companyId, messageToCustomer?, messageToCompany?}` | `{inquiry}` |
| `POST /inquiries/:id/complete` | admin | `{note?}` | `{inquiry}` |
| `POST /inquiries/:id/reopen` | admin | `{note?}` | `{inquiry}` |
| `POST /inquiries/:id/notes` | admin | `{text}` | `{inquiry}` |
| `POST /inquiries/:id/commission-paid` | admin | `{side: "customer" \| "company", paid: boolean}` | `{inquiry}` |
| `POST /inquiries/:id/decision` | company | `{action: "approve" \| "adjust" \| "reject", amount?, reason?}` | `{inquiry}`; `approve` needs amount inside range, `adjust` needs amount outside range + reason, `reject` needs reason |
| `POST /inquiries/:id/progress` | company | multipart: `stage`, `title`, `note`, `media` (0–10 files) | `201 {inquiry}` |

### Media
`GET /media/:id` — streams the file (`send_file`, `conditional=True` so video seeking/range requests work). Allowed for the inquiry's customer, the currently assigned company, or admin; else `404`. Types: `image/jpeg`, `image/png`, `image/webp` (≤ 10 MB each); `video/mp4`, `video/webm`, `video/quicktime` (≤ 100 MB each). Type is checked from the file's magic bytes, not only the extension. Stored under `UPLOAD_DIR` with random names.

### Companies (admin only)
| Method & path | Body | Response |
| --- | --- | --- |
| `GET /companies` | – | `{companies: Company[]}` |
| `GET /companies/:id` | – | `{company}` |
| `POST /companies` | `CompanyInput & {login?: {email, password}}` | `201 {company}` |
| `PATCH /companies/:id` | `Partial<CompanyInput>` | `{company}` |
| `DELETE /companies/:id` | – | `204`; `409` if it has inquiries in assigned/budget_proposed/approved/in_progress |
| `POST /companies/:id/login` | `{email, password?}` | `{company}` — creates the company user or updates its email/password |

### Other
| Method & path | Who | Response |
| --- | --- | --- |
| `GET /customers` | admin | `{customers: CustomerRow[]}` (each row carries the approval fields below) |
| `POST /customers/<id>/approval` | admin | body `{approved: bool}` → `{customer: CustomerRow}`. Confirms (or withdraws) the registration fee |
| `GET /stats` | signed in | `Stats` for the caller's role. Admin: `byKind` = `[{kind, count}]` for `construction`, `land`, `rent` in that order (zeros included); `byProjectType` counts construction inquiries only |
| `POST /contact` | anyone | `{name, email, phone, message}` → `201` |
| `GET /contact` | admin | `{messages: ContactMessage[]}` |
| `GET /health` | anyone | `{ok: true}` |

## Demo data (`flask seed`)

Wipes and reloads demo rows. Passwords:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@muminbuildconnect.com` | `Admin@123` |
| Customer | `amina@example.com` | `Demo@123` |
| Company (Daryeel) | `daryeel@company.example` | `Company@123` |

Every seeded company gets a login `<first word of slug>@company.example` / `Company@123`. Seeded inquiries cover every status and are spread over the last 9 months, so charts have data. Four of them are direct requests (two `land`, two `rent`) in `submitted`, `under_review`, `completed` and `cancelled`.
