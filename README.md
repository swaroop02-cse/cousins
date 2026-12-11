# COUSINS FOREVER ❤️

> **Different Homes. One Family. Unlimited Memories.**

A private, invitation-only family photography gallery and memories archive built with **Next.js (App Router, TypeScript, Tailwind CSS)** and **Supabase** (Auth, PostgreSQL, Private Storage, Row Level Security, Edge Functions).

---

## 1. Prerequisites

- Node.js 20+ and npm
- A [Supabase](https://supabase.com) project
- (Optional) A [Resend](https://resend.com) account for branded invitation & announcement emails
- (Optional) A [Vercel](https://vercel.com) account for frontend deployment

---

## 2. Local Installation

```bash
npm install
cp .env.example .env.local
```

Fill in `.env.local` with your Supabase project URL and anon/publishable key.

Run the development server:

```bash
npm run dev
```

---

## 3. Supabase Backend Setup

### A. Disable Public Sign-Ups
In your Supabase Dashboard → **Authentication → Providers → Email**:
1. **Disable** "Enable Sign Ups" (or set `enable_signup = false` in `supabase/config.toml`).
2. **Enable** "Confirm email" so invited cousins must verify their email address.
3. Under **Authentication → URL Configuration**, add your redirect URLs:
   - `http://localhost:3000/auth/callback`
   - `http://localhost:3000/reset-password`
   - `https://your-domain.vercel.app/auth/callback`
   - `https://your-domain.vercel.app/reset-password`

### B. Apply Database Migrations & Storage Policies
Run the SQL files in `supabase/migrations/` in order using the Supabase CLI or the Supabase SQL Editor:
1. `supabase/migrations/20260101000000_initial_schema.sql`
2. `supabase/migrations/20260101000001_rls_and_storage.sql`
3. `supabase/migrations/20260101000002_seed_default_albums_and_settings.sql`

Or via Supabase CLI:
```bash
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

### C. Deploy Edge Functions & Secrets
```bash
npx supabase secrets set APP_URL=https://your-domain.vercel.app
npx supabase secrets set RESEND_API_KEY=re_xxxxxxxxxxxxx
npx supabase secrets set RESEND_FROM_EMAIL="Cousins Forever <memories@yourdomain.com>"
npx supabase secrets set BOOTSTRAP_SECRET="your-one-time-bootstrap-secret"

npx supabase functions deploy invite-cousin
npx supabase functions deploy validate-invitation
npx supabase functions deploy accept-invitation
npx supabase functions deploy admin-actions
```

### D. Create the First Super Admin
Once migrations and `admin-actions` are deployed (and `0` profiles exist), call the one-time bootstrap endpoint:
```bash
curl -X POST "https://<your-project-ref>.supabase.co/functions/v1/admin-actions" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "bootstrap_super_admin",
    "bootstrapSecret": "your-one-time-bootstrap-secret",
    "email": "you@family.com",
    "password": "StrongPassword123!",
    "fullName": "Your Name"
  }'
```
This endpoint automatically disables itself as soon as 1 profile exists.

---

## 4. Vercel Deployment

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the project in **Vercel**.
3. Add environment variables in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_APP_URL` (your Vercel production URL)
4. Deploy!

---

## 5. Security & Testing Verification

- **Private Access**: Visiting `/` or `/home` while logged out redirects to `/login`.
- **No Public Sign-Up**: `/login` has no Sign Up link and Supabase public sign-ups are disabled.
- **Single-Use Invitations**: `invitations` stores only SHA-256 `token_hash`; tokens expire after 48h by default, are bound to the invited email, and cannot be replayed.
- **Private Storage**: `cousins-gallery` bucket is `public = false`; all photos and thumbnails use short-lived signed URLs authorized by Storage RLS.
- **Role Protection**: `/admin/*` routes are protected by `src/proxy.ts` and database RLS; `profiles.role` cannot be modified by members.
