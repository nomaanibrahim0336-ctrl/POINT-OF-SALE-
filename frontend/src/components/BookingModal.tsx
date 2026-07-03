import { useEffect, useState } from "react";
import { fetchProducts, fetchCustomers, createAppointment } from "../api/api";
import { ApiError } from "../api/client";

interface Props {
  storeId: string;
  providers: any[];
  defaultProviderId?: string;
  date: string;
  onClose: () => void;
  onBooked: () => void;
}

export default function BookingModal({ storeId, providers, defaultProviderId, date, onClose, onBooked }: Props) {
  const [providerId, setProviderId] = useState(defaultProviderId ?? providers[0]?.id ?? "");
  const [time, setTime] = useState("10:00");
  const [services, setServices] = useState<any[]>([]);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerResults, setCustomerResults] = useState<any[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchProducts().then((all) => setServices(all.filter((p) => p.type === "service")));
  }, []);

  useEffect(() => {
    if (!customerQuery) {
      setCustomerResults([]);
      return;
    }
    const timer = setTimeout(() => {
      fetchCustomers(customerQuery).then(setCustomerResults);
    }, 200);
    return () => clearTimeout(timer);
  }, [customerQuery]);

  function toggleService(id: string) {
    setSelectedServiceIds((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
  }

  const totalMinutes = services
    .filter((s) => selectedServiceIds.includes(s.id))
    .reduce((sum, s) => sum + (s.duration_minutes ?? 30), 0);

  async function submit() {
    if (!providerId || selectedServiceIds.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const startAt = new Date(`${date}T${time}:00`).toISOString();
      await createAppointment({
        storeId,
        serviceProviderId: providerId,
        customerId: selectedCustomer?.id,
        startAt,
        services: selectedServiceIds.map((id) => ({ productId: id })),
        notes: notes || undefined,
      });
      onBooked();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to book appointment");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>New Appointment</h3>

        <label className="field-label">Service Provider</label>
        <select className="search-input" value={providerId} onChange={(e) => setProviderId(e.target.value)}>
          {providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.display_name ?? p.full_name}
            </option>
          ))}
        </select>

        <label className="field-label">Time ({date})</label>
        <input className="search-input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />

        <label className="field-label">Customer</label>
        {selectedCustomer ? (
          <div className="discount-code-row">
            <span className="chip">{selectedCustomer.full_name}</span>
            <button className="btn secondary small" onClick={() => setSelectedCustomer(null)}>
              Change
            </button>
          </div>
        ) : (
          <>
            <input
              className="search-input"
              placeholder="Search customer (optional)…"
              value={customerQuery}
              onChange={(e) => setCustomerQuery(e.target.value)}
            />
            {customerResults.length > 0 && (
              <div className="customer-list">
                {customerResults.map((c) => (
                  <button
                    key={c.id}
                    className="customer-row"
                    onClick={() => {
                      setSelectedCustomer(c);
                      setCustomerResults([]);
                      setCustomerQuery("");
                    }}
                  >
                    {c.full_name}
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        <label className="field-label">Services</label>
        <div className="variant-list">
          {services.map((s) => (
            <button
              key={s.id}
              className={selectedServiceIds.includes(s.id) ? "variant-btn active" : "variant-btn"}
              onClick={() => toggleService(s.id)}
            >
              <span>{s.name}</span>
              <span className="muted">
                ${(Number(s.price_cents) / 100).toFixed(2)} · {s.duration_minutes}m
              </span>
            </button>
          ))}
        </div>
        {totalMinutes > 0 && <p className="muted small">Total duration: {totalMinutes} minutes</p>}

        <label className="field-label">Notes</label>
        <input className="search-input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />

        {error && <p className="error-text">{error}</p>}

        <div className="modal-actions">
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={!providerId || selectedServiceIds.length === 0 || submitting}
            onClick={submit}
          >
            {submitting ? "Booking…" : "Book Appointment"}
          </button>
        </div>
      </div>
    </div>
  );
}
