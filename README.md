# PulseCRM — CRM Platform MVP

A security-first CRM web application for managing **leads, companies, contacts, sales opportunities (INR), activities, follow-up tasks, reports, and append-only audit logs**.

Built with **Next.js 16 (App Router)**, **TypeScript (strict mode)**, **PostgreSQL 16**, **Prisma 6**, **Tailwind CSS v4**, **Radix / shadcn UI**, **Auth.js v5**, **Zod**, **Recharts**, **Vitest**, and **Playwright**.

---

## Roles & Permissions

| Action | Super Admin | Sales Manager | Sales Executive | Viewer |
|---|---|---|---|---|
| Manage users & roles | Yes | No | No | No |
| View audit logs | Yes | No | No | No |
| View records | All | All | Own/assigned | All |
| Create & edit records | All | All | Own/assigned | No |
| Delete records (soft delete) | Yes | Yes | No | No |
| Assign leads & tasks | Any active user | Any active user | Self only | No |
| Convert leads | All | All | Own | No |
| View reports | All | All | Own | All |

---

## Security Highlights

- **Passwords:** Argon2id (`@node-rs/argon2`, `memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`), 12–128 char policy, common-password rejection, generic login errors, constant-time dummy hash verification on unknown emails.
- **Rate Limiting:** PostgreSQL-backed `rate_limit_buckets` table (5 failures / 15 min per email+IP, 20 failures / 15 min per IP).
- **Sessions & Revocation:** Auth.js v5 Credentials backed by opaque DB-stored SHA-256 session tokens + `users.session_version`. `HttpOnly`, `SameSite=Lax`, `Secure` (`__Host-` prefix on HTTPS) cookies with fixed max + idle expiry. Logout, password change, role change, and account disable revoke active sessions **immediately**.
- **Access Control:** Deny-by-default server checks on every page, API route, search, duplicate check, conversion reuse, dashboard count, and report. Never trusts client `roleId`, `ownerId`, `createdById`, `deletedAt`, or `convertedAt`. Transaction-scoped advisory lock guarantees at least one active Super Admin always remains.
- **Non-Leaking Duplicates:** Accessible duplicate email/phone matches return safe links; inaccessible matches return only boolean flags with zero identifying metadata.
- **Headers & Safety:** Per-request nonce CSP (no `unsafe-eval` in production), HSTS (on HTTPS prod), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, strict CSRF `Origin` verification, Zod `.strict()` validation, no raw HTML rendering, no unsafe raw SQL, `Cache-Control: private, no-store` on authenticated responses.
- **Audit Logs:** Append-only `audit_logs` enforced at the PostgreSQL level via `BEFORE UPDATE OR DELETE` trigger (`audit_logs_immutable_trigger`).

---

## Prerequisites

- **Node.js** `>= 20.11.0` (tested on Node `26.15.1` LTS)
- **PostgreSQL 16** (either via `docker-compose.yml` or native install)

---

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in strong local values:
   ```bash
   cp .env.example .env
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```
   Paste the generated output into `AUTH_SECRET`.

3. **Start PostgreSQL (Docker Compose):**
   ```bash
   docker compose up -d postgres
   ```
   *(Local `docker-compose.yml` binds strictly to `127.0.0.1:5432`.)*

4. **Run migrations & generate Prisma client:**
   ```bash
   npx prisma generate
   npx prisma migrate deploy
   ```

5. **Seed roles, permissions, pipeline stages (and optional dev demo users):**
   ```bash
   npm run db:seed
   ```
   *(Demo users are only created when `SEED_DEMO_USERS="true"` AND `NODE_ENV !== "production"`.)*

6. **Optional — Seed benchmark dataset (10,000 leads, 2,000 deals, 50,000 activities):**
   ```bash
   npm run db:seed:perf
   ```

7. **Start development server (or production build):**
   ```bash
   npm run dev
   # or production build:
   npm run build
   npm run start
   ```
   *(Note: `package.json` uses `--webpack` for full compatibility with Windows OneDrive paths where Turbopack junction creation is restricted.)*

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string (`postgresql://user:pass@host:5432/db?schema=public`). |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` / `POSTGRES_PORT` | Docker | Used by `docker-compose.yml`. |
| `APP_URL` | Yes | Canonical public origin (e.g., `https://crm.example.com`). Used for CSRF `Origin` validation and secure cookie policy. |
| `AUTH_SECRET` | Yes | Random secret (`>= 32` chars) used by Auth.js. |
| `SESSION_MAX_AGE_SECONDS` | No | Max session lifetime in seconds (default `604800` = 7 days). |
| `SESSION_IDLE_TIMEOUT_SECONDS` | No | Idle session timeout in seconds (default `86400` = 24 hours). |
| `COOKIE_SECURE` | No | Auto-enabled in production/HTTPS. Set `"false"` **only** for local HTTP testing on `localhost`/`127.0.0.1`. |
| `TRUST_PROXY` | No | Set `"true"` only behind a trusted reverse proxy setting `X-Forwarded-For` / `X-Real-IP`. |
| `LOG_LEVEL` | No | `debug` \| `info` \| `warn` \| `error` (default `info` in prod). |
| `APP_TIMEZONE` | No | Default `Asia/Kolkata` (all DB timestamps stored as UTC `timestamptz`, displayed in `DD/MM/YYYY` & IST). |
| `SEED_DEMO_USERS` | Dev only | Set `"true"` only in local dev to create the 5 demo users. Never enable in production. |
| `DEMO_USER_PASSWORD` | Dev only | Initial password (`>= 12` chars) for seeded dev demo users. |

---

## Demo Logins (Development Only)

When seeded locally with `SEED_DEMO_USERS="true"`, the following accounts are created using the value of `DEMO_USER_PASSWORD` in your local `.env`:

| Role | Email |
|---|---|
| Super Admin | `admin@crm.local` |
| Sales Manager | `manager@crm.local` |
| Sales Executive 1 | `exec1@crm.local` |
| Sales Executive 2 | `exec2@crm.local` |
| Viewer | `viewer@crm.local` |

> **Never enable `SEED_DEMO_USERS` in production.** In production, provision the first Super Admin with a unique password and keep `must_change_password = true` until changed.

---

## Testing & Verification Commands

```bash
npm run lint           # ESLint (0 errors / 0 warnings)
npm run typecheck      # TypeScript strict check
npm test               # Vitest unit + real PostgreSQL integration tests
npm run audit:high     # npm audit --audit-level=high
npm run build          # Production build
npm run test:e2e       # Playwright desktop (1440x900) & mobile (360x740) + axe-core WCAG 2.1 AA
```

---

## Production Deployment

1. Terminate **HTTPS** at a trusted reverse proxy (e.g., Nginx, Caddy, cloud load balancer) and forward `X-Forwarded-Proto` / `X-Forwarded-For` (`TRUST_PROXY="true"`).
2. Set `NODE_ENV="production"`, `APP_URL="https://your-crm-domain"`, `COOKIE_SECURE="true"`, `SEED_DEMO_USERS="false"`, and a strong unique `AUTH_SECRET` in your secrets manager.
3. Run database migrations before starting the new release:
   ```bash
   npx prisma migrate deploy
   ```
4. Build and start the app:
   ```bash
   npm run build
   npm run start
   ```
5. Probe `/api/health` for readiness checks.

---

## PostgreSQL Backups & Restore

- **Daily automated backup (compressed custom format):**
  ```bash
  pg_dump -Fc -U crm_user -h 127.0.0.1 -d crm_mvp -f "crm_backup_$(date +%Y%m%d_%H%M).dump"
  ```
- **Verify backup integrity:**
  ```bash
  pg_restore --list crm_backup_YYYYMMDD_HHMM.dump > /dev/null
  ```
- **Restore to a target database:**
  ```bash
  pg_restore --clean --if-exists --no-owner -U crm_user -h 127.0.0.1 -d crm_mvp crm_backup_YYYYMMDD_HHMM.dump
  ```
- Store encrypted off-site backups with retention aligned to your business policy and run periodic restore drills.

---

## Performance Benchmark (10k Leads / 2k Deals / 50k Activities)

Measured on a local **production build** (`next build --webpack && next start`) against PostgreSQL 16 seeded with **500 companies, 1,000 contacts, 10,000 leads, 2,000 deals, 50,000 activities, and 1,000 tasks** (run via `tests/e2e/phase5-perf.spec.ts` on desktop Chromium):

### Page LCP (target: `< 2,500 ms`)

| Route | Measured LCP | Status |
|---|---|---|
| `/dashboard` | **144 ms** | Pass |
| `/leads` | **424 ms** | Pass |
| `/pipeline` | **488 ms** | Pass |
| `/reports` | **248 ms** | Pass |
| `/deals/[id]` | **124 ms** | Pass |

### API Latency — 20 requests after 2 warm-ups (target: `p95 < 500 ms`)

| Endpoint | p50 | p95 | max | Status |
|---|---|---|---|---|
| `GET /api/dashboard` | 21 ms | **26 ms** | 27 ms | Pass |
| `GET /api/leads?page=1` | 29 ms | **51 ms** | 52 ms | Pass |
| `GET /api/leads?q=Sharma&page=1` | 16 ms | **18 ms** | 18 ms | Pass |
| `GET /api/pipeline` | 31 ms | **38 ms** | 38 ms | Pass |
| `GET /api/reports` | 15 ms | **19 ms** | 20 ms | Pass |
| `GET /api/search?q=Apex` | 15 ms | **18 ms** | 21 ms | Pass |
| `GET /api/activities?dealId=...&page=1` | 13 ms | **15 ms** | 19 ms | Pass |
| `GET /api/tasks?bucket=pending&page=1` | 16 ms | **18 ms** | 22 ms | Pass |
| `GET /api/admin/audit-logs?page=1` | 12 ms | **13 ms** | 14 ms | Pass |

*(Measured on loopback `127.0.0.1` without artificial network throttling; remote cloud deployments should add TLS/WAN RTT.)*

---

## Explicitly Out of Scope (Later)

CSV import, scheduled reminder jobs/emails, custom pipeline stages and lead sources, saved filter views, and report export (CSV/PDF).
