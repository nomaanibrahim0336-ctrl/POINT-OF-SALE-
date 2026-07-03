import { useState } from "react";
import { usePos } from "../store/PosContext";
import type { CompletedOrder } from "../types";
import ReceiptModal from "./ReceiptModal";

const QUICK_CASH = [5, 10, 20, 50, 100];

let orderSeq = 1000;

export default function CheckoutModal({ onClose }: { onClose: () => void }) {
  const { state, dispatch, totals } = usePos();
  const [tendered, setTendered] = useState("");
  const [completedOrder, setCompletedOrder] = useState<CompletedOrder | null>(null);

  const tenderedNum = parseFloat(tendered) || 0;
  const changeDue = Math.max(0, tenderedNum - totals.grandTotal);
  const sufficient = tenderedNum >= totals.grandTotal;

  function completeSale() {
    if (!sufficient) return;
    orderSeq += 1;
    const order: CompletedOrder = {
      id: `order-${Date.now()}`,
      orderNumber: `#${orderSeq}`,
      createdAt: Date.now(),
      cart: state.cart,
      subtotal: totals.subtotal,
      discountTotal: totals.discountTotal,
      taxTotal: totals.taxTotal,
      grandTotal: totals.grandTotal,
      amountTendered: tenderedNum,
      changeDue,
      paymentMethod: "cash",
    };
    setCompletedOrder(order);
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

        <div className="modal-actions">
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!sufficient} onClick={completeSale}>
            Complete Sale
          </button>
        </div>
      </div>
    </div>
  );
}
