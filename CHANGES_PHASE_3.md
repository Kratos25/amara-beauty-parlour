# Phase 3 — Feedback + Scratch & Win

Date: 3 December 2026
Builds on: Phase 1c (counter billing, already live)

## How it works

1. **Counter:** after a bill is saved, a **Feedback QR** appears. The customer scans it with her own phone camera.
   - The QR works **once**, is valid for 48 hours, and is only made for bills of ₹100+ (all changeable in Settings).
   - Missed it? Tap **QR** next to the bill under "Your bills today". "New QR" makes the old one stop working.
2. **Customer's phone** (no login, no app): a feedback page in **English / हिंदी / मराठी** (picks her phone's language; she can switch):
   - Stars.
   - Tap what she liked.
   - Optional comment, with **voice typing** where the phone supports it.
   - Optional tick: "Amara may show my comment on its website".
3. **Scratch & Win:** on submit she scratches a gold card (or taps "reveal") and wins **one** prize, chosen by the server.
   - She sees her **code** (e.g. `AM-7KQ3XP`), the conditions and the expiry date.
   - **Save to my WhatsApp** sends the link to herself. The same link always shows her reward later.
4. **Google (optional, after the reward):** "Help me write it" builds a draft **only from what she ticked and wrote**, in her language. She can edit it.
   - **Copy & open Google** copies the text and opens your review page. She picks the stars and posts herself.
   - Shown to everyone, whatever the rating. **The reward never depends on it.** You'll see "Google link opened", never "reviewed".
5. **Next visit:**
   - When staff pick her at the Counter, her unused rewards appear with **Apply**. Walk-ins can type the code.
   - The discount shows on the bill, and the server re-checks it when saving.
   - One reward per bill. A used reward can't be used again.

### Default prizes (exact per 100 rewards)

| Chance | Prize |
|---|---|
| 40% | Free Eyebrow Threading |
| 30% | ₹50 off a bill of ₹500+ |
| 20% | Free Hair Wash with any Hair Care service |
| 10% | 20% off a bill of ₹1,000+ (max ₹300) |

Valid 30 days (until midnight of the last day), from the next bill.

### Owner: menu → **Rewards**

| Tab | What it does |
|---|---|
| Overview | Feedback count, average rating, rewards given/used, discount given, Google link opened, likes, ratings per beautician (7/30/90 days). |
| Prizes | Add/edit prizes and chances (live %). Turn a prize off; delete only if never won. |
| Feedback | Every response; filter low (1–2★), 3★, high, with comment. |
| Rewards | Every code and its status; search; cancel with a reason. |
| Settings | Programme on/off, **Google review link**, reward validity, QR validity, minimum bill. |

### Safety built in
- **Links:** QR links are random and stored only as a fingerprint (hash); they're never indexed by Google or passed to other sites.
- **One per bill:**
  - One feedback and one reward per bill, even if the customer taps twice or two phones submit at the same moment.
  - One bill per reward, even if two counters try at the same moment.
- **Voiding a bill:** cancels the reward it earned, and **gives back** a reward it used.
- **Staff limits:** staff can't see the prize list, feedback, or anyone's rewards except the customer at the counter.
- **Website comments** arrive in **Testimonials hidden**; you approve them. The database now also enforces "only approved testimonials are public".
- Every change to prizes or settings is audit-logged.

## Files

| File | Change |
|---|---|
| `supabase/migrations/20261204000100_feedback_rewards.sql` | **New.** Settings, prizes, shuffled prize batches, invites, feedback, rewards; customer & counter functions; `create_bill` gains an optional reward code; `void_bill` handles rewards; default prizes. |
| `supabase/migrations/20261204000100_feedback_rewards_ROLLBACK.sql` | **New.** Undo (restores Phase 1c `create_bill`/`void_bill` exactly; refuses while feedback exists unless confirmed). |
| `src/app/r/[token]/page.tsx`, `src/app/r/layout.tsx` | **New.** Customer page `/r/…` with Hindi/Marathi font, not indexed. |
| `src/components/rewards/*` | **New.** Feedback form, scratch card, confetti, reward card, review helper. |
| `src/lib/rewards.ts`, `src/lib/rewardsI18n.ts` | **New.** Customer calls, wording, translations. |
| `src/components/counter/FeedbackQr.tsx`, `RewardPicker.tsx` | **New.** QR and reward apply at the Counter. |
| `src/app/admin/counter/page.tsx`, `src/components/counter/RecentBills.tsx` | QR after saving, QR per bill, reward discount on bills. |
| `src/lib/billing.ts` | Reward + QR calls; discount maths matching the database. |
| `src/app/admin/rewards/page.tsx`, `src/components/rewardsAdmin/*`, `src/lib/rewardsAdmin.ts` | **New.** Owner Rewards page. |
| `src/components/admin/AdminLayout.tsx`, `src/lib/staff.ts` | Rewards menu (owner only). |
| `src/components/ui/FloatingButtons.tsx` | Also hidden on `/r/` pages. |
| `public/robots.txt` | `Disallow: /r/`. |
| `package.json`, `package-lock.json` | Added `qrcode` (MIT, free) + its types. |

## Verified

**Database** (PostgreSQL on top of Phase 0.5 → 1c), 90+ checks:
- Exactly 40/30/20/10 in a batch of 100; new odds apply after a change; a paused programme saves feedback without a reward.
- All rules for each prize type: minimum bill, 20% cap, free item must be on the bill, hair wash needs another hair service, only one unit free.
- Bad inputs rejected; expired, voided and replaced QRs refused; reward expiry at India midnight.
- Same QR submitted twice at the same moment gives 1 reward; the same code used on two bills at once gives 1 discount.
- Owner/staff/public permissions; rollback guard; rollback, then re-apply.

**Real end-to-end run:** the built website + PostgREST (the API engine Supabase uses) + the test database:
- A beautician billed a customer and the QR appeared.
- The customer's phone opened it in Hindi, she gave 5★ and a comment, and scratched: **Free Eyebrow Threading**.
- The Hindi review draft was correct. A reload showed the reward without re-scratching.
- On her next bill (₹1,410) staff applied the code: −₹60 → ₹1,350 saved, and the reward was marked used.
- The owner overview and feedback showed it; a beautician opening Rewards was sent back to Counter.
- A Marathi check also passed. No browser errors.
- The old Phase 1c Counter keeps working after the SQL runs, so there's no downtime between the SQL and the deploy.

`tsc` clean; ESLint clean on all new files; `next build` succeeds.

**Not verified here:** your live Supabase, real phones/cameras, the real Google page, and voice typing on real devices (it depends on the phone's browser).

## Rollout

1. **Backup:** Table Editor → export `visits` and `customers`.
2. **Run** `20261204000100_feedback_rewards.sql` in the SQL Editor.
   Check: `select name, weight from public.reward_offers order by sort_order;` → 4 prizes.
3. **Replace project files** (keep `.env.local`), run **`npm install`** (new package), then `npm run dev`.
4. **Owner → Rewards → Settings:** paste your Google review link (or leave it empty for now) → Save.
5. **Test with your own phone:**
   - As `testbeautician`, make a bill of ₹100+ for yourself.
   - Scan the QR with your phone camera.
   - Give feedback, scratch, and tap "Save to my WhatsApp".
   - Make another bill for yourself: the reward appears → **Apply** → save. Check the discount on **Bills**.
6. **Deploy:** `git add . && git commit -m "Phase 3: feedback + scratch & win" && git push`. Repeat step 5 once on the live site.
   On the live site the QR points to `https://www.amarabeautyparlour.com/r/…`.
7. **Clean up test data:** void your test bills (this cancels test rewards). Delete or keep the hidden test testimonial.

### Please check before launch
- Have a fluent speaker read the **Hindi and Marathi** wording on the customer page.
- Tell staff the counter line: *"If you'd like, scan this for a quick feedback — there's a small thank-you gift."* **Never** offer anything for a Google review.

## If something goes wrong

- **Counter shows "not allowed" on QR:** the migration wasn't run.
- **Customer page says "link isn't valid":** the QR was replaced ("New QR") or mistyped; show a fresh QR.
- **Full undo:** revert the code commit, export `feedback_submissions` and `reward_issuances`, then run the rollback file (it explains the confirm line).
  Discounts already given stay on their bills.

## Follow-ups
- **Next.js security update:** `npm audit` reports advisories for Next.js 16.2.9 (an App Router middleware/proxy bypass and a denial-of-service issue), plus several in build tools. None come from `qrcode`. A small separate upgrade to the latest Next.js 16 patch is recommended.
- **AI review help:** the free "Help me write it" works now. A real AI can be plugged into the same button later.
- **Phase 2:** owner analytics (monthly sales, repeat customers, top services, staff performance).
