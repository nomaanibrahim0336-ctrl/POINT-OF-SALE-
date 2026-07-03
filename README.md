# OmniPOS

Universal Point of Sale system.

## Status: Retail Mode + Restaurant Mode, both fully wired

- `backend/` — Node.js/TypeScript/Fastify/PostgreSQL API: organizations, stores,
  users/roles (PIN + password auth via JWT), customers, product catalog with
  variants, the modifier engine, orders/payments (cash, simulated card, store
  credit), inventory deduction, loyalty points, store credit, discount codes,
  digital receipts, reporting, and — new — restaurant tables/dining sessions
  and a kitchen order flow. See `backend/README.md`.
- `frontend/` — the client adapts at login based on the organization's
  `business_type`:
  - **Retail** — product grid, cart, variant/modifier picker, cash/card/store-credit
    checkout, discount codes, loyalty redemption, manager reports, PIN quick-switch.
  - **Restaurant** — a floor plan of tables, multi-round table ordering (add
    items over several visits to the same tab), "Send to Kitchen", a live
    Kitchen Display System, and "Pay & Close Table".

Verified end-to-end in a browser against a live Postgres-backed API for both
modes: a retail cash/card/store-credit sale with a discount code and loyalty
redemption; and a full restaurant service loop — open a table, order two
rounds (one with a modifier), send both to the kitchen, watch the ticket
appear on the KDS grouped by table, bump it through preparing/ready/served,
pay the bill, and watch the table flip to "needs cleaning" and back to
available.

## What's implemented

**Core (both modes)**
- Auth: email/password login (JWT access + refresh tokens), PIN login with
  lockout after repeated failures, staff PIN directory endpoint, and an
  in-app PIN quick-switch modal (role-switch without full logout)
- Universal product catalog: variants, the modifier engine (required/optional
  groups, priced options), categories, barcode lookup
- Payments: cash (quick-cash, change due), simulated card terminal (masked
  card + auth code), store credit (balance-checked)
- Loyalty points (earn 1/dollar, redeem at 1¢/point), store credit ledger,
  discount codes (percent/amount, usage limits, date ranges), simulated
  email receipts
- Manager Reports dashboard: sales summary, sales by product, payment
  methods, end-of-day, low stock

**Retail Mode**
- Product grid with category sidebar and live search
- Cart: quantity stepper, per-line notes/discounts, order-level discount,
  hold/park orders
- Full checkout flow with discount code + loyalty + store-credit tender options

**Restaurant Mode**
- Floor plan: color-coded tables (available/occupied/reserved/needs cleaning),
  positioned per the store's layout, live totals on occupied tables
- Opening a table starts a dining session; ordering can happen in multiple
  rounds against the same tab (the order is created on the first round and
  totals recomputed as items are added)
- "Send New Items to Kitchen" marks only the newly-added lines as sent
  (previously-sent items aren't re-sent)
- Kitchen Display System: live ticket board grouped by table/order, ages each
  item, and bumps through sent → preparing → ready → served
- "Pay & Close Table" reuses the cash/card payment flow against the table's
  existing order, then closes the session and marks the table for cleaning
- Table transfer endpoint exists on the backend (not yet wired to a frontend action)

## Running locally

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env      # defaults to a local Postgres at localhost:5432/omnipos
npm run migrate
npm run seed               # retail demo org + catalog + customers
npm run seed:restaurant    # restaurant demo org + menu + tables
npm run dev                 # http://localhost:3000

# 2. Frontend (separate terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173, calls the backend via VITE_API_URL
```

The login screen shows credentials for both demo organizations — sign in
with the retail owner/cashier logins to see Retail Mode, or the bistro
owner/server logins to see Restaurant Mode (the UI adapts automatically
based on which organization you log into).

## Next phases

- Real card payment integration (Stripe Terminal) — today's card flow is a
  simulated terminal authorization, no real processor is wired up
- Real email/SMS delivery for receipts (today's send is simulated/logged only)
- Offline-first sync (local SQLite, mutation queue, conflict resolution) — the
  biggest remaining piece of the spec
- Salon and Repair mode UI + schema additions (Restaurant mode is now done)
- Gift cards (loyalty points and store credit are done; gift cards are not)
- Multi-jurisdiction tax engine (currently one flat rate per store)
- Course-timing controls and a table-transfer UI action (backend supports both)
