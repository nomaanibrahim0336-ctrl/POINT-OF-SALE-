import { useEffect, useState } from "react";
import { PosProvider, usePos } from "../store/PosContext";
import { useAppData } from "../store/AppDataContext";
import { fetchTableSession, addItemsToSession, sendSessionToKitchen } from "../api/api";
import Header from "./Header";
import CategorySidebar from "./CategorySidebar";
import ProductGrid from "./ProductGrid";
import Cart from "./Cart";
import TablePaymentModal from "./TablePaymentModal";

const KITCHEN_STATUS_LABEL: Record<string, string> = {
  pending: "Not sent",
  sent: "Sent",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
};

interface Props {
  tableId: string;
  sessionId: string;
  tableLabel: string;
  onBack: () => void;
}

function TableOrderInner({ sessionId, tableLabel, onBack }: Props & { onBack: () => void }) {
  const { state, dispatch } = usePos();
  const { store, categories } = useAppData();
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [session, setSession] = useState<any | null>(null);
  const [sending, setSending] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refreshSession() {
    const s = await fetchTableSession(sessionId);
    setSession(s);
  }

  useEffect(() => {
    refreshSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  async function handleSendToKitchen() {
    if (state.cart.lines.length === 0 || sending) return;
    setSending(true);
    setError(null);
    try {
      await addItemsToSession(
        sessionId,
        state.cart.lines.map((l) => ({
          productId: l.productId,
          variantId: l.variantId,
          name: l.name,
          quantity: l.qty,
          unitPriceCents: Math.round(l.unitPrice * 100),
          discountPercent: l.discountPercent,
          note: l.note,
          modifiers: l.modifiers,
        }))
      );
      await sendSessionToKitchen(sessionId);
      dispatch({ type: "CLEAR_CART" });
      await refreshSession();
    } catch (err: any) {
      setError(err.message ?? "Failed to send order to kitchen");
    } finally {
      setSending(false);
    }
  }

  const sentLines: any[] = session?.order?.lines ?? [];
  const orderTotalCents = session?.order ? Number(session.order.grand_total_cents) : 0;
  const isPaid = session?.order?.payment_status === "paid";

  return (
    <div className="pos-app">
      <Header search={search} onSearchChange={setSearch} />
      <div className="pos-body">
        <CategorySidebar categories={categories} activeCategory={activeCategory} onSelect={setActiveCategory} />
        <ProductGrid activeCategory={activeCategory} search={search} />
        <div className="cart-column table-order-column">
          <div className="table-order-header">
            <button className="link-btn" onClick={onBack}>
              ← Floor Plan
            </button>
            <strong>Table {tableLabel}</strong>
          </div>

          {sentLines.length > 0 && (
            <div className="sent-items-panel">
              <h4>Sent to Kitchen</h4>
              {sentLines.map((l) => (
                <div key={l.id} className="sent-item-row">
                  <span>
                    {l.quantity} × {l.name}
                  </span>
                  <span className={`kitchen-badge status-${l.kitchen_status}`}>
                    {KITCHEN_STATUS_LABEL[l.kitchen_status]}
                  </span>
                </div>
              ))}
              <div className="sent-item-row total">
                <span>Order Total</span>
                <span>${(orderTotalCents / 100).toFixed(2)}</span>
              </div>
            </div>
          )}

          <Cart />

          {error && <p className="error-text">{error}</p>}

          <div className="table-action-bar">
            <button
              className="btn secondary"
              disabled={state.cart.lines.length === 0 || sending}
              onClick={handleSendToKitchen}
            >
              {sending ? "Sending…" : "Send New Items to Kitchen"}
            </button>
            <button
              className="btn primary"
              disabled={!session?.order || isPaid}
              onClick={() => setPayOpen(true)}
            >
              View Bill / Pay
            </button>
          </div>
        </div>
      </div>

      {payOpen && session?.order && store && (
        <TablePaymentModal
          orderId={session.order.id}
          grandTotalCents={orderTotalCents}
          sessionId={sessionId}
          onClose={() => setPayOpen(false)}
          onPaidAndClosed={onBack}
        />
      )}
    </div>
  );
}

export default function TableOrderScreen(props: Props) {
  const { store } = useAppData();
  const taxRate = store ? Number(store.default_tax_rate) : undefined;
  return (
    <PosProvider taxRate={taxRate}>
      <TableOrderInner {...props} onBack={props.onBack} />
    </PosProvider>
  );
}
