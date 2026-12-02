# Influencia — Event & Training Management Platform

Next.js (App Router) · TypeScript · Tailwind · Supabase · Vercel.
**Deploying? Start with `DEPLOYMENT.md`** (Vercel + Supabase, env vars, go-live checklist). Read `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `SECURITY_PLAN.md`, `DEVELOPMENT_ROADMAP.md`, `IMPLEMENTATION_STATUS.md`.

## Setup
```bash
npm install
cp .env.example .env.local   # fill in Supabase values; never commit
npm run dev
```

## Scripts
`npm run lint` · `npm run typecheck` · `npm test` · `npm run build`

## Database
SQL migrations live in `supabase/migrations` (apply in order, via Supabase CLI `supabase db push` or the SQL editor on a **non-production** project first). Existing projects must apply new migrations before deploying features that use them; `npm run db:bundle` includes all migrations for a new project.
`supabase/tests/db_smoke.sql` verifies registration, capacity, duplicate prevention and RLS on a scratch database.

## Rules
No secrets in Git. Production deploys and destructive DB changes need explicit human approval.

## Payments
Methods and fees are configured per edition in `payment_settings` (admin UI arrives in Phase 5); until then insert/update rows by SQL.
UPI/bank/venue need no gateway. Razorpay appears only when `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` are set (use **test** keys in development).
Razorpay webhook URL: `<NEXT_PUBLIC_SITE_URL>/api/webhooks/razorpay` (events: `payment.captured`, `order.paid`).
`supabase/tests/payments_smoke.sql` exercises the payment state machine on a scratch database.

## Admin dashboard (`/admin`)
Sign-in uses Supabase Auth (email + password). Admin access = an active row in `admin_users`.
**Create the first super admin** (once, on a non-production project first):
1. Supabase dashboard → Authentication → Users → *Add user* (tick *Auto confirm*), copy the user's UUID.
2. In the SQL editor:
```sql
insert into admin_users (auth_user_id, role_code, display_name)
values ('<USER-UUID>', 'super_admin', 'Your Name');
```
Further admins are created from **Administrators** in the dashboard (super admin only). Exports are CSV (UTF-8 with BOM; opens in Excel).
Admins with content-management access can configure the public registration form under **Content → Reserve Your Seat**. Participant registrations can be status-managed, removed from/restored to the active list (soft removal preserves payment and audit history), and edited from their detail pages. Only closed, unfeatured draft editions with no registrations or linked content can be permanently deleted from **Editions**.

## Email, attendance & certificates (Phase 7)
- **Email** uses the Google Gmail API. Enable Gmail API in a Google Cloud project, create OAuth credentials with the `https://www.googleapis.com/auth/gmail.send` scope, and configure a server-side refresh token. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, and `EMAIL_FROM` on the server; the from address must belong to the authorized Google mailbox or a configured Gmail “Send mail as” alias. Without them, attempts are recorded as failed in Admin → Notifications.
- **Automatic WhatsApp** uses Meta WhatsApp Cloud API. Set `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, and `WHATSAPP_GRAPH_API_VERSION` on the server. Each message key needs an approved Meta template with one body placeholder (`{{1}}`); the registration acknowledgement and registration-approved templates also need image headers for their personalized tickets. The approved ticket includes the valid check-in QR. Set exact template names and language under Admin → Notifications. Messages are sent only when the participant checked the optional WhatsApp updates consent box. The existing click-to-chat links remain available and do not count as sent messages.
- **Scheduled notifications**: Vercel Cron checks once daily at about 9:00 AM India time (Vercel Hobby scheduling may vary by up to 59 minutes). Set `CRON_SECRET` in Vercel to protect the cron route. Admin → Notifications lets admins choose the reminder and thank-you day offsets and enable event-day instructions. Existing registrations without an explicit WhatsApp opt-in will not receive automatic WhatsApp messages.
- **Templates** remain editable in Admin → Notifications; `{{group_link}}` is only filled for confirmed participants.
- **Check-in**: confirmed participants get a personal QR on their Registration Status page (HMAC-signed with `QR_SIGNING_SECRET`; contains no personal data). Admin → Attendance accepts USB scanners, camera scanning (Chrome/Edge `BarcodeDetector`) and manual search. Duplicate scans never create a second check-in; removing one needs a reason and is audit-logged.
- **Certificates**: eligibility = confirmed AND checked in (per-edition rule `attendance_rule.require_check_in`). The Certificates admin page configures each edition's wording, organizer/signatory, signature, optional logo/background, colors, layout, font style, and text scale. Template changes apply to PDFs generated after saving. Supports bulk issue, individual/bulk PDF, revoke, and a public verification page at `/certificates/verify/<ID>`. PDFs use built-in Latin fonts; names in other scripts print as `?` (the admin sees a warning and should enter a Latin spelling).

## Testing & security checks
| Command | What it runs |
|---|---|
| `npm run lint` · `npm run typecheck` | ESLint · `next typegen` + `tsc` |
| `npm test` | Vitest unit/service/guard tests (validation, payments, RBAC, CMS, ops, security guards) |
| `PATH=/Applications/Postgres.app/Contents/Versions/latest/bin:$PATH bash supabase/tests/run.sh` | SQL suites on **fresh throwaway local databases**: registration/capacity, payment state machine, attendance/certificates, structural RLS matrix |
| `npm run build && npm start`, then `E2E_BASE_URL=http://localhost:3000 npm run test:e2e` | HTTP smoke tests against a running production build (pages, headers, admin gates, SEO, webhook, certificate verification) |
| `bash scripts/backup.sh` | Database + storage backup (see `docs/BACKUP_RESTORE.md`) |

Two-step verification for admins: `ADMIN_MFA=off|optional|required` (see `SECURITY_PLAN.md`). Enrol at `/admin/security`.

## Deployment helpers
`npm run check:env` (validate environment before deploy; add `--production` for production rules) · `npm run db:bundle` (all migrations in one SQL file for a new project) · `supabase/production-seed.sql` (real config only, registration closed) · `GET /api/health` (liveness + DB) · `.github/workflows/ci.yml` (lint, typecheck, tests, build, smoke, SQL suites) · `vercel.json` (Mumbai region).
