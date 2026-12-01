# Phase 1a — Owner / Staff Roles

Date: 2 December 2026
Builds on: Phase 0.5 (already live)

## What this adds

- **Two roles.** The owner keeps full access. Beauticians get their own login and see only the **Counter** page.
- **Staff page** (owner only, `/admin/staff`): add a beautician login, reset a password, disable/enable a login.
- **Username login.** Beauticians sign in with a username (e.g. `priya`), not an email.
- **Owner-only database rules.** Bookings, customers, gallery, testimonials, before/after and photo uploads are now owner-only. Previously any logged-in user had full access.
- **Audit log.** Every staff change (create, disable, enable, password reset) is recorded. Passwords are never logged.
- **Counter page** (placeholder). Confirms a staff login works. Billing arrives in Phase 1c.
- **Domain fix.** Canonical URL, Open Graph URLs, sitemap and robots.txt now use `https://www.amarabeautyparlour.com`. `robots.txt` also blocks `/api/`.

## Files

| File | Change |
|---|---|
| `supabase/migrations/20261202000100_roles_owner_staff.sql` | **New.** `staff_profiles`, `audit_logs`, `is_owner()`, `is_staff_member()`, owner-only rules. Registers your existing login as owner. |
| `supabase/migrations/20261202000100_roles_owner_staff_ROLLBACK.sql` | **New.** Undo file. |
| `src/app/api/admin/staff/route.ts` | **New.** Server route that creates / disables / enables / resets staff logins (owner only). |
| `src/lib/server/supabaseAdmin.ts` | **New.** Server-only Supabase client (service role key). |
| `src/lib/server/requireOwner.ts` | **New.** Checks the caller is the active owner. |
| `src/lib/staff.ts` | **New.** Roles, username rules, which role can open which page. |
| `src/lib/adminApi.ts` | **New.** Browser helper to call the admin API with the login token. |
| `src/app/admin/staff/page.tsx` | **New.** Staff management page. |
| `src/app/admin/counter/page.tsx` | **New.** Counter placeholder. |
| `src/components/admin/AdminLayout.tsx` | Checks the role; shows only allowed menu items; sends staff away from owner pages; shows the signed-in name; highlights sub-pages correctly. Look unchanged. |
| `src/app/admin/login/page.tsx` | Accepts username or email; sends owner → Dashboard, staff → Counter; clear messages for disabled accounts. |
| `src/lib/auth.ts` | Username → login conversion; one-time login messages. |
| `src/lib/supabase.ts` | Added `staffProfiles`, `auditLogs` to `TABLES`. |
| `src/app/layout.tsx`, `src/app/sitemap.ts`, `public/robots.txt` | `www` domain; `/api/` disallowed. |

## New environment variable

| Name | Where | Value |
|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | `.env.local` **and** Vercel → Settings → Environment Variables (Production + Preview) | Supabase → Project Settings → API Keys → the **service_role** key (legacy tab) or a **secret** key (`sb_secret_…`). |

⚠ **Never** prefix it with `NEXT_PUBLIC_` and never paste it in chat. It bypasses all database rules and is only used by the server route.

## Verified

- Migration tested on PostgreSQL with Supabase-style roles, on top of Phase 0.5:
  - Owner: reads/updates bookings & customers, uploads/deletes photos, reads staff and audit log.
  - Staff: **cannot** read customers or bookings, change gallery, upload/delete photos, edit her own role, or write the audit log.
  - Disabled staff lose access immediately.
  - Public: website reads and `create_booking` still work; cannot read staff or customers.
  - Migration refuses to run if there isn't exactly one login (so it can't make the wrong account owner). Safe to re-run.
  - Rollback refuses while staff logins exist (they would otherwise get full admin access), and restores the Phase 0.5 rules.
- `tsc --noEmit`: no errors. ESLint: no new issues (one pre-existing note in `AdminLayout.tsx` line 73).
- Full `next build` succeeds (fonts stubbed only in the test copy, because the test machine can't reach Google Fonts).
- The service key does not appear in any browser bundle. The API rejects missing or fake logins (401) and GET (405).
- **Not** verified here: creating a real login against your Supabase. That is step 5 below.

## Rollout — in this order

1. **Run the migration** in Supabase → SQL Editor (whole file). Then run:
   `select username, role, active from public.staff_profiles;` → expect one row: `owner | owner | true`.
   Your current live site keeps working after this step.
2. **Add `SUPABASE_SERVICE_ROLE_KEY`** to `.env.local` (local) and to Vercel (Production + Preview).
3. **Replace your project files** with this ZIP's contents (keep your `.env.local`). Run `npm install`, then `npm run dev`.
4. Sign in as the owner → you land on **Dashboard**. Check Bookings, Customers, Gallery upload/delete still work. You'll see two new menu items: **Counter** and **Staff**.
5. **Create the test beautician:** Staff → **+ Add Beautician**
   - Name: `Test Beautician`
   - Username: `testbeautician`
   - Password: use the suggested one (or type your own, 8+ characters)
   - Click **Create Login**, and note the username and password shown.
6. **Test as the beautician** (private/incognito window or another phone): sign in at `/admin/login` with `testbeautician` and the password.
   - She lands on **Counter** and sees only Counter in the menu.
   - Typing `/admin/customers` in the address bar sends her back to Counter.
7. **Test disabling:** as owner, Staff → **Disable Login**. The beautician gets signed out on her next page load and can't sign in ("This account has been disabled"). Then **Enable Login** again.
8. **Deploy:** `git add . && git commit -m "Phase 1a: owner/staff roles" && git push`. After Vercel finishes, repeat steps 4 and 6 on the live site.
   (If you added the env var after the last deploy, click **Redeploy** in Vercel.)

## If something goes wrong

- **Owner can't open admin after deploy** ("couldn't verify your access"): the migration probably wasn't run. Run step 1.
- **"Something went wrong" when creating staff:** `SUPABASE_SERVICE_ROLE_KEY` is missing or wrong in that environment. Fix it and redeploy.
- **Full undo:**
  1. Revert the code commit in GitHub (Vercel redeploys).
  2. Delete staff users in Supabase → Authentication → Users (keep your own).
  3. Run `20261202000100_roles_owner_staff_ROLLBACK.sql`.

## Notes

- Staff logins use internal addresses like `testbeautician@staff.amarabeautyparlour.com`. No email is ever sent; they only exist as login IDs.
- Keep **"Allow new users to sign up"** off in Supabase. (Even if it were on, a stranger's account would now have no access, because it has no staff profile.)
- Delete the test beautician when you're done testing? Disabling is enough for now; full deletion can be done in Supabase → Authentication → Users.

## Next

Phase 1b: services & products catalogue (admin page, seeded from the booking form's 13 services). Then 1c: Counter billing.
