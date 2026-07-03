import { useState } from "react";
import { usePos, lineEffectiveUnitPrice } from "../store/PosContext";
import type { CartLine } from "../types";

export default function Cart() {
  const { state, dispatch, totals } = usePos();
  const { cart } = state;
  const [noteEditing, setNoteEditing] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  function startNote(line: CartLine) {
    setNoteEditing(line.lineId);
    setNoteDraft(line.note ?? "");
  }

  function saveNote(lineId: string) {
    dispatch({ type: "SET_LINE_NOTE", lineId, note: noteDraft });
    setNoteEditing(null);
  }

  return (
    <div className="cart-panel">
      <div className="cart-header">
        <h2>Current Sale</h2>
        {cart.customer && (
          <button className="chip" onClick={() => dispatch({ type: "SET_CUSTOMER", customer: undefined })}>
            {cart.customer.name} ✕
          </button>
        )}
      </div>

      <div className="cart-lines">
        {cart.lines.length === 0 && <p className="muted empty-cart">Cart is empty. Tap a product to add it.</p>}
        {cart.lines.map((line) => (
          <div key={line.lineId} className="cart-line">
            <div className="cart-line-main">
              <div className="cart-line-name">{line.name}</div>
              <button className="remove-btn" onClick={() => dispatch({ type: "REMOVE_LINE", lineId: line.lineId })}>
                ✕
              </button>
            </div>
            <div className="cart-line-controls">
              <div className="qty-stepper small">
                <button onClick={() => dispatch({ type: "INC_QTY", lineId: line.lineId, delta: -1 })}>−</button>
                <span>{line.qty}</span>
                <button onClick={() => dispatch({ type: "INC_QTY", lineId: line.lineId, delta: 1 })}>+</button>
              </div>
              <div className="cart-line-price">
                ${(lineEffectiveUnitPrice(line) * line.qty * (1 - (line.discountPercent ?? 0) / 100)).toFixed(2)}
              </div>
            </div>
            {!!line.modifiers?.length && (
              <div className="muted small cart-line-modifiers">
                {line.modifiers.map((m) => m.name).join(", ")}
              </div>
            )}
            <div className="cart-line-extra">
              <button className="link-btn" onClick={() => startNote(line)}>
                {line.note ? `Note: ${line.note}` : "+ Note"}
              </button>
              <select
                value={line.discountPercent ?? 0}
                onChange={(e) =>
                  dispatch({ type: "SET_LINE_DISCOUNT", lineId: line.lineId, percent: Number(e.target.value) })
                }
              >
                <option value={0}>No discount</option>
                <option value={10}>10% off</option>
                <option value={15}>15% off</option>
                <option value={25}>25% off</option>
                <option value={50}>50% off</option>
              </select>
            </div>
            {noteEditing === line.lineId && (
              <div className="note-editor">
                <input
                  autoFocus
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="e.g. gift wrap"
                  onKeyDown={(e) => e.key === "Enter" && saveNote(line.lineId)}
                />
                <button className="btn primary small" onClick={() => saveNote(line.lineId)}>
                  Save
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="cart-totals">
        <div className="totals-row">
          <span>Subtotal</span>
          <span>${totals.subtotal.toFixed(2)}</span>
        </div>
        <div className="totals-row">
          <span>Discount</span>
          <span>-${totals.discountTotal.toFixed(2)}</span>
        </div>
        <div className="totals-row">
          <span>Tax</span>
          <span>${totals.taxTotal.toFixed(2)}</span>
        </div>
        <div className="totals-row grand">
          <span>Total</span>
          <span>${totals.grandTotal.toFixed(2)}</span>
        </div>
      </div>
    </div>
  );
}
