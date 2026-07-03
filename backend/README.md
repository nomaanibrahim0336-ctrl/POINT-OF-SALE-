# OmniPOS Backend

Node.js + TypeScript + Fastify + PostgreSQL implementation covering the core
POS engine plus Retail, Restaurant, Salon, and Repair business-segment adaptations.

## Setup

```bash
cd backend
npm install
cp .env.example .env      # edit DATABASE_URL / JWT_SECRET as needed
npm run migrate            # applies SQL migrations in src/db/migrations
npm run seed                # seeds a retail demo organization, store, users, catalog, customers
npm run seed:restaurant     # seeds a restaurant demo organization, menu, and floor plan
npm run seed:salon          # seeds a salon demo organization, services, and stylists
npm run seed:repair         # seeds a repair shop demo organization, parts, and services
npm run dev                  # starts the API on http://localhost:3000
```

All seed scripts print demo login credentials (password and PIN).

## Verified end-to-end

**Core / Retail**
- `POST /api/v1/auth/login` and `/auth/pin-login` issue JWT access + refresh tokens
  (PIN login locks the account after repeated failures)
- `GET /api/v1/products` returns the catalog with variants nested; modifier groups are
  fetched per-product via `GET /api/v1/products/:id/modifier-groups`
- `POST /api/v1/orders` creates an order from cart lines (with optional per-line
  modifiers, a discount code, loyalty points to redeem, and/or an appointmentId),
  computing subtotal/discount/tax/total server-side using the store's tax rate
- `POST /api/v1/orders/:id/payments` (cash, card via `/pay-card`, or `store_credit`)
  records the payment, marks the order paid, deducts inventory, settles the discount
  code's usage count, posts loyalty earn/redeem entries, and completes any linked
  appointment — all in one transaction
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

**Salon**
- `GET/POST /api/v1/service-providers` — list/create providers (linked to a `users` row)
- `GET /api/v1/appointments?storeId=&date=` — day's appointments with nested services
- `POST /api/v1/appointments` — books an appointment; duration is the sum of the
  selected services' `duration_minutes`, and the provider's existing appointments
  are checked for a time overlap before insert
- `PUT /api/v1/appointments/:id` — update status/notes; `DELETE` cancels
- Checkout ties back via `orders.appointment_id` — paying the order in full marks
  the appointment `completed` and records `appointments.order_id`

**Repair**
- `GET /api/v1/work-orders?storeId=&status=` — list tickets, optionally filtered by status
- `POST /api/v1/work-orders` — intake: device type/brand/model/serial number,
  condition, accessories, problem description; assigns a sequential ticket number
- `PUT /api/v1/work-orders/:id` — update status (checked_in → diagnosing →
  awaiting_parts → in_progress → ready_for_pickup → delivered/no_fix) or estimated
  completion date; every status change is appended to `work_order_status_history`
- `POST /api/v1/work-orders/:id/items` — adds parts/labor line items, creating the
  order on first use and recomputing totals on each subsequent call (shares the
  same `recomputeOrderTotals` helper as the restaurant table-tab flow)
- Paying the linked order in full (via the existing `/orders/:id/payments`) marks
  the work order `delivered` automatically and deducts any parts used from inventory

## What's not built yet

Real card payment and email/SMS provider integrations (both are currently simulated),
offline sync endpoints, gift cards, service-provider availability/blocked time slots,
customer signature capture, and a multi-jurisdiction tax engine. See the root
README's phase breakdown.

## Schema

- `001_init.sql` — core DDL: organizations, stores, roles, users, refresh_tokens,
  customers, categories, products, product_variants, modifier_groups/options,
  orders, order_line_items, payments, inventory_transactions
- `002_loyalty_credit_discounts.sql` — loyalty_ledger, store_credit_ledger,
  discount_codes, receipts
- `003_restaurant_mode.sql` — restaurant_tables, table_sessions, plus
  `orders.table_session_id` and course/kitchen-status columns on order_line_items
- `004_salon_mode.sql` — service_providers, appointments, appointment_services, plus
  `orders.appointment_id`
- `005_repair_mode.sql` — work_orders, work_order_status_history, plus
  `orders.work_order_id`
