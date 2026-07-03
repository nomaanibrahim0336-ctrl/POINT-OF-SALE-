import { useEffect, useState } from "react";
import { fetchCustomers, createWorkOrder } from "../api/api";
import { ApiError } from "../api/client";

interface Props {
  storeId: string;
  onClose: () => void;
  onCreated: (workOrder: any) => void;
}

export default function WorkOrderIntakeModal({ storeId, onClose, onCreated }: Props) {
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerResults, setCustomerResults] = useState<any[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [deviceType, setDeviceType] = useState("Smartphone");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [conditionNotes, setConditionNotes] = useState("");
  const [accessories, setAccessories] = useState("");
  const [problemDescription, setProblemDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!customerQuery) {
      setCustomerResults([]);
      return;
    }
    const timer = setTimeout(() => fetchCustomers(customerQuery).then(setCustomerResults), 200);
    return () => clearTimeout(timer);
  }, [customerQuery]);

  async function submit() {
    if (!deviceType) return;
    setSubmitting(true);
    setError(null);
    try {
      const wo = await createWorkOrder({
        storeId,
        customerId: selectedCustomer?.id,
        deviceType,
        brand: brand || undefined,
        model: model || undefined,
        serialNumber: serialNumber || undefined,
        conditionNotes: conditionNotes || undefined,
        accessories: accessories || undefined,
        problemDescription: problemDescription || undefined,
      });
      onCreated(wo);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create work order");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>New Work Order</h3>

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
              placeholder="Search customer…"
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

        <label className="field-label">Device Type</label>
        <select className="search-input" value={deviceType} onChange={(e) => setDeviceType(e.target.value)}>
          <option>Smartphone</option>
          <option>Laptop</option>
          <option>Tablet</option>
          <option>Desktop Computer</option>
          <option>Bicycle</option>
          <option>Other</option>
        </select>

        <label className="field-label">Brand / Model</label>
        <div className="discount-code-row">
          <input className="search-input" placeholder="Brand" value={brand} onChange={(e) => setBrand(e.target.value)} />
          <input className="search-input" placeholder="Model" value={model} onChange={(e) => setModel(e.target.value)} />
        </div>

        <label className="field-label">Serial Number / IMEI</label>
        <input className="search-input" value={serialNumber} onChange={(e) => setSerialNumber(e.target.value)} />

        <label className="field-label">Condition / Visible Damage</label>
        <input className="search-input" value={conditionNotes} onChange={(e) => setConditionNotes(e.target.value)} />

        <label className="field-label">Accessories Received</label>
        <input
          className="search-input"
          placeholder="e.g. charger, case"
          value={accessories}
          onChange={(e) => setAccessories(e.target.value)}
        />

        <label className="field-label">Problem Description</label>
        <input
          className="search-input"
          value={problemDescription}
          onChange={(e) => setProblemDescription(e.target.value)}
        />

        {error && <p className="error-text">{error}</p>}

        <div className="modal-actions">
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!deviceType || submitting} onClick={submit}>
            {submitting ? "Creating…" : "Create Work Order"}
          </button>
        </div>
      </div>
    </div>
  );
}
