# HBook — Hitaayu Book

A simple, mobile-first appointment and follow-up management platform for a doctor's clinic.

## Features

- **Scheduler** — Search existing patients or add new ones, select follow-up type and date, choose reminder preference (5 days, 7 days, or custom), and save in under 20 seconds.
- **Automatic Follow-up Numbering** — Server-side atomic numbering (`create_appointment_atomic`) prevents duplicate follow-up numbers on concurrent submissions and preserves history if cancelled or rescheduled.
- **Calendar** — Month, Week, and Agenda views with status indicators, day drawer, quick actions (Contacted, Completed, Reschedule, Cancel), and full follow-up history.
- **Dashboard** — Overview of Today's appointments, Upcoming (7 days), **Patients to Contact** (due for reminder), and Overdue follow-ups.
- **Reminders & Web Push** — Daily server-side processing in `Asia/Kolkata` timezone (`REMINDER_SECRET` / Vercel Cron / Supabase Edge Function), privacy-safe lock screen push notifications (no patient names in notifications), and an in-app notification inbox.
- **PWA** — Installable on Android, Chrome/Edge desktop, and iOS Safari (`Share → Add to Home Screen`) with offline fallback.
- **Security** — Supabase Auth + PostgreSQL Row Level Security (`doctor_id = auth.uid()`).

---

## Quick Start (Local Development)

### Prerequisites
- Node.js 18+
- npm
- A [Supabase](https://supabase.com) project

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

```bash
cp .env.example .env.local
```

Fill in your Supabase credentials and secrets in `.env.local` (see [Required Credentials](#required-credentials)).

### 3. Set up the Supabase database

1. Open your Supabase Dashboard → **SQL Editor**
2. Copy and run `supabase/migrations/001_initial_schema.sql`
3. (Optional, for Supabase Scheduled Jobs) Configure `supabase/migrations/002_scheduled_reminders.sql`

### 4. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Required Credentials

### Supabase (required)

| Variable | Where to find |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Dashboard → Project Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Dashboard → Project Settings → API → anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Dashboard → Project Settings → API → service_role key (**server-side only**) |

### Push Notifications / VAPID (optional, for Web Push alerts)

Generate VAPID keys:
```bash
npx web-push generate-vapid-keys
```

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | VAPID public key (exposed to browser) |
| `VAPID_PRIVATE_KEY` | VAPID private key (**server-side only**) |
| `VAPID_EMAIL` | Contact email (e.g. `doctor@yourclinic.com`) |

### Reminder Processing (server-side only)

| Variable | Description |
|---|---|
| `REMINDER_SECRET` | Random secret (`openssl rand -hex 32`) authenticating `/api/reminders/process` and the Edge Function |
| `CRON_SECRET` | Optional Vercel Cron secret if using `vercel.json` cron (`Authorization: Bearer <CRON_SECRET>`) |

---

## Supabase Setup Instructions

### 1. Run database migrations

Run `supabase/migrations/001_initial_schema.sql` in Supabase SQL Editor. It creates:
- `doctor_profiles` (auto-created on signup via `handle_new_user` trigger)
- `patients` (with full-text search index & duplicate prevention index)
- `appointments` (with generated `reminder_date = appointment_date - reminder_days` and atomic `create_appointment_atomic` RPC)
- `push_subscriptions`
- `notifications` (in-app inbox)
- `reminder_log` (deduplication table + automatic reset trigger when rescheduled or cancelled)

### 2. Configure Supabase Auth

In Supabase Dashboard → **Authentication → URL Configuration**:
- Enable Email provider under **Providers**
- Set **Site URL** to your production URL (e.g. `https://your-app.vercel.app`)
- Add Redirect URLs:
  - `http://localhost:3000/**`
  - `https://your-app.vercel.app/**`

### 3. Scheduled Reminder Processing

You can run reminders via either:

#### Option A: Vercel Cron (configured in `vercel.json`)
`vercel.json` schedules `/api/reminders/process` at `30 1 * * *` (01:30 UTC = 07:00 AM IST daily). Add `CRON_SECRET` in Vercel Environment Variables.

#### Option B: Supabase Edge Function + pg_cron
1. Deploy the Edge Function:
   ```bash
   supabase functions deploy process-reminders
   supabase secrets set REMINDER_SECRET=your-secret HBOOK_APP_URL=https://your-app.vercel.app
   ```
2. Schedule it using `supabase/migrations/002_scheduled_reminders.sql` in the SQL Editor.

---

## Deployment to Vercel

1. Push the repository to GitHub/GitLab/Bitbucket.
2. Import the repository at [vercel.com/new](https://vercel.com/new) (Next.js is auto-detected).
3. Add all environment variables from `.env.example` under **Project → Settings → Environment Variables**.
4. Deploy.
5. Add your deployed Vercel URL to Supabase **Authentication → URL Configuration → Redirect URLs**.

---

## PWA Installation Instructions

- **Android (Chrome)**: Tap **Install HBook** in the top-right bar, or Chrome menu (`⋮`) → **Install app**.
- **Desktop (Chrome / Edge)**: Click **Install HBook** in the top-right bar or the install icon in the address bar.
- **iPhone / iPad (Safari)**: Open HBook in **Safari**, tap **Install** (or the **Share** button `□↑`) → **Add to Home Screen** → **Add**.

---

## Development & Verification Commands

```bash
npm run dev        # Start development server
npm run typecheck  # Run TypeScript compiler checks
npm run lint       # Run ESLint
npm run build      # Build production app & PWA service worker
npm run start      # Run production server
```

---

## Limitations & Important Notes

- **iOS Web Push**: Requires iOS 16.4+, opening in Safari, and installing to the Home Screen first.
- **Compliance Disclaimer**: HBook is an appointment follow-up diary and reminder tool. It does not claim legal compliance with healthcare regulations (such as HIPAA or DISHA) without independent compliance review.
- **Local Verification Without Supabase**: Build, TypeScript, lint, PWA assets, and unauthenticated route protection run locally; live database/auth/push flows require real Supabase and VAPID credentials in `.env.local`.
