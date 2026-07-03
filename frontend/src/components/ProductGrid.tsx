import { useEffect, useState } from "react";
import type { ApiProduct } from "../api/types";
import { fetchProducts } from "../api/api";
import ProductOptionsModal from "./ProductOptionsModal";

interface Props {
  activeCategory: string | null;
  search: string;
}

const SWATCHES = ["#4f7cff", "#6b5cff", "#ff9d4f", "#ff5c7a", "#c77b3c", "#2fd3c8", "#38b6ff", "#ffce4f", "#8ee06a", "#a35c3c"];
function swatchFor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) % SWATCHES.length;
  return SWATCHES[hash];
}

export default function ProductGrid({ activeCategory, search }: Props) {
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [optionsProduct, setOptionsProduct] = useState<ApiProduct | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const data = await fetchProducts({
          search: search || undefined,
          categoryId: activeCategory ?? undefined,
        });
        if (!cancelled) {
          setProducts(data);
          setError(null);
        }
      } catch (err: any) {
        if (!cancelled) setError(err.message ?? "Failed to load products");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeCategory, search]);

  function handleTap(p: ApiProduct) {
    if (p.variants.length > 0) {
      setOptionsProduct(p);
      return;
    }
    // Still open the modal if the product might have modifiers; ProductOptionsModal
    // fetches modifier groups itself and falls back to a direct add when there are none.
    setOptionsProduct(p);
  }

  return (
    <div className="product-grid-wrap">
      {loading && <p className="muted">Loading products…</p>}
      {error && <p className="error-text">{error}</p>}
      {!loading && !error && (
        <div className="product-grid">
          {products.map((p) => {
            const priceCents = Number(p.price_cents);
            const stock = p.stock_quantity;
            return (
              <button key={p.id} className="product-card" onClick={() => handleTap(p)}>
                <div className="product-thumb" style={{ background: swatchFor(p.id) }}>
                  {p.name.slice(0, 1)}
                </div>
                <div className="product-name">{p.name}</div>
                <div className="product-price">${(priceCents / 100).toFixed(2)}</div>
                {p.variants.length > 0 ? (
                  <div className="product-stock muted">Multiple options</div>
                ) : !p.track_inventory ? null : stock <= 5 ? (
                  <div className="product-stock low">Low stock: {stock}</div>
                ) : (
                  <div className="product-stock muted">In stock: {stock}</div>
                )}
              </button>
            );
          })}
          {products.length === 0 && <p className="muted">No products match.</p>}
        </div>
      )}

      {optionsProduct && <ProductOptionsModal product={optionsProduct} onClose={() => setOptionsProduct(null)} />}
    </div>
  );
}
