import { useEffect, useState } from "react";
import { fetchCustomers } from "../api/api";
import { usePos } from "../store/PosContext";
import type { Customer } from "../types";

export default function CustomerLookupModal({ onClose }: { onClose: () => void }) {
  const { dispatch } = usePos();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const data = await fetchCustomers(query || undefined);
        if (!cancelled) {
          setResults(
            data.map((c) => ({
              id: c.id,
              name: c.full_name,
              phone: c.phone ?? "",
              email: c.email ?? "",
              loyaltyPoints: c.loyalty_points,
            }))
          );
          setError(null);
        }
      } catch (err: any) {
        if (!cancelled) setError(err.message ?? "Failed to load customers");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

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
          {loading && <p className="muted">Searching…</p>}
          {error && <p className="error-text">{error}</p>}
          {!loading &&
            results.map((c) => (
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
                  <div className="muted">
                    {c.phone} · {c.email}
                  </div>
                </div>
                <span className="muted">{c.loyaltyPoints} pts</span>
              </button>
            ))}
          {!loading && results.length === 0 && <p className="muted">No matching customers.</p>}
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
