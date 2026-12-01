# Phase 1b — Services & Products Catalogue

Date: 2 December 2026
Builds on: Phase 1a (owner/staff roles, already live)

## What this adds

- **Catalogue page** (owner only, menu → **Catalogue**, `/admin/catalog`)
  - Two tabs: **Services** and **Products**, grouped by category, with search.
  - Add / edit an item: name, category (pick a suggestion or type your own), and an **optional usual price**.
  - **Hide / Show**: hidden items stay in your records but won't appear at the counter.
  - **Delete**: only for mistakes. Once billing is live, items used on bills can't be deleted (hide them instead).
- **Pre-filled with 14 services:** the 12 from your website booking form, plus **Eyebrow Threading** and **Hair Wash** (needed for Scratch & Win rewards later). All prices are empty.
- **Products tab starts empty.** Add the products you sell.
- **Every change is audit-logged** automatically, including old → new price.
- Beauticians can **read** active items (for the Counter in Phase 1c) but can't add, edit, hide or delete anything.

The public website (Services section and booking form) is **unchanged**.

## About prices

Since there's no fixed price list yet, the usual price is optional. Leave it empty and staff will type the price on each bill. Where you do fill it in, it's only a suggestion that staff can change. After a few weeks of billing, reports will show what each service actually sells for, which will help you set a rate card.

## Files

| File | Change |
|---|---|
| `supabase/migrations/20261202000200_catalog.sql` | **New.** `catalog_items` table, rules, audit trigger, 14 seeded services. |
| `supabase/migrations/20261202000200_catalog_ROLLBACK.sql` | **New.** Undo file. |
| `src/app/admin/catalog/page.tsx` | **New.** Catalogue page. |
| `src/lib/catalog.ts` | **New.** Types, suggested categories, ₹ formatting, price checks. |
| `src/components/admin/AdminLayout.tsx` | Added **Catalogue** to the owner menu. |
| `src/lib/staff.ts` | Catalogue page is owner-only. |
| `src/lib/supabase.ts` | Added `catalogItems` to `TABLES`. |

No new environment variables and no new npm packages.

## Verified

- Migration tested on PostgreSQL on top of Phase 0.5 + 1a:
  - Seeds 14 services; safe to re-run (no duplicates).
  - Duplicate names (ignoring capitals/spaces) rejected; a service and a product may share a name.
  - Negative prices rejected; extra spaces in names tidied automatically.
  - Owner: add / edit / hide / delete. Staff: sees only active items, **cannot** add, edit or delete. Public: sees nothing.
  - Audit log records each change, e.g. Hair Wash price "empty → 150.00".
  - Rollback removes the catalogue and keeps its audit history.
- `tsc --noEmit`: no errors. ESLint: no issues in new files. Full `next build` succeeds.
- **Not verified here:** the page against your real Supabase. That is step 3 below.

## Rollout

1. **Run** `20261202000200_catalog.sql` in Supabase → SQL Editor.
   Check: `select count(*) from public.catalog_items;` → **14**.
2. **Replace your project files** with this ZIP (keep `.env.local`). Run `npm run dev`.
3. **As owner:** menu → **Catalogue**. You should see 14 services in 6 categories.
   - Try: set a usual price on one service, edit it, hide it, show it again.
   - Products tab → **+ Add Product** → add one product you sell.
4. **As the test beautician:** the **Catalogue** menu item should not appear, and `/admin/catalog` should send her back to Counter.
5. **Deploy:** `git add . && git commit -m "Phase 1b: catalogue" && git push`.

## If something goes wrong

- Page shows "Something went wrong" when saving → check step 1 was run.
- Full undo (only before Phase 1c billing is live): revert the code commit, then run `20261202000200_catalog_ROLLBACK.sql`.

## Next

**Phase 1c — Counter billing:** customer search/add, items with prices and who served, one-off items, cash/UPI (with rare split), saved bills locked from staff edits.
