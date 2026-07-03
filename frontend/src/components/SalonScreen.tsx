import { useState } from "react";
import { PosProvider, usePos } from "../store/PosContext";
import { useAppData } from "../store/AppDataContext";
import AppointmentCalendar from "./AppointmentCalendar";
import CategorySidebar from "./CategorySidebar";
import ProductGrid from "./ProductGrid";
import Cart from "./Cart";
import ActionBar from "./ActionBar";
import PinSwitchModal from "./PinSwitchModal";
import ReportsDashboard from "./ReportsDashboard";

function WalkInPanel({
  activeAppointmentId,
  onCheckoutClosed,
}: {
  activeAppointmentId?: string;
  onCheckoutClosed: () => void;
}) {
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const { categories } = useAppData();

  return (
    <>
      <div className="salon-catalog-col">
        <div className="salon-catalog-search">
          <input
            className="search-input"
            placeholder="Search services or products…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="salon-catalog-body">
          <CategorySidebar categories={categories} activeCategory={activeCategory} onSelect={setActiveCategory} />
          <ProductGrid activeCategory={activeCategory} search={search} />
        </div>
      </div>
      <div className="cart-column">
        <div className="table-order-header">
          <strong>{activeAppointmentId ? "Appointment Checkout" : "Walk-In Sale"}</strong>
        </div>
        <Cart />
        <ActionBar appointmentId={activeAppointmentId} onCheckoutClosed={onCheckoutClosed} />
      </div>
    </>
  );
}

function CheckoutBridge({ appointment, onDone }: { appointment: any; onDone: () => void }) {
  const { dispatch } = usePos();
  const [seeded, setSeeded] = useState(false);

  if (!seeded) {
    for (const s of appointment.services) {
      dispatch({
        type: "ADD_LINE",
        line: { productId: s.product_id, name: s.name, unitPrice: Number(s.price_cents) / 100 },
      });
    }
    if (appointment.customer_name) {
      dispatch({
        type: "SET_CUSTOMER",
        customer: { id: appointment.customer_id, name: appointment.customer_name, phone: "", email: "", loyaltyPoints: 0 },
      });
    }
    setSeeded(true);
  }

  return <WalkInPanel activeAppointmentId={appointment.id} onCheckoutClosed={onDone} />;
}

export default function SalonScreen() {
  const { store, logout } = useAppData();
  const [checkoutAppointment, setCheckoutAppointment] = useState<any | null>(null);
  const [pinSwitchOpen, setPinSwitchOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [calendarKey, setCalendarKey] = useState(0);
  const taxRate = store ? Number(store.default_tax_rate) : undefined;

  if (!store) return <div className="loading-screen">Loading store…</div>;

  return (
    <PosProvider taxRate={taxRate} key={checkoutAppointment?.id ?? "walkin"}>
      <div className="pos-app">
        <div className="pos-body salon-body">
          <AppointmentCalendar
            key={calendarKey}
            storeId={store.id}
            onCheckOut={(appt) => setCheckoutAppointment(appt)}
          />
          {checkoutAppointment ? (
            <CheckoutBridge
              appointment={checkoutAppointment}
              onDone={() => {
                setCheckoutAppointment(null);
                setCalendarKey((k) => k + 1);
              }}
            />
          ) : (
            <WalkInPanel onCheckoutClosed={() => setCalendarKey((k) => k + 1)} />
          )}
        </div>
        <div className="footer-links">
          <button className="link-btn" onClick={() => setReportsOpen(true)}>
            Reports
          </button>
          <button className="link-btn" onClick={() => setPinSwitchOpen(true)}>
            Switch User
          </button>
          <button className="link-btn" onClick={logout}>
            Sign out · {store.name}
          </button>
        </div>
      </div>
      {pinSwitchOpen && <PinSwitchModal onClose={() => setPinSwitchOpen(false)} />}
      {reportsOpen && <ReportsDashboard storeId={store.id} onClose={() => setReportsOpen(false)} />}
    </PosProvider>
  );
}
