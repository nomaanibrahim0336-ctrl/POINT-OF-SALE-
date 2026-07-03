import { usePos, computeTotals } from "../store/PosContext";

export default function HeldOrdersModal({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = usePos();

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Held / Parked Sales</h3>
        {state.heldOrders.length === 0 && <p className="muted">No held orders.</p>}
        <div className="held-list">
          {state.heldOrders.map((h) => {
            const t = computeTotals(h.cart);
            return (
              <div key={h.id} className="held-row">
                <div>
                  <strong>{h.cart.customer?.name ?? "Walk-in"}</strong>
                  <div className="muted">
                    {t.itemCount} item(s) · ${t.grandTotal.toFixed(2)} · {new Date(h.createdAt).toLocaleTimeString()}
                  </div>
                </div>
                <div className="held-actions">
                  <button
                    className="btn primary small"
                    onClick={() => {
                      dispatch({ type: "RESUME_ORDER", orderId: h.id });
                      onClose();
                    }}
                  >
                    Resume
                  </button>
                  <button
                    className="btn danger small"
                    onClick={() => dispatch({ type: "DELETE_HELD", orderId: h.id })}
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="modal-actions">
          <button className="btn secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
