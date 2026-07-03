# OmniPOS

Universal Point of Sale system.

## Status: end-to-end Retail Mode, fully wired

- `backend/` — Node.js/TypeScript/Fastify/PostgreSQL API: organizations, stores,
  users/roles (PIN + password auth via JWT), customers, product catalog with
  variants, the modifier engine (groups/options, priced and applied at order time),
  orders/payments (cash), inventory deduction, and reporting endpoints
  (sales summary, sales by product, payment methods, end-of-day, low stock).
  See `backend/README.md`.
- `frontend/` — a complete **Retail Mode** POS client (React + TypeScript) wired
  to the backend over HTTP: real login, live product/category/customer data,
  variant + modifier selection, cart, checkout, and a receipt built from the
  server's response (real order number, server-computed totals).

Verified end-to-end in a browser against a live Postgres-backed API: sign in →
browse the real catalog → add a product with a priced modifier and a variant
product → assign a real customer → tender cash → order and payment persist in
Postgres with correct tax math and inventory deduction → receipt shows the
server-issued order number.

## What's implemented

- Auth: email/password login (JWT access + refresh tokens), PIN login with
  lockout after repeated failures, staff PIN directory endpoint
- Product grid with category sidebar and live search (name/SKU), backed by the API
- Barcode lookup (product or specific variant) via the API
- Variant selection + the universal modifier engine (required/optional groups,
  priced options) in one combined picker
- Customer lookup/assignment via the API (search by name/phone/email, walk-in default)
- Cart: quantity stepper, per-line notes, per-line percent discounts, remove line
- Order-level discount (percent or fixed amount)
- Hold Order / Park Sale (client-side; resumes into the same cart)
- Tender / Pay: cash payment with quick-cash buttons, exact-amount button, and
  change-due calculation — the order and payment are created against the real API,
  inventory is deducted server-side, and the receipt reflects the server's totals
- Reporting endpoints (sales summary, sales by product, payment methods,
  end-of-day, low stock) — not yet surfaced in the UI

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

- Card payment integration (Stripe Terminal), offline-first sync
- Surface reporting endpoints in a manager dashboard view
- PIN-based quick user switching in the frontend (backend already supports it)
- Restaurant, Salon, and Repair mode UI + schema additions
