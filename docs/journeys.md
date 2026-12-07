# Journeys — every person, end to end

Companion to `12-user-stories-and-test-cases.md`. That document specifies features; this one
follows **people** — the seven personas who touch Gaerkaanooni — from first contact to last
outcome, names what each of them needs to feel at every step, and records which surface carries it.

Design rule used throughout: **no journey may end in silence.** Every act a person can perform on
this platform must leave them holding something — a receipt, a docket number, a status they can
return to. Silence is where trust in a crowdfunding platform goes to die.

---

## 1 · The Visitor — "What is this, and can I trust it?"

| Step | What they need | Surface |
|---|---|---|
| Land | One line that explains the model | Homepage hero |
| Doubt | Trust mechanics before any ask: screening, money-back, audited ledger | `TrustStrip`, `HowItWorks` |
| Browse | Open matters with progress + deadlines | `/` docket (`§ I`) |
| Judge | Full story, stage stamp, updates, supporters | `/campaigns/[id]` |
| Verify the model | Money rules in plain language | `/about` |

**Shipped before this build.** The strongest journey in the product.

---

## 2 · The Backer — "Where is my ₹500 now?"  *(rebuilt this round)*

Before: the journey **died at the receipt**. Payment succeeded → thank-you box → nothing. Pledges
were recorded against `'anonymous'` even for signed-in citizens; there was no way to see what you
owed, what was escrowed, or what was refunded.

The rebuilt journey:

1. **Decide** — case page shows fee split up front (5% inclusive, never on top).
2. **Commit** — pledge created *attributed to the citizen* when signed in
   (`backCase(backerId = session user)`); anonymous pledges still work, unattributed.
3. **Pay** — Razorpay (or sandbox checkout) → capture writes the ledger entry.
4. **Hold** — done screen links straight to **your docket**: `View your docket →`.
5. **Return, any time** — `/my` shows every pledge as a stamped record:
   - `IN ESCROW` — charged only if the goal lands; full refund on a miss.
   - `CAPTURED` — net amount on the case ledger, exactly as the receipt promised.
   - `REFUNDED` — money returned; the ledger says so.
   Each card repeats the audited split (gross − 5% fee = net to case) so the promise made at
   payment time can be checked forever.
6. **Follow without money** — follows are also attributed to the citizen; `/my` lists followed
   cases with live stage pills.

Surfaces: `app/my/page.tsx` (+ `getBackerDocket` in `@pil/db`), session-aware back/follow routes,
BackForm done state, Nav "My docket".

---

## 3 · The Referrer — "I know someone who needs a hearing"  *(built this round)*

Before: submit → "we have received your referral" → **dead air**. The GTM plan calls referrals a
first-class track (`/refer`) but the URL didn't exist, and the referrer could never learn whether
their friend was ever contacted — the single question they carry.

The built journey:

1. **Discover** — homepage `§ IV · Help someone else be heard` band, footer links.
2. **File** — `/refer` (redirects to `/submit?for=other`), consent-gated contact, dignity-first copy.
3. **Leave holding proof** — success screen issues a **docket number** `GAER-XXXX-XXXX`
   (unconfusable alphabet: no 0/O/1/I). The number tracks *the matter*, never the person.
4. **Follow without an account** — `/refer/track`: enter the number, see a four-step progress desk
   (`RECEIVED → REACHED OUT → ASSISTED → CLOSED`) mirroring the staff triage states exactly.
5. **Privacy contract, enforced by shape** — the tracking endpoint can only return `{status,
   createdAt}`; name, matter, region and contact are structurally unreachable. Rate-limited per IP
   and per code. A wrong number yields "no match", not an error page.

Surfaces: `Referral.trackingCode` (+ migration), `generateReferralTrackingCode`,
`getByTrackingCode`, `/api/referrals/track`, `TrackReferral`, `/refer`, `/refer/track`,
intake success panel, staff triage list shows the code (phone handshakes).

---

## 4 · The Person in Danger — "They are demolishing right now"

1. **Reach us in crisis** — `/response`, no account, minimal fields, anonymity honoured.
2. **Hand over** — done screen now says what actually happens next: ground verification by a
   volunteer lawyer, same-channel reply if we can act, registry number + audited trail once action
   begins — and an explicit promise that silence means deliberateness, never neglect.
3. **See the outcome publicly** — dispatched matters publish with the response-fund stamp.

*(Done-state copy rebuilt this round; dispatch flow pre-existing.)*

---

## 5 · The Volunteer Lawyer — "I'll give my licence, carefully"

Signed out → pitch + commitments → apply → under review / rejected (re-apply) → approved →
engagement workspace: browse matters, request cases within capacity, log hours toward pro-bono
certificates. **Shipped complete** (`/volunteer` four-state machine, admin queues).

## 6 · The Intern / Case Manager — "Keep the pipeline honest"

Submit → screen → publish → cadence-guarded updates → refunds/finalisation with sign-off limits.
Console merged into one ops view. **Shipped complete.**

## 7 · The Admin — "Answer for every rupee"

Finance summary, response-fund balance, analytics, role changes, full audit log. **Shipped complete.**

---

## Journey gaps deliberately left open (next rounds)

- **Email/push lifecycle** — stage changes should reach followers by channel, not only on `/my`.
  The data now exists (attributed backers/followers) to make this trivial.
- **Submitter's own submission tracker** — a self-submitter today gets screening silence; the
  referral docket-number pattern should extend to campaign submissions.
- **Pledge receipts by email** — the TXN reference exists; delivery does not.
