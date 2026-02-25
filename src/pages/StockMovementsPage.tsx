import { FormEvent, useEffect, useState } from "react";
import {
  WriteBatch,
  collection,
  doc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  updateDoc,
  writeBatch
} from "firebase/firestore";
import { db } from "../firebase";
import { Customer, PackagingItem, Product, StockMovement } from "../types";
import { Modal } from "../components/ui/Modal";

const today = () => new Date().toISOString().split("T")[0];

const defaultForm = {
  productId: "",
  quantity: 1,
  unitPrice: 0,
  customerId: "",
  date: today(),
  note: ""
};

/* ── Helper: apply stock delta for all components linked to a product ── */
function applyStockDelta(
  batch: WriteBatch,
  product: Product,
  packagingItems: PackagingItem[],
  qty: number,
  sign: 1 | -1
) {
  const delta = sign * qty;
  // Finished product
  batch.update(doc(db, "products", product.id), { stockQuantity: increment(delta) });
  // Raw item — deduct capacity × qty grams
  if (product.rawItemId) {
    const pkg = packagingItems.find((p) => p.id === product.packagingItemId);
    const gramsPerUnit = pkg ? pkg.capacity : 0;
    if (gramsPerUnit > 0) {
      batch.update(doc(db, "rawItems", product.rawItemId), {
        stockQuantity: increment(delta * gramsPerUnit)
      });
    }
  }
  // Container (packaging item)
  if (product.packagingItemId) {
    batch.update(doc(db, "packagingItems", product.packagingItemId), {
      stockQuantity: increment(delta)
    });
  }
  // Labels — one piece per label per unit sold
  (product.labelIds ?? []).forEach((labelId) => {
    batch.update(doc(db, "labels", labelId), { stockQuantity: increment(delta) });
  });
}

const StockMovementsPage: React.FC = () => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [packagingItems, setPackagingItems] = useState<PackagingItem[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StockMovement | null>(null);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(defaultForm);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = async () => {
    const [customersSnap, productsSnap, packSnap, movementsSnap] = await Promise.all([
      getDocs(query(collection(db, "customers"), orderBy("createdAt", "desc"))),
      getDocs(query(collection(db, "products"), orderBy("createdAt", "desc"))),
      getDocs(collection(db, "packagingItems")),
      getDocs(
        query(collection(db, "stockMovements"), orderBy("createdAt", "desc"), limit(100))
      )
    ]);
    setCustomers(customersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    setProducts(productsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    setPackagingItems(packSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    setMovements(movementsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
  };

  useEffect(() => { loadData().catch(console.error); }, []);

  const openAdd = () => {
    setEditing(null);
    setForm({ ...defaultForm, date: today() });
    setModalOpen(true);
  };

  const openEdit = (m: StockMovement) => {
    setEditing(m);
    setForm({
      productId: m.productId ?? "",
      quantity: m.quantity,
      unitPrice: m.unitPrice ?? 0,
      customerId: m.customerId ?? "",
      date: m.date ?? today(),
      note: m.note ?? ""
    });
    setModalOpen(true);
  };

  const closeModal = () => { setModalOpen(false); setEditing(null); };

  const onDelete = async (m: StockMovement) => {
    if (!window.confirm("Delete this sale? Stock will be restored.")) return;
    setLoading(true);
    try {
      const batch = writeBatch(db);
      const product = m.productId ? products.find((p) => p.id === m.productId) : undefined;
      if (product) {
        // Restore product + raw item + packaging + labels
        applyStockDelta(batch, product, packagingItems, m.quantity, +1);
      }
      batch.delete(doc(db, "stockMovements", m.id));
      await batch.commit();
      await loadData();
      showToast("✅ Sale deleted — product, raw item, container & labels restocked.");
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.productId || !form.quantity) return;
    setLoading(true);
    try {
      const newQty = Number(form.quantity);
      const batch = writeBatch(db);

      if (editing) {
        const oldQty = Number(editing.quantity);
        const oldProductId = editing.productId ?? "";
        const productChanged = form.productId !== oldProductId;

        if (productChanged) {
          // Restore all stock for old product
          const oldProduct = products.find((p) => p.id === oldProductId);
          if (oldProduct) {
            applyStockDelta(batch, oldProduct, packagingItems, oldQty, +1);
          }
          // Deduct all stock for new product
          const newProduct = products.find((p) => p.id === form.productId);
          if (newProduct) {
            applyStockDelta(batch, newProduct, packagingItems, newQty, -1);
          }
        } else {
          // Same product — only apply the difference
          const delta = newQty - oldQty;
          if (delta !== 0) {
            const product = products.find((p) => p.id === form.productId);
            if (product) {
              applyStockDelta(batch, product, packagingItems, Math.abs(delta), delta > 0 ? -1 : +1);
            }
          }
        }

        await updateDoc(doc(db, "stockMovements", editing.id), {
          productId: form.productId,
          quantity: newQty,
          unitPrice: form.unitPrice > 0 ? form.unitPrice : null,
          customerId: form.customerId || null,
          date: form.date,
          note: form.note.trim()
        });
        await batch.commit();
      } else {
        // New sale — deduct product + raw + packaging + labels
        const product = products.find((p) => p.id === form.productId);
        const movRef = doc(collection(db, "stockMovements"));
        batch.set(movRef, {
          kind: "sale",
          date: form.date,
          productId: form.productId,
          quantity: newQty,
          unitPrice: form.unitPrice > 0 ? form.unitPrice : null,
          customerId: form.customerId || null,
          note: form.note.trim(),
          createdAt: Date.now()
        });
        if (product) {
          applyStockDelta(batch, product, packagingItems, newQty, -1);
        }
        await batch.commit();
      }

      closeModal();
      await loadData();
    } finally {
      setLoading(false);
    }
  };

  const getProduct = (id?: string) => products.find((p) => p.id === id);
  const getCustomer = (id?: string | null) => id ? customers.find((c) => c.id === id) : null;

  const fmtDate = (m: StockMovement) => {
    const d = m.date ?? new Date(m.createdAt).toISOString().split("T")[0];
    return new Date(d + "T00:00:00").toLocaleDateString("en-GB", {
      day: "2-digit", month: "short", year: "numeric"
    });
  };

  const todaySales = movements.filter((m) => m.date === today()).reduce((s, m) => s + m.quantity, 0);
  const totalUnits = movements.reduce((s, m) => s + m.quantity, 0);

  return (
    <div>
      <div className="page-title">Sales</div>
      <div className="page-subtitle">
        Record sales to shops. Each sale deducts finished product stock.
      </div>

      {/* Toast notification */}
      {toast && (
        <div
          style={{
            position: "fixed",
            bottom: "5rem",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 999,
            background: "rgba(15,23,42,0.97)",
            border: "1px solid rgba(34,197,94,0.4)",
            borderRadius: "0.85rem",
            padding: "0.65rem 1.2rem",
            fontSize: "0.82rem",
            color: "#4ade80",
            fontWeight: 500,
            boxShadow: "0 8px 32px rgba(0,0,0,0.5), 0 0 20px rgba(34,197,94,0.15)",
            whiteSpace: "nowrap",
            pointerEvents: "none"
          }}
        >
          {toast}
        </div>
      )}

      {/* ── Quick stats ── */}
      <div className="grid metrics-grid" style={{ marginBottom: "0.85rem" }}>
        <div className="metric">
          <div className="metric-label">Today's units</div>
          <div className="metric-value" style={{ color: "#4ade80" }}>{todaySales}</div>
        </div>
        <div className="metric">
          <div className="metric-label">Total records</div>
          <div className="metric-value">{movements.length}</div>
        </div>
        <div className="metric">
          <div className="metric-label">Total units sold</div>
          <div className="metric-value">{totalUnits}</div>
        </div>
        <div className="metric">
          <div className="metric-label">Customers</div>
          <div className="metric-value">{customers.length}</div>
        </div>
      </div>

      {/* ── Sales list ── */}
      <div className="card">
        <div className="section-title-row">
          <div className="section-title">Recent sales</div>
          <span className="badge-soft">{movements.length} records</span>
        </div>
        <div className="list">
          {movements.map((m) => {
            const product = getProduct(m.productId);
            const customer = getCustomer(m.customerId);
            return (
              <div key={m.id} className="list-row" style={{ alignItems: "flex-start" }}>
                {/* Qty badge */}
                <div
                  style={{
                    flexShrink: 0,
                    minWidth: "2.6rem",
                    textAlign: "center",
                    background: "rgba(34,197,94,0.12)",
                    border: "1px solid rgba(34,197,94,0.4)",
                    borderRadius: "0.5rem",
                    padding: "0.25rem 0.4rem",
                    marginTop: "0.1rem"
                  }}
                >
                  <div style={{ fontSize: "1rem", fontWeight: 700, color: "#4ade80", lineHeight: 1 }}>
                    {m.quantity}
                  </div>
                  <div style={{ fontSize: "0.6rem", color: "#86efac" }}>units</div>
                </div>

                {/* Details */}
                <div className="list-content">
                  {/* Product */}
                  <div className="list-title" style={{ fontWeight: 600 }}>
                    {product?.name ?? "Unknown product"}
                  </div>

                  {/* Brand + date + price row */}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem", marginTop: "0.15rem", alignItems: "center" }}>
                    {product && (
                      <span
                        style={{
                          background: "rgba(59,130,246,0.15)",
                          border: "1px solid rgba(59,130,246,0.3)",
                          borderRadius: "999px",
                          padding: "0.05rem 0.4rem",
                          fontSize: "0.65rem",
                          color: "#93c5fd"
                        }}
                      >
                        {product.brandTag}
                      </span>
                    )}
                    <span style={{ fontSize: "0.72rem", color: "#9ca3af" }}>📅 {fmtDate(m)}</span>
                    {m.unitPrice != null && m.unitPrice > 0 && (
                      <span
                        style={{
                          background: "rgba(251,191,36,0.1)",
                          border: "1px solid rgba(251,191,36,0.3)",
                          borderRadius: "999px",
                          padding: "0.05rem 0.4rem",
                          fontSize: "0.65rem",
                          color: "#fde68a"
                        }}
                      >
                        Rs.{m.unitPrice} × {m.quantity} = Rs.{(m.unitPrice * m.quantity).toLocaleString()}
                      </span>
                    )}
                  </div>

                  {/* Customer row — always rendered, prominent */}
                  <div
                    style={{
                      marginTop: "0.3rem",
                      padding: "0.3rem 0.5rem",
                      borderRadius: "0.45rem",
                      background: customer
                        ? "rgba(251,191,36,0.08)"
                        : "rgba(55,65,81,0.3)",
                      border: customer
                        ? "1px solid rgba(251,191,36,0.25)"
                        : "1px solid rgba(55,65,81,0.4)",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.35rem"
                    }}
                  >
                    <span style={{ fontSize: "0.75rem" }}>🏪</span>
                    {customer ? (
                      <div>
                        <span style={{ fontSize: "0.78rem", fontWeight: 600, color: "#fde68a" }}>
                          {customer.shopName}
                        </span>
                        {(customer.city || customer.district) && (
                          <span style={{ fontSize: "0.7rem", color: "#9ca3af", marginLeft: "0.35rem" }}>
                            {[customer.city, customer.district].filter(Boolean).join(", ")}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span style={{ fontSize: "0.72rem", color: "#6b7280" }}>No customer linked</span>
                    )}
                  </div>

                  {m.note ? (
                    <div
                      style={{
                        marginTop: "0.2rem",
                        fontSize: "0.72rem",
                        color: "#9ca3af",
                        fontStyle: "italic"
                      }}
                    >
                      💬 {m.note}
                    </div>
                  ) : null}
                </div>

                {/* Actions */}
                <div className="row-actions">
                  <button
                    className="btn-icon"
                    title="Edit sale"
                    onClick={() => openEdit(m)}
                  >
                    ✎
                  </button>
                  <button
                    className="btn-icon btn-icon-danger"
                    title="Delete sale"
                    onClick={() => onDelete(m)}
                  >
                    ✕
                  </button>
                </div>
              </div>
            );
          })}
          {movements.length === 0 && (
            <div className="list-row">
              <div className="list-subtitle">No sales yet. Tap ＋ to record one.</div>
            </div>
          )}
        </div>
      </div>

      <button className="fab" onClick={openAdd} title="Record sale">＋</button>

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? "Edit sale" : "New sale"}
      >
        <form className="form" onSubmit={onSubmit}>
          <div className="field">
            <label className="field-label">Date</label>
            <input
              className="field-input"
              type="date"
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="field-label">Product</label>
            <select
              className="field-select"
              value={form.productId}
              onChange={(e) => setForm((f) => ({ ...f, productId: e.target.value }))}
              required
            >
              <option value="">Select product</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.brandTag}) — {p.stockQuantity} in stock
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label">Quantity (packets)</label>
            <input
              className="field-input"
              type="number"
              min={1}
              value={form.quantity}
              onChange={(e) => setForm((f) => ({ ...f, quantity: Number(e.target.value) }))}
            />
          </div>
          <div className="field">
            <label className="field-label">
              Unit price (Rs.) <span style={{ color: "#6b7280", fontWeight: 400 }}>— optional, used for invoicing</span>
            </label>
            <input
              className="field-input"
              type="number"
              min={0}
              step={0.01}
              placeholder="0"
              value={form.unitPrice || ""}
              onChange={(e) => setForm((f) => ({ ...f, unitPrice: Number(e.target.value) }))}
            />
          </div>
          <div className="field">
            <label className="field-label">Customer (optional)</label>
            <select
              className="field-select"
              value={form.customerId}
              onChange={(e) => setForm((f) => ({ ...f, customerId: e.target.value }))}
            >
              <option value="">Not linked</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shopName}{c.city ? ` — ${c.city}` : ""}{c.district ? `, ${c.district}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label">Note (optional)</label>
            <textarea
              className="field-input"
              rows={2}
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            />
          </div>

          {editing && (
            <div
              style={{
                fontSize: "0.72rem",
                color: "#fbbf24",
                background: "rgba(251,191,36,0.08)",
                border: "1px solid rgba(251,191,36,0.25)",
                borderRadius: "0.6rem",
                padding: "0.45rem 0.65rem"
              }}
            >
              ⚠️ Editing will adjust product stock to match the new quantity.
            </div>
          )}

          <button
            className="btn btn-primary"
            disabled={loading || !form.productId || !form.quantity}
            type="submit"
          >
            {loading ? "Saving..." : editing ? "Save changes" : "Record sale"}
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default StockMovementsPage;
