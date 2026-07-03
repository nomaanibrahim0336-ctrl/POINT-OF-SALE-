import { useState } from "react";
import { usePos } from "../store/PosContext";
import { lookupProductByBarcode } from "../api/api";
import { ApiError } from "../api/client";
import CustomerLookupModal from "./CustomerLookupModal";

interface Props {
  search: string;
  onSearchChange: (v: string) => void;
}

export default function Header({ search, onSearchChange }: Props) {
  const { state, dispatch } = usePos();
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [scanError, setScanError] = useState("");

  async function handleScanSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const { product, variant } = await lookupProductByBarcode(barcodeInput.trim());
      dispatch({
        type: "ADD_LINE",
        line: {
          productId: product.id,
          variantId: variant?.id,
          name: variant ? `${product.name} (${variant.name})` : product.name,
          unitPrice: Number(variant ? variant.price_cents : product.price_cents) / 100,
        },
      });
      setBarcodeInput("");
      setScanError("");
      setBarcodeOpen(false);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : `No product found for barcode "${barcodeInput}"`;
      setScanError(message);
    }
  }

  return (
    <header className="pos-header">
      <div className="search-wrap">
        <span className="search-icon" aria-hidden>⌕</span>
        <input
          className="search-input"
          placeholder="Search products by name or SKU…"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>
      <button className="icon-btn" onClick={() => setBarcodeOpen(true)} title="Scan barcode">
        ▤ Scan
      </button>
      <button className="icon-btn" onClick={() => setCustomerModalOpen(true)} title="Customer lookup">
        {state.cart.customer ? `👤 ${state.cart.customer.name}` : "👤 Customer"}
      </button>

      {barcodeOpen && (
        <div className="modal-overlay" onClick={() => setBarcodeOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Scan / Enter Barcode</h3>
            <form onSubmit={handleScanSubmit}>
              <input
                autoFocus
                className="search-input"
                placeholder="Barcode number"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
              />
              {scanError && <p className="error-text">{scanError}</p>}
              <div className="modal-actions">
                <button type="button" className="btn secondary" onClick={() => setBarcodeOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn primary">
                  Add to Cart
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {customerModalOpen && <CustomerLookupModal onClose={() => setCustomerModalOpen(false)} />}
    </header>
  );
}
