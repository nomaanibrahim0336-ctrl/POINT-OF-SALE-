import { useEffect, useState } from "react";
import {
  fetchEndOfDay,
  fetchLowStock,
  fetchPaymentMethodReport,
  fetchSalesByProduct,
  fetchSalesSummary,
} from "../api/api";

interface Props {
  storeId: string;
  onClose: () => void;
}

function cents(v: string | number) {
  return `$${(Number(v) / 100).toFixed(2)}`;
}

export default function ReportsDashboard({ storeId, onClose }: Props) {
  const [summary, setSummary] = useState<any | null>(null);
  const [byProduct, setByProduct] = useState<any[]>([]);
  const [byPaymentMethod, setByPaymentMethod] = useState<any[]>([]);
  const [endOfDay, setEndOfDay] = useState<any | null>(null);
  const [lowStock, setLowStock] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchSalesSummary(storeId),
      fetchSalesByProduct(storeId),
      fetchPaymentMethodReport(storeId),
      fetchEndOfDay(storeId),
      fetchLowStock(),
    ])
      .then(([s, p, pm, eod, low]) => {
        if (cancelled) return;
        setSummary(s);
        setByProduct(p.data);
        setByPaymentMethod(pm.data);
        setEndOfDay(eod);
        setLowStock(low.data);
      })
      .catch((err) => !cancelled && setError(err.message ?? "Failed to load reports"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [storeId]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal reports-modal" onClick={(e) => e.stopPropagation()}>
        <h3>Reports (last 30 days)</h3>
        {loading && <p className="muted">Loading reports…</p>}
        {error && <p className="error-text">{error}</p>}

        {!loading && !error && (
          <>
            <div className="report-stat-row">
              <div className="report-stat">
                <div className="report-stat-value">{summary.order_count}</div>
                <div className="muted small">Orders</div>
              </div>
              <div className="report-stat">
                <div className="report-stat-value">{cents(summary.gross_sales_cents)}</div>
                <div className="muted small">Gross Sales</div>
              </div>
              <div className="report-stat">
                <div className="report-stat-value">{cents(summary.average_order_cents)}</div>
                <div className="muted small">Avg Order</div>
              </div>
              <div className="report-stat">
                <div className="report-stat-value">{cents(summary.tax_total_cents)}</div>
                <div className="muted small">Tax Collected</div>
              </div>
            </div>

            <h4>Today (End of Day)</h4>
            <div className="report-stat-row">
              <div className="report-stat">
                <div className="report-stat-value">{endOfDay.summary.order_count}</div>
                <div className="muted small">Orders Today</div>
              </div>
              <div className="report-stat">
                <div className="report-stat-value">{cents(endOfDay.summary.gross_sales_cents)}</div>
                <div className="muted small">Gross Sales</div>
              </div>
            </div>
            <table className="report-table">
              <tbody>
                {endOfDay.byPaymentMethod.map((row: any) => (
                  <tr key={row.method}>
                    <td>{row.method}</td>
                    <td className="right">{cents(row.total_cents)}</td>
                  </tr>
                ))}
                {endOfDay.byPaymentMethod.length === 0 && (
                  <tr>
                    <td colSpan={2} className="muted">
                      No sales yet today.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            <h4>Sales by Product</h4>
            <table className="report-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="right">Units</th>
                  <th className="right">Gross</th>
                </tr>
              </thead>
              <tbody>
                {byProduct.map((row) => (
                  <tr key={row.product_id}>
                    <td>{row.name}</td>
                    <td className="right">{row.units_sold}</td>
                    <td className="right">{cents(row.gross_cents)}</td>
                  </tr>
                ))}
                {byProduct.length === 0 && (
                  <tr>
                    <td colSpan={3} className="muted">
                      No sales in this period.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            <h4>Payment Methods</h4>
            <table className="report-table">
              <tbody>
                {byPaymentMethod.map((row) => (
                  <tr key={row.method}>
                    <td>{row.method}</td>
                    <td className="right">{row.payment_count} payments</td>
                    <td className="right">{cents(row.total_cents)}</td>
                  </tr>
                ))}
                {byPaymentMethod.length === 0 && (
                  <tr>
                    <td colSpan={3} className="muted">
                      No payments in this period.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {lowStock.length > 0 && (
              <>
                <h4>Low Stock</h4>
                <table className="report-table">
                  <tbody>
                    {lowStock.map((row) => (
                      <tr key={row.id}>
                        <td>{row.name}</td>
                        <td className="right">{row.stock_quantity} left</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </>
        )}

        <div className="modal-actions">
          <button className="btn secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
