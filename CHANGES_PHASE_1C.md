# Phase 1c — Counter Billing

Date: 2 December 2026
Builds on: Phase 1b (catalogue, already live)

## What this adds

### Counter (beauticians and owner) — `/admin/counter`
Built for a phone, in three steps with the total always visible at the bottom:

1. **Customer:** search by name or 4+ digits of the mobile number. Staff only ever see a masked number (`98xxxxx111`).
   - **+ New customer:** name + mobile. If the number already exists, her existing record is picked (her name is never overwritten).
   - **Walk-in, no number:** for customers who don't want to share a number.
2. **Items:** tap services/products from the catalogue (the usual price fills in, editable). Tapping the same item again raises the quantity.
   - **+ Other item** for anything not in the catalogue.
   - Each line: price, quantity, and **Served by / Sold by** (defaults to whoever is billing).
3. **Payment:** Cash, UPI, or Split (type the cash part; the rest is UPI). ₹0 bills are recorded as complimentary.

Then **Review Bill → Confirm & Save**. Shows the bill number. Below the form: **Your bills today**.

Saved bills **can't be edited by anyone**. If a phone loses connection while saving, tapping **Try Again** never creates a second bill.

### Bills (owner only) — `/admin/bills`
- Pick a day (‹ › arrows, date picker, "Today").
- Totals for the day: **Sales, Bills, Cash, UPI** (voided bills excluded).
- Tap a bill to see items, who served each, payments, customer phone.
- **Void bill** with a required reason. The bill stays in the records marked "Voided", and the action is audit-logged.

### Customers (owner) — updated
- **Visits** now means **paid bills** (from the Counter). Badges: New / Regular (3+) / VIP (5+).
- Shows **total spent**, last seen, and sorting by **Recent / Most Visits / Top Spend**.
- Profile shows **Bills** history and **Online Bookings** history separately.
- On phones the profile opens at the top instead of being squeezed beside the list.

### Other
- Website's floating **WhatsApp / Call** buttons are now hidden inside `/admin` (they covered the Counter's button on phones). No change on the public website.
- New **Bills** menu item for the owner.

## Files

| File | Change |
|---|---|
| `supabase/migrations/20261203000100_counter_billing.sql` | **New.** `visits`, `visit_items`, `visit_payments`, `customers.ref`, counter functions, `void_bill`, `customer_overview`. |
| `supabase/migrations/20261203000100_counter_billing_ROLLBACK.sql` | **New.** Undo file (refuses while bills exist unless confirmed). |
| `src/app/admin/counter/page.tsx` | Placeholder replaced with full billing. |
| `src/components/counter/*` | **New.** Customer picker, item picker, bill lines, payment, recent bills, shared styles. |
| `src/app/admin/bills/page.tsx` | **New.** Owner bills page. |
| `src/app/admin/customers/page.tsx` | Visits, spend, bill history, phone layout. |
| `src/lib/billing.ts` | **New.** Money (in paise), payments, phone rules, India-time dates, database calls, error messages. |
| `src/lib/catalog.ts` | Active-catalogue loader; ₹ shows paise as `₹249.50`. |
| `src/components/ui/FloatingButtons.tsx` | Hidden on `/admin` pages. |
| `src/components/admin/AdminLayout.tsx`, `src/lib/staff.ts`, `src/lib/supabase.ts` | Bills menu item, owner-only access, table names. |

No new environment variables or npm packages.

## Verified

**Database (PostgreSQL, on top of Phase 0.5 → 1b), 70+ checks:**
- Owner, active beautician, disabled beautician, logged-in stranger and public visitor each get exactly the right access.
- Staff **cannot** read bills, customers' phone numbers or totals directly; nobody (not even the owner) can edit or delete a bill.
- Rejected with clear errors: payments not matching the total, card/duplicate/3+ payments, hidden catalogue items, bad prices (text, negative, 3 decimals), bad quantities, inactive "served by", empty bills, 51+ lines, unknown customer.
- The same bill sent twice — one after another **and at the exact same moment** — is saved once.
- Void: owner only, reason required, can't void twice, audit-logged; voided bills drop out of visits and spend.
- A catalogue item used on a bill can't be deleted (hide it instead).
- Rollback refuses while bills exist; with confirmation it restores the previous state and the booking form still works; re-applying works.

**App:**
- `tsc`: no errors. ESLint: no issues in new/changed files. Full `next build` succeeds.
- Clicked through on a phone-sized screen (390 px) with simulated Supabase responses: search → pick customer → add 2 catalogue items + 1 other item → enter prices → split ₹1,000 cash + ₹1,000 UPI → review → save. The request sent to the database matches what `create_bill` expects. Bills page totals, item order, void flow and Customers profile also checked. No console errors, no sideways scrolling.
- **Not verified here:** your real Supabase. That's the rollout below.

## Rollout

1. **Backup:** Supabase → Table Editor → export `customers` as CSV.
2. **Run** `20261203000100_counter_billing.sql` in the SQL Editor.
   Check: `select count(*) from public.customers where ref is null;` → **0**
3. **Replace project files** with this ZIP (keep `.env.local`), `npm install`, `npm run dev`.
4. **As the test beautician** (incognito or her phone): Counter →
   - Search an existing customer by name, pick her.
   - Add Hair Cut & Styling, type a price, add one "Other item".
   - Choose **Split**, enter a cash part → **Review Bill** → **Confirm & Save**.
   - It appears under **Your bills today**. Also try **+ New customer** and **Walk-in, no number**.
5. **As owner:**
   - **Bills** → today's totals match; open the bill; **Void bill** with a reason → totals update.
   - **Customers** → the customer shows 1 visit and the amount spent (0 again if you voided it).
6. **Deploy:** `git add . && git commit -m "Phase 1c: counter billing" && git push`. Repeat step 4 once on the live site from a beautician's phone.

Test bills can be voided; they stay in the records marked "Voided" and are excluded from all totals.

## If something goes wrong

- Counter says "doesn't have access to billing": the migration wasn't run, or the login is disabled.
- Full undo: revert the code commit, export `visits`, `visit_items`, `visit_payments`, then run the rollback file (it explains how to confirm deleting bills).

## Next

**Phase 2 — Owner analytics** (monthly sales, repeat customers, retention, top services, staff performance), then **Phase 3 — Feedback + Scratch & Win**, which will attach to these bills.
