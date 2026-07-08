import { useState } from "react";
import { useAppData } from "../store/AppDataContext";

const BUSINESS_TYPES: Array<{ value: "retail" | "restaurant" | "salon" | "repair"; label: string; blurb: string }> = [
  { value: "retail", label: "Retail Store", blurb: "Clothing, electronics, books, groceries, hardware…" },
  { value: "restaurant", label: "Restaurant / Cafe", blurb: "Tables, kitchen orders, quick service or full service" },
  { value: "salon", label: "Salon / Spa", blurb: "Appointments, stylists, service checkout" },
  { value: "repair", label: "Repair Shop", blurb: "Device intake, work orders, parts & labor" },
];

interface Props {
  onBackToLogin: () => void;
}

export default function SignupScreen({ onBackToLogin }: Props) {
  const { register, error } = useAppData();
  const [step, setStep] = useState(1);
  const [businessType, setBusinessType] = useState<"retail" | "restaurant" | "salon" | "repair">("retail");
  const [organizationName, setOrganizationName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function goNext() {
    setLocalError(null);
    if (step === 2 && !organizationName.trim()) {
      setLocalError("Business name is required");
      return;
    }
    if (step === 2 && !storeName.trim()) {
      setLocalError("First store name is required");
      return;
    }
    setStep((s) => s + 1);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (password.length < 8) {
      setLocalError("Password must be at least 8 characters");
      return;
    }
    if (password !== confirmPassword) {
      setLocalError("Passwords do not match");
      return;
    }
    setSubmitting(true);
    try {
      await register({ organizationName, businessType, storeName, fullName, email, password });
    } catch {
      /* error surfaced via context */
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-screen">
      <form className="login-card signup-card" onSubmit={step === 3 ? handleSubmit : (e) => e.preventDefault()}>
        <h1>Create your OmniPOS account</h1>
        <p className="muted">Step {step} of 3</p>

        {step === 1 && (
          <>
            <p className="muted small">What kind of business is this?</p>
            <div className="business-type-grid">
              {BUSINESS_TYPES.map((bt) => (
                <button
                  type="button"
                  key={bt.value}
                  className={businessType === bt.value ? "business-type-card active" : "business-type-card"}
                  onClick={() => setBusinessType(bt.value)}
                >
                  <div className="business-type-label">{bt.label}</div>
                  <div className="muted small">{bt.blurb}</div>
                </button>
              ))}
            </div>
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={onBackToLogin}>
                Back to Sign In
              </button>
              <button type="button" className="btn primary" onClick={() => setStep(2)}>
                Continue
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <label className="field-label">Business Name</label>
            <input
              className="search-input"
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              placeholder="e.g. Sunset Diner"
              autoFocus
            />
            <label className="field-label">First Store Name</label>
            <input
              className="search-input"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="e.g. Main Street Location"
            />
            {localError && <p className="error-text">{localError}</p>}
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setStep(1)}>
                Back
              </button>
              <button type="button" className="btn primary" onClick={goNext}>
                Continue
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <label className="field-label">Your Full Name</label>
            <input className="search-input" value={fullName} onChange={(e) => setFullName(e.target.value)} autoFocus />
            <label className="field-label">Email</label>
            <input
              className="search-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <label className="field-label">Password</label>
            <input
              className="search-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <label className="field-label">Confirm Password</label>
            <input
              className="search-input"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            {(localError || error) && <p className="error-text">{localError || error}</p>}
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => setStep(2)}>
                Back
              </button>
              <button className="btn primary" type="submit" disabled={submitting}>
                {submitting ? "Creating account…" : "Create Account"}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
