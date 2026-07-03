import { useState } from "react";
import type { Product } from "../types";
import { usePos } from "../store/PosContext";

export default function VariantModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const { dispatch } = usePos();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [qty, setQty] = useState(1);

  const variants = product.variants ?? [];
  const selected = variants.find((v) => v.id === selectedId);

  function addToCart() {
    if (!selected) return;
    dispatch({
      type: "ADD_LINE",
      line: {
        productId: product.id,
        variantId: selected.id,
        name: `${product.name} (${selected.name})`,
        unitPrice: selected.price,
      },
      qty,
    });
    onClose();
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{product.name}</h3>
        <p className="muted">Select an option</p>
        <div className="variant-list">
          {variants.map((v) => (
            <button
              key={v.id}
              className={selectedId === v.id ? "variant-btn active" : "variant-btn"}
              onClick={() => setSelectedId(v.id)}
              disabled={v.stock === 0}
            >
              <span>{v.name}</span>
              <span className="muted">
                ${v.price.toFixed(2)} {v.stock === 0 ? "· Out of stock" : `· ${v.stock} left`}
              </span>
            </button>
          ))}
        </div>

        {selected && (
          <div className="qty-row">
            <span>Quantity</span>
            <div className="qty-stepper">
              <button onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
              <span>{qty}</span>
              <button onClick={() => setQty((q) => q + 1)}>+</button>
            </div>
          </div>
        )}

        <div className="modal-actions">
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!selected} onClick={addToCart}>
            Add to Cart
          </button>
        </div>
      </div>
    </div>
  );
}
