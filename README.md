# OmniPOS

Universal Point of Sale system.

## Status

- `frontend/` — a complete, working **Retail Mode** POS client (per spec section 9.1),
  built as a React + TypeScript web app. Currently uses in-memory mock data
  (`frontend/src/data/mockData.ts`); not yet wired to the backend API.
- `backend/` — Phase 1 foundation API: Node.js/TypeScript/Fastify/PostgreSQL, covering
  organizations, stores, users/roles, PIN + password auth, customers, product catalog
  (with variants), and orders/payments (cash). Verified end-to-end (login → browse
  catalog → create order → cash payment → inventory deducted). See `backend/README.md`.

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

- Wire the frontend to the backend API (replace mock data with real HTTP calls)
- Card payment integration, offline-first sync, receipts via email/SMS
- Modifier engine applied at order time, reporting endpoints
- Restaurant, Salon, and Repair mode UI + schema additions
