import { useState } from "react";
import type { CompletedOrder } from "../types";
import { lineEffectiveUnitPrice } from "../store/PosContext";
import { sendReceipt } from "../api/api";

export default function ReceiptModal({ order, onClose }: { order: CompletedOrder; onClose: () => void }) {
  const [emailInput, setEmailInput] = useState(order.cart.customer?.email ?? "");
  const [emailStatus, setEmailStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  async function handleSendEmail() {
    if (!emailInput) return;
    setEmailStatus("sending");
    try {
      await sendReceipt(order.id, "email", emailInput);
      setEmailStatus("sent");
    } catch (err) {
      setEmailStatus("error");
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal receipt-modal" onClick={(e) => e.stopPropagation()}>
        <div className="receipt">
          <h2 className="receipt-store">OmniPOS Demo Store</h2>
          <p className="muted center">123 Market Street · (555) 010-0000</p>
          <p className="muted center">
            Order {order.orderNumber} · {new Date(order.createdAt).toLocaleString()}
          </p>
          <p className="muted center">Cashier: Demo Staff</p>
          {order.cart.customer && <p className="muted center">Customer: {order.cart.customer.name}</p>}
          <hr />
          <div className="receipt-lines">
            {order.cart.lines.map((l) => (
              <div key={l.lineId} className="receipt-line">
                <div>
                  <div>
                    {l.qty} × {l.name}
                  </div>
                  {!!l.modifiers?.length && (
                    <div className="muted small">{l.modifiers.map((m) => m.name).join(", ")}</div>
                  )}
                  {l.note && <div className="muted small">Note: {l.note}</div>}
                  {!!l.discountPercent && <div className="muted small">Discount: {l.discountPercent}%</div>}
                </div>
                <div>${(lineEffectiveUnitPrice(l) * l.qty * (1 - (l.discountPercent ?? 0) / 100)).toFixed(2)}</div>
              </div>
            ))}
          </div>
          <hr />
          <div className="receipt-line">
            <span>Subtotal</span>
            <span>${order.subtotal.toFixed(2)}</span>
          </div>
          <div className="receipt-line">
            <span>Discount</span>
            <span>-${order.discountTotal.toFixed(2)}</span>
          </div>
          <div className="receipt-line">
            <span>Tax</span>
            <span>${order.taxTotal.toFixed(2)}</span>
          </div>
          <div className="receipt-line grand">
            <span>Total</span>
            <span>${order.grandTotal.toFixed(2)}</span>
          </div>
          <hr />
          {order.paymentMethod === "cash" && (
            <>
              <div className="receipt-line">
                <span>Cash Tendered</span>
                <span>${order.amountTendered.toFixed(2)}</span>
              </div>
              <div className="receipt-line">
                <span>Change Due</span>
                <span>${order.changeDue.toFixed(2)}</span>
              </div>
            </>
          )}
          {order.paymentMethod === "card" && (
            <>
              <div className="receipt-line">
                <span>Card ending {order.cardLast4}</span>
                <span>${order.amountTendered.toFixed(2)}</span>
              </div>
              <div className="receipt-line">
                <span>Auth Code</span>
                <span>{order.cardAuthCode}</span>
              </div>
            </>
          )}
          {order.paymentMethod === "store_credit" && (
            <div className="receipt-line">
              <span>Paid via Store Credit</span>
              <span>${order.amountTendered.toFixed(2)}</span>
            </div>
          )}
          {order.cart.customer && (
            <p className="muted center small">
              Loyalty points earned: {Math.floor(order.grandTotal)}
            </p>
          )}
          <p className="muted center small">Thank you for shopping with us!</p>
        </div>

        <div className="receipt-email-row">
          <input
            className="search-input"
            type="email"
            placeholder="Email receipt to…"
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
          />
          <button className="btn secondary small" onClick={handleSendEmail} disabled={!emailInput || emailStatus === "sending"}>
            {emailStatus === "sending" ? "Sending…" : "Send"}
          </button>
        </div>
        {emailStatus === "sent" && <p className="muted small">Receipt sent to {emailInput}.</p>}
        {emailStatus === "error" && <p className="error-text small">Failed to send receipt.</p>}

        <div className="modal-actions">
          <button className="btn secondary" onClick={() => window.print()}>
            Print
          </button>
          <button className="btn primary" onClick={onClose}>
            New Sale
          </button>
        </div>
      </div>
    </div>
  );
}
