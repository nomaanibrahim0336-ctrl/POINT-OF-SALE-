import { useState } from "react";
import { payOrderCash, payOrderCard, closeTableSession } from "../api/api";
import { ApiError } from "../api/client";

const QUICK_CASH = [5, 10, 20, 50, 100];

type Tender = "cash" | "card";

interface Props {
  orderId: string;
  grandTotalCents: number;
  sessionId: string;
  onClose: () => void;
  onPaidAndClosed: () => void;
}

export default function TablePaymentModal({ orderId, grandTotalCents, sessionId, onClose, onPaidAndClosed }: Props) {
  const [tender, setTender] = useState<Tender>("cash");
  const [tendered, setTendered] = useState("");
  const [cardLast4, setCardLast4] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const grandTotal = grandTotalCents / 100;
  const tenderedNum = parseFloat(tendered) || 0;
  const changeDue = Math.max(0, tenderedNum - grandTotal);
  const cashSufficient = Math.round(tenderedNum * 100) >= grandTotalCents;
  const cardReady = cardLast4.length === 4;

  async function finish() {
    await closeTableSession(sessionId);
    setDone(true);
    setTimeout(onPaidAndClosed, 1200);
  }

  async function payCash() {
    if (!cashSufficient || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await payOrderCash(orderId, grandTotalCents, Math.round(tenderedNum * 100));
      await finish();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to process payment.");
    } finally {
      setSubmitting(false);
    }
  }

  async function payCard() {
    if (!cardReady || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await payOrderCard(orderId, grandTotalCents, cardLast4);
      await finish();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Card was declined.");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="modal-overlay">
        <div className="modal">
          <h3>Table Closed</h3>
          <p className="muted">Payment recorded and the table has been marked for cleaning.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal checkout-modal" onClick={(e) => e.stopPropagation()}>
        <h3>Pay & Close Table</h3>
        <div className="tender-tabs">
          <button className={tender === "cash" ? "tender-tab active" : "tender-tab"} onClick={() => setTender("cash")}>
            Cash
          </button>
          <button className={tender === "card" ? "tender-tab active" : "tender-tab"} onClick={() => setTender("card")}>
            Card
          </button>
        </div>

        <div className="totals-row grand">
          <span>Amount Due</span>
          <span>${grandTotal.toFixed(2)}</span>
        </div>

        {tender === "cash" ? (
          <>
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
              <button className="chip" onClick={() => setTendered(grandTotal.toFixed(2))}>
                Exact
              </button>
            </div>
            <div className="totals-row">
              <span>Change Due</span>
              <span>${changeDue.toFixed(2)}</span>
            </div>
          </>
        ) : (
          <>
            <p className="muted">Simulated card terminal — no real payment processor is configured.</p>
            <label className="field-label">Card Last 4 Digits</label>
            <input
              autoFocus
              className="search-input"
              maxLength={4}
              inputMode="numeric"
              value={cardLast4}
              onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="1234"
            />
          </>
        )}

        {error && <p className="error-text">{error}</p>}

        <div className="modal-actions">
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          {tender === "cash" ? (
            <button className="btn primary" disabled={!cashSufficient || submitting} onClick={payCash}>
              {submitting ? "Processing…" : "Complete & Close Table"}
            </button>
          ) : (
            <button className="btn primary" disabled={!cardReady || submitting} onClick={payCard}>
              {submitting ? "Authorizing…" : "Charge & Close Table"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
