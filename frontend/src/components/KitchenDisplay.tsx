import { useEffect, useState } from "react";
import { fetchKitchenOrders, updateLineKitchenStatus } from "../api/api";

interface Props {
  storeId: string;
  onClose: () => void;
}

const NEXT_STATUS: Record<string, string | null> = {
  sent: "preparing",
  preparing: "ready",
  ready: "served",
};

const BUTTON_LABEL: Record<string, string> = {
  sent: "Start Preparing",
  preparing: "Mark Ready",
  ready: "Mark Served",
};

export default function KitchenDisplay({ storeId, onClose }: Props) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const res = await fetchKitchenOrders(storeId);
    setItems(res.data);
    setLoading(false);
  }

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  async function bump(item: any) {
    const next = NEXT_STATUS[item.kitchen_status];
    if (!next) return;
    await updateLineKitchenStatus(item.id, next);
    refresh();
  }

  const grouped = items.reduce<Record<string, any[]>>((acc, item) => {
    const key = `${item.table_label ?? "Counter"} · #${item.order_number}`;
    (acc[key] ??= []).push(item);
    return acc;
  }, {});

  function minutesAgo(ts: string) {
    return Math.floor((Date.now() - new Date(ts).getTime()) / 60000);
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal kds-modal" onClick={(e) => e.stopPropagation()}>
        <div className="kds-header">
          <h3>Kitchen Display</h3>
          <button className="btn secondary" onClick={onClose}>
            Close
          </button>
        </div>
        {loading && <p className="muted">Loading…</p>}
        <div className="kds-grid">
          {Object.entries(grouped).map(([ticket, tickets]) => (
            <div key={ticket} className="kds-ticket">
              <div className="kds-ticket-header">{ticket}</div>
              {tickets.map((item) => {
                const age = item.sent_to_kitchen_at ? minutesAgo(item.sent_to_kitchen_at) : 0;
                return (
                  <div key={item.id} className={`kds-item ${age >= 10 ? "kds-item-late" : ""}`}>
                    <div className="kds-item-main">
                      <span>
                        {item.quantity} × {item.name}
                      </span>
                      <span className="muted small">{age}m</span>
                    </div>
                    {item.note && <div className="muted small">Note: {item.note}</div>}
                    <div className="kds-item-footer">
                      <span className={`kitchen-badge status-${item.kitchen_status}`}>{item.kitchen_status}</span>
                      {NEXT_STATUS[item.kitchen_status] && (
                        <button className="btn primary small" onClick={() => bump(item)}>
                          {BUTTON_LABEL[item.kitchen_status]}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
          {!loading && Object.keys(grouped).length === 0 && <p className="muted">No active kitchen tickets.</p>}
        </div>
      </div>
    </div>
  );
}
