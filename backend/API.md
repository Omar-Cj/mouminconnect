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
- A company only sees inquiries whose current `companyId` is theirs, plus nothing else. Once unassigned (rejected/declined/re-mapped) the inquiry disappears from that company.

## Workflow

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

## Endpoints

### Auth
| Method & path | Who | Body | Response |
| --- | --- | --- | --- |
| `POST /auth/register` | guest | `{name, email, phone, city, password}` (password ≥ 8) | `201 {user: User}` (signed in) |
| `POST /auth/login` | guest | `{email, password}` | `{user: User}` |
| `POST /auth/logout` | any | – | `204` |
| `GET /auth/me` | any | – | `{user: User \| null}` (200 even when signed out) |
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
| `GET /customers` | admin | `{customers: CustomerRow[]}` |
| `GET /stats` | signed in | `Stats` for the caller's role |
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

Every seeded company gets a login `<first word of slug>@company.example` / `Company@123`. Seeded inquiries cover every status and are spread over the last 9 months, so charts have data.
