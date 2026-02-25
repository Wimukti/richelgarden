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

  /* ─────────────────────────────────────────────
     SALES REPORT
  ───────────────────────────────────────────── */
  const [reportOpen, setReportOpen] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [allMovements, setAllMovements] = useState<StockMovement[]>([]);
  const [reportFrom, setReportFrom] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [reportTo, setReportTo] = useState(today);

  const openReport = async () => {
    setReportOpen(true);
    setReportLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, "stockMovements"), orderBy("date", "desc"))
      );
      setAllMovements(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    } finally {
      setReportLoading(false);
    }
  };

  const setQuickPeriod = (period: "today" | "week" | "month" | "lastMonth" | "last30" | "all") => {
    const now = new Date();
    const y = now.getFullYear(), mo = now.getMonth();
    const pad = (n: number) => String(n).padStart(2, "0");
    switch (period) {
      case "today":
        setReportFrom(today()); setReportTo(today()); break;
      case "week": {
        const d = new Date(now);
        d.setDate(now.getDate() - ((now.getDay() + 6) % 7));
        setReportFrom(d.toISOString().split("T")[0]); setReportTo(today()); break;
      }
      case "month":
        setReportFrom(`${y}-${pad(mo + 1)}-01`); setReportTo(today()); break;
      case "lastMonth": {
        const py = mo === 0 ? y - 1 : y, pm = mo === 0 ? 12 : mo;
        const lastDay = new Date(py, pm, 0).getDate();
        setReportFrom(`${py}-${pad(pm)}-01`); setReportTo(`${py}-${pad(pm)}-${lastDay}`); break;
      }
      case "last30": {
        const d = new Date(now); d.setDate(now.getDate() - 30);
        setReportFrom(d.toISOString().split("T")[0]); setReportTo(today()); break;
      }
      case "all": setReportFrom(""); setReportTo(""); break;
    }
  };

  const fmtDateStr = (s: string) =>
    s ? new Date(s + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "";

  const fmtRs = (n: number) =>
    n > 0 ? `Rs. ${n.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—";

  /* Compute report analytics from allMovements + date filter */
  const getReportData = () => {
    const filtered = allMovements.filter((m) => {
      const d = m.date ?? new Date(m.createdAt).toISOString().split("T")[0];
      if (reportFrom && d < reportFrom) return false;
      if (reportTo && d > reportTo) return false;
      return true;
    });

    const totalOrders = filtered.length;
    const totalUnitsR = filtered.reduce((s, m) => s + m.quantity, 0);
    const totalRevenue = filtered.reduce((s, m) => s + (m.unitPrice ? m.unitPrice * m.quantity : 0), 0);
    const hasRevenue = filtered.some((m) => m.unitPrice);

    // By product
    type PStat = { name: string; brand: string; orders: number; units: number; revenue: number };
    const byProduct = new Map<string, PStat>();
    filtered.forEach((m) => {
      const p = getProduct(m.productId);
      if (!p) return;
      const e = byProduct.get(p.id) ?? { name: p.name, brand: p.brandTag, orders: 0, units: 0, revenue: 0 };
      e.orders++; e.units += m.quantity;
      if (m.unitPrice) e.revenue += m.unitPrice * m.quantity;
      byProduct.set(p.id, e);
    });
    const productStats = Array.from(byProduct.values()).sort((a, b) => b.units - a.units);

    // By customer
    type CStat = { name: string; city: string; orders: number; units: number; revenue: number };
    const byCustomer = new Map<string, CStat>();
    filtered.forEach((m) => {
      const key = m.customerId ?? "__none__";
      const c = m.customerId ? getCustomer(m.customerId) : null;
      const e = byCustomer.get(key) ?? { name: c?.shopName ?? "Not linked", city: c?.city ?? "—", orders: 0, units: 0, revenue: 0 };
      e.orders++; e.units += m.quantity;
      if (m.unitPrice) e.revenue += m.unitPrice * m.quantity;
      byCustomer.set(key, e);
    });
    const customerStats = Array.from(byCustomer.values()).sort((a, b) => b.units - a.units);

    // By city
    type CityStat = { city: string; orders: number; units: number; revenue: number };
    const byCity = new Map<string, CityStat>();
    filtered.forEach((m) => {
      const c = m.customerId ? getCustomer(m.customerId) : null;
      const city = c?.city ?? "Unknown";
      const e = byCity.get(city) ?? { city, orders: 0, units: 0, revenue: 0 };
      e.orders++; e.units += m.quantity;
      if (m.unitPrice) e.revenue += m.unitPrice * m.quantity;
      byCity.set(city, e);
    });
    const cityStats = Array.from(byCity.values()).sort((a, b) => b.units - a.units);

    // Monthly timeline
    type MonthStat = { monthKey: string; label: string; orders: number; units: number; revenue: number };
    const byMonth = new Map<string, MonthStat>();
    filtered.forEach((m) => {
      const d = m.date ?? new Date(m.createdAt).toISOString().split("T")[0];
      const mk = d.slice(0, 7);
      const label = new Date(mk + "-01T00:00:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" });
      const e = byMonth.get(mk) ?? { monthKey: mk, label, orders: 0, units: 0, revenue: 0 };
      e.orders++; e.units += m.quantity;
      if (m.unitPrice) e.revenue += m.unitPrice * m.quantity;
      byMonth.set(mk, e);
    });
    const monthStats = Array.from(byMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);

    const periodLabel =
      reportFrom || reportTo
        ? `${reportFrom ? fmtDateStr(reportFrom) : "Beginning"} — ${reportTo ? fmtDateStr(reportTo) : "Today"}`
        : "All time";

    return { filtered, totalOrders, totalUnitsR, totalRevenue, hasRevenue, productStats, customerStats, cityStats, monthStats, periodLabel };
  };

  /* Live preview for modal header */
  const reportPreview = (() => {
    if (!allMovements.length) return null;
    const { totalOrders, totalUnitsR, totalRevenue } = getReportData();
    return { totalOrders, totalUnitsR, totalRevenue };
  })();

  /* ── Export PDF ── */
  const exportReportPDF = () => {
    const { filtered, totalOrders, totalUnitsR, totalRevenue, hasRevenue,
      productStats, customerStats, cityStats, monthStats, periodLabel } = getReportData();
    const ts = new Date().toLocaleString("en-GB");

    const th = `background:#1e3a2e;color:#4ade80;padding:7px 10px;text-align:left;border:1px solid #2d5a40;font-weight:600;font-size:11px;`;
    const thR = th + "text-align:right;";
    const td = `padding:6px 10px;border:1px solid #e5e7eb;font-size:11px;`;
    const tdR = td + "text-align:right;";
    const alt = `background:#f9fafb;`;

    const tbl = (headers: [string, boolean][], rows: (string | number)[][]) => {
      if (!rows.length) return `<p style="color:#9ca3af;font-size:11px;margin:4px 0 16px">No data</p>`;
      return `<table style="border-collapse:collapse;width:100%;margin-bottom:1.4rem;font-size:11px;">
        <thead><tr>${headers.map(([h, r]) => `<th style="${r ? thR : th}">${h}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((row, i) =>
        `<tr style="${i % 2 === 1 ? alt : ""}">${row.map((c, ci) =>
          `<td style="${headers[ci]?.[1] ? tdR : td}">${c}</td>`
        ).join("")}</tr>`
      ).join("")}</tbody>
      </table>`;
    };

    // Monthly bar chart (SVG)
    const maxUnits = Math.max(...monthStats.map((m) => m.units), 1);
    const barW = 36, barGap = 8, chartH = 80;
    const barChart = monthStats.length > 1 ? `
      <svg width="${monthStats.length * (barW + barGap)}" height="${chartH + 28}" style="overflow:visible;display:block;margin:8px 0 1.4rem;">
        ${monthStats.map((m, i) => {
      const h = Math.max(4, Math.round((m.units / maxUnits) * chartH));
      const x = i * (barW + barGap);
      return `<rect x="${x}" y="${chartH - h}" width="${barW}" height="${h}" rx="3" fill="#22c55e" opacity="0.85"/>
              <text x="${x + barW / 2}" y="${chartH + 12}" text-anchor="middle" font-size="8" fill="#6b7280">${m.label}</text>
              <text x="${x + barW / 2}" y="${chartH - h - 3}" text-anchor="middle" font-size="8" fill="#15803d" font-weight="bold">${m.units}</text>`;
    }).join("")}
      </svg>` : "";

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"/>
      <title>Richel Garden — Sales Report</title>
      <style>
        body{font-family:'Segoe UI',Arial,sans-serif;margin:0;padding:2rem;color:#111;background:#fff;}
        h1{color:#15803d;margin:0 0 0.15rem;font-size:1.4rem;}
        .meta{color:#6b7280;font-size:11px;margin-bottom:1.2rem;}
        .summary{display:flex;flex-wrap:wrap;gap:1rem;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:12px 16px;margin-bottom:1.4rem;}
        .summary .box{display:flex;flex-direction:column;}
        .summary .num{font-size:1.5rem;font-weight:700;color:#15803d;line-height:1.1;}
        .summary .lbl{font-size:10px;color:#6b7280;margin-top:2px;}
        .sec{font-size:12px;font-weight:700;color:#15803d;margin:1rem 0 0.35rem;text-transform:uppercase;letter-spacing:.05em;border-bottom:2px solid #dcfce7;padding-bottom:4px;}
        @media print{body{padding:1rem;}@page{margin:1.5cm;}}
      </style></head><body>
      <h1>📊 Richel Garden — Sales Report</h1>
      <div class="meta">Period: <strong>${periodLabel}</strong> · Generated: ${ts}</div>

      <div class="summary">
        <div class="box"><span class="num">${totalOrders}</span><span class="lbl">Total orders</span></div>
        <div class="box"><span class="num">${totalUnitsR}</span><span class="lbl">Units sold</span></div>
        ${hasRevenue ? `<div class="box"><span class="num">${fmtRs(totalRevenue)}</span><span class="lbl">Total revenue</span></div>` : ""}
        <div class="box"><span class="num">${productStats.length}</span><span class="lbl">Products sold</span></div>
        <div class="box"><span class="num">${customerStats.filter(c => c.name !== "Not linked").length}</span><span class="lbl">Customers</span></div>
        <div class="box"><span class="num">${cityStats.filter(c => c.city !== "Unknown").length}</span><span class="lbl">Cities</span></div>
      </div>

      ${monthStats.length > 1 ? `<div class="sec">Monthly Trend</div>${barChart}` : ""}

      <div class="sec">Sales by Product</div>
      ${tbl(
        [["Product", false], ["Brand", false], ["Orders", true], ["Units Sold", true], ...(hasRevenue ? [["Revenue (Rs.)", true] as [string, boolean]] : [])],
        productStats.map((p) => [p.name, p.brand, p.orders, p.units, ...(hasRevenue ? [fmtRs(p.revenue)] : [])])
      )}

      <div class="sec">Sales by Customer</div>
      ${tbl(
        [["Shop / Customer", false], ["City", false], ["Orders", true], ["Units", true], ...(hasRevenue ? [["Revenue (Rs.)", true] as [string, boolean]] : [])],
        customerStats.map((c) => [c.name, c.city, c.orders, c.units, ...(hasRevenue ? [fmtRs(c.revenue)] : [])])
      )}

      <div class="sec">Sales by Location (City)</div>
      ${tbl(
        [["City", false], ["Orders", true], ["Units", true], ...(hasRevenue ? [["Revenue (Rs.)", true] as [string, boolean]] : [])],
        cityStats.map((c) => [c.city, c.orders, c.units, ...(hasRevenue ? [fmtRs(c.revenue)] : [])])
      )}

      ${monthStats.length > 0 ? `<div class="sec">Monthly Breakdown</div>
      ${tbl(
        [["Month", false], ["Orders", true], ["Units", true], ...(hasRevenue ? [["Revenue (Rs.)", true] as [string, boolean]] : [])],
        monthStats.map((m) => [m.label, m.orders, m.units, ...(hasRevenue ? [fmtRs(m.revenue)] : [])])
      )}` : ""}

      <div class="sec">All Sales (${filtered.length} records)</div>
      ${tbl(
        [["Date", false], ["Product", false], ["Customer", false], ["City", false], ["Qty", true], ...(hasRevenue ? [["Unit Price", true] as [string, boolean], ["Total", true] as [string, boolean]] : [])],
        filtered.map((m) => {
          const p = getProduct(m.productId);
          const c = m.customerId ? getCustomer(m.customerId) : null;
          const d = m.date ?? new Date(m.createdAt).toISOString().split("T")[0];
          const dateStr = new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
          return [
            dateStr,
            p?.name ?? "Unknown",
            c?.shopName ?? "—",
            c?.city ?? "—",
            m.quantity,
            ...(hasRevenue ? [m.unitPrice ? `Rs. ${m.unitPrice.toFixed(2)}` : "—", m.unitPrice ? fmtRs(m.unitPrice * m.quantity) : "—"] : [])
          ];
        })
      )}
    </body></html>`;

    const win = window.open("", "_blank", "width=1000,height=750");
    if (win) { win.document.write(html); win.document.close(); win.focus(); setTimeout(() => win.print(), 400); }
    setReportOpen(false);
  };

  /* ── Export CSV ── */
  const exportReportCSV = () => {
    const { filtered, totalOrders, totalUnitsR, totalRevenue, hasRevenue,
      productStats, customerStats, cityStats, monthStats, periodLabel } = getReportData();
    const ts = new Date().toLocaleString("en-GB");
    const rows: string[] = [
      `Richel Garden — Sales Report,Period: ${periodLabel},Generated: ${ts}`,
      "",
      "SUMMARY",
      "Total Orders,Total Units,Total Revenue (Rs.),Products Sold,Customers,Cities",
      `${totalOrders},${totalUnitsR},${hasRevenue ? totalRevenue.toFixed(2) : "N/A"},${productStats.length},${customerStats.filter(c => c.name !== "Not linked").length},${cityStats.filter(c => c.city !== "Unknown").length}`,
      "",
      "BY PRODUCT",
      hasRevenue ? "Product,Brand,Orders,Units,Revenue (Rs.)" : "Product,Brand,Orders,Units",
      ...productStats.map((p) =>
        hasRevenue ? `"${p.name}","${p.brand}",${p.orders},${p.units},${p.revenue.toFixed(2)}`
          : `"${p.name}","${p.brand}",${p.orders},${p.units}`
      ),
      "",
      "BY CUSTOMER",
      hasRevenue ? "Customer,City,Orders,Units,Revenue (Rs.)" : "Customer,City,Orders,Units",
      ...customerStats.map((c) =>
        hasRevenue ? `"${c.name}","${c.city}",${c.orders},${c.units},${c.revenue.toFixed(2)}`
          : `"${c.name}","${c.city}",${c.orders},${c.units}`
      ),
      "",
      "BY CITY",
      hasRevenue ? "City,Orders,Units,Revenue (Rs.)" : "City,Orders,Units",
      ...cityStats.map((c) =>
        hasRevenue ? `"${c.city}",${c.orders},${c.units},${c.revenue.toFixed(2)}`
          : `"${c.city}",${c.orders},${c.units}`
      ),
      "",
      "MONTHLY BREAKDOWN",
      hasRevenue ? "Month,Orders,Units,Revenue (Rs.)" : "Month,Orders,Units",
      ...monthStats.map((m) =>
        hasRevenue ? `"${m.label}",${m.orders},${m.units},${m.revenue.toFixed(2)}`
          : `"${m.label}",${m.orders},${m.units}`
      ),
      "",
      "ALL SALES",
      hasRevenue ? "Date,Product,Brand,Customer,City,Quantity,Unit Price (Rs.),Total (Rs.),Note"
        : "Date,Product,Brand,Customer,City,Quantity,Note",
      ...filtered.map((m) => {
        const p = getProduct(m.productId);
        const c = m.customerId ? getCustomer(m.customerId) : null;
        const d = m.date ?? new Date(m.createdAt).toISOString().split("T")[0];
        const dateStr = new Date(d + "T00:00:00").toLocaleDateString("en-GB");
        const base = `"${dateStr}","${p?.name ?? "Unknown"}","${p?.brandTag ?? ""}","${c?.shopName ?? "—"}","${c?.city ?? "—"}",${m.quantity}`;
        return hasRevenue
          ? `${base},${m.unitPrice ?? ""},${m.unitPrice ? (m.unitPrice * m.quantity).toFixed(2) : ""},"${m.note ?? ""}"`
          : `${base},"${m.note ?? ""}"`;
      })
    ];

    const blob = new Blob(["\uFEFF" + rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `richel-garden-sales-report-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setReportOpen(false);
  };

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

      {/* ── FABs ── */}
      <button className="fab" onClick={openAdd} title="Record sale" style={{ right: "1.25rem" }}>＋</button>

      {/* Sales Report FAB */}
      <button
        className="fab"
        onClick={openReport}
        title="Sales report"
        style={{
          right: "5.1rem",
          background: "linear-gradient(135deg, #8b5cf6, #a78bfa, #c4b5fd)",
          boxShadow: "0 6px 24px rgba(139,92,246,0.55)",
          fontSize: "1.25rem"
        }}
      >
        📊
      </button>

      {/* ── Sales Report Modal ── */}
      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Sales Report">
        <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>

          {/* Quick period pills */}
          <div>
            <div style={{ fontSize: "0.7rem", color: "#6b7280", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.45rem" }}>
              Quick select period
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
              {([
                { key: "today",     label: "Today" },
                { key: "week",      label: "This Week" },
                { key: "month",     label: "This Month" },
                { key: "lastMonth", label: "Last Month" },
                { key: "last30",    label: "Last 30 Days" },
                { key: "all",       label: "All Time" },
              ] as { key: "today"|"week"|"month"|"lastMonth"|"last30"|"all"; label: string }[]).map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setQuickPeriod(key)}
                  style={{
                    padding: "0.3rem 0.75rem",
                    borderRadius: "999px",
                    border: "1px solid rgba(139,92,246,0.4)",
                    background: "rgba(139,92,246,0.1)",
                    color: "#c4b5fd",
                    fontSize: "0.75rem",
                    cursor: "pointer",
                    fontWeight: 500
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Custom date range */}
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <div className="field" style={{ flex: 1, margin: 0 }}>
              <label className="field-label">From</label>
              <input
                className="field-input"
                type="date"
                value={reportFrom}
                onChange={(e) => setReportFrom(e.target.value)}
              />
            </div>
            <div className="field" style={{ flex: 1, margin: 0 }}>
              <label className="field-label">To</label>
              <input
                className="field-input"
                type="date"
                value={reportTo}
                onChange={(e) => setReportTo(e.target.value)}
              />
            </div>
          </div>

          {/* Live preview */}
          {reportLoading ? (
            <div style={{ fontSize: "0.82rem", color: "#9ca3af", textAlign: "center", padding: "0.5rem 0" }}>
              ⏳ Loading all sales data…
            </div>
          ) : allMovements.length > 0 && reportPreview ? (
            <div
              style={{
                background: "rgba(139,92,246,0.08)",
                border: "1px solid rgba(139,92,246,0.25)",
                borderRadius: "0.85rem",
                padding: "0.75rem 1rem",
                display: "flex",
                gap: "1.2rem",
                flexWrap: "wrap"
              }}
            >
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: "1.3rem", fontWeight: 700, color: "#c4b5fd", lineHeight: 1 }}>{reportPreview.totalOrders}</span>
                <span style={{ fontSize: "0.68rem", color: "#9ca3af", marginTop: "2px" }}>orders in range</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: "1.3rem", fontWeight: 700, color: "#c4b5fd", lineHeight: 1 }}>{reportPreview.totalUnitsR}</span>
                <span style={{ fontSize: "0.68rem", color: "#9ca3af", marginTop: "2px" }}>units sold</span>
              </div>
              {reportPreview.totalRevenue > 0 && (
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <span style={{ fontSize: "1.1rem", fontWeight: 700, color: "#c4b5fd", lineHeight: 1 }}>{fmtRs(reportPreview.totalRevenue)}</span>
                  <span style={{ fontSize: "0.68rem", color: "#9ca3af", marginTop: "2px" }}>revenue</span>
                </div>
              )}
            </div>
          ) : allMovements.length === 0 ? (
            <div style={{ fontSize: "0.78rem", color: "#f97316", textAlign: "center" }}>
              ⚠ No sales data found for the selected period.
            </div>
          ) : null}

          {/* Report includes info */}
          <div
            style={{
              fontSize: "0.72rem",
              color: "#6b7280",
              background: "rgba(15,23,42,0.4)",
              border: "1px solid rgba(55,65,81,0.4)",
              borderRadius: "0.65rem",
              padding: "0.55rem 0.8rem",
              lineHeight: 1.6
            }}
          >
            <strong style={{ color: "#9ca3af" }}>Report includes:</strong> Summary · Sales by product · By customer · By city/location · Monthly trend chart · Full sales log
          </div>

          {/* Export buttons */}
          <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem" }}>
            <button
              onClick={exportReportPDF}
              disabled={reportLoading || !reportPreview || reportPreview.totalOrders === 0}
              style={{
                display: "flex", alignItems: "center", gap: "0.85rem",
                background: "rgba(239,68,68,0.08)",
                border: "1px solid rgba(239,68,68,0.35)",
                borderRadius: "0.85rem", padding: "0.85rem 1.1rem",
                cursor: "pointer", color: "#fff", textAlign: "left",
                opacity: (!reportPreview || reportPreview.totalOrders === 0) ? 0.4 : 1,
                transition: "all 0.15s"
              }}
            >
              <span style={{ fontSize: "1.6rem" }}>📄</span>
              <div>
                <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>PDF Report</div>
                <div style={{ fontSize: "0.73rem", color: "#9ca3af", marginTop: "0.1rem" }}>
                  Print-ready · includes trend chart · save as PDF
                </div>
              </div>
            </button>

            <button
              onClick={exportReportCSV}
              disabled={reportLoading || !reportPreview || reportPreview.totalOrders === 0}
              style={{
                display: "flex", alignItems: "center", gap: "0.85rem",
                background: "rgba(34,197,94,0.08)",
                border: "1px solid rgba(34,197,94,0.35)",
                borderRadius: "0.85rem", padding: "0.85rem 1.1rem",
                cursor: "pointer", color: "#fff", textAlign: "left",
                opacity: (!reportPreview || reportPreview.totalOrders === 0) ? 0.4 : 1,
                transition: "all 0.15s"
              }}
            >
              <span style={{ fontSize: "1.6rem" }}>📊</span>
              <div>
                <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>Excel / CSV</div>
                <div style={{ fontSize: "0.73rem", color: "#9ca3af", marginTop: "0.1rem" }}>
                  All sections in one file · opens in Excel or Google Sheets
                </div>
              </div>
            </button>
          </div>
        </div>
      </Modal>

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
