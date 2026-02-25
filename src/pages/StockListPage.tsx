import { FormEvent, useEffect, useState } from "react";
import { collection, doc, getDoc, getDocs, increment, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { Label, PackagingItem, Product, RawItem } from "../types";
import { Modal } from "../components/ui/Modal";

type RawUnit = "g" | "kg";

/** Display helper — always stores grams internally */
const fmtRaw = (grams: number, unit: RawUnit) =>
  unit === "kg" ? `${(grams / 1000).toFixed(2)} kg` : `${grams} g`;

type StockType = "product" | "rawItem" | "container" | "label";
type TabKey = "products" | "rawItems" | "containers" | "labels";

type EditTarget = {
  id: string;
  name: string;
  currentQty: number;
  collection: string;
  unit: string;
};

const collectionFor: Record<StockType, string> = {
  product: "products",
  rawItem: "rawItems",
  container: "packagingItems",
  label: "labels"
};

const StockListPage: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [rawItems, setRawItems] = useState<RawItem[]>([]);
  const [packagingItems, setPackagingItems] = useState<PackagingItem[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);

  // Display prefs
  const [rawUnit, setRawUnitState] = useState<RawUnit>("g");

  // Export state
  const [exportOpen, setExportOpen] = useState(false);
  const [exportCats, setExportCats] = useState({
    products: true, rawItems: true, containers: true, labels: true
  });
  const toggleExportCat = (key: keyof typeof exportCats) =>
    setExportCats((prev) => ({ ...prev, [key]: !prev[key] }));
  const noneSelected = !exportCats.products && !exportCats.rawItems && !exportCats.containers && !exportCats.labels;

  // Tab state
  const [activeTab, setActiveTab] = useState<TabKey>("products");

  // Edit stock quantity modal
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [editQty, setEditQty] = useState(0);
  const [editSaving, setEditSaving] = useState(false);

  const openEditQty = (target: EditTarget) => {
    setEditTarget(target);
    setEditQty(target.currentQty);
  };
  const closeEditQty = () => setEditTarget(null);

  const onSaveQty = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditSaving(true);
    try {
      await updateDoc(doc(db, editTarget.collection, editTarget.id), {
        stockQuantity: editQty
      });
      closeEditQty();
      await load();
    } finally {
      setEditSaving(false);
    }
  };

  // Add stock modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [stockType, setStockType] = useState<StockType>("product");
  const [selectedId, setSelectedId] = useState("");
  const [addAmount, setAddAmount] = useState(0);
  const [rawInputUnit, setRawInputUnit] = useState<RawUnit>("g"); // unit for input field
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [productsSnap, rawSnap, packagingSnap, labelsSnap, settingsSnap] = await Promise.all([
      getDocs(collection(db, "products")),
      getDocs(collection(db, "rawItems")),
      getDocs(collection(db, "packagingItems")),
      getDocs(collection(db, "labels")),
      getDoc(doc(db, "settings", "app"))
    ]);
    setProducts(productsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    setRawItems(rawSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    setPackagingItems(packagingSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    setLabels(labelsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    if (settingsSnap.exists()) {
      const u = (settingsSnap.data() as any).rawItemUnit;
      if (u === "g" || u === "kg") setRawUnitState(u);
    }
  };

  useEffect(() => { load().catch(console.error); }, []);

  // ── Modal helpers ──
  const openModal = () => {
    // Pre-select type based on active tab
    const typeMap: Record<TabKey, StockType> = {
      products: "product",
      rawItems: "rawItem",
      containers: "container",
      labels: "label"
    };
    setStockType(typeMap[activeTab]);
    setSelectedId("");
    setAddAmount(0);
    setRawInputUnit(rawUnit); // default input unit to platform setting
    setModalOpen(true);
  };

  const closeModal = () => setModalOpen(false);

  const handleTypeChange = (type: StockType) => {
    setStockType(type);
    setSelectedId("");
    setAddAmount(0);
    setRawInputUnit(rawUnit);
  };

  const itemsForType = (): { id: string; label: string }[] => {
    if (stockType === "product")
      return products.map((p) => ({ id: p.id, label: `${p.name} (${p.brandTag})` }));
    if (stockType === "rawItem")
      return rawItems.map((r) => ({ id: r.id, label: r.name }));
    if (stockType === "container")
      return packagingItems.map((p) => ({
        id: p.id,
        label: `${p.name} — ${p.kind} ${p.capacity}${p.capacityUnit}`
      }));
    if (stockType === "label")
      return labels.map((l) => ({ id: l.id, label: `${l.name} (${l.type})` }));
    return [];
  };

  // Preview deductions for product packing
  const productionPreview = (): string[] => {
    if (stockType !== "product" || !selectedId || !addAmount) return [];
    const product = products.find((p) => p.id === selectedId);
    if (!product) return [];
    const qty = Number(addAmount);
    const lines: string[] = [];
    const pack = packagingItems.find((p) => p.id === product.packagingItemId);
    if (pack) {
      lines.push(`−${qty} containers (${pack.name})`);
      if (product.rawItemId && pack.capacityUnit === "g") {
        const raw = rawItems.find((r) => r.id === product.rawItemId);
        if (raw) lines.push(`−${fmtRaw(qty * pack.capacity, rawUnit)} raw (${raw.name})`);
      }
    }
    const productLabels = labels.filter((l) => (product.labelIds ?? []).includes(l.id));
    productLabels.forEach((lbl) => {
      lines.push(`−${qty} labels (${lbl.name})`);
    });
    return lines;
  };

  const onAddStock = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId || !addAmount) return;
    setSaving(true);
    try {
      const batch = writeBatch(db);
      // For raw items, convert kg → g if needed
      const rawQtyGrams =
        stockType === "rawItem" && rawInputUnit === "kg"
          ? Number(addAmount) * 1000
          : Number(addAmount);
      const qty = stockType === "rawItem" ? rawQtyGrams : Number(addAmount);

      if (stockType === "product") {
        batch.update(doc(db, "products", selectedId), {
          stockQuantity: increment(qty)
        });
        const product = products.find((p) => p.id === selectedId);
        if (product) {
          const pack = packagingItems.find((p) => p.id === product.packagingItemId);
          if (pack) {
            batch.update(doc(db, "packagingItems", pack.id), {
              stockQuantity: increment(-qty)
            });
            if (product.rawItemId && pack.capacityUnit === "g") {
              const raw = rawItems.find((r) => r.id === product.rawItemId);
              if (raw) {
                batch.update(doc(db, "rawItems", raw.id), {
                  stockQuantity: increment(-(qty * pack.capacity))
                });
              }
            }
          }
          const productLabels = labels.filter((l) => (product.labelIds ?? []).includes(l.id));
          productLabels.forEach((lbl) => {
            batch.update(doc(db, "labels", lbl.id), {
              stockQuantity: increment(-qty)
            });
          });
        }
      } else {
        batch.update(doc(db, collectionFor[stockType], selectedId), {
          stockQuantity: increment(qty)
        });
      }

      await batch.commit();
      setAddAmount(0);
      setSelectedId("");
      closeModal();
      await load();
    } finally {
      setSaving(false);
    }
  };

  const preview = productionPreview();

  const lowProduct = (p: Product) => p.stockQuantity <= 20;
  const lowRaw = (r: RawItem) => r.stockQuantity <= 1000;
  const lowPack = (p: PackagingItem) => p.stockQuantity <= 50;
  const lowLabel = (l: Label) => l.stockQuantity <= 50;

  /* ── Export helpers ───────────────────────────────────────────────── */

  const exportCSV = () => {
    const ts = new Date().toLocaleString("en-GB");
    const rows: string[] = [`Richel Garden — Stock Report,Generated: ${ts}`];

    if (exportCats.products) {
      rows.push("", "PRODUCTS", "Name,Brand,Stock (packets),Status",
        ...products.map((p) =>
          `"${p.name}","${p.brandTag}",${p.stockQuantity},${lowProduct(p) ? "⚠ Low" : "OK"}`)
      );
    }
    if (exportCats.rawItems) {
      const rawHeader = rawUnit === "kg" ? `Name,Stock (kg),Status` : `Name,Stock (g),Status`;
      rows.push("", "RAW ITEMS", rawHeader,
        ...rawItems.map((r) => {
          const qty = rawUnit === "kg" ? (r.stockQuantity / 1000).toFixed(3) : r.stockQuantity;
          return `"${r.name}",${qty},${lowRaw(r) ? "⚠ Low" : "OK"}`;
        })
      );
    }
    if (exportCats.containers) {
      rows.push("", "CONTAINERS", "Name,Type,Capacity,Stock (pieces),Status",
        ...packagingItems.map((p) =>
          `"${p.name}","${p.kind}","${p.capacity} ${p.capacityUnit}",${p.stockQuantity},${lowPack(p) ? "⚠ Low" : "OK"}`)
      );
    }
    if (exportCats.labels) {
      rows.push("", "LABELS", "Name,Type,Stock (pieces),Status",
        ...labels.map((l) =>
          `"${l.name}","${l.type}",${l.stockQuantity},${lowLabel(l) ? "⚠ Low" : "OK"}`)
      );
    }

    const blob = new Blob(["\uFEFF" + rows.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `richel-garden-stock-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setExportOpen(false);
  };

  const exportPDF = () => {
    const ts = new Date().toLocaleString("en-GB");
    const tableStyle = `border-collapse:collapse;width:100%;margin-bottom:1.5rem;font-size:12px;`;
    const thStyle = `background:#1e3a2e;color:#4ade80;padding:7px 10px;text-align:left;border:1px solid #2d5a40;font-weight:600;`;
    const tdStyle = `padding:6px 10px;border:1px solid #d1d5db;`;
    const trAltStyle = `background:#f9fafb;`;
    const lowBadge = `<span style="background:#fff7ed;color:#ea580c;border:1px solid #fdba74;border-radius:4px;padding:1px 6px;font-size:10px;font-weight:600;">⚠ Low</span>`;
    const okBadge = `<span style="background:#f0fdf4;color:#16a34a;border:1px solid #86efac;border-radius:4px;padding:1px 6px;font-size:10px;font-weight:600;">OK</span>`;

    const makeTable = (headers: string[], rows: string[][]) => `
      <table style="${tableStyle}">
        <thead><tr>${headers.map((h) => `<th style="${thStyle}">${h}</th>`).join("")}</tr></thead>
        <tbody>${rows
          .map(
            (r, i) =>
              `<tr style="${i % 2 === 1 ? trAltStyle : ""}">${r.map((c) => `<td style="${tdStyle}">${c}</td>`).join("")}</tr>`
          )
          .join("")}
        ${rows.length === 0 ? `<tr><td colspan="${headers.length}" style="${tdStyle}color:#6b7280;">No items</td></tr>` : ""}
        </tbody>
      </table>`;

    const productsTable = exportCats.products ? makeTable(
      ["Name", "Brand", "Stock", "Status"],
      products.map((p) => [p.name, p.brandTag, `${p.stockQuantity} packets`, lowProduct(p) ? lowBadge : okBadge])
    ) : "";
    const rawTable = exportCats.rawItems ? makeTable(
      ["Name", "Stock", "Status"],
      rawItems.map((r) => [r.name, fmtRaw(r.stockQuantity, rawUnit), lowRaw(r) ? lowBadge : okBadge])
    ) : "";
    const contTable = exportCats.containers ? makeTable(
      ["Name", "Type", "Capacity", "Stock", "Status"],
      packagingItems.map((p) => [p.name, p.kind, `${p.capacity} ${p.capacityUnit}`, `${p.stockQuantity} pcs`, lowPack(p) ? lowBadge : okBadge])
    ) : "";
    const labelsTable = exportCats.labels ? makeTable(
      ["Name", "Type", "Stock", "Status"],
      labels.map((l) => [l.name, l.type, `${l.stockQuantity} pcs`, lowLabel(l) ? lowBadge : okBadge])
    ) : "";

    // Summary bar — only selected categories
    const selectedProducts = exportCats.products ? products : [];
    const selectedRaw = exportCats.rawItems ? rawItems : [];
    const selectedCont = exportCats.containers ? packagingItems : [];
    const selectedLabels = exportCats.labels ? labels : [];
    const totalItems = selectedProducts.length + selectedRaw.length + selectedCont.length + selectedLabels.length;
    const lowCount =
      selectedProducts.filter(lowProduct).length +
      selectedRaw.filter(lowRaw).length +
      selectedCont.filter(lowPack).length +
      selectedLabels.filter(lowLabel).length;

    const summaryChips = [
      exportCats.products && `<div><span class="num">${products.length}</span><span class="lbl">Products</span></div>`,
      exportCats.rawItems && `<div><span class="num">${rawItems.length}</span><span class="lbl">Raw items</span></div>`,
      exportCats.containers && `<div><span class="num">${packagingItems.length}</span><span class="lbl">Containers</span></div>`,
      exportCats.labels && `<div><span class="num">${labels.length}</span><span class="lbl">Labels</span></div>`,
      lowCount > 0 && `<div><span class="num" style="color:#ea580c;">${lowCount}</span><span class="lbl" style="color:#ea580c;">Low stock</span></div>`
    ].filter(Boolean).join("");

    const html = `<!DOCTYPE html><html><head>
      <meta charset="utf-8"/>
      <title>Richel Garden — Stock Report</title>
      <style>
        body{font-family:'Segoe UI',Arial,sans-serif;margin:0;padding:2rem;color:#111;background:#fff;}
        h1{color:#15803d;margin:0 0 0.25rem;}
        .meta{color:#6b7280;font-size:12px;margin-bottom:1.5rem;}
        .section-title{font-size:14px;font-weight:700;color:#15803d;margin:1.2rem 0 0.4rem;text-transform:uppercase;letter-spacing:.05em;border-bottom:2px solid #dcfce7;padding-bottom:4px;}
        .summary-bar{display:flex;flex-wrap:wrap;gap:1.5rem;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:10px 16px;margin-bottom:1.5rem;font-size:12px;}
        .summary-bar div{display:flex;flex-direction:column;gap:2px;}
        .summary-bar .num{font-size:20px;font-weight:700;color:#15803d;}
        .summary-bar .lbl{color:#6b7280;}
        @media print{body{padding:1rem;}button{display:none!important;}}
      </style>
    </head><body>
      <h1>📦 Richel Garden — Stock Report</h1>
      <div class="meta">Generated: ${ts}</div>
      <div class="summary-bar">
        <div><span class="num">${totalItems}</span><span class="lbl">Total items</span></div>
        ${summaryChips}
      </div>
      ${exportCats.products ? `<div class="section-title">Products</div>${productsTable}` : ""}
      ${exportCats.rawItems ? `<div class="section-title">Raw Items</div>${rawTable}` : ""}
      ${exportCats.containers ? `<div class="section-title">Containers</div>${contTable}` : ""}
      ${exportCats.labels ? `<div class="section-title">Labels</div>${labelsTable}` : ""}
    </body></html>`;

    const win = window.open("", "_blank", "width=900,height=700");
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => { win.print(); }, 400);
    }
    setExportOpen(false);
  };

  // Tab config
  const tabs: { key: TabKey; label: string; count: number }[] = [
    { key: "products", label: "Products", count: products.length },
    { key: "rawItems", label: "Raw items", count: rawItems.length },
    { key: "containers", label: "Containers", count: packagingItems.length },
    { key: "labels", label: "Labels", count: labels.length }
  ];

  return (
    <div>
      <div className="page-title">Stock list</div>
      <div className="page-subtitle">
        Tap a tab to view stock levels. Tap ＋ to add stock — adding products deducts raw, containers &amp; labels.
      </div>

      {/* ── Tab bar ── */}
      <div
        style={{
          display: "flex",
          gap: "0.4rem",
          overflowX: "auto",
          paddingBottom: "0.1rem",
          marginBottom: "0.85rem",
          WebkitOverflowScrolling: "touch",
          scrollbarWidth: "none"
        }}
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setActiveTab(t.key)}
            style={{
              flexShrink: 0,
              padding: "0.45rem 0.85rem",
              borderRadius: "999px",
              border: activeTab === t.key
                ? "1px solid rgba(74,222,128,0.6)"
                : "1px solid rgba(55,65,81,0.6)",
              background: activeTab === t.key
                ? "rgba(34,197,94,0.15)"
                : "rgba(15,23,42,0.6)",
              color: activeTab === t.key ? "#4ade80" : "#9ca3af",
              fontSize: "0.78rem",
              fontWeight: activeTab === t.key ? 600 : 400,
              cursor: "pointer",
              transition: "all 0.2s",
              display: "flex",
              alignItems: "center",
              gap: "0.35rem"
            }}
          >
            {t.label}
            <span
              style={{
                background: activeTab === t.key ? "rgba(74,222,128,0.2)" : "rgba(55,65,81,0.5)",
                color: activeTab === t.key ? "#86efac" : "#6b7280",
                borderRadius: "999px",
                padding: "0.05rem 0.4rem",
                fontSize: "0.65rem",
                fontWeight: 600
              }}
            >
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {/* ── Products tab ── */}
      {activeTab === "products" && (
        <div className="card">
          <div className="section-title-row">
            <div className="section-title">Products</div>
            <span className="badge-soft">{products.length} items</span>
          </div>
          <div className="list">
            {products.map((p) => (
              <div key={p.id} className="list-row">
                <div className="list-content">
                  <div className="list-title">{p.name}</div>
                  <div className="list-subtitle">{p.brandTag}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexShrink: 0 }}>
                  <div style={{ textAlign: "right" }}>
                    <div className="list-badge">{p.stockQuantity} packets</div>
                    {lowProduct(p) && (
                      <div style={{ fontSize: "0.7rem", color: "#f97316", marginTop: "0.15rem" }}>⚠ Low stock</div>
                    )}
                  </div>
                  <button className="btn-icon" title="Edit stock quantity"
                    onClick={() => openEditQty({ id: p.id, name: p.name, currentQty: p.stockQuantity, collection: "products", unit: "packets" })}>
                    ✎
                  </button>
                </div>
              </div>
            ))}
            {products.length === 0 && (
              <div className="list-row"><div className="list-subtitle">No products yet.</div></div>
            )}
          </div>
        </div>
      )}

      {/* ── Raw items tab ── */}
      {activeTab === "rawItems" && (
        <div className="card">
          <div className="section-title-row">
            <div className="section-title">Raw items</div>
            <span className="badge-soft">{rawItems.length} items</span>
          </div>
          <div className="list">
            {rawItems.map((r) => (
              <div key={r.id} className="list-row">
                <div className="list-content">
                  <div className="list-title">{r.name}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexShrink: 0 }}>
                  <div style={{ textAlign: "right" }}>
                    <div className="list-badge">{fmtRaw(r.stockQuantity, rawUnit)}</div>
                    {lowRaw(r) && (
                      <div style={{ fontSize: "0.7rem", color: "#f97316", marginTop: "0.15rem" }}>⚠ Low stock</div>
                    )}
                  </div>
                  <button className="btn-icon" title="Edit stock quantity"
                    onClick={() => openEditQty({ id: r.id, name: r.name, currentQty: r.stockQuantity, collection: "rawItems", unit: rawUnit })}>
                    ✎
                  </button>
                </div>
              </div>
            ))}
            {rawItems.length === 0 && (
              <div className="list-row"><div className="list-subtitle">No raw items yet.</div></div>
            )}
          </div>
        </div>
      )}

      {/* ── Containers tab ── */}
      {activeTab === "containers" && (
        <div className="card">
          <div className="section-title-row">
            <div className="section-title">Containers</div>
            <span className="badge-soft">{packagingItems.length} items</span>
          </div>
          <div className="list">
            {packagingItems.map((p) => (
              <div key={p.id} className="list-row">
                <div className="list-content">
                  <div className="list-title">{p.name}</div>
                  <div className="list-subtitle">{p.kind} · {p.capacity}{p.capacityUnit}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexShrink: 0 }}>
                  <div style={{ textAlign: "right" }}>
                    <div className="list-badge">{p.stockQuantity} pieces</div>
                    {lowPack(p) && (
                      <div style={{ fontSize: "0.7rem", color: "#f97316", marginTop: "0.15rem" }}>⚠ Low stock</div>
                    )}
                  </div>
                  <button className="btn-icon" title="Edit stock quantity"
                    onClick={() => openEditQty({ id: p.id, name: p.name, currentQty: p.stockQuantity, collection: "packagingItems", unit: "pieces" })}>
                    ✎
                  </button>
                </div>
              </div>
            ))}
            {packagingItems.length === 0 && (
              <div className="list-row"><div className="list-subtitle">No containers yet.</div></div>
            )}
          </div>
        </div>
      )}

      {/* ── Labels tab ── */}
      {activeTab === "labels" && (
        <div className="card">
          <div className="section-title-row">
            <div className="section-title">Labels</div>
            <span className="badge-soft">{labels.length} labels</span>
          </div>
          <div className="list">
            {labels.map((l) => (
              <div key={l.id} className="list-row">
                <div className="list-content">
                  <div className="list-title">{l.name}</div>
                  <div className="list-subtitle">{l.type}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexShrink: 0 }}>
                  <div style={{ textAlign: "right" }}>
                    <div className="list-badge">{l.stockQuantity} pieces</div>
                    {lowLabel(l) && (
                      <div style={{ fontSize: "0.7rem", color: "#f97316", marginTop: "0.15rem" }}>⚠ Low stock</div>
                    )}
                  </div>
                  <button className="btn-icon" title="Edit stock quantity"
                    onClick={() => openEditQty({ id: l.id, name: l.name, currentQty: l.stockQuantity, collection: "labels", unit: "pieces" })}>
                    ✎
                  </button>
                </div>
              </div>
            ))}
            {labels.length === 0 && (
              <div className="list-row"><div className="list-subtitle">No labels yet.</div></div>
            )}
          </div>
        </div>
      )}

      {/* ── FAB group ── */}
      {/* Add stock FAB */}
      <button className="fab" onClick={openModal} title="Add stock" style={{ right: "1.25rem" }}>＋</button>

      {/* Export FAB */}
      <button
        className="fab"
        onClick={() => setExportOpen(true)}
        title="Export stock report"
        style={{
          right: "5.1rem",
          background: "linear-gradient(135deg, #0ea5e9, #38bdf8, #7dd3fc)",
          boxShadow: "0 6px 24px rgba(14,165,233,0.55)",
          fontSize: "1.35rem"
        }}
      >
        ⬇
      </button>

      {/* ── Export modal ── */}
      <Modal open={exportOpen} onClose={() => setExportOpen(false)} title="Export stock report">
        <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
          <p style={{ margin: 0, fontSize: "0.82rem", color: "#9ca3af", lineHeight: 1.5 }}>
            Choose which categories to include, then pick a format.
          </p>

          {/* Category checkboxes */}
          <div
            style={{
              background: "rgba(15,23,42,0.5)",
              border: "1px solid rgba(55,65,81,0.5)",
              borderRadius: "0.85rem",
              padding: "0.8rem 1rem",
              display: "flex",
              flexDirection: "column",
              gap: "0.55rem"
            }}
          >
            <div style={{ fontSize: "0.72rem", color: "#6b7280", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.1rem" }}>
              Categories
            </div>
            {(
              [
                { key: "products" as const, label: "📦 Products", count: products.length, color: "#4ade80" },
                { key: "rawItems" as const, label: "🌿 Raw Items", count: rawItems.length, color: "#a3e635" },
                { key: "containers" as const, label: "🫙 Containers", count: packagingItems.length, color: "#38bdf8" },
                { key: "labels" as const, label: "🏷 Labels", count: labels.length, color: "#c084fc" }
              ] as const
            ).map(({ key, label, count, color }) => (
              <label
                key={key}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.65rem",
                  cursor: "pointer",
                  padding: "0.4rem 0.5rem",
                  borderRadius: "0.5rem",
                  background: exportCats[key] ? "rgba(255,255,255,0.04)" : "transparent",
                  transition: "background 0.15s"
                }}
              >
                <input
                  type="checkbox"
                  checked={exportCats[key]}
                  onChange={() => toggleExportCat(key)}
                  style={{ width: "1rem", height: "1rem", accentColor: color, cursor: "pointer" }}
                />
                <span style={{ flex: 1, fontSize: "0.85rem", color: exportCats[key] ? "#f1f5f9" : "#6b7280", fontWeight: exportCats[key] ? 500 : 400 }}>
                  {label}
                </span>
                <span
                  style={{
                    fontSize: "0.68rem",
                    fontWeight: 600,
                    color: exportCats[key] ? color : "#4b5563",
                    background: exportCats[key] ? `${color}18` : "rgba(55,65,81,0.3)",
                    border: `1px solid ${exportCats[key] ? color + "40" : "transparent"}`,
                    borderRadius: "999px",
                    padding: "0.05rem 0.45rem"
                  }}
                >
                  {count}
                </span>
              </label>
            ))}
          </div>

          {noneSelected && (
            <div style={{ fontSize: "0.78rem", color: "#f97316", textAlign: "center", padding: "0.3rem 0" }}>
              ⚠ Select at least one category to export.
            </div>
          )}

          {/* Format buttons */}
          <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
            <button
              onClick={exportPDF}
              disabled={noneSelected}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.85rem",
                background: noneSelected ? "rgba(55,65,81,0.2)" : "rgba(239,68,68,0.08)",
                border: `1px solid ${noneSelected ? "rgba(55,65,81,0.3)" : "rgba(239,68,68,0.35)"}`,
                borderRadius: "0.85rem",
                padding: "0.85rem 1.1rem",
                cursor: noneSelected ? "not-allowed" : "pointer",
                color: noneSelected ? "#4b5563" : "#fff",
                textAlign: "left",
                opacity: noneSelected ? 0.5 : 1,
                transition: "all 0.15s"
              }}
            >
              <span style={{ fontSize: "1.6rem" }}>📄</span>
              <div>
                <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>PDF Report</div>
                <div style={{ fontSize: "0.73rem", color: "#9ca3af", marginTop: "0.1rem" }}>
                  Print-ready page — save as PDF or print
                </div>
              </div>
            </button>

            <button
              onClick={exportCSV}
              disabled={noneSelected}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.85rem",
                background: noneSelected ? "rgba(55,65,81,0.2)" : "rgba(34,197,94,0.08)",
                border: `1px solid ${noneSelected ? "rgba(55,65,81,0.3)" : "rgba(34,197,94,0.35)"}`,
                borderRadius: "0.85rem",
                padding: "0.85rem 1.1rem",
                cursor: noneSelected ? "not-allowed" : "pointer",
                color: noneSelected ? "#4b5563" : "#fff",
                textAlign: "left",
                opacity: noneSelected ? 0.5 : 1,
                transition: "all 0.15s"
              }}
            >
              <span style={{ fontSize: "1.6rem" }}>📊</span>
              <div>
                <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>Excel / CSV</div>
                <div style={{ fontSize: "0.73rem", color: "#9ca3af", marginTop: "0.1rem" }}>
                  Downloads .csv — opens in Excel or Google Sheets
                </div>
              </div>
            </button>
          </div>

          <p style={{ margin: 0, fontSize: "0.7rem", color: "#4b5563", textAlign: "center" }}>
            Low-stock items highlighted · Timestamped
          </p>
        </div>
      </Modal>

      {/* ── Edit stock quantity modal ── */}
      <Modal open={!!editTarget} onClose={closeEditQty} title={`Edit stock — ${editTarget?.name ?? ""}`}>
        <form className="form" onSubmit={onSaveQty}>
          <div
            style={{
              fontSize: "0.72rem",
              color: "#60a5fa",
              background: "rgba(59,130,246,0.07)",
              border: "1px solid rgba(59,130,246,0.25)",
              borderRadius: "0.6rem",
              padding: "0.45rem 0.65rem"
            }}
          >
            This directly sets the stock quantity. Use the ＋ button to add stock through the normal packing/purchase flow.
          </div>
          <div className="field">
            <label className="field-label">
              New quantity <span style={{ color: "#6b7280", fontWeight: 400 }}>({editTarget?.unit})</span>
            </label>
            <input
              className="field-input"
              type="number"
              min={0}
              value={editQty}
              onChange={(e) => setEditQty(Number(e.target.value))}
              required
            />
          </div>
          <button className="btn btn-primary" disabled={editSaving} type="submit">
            {editSaving ? "Saving..." : "Set quantity"}
          </button>
        </form>
      </Modal>

      {/* ── Add Stock Modal ── */}
      <Modal open={modalOpen} onClose={closeModal} title="Add stock">
        <form className="form" onSubmit={onAddStock}>
          <div className="field">
            <label className="field-label">Type</label>
            <select
              className="field-select"
              value={stockType}
              onChange={(e) => handleTypeChange(e.target.value as StockType)}
            >
              <option value="product">Product (packing)</option>
              <option value="rawItem">Raw item</option>
              <option value="container">Container</option>
              <option value="label">Label</option>
            </select>
          </div>

          {stockType === "product" && (
            <div
              style={{
                fontSize: "0.72rem",
                color: "#a3e635",
                background: "rgba(163,230,53,0.07)",
                border: "1px solid rgba(163,230,53,0.25)",
                borderRadius: "0.6rem",
                padding: "0.5rem 0.65rem",
                lineHeight: 1.5
              }}
            >
              📦 Packing mode — adding product packets will automatically deduct the linked raw item, container and all labels.
            </div>
          )}

          <div className="field">
            <label className="field-label">
              {stockType === "product" && "Product to pack"}
              {stockType === "rawItem" && "Raw item"}
              {stockType === "container" && "Container"}
              {stockType === "label" && "Label"}
            </label>
            <select
              className="field-select"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              required
            >
              <option value="">— choose —</option>
              {itemsForType().map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label className="field-label" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span>
                {stockType === "product" ? "Packets to produce" : "Amount to add"}
                &nbsp;
                <span style={{ color: "#9ca3af", fontWeight: 400 }}>
                  ({stockType === "rawItem"
                    ? rawInputUnit === "kg" ? "kilograms" : "grams"
                    : stockType === "container" ? "pieces"
                    : stockType === "label" ? "pieces"
                    : "packets"})
                </span>
              </span>
              {/* g / kg switcher — only for raw items */}
              {stockType === "rawItem" && (
                <div style={{ display: "flex", gap: "0.3rem" }}>
                  {(["g", "kg"] as RawUnit[]).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setRawInputUnit(u)}
                      style={{
                        padding: "0.1rem 0.55rem",
                        borderRadius: "999px",
                        border: rawInputUnit === u
                          ? "1px solid rgba(96,165,250,0.7)"
                          : "1px solid rgba(55,65,81,0.5)",
                        background: rawInputUnit === u
                          ? "rgba(59,130,246,0.18)"
                          : "transparent",
                        color: rawInputUnit === u ? "#93c5fd" : "#6b7280",
                        fontSize: "0.7rem",
                        fontWeight: rawInputUnit === u ? 700 : 400,
                        cursor: "pointer"
                      }}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              )}
            </label>
            <input
              className="field-input"
              type="number"
              min={0.001}
              step={stockType === "rawItem" && rawInputUnit === "kg" ? 0.001 : 1}
              value={addAmount || ""}
              onChange={(e) => setAddAmount(Number(e.target.value))}
              required
            />
            {/* Live conversion hint */}
            {stockType === "rawItem" && addAmount > 0 && rawInputUnit === "kg" && (
              <div style={{ fontSize: "0.7rem", color: "#60a5fa", marginTop: "0.3rem" }}>
                = {(addAmount * 1000).toLocaleString()} g will be added to stock
              </div>
            )}
            {stockType === "rawItem" && addAmount > 0 && rawInputUnit === "g" && (
              <div style={{ fontSize: "0.7rem", color: "#60a5fa", marginTop: "0.3rem" }}>
                = {(addAmount / 1000).toFixed(3)} kg
              </div>
            )}
          </div>

          {/* Deduction preview */}
          {preview.length > 0 && (
            <div
              style={{
                fontSize: "0.72rem",
                color: "#f97316",
                background: "rgba(249,115,22,0.07)",
                border: "1px solid rgba(249,115,22,0.25)",
                borderRadius: "0.6rem",
                padding: "0.5rem 0.65rem",
                lineHeight: 1.7
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: "0.15rem" }}>Will be deducted:</div>
              {preview.map((line) => (
                <div key={line}>{line}</div>
              ))}
            </div>
          )}

          <button
            className="btn btn-primary"
            disabled={saving || !selectedId || !addAmount}
            type="submit"
          >
            {saving ? "Saving..." : stockType === "product" ? "Confirm packing" : "Add stock"}
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default StockListPage;
