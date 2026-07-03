import { useState } from "react";
import { PosProvider } from "./store/PosContext";
import Header from "./components/Header";
import CategorySidebar from "./components/CategorySidebar";
import ProductGrid from "./components/ProductGrid";
import Cart from "./components/Cart";
import ActionBar from "./components/ActionBar";
import "./pos.css";

function PosScreen() {
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  return (
    <div className="pos-app">
      <Header search={search} onSearchChange={setSearch} />
      <div className="pos-body">
        <CategorySidebar activeCategory={activeCategory} onSelect={setActiveCategory} />
        <ProductGrid activeCategory={activeCategory} search={search} />
        <div className="cart-column">
          <Cart />
          <ActionBar />
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <PosProvider>
      <PosScreen />
    </PosProvider>
  );
}
