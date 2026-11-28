# Mumin Build Connect API (Flask)

The API contract is in [API.md](API.md). Python 3.12 + MySQL 8.

## Setup

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env          # then fill in SECRET_KEY and the MySQL password
```

The databases must exist (utf8mb4):

```sql
CREATE DATABASE mumin_build_connect CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE mumin_build_connect_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

## Database and demo data

```bash
source .venv/bin/activate
flask db upgrade              # apply migrations (schema changes: flask db migrate -m "..." then upgrade)
flask seed                    # wipe all rows and load the demo data
```

Demo logins: `admin@muminbuildconnect.com` / `Admin@123`, `amina@example.com` / `Demo@123`
(also yusuf, hodan, faisal, sahra @example.com), `daryeel@company.example` / `Company@123`
(every company: `<first word of slug>@company.example` / `Company@123`).

## Run

```bash
flask run --debug             # http://127.0.0.1:5000; Vite proxies /api here
```

Without `--debug` the session cookie is marked `Secure` (set `COOKIE_SECURE=0` to override
when serving plain HTTP on a non-localhost host).

Production (serves `../dist` as well as the API):

```bash
npm run build                 # from the repo root
gunicorn -w 3 -b 0.0.0.0:8000 wsgi:app --timeout 120
```

Uploads go to `UPLOAD_DIR` (default `backend/uploads/`, git-ignored). Requests are capped at 200 MB.

## Tests

```bash
.venv/bin/pytest              # uses TEST_DATABASE_URL; tables are rebuilt per run, rows wiped per test
```
