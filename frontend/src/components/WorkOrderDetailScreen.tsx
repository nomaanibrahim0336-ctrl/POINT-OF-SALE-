import { useEffect, useState } from "react";
import { PosProvider, usePos } from "../store/PosContext";
import { useAppData } from "../store/AppDataContext";
import { fetchWorkOrder, addWorkOrderItems, updateWorkOrderStatus } from "../api/api";
import CategorySidebar from "./CategorySidebar";
import ProductGrid from "./ProductGrid";
import Cart from "./Cart";
import WorkOrderPaymentModal from "./WorkOrderPaymentModal";

const STATUS_OPTIONS = [
  { value: "checked_in", label: "Checked In" },
  { value: "diagnosing", label: "Diagnosing" },
  { value: "awaiting_parts", label: "Awaiting Parts" },
  { value: "in_progress", label: "In Progress" },
  { value: "ready_for_pickup", label: "Ready for Pickup" },
  { value: "no_fix", label: "No Fix / Returned Unrepaired" },
];

interface Props {
  workOrderId: string;
  onBack: () => void;
}

function WorkOrderInner({ workOrderId, onBack }: Props) {
  const { state, dispatch } = usePos();
  const { categories } = useAppData();
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [wo, setWo] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const data = await fetchWorkOrder(workOrderId);
    setWo(data);
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workOrderId]);

  async function changeStatus(status: string) {
    await updateWorkOrderStatus(workOrderId, status);
    refresh();
  }

  async function addItemsToWorkOrder() {
    if (state.cart.lines.length === 0 || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await addWorkOrderItems(
        workOrderId,
        state.cart.lines.map((l) => ({
          productId: l.productId,
          name: l.name,
          quantity: l.qty,
          unitPriceCents: Math.round(l.unitPrice * 100),
        }))
      );
      dispatch({ type: "CLEAR_CART" });
      await refresh();
    } catch (err: any) {
      setError(err.message ?? "Failed to add items");
    } finally {
      setSubmitting(false);
    }
  }

  if (!wo) return <div className="loading-screen">Loading work order…</div>;

  const lines: any[] = wo.order?.lines ?? [];
  const grandTotalCents = wo.order ? Number(wo.order.grand_total_cents) : 0;
  const isPaid = wo.order?.payment_status === "paid";

  return (
    <div className="pos-app">
      <div className="pos-body">
        <div className="salon-catalog-col">
          <div className="salon-catalog-search">
            <input
              className="search-input"
              placeholder="Search parts or services…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="salon-catalog-body">
            <CategorySidebar categories={categories} activeCategory={activeCategory} onSelect={setActiveCategory} />
            <ProductGrid activeCategory={activeCategory} search={search} />
          </div>
        </div>
        <div className="cart-column table-order-column">
          <div className="table-order-header">
            <button className="link-btn" onClick={onBack}>
              ← Work Orders
            </button>
            <strong>Ticket #{wo.ticket_number}</strong>
          </div>

          <div className="wo-detail-info">
            <div>
              <strong>{wo.customer_name ?? "Walk-in"}</strong> · {wo.brand} {wo.model || wo.device_type}
            </div>
            {wo.serial_number && <div className="muted small">S/N: {wo.serial_number}</div>}
            {wo.problem_description && <div className="muted small">Issue: {wo.problem_description}</div>}
            <select
              className="search-input wo-status-select"
              value={wo.status}
              onChange={(e) => changeStatus(e.target.value)}
              disabled={wo.status === "delivered"}
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
              {wo.status === "delivered" && <option value="delivered">Delivered</option>}
            </select>
          </div>

          {lines.length > 0 && (
            <div className="sent-items-panel">
              <h4>Parts & Labor Added</h4>
              {lines.map((l) => (
                <div key={l.id} className="sent-item-row">
                  <span>
                    {l.quantity} × {l.name}
                  </span>
                  <span>${((Number(l.unit_price_cents) * l.quantity) / 100).toFixed(2)}</span>
                </div>
              ))}
              <div className="sent-item-row total">
                <span>Total</span>
                <span>${(grandTotalCents / 100).toFixed(2)}</span>
              </div>
            </div>
          )}

          <Cart />

          {error && <p className="error-text">{error}</p>}

          <div className="table-action-bar">
            <button
              className="btn secondary"
              disabled={state.cart.lines.length === 0 || submitting || isPaid}
              onClick={addItemsToWorkOrder}
            >
              {submitting ? "Adding…" : "Add to Work Order"}
            </button>
            <button className="btn primary" disabled={!wo.order || isPaid} onClick={() => setPayOpen(true)}>
              {isPaid ? "Paid & Delivered" : "Pay & Deliver"}
            </button>
          </div>
        </div>
      </div>

      {payOpen && wo.order && (
        <WorkOrderPaymentModal
          orderId={wo.order.id}
          grandTotalCents={grandTotalCents}
          onClose={() => setPayOpen(false)}
          onPaid={() => {
            setPayOpen(false);
            refresh();
          }}
        />
      )}
    </div>
  );
}

export default function WorkOrderDetailScreen(props: Props) {
  const { store } = useAppData();
  const taxRate = store ? Number(store.default_tax_rate) : undefined;
  return (
    <PosProvider taxRate={taxRate}>
      <WorkOrderInner {...props} />
    </PosProvider>
  );
}
