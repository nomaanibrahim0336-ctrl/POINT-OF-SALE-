# OmniPOS

Universal Point of Sale system.

## Status: end-to-end Retail Mode, fully wired

- `backend/` — Node.js/TypeScript/Fastify/PostgreSQL API: organizations, stores,
  users/roles (PIN + password auth via JWT), customers, product catalog with
  variants, the modifier engine (groups/options, priced and applied at order time),
  orders/payments (cash and simulated card), inventory deduction, and reporting
  endpoints (sales summary, sales by product, payment methods, end-of-day, low
  stock). See `backend/README.md`.
- `frontend/` — a complete **Retail Mode** POS client (React + TypeScript) wired
  to the backend over HTTP: real login, live product/category/customer data,
  variant + modifier selection, cart, cash/card checkout, a manager reports
  dashboard, PIN-based quick user switching, and a receipt built from the
  server's response (real order number, server-computed totals).

Verified end-to-end in a browser against a live Postgres-backed API: sign in →
browse the real catalog → add a product with a priced modifier and a variant
product → assign a real customer → tender cash or card → order and payment
persist in Postgres with correct tax math and inventory deduction → receipt
shows the server-issued order number and (for card) a masked card number and
auth code → reports dashboard reflects the same orders across sales, payment
method, and low-stock views → PIN pad switches the active staff user without
a full sign-out.

## What's implemented

- Auth: email/password login (JWT access + refresh tokens), PIN login with
  lockout after repeated failures, staff PIN directory endpoint, and an
  in-app PIN quick-switch modal (role-switch without full logout)
- Product grid with category sidebar and live search (name/SKU), backed by the API
- Barcode lookup (product or specific variant) via the API
- Variant selection + the universal modifier engine (required/optional groups,
  priced options) in one combined picker
- Customer lookup/assignment via the API (search by name/phone/email, walk-in default)
- Cart: quantity stepper, per-line notes, per-line percent discounts, remove line
- Order-level discount (percent or fixed amount)
- Hold Order / Park Sale (client-side; resumes into the same cart)
- Tender / Pay: cash (quick-cash buttons, exact-amount, change-due) or a
  simulated card terminal (masked card number, generated auth code) — both
  create a real order and payment against the API, deduct inventory
  server-side, and render a receipt from the server's totals
- Manager Reports dashboard: 30-day sales summary, today's end-of-day
  breakdown by payment method, sales by product, payment method totals, and
  low-stock alerts — all live queries against the same database
- Loyalty points: earned automatically on paid orders (1 point per dollar),
  redeemable at checkout (1 point = $0.01), full ledger with balance history
- Store credit: manual issuance, a store-credit tender option at checkout
  (blocked if the balance is insufficient), full ledger with balance history
- Discount codes: percent/amount codes with usage limits and date ranges,
  applied and validated server-side at checkout
- Digital receipts: email a receipt from the receipt screen (simulated
  delivery — logged and returned as sent, no real provider is wired up)

## Running locally

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env      # defaults to a local Postgres at localhost:5432/omnipos
npm run migrate
npm run seed               # prints demo login credentials
npm run dev                 # http://localhost:3000

# 2. Frontend (separate terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173, calls the backend via VITE_API_URL
```

Sign in with the credentials the seed script prints (defaults:
`owner@omnipos.demo` / `OwnerPass123!`).

## Next phases

- Real card payment integration (Stripe Terminal) — today's card flow is a
  simulated terminal authorization, no real processor is wired up
- Real email/SMS delivery for receipts (today's send is simulated/logged only)
- Offline-first sync (local SQLite, mutation queue, conflict resolution) — the
  biggest remaining piece of the spec
- Restaurant, Salon, and Repair mode UI + schema additions
- Gift cards (loyalty points and store credit are done; gift cards are not)
- Multi-jurisdiction tax engine (currently one flat rate per store)
