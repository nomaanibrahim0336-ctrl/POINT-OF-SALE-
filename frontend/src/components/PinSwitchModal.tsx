import { useEffect, useState } from "react";
import { useAppData } from "../store/AppDataContext";

interface StaffEntry {
  id: string;
  full_name: string;
  display_name: string | null;
}

export default function PinSwitchModal({ onClose }: { onClose: () => void }) {
  const { auth, loadPinDirectory, loginPin } = useAppData();
  const [staff, setStaff] = useState<StaffEntry[]>([]);
  const [selected, setSelected] = useState<StaffEntry | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!auth) return;
    loadPinDirectory(auth.organizationId).then(setStaff).catch(() => setStaff([]));
  }, [auth, loadPinDirectory]);

  function pressDigit(d: string) {
    if (pin.length >= 6) return;
    setPin((p) => p + d);
  }

  async function submitPin(nextPin: string) {
    if (!auth || !selected || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await loginPin(auth.organizationId, selected.id, nextPin);
      onClose();
    } catch {
      setError("Incorrect PIN");
      setPin("");
    } finally {
      setSubmitting(false);
    }
  }

  function backspace() {
    setPin((p) => p.slice(0, -1));
  }

  useEffect(() => {
    if (pin.length >= 4 && selected) {
      submitPin(pin);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        {!selected ? (
          <>
            <h3>Switch User</h3>
            <div className="staff-grid">
              {staff.map((s) => (
                <button
                  key={s.id}
                  className="staff-tile"
                  onClick={() => {
                    setSelected(s);
                    setPin("");
                    setError(null);
                  }}
                >
                  {s.display_name ?? s.full_name}
                </button>
              ))}
              {staff.length === 0 && <p className="muted">No staff found.</p>}
            </div>
            <div className="modal-actions">
              <button className="btn secondary" onClick={onClose}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <h3>Enter PIN — {selected.display_name ?? selected.full_name}</h3>
            <div className="pin-dots">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={i < pin.length ? "pin-dot filled" : "pin-dot"} />
              ))}
            </div>
            {error && <p className="error-text center">{error}</p>}
            <div className="pin-pad">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"].map((d, i) =>
                d === "" ? (
                  <span key={i} />
                ) : (
                  <button
                    key={i}
                    className="pin-key"
                    disabled={submitting}
                    onClick={() => (d === "⌫" ? backspace() : pressDigit(d))}
                  >
                    {d}
                  </button>
                )
              )}
            </div>
            <div className="modal-actions">
              <button className="btn secondary" onClick={() => setSelected(null)}>
                Back
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
