import { useEffect, useState } from "react";
import { fetchTables, openTableSession } from "../api/api";
import { apiFetch } from "../api/client";

interface Props {
  storeId: string;
  onOpenTable: (tableId: string, sessionId: string, tableLabel: string) => void;
  onOpenKitchen: () => void;
}

const STATUS_LABEL: Record<string, string> = {
  available: "Available",
  occupied: "Occupied",
  reserved: "Reserved",
  dirty: "Needs Cleaning",
  blocked: "Blocked",
};

export default function FloorPlanScreen({ storeId, onOpenTable, onOpenKitchen }: Props) {
  const [tables, setTables] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [guestModalTable, setGuestModalTable] = useState<any | null>(null);
  const [guestCount, setGuestCount] = useState("2");

  async function refresh() {
    const res = await fetchTables(storeId);
    setTables(res.data);
    setLoading(false);
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  function handleTap(table: any) {
    if (table.status === "occupied" && table.activeSession) {
      onOpenTable(table.id, table.activeSession.id, table.label);
      return;
    }
    if (table.status === "available") {
      setGuestModalTable(table);
      setGuestCount("2");
      return;
    }
  }

  async function markClean(table: any, e: React.MouseEvent) {
    e.stopPropagation();
    await apiFetch(`/api/v1/tables/${table.id}`, { method: "PUT", body: { status: "available" } });
    refresh();
  }

  async function confirmOpenTable() {
    if (!guestModalTable) return;
    const session = await openTableSession(guestModalTable.id, Number(guestCount) || 1);
    setGuestModalTable(null);
    onOpenTable(guestModalTable.id, session.id, guestModalTable.label);
  }

  const maxX = Math.max(400, ...tables.map((t) => t.pos_x + 140));
  const maxY = Math.max(300, ...tables.map((t) => t.pos_y + 140));

  return (
    <div className="floor-plan-screen">
      <div className="floor-plan-header">
        <h2>Floor Plan</h2>
        <button className="btn secondary" onClick={onOpenKitchen}>
          Kitchen Display
        </button>
      </div>
      {loading && <p className="muted">Loading tables…</p>}
      <div className="floor-plan-canvas" style={{ width: maxX, height: maxY }}>
        {tables.map((t) => (
          <div
            key={t.id}
            role="button"
            tabIndex={0}
            className={`floor-table status-${t.status} shape-${t.shape}`}
            style={{ left: t.pos_x, top: t.pos_y }}
            onClick={() => handleTap(t)}
            onKeyDown={(e) => e.key === "Enter" && handleTap(t)}
          >
            <div className="floor-table-label">{t.label}</div>
            <div className="floor-table-seats">{t.seats} seats</div>
            <div className="floor-table-status">{STATUS_LABEL[t.status]}</div>
            {t.activeSession?.grand_total_cents !== undefined && t.activeSession?.grand_total_cents !== null && (
              <div className="floor-table-total">${(Number(t.activeSession.grand_total_cents) / 100).toFixed(2)}</div>
            )}
            {t.status === "dirty" && (
              <button className="btn secondary small" onClick={(e) => markClean(t, e)}>
                Mark Clean
              </button>
            )}
          </div>
        ))}
      </div>

      {guestModalTable && (
        <div className="modal-overlay" onClick={() => setGuestModalTable(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Seat Table {guestModalTable.label}</h3>
            <label className="field-label">Guest Count</label>
            <input
              autoFocus
              className="search-input"
              type="number"
              min={1}
              value={guestCount}
              onChange={(e) => setGuestCount(e.target.value)}
            />
            <div className="modal-actions">
              <button className="btn secondary" onClick={() => setGuestModalTable(null)}>
                Cancel
              </button>
              <button className="btn primary" onClick={confirmOpenTable}>
                Open Table
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
