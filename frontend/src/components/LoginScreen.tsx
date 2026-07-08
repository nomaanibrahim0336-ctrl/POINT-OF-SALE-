import { useState } from "react";
import { useAppData } from "../store/AppDataContext";

interface Props {
  onShowSignup: () => void;
}

export default function LoginScreen({ onShowSignup }: Props) {
  const { loginPassword, error } = useAppData();
  const [email, setEmail] = useState("owner@omnipos.demo");
  const [password, setPassword] = useState("OwnerPass123!");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await loginPassword(email, password);
    } catch {
      /* error surfaced via context */
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-screen">
      <form className="login-card" onSubmit={handleSubmit}>
        <h1>OmniPOS</h1>
        <p className="muted">Sign in to open the register</p>
        <label className="field-label">Email</label>
        <input className="search-input" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="field-label">Password</label>
        <input
          className="search-input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p className="error-text">{error}</p>}
        <button className="btn primary" type="submit" disabled={submitting}>
          {submitting ? "Signing in…" : "Sign In"}
        </button>
        <button type="button" className="link-btn signup-link" onClick={onShowSignup}>
          New business? Create an account
        </button>
        <p className="muted small login-hint">
          Retail demo — owner@omnipos.demo / OwnerPass123!
          <br />
          Retail demo — cashier@omnipos.demo / CashierPass123!
          <br />
          Restaurant demo — owner@omnipos-bistro.demo / BistroOwner123!
          <br />
          Restaurant demo — server@omnipos-bistro.demo / BistroServer123!
          <br />
          Salon demo — owner@omnipos-salon.demo / SalonOwner123!
          <br />
          Salon demo — stylist1@omnipos-salon.demo / Stylist1Pass!
          <br />
          Repair demo — owner@omnipos-repair.demo / RepairOwner123!
          <br />
          Repair demo — tech@omnipos-repair.demo / TechPass123!
        </p>
      </form>
    </div>
  );
}
