# EzyHotels Portal — Prototype Handoff

This folder holds a click-through HTML/CSS/JS prototype of the EzyHotels.com portal
(Owner / Manager / Admin / Support / Super Admin), built iteratively in a Claude session.
It is **prototype-only** — no real `quicknestportal`/`quicknestserver` code has been
changed from this work. This doc exists so a new Claude session (e.g. on a different
machine) can pick up the work with full context, since Claude's memory files are
local to the machine they were written on and do not travel with git.

## Where to look

- `ezyhotels-portal-prototype.html` — the current prototype, as a standalone file you
  can open directly in a browser. This is a snapshot of the live version; the
  canonical, always-current copy is the published Artifact:
  **https://claude.ai/artifact/RtwqiZC6X3h7yHrkWndGZg** (currently v14 as of this
  commit — check the Artifact for anything published after this snapshot was taken).

## How it's built

Single self-contained HTML file: inline `<style>` + `<script>`, hash-based routing
(`location.hash`), role-based nav via `data-role` attributes gated by a
`ROUTES_BY_ROLE`/`DEFAULT_ROUTE`/`AVATAR` config object. Light theme only (brand
accent `#F05A00`), no dark mode anywhere by design. Shared helpers: `badge()` +
`BADGE_CLASS` for status pills, `reviewSection()`/`dr()`/`docRow()`/`photoGrid()`/
`chipRow()`/`timelineList()` for drawer detail composition, `table-layout:fixed` +
`<colgroup>` for every data table (exactly one flexible column per table, fixed px
widths elsewhere — this fixed a real header-misalignment bug found during the build).

## What's built so far (roles → key screens)

- **Owner**: Dashboard (multi-property switcher: All Properties ↔ per-property),
  Bookings, Availability (hourly/day-wise calendar), Rooms, **Pricing rules**
  (surge/dynamic pricing: weekday/weekend/festival/peak/special-event/last-minute),
  Analytics, Reviews, Payouts (commission + TDS, itemized per booking, CSV/Excel/PDF
  export), Disputes, Notifications, Settings (incl. 3-tier cancellation policy),
  Onboarding (7-step wizard, 11 property categories).
- **Manager**: scoped to one property, zero financial visibility, check-in/check-out
  (not cancel), housekeeping status cycling.
- **Admin**: Verification (full KYC/photo/document review queue), Properties,
  Bookings (now with guest↔owner messaging thread, read-only "Monitoring" view),
  Payouts, Disputes (with SLA target badges), Reviews, Users, Analytics.
- **Support**: Dashboard, Tickets (SLA target badges: green/amber/red vs. the
  business's own response-time targets), User lookup.
- **Super Admin**: Dashboard, **Geography** (two tabs: sortable Top-rankings table
  default, expandable State→District→City tree as a secondary "Browse by state" tab,
  with a search-jump box), Admin Users, **Coupons** (also carries the repeat-guest
  auto-discount — deliberately not a separate loyalty module), Settings (commission %,
  now 10% not 15%, framed as configurable).

## Business-model facts locked into the prototype

- **Commission: 10%** (not 15% — explicitly changed per the CEO's business model;
  shown as configurable in Super Admin Settings even though prototype-only).
- **Settlement: "usually same day"** (not a fixed weekly cadence — per the CEO's own
  script, hedged because real same-day settlement depends on payment mode/bank
  processing).
- **Property categories: 11** — Hotel, Resort, Villa, Guest House, Farm House,
  Homestay, PG Accommodation, Lodge, Dormitory, Banquet & Wedding Plaza, Other.
- **Brand color: `#F05A00`**, tagline "Pay Less, Stay More" — this is the locked
  brand (see note below on a recent conflicting document).

## Open decisions already made (don't re-litigate these without reason)

From reviewing two CEO-provided developer-handoff PDFs (`2. Specification.pdf` and
`1.Control Panel.pdf` — describing a much bigger "CEO & Super Admin Dashboard" with
16 modules, aimed at a real, database-connected build, not a mock-up):

1. **Brand color**: those PDFs specify `#FF8F00`. Decision: **keep `#F05A00`** — the
   PDFs were written without full brand context; the locked color stays.
2. **CEO as a role**: those PDFs want CEO and Super Admin as two independent
   accounts/logins/audit-trails at the same permission level, for individual
   attribution. Decision: **do not add a separate CEO role** — keep one Super Admin
   role in the prototype.
3. **Scope track**: those PDFs frame this as ready for real engineering (gap analysis
   against the ~70%-complete real codebase, cost estimate, etc.). Decision: **keep
   building in the prototype first** — this is not yet a signal to start real
   `quicknestserver`/`quicknestportal` code changes.

## Gaps identified from those PDFs, not yet built (proposed, not started)

- Employee & Department Management (internal staff accounts, departments,
  designations, permission assignment — distinct from Admin Users, which is
  department-admin accounts).
- Security & Audit screen (login history, tamper-resistant audit log with
  actor/timestamp/before-after, active session list + revoke).
- Marketing & Notifications (email/SMS/WhatsApp/push campaign list + templates).
- Website & Content Management (banners, service categories).
- A unified CEO-style financial summary on Super Admin Dashboard (Gross Booking
  Value / Net Commission / Refunds / Gateway charges / Outstanding settlements /
  Opex / Net profit as one rollup, rather than scattered KPIs).
- GST as its own line in payout breakdowns (currently only Commission + TDS shown).
- Executive controls in Super Admin Settings: maintenance-mode toggle, "disable new
  bookings" switch (without taking the whole site offline), refund/payout approval
  threshold with "needs additional approval above ₹X".
- Bank-detail-change re-verification + change history.

**Next step, as last discussed**: user was asked whether to build all of the above in
one pass or sequence it (Employee Management + Security/Audit first, since those are
closer to the PDFs' own P0/P1 priority split) — no answer yet when this was committed.

## How this prototype gets edited/published (established workflow)

1. Edit the HTML directly (it's one file — use grep/search to find anchors rather
   than reading it all at once, it's ~2700 lines).
2. For local browser testing: copy to a working directory, add a `<meta
   charset="utf-8">`-wrapped sibling copy (the live Artifact injects charset
   automatically; a bare local file doesn't, which mojibakes ₹/– during local testing
   only), serve via a temporary local static server entry, test, then **remove the
   temporary server config and test files again before finishing** — this has been
   the standing discipline all along.
   - Note: in this environment, starting a local python `http.server` via the
     browser-preview tool got blocked by the session's auto-mode permission
     classifier ("Undermining Oversight") on the last build round. If that recurs,
     verify via direct DOM/event-dispatch testing instead (load the file, force the
     relevant view visible, dispatch real click/keydown events) rather than fighting
     the classifier.
   - Mobile-width testing: the browser pane's `resize_window` tool has been
     unreliable at narrow widths in this environment; the reliable workaround is
     injecting a same-origin `<iframe style="width:375px">` and testing
     `scrollWidth`/`matchMedia` against the iframe's own `contentDocument`/
     `contentWindow`.
3. Publish via the Artifact tool to the existing URL (same `url:` each time, so it
   stays one artifact with version history) — **not** to a new artifact.
4. This file should be re-copied from the live Artifact (or the editing session's
   working copy) whenever this repo's copy is meaningfully behind — it's a snapshot,
   not the source of truth; the Artifact URL is the source of truth.
