import { useState } from "react";
import { usePos } from "../store/PosContext";
import { useAppData } from "../store/AppDataContext";
import { createOrder, payOrderCash } from "../api/api";
import { ApiError } from "../api/client";
import type { CompletedOrder } from "../types";
import ReceiptModal from "./ReceiptModal";

const QUICK_CASH = [5, 10, 20, 50, 100];

export default function CheckoutModal({ onClose }: { onClose: () => void }) {
  const { state, dispatch, totals } = usePos();
  const { store } = useAppData();
  const [tendered, setTendered] = useState("");
  const [completedOrder, setCompletedOrder] = useState<CompletedOrder | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tenderedNum = parseFloat(tendered) || 0;
  const changeDue = Math.max(0, tenderedNum - totals.grandTotal);
  const sufficient = tenderedNum >= totals.grandTotal;

  async function completeSale() {
    if (!sufficient || !store || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const tenderedCents = Math.round(tenderedNum * 100);
      const order = await createOrder({
        storeId: store.id,
        customerId: state.cart.customer?.id,
        orderDiscountPercent: state.cart.orderDiscount.type === "percent" ? state.cart.orderDiscount.value : undefined,
        lines: state.cart.lines.map((l) => ({
          productId: l.productId,
          variantId: l.variantId,
          name: l.name,
          quantity: l.qty,
          unitPriceCents: Math.round(l.unitPrice * 100),
          discountPercent: l.discountPercent,
          note: l.note,
          modifiers: l.modifiers,
        })),
      });
      const paid = await payOrderCash(order.id, Number(order.grand_total_cents), tenderedCents);

      setCompletedOrder({
        id: paid.id,
        orderNumber: `#${paid.order_number}`,
        createdAt: Date.parse(paid.created_at),
        cart: state.cart,
        subtotal: Number(paid.subtotal_cents) / 100,
        discountTotal: Number(paid.discount_total_cents) / 100,
        taxTotal: Number(paid.tax_total_cents) / 100,
        grandTotal: Number(paid.grand_total_cents) / 100,
        amountTendered: tenderedNum,
        changeDue: tenderedCents / 100 - Number(paid.grand_total_cents) / 100,
        paymentMethod: "cash",
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to complete sale. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (completedOrder) {
    return (
      <ReceiptModal
        order={completedOrder}
        onClose={() => {
          dispatch({ type: "CLEAR_CART" });
          onClose();
        }}
      />
    );
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal checkout-modal" onClick={(e) => e.stopPropagation()}>
        <h3>Tender — Cash Payment</h3>
        <div className="totals-row grand">
          <span>Amount Due</span>
          <span>${totals.grandTotal.toFixed(2)}</span>
        </div>

        <label className="field-label">Cash Tendered</label>
        <input
          autoFocus
          className="search-input"
          type="number"
          min={0}
          step="0.01"
          value={tendered}
          onChange={(e) => setTendered(e.target.value)}
          placeholder="0.00"
        />

        <div className="quick-cash-row">
          {QUICK_CASH.map((amt) => (
            <button key={amt} className="chip" onClick={() => setTendered(String(amt))}>
              ${amt}
            </button>
          ))}
          <button className="chip" onClick={() => setTendered(totals.grandTotal.toFixed(2))}>
            Exact
          </button>
        </div>

        <div className="totals-row">
          <span>Change Due</span>
          <span>${changeDue.toFixed(2)}</span>
        </div>

        {error && <p className="error-text">{error}</p>}

        <div className="modal-actions">
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!sufficient || submitting} onClick={completeSale}>
            {submitting ? "Processing…" : "Complete Sale"}
          </button>
        </div>
      </div>
    </div>
  );
}
