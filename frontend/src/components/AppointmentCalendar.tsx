import { useEffect, useState } from "react";
import { fetchServiceProviders, fetchAppointments } from "../api/api";
import BookingModal from "./BookingModal";
import AppointmentDetailModal from "./AppointmentDetailModal";

interface Props {
  storeId: string;
  onCheckOut: (appointment: any) => void;
}

const START_HOUR = 9;
const END_HOUR = 19;
const PX_PER_MINUTE = 1.6;

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function minutesSinceStart(iso: string) {
  const d = new Date(iso);
  return (d.getHours() - START_HOUR) * 60 + d.getMinutes();
}

export default function AppointmentCalendar({ storeId, onCheckOut }: Props) {
  const [date, setDate] = useState(todayIso());
  const [providers, setProviders] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [bookingDefaults, setBookingDefaults] = useState<{ providerId: string } | null>(null);
  const [selectedAppt, setSelectedAppt] = useState<any | null>(null);

  async function refresh() {
    const [provRes, apptRes] = await Promise.all([fetchServiceProviders(), fetchAppointments(storeId, date)]);
    setProviders(provRes.data);
    setAppointments(apptRes.data);
    setLoading(false);
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, date]);

  const totalHeight = (END_HOUR - START_HOUR) * 60 * PX_PER_MINUTE;
  const hourMarks = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);

  return (
    <div className="calendar-screen">
      <div className="calendar-header">
        <h2>Appointments</h2>
        <div className="calendar-date-nav">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <button className="btn primary" onClick={() => setBookingDefaults({ providerId: providers[0]?.id })}>
            + New Appointment
          </button>
        </div>
      </div>

      {loading && <p className="muted">Loading calendar…</p>}

      {!loading && (
        <div className="calendar-grid" style={{ height: totalHeight + 30 }}>
          <div className="calendar-time-col">
            {hourMarks.map((h) => (
              <div key={h} className="calendar-hour-mark" style={{ top: (h - START_HOUR) * 60 * PX_PER_MINUTE + 30 }}>
                {h % 12 === 0 ? 12 : h % 12}
                {h < 12 ? "am" : "pm"}
              </div>
            ))}
          </div>
          {providers.map((p) => (
            <div key={p.id} className="calendar-provider-col">
              <div className="calendar-provider-header" style={{ borderTopColor: p.color }}>
                {p.display_name ?? p.full_name}
              </div>
              <div className="calendar-provider-lane">
                {appointments
                  .filter((a) => a.service_provider_id === p.id && a.status !== "cancelled")
                  .map((a) => {
                    const top = minutesSinceStart(a.start_at) * PX_PER_MINUTE;
                    const height = Math.max(
                      20,
                      (new Date(a.end_at).getTime() - new Date(a.start_at).getTime()) / 60000 * PX_PER_MINUTE
                    );
                    return (
                      <button
                        key={a.id}
                        className={`calendar-appt status-${a.status}`}
                        style={{ top, height, background: p.color }}
                        onClick={() => setSelectedAppt(a)}
                      >
                        <div className="calendar-appt-name">{a.customer_name ?? "Walk-in"}</div>
                        <div className="calendar-appt-services">
                          {a.services.map((s: any) => s.name).join(", ")}
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      )}

      {bookingDefaults && (
        <BookingModal
          storeId={storeId}
          providers={providers}
          defaultProviderId={bookingDefaults.providerId}
          date={date}
          onClose={() => setBookingDefaults(null)}
          onBooked={() => {
            setBookingDefaults(null);
            refresh();
          }}
        />
      )}

      {selectedAppt && (
        <AppointmentDetailModal
          appointment={selectedAppt}
          onClose={() => setSelectedAppt(null)}
          onChanged={() => {
            setSelectedAppt(null);
            refresh();
          }}
          onCheckOut={() => {
            onCheckOut(selectedAppt);
            setSelectedAppt(null);
          }}
        />
      )}
    </div>
  );
}
