# OmniPOS Backend

Node.js + TypeScript + Fastify + PostgreSQL implementation covering the core
POS engine plus Retail and Restaurant business-segment adaptations.

## Setup

```bash
cd backend
npm install
cp .env.example .env      # edit DATABASE_URL / JWT_SECRET as needed
npm run migrate            # applies SQL migrations in src/db/migrations
npm run seed                # seeds a retail demo organization, store, users, catalog, customers
npm run seed:restaurant     # seeds a restaurant demo organization, menu, and floor plan
npm run dev                  # starts the API on http://localhost:3000
```

Both seed scripts print demo login credentials (password and PIN).

## Verified end-to-end

**Core / Retail**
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

**Restaurant**
- `GET/POST /api/v1/tables`, `PUT /api/v1/tables/:id` — floor plan + table status
- `POST /api/v1/tables/:id/sessions` — opens a dining session, marks the table occupied
- `POST /api/v1/table-sessions/:id/order` — creates the order on the first call and
  appends line items + recomputes totals on subsequent calls (multi-round ordering)
- `POST /api/v1/table-sessions/:id/send-to-kitchen` — marks newly-added lines `sent`
- `GET /api/v1/kitchen/orders` — KDS feed (sent/preparing/ready items, grouped by table)
- `PUT /api/v1/order-line-items/:id/kitchen-status` — bump an item through the kitchen workflow
- `POST /api/v1/table-sessions/:id/close` — closes the session and marks the table
  `dirty`; rejects if the order isn't fully paid
- `POST /api/v1/tables/:id/transfer` — moves an active session to a different table

## What's not built yet

Real card payment and email/SMS provider integrations (both are currently simulated),
offline sync endpoints, gift cards, Salon and Repair mode, and a multi-jurisdiction
tax engine. See the root README's phase breakdown.

## Schema

- `001_init.sql` — core DDL: organizations, stores, roles, users, refresh_tokens,
  customers, categories, products, product_variants, modifier_groups/options,
  orders, order_line_items, payments, inventory_transactions
- `002_loyalty_credit_discounts.sql` — loyalty_ledger, store_credit_ledger,
  discount_codes, receipts
- `003_restaurant_mode.sql` — restaurant_tables, table_sessions, plus
  `orders.table_session_id` and course/kitchen-status columns on order_line_items
