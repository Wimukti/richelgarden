import { useEffect, useState } from "react";
import { collection, doc, getDoc, getDocs, limit, orderBy, query } from "firebase/firestore";
import { db } from "../firebase";
import { Customer, Label, PackagingItem, Product, RawItem, StockMovement } from "../types";

type LowStockSettings = {
  enabled: boolean;
  thresholdProducts: number;
  thresholdRaw: number;
  thresholdContainers: number;
  thresholdLabels: number;
};

const defaultLowStockSettings: LowStockSettings = {
  enabled: true,
  thresholdProducts: 20,
  thresholdRaw: 1000,
  thresholdContainers: 50,
  thresholdLabels: 50
};

/* ─── tiny SVG bar chart ─── */
type BarDatum = { label: string; value: number };

const BarChart: React.FC<{ data: BarDatum[]; color?: string }> = ({
  data,
  color = "#4ade80"
}) => {
  const max = Math.max(...data.map((d) => d.value), 1);
  const W = 300;
  const H = 80;
  const barW = Math.floor((W - (data.length - 1) * 4) / data.length);

  const PAD_TOP = 14; // space above the tallest bar for the value label
  return (
    <svg
      viewBox={`0 0 ${W} ${H + PAD_TOP + 18}`}
      style={{ width: "100%", height: "auto", display: "block" }}
    >
      {data.map((d, i) => {
        const barH = Math.max(2, Math.round((d.value / max) * H));
        const x = i * (barW + 4);
        const y = PAD_TOP + (H - barH);
        return (
          <g key={i}>
            <rect x={x} y={y} width={barW} height={barH} rx={3} fill={color} opacity={0.85} />
            {d.value > 0 && (
              <text x={x + barW / 2} y={y - 3} textAnchor="middle" fontSize={8} fill={color}>
                {d.value}
              </text>
            )}
            <text x={x + barW / 2} y={PAD_TOP + H + 14} textAnchor="middle" fontSize={8} fill="#6b7280">
              {d.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

/* ─── horizontal ratio bar ─── */
const RatioBar: React.FC<{ value: number; max: number; color: string }> = ({ value, max, color }) => {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div
      style={{
        height: "6px",
        borderRadius: "999px",
        background: "rgba(55,65,81,0.5)",
        overflow: "hidden",
        marginTop: "0.3rem"
      }}
    >
      <div
        style={{
          width: `${pct}%`,
          height: "100%",
          borderRadius: "999px",
          background: color,
          transition: "width 0.4s ease"
        }}
      />
    </div>
  );
};

/* ─── helpers ─── */
const last7Days = (): string[] => {
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().split("T")[0]);
  }
  return days;
};

const shortDay = (iso: string) => {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-GB", { weekday: "short" }).slice(0, 3);
};

/* ─── component ─── */
const DashboardPage: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [rawItems, setRawItems] = useState<RawItem[]>([]);
  const [packagingItems, setPackagingItems] = useState<PackagingItem[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [lsSettings, setLsSettings] = useState<LowStockSettings>(defaultLowStockSettings);

  useEffect(() => {
    const load = async () => {
      const [prodSnap, rawSnap, packSnap, labSnap, custSnap, movSnap, lsSnap] =
        await Promise.all([
          getDocs(collection(db, "products")),
          getDocs(collection(db, "rawItems")),
          getDocs(collection(db, "packagingItems")),
          getDocs(collection(db, "labels")),
          getDocs(collection(db, "customers")),
          getDocs(query(collection(db, "stockMovements"), orderBy("createdAt", "desc"), limit(200))),
          getDoc(doc(db, "settings", "app"))
        ]);
      setProducts(prodSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
      setRawItems(rawSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
      setPackagingItems(packSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
      setLabels(labSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
      setCustomers(custSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
      setMovements(movSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
      if (lsSnap.exists()) {
        setLsSettings((prev) => ({ ...prev, ...(lsSnap.data() as Partial<LowStockSettings>) }));
      }
    };
    load().catch(console.error);
  }, []);

  // ── derived stats ──
  const today = new Date().toISOString().split("T")[0];
  const todayUnits = movements.filter((m) => m.date === today).reduce((s, m) => s + m.quantity, 0);
  const totalUnits = movements.reduce((s, m) => s + m.quantity, 0);

  // sales last 7 days
  const days7 = last7Days();
  const salesByDay: BarDatum[] = days7.map((iso) => ({
    label: shortDay(iso),
    value: movements.filter((m) => m.date === iso).reduce((s, m) => s + m.quantity, 0)
  }));

  // top products
  const unitsByProduct: Record<string, number> = {};
  movements.forEach((m) => {
    if (m.productId) unitsByProduct[m.productId] = (unitsByProduct[m.productId] ?? 0) + m.quantity;
  });
  const topProducts = Object.entries(unitsByProduct)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, units]) => ({
      name: products.find((p) => p.id === id)?.name ?? "Unknown",
      brandTag: products.find((p) => p.id === id)?.brandTag ?? "",
      units
    }));
  const maxProductUnits = topProducts[0]?.units ?? 1;

  // ── top customers by units ──
  const unitsByCustomer: Record<string, number> = {};
  const txnsByCustomer: Record<string, number> = {};
  movements.forEach((m) => {
    if (m.customerId) {
      unitsByCustomer[m.customerId] = (unitsByCustomer[m.customerId] ?? 0) + m.quantity;
      txnsByCustomer[m.customerId] = (txnsByCustomer[m.customerId] ?? 0) + 1;
    }
  });
  const topCustomers = Object.entries(unitsByCustomer)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([id, units]) => {
      const c = customers.find((c) => c.id === id);
      return {
        id,
        name: c?.shopName ?? "Unknown shop",
        location: [c?.city, c?.district].filter(Boolean).join(", "),
        units,
        txns: txnsByCustomer[id] ?? 0
      };
    });
  const maxCustomerUnits = topCustomers[0]?.units ?? 1;

  // ── sales by city ──
  const unitsByCity: Record<string, number> = {};
  movements.forEach((m) => {
    if (m.customerId) {
      const c = customers.find((c) => c.id === m.customerId);
      const city = c?.city || "Other";
      unitsByCity[city] = (unitsByCity[city] ?? 0) + m.quantity;
    }
  });
  const districtData: BarDatum[] = Object.entries(unitsByCity)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([label, value]) => ({ label: label.slice(0, 6), value }));

  // low stock
  const lowProducts = lsSettings.enabled ? products.filter((p) => p.stockQuantity <= lsSettings.thresholdProducts) : [];
  const lowRaw = lsSettings.enabled ? rawItems.filter((r) => r.stockQuantity <= lsSettings.thresholdRaw) : [];
  const lowPack = lsSettings.enabled ? packagingItems.filter((p) => p.stockQuantity <= lsSettings.thresholdContainers) : [];
  const lowLabels = lsSettings.enabled ? labels.filter((l) => l.stockQuantity <= lsSettings.thresholdLabels) : [];
  const totalAlerts = lowProducts.length + lowRaw.length + lowPack.length + lowLabels.length;

  // recent 5 sales
  const recent5 = movements.slice(0, 5);
  const fmtDate = (m: StockMovement) => {
    const d = m.date ?? new Date(m.createdAt).toISOString().split("T")[0];
    return new Date(d + "T00:00:00").toLocaleDateString("en-GB", {
      day: "2-digit", month: "short"
    });
  };

  return (
    <div>
      <div className="page-title">Dashboard</div>
      <div className="page-subtitle">
        Richel Garden · McFlare · Zestora — inventory &amp; sales overview
      </div>

      {/* ── Metric cards ── */}
      <div className="grid metrics-grid" style={{ marginBottom: "0.85rem" }}>
        <div className="metric">
          <div className="metric-label">Today's units</div>
          <div className="metric-value" style={{ color: "#4ade80", fontSize: "1.4rem" }}>
            {todayUnits}
          </div>
        </div>
        <div className="metric">
          <div className="metric-label">Total units sold</div>
          <div className="metric-value" style={{ fontSize: "1.4rem" }}>{totalUnits}</div>
        </div>
        <div className="metric">
          <div className="metric-label">Products</div>
          <div className="metric-value" style={{ fontSize: "1.4rem" }}>{products.length}</div>
        </div>
        <div className="metric">
          <div className="metric-label">Shops</div>
          <div className="metric-value" style={{ fontSize: "1.4rem" }}>{customers.length}</div>
        </div>
      </div>

      {/* ── Sales chart (last 7 days) ── */}
      <div className="card" style={{ marginBottom: "0.85rem" }}>
        <div className="section-title-row">
          <div className="section-title">Sales — last 7 days</div>
          <span className="badge-soft">units</span>
        </div>
        <div style={{ marginTop: "0.75rem", padding: "0 0.25rem" }}>
          <BarChart data={salesByDay} color="#4ade80" />
        </div>
      </div>

      {/* ── Top products + Recent sales ── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr",
          gap: "0.85rem",
          marginBottom: "0.85rem"
        }}
        className="dashboard-2col"
      >
        {/* Top products */}
        <div className="card">
          <div className="section-title-row">
            <div className="section-title">Top products</div>
            <span className="badge-soft">by units</span>
          </div>
          <div style={{ marginTop: "0.6rem", display: "flex", flexDirection: "column", gap: "0.65rem" }}>
            {topProducts.length === 0 && (
              <div className="list-subtitle">No sales recorded yet.</div>
            )}
            {topProducts.map((p, i) => (
              <div key={i}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <div>
                    <span style={{ fontSize: "0.82rem", fontWeight: 500 }}>{p.name}</span>
                    <span
                      style={{
                        marginLeft: "0.4rem",
                        fontSize: "0.65rem",
                        color: "#93c5fd",
                        background: "rgba(59,130,246,0.15)",
                        border: "1px solid rgba(59,130,246,0.3)",
                        borderRadius: "999px",
                        padding: "0.05rem 0.35rem"
                      }}
                    >
                      {p.brandTag}
                    </span>
                  </div>
                  <span style={{ fontSize: "0.8rem", fontWeight: 600, color: "#4ade80" }}>
                    {p.units}
                  </span>
                </div>
                <RatioBar value={p.units} max={maxProductUnits} color="#22c55e" />
              </div>
            ))}
          </div>
        </div>

        {/* Recent 5 sales */}
        <div className="card">
          <div className="section-title-row">
            <div className="section-title">Recent sales</div>
            <span className="badge-soft">last 5</span>
          </div>
          <div className="list" style={{ marginTop: "0.5rem" }}>
            {recent5.length === 0 && (
              <div className="list-row">
                <div className="list-subtitle">No sales yet.</div>
              </div>
            )}
            {recent5.map((m) => {
              const prod = products.find((p) => p.id === m.productId);
              const cust = customers.find((c) => c.id === m.customerId);
              return (
                <div key={m.id} className="list-row">
                  <div className="list-content">
                    <div className="list-title">{prod?.name ?? "—"}</div>
                    <div className="list-subtitle">
                      {fmtDate(m)}
                      {cust ? ` · ${cust.shopName}` : ""}
                    </div>
                    {cust && (cust.city || cust.district) && (
                      <div className="list-subtitle" style={{ fontSize: "0.68rem", color: "#6b7280" }}>
                        📍 {[cust.city, cust.district].filter(Boolean).join(", ")}
                      </div>
                    )}
                  </div>
                  <div
                    style={{
                      flexShrink: 0,
                      fontSize: "0.85rem",
                      fontWeight: 700,
                      color: "#4ade80"
                    }}
                  >
                    ×{m.quantity}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Customer analytics ── */}
      <div className="card" style={{ marginBottom: "0.85rem" }}>
        <div className="section-title-row">
          <div className="section-title">Top customers</div>
          <span className="badge-soft">by units</span>
        </div>
        {topCustomers.length === 0 ? (
          <div className="list-subtitle" style={{ marginTop: "0.5rem" }}>
            No customer-linked sales yet.
          </div>
        ) : (
          <div style={{ marginTop: "0.6rem", display: "flex", flexDirection: "column", gap: "0.65rem" }}>
            {topCustomers.map((c, i) => (
              <div key={c.id}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flexWrap: "wrap" }}>
                      <span
                        style={{
                          fontSize: "0.75rem",
                          fontWeight: 600,
                          color: "#fde68a",
                          background: "rgba(251,191,36,0.1)",
                          border: "1px solid rgba(251,191,36,0.25)",
                          borderRadius: "999px",
                          padding: "0.05rem 0.4rem"
                        }}
                      >
                        #{i + 1}
                      </span>
                      <span style={{ fontSize: "0.82rem", fontWeight: 500 }}>{c.name}</span>
                    </div>
                    {c.location && (
                      <div style={{ fontSize: "0.68rem", color: "#6b7280", marginTop: "0.1rem" }}>
                        📍 {c.location} · {c.txns} order{c.txns !== 1 ? "s" : ""}
                      </div>
                    )}
                  </div>
                  <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "#fb923c", flexShrink: 0, marginLeft: "0.5rem" }}>
                    {c.units} units
                  </span>
                </div>
                <RatioBar value={c.units} max={maxCustomerUnits} color="#f97316" />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Sales by district/city ── */}
      {districtData.length > 0 && (
        <div className="card" style={{ marginBottom: "0.85rem" }}>
          <div className="section-title-row">
            <div className="section-title">Sales by city</div>
            <span className="badge-soft">by city</span>
          </div>
          <div style={{ marginTop: "0.75rem", padding: "0 0.25rem" }}>
            <BarChart data={districtData} color="#fb923c" />
          </div>
        </div>
      )}

      {/* ── Low stock alerts ── */}
      {totalAlerts > 0 && (
        <div className="card" style={{ marginBottom: "0.85rem" }}>
          <div className="section-title-row">
            <div className="section-title">⚠️ Low stock alerts</div>
            <span
              className="badge-soft"
              style={{ color: "#f97316", borderColor: "rgba(249,115,22,0.5)" }}
            >
              {totalAlerts} items
            </span>
          </div>
          <div className="list" style={{ marginTop: "0.5rem" }}>
            {lowProducts.map((p) => (
              <div key={p.id} className="list-row">
                <div className="list-content">
                  <div className="list-title">{p.name}</div>
                  <div className="list-subtitle">Product · {p.brandTag}</div>
                </div>
                <div style={{ fontSize: "0.75rem", color: "#f97316", flexShrink: 0 }}>
                  {p.stockQuantity} packets
                </div>
              </div>
            ))}
            {lowRaw.map((r) => (
              <div key={r.id} className="list-row">
                <div className="list-content">
                  <div className="list-title">{r.name}</div>
                  <div className="list-subtitle">Raw item</div>
                </div>
                <div style={{ fontSize: "0.75rem", color: "#f97316", flexShrink: 0 }}>
                  {r.stockQuantity} g
                </div>
              </div>
            ))}
            {lowPack.map((p) => (
              <div key={p.id} className="list-row">
                <div className="list-content">
                  <div className="list-title">{p.name}</div>
                  <div className="list-subtitle">Container · {p.kind}</div>
                </div>
                <div style={{ fontSize: "0.75rem", color: "#f97316", flexShrink: 0 }}>
                  {p.stockQuantity} pcs
                </div>
              </div>
            ))}
            {lowLabels.map((l) => (
              <div key={l.id} className="list-row">
                <div className="list-content">
                  <div className="list-title">{l.name}</div>
                  <div className="list-subtitle">Label · {l.type}</div>
                </div>
                <div style={{ fontSize: "0.75rem", color: "#f97316", flexShrink: 0 }}>
                  {l.stockQuantity} pcs
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Inventory summary ── */}
      <div className="card">
        <div className="section-title-row">
          <div className="section-title">Inventory summary</div>
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, 1fr)",
            gap: "0.6rem",
            marginTop: "0.6rem"
          }}
        >
          {[
            { label: "Finished products", value: products.length, sub: `${products.reduce((s, p) => s + p.stockQuantity, 0)} packets total`, color: "#4ade80" },
            { label: "Raw items", value: rawItems.length, sub: `${rawItems.reduce((s, r) => s + r.stockQuantity, 0)} g total`, color: "#60a5fa" },
            { label: "Containers", value: packagingItems.length, sub: `${packagingItems.reduce((s, p) => s + p.stockQuantity, 0)} pcs total`, color: "#a78bfa" },
            { label: "Labels", value: labels.length, sub: `${labels.reduce((s, l) => s + l.stockQuantity, 0)} pcs total`, color: "#f472b6" }
          ].map((item) => (
            <div
              key={item.label}
              style={{
                background: "rgba(15,23,42,0.7)",
                border: "1px solid rgba(55,65,81,0.6)",
                borderRadius: "0.75rem",
                padding: "0.65rem 0.75rem"
              }}
            >
              <div style={{ fontSize: "0.65rem", color: "#9ca3af" }}>{item.label}</div>
              <div style={{ fontSize: "1.3rem", fontWeight: 700, color: item.color, lineHeight: 1.2 }}>
                {item.value}
              </div>
              <div style={{ fontSize: "0.65rem", color: "#6b7280", marginTop: "0.1rem" }}>
                {item.sub}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
