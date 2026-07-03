import { useState } from "react";
import { cancelAppointment } from "../api/api";

interface Props {
  appointment: any;
  onClose: () => void;
  onChanged: () => void;
  onCheckOut: () => void;
}

export default function AppointmentDetailModal({ appointment, onClose, onChanged, onCheckOut }: Props) {
  const [cancelling, setCancelling] = useState(false);

  async function handleCancel() {
    setCancelling(true);
    try {
      await cancelAppointment(appointment.id);
      onChanged();
    } finally {
      setCancelling(false);
    }
  }

  const canCheckOut = ["booked", "confirmed", "in_progress"].includes(appointment.status);
  const totalCents = appointment.services.reduce((sum: number, s: any) => sum + Number(s.price_cents), 0);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{appointment.customer_name ?? "Walk-in"}</h3>
        <p className="muted">
          {new Date(appointment.start_at).toLocaleString()} –{" "}
          {new Date(appointment.end_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </p>
        <p className="muted">Status: {appointment.status}</p>

        <div className="variant-list">
          {appointment.services.map((s: any) => (
            <div key={s.id} className="sent-item-row">
              <span>{s.name}</span>
              <span>${(Number(s.price_cents) / 100).toFixed(2)}</span>
            </div>
          ))}
        </div>
        <div className="sent-item-row total">
          <span>Total</span>
          <span>${(totalCents / 100).toFixed(2)}</span>
        </div>

        {appointment.notes && <p className="muted small">Notes: {appointment.notes}</p>}

        <div className="modal-actions">
          <button className="btn secondary" onClick={onClose}>
            Close
          </button>
          {appointment.status !== "cancelled" && appointment.status !== "completed" && (
            <button className="btn danger" disabled={cancelling} onClick={handleCancel}>
              {cancelling ? "Cancelling…" : "Cancel Appointment"}
            </button>
          )}
          {canCheckOut && (
            <button className="btn primary" onClick={onCheckOut}>
              Check Out
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
