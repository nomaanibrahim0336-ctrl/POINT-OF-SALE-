import { useState } from "react";
import { customers } from "../data/mockData";
import { usePos } from "../store/PosContext";

export default function CustomerLookupModal({ onClose }: { onClose: () => void }) {
  const { dispatch } = usePos();
  const [query, setQuery] = useState("");

  const filtered = customers.filter((c) => {
    const q = query.toLowerCase();
    return c.name.toLowerCase().includes(q) || c.phone.includes(q) || c.email.toLowerCase().includes(q);
  });

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Customer Lookup</h3>
        <input
          autoFocus
          className="search-input"
          placeholder="Search name, phone, or email…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="customer-list">
          <button
            className="customer-row walkin"
            onClick={() => {
              dispatch({ type: "SET_CUSTOMER", customer: undefined });
              onClose();
            }}
          >
            Walk-in Customer (no account)
          </button>
          {filtered.map((c) => (
            <button
              key={c.id}
              className="customer-row"
              onClick={() => {
                dispatch({ type: "SET_CUSTOMER", customer: c });
                onClose();
              }}
            >
              <div>
                <strong>{c.name}</strong>
                <div className="muted">{c.phone} · {c.email}</div>
              </div>
              <span className="muted">{c.loyaltyPoints} pts</span>
            </button>
          ))}
          {filtered.length === 0 && <p className="muted">No matching customers.</p>}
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
