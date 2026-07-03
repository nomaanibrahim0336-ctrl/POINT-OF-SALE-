# OmniPOS

Universal Point of Sale system — Phase 1, frontend-first build.

## Status

This phase delivers a complete, working **Retail Mode** POS client (per spec section 9.1),
built as a React + TypeScript web app so it can run and be verified in any browser. It is
not yet wired to a backend — all product, customer, and order data is in-memory mock data
defined in `frontend/src/data/mockData.ts`.

## What's implemented

- Product grid with category sidebar and live search (name/SKU)
- Barcode entry/scan lookup (adds product or specific variant to cart)
- Variant selection modal (size/color combinations, per-variant stock and price)
- Customer lookup/assignment (search by name/phone/email, walk-in default)
- Cart: quantity stepper, per-line notes, per-line percent discounts, remove line
- Order-level discount (percent or fixed amount)
- Hold Order / Park Sale: park the current cart and resume it later
- Void (clear cart)
- Tender / Pay: cash payment with quick-cash buttons, exact-amount button, and
  change-due calculation
- Itemized receipt with subtotal/discount/tax/total, cash tendered, change due,
  and loyalty points earned display

This satisfies the Phase 1 milestone: a complete cash sale can be processed
end-to-end on a single device (search or scan a product → add to cart → assign
a customer → tender cash → receive change → print/view receipt).

## Running locally

```bash
cd frontend
npm install
npm run dev
```

Then open the printed local URL (default `http://localhost:5173`).

## Next phases

- Backend (Node.js/TypeScript + Fastify + PostgreSQL) implementing the schema
  and API surface in the OmniPOS spec
- Card payment integration, offline-first sync, receipts via email/SMS
- Restaurant, Salon, and Repair mode UI adaptations
