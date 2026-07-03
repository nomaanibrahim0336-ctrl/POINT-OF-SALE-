import { useState } from "react";
import { usePos } from "../store/PosContext";
import HeldOrdersModal from "./HeldOrdersModal";
import CheckoutModal from "./CheckoutModal";
import type { DiscountType } from "../types";

interface Props {
  appointmentId?: string;
  onCheckoutClosed?: () => void;
}

export default function ActionBar({ appointmentId, onCheckoutClosed }: Props = {}) {
  const { state, dispatch, totals } = usePos();
  const [discountOpen, setDiscountOpen] = useState(false);
  const [discountType, setDiscountType] = useState<DiscountType>(state.cart.orderDiscount.type);
  const [discountValue, setDiscountValue] = useState(state.cart.orderDiscount.value);
  const [heldOpen, setHeldOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const hasItems = state.cart.lines.length > 0;

  function applyDiscount() {
    dispatch({ type: "SET_ORDER_DISCOUNT", discountType, value: discountValue });
    setDiscountOpen(false);
  }

  return (
    <div className="action-bar">
      <button className="btn secondary" disabled={!hasItems} onClick={() => setDiscountOpen(true)}>
        % Discount
      </button>
      <button
        className="btn secondary"
        disabled={!hasItems}
        onClick={() => dispatch({ type: "HOLD_ORDER" })}
      >
        Hold Order
      </button>
      <button className="btn secondary" onClick={() => setHeldOpen(true)}>
        Park Sale ({state.heldOrders.length})
      </button>
      <button
        className="btn danger"
        disabled={!hasItems}
        onClick={() => dispatch({ type: "CLEAR_CART" })}
      >
        Void
      </button>
      <button className="btn primary tender" disabled={!hasItems} onClick={() => setCheckoutOpen(true)}>
        Tender / Pay — ${totals.grandTotal.toFixed(2)}
      </button>

      {discountOpen && (
        <div className="modal-overlay" onClick={() => setDiscountOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Order Discount</h3>
            <div className="discount-form">
              <label>
                <input
                  type="radio"
                  checked={discountType === "none"}
                  onChange={() => setDiscountType("none")}
                />
                None
              </label>
              <label>
                <input
                  type="radio"
                  checked={discountType === "percent"}
                  onChange={() => setDiscountType("percent")}
                />
                Percent off
              </label>
              <label>
                <input
                  type="radio"
                  checked={discountType === "amount"}
                  onChange={() => setDiscountType("amount")}
                />
                Fixed amount off
              </label>
              {discountType !== "none" && (
                <input
                  type="number"
                  min={0}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Number(e.target.value))}
                  placeholder={discountType === "percent" ? "e.g. 10" : "e.g. 5.00"}
                />
              )}
            </div>
            <div className="modal-actions">
              <button className="btn secondary" onClick={() => setDiscountOpen(false)}>
                Cancel
              </button>
              <button className="btn primary" onClick={applyDiscount}>
                Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {heldOpen && <HeldOrdersModal onClose={() => setHeldOpen(false)} />}
      {checkoutOpen && (
        <CheckoutModal
          appointmentId={appointmentId}
          onClose={() => {
            setCheckoutOpen(false);
            onCheckoutClosed?.();
          }}
        />
      )}
    </div>
  );
}
