import { useEffect, useState } from "react";
import type { ApiModifierGroup, ApiProduct } from "../api/types";
import { fetchProductModifierGroups } from "../api/api";
import { usePos } from "../store/PosContext";

interface Props {
  product: ApiProduct;
  onClose: () => void;
}

export default function ProductOptionsModal({ product, onClose }: Props) {
  const { dispatch } = usePos();
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    product.variants.length === 1 ? product.variants[0].id : null
  );
  const [modifierGroups, setModifierGroups] = useState<ApiModifierGroup[]>([]);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [qty, setQty] = useState(1);
  const [loadingModifiers, setLoadingModifiers] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchProductModifierGroups(product.id)
      .then((groups) => {
        if (cancelled) return;
        if (groups.length === 0 && product.variants.length === 0) {
          // No options at all: skip the modal and add the plain product directly.
          dispatch({
            type: "ADD_LINE",
            line: { productId: product.id, name: product.name, unitPrice: Number(product.price_cents) / 100 },
          });
          onClose();
          return;
        }
        setModifierGroups(groups);
        const defaults: Record<string, string> = {};
        for (const g of groups) {
          const zeroPriceOption = g.options.find((o) => Number(o.price_delta_cents) === 0);
          if (g.is_required && (zeroPriceOption || g.options[0])) {
            defaults[g.id] = (zeroPriceOption ?? g.options[0]).id;
          }
        }
        setSelectedOptions(defaults);
      })
      .finally(() => !cancelled && setLoadingModifiers(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id]);

  const selectedVariant = product.variants.find((v) => v.id === selectedVariantId);
  const needsVariant = product.variants.length > 0;
  const canAdd = !needsVariant || !!selectedVariant;

  const basePriceCents = Number(selectedVariant ? selectedVariant.price_cents : product.price_cents);

  function toggleOption(groupId: string, optionId: string) {
    setSelectedOptions((prev) => ({ ...prev, [groupId]: prev[groupId] === optionId ? "" : optionId }));
  }

  function addToCart() {
    if (!canAdd) return;
    const modifiers = modifierGroups
      .map((g) => {
        const optionId = selectedOptions[g.id];
        if (!optionId) return null;
        const option = g.options.find((o) => o.id === optionId);
        if (!option || Number(option.price_delta_cents) === 0) return null;
        return { modifierOptionId: option.id, name: option.name, priceDeltaCents: Number(option.price_delta_cents) };
      })
      .filter((m): m is NonNullable<typeof m> => m !== null);

    dispatch({
      type: "ADD_LINE",
      line: {
        productId: product.id,
        variantId: selectedVariant?.id,
        name: selectedVariant ? `${product.name} (${selectedVariant.name})` : product.name,
        unitPrice: basePriceCents / 100,
        modifiers: modifiers.length > 0 ? modifiers : undefined,
      },
      qty,
    });
    onClose();
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{product.name}</h3>

        {needsVariant && (
          <>
            <p className="muted">Select an option</p>
            <div className="variant-list">
              {product.variants.map((v) => (
                <button
                  key={v.id}
                  className={selectedVariantId === v.id ? "variant-btn active" : "variant-btn"}
                  onClick={() => setSelectedVariantId(v.id)}
                  disabled={v.stock_quantity === 0}
                >
                  <span>{v.name}</span>
                  <span className="muted">
                    ${(Number(v.price_cents) / 100).toFixed(2)}{" "}
                    {v.stock_quantity === 0 ? "· Out of stock" : `· ${v.stock_quantity} left`}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        {!loadingModifiers &&
          modifierGroups.map((g) => (
            <div key={g.id} className="modifier-group">
              <p className="muted">
                {g.name}
                {g.is_required ? " (required)" : ""}
              </p>
              <div className="variant-list">
                {g.options.map((o) => (
                  <button
                    key={o.id}
                    className={selectedOptions[g.id] === o.id ? "variant-btn active" : "variant-btn"}
                    onClick={() => toggleOption(g.id, o.id)}
                  >
                    <span>{o.name}</span>
                    <span className="muted">
                      {Number(o.price_delta_cents) === 0
                        ? "No charge"
                        : `+$${(Number(o.price_delta_cents) / 100).toFixed(2)}`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}

        <div className="qty-row">
          <span>Quantity</span>
          <div className="qty-stepper">
            <button onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
            <span>{qty}</span>
            <button onClick={() => setQty((q) => q + 1)}>+</button>
          </div>
        </div>

        <div className="modal-actions">
          <button className="btn secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!canAdd} onClick={addToCart}>
            Add to Cart
          </button>
        </div>
      </div>
    </div>
  );
}
