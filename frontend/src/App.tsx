import { useState } from "react";
import { AppDataProvider, useAppData } from "./store/AppDataContext";
import { PosProvider } from "./store/PosContext";
import Header from "./components/Header";
import CategorySidebar from "./components/CategorySidebar";
import ProductGrid from "./components/ProductGrid";
import Cart from "./components/Cart";
import ActionBar from "./components/ActionBar";
import LoginScreen from "./components/LoginScreen";
import PinSwitchModal from "./components/PinSwitchModal";
import ReportsDashboard from "./components/ReportsDashboard";
import "./pos.css";

function PosScreen() {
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

function AppShell() {
  const { auth, loading } = useAppData();
  if (!auth) return <LoginScreen />;
  if (loading) return <div className="loading-screen">Loading store…</div>;
  return <PosScreen />;
}

export default function App() {
  return (
    <AppDataProvider>
      <AppShell />
    </AppDataProvider>
  );
}
