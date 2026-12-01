# Phase 0.5 — Security & Data Hardening

Date: 2 December 2026
Status: **Code ready. Database steps must be run by you, in order.**

## What changed in this ZIP

| File | Change |
|---|---|
| `src/components/sections/Booking.tsx` | The booking form now calls the database function `create_booking` instead of writing to `bookings` and `customers` directly. It also shows clear error messages (wrong phone, past date, bad email, too many bookings). Nothing else in the file changed. |
| `supabase/migrations/20261111000100_hardening_part_a.sql` | **New.** Locks photo storage to the admin login, adds a 5 MB / images-only limit, adds `create_booking()`. |
| `supabase/migrations/20261111000200_hardening_part_b.sql` | **New.** Removes public write access to bookings/customers and repairs existing data. |
| `supabase/migrations/*_ROLLBACK.sql` | **New.** Undo files for Part A and Part B. |
| `supabase/diagnostics/amara_phase0_db_report.sql` | **New.** Read-only database health report (counts only, no personal data). |
| `CHANGES_PHASE_0.5.md` | This file. |

No other files were touched. Gallery, testimonials, before/after, admin pages and styling are exactly as before.

## Verified

- TypeScript type-check passes (`tsc --noEmit`, no errors).
- Both migrations and both rollbacks were tested on PostgreSQL with Supabase-style `anon` / `authenticated` roles: photo deletion/upload by the public is blocked, admin uploads still work, bookings save and count correctly for new and returning customers, invalid input is rejected, and rollbacks restore the original policies.
- Not verified here: a full `next build` (the test machine could not download Google Fonts) and a real booking against your live Supabase. Do those in the steps below.

## Rollout — follow this exact order

1. **Supabase → Authentication → Sign In / Providers:** turn **off** "Allow new users to sign up".
2. **Backup:** Supabase → Table Editor → export `bookings` and `customers` as CSV.
3. **Run Part A** (SQL Editor, whole file). Test in `/admin`: upload a gallery photo, then delete it.
   - The current live website keeps working after Part A.
4. **Replace your local project files** with this ZIP's changed/new files (or the whole folder, keeping your `.env.local`).
5. Locally: `npm install`, `npm run dev`, make one test booking. Also try phone `12345` to see the error message. Delete the test booking in `/admin`.
6. **Deploy:** `git add . && git commit -m "Phase 0.5 hardening" && git push`. Wait for Vercel, then make one booking on the live site.
7. **Run Part B** (SQL Editor). Make one more live booking. Admin → Customers should show the correct visit count.
8. Run `supabase/diagnostics/amara_phase0_db_report.sql` again. `orphan_bookings` and `customers_with_wrong_total` should both be `0`.

⚠ **Never run Part B before step 6.** Part B stops the old booking form from working.

## If something goes wrong

- Problem after Part B → run `..._part_b_ROLLBACK.sql`.
- Problem after Part A → run `..._part_a_ROLLBACK.sql` (roll back B first if it was run).
- Website problem after deploy → revert the commit in GitHub/Vercel **and** run the Part B rollback if Part B was applied.

## Known items not changed in this phase

- `gsap`, `three`, `js-cookie` are still installed but unused.
- `next.config.ts` still allows the old Firebase image host.
- Meta description phone number, Search Console placeholder and missing `og-image.jpg` in `layout.tsx`.
- 3 pre-existing lint notices in `Booking.tsx` (unescaped `'` in text).
- `increment_bookings` SQL function is now unused (left in place; harmless).

## Next phase

Roles (owner / staff), services catalogue with prices, then Counter billing & CRM. Waiting on the owner answers (staff count, GST, payment modes, rate card) and the Vercel plan / primary domain.
