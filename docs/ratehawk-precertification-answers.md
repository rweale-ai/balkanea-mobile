# RateHawk Pre-Certification Checklist — draft answers (mobile app)

Draft, 2026-09-28. Answers marked **[code]** are what the code on branches
`fix/mobile-ratehawk-sandbox` (Chat + Mobile) actually does today.
Answers marked **[DECISION]** are business choices for Ray / Hristijan and
must be confirmed before this goes to RateHawk.

Source checklist: the Pre-Certification Checklist Google Doc from Sofia's
2026-08-17 sandbox-key email (thread APIR-54741).

## 1. Test bookings (sandbox, key 973)

| # | Scenario | Hotel | Result | Order |
|---|---|---|---|---|
| 1 | Multiroom (2A+child 3 / 2A+children 1,5,17) | Conrad LA 10004834 | **ok — through the app's backend handlers** (hotel-rooms → prebook → form → finish → status), 2026-09-28 | 100070843 (`balkanea-cert-1790610673234-multiroom-app`), since cancelled via `/hotel/order/cancel/` |
| 1–7 | All seven checklist scenarios | Conrad / Rosa Bell | re-run 2026-09-28 with `Chat/scripts/test-ratehawk-scenarios.js`: 5 as expected, 2 blocked by sandbox `rate_not_found` | see §8 |

Scenarios 2 (Uzbekistan residency) and 3 (Monaco residency + children) run
through the script only — the app does not yet send the guest's real
residency (see §4).

## 2. Workflow (search → cancellation)

| Step | User action | ETG endpoint(s) |
|---|---|---|
| Search | Asks Nea / searches a destination (sandbox: Los Angeles, Paris, Dubai) | `search/serp/hotels/` with the destination's hotel ids **[code]** (production path for the website: `search/multicomplete/` + `search/serp/region/`) |
| Hotel page / rooms | Opens a hotel, sees rooms | `search/hp/` with the real per-room guests (children with ages) **[code]** |
| Hold | Opens the booking screen for a room | `hotel/prebook/` with `price_increase_percent: 20` (see §4; the website sends none) **[code]** |
| Create order | Taps Pay | `hotel/order/booking/form/` **[code]** |
| Payment | Pays by card (Bankart, Balkanea as merchant) | — (Balkanea's gateway) |
| Confirm | After payment succeeds | `hotel/order/booking/finish/` with one `rooms[]` entry per room, then polls `hotel/order/booking/finish/status/` **[code]** |
| Documents | Views voucher / invoice | `hotel/order/document/voucher/download/`, `.../info_invoice/download/` **[code]** |
| Cancel | Taps "Cancel booking" (signed-in guest) | `hotel/order/cancel/` **[code, new 2026-09-28]** — the booking is marked **refund due** (facts: guest paid, RateHawk penalty/refund), ops are emailed and see it in the ops portal, and they refund manually in Bankart **[code; Ray 2026-09-29]** |

## 3. Payment type
Form returns `payment_types[0]`; sandbox returns `deposit` and the app uses
it **[code]**. Balkanea charges the guest itself via Bankart, so this is the
B2B deposit model. **Answer: `deposit`** (Ray, 2026-11-16). Balkanea must
keep enough prepaid balance with RateHawk for production bookings.

## 4. Search step
- **match_hash:** not used; prebook uses the rate's `book_hash` **[code]**.
- **Prebook / price_increase_percent:** the app sends **20%** **[code; value
  is Ray's call, 2026-09-29]**. RateHawk may lock the room up to 20% above the
  quote; the booking screen then charges exactly the locked `show_amount`
  and tells the guest the price changed before they pay. A lower locked
  price is passed on. Above 20% → prebook fails → "room unavailable", no
  charge. The price is fixed from the hold through payment. So scenario 4
  (Rosa Bell +10%) applies — verified 2026-09-29: quote EUR 211 → locked
  231.99, `price_changed: true`. The website sends no percentage (unchanged).
  The seven submitted test orders were made by a script
  (`Chat/scripts/test-ratehawk-scenarios.js`), which sends 0 (10 for Rosa
  Bell) and calls `booking/form/` straight after prebook. In the app,
  prebook (20%) runs when the guest opens the booking screen and
  `booking/form/` when they tap Pay; the app's own bookings on 2026-11-13
  and 2026-11-17 (§12a) show this (RateHawk feedback point 7).
- **Prebook timeout:** within ETG's 60 s. We allow **55 s** in every
  environment (sandbox measured 8–39 s) **[code]**.
- **Multiroom:** supported, several rooms in ONE rate/`book_hash` (same
  room type for all rooms) **[code]**.
- **Children:** supported with ages; the app asks ages before pricing **[code]**.
- **Residency:** the guest's country from the app's country selector,
  **default `mk`** **[code; Ray 2026-09-29]**, sent on search, room rates and
  Nea's searches (the book_hash is bound to it). The selector is the flag
  button at the top of the home screen; picking a country also sets the
  app language. The guest can change it at any time before searching
  (RateHawk feedback point 8). The Uzbekistan/Monaco
  certification cases are run by script (the app's country list is the
  Balkans + a few markets).
- **Search timeouts:** **20 s** for `search/serp/region/`, `search/serp/hotels/`
  and `search/hp/` (raised from 12 s on 2026-12-11, RateHawk recommends
  14–30 s, feedback point 12); order steps 45–55 s **[code]**.
- **Final price field:** `payment_options.payment_types[0].show_amount` **[code]**.
- **Commission:** **Balkanea's side** (Ray, 2026-11-16). We take RateHawk's
  price and add Balkanea's own markup (5%, `Chat/lib/pricing.js`) **[code]**.
- **Rate name field:** `room_name` from the search step **[code]**
  (`room_data_trans.main_name` used only as a grouping fallback).

## 5. RPM (expected requests per minute)
`/serp/hotels`, `/serp/region`, `/serp/geo`, `/search/hp`, `/hotel/prebook`,
`/serp/prebook`. **Answer (Ray, 2026-11-16), expected at launch:**

| Endpoint | Expected RPM |
|---|---|
| `/search/serp/hotels/` | 30 |
| `/search/serp/region/` | 30 |
| `/search/serp/geo/` | not used |
| `/search/hp/` | 60 |
| `/hotel/prebook/` | 10 |
| `/search/serp/prebook/` | not used |

For reference, sandbox limits seen on the
key: order endpoints 30 per 60 s; dumps 100 per day; content 30 per 60 s.

**Update 2026-12-11 (RateHawk feedback point 3):** we accept RateHawk's
standard live-key limits (per minute: 150 `/search/serp/hotels/`, 10
`/search/hp/`, 10 `/search/serp/region/`, 30 `/hotel/prebook/`) and do not
ask for more at launch (Ray). The table above was our estimate.

## 6. Static data
- **Sync method:** `hotel/info/dump/` for the initial load plus
  `hotel/info/incremental_dump/` for updates
  (`Mobile/supabase-hotels/scripts/import_hotels_incremental.js`) **[code]**;
  update frequency **daily** (incremental dump; full dump when needed) (Ray,
  2026-11-16). Production DB: ~3.48M hotels / 18.5M
  rooms (balkanea_hotels_poc_v2); sandbox: 742 hotels.
- **Which key (corrected 2026-12-11, RateHawk feedback point 5):** the
  production DB was loaded and refreshed with the **website's production
  key** through the relay, not the app's sandbox key 973. The sandbox DB
  (sandbox.hotels/sandbox.rooms) was loaded once on 2026-08-26 with key 973
  (`import_sandbox_hotels.py`). The nightly job (`run_nightly.js`, Windows
  Task Scheduler on Ray's PC, 03:30 Skopje) **stopped on 2026-10-27**: its
  script lived only on branch `feature/node-hotel-dump-import`, and the job
  failed once the working folder moved to another branch. Restarted
  2026-12-11 (first run in progress, not yet confirmed): the job runs from
  its own worktree (`Mobile-hotel-refresh`), and a third step refreshes the
  sandbox content daily from `hotel/info/dump/` on key 973 (a manual run on
  2026-12-11 succeeded: 742 hotels, 2,737 room groups; RateHawk's sandbox
  dump is dated 2026-09-08). Last loads: production 2026-10-27, sandbox
  2026-08-26 then 2026-12-11. The incremental dump only carries the previous
  day's changes, so the production DB needs one full reload to catch up on
  2026-10-27 to 2026-12-11. When the mobile production key is issued, the
  job must switch to that key (it uses the website's key today) and leave
  from the whitelisted IP. The permanent server-side job is Hristijan's.
- **Regions:** resolved live with `search/multicomplete/` (production); a
  `region_names` lookup table serves typeahead **[code]**.
- **Room static data:** room images/amenities matched to each rate's room
  group by **all fields of `rg_ext`** (class, quality, sex, bathroom,
  bedding, family, capacity, club, bedrooms, balcony, view, floor), from the
  sandbox dump's room groups for sandbox searches and the production dump's
  for production (Chat `api/hotel-rooms.js`, 2026-12-11, RateHawk feedback
  point 6). Was: normalized `room_name`. Rates with no matching group show no
  photos rather than another room's.
- **Reviews:** `hotel/reviews/dump/` (sandbox: 36 rated hotels, 26 reviews),
  shown as the guest rating and review count **[code]**.

## 7. IP whitelisting
Not needed for the sandbox. Production calls go through the static-IP relay
(`RATEHAWK_PROXY_URL`) **[code]** — relay health must be confirmed before
production testing **[DECISION/ops]**.

**Gaps found 2026-12-11 (RateHawk feedback point 2, "every call must leave
from 63.185.27.197"):**
- Sandbox calls go directly from Vercel (dynamic IPs, plus 71.120.186.208
  for scripts). Only production goes through the relay. RateHawk read this
  correctly.
- In production, `/hotel/order/info/`, `/hotel/order/cancel/` and
  `/hotel/info/` (the hotel's important information, added 2026-12-11) are **not
  on the relay's allowlist** (`Chat/infra/vpn-relay/relay.js`
  `ALLOWED_PATHS`), so they would be refused. Voucher and invoice downloads
  (`getDocumentPdf`) are hardwired to the sandbox host and bypass the relay
  (GET + binary PDF, which the relay can't forward yet).
- Two relays answer today: `63-185-27-197.sslip.io` (requires auth on
  `/_health`) and `44-233-146-154.sslip.io`, whose VPN tunnel leaves from
  **66.94.120.165**, not 63.185.27.197. The nightly dump job uses the
  44.233 relay. Which relay production Vercel uses (`RATEHAWK_PROXY_URL`)
  is not confirmed (Ray can't confirm, 2026-12-11).
- Both IPs were whitelisted by RateHawk for production keys 11492 and 16066
  (ticket APIR-55803, 2026-09-04). 63.185.27.197 is the original AWS relay,
  whose AWS account was never found. The VPN relay that replaced it
  (Sept 2026) leaves from 66.94.120.165. So the reply to point 2 should
  probably name **66.94.120.165** as the address production calls leave
  from. Confirm `RATEHAWK_PROXY_URL` first.

## 8. Fresh scenario run (2026-09-28, sandbox key 973)

`Chat/scripts/test-ratehawk-scenarios.js`, two passes (the second retried
the failures with ~17 min of status polling).

| # | Scenario | Result | order_id / partner_order_id |
|---|---|---|---|
| 1 | Multiroom (2A+child 3 / 2A+children 1,5,17) | ok | 100070849 / balkanea-cert-1790611129050-multiroom (also 100070843 via the app's handlers) |
| 2 | Uzbekistan residency | ok | 100070855 / balkanea-cert-1790611337814-uzbekistan |
| 3 | Children, Monaco residency (0y, 17y) | **failed 3×** — `rate_not_found` right after a successful prebook (form, then finish). Passed on 2026-08-24 (100051193) | 100070883 / balkanea-cert-1790611905749-children |
| 4 | Prebook +10% (Rosa Bell) | ok | 100070861 / balkanea-cert-1790611453004-priceincrease |
| 5 | unknown → success | ok (2nd pass; 1st pass `rate_not_found` at form) | 100070889 / balkanea-cert-1790612008948-unknown_success |
| 6 | unknown → soldout | error `soldout` (expected) | 100070879 / balkanea-cert-1790611747643-unknown_soldout |
| 7 | unknown ×2 → book_limit | **not reproduced** — both passes `rate_not_found` at finish → `booking_finish_did_not_succeed`. Passed on 2026-08-24 (book_limit after ~15 min) | 100070891 / balkanea-cert-1790612089284-unknown_book_limit |

`rate_not_found` appeared on the same Conrad room that booked fine in the
other scenarios, during a day of sandbox instability (HTTP 522s, 20–40 s
responses). **Ask RateHawk** whether the sandbox rates for scenarios 3 and 7
changed, or submit the 2026-08-24 order ids for those two.

## 9. Before production (deploy checklist)
1. Merge + deploy Chat PRs (#2, then #3) **before** any app build — an app
   build against the old backend loses Nea and sandbox routing.
2. Chat Vercel env: `ANTHROPIC_API_KEY` set for Preview **and** Production.
3. Ship the app build (Mobile PRs #1, #2).
4. **Rotate the Anthropic key after testers have the new build** (Ray,
   2026-09-29) — every earlier build contains it. Then remove
   `EXPO_PUBLIC_CLAUDE_API_KEY` from Mobile `.env` and EAS.
5. Add a real per-IP rate limit on `/api/nea-chat` before production traffic.
6. Switching the app to test production later: `EXPO_PUBLIC_RATEHAWK_ENV=test-production`.

## 10. Sandbox test-case run, 2026-09-29 (all 7 behave as expected)

These ran against api-sandbox.worldota.net with key 973, using the 5-step flow: search, prebook, booking form, finish, status poll. They were run with a direct test script, not through the app's UI.

| Test case | Order ID | Result |
|---|---|---|
| Multi-room (mixed adults and children) | 100072071 | ok |
| Children, Monaco residency | 100072075 | ok |
| Uzbekistan citizenship | 100072083 | ok |
| Prebook 10% price increase (Rosa Bell Motel) | 100072085 | ok |
| Unknown error, then success | 100072089 | ok after retries |
| Unknown error, then soldout | 100072091 | failed with `soldout` (expected) |
| Unknown error, then book_limit | 100072093 | failed with `book_limit` (expected) |

On 9/28 the Monaco and book_limit cases failed with `rate_not_found`. That was a temporary sandbox problem, and they pass on this rerun.

## 11. Booking step (drafted 2026-11-16 from the code on main)

Order of calls in the app: `prebook` (when the booking screen opens) →
`order/booking/form/` (when the guest taps Pay, before any charge) → guest
pays on Balkanea's Bankart card page, which places a **hold** on the card
(preauthorize; nothing is captured yet) → `order/booking/finish/` → poll
`order/booking/finish/status/` → when RateHawk's answer is final, the backend
**captures** the hold (`ok`) or **voids** it (any final error). If nothing
settles the hold within 20 minutes, the Bankart plugin voids it automatically.

- **Single success signal:** `status: "ok"` from
  `/order/booking/finish/status/`, and nothing else **[code]**
  (`Chat/lib/ratehawk.js` `getBookingStatus`; capture happens in
  `api/ratehawk-book-status` → `settleForOrder`). An `ok` from
  `/booking/finish/` only starts the status polling.
- **Webhook:** none registered. We rely on status polling **[code]**.
- **Booking timeouts:**
  - Booking requests (`form`, `finish`, `cancel`, `order/info`): **45 s** in
    every environment; each status poll: 12 s **[code]** (balkanea-lead-webhook
    #25, 2026-11-16).
  - Status polling: every 5 s for up to 45 attempts, so **expected 90–140 s
    and maximum 225 s** in the app **[code]**. After that, the guest sees
    "still waiting for the hotel; your card has a hold, not a charge", and
    the backend job keeps checking every minute until 20 minutes after payment
    (note B).
- **`user.email` on `/booking/finish/`:** admin@balkanea.com, Balkanea's
  shared business inbox, never the guest's (`RATEHAWK_USER_EMAIL` in
  `Chat/api/ratehawk-book.js`, decided 2026-11-17) **[code]**. The guest
  receives Balkanea's own confirmation email with the RateHawk voucher attached.

### Error-handling matrix

"Hold" = the guest's card authorization. The guest is never charged unless
RateHawk returns `ok`.

**`/order/booking/finish/`**

| Response | Backend logic | Guest sees |
|---|---|---|
| `ok` | Start polling `/finish/status/` | "Confirming with the hotel…" progress bar |
| 5xx | Treated as "outcome not known": continue to status polling, no failure reported | Progress bar |
| `timeout` | Same as 5xx: continue to status polling | Progress bar |
| `unknown` | Same as 5xx: continue to status polling | Progress bar |
| `booking_form_expired` | Final: the order was not created. Void the hold at once | "The hotel could not confirm this room, so your card was not charged. The temporary hold has been released." |
| `rate_not_found` | Final: the order was not created. Void the hold at once | Same as `booking_form_expired` |
| `return_path_required` | Final: the order was not created (we never use 3-D Secure at RateHawk, so this is not expected). Void the hold at once | Same as `booking_form_expired` |

**`/order/booking/finish/status/`**

| Response | Backend logic | Guest sees |
|---|---|---|
| `ok` | **Final success.** Capture the hold, save the RateHawk order id, send the voucher email | "Booking confirmed!" with the confirmation code and hotel reference |
| `processing` | Keep polling every 5 s (progress percent is shown) | Progress bar |
| `timeout` | Not final: keep polling | Progress bar |
| `unknown` | Not final: keep polling | Progress bar |
| 5xx | Not final: keep polling (one failed check never ends the wait) | Progress bar |
| `block` | Final failure: void the hold | "The hotel could not confirm this room, so your card was not charged. The temporary hold has been released." |
| `charge` | Final failure: void the hold | Same as `block` |
| `3ds` | Final failure: void the hold | Same as `block` |
| `soldout` | Final failure: void the hold | Same as `block` (verified with test case 6) |
| `provider` | Final failure: void the hold | Same as `block` |
| `book_limit` | Final failure: void the hold | Same as `block`. In the 2026-11-17 sandbox run it arrived 184 s after the successful `/booking/finish/`, inside the app's 225 s poll. Production cut-off: **180 s** from the successful `/booking/finish/` response (confirmed by Ray 2026-12-11). If the app is closed, the background job (note B) voids the hold |
| `not_allowed` | Final failure: void the hold | Same as `block` |
| `booking_finish_did_not_succeed` | Final failure: void the hold | Same as `block` |

**Note A (fixed 2026-11-16):** a final `/booking/finish/` error
(`booking_form_expired`, `rate_not_found`, `return_path_required`, and
`invalid_params`, which means the order was not created) voids the hold at
once, and the app shows "not charged" (balkanea-lead-webhook #24, Mobile #22).

**Note B (fixed 2026-11-16):** the hold no longer depends on the app staying
open. A backend job (`api/settle-holds.js`, Vercel cron every minute) checks
every hold that is still open 6 minutes after authorization, using
`/finish/status/`:
- `ok`: capture the hold, save the order id (`/order/info/`), and email the
  voucher.
- Final error: void the hold.
- No order after 12 minutes (the app closed before finish): void the hold.
- Still processing at 17 minutes: alert ops, because the hold auto-voids at
  20 minutes.

Verified 2026-11-16: the guest paid and closed the app on "Confirming". The
job saw `ok` 6 minutes later and captured the hold (pay_pf66282af4e54474a8c1cad9,
order 100108703).

Remaining edge case: if RateHawk confirms after the 20-minute auto-void, the
payment cannot be captured. Ops get the 17-minute alert and either send a new
payment link or cancel the order.

## 12. Post-booking

- **`/order/info/`:** called once per confirmed booking by the background
  job (`Chat/api/settle-holds.js`, every minute), **at least 6 minutes after
  payment and only after RateHawk returned `ok`** (the booking is captured
  only then). It confirms the final status and saves RateHawk's order id
  (2026-12-11, RateHawk feedback point 11; before this it ran only when the
  job itself captured a hold). The ops dashboard's on-demand "RateHawk sync"
  (`Chat/api/admin-bookings.js`, action `ratehawk_sync`) also uses it.
- **`user.phone` on `/booking/finish/`:** the fixed corporate number
  **+389 70 383 767** (Balkanea's support line), the same on every booking,
  never the guest's (2026-12-11, RateHawk feedback point 10). The script's
  12124567899 was a test value. `user.email`: admin@balkanea.com.
- **Documents:** voucher and invoice from
  `order/document/voucher/download/` and `order/document/info_invoice/download/`,
  retried for about 35 s after confirmation (they generate asynchronously),
  then emailed to the guest. The voucher can also be opened from the booking
  in the app **[code]**.
- **Cancellation:** `/order/cancel/` from the app's booking screen (signed-in
  owner only). The booking is marked **refund due** and ops refund the card in
  Bankart by hand, using the penalty RateHawk returns **[code]**.

## 12a. 2026-11-13 app bookings (iPhone, TestFlight, sandbox)

| Test | partner_order_id | RateHawk order | Result |
|---|---|---|---|
| 1 room, 2 adults (Conrad LA) | pay_pbef2583a701d46379bba93c | 100106609 | completed; hold captured |
| 2 rooms, same type, children 3 / 1, 2, 17 (Conrad LA) | pay_pc7faf43acced41eda810a03 | 100107135 | completed; hold captured |

Note on the partner_order_id: in the app it is `pay_` followed by 24
characters, and it is also the Bankart payment reference. Test cases 5–7 use
special suffixes the app cannot produce, so they were run by script.

## 12b. Latest script run of all 7 test cases (2026-11-13, sandbox key 973)

These are the partner_order_ids to submit.

| Test case | partner_order_id | Order | Result |
|---|---|---|---|
| Multi-room | balkanea-cert-1794579189397-multiroom | 100106561 | ok |
| Children, Monaco residency | balkanea-cert-1794579344443-children | 100106563 | ok |
| Uzbekistan residency | balkanea-cert-1794579437544-uzbekistan | 100106565 | ok |
| Prebook +10% (Rosa Bell) | balkanea-cert-1794579531349-priceincrease | 100106567 | ok |
| unknown, then success | balkanea-cert-1794579624156-unknown_success | 100106569 | ok |
| unknown, then soldout | balkanea-cert-1794579675727-unknown_soldout | 100106573 | soldout (expected) |
| unknown ×2, then book_limit | balkanea-cert-1794579727083-unknown_book_limit | 100106575 | book_limit (expected; confirmed by a later status check) |
