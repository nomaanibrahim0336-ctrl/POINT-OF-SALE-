import { useEffect, useMemo, useState } from "react";
import { usePos } from "../store/PosContext";
import { useAppData } from "../store/AppDataContext";
import {
  createOrder,
  payOrderCash,
  payOrderCard,
  payOrderStoreCredit,
  validateDiscountCode,
  fetchCustomerLoyalty,
  fetchCustomerStoreCredit,
} from "../api/api";
import { ApiError } from "../api/client";
import type { CompletedOrder } from "../types";
import ReceiptModal from "./ReceiptModal";

const QUICK_CASH = [5, 10, 20, 50, 100];

type Tender = "cash" | "card" | "store_credit";

export default function CheckoutModal({
  onClose,
  appointmentId,
}: {
  onClose: () => void;
  appointmentId?: string;
}) {
  const { state, dispatch, totals } = usePos();
  const { store } = useAppData();
  const taxRate = store ? Number(store.default_tax_rate) : 0.08;
  const [tender, setTender] = useState<Tender>("cash");
  const [tendered, setTendered] = useState("");
  const [cardLast4, setCardLast4] = useState("");
  const [completedOrder, setCompletedOrder] = useState<CompletedOrder | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [codeInput, setCodeInput] = useState("");
  const [appliedCode, setAppliedCode] = useState<{ code: string; discount_type: string; value: string } | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeChecking, setCodeChecking] = useState(false);

  const [loyaltyBalance, setLoyaltyBalance] = useState<number | null>(null);
  const [storeCreditBalanceCents, setStoreCreditBalanceCents] = useState<number | null>(null);
  const [pointsToRedeem, setPointsToRedeem] = useState("");

  const customerId = state.cart.customer?.id;

  useEffect(() => {
    if (!customerId) {
      setLoyaltyBalance(null);
      setStoreCreditBalanceCents(null);
      return;
    }
    fetchCustomerLoyalty(customerId).then((r) => setLoyaltyBalance(r.balance)).catch(() => setLoyaltyBalance(null));
    fetchCustomerStoreCredit(customerId)
      .then((r) => setStoreCreditBalanceCents(Number(r.balanceCents)))
      .catch(() => setStoreCreditBalanceCents(null));
  }, [customerId]);

  // Mirrors the backend's totals math so the tendered amount can be collected
  // before the order is actually created (the server remains authoritative —
  // completion handlers below use its returned totals for the receipt).
  const preTaxBeforeExtras = totals.subtotal - totals.discountTotal;
  const codeDiscountDollars = useMemo(() => {
    if (!appliedCode) return 0;
    const value = Number(appliedCode.value);
    const raw = appliedCode.discount_type === "percent" ? preTaxBeforeExtras * (value / 100) : value;
    return Math.min(raw, preTaxBeforeExtras);
  }, [appliedCode, preTaxBeforeExtras]);
  const pointsNum = Math.max(0, Math.floor(Number(pointsToRedeem) || 0));
  const pointsDiscountDollars = Math.min(pointsNum / 100, preTaxBeforeExtras - codeDiscountDollars);
  const adjustedPreTax = Math.max(0, preTaxBeforeExtras - codeDiscountDollars - pointsDiscountDollars);
  const adjustedTax = adjustedPreTax * taxRate;
  const adjustedGrandTotal = adjustedPreTax + adjustedTax;

  const tenderedNum = parseFloat(tendered) || 0;
  const changeDue = Math.max(0, tenderedNum - adjustedGrandTotal);
  const cashSufficient = Math.round(tenderedNum * 100) >= Math.round(adjustedGrandTotal * 100);
  const cardReady = cardLast4.length === 4;
  const storeCreditReady =
    storeCreditBalanceCents !== null && storeCreditBalanceCents >= Math.round(adjustedGrandTotal * 100);

  async function applyCode() {
    if (!codeInput.trim()) return;
    setCodeChecking(true);
    setCodeError(null);
    try {
      const result = await validateDiscountCode(codeInput.trim());
      setAppliedCode(result);
    } catch (err) {
      setCodeError(err instanceof ApiError ? err.message : "Invalid discount code");
      setAppliedCode(null);
    } finally {
      setCodeChecking(false);
    }
  }

  async function createRealOrder() {
    if (!store) throw new Error("No store loaded");
    return createOrder({
      storeId: store.id,
      customerId: state.cart.customer?.id,
      orderDiscountPercent: state.cart.orderDiscount.type === "percent" ? state.cart.orderDiscount.value : undefined,
      discountCode: appliedCode?.code,
      redeemPoints: pointsNum > 0 ? pointsNum : undefined,
      appointmentId,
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
  }

  function buildReceipt(paid: any, method: CompletedOrder["paymentMethod"], amountTendered: number, changeDue: number) {
    setCompletedOrder({
      id: paid.id,
      orderNumber: `#${paid.order_number}`,
      createdAt: Date.parse(paid.created_at),
      cart: state.cart,
      subtotal: Number(paid.subtotal_cents) / 100,
      discountTotal: Number(paid.discount_total_cents) / 100,
      taxTotal: Number(paid.tax_total_cents) / 100,
      grandTotal: Number(paid.grand_total_cents) / 100,
      amountTendered,
      changeDue,
      paymentMethod: method,
      cardAuthCode: paid.authCode,
      cardLast4: method === "card" ? cardLast4 : undefined,
    });
  }

  async function completeCashSale() {
    if (!cashSufficient || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const tenderedCents = Math.round(tenderedNum * 100);
      const order = await createRealOrder();
      const paid = await payOrderCash(order.id, Number(order.grand_total_cents), tenderedCents);
      buildReceipt(paid, "cash", tenderedNum, tenderedCents / 100 - Number(paid.grand_total_cents) / 100);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to complete sale. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function completeCardSale() {
    if (!cardReady || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const order = await createRealOrder();
      const result = await payOrderCard(order.id, Number(order.grand_total_cents), cardLast4);
      buildReceipt(result, "card", Number(result.grand_total_cents) / 100, 0);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Card was declined. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function completeStoreCreditSale() {
    if (!storeCreditReady || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const order = await createRealOrder();
      const result = await payOrderStoreCredit(order.id, Number(order.grand_total_cents));
      buildReceipt(result, "store_credit" as any, Number(result.grand_total_cents) / 100, 0);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Store credit payment failed. Please try again.");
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
        <h3>Tender</h3>

        <div className="discount-code-row">
          <input
            className="search-input"
            placeholder="Discount code"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            disabled={!!appliedCode}
          />
          {appliedCode ? (
            <button
              className="btn secondary small"
              onClick={() => {
                setAppliedCode(null);
                setCodeInput("");
              }}
            >
              Remove
            </button>
          ) : (
            <button className="btn secondary small" onClick={applyCode} disabled={codeChecking}>
              {codeChecking ? "…" : "Apply"}
            </button>
          )}
        </div>
        {codeError && <p className="error-text small">{codeError}</p>}
        {appliedCode && (
          <p className="muted small">
            Applied {appliedCode.code} (
            {appliedCode.discount_type === "percent" ? `${appliedCode.value}% off` : `$${appliedCode.value} off`})
          </p>
        )}

        {customerId && loyaltyBalance !== null && loyaltyBalance > 0 && (
          <>
            <label className="field-label">Redeem Loyalty Points ({loyaltyBalance} available)</label>
            <input
              className="search-input"
              type="number"
              min={0}
              max={loyaltyBalance}
              value={pointsToRedeem}
              onChange={(e) => setPointsToRedeem(e.target.value)}
              placeholder="0"
            />
          </>
        )}

        <div className="tender-tabs">
          <button className={tender === "cash" ? "tender-tab active" : "tender-tab"} onClick={() => setTender("cash")}>
            Cash
          </button>
          <button className={tender === "card" ? "tender-tab active" : "tender-tab"} onClick={() => setTender("card")}>
            Card
          </button>
          {customerId && storeCreditBalanceCents !== null && storeCreditBalanceCents > 0 && (
            <button
              className={tender === "store_credit" ? "tender-tab active" : "tender-tab"}
              onClick={() => setTender("store_credit")}
            >
              Store Credit
            </button>
          )}
        </div>

        <div className="totals-row grand">
          <span>Amount Due</span>
          <span>${adjustedGrandTotal.toFixed(2)}</span>
        </div>

        {tender === "cash" && (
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
              <button className="chip" onClick={() => setTendered(adjustedGrandTotal.toFixed(2))}>
                Exact
              </button>
            </div>
            <div className="totals-row">
              <span>Change Due</span>
              <span>${changeDue.toFixed(2)}</span>
            </div>
          </>
        )}

        {tender === "card" && (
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
            <p className="muted small">Tap, insert, or swipe card on terminal to authorize ${adjustedGrandTotal.toFixed(2)}.</p>
          </>
        )}

        {tender === "store_credit" && (
          <p className="muted">
            Customer has ${((storeCreditBalanceCents ?? 0) / 100).toFixed(2)} in store credit.{" "}
            {!storeCreditReady && "Not enough to cover this sale."}
          </p>
        )}

        {error && <p className="error-text">{error}</p>}

        <div className="modal-actions">
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          {tender === "cash" && (
            <button className="btn primary" disabled={!cashSufficient || submitting} onClick={completeCashSale}>
              {submitting ? "Processing…" : "Complete Sale"}
            </button>
          )}
          {tender === "card" && (
            <button className="btn primary" disabled={!cardReady || submitting} onClick={completeCardSale}>
              {submitting ? "Authorizing…" : "Charge Card"}
            </button>
          )}
          {tender === "store_credit" && (
            <button className="btn primary" disabled={!storeCreditReady || submitting} onClick={completeStoreCreditSale}>
              {submitting ? "Processing…" : "Complete Sale"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
