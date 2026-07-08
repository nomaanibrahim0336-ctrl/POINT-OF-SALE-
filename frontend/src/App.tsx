import { useState } from "react";
import { AppDataProvider, useAppData } from "./store/AppDataContext";
import { PosProvider } from "./store/PosContext";
import Header from "./components/Header";
import CategorySidebar from "./components/CategorySidebar";
import ProductGrid from "./components/ProductGrid";
import Cart from "./components/Cart";
import ActionBar from "./components/ActionBar";
import LoginScreen from "./components/LoginScreen";
import SignupScreen from "./components/SignupScreen";
import PinSwitchModal from "./components/PinSwitchModal";
import ReportsDashboard from "./components/ReportsDashboard";
import FloorPlanScreen from "./components/FloorPlanScreen";
import TableOrderScreen from "./components/TableOrderScreen";
import KitchenDisplay from "./components/KitchenDisplay";
import SalonScreen from "./components/SalonScreen";
import WorkOrderBoard from "./components/WorkOrderBoard";
import WorkOrderDetailScreen from "./components/WorkOrderDetailScreen";
import "./pos.css";

function RetailPosScreen() {
  const { store, categories, logout } = useAppData();
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [pinSwitchOpen, setPinSwitchOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const taxRate = store ? Number(store.default_tax_rate) : undefined;

  return (
    <PosProvider taxRate={taxRate}>
      <div className="pos-app">
        <Header search={search} onSearchChange={setSearch} />
        <div className="pos-body">
          <CategorySidebar categories={categories} activeCategory={activeCategory} onSelect={setActiveCategory} />
          <ProductGrid activeCategory={activeCategory} search={search} />
          <div className="cart-column">
            <Cart />
            <ActionBar />
            <div className="footer-links">
              <button className="link-btn" onClick={() => setReportsOpen(true)}>
                Reports
              </button>
              <button className="link-btn" onClick={() => setPinSwitchOpen(true)}>
                Switch User
              </button>
              <button className="link-btn" onClick={logout}>
                Sign out{store ? ` · ${store.name}` : ""}
              </button>
            </div>
          </div>
        </div>
      </div>
      {pinSwitchOpen && <PinSwitchModal onClose={() => setPinSwitchOpen(false)} />}
      {reportsOpen && store && <ReportsDashboard storeId={store.id} onClose={() => setReportsOpen(false)} />}
    </PosProvider>
  );
}

type RestaurantView =
  | { screen: "floor-plan" }
  | { screen: "table"; tableId: string; sessionId: string; tableLabel: string }
  | { screen: "kitchen" };

function RestaurantPosScreen() {
  const { store, logout } = useAppData();
  const [view, setView] = useState<RestaurantView>({ screen: "floor-plan" });
  const [pinSwitchOpen, setPinSwitchOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);

  if (!store) return <div className="loading-screen">Loading store…</div>;

  if (view.screen === "table") {
    return (
      <TableOrderScreen
        tableId={view.tableId}
        sessionId={view.sessionId}
        tableLabel={view.tableLabel}
        onBack={() => setView({ screen: "floor-plan" })}
      />
    );
  }

  return (
    <div className="pos-app">
      <FloorPlanScreen
        storeId={store.id}
        onOpenTable={(tableId, sessionId, tableLabel) => setView({ screen: "table", tableId, sessionId, tableLabel })}
        onOpenKitchen={() => setView({ screen: "kitchen" })}
      />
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
      {view.screen === "kitchen" && (
        <KitchenDisplay storeId={store.id} onClose={() => setView({ screen: "floor-plan" })} />
      )}
      {pinSwitchOpen && <PinSwitchModal onClose={() => setPinSwitchOpen(false)} />}
      {reportsOpen && <ReportsDashboard storeId={store.id} onClose={() => setReportsOpen(false)} />}
    </div>
  );
}

function RepairPosScreen() {
  const { store, logout } = useAppData();
  const [openWorkOrderId, setOpenWorkOrderId] = useState<string | null>(null);
  const [pinSwitchOpen, setPinSwitchOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);

  if (!store) return <div className="loading-screen">Loading store…</div>;

  if (openWorkOrderId) {
    return <WorkOrderDetailScreen workOrderId={openWorkOrderId} onBack={() => setOpenWorkOrderId(null)} />;
  }

  return (
    <div className="pos-app">
      <WorkOrderBoard storeId={store.id} onOpenWorkOrder={setOpenWorkOrderId} />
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
      {pinSwitchOpen && <PinSwitchModal onClose={() => setPinSwitchOpen(false)} />}
      {reportsOpen && <ReportsDashboard storeId={store.id} onClose={() => setReportsOpen(false)} />}
    </div>
  );
}

function AppShell() {
  const { auth, loading, businessType } = useAppData();
  const [showSignup, setShowSignup] = useState(false);
  if (!auth) {
    return showSignup ? (
      <SignupScreen onBackToLogin={() => setShowSignup(false)} />
    ) : (
      <LoginScreen onShowSignup={() => setShowSignup(true)} />
    );
  }
  if (loading) return <div className="loading-screen">Loading store…</div>;
  if (businessType === "restaurant") return <RestaurantPosScreen />;
  if (businessType === "salon") return <SalonScreen />;
  if (businessType === "repair") return <RepairPosScreen />;
  return <RetailPosScreen />;
}

export default function App() {
  return (
    <AppDataProvider>
      <AppShell />
    </AppDataProvider>
  );
}
