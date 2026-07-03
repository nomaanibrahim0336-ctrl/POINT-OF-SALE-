import { useState } from "react";
import type { Product } from "../types";
import { products } from "../data/mockData";
import { usePos } from "../store/PosContext";
import VariantModal from "./VariantModal";

interface Props {
  activeCategory: string | null;
  search: string;
}

export default function ProductGrid({ activeCategory, search }: Props) {
  const { dispatch } = usePos();
  const [variantProduct, setVariantProduct] = useState<Product | null>(null);

  const q = search.trim().toLowerCase();
  const visible = products.filter((p) => {
    const matchesCategory = activeCategory ? p.categoryId === activeCategory : true;
    const matchesSearch = q ? p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) : true;
    return matchesCategory && matchesSearch;
  });

  function handleTap(p: Product) {
    if (p.hasVariants) {
      setVariantProduct(p);
      return;
    }
    dispatch({
      type: "ADD_LINE",
      line: { productId: p.id, name: p.name, unitPrice: p.price },
    });
  }

  return (
    <div className="product-grid-wrap">
      <div className="product-grid">
        {visible.map((p) => (
          <button key={p.id} className="product-card" onClick={() => handleTap(p)}>
            <div className="product-thumb" style={{ background: p.imageColor }}>
              {p.name.slice(0, 1)}
            </div>
            <div className="product-name">{p.name}</div>
            <div className="product-price">${p.price.toFixed(2)}</div>
            {p.hasVariants ? (
              <div className="product-stock muted">Multiple options</div>
            ) : p.stock <= 5 ? (
              <div className="product-stock low">Low stock: {p.stock}</div>
            ) : (
              <div className="product-stock muted">In stock: {p.stock}</div>
            )}
          </button>
        ))}
        {visible.length === 0 && <p className="muted">No products match.</p>}
      </div>

      {variantProduct && (
        <VariantModal product={variantProduct} onClose={() => setVariantProduct(null)} />
      )}
    </div>
  );
}
