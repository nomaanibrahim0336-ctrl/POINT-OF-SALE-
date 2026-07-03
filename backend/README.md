# OmniPOS Backend — Phase 1

Node.js + TypeScript + Fastify + PostgreSQL implementation of the Phase 1 foundation:
organizations, stores, users/roles, PIN + password auth, customers, product catalog
(with variants), and orders/payments (cash).

## Setup

```bash
cd backend
npm install
cp .env.example .env   # edit DATABASE_URL / JWT_SECRET as needed
npm run migrate         # applies SQL migrations in src/db/migrations
npm run seed            # seeds a demo organization, store, users, catalog, customers
npm run dev             # starts the API on http://localhost:3000
```

Seed output prints demo login credentials (owner + cashier, both password and PIN).

## Verified end-to-end

- `POST /api/v1/auth/login` and `/auth/pin-login` issue JWT access + refresh tokens
  (PIN login locks the account after repeated failures)
- `GET /api/v1/products` returns the catalog with variants nested; modifier groups are
  fetched per-product via `GET /api/v1/products/:id/modifier-groups`
- `POST /api/v1/orders` creates an order from cart lines (with optional per-line
  modifiers, a discount code, and/or loyalty points to redeem), computing
  subtotal/discount/tax/total server-side using the store's tax rate
- `POST /api/v1/orders/:id/payments` (cash, card via `/pay-card`, or `store_credit`)
  records the payment, marks the order paid, deducts inventory, settles the discount
  code's usage count, and posts loyalty earn/redeem entries — all in one transaction
- `GET/POST /api/v1/customers/:id/loyalty` and `/store-credit` — balance + ledger,
  plus manual adjustment endpoints
- `GET/POST /api/v1/discount-codes` and `/discount-codes/validate` — percent/amount
  codes with usage limits and date ranges
- `POST /api/v1/orders/:id/send-receipt` — simulated email/SMS delivery (logged to a
  `receipts` table; swap in a real provider later)
- `GET /api/v1/reports/*` — sales-summary, sales-by-product, payment-methods,
  end-of-day, low-stock

## What's not built yet

Real card payment and email/SMS provider integrations (both are currently simulated),
offline sync endpoints, gift cards, and the restaurant/salon/repair specific tables.
See the root README's phase breakdown.

## Schema

See `src/db/migrations/001_init.sql` for the core DDL (organizations, stores, roles,
users, refresh_tokens, customers, categories, products, product_variants,
modifier_groups/options, orders, order_line_items, payments, inventory_transactions)
and `002_loyalty_credit_discounts.sql` for loyalty_ledger, store_credit_ledger,
discount_codes, and receipts.
