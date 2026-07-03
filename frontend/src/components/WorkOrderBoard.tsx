import { useEffect, useState } from "react";
import { fetchWorkOrders } from "../api/api";
import WorkOrderIntakeModal from "./WorkOrderIntakeModal";

interface Props {
  storeId: string;
  onOpenWorkOrder: (id: string) => void;
}

const COLUMNS: Array<{ status: string; label: string }> = [
  { status: "checked_in", label: "Checked In" },
  { status: "diagnosing", label: "Diagnosing" },
  { status: "awaiting_parts", label: "Awaiting Parts" },
  { status: "in_progress", label: "In Progress" },
  { status: "ready_for_pickup", label: "Ready for Pickup" },
];

function daysInShop(createdAt: string) {
  return Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24)));
}

export default function WorkOrderBoard({ storeId, onOpenWorkOrder }: Props) {
  const [workOrders, setWorkOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [intakeOpen, setIntakeOpen] = useState(false);

  async function refresh() {
    const res = await fetchWorkOrders(storeId);
    setWorkOrders(res.data);
    setLoading(false);
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  return (
    <div className="wo-board-screen">
      <div className="wo-board-header">
        <h2>Work Orders</h2>
        <button className="btn primary" onClick={() => setIntakeOpen(true)}>
          + New Work Order
        </button>
      </div>

      {loading && <p className="muted">Loading…</p>}

      <div className="wo-board-columns">
        {COLUMNS.map((col) => (
          <div key={col.status} className="wo-column">
            <div className="wo-column-header">{col.label}</div>
            <div className="wo-column-body">
              {workOrders
                .filter((w) => w.status === col.status)
                .map((w) => (
                  <button key={w.id} className="wo-card" onClick={() => onOpenWorkOrder(w.id)}>
                    <div className="wo-card-ticket">#{w.ticket_number}</div>
                    <div className="wo-card-customer">{w.customer_name ?? "Walk-in"}</div>
                    <div className="wo-card-device muted small">
                      {w.brand} {w.model || w.device_type}
                    </div>
                    <div className="wo-card-days muted small">{daysInShop(w.created_at)}d in shop</div>
                    {w.grand_total_cents !== null && (
                      <div className="wo-card-total">${(Number(w.grand_total_cents) / 100).toFixed(2)}</div>
                    )}
                  </button>
                ))}
            </div>
          </div>
        ))}
      </div>

      {intakeOpen && (
        <WorkOrderIntakeModal
          storeId={storeId}
          onClose={() => setIntakeOpen(false)}
          onCreated={(wo) => {
            setIntakeOpen(false);
            refresh();
            onOpenWorkOrder(wo.id);
          }}
        />
      )}
    </div>
  );
}
