# OmniPOS

Universal Point of Sale system.

## Status: All four business segments — Retail, Restaurant, Salon, Repair — fully wired

- `backend/` — Node.js/TypeScript/Fastify/PostgreSQL API: organizations, stores,
  users/roles (PIN + password auth via JWT), customers, product catalog with
  variants, the modifier engine, orders/payments (cash, simulated card, store
  credit), inventory deduction, loyalty points, store credit, discount codes,
  digital receipts, reporting, restaurant tables/dining sessions with a kitchen
  order flow, salon service providers and appointment booking, and — new —
  repair-shop work orders with a device-tracking status pipeline.
  See `backend/README.md`.
- `frontend/` — the client adapts at login based on the organization's
  `business_type`:
  - **Retail** — product grid, cart, variant/modifier picker, cash/card/store-credit
    checkout, discount codes, loyalty redemption, manager reports, PIN quick-switch.
  - **Restaurant** — a floor plan of tables, multi-round table ordering (add
    items over several visits to the same tab), "Send to Kitchen", a live
    Kitchen Display System, and "Pay & Close Table".
  - **Salon** — a per-provider daily appointment calendar, a booking flow with
    conflict detection, and a walk-in/checkout cart that auto-fills from a
    booked appointment's services (with retail product upsell) and reuses
    the same cash/card/discount/loyalty checkout as Retail.
  - **Repair** — a Kanban board of work orders by status, a device-intake
    form, and a work order screen for adding parts/labor over multiple visits
    before "Pay & Deliver".

Verified end-to-end in a browser against a live Postgres-backed API for all
four modes: a retail cash/card/store-credit sale with a discount code and
loyalty redemption; a full restaurant service loop (open a table, order two
rounds, send to the kitchen, bump the KDS ticket through preparing/ready/served,
pay, table flips to "needs cleaning"); a full salon loop (book an appointment,
see it conflict-check and render on the per-stylist calendar, check it out
into a cart pre-seeded with its services, add a retail upsell item, pay, and
watch the appointment fade to "completed"); and a full repair loop (intake a
device, add a diagnostic fee, progress through diagnosing → in progress,
add a part, pay, and watch the ticket auto-flip to "delivered" with the
part's inventory deducted).

## What's implemented

**Core (all modes)**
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

**Salon Mode**
- Daily calendar with one column per service provider (stylist), appointment
  blocks positioned by start time and colored per provider
- Booking a service computes appointment duration from the sum of the
  selected services' `duration_minutes` and rejects overlapping bookings for
  the same provider
- "Check Out" on an appointment seeds a cart with its services (and its
  customer), where retail products can be added before paying with the same
  cash/card/discount/loyalty checkout as Retail Mode; on full payment the
  appointment is marked "completed" and linked to the order
- Walk-in sales use the same catalog/cart without an appointment

**Repair Mode**
- Kanban board of active work orders (Checked In, Diagnosing, Awaiting Parts,
  In Progress, Ready for Pickup), one card per ticket with customer/device/
  days-in-shop/running total
- Intake form captures device type/brand/model/serial number, condition,
  accessories received, and the reported problem
- Adding parts/labor to a ticket works the same way as a restaurant tab or
  salon checkout: the order is created on first use and totals recomputed as
  more items are added across multiple visits/diagnosis stages
- "Pay & Deliver" reuses the cash/card payment flow; on full payment the
  ticket automatically moves to "Delivered" and drops off the active board,
  and any parts used are deducted from inventory

## Running locally

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env      # defaults to a local Postgres at localhost:5432/omnipos
npm run migrate
npm run seed               # retail demo org + catalog + customers
npm run seed:restaurant    # restaurant demo org + menu + tables
npm run seed:salon         # salon demo org + services + stylists
npm run seed:repair        # repair shop demo org + parts + services
npm run dev                 # http://localhost:3000

# 2. Frontend (separate terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173, calls the backend via VITE_API_URL
```

The login screen shows credentials for all four demo organizations — the UI
adapts automatically based on which organization you log into.

## Next phases

- Real card payment integration (Stripe Terminal) — today's card flow is a
  simulated terminal authorization, no real processor is wired up
- Real email/SMS delivery for receipts (today's send is simulated/logged only)
- Offline-first sync (local SQLite, mutation queue, conflict resolution) — the
  biggest remaining piece of the spec, and the last major unbuilt item from
  the original specification
- Gift cards (loyalty points and store credit are done; gift cards are not)
- Multi-jurisdiction tax engine (currently one flat rate per store)
- Course-timing controls and a table-transfer UI action (backend supports both)
- Service-provider availability schedules / blocked time slots (today's
  conflict check only looks at existing appointments, not working hours)
- Customer signature capture and a printed work-order ticket for Repair Mode
