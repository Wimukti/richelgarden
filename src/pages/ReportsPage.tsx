import { FormEvent, useEffect, useRef, useState } from "react";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { db } from "../firebase";
import { Customer, Product, StockMovement } from "../types";

/* ─────────────────────────────────────────────
   Helpers
───────────────────────────────────────────── */
const todayISO = () => new Date().toISOString().split("T")[0];

const fmtLong = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  });

const fmtShort = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });

/** Fetch /logo.png and return as base64 data-URL */
const getLogoBase64 = async (): Promise<string> => {
  try {
    const resp = await fetch("/logo.png");
    const blob = await resp.blob();
    return new Promise((res) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result as string);
      fr.readAsDataURL(blob);
    });
  } catch {
    return "";
  }
};

/* ─────────────────────────────────────────────
   Types
───────────────────────────────────────────── */
type DateMode = "today" | "single" | "range";

type InvoiceLine = {
  saleId: string;
  date: string;
  productName: string;
  brandTag: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
};

/* ─────────────────────────────────────────────
   PDF HTML builder
───────────────────────────────────────────── */
const buildInvoiceHTML = (
  invoiceNo: string,
  customer: Customer,
  fromDate: string,
  toDate: string,
  lines: InvoiceLine[],
  total: number,
  logoBase64: string,
  sigBase64: string | null,
  signerName: string,
  signerPost: string
) => {
  const rows = lines
    .map(
      (l, i) => `
    <tr>
      <td style="text-align:center;color:#111827;font-weight:600">${i + 1}</td>
      <td>
        <div style="font-weight:700;font-size:13px">${l.productName}</div>
        <div style="font-size:10px;color:#059669;background:#d1fae5;border-radius:999px;display:inline-block;padding:1px 7px;margin-top:2px">${l.brandTag}</div>
      </td>
      <td style="color:#374151;font-size:12px">${fmtShort(l.date)}</td>
      <td style="text-align:center;font-weight:700;font-size:14px;color:#15803d">${l.quantity}</td>
      <td style="text-align:right;font-size:12px">Rs.&nbsp;${l.unitPrice > 0 ? l.unitPrice.toLocaleString() : "—"}</td>
      <td style="text-align:right;font-weight:700;font-size:13px;color:#15803d">Rs.&nbsp;${l.unitPrice > 0 ? l.subtotal.toLocaleString() : "—"}</td>
    </tr>`
    )
    .join("");

  const periodText =
    fromDate === toDate
      ? fmtLong(fromDate)
      : `${fmtShort(fromDate)} — ${fmtShort(toDate)}`;

  const sigSection = `
    <div style="margin-top:56px;display:flex;justify-content:space-between;align-items:flex-end">
      <div style="width:220px">
        <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:#111827;font-weight:700;text-decoration:underline;margin-bottom:6px">Authorized Signature</div>
        ${
          sigBase64
            ? `<img src="${sigBase64}" alt="Signature" style="max-width:200px;max-height:70px;display:block;margin-bottom:4px" />`
            : `<div style="height:64px;border-bottom:2px solid #111827"></div>`
        }
        <div style="height:1px;background:#111827;margin-top:4px"></div>
      </div>
      <div style="width:220px;text-align:right">
        <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:#111827;font-weight:700;text-decoration:underline;margin-bottom:6px">Authorized By</div>
        <div style="font-weight:700;font-size:14px;color:#111827">${signerName || "________________________"}</div>
        ${signerPost ? `<div style="font-size:12px;color:#111827;margin-top:3px">${signerPost}</div>` : ""}
        <div style="font-size:11px;color:#111827;margin-top:2px">Richel Garden</div>
      </div>
    </div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Invoice ${invoiceNo} — ${customer.shopName}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', Arial, sans-serif;
      font-size: 13px;
      color: #111827;
      background: #ffffff;
      padding: 48px 52px;
      line-height: 1.5;
    }
    /* ── Header ── */
    .inv-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 28px;
    }
    .brand-row {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .brand-logo {
      width: 76px;
      height: 76px;
      border-radius: 14px;
      object-fit: cover;
    }
    .brand-logo-placeholder {
      width: 76px;
      height: 76px;
      border-radius: 14px;
      background: #d1fae5;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 22px;
      color: #15803d;
    }
    .brand-name {
      font-size: 22px;
      font-weight: 800;
      color: #15803d;
      letter-spacing: 0.04em;
      line-height: 1.1;
    }
    .brand-tagline {
      font-size: 11px;
      color: #111827;
      margin-top: 3px;
    }
    .inv-meta { text-align: right; }
    .inv-no {
      font-size: 20px;
      font-weight: 800;
      color: #111827;
      letter-spacing: 0.02em;
    }
    .inv-issued {
      font-size: 12px;
      color: #111827;
      margin-top: 5px;
    }
    /* ── Divider ── */
    .divider {
      height: 3px;
      background: linear-gradient(90deg, #15803d 0%, #4ade80 60%, rgba(74,222,128,0) 100%);
      border-radius: 2px;
      margin: 20px 0 26px;
    }
    /* ── Bill-to / Period ── */
    .two-col {
      display: flex;
      gap: 40px;
      margin-bottom: 30px;
    }
    .two-col > div { flex: 1; }
    .col-label {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #111827;
      text-decoration: underline;
      margin-bottom: 6px;
    }
    .col-main {
      font-size: 15px;
      font-weight: 700;
      color: #111827;
      margin-bottom: 3px;
    }
    .col-sub {
      font-size: 12px;
      color: #111827;
      line-height: 1.6;
    }
    /* ── Table ── */
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 20px;
      font-size: 12px;
    }
    thead tr {
      background: #15803d;
    }
    thead th {
      color: #ffffff;
      padding: 10px 12px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      text-align: left;
    }
    tbody tr:nth-child(even) { background: #f0fdf4; }
    tbody tr:nth-child(odd) { background: #ffffff; }
    tbody tr:hover { background: #dcfce7; }
    tbody td {
      padding: 10px 12px;
      border-bottom: 1px solid #e5e7eb;
      vertical-align: middle;
      font-size: 13px;
      color: #111827;
    }
    /* ── Totals ── */
    .totals-wrap {
      display: flex;
      justify-content: flex-end;
      margin: 8px 0 24px;
    }
    .totals-box {
      width: 280px;
      border: 1px solid #e5e7eb;
      border-radius: 10px;
      overflow: hidden;
    }
    .totals-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 9px 16px;
      font-size: 13px;
      border-bottom: 1px solid #e5e7eb;
    }
    .totals-row:last-child { border-bottom: none; }
    .totals-row.sub { background: #ffffff; color: #111827; }
    .totals-row.grand {
      background: #111827;
      color: #ffffff;
      font-size: 16px;
      font-weight: 800;
      padding: 12px 16px;
    }
    /* ── Footer ── */
    .inv-footer {
      margin-top: 36px;
      padding-top: 14px;
      border-top: 1px solid #e5e7eb;
      font-size: 11px;
      color: #111827;
      text-align: center;
    }
    @media print {
      body { padding: 24px; }
    }
  </style>
</head>
<body>

  <!-- Header -->
  <div class="inv-header">
    <div class="brand-row">
      ${
        logoBase64
          ? `<img src="${logoBase64}" class="brand-logo" alt="Richel Garden" />`
          : `<div class="brand-logo-placeholder">RG</div>`
      }
      <div>
        <div class="brand-name">RICHEL GARDEN</div>
        <div class="brand-tagline">Organic Ceylon Spices &amp; Specialty Coffee</div>
      </div>
    </div>
    <div class="inv-meta">
      <div class="inv-no">INVOICE #${invoiceNo}</div>
      <div class="inv-issued">Issued: ${fmtLong(todayISO())}</div>
    </div>
  </div>

  <div class="divider"></div>

  <!-- Bill to & Period -->
  <div class="two-col">
    <div>
      <div class="col-label">Bill To</div>
      <div class="col-main">${customer.shopName}</div>
      <div class="col-sub">
        ${customer.contactName ? customer.contactName + "<br/>" : ""}
        ${[customer.city, customer.district].filter(Boolean).join(", ")}
        ${customer.phone ? "<br/>" + customer.phone : ""}
        ${customer.address ? "<br/>" + customer.address : ""}
      </div>
    </div>
    <div>
      <div class="col-label">Invoice Period</div>
      <div class="col-main">${periodText}</div>
      <div class="col-sub">${lines.length} sale record${lines.length !== 1 ? "s" : ""}</div>
    </div>
  </div>

  <!-- Line items -->
  <table>
    <thead>
      <tr>
        <th style="width:36px;text-align:center">#</th>
        <th>Product</th>
        <th style="width:110px">Date</th>
        <th style="width:60px;text-align:center">Qty</th>
        <th style="width:120px;text-align:right">Unit Price</th>
        <th style="width:120px;text-align:right">Subtotal</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>

  <!-- Totals -->
  <div class="totals-wrap">
    <div class="totals-box">
      <div class="totals-row sub">
        <span>Total packets</span>
        <span style="font-weight:600">${lines.reduce((s, l) => s + l.quantity, 0)}</span>
      </div>
      <div class="totals-row grand">
        <span>GRAND TOTAL</span>
        <span>Rs. ${total.toLocaleString()}</span>
      </div>
    </div>
  </div>

  <!-- Signature -->
  ${sigSection}

  <!-- Footer -->
  <div class="inv-footer">
    Thank you for your business! &nbsp;·&nbsp; Richel Garden Spices &amp; Coffee &nbsp;·&nbsp; richelgarden.store
  </div>

</body>
</html>`;
};

/* ─────────────────────────────────────────────
   Component
───────────────────────────────────────────── */
const InvoicePage: React.FC = () => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);

  /* ── Form ── */
  const [customerId, setCustomerId] = useState("");
  const [dateMode, setDateMode] = useState<DateMode>("range");
  const [singleDate, setSingleDate] = useState(todayISO);
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().split("T")[0];
  });
  const [toDate, setToDate] = useState(todayISO);
  const [invoiceNo, setInvoiceNo] = useState(() => {
    const d = new Date();
    return `INV-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}-001`;
  });
  const [signerName, setSignerName] = useState("");
  const [signerPost, setSignerPost] = useState("");

  /* ── Signature canvas ── */
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const sigDrawing = useRef(false);
  const [hasSig, setHasSig] = useState(false);
  const [useSignature, setUseSignature] = useState(false);

  /* ── Generated ── */
  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [generated, setGenerated] = useState(false);
  const [sigSnapshot, setSigSnapshot] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  /* ── Load data ── */
  useEffect(() => {
    (async () => {
      const [custSnap, prodSnap, movSnap] = await Promise.all([
        getDocs(query(collection(db, "customers"), orderBy("shopName"))),
        getDocs(collection(db, "products")),
        getDocs(query(collection(db, "stockMovements"), orderBy("createdAt", "desc")))
      ]);
      setCustomers(custSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
      setProducts(prodSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
      setMovements(movSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    })().catch(console.error);
  }, []);

  /* ── Resolve effective from/to dates ── */
  const effectiveFrom = dateMode === "today" ? todayISO() : dateMode === "single" ? singleDate : fromDate;
  const effectiveTo = dateMode === "today" ? todayISO() : dateMode === "single" ? singleDate : toDate;

  /* ── Canvas helpers ── */
  const getSigPos = (canvas: HTMLCanvasElement, clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height)
    };
  };

  const initStroke = (canvas: HTMLCanvasElement, x: number, y: number) => {
    sigDrawing.current = true;
    const ctx = canvas.getContext("2d")!;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const drawStroke = (canvas: HTMLCanvasElement, x: number, y: number) => {
    if (!sigDrawing.current) return;
    const ctx = canvas.getContext("2d")!;
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasSig(true);
  };

  const endStroke = () => { sigDrawing.current = false; };

  const onMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = sigCanvasRef.current; if (!c) return;
    const p = getSigPos(c, e.clientX, e.clientY);
    initStroke(c, p.x, p.y);
  };
  const onMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = sigCanvasRef.current; if (!c) return;
    const p = getSigPos(c, e.clientX, e.clientY);
    drawStroke(c, p.x, p.y);
  };
  const onTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const c = sigCanvasRef.current; if (!c) return;
    const t = e.touches[0];
    const p = getSigPos(c, t.clientX, t.clientY);
    initStroke(c, p.x, p.y);
  };
  const onTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const c = sigCanvasRef.current; if (!c) return;
    const t = e.touches[0];
    const p = getSigPos(c, t.clientX, t.clientY);
    drawStroke(c, p.x, p.y);
  };

  const clearSig = () => {
    const c = sigCanvasRef.current; if (!c) return;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setHasSig(false);
  };

  /* ── Generate ── */
  const onGenerate = (e: FormEvent) => {
    e.preventDefault();
    const filtered = movements.filter((m) => {
      if (m.customerId !== customerId) return false;
      if (!m.date) return false;
      if (m.date < effectiveFrom || m.date > effectiveTo) return false;
      return true;
    });
    const built: InvoiceLine[] = filtered.map((m) => {
      const prod = products.find((p) => p.id === m.productId);
      const up = m.unitPrice ?? 0;
      return {
        saleId: m.id,
        date: m.date!,
        productName: prod?.name ?? "Unknown product",
        brandTag: prod?.brandTag ?? "",
        quantity: m.quantity,
        unitPrice: up,
        subtotal: up * m.quantity
      };
    });
    built.sort((a, b) => a.date.localeCompare(b.date));

    // Snapshot signature now
    const snap =
      useSignature && hasSig && sigCanvasRef.current
        ? sigCanvasRef.current.toDataURL("image/png")
        : null;
    setSigSnapshot(snap);
    setLines(built);
    setGenerated(true);
  };

  const customer = customers.find((c) => c.id === customerId);
  const total = lines.reduce((s, l) => s + l.subtotal, 0);

  /* ── Download ── */
  const handleDownload = async () => {
    if (!customer) return;
    setDownloading(true);
    try {
      const logoB64 = await getLogoBase64();
      const html = buildInvoiceHTML(
        invoiceNo, customer, effectiveFrom, effectiveTo,
        lines, total, logoB64, sigSnapshot, signerName, signerPost
      );
      const win = window.open("", "_blank");
      if (win) {
        win.document.write(html);
        win.document.close();
        setTimeout(() => win.print(), 600);
      }
    } finally {
      setDownloading(false);
    }
  };

  /* ── Date mode pill button ── */
  const ModeBtn = ({ mode, label }: { mode: DateMode; label: string }) => (
    <button
      type="button"
      onClick={() => setDateMode(mode)}
      style={{
        padding: "0.3rem 0.85rem",
        borderRadius: "999px",
        border: dateMode === mode
          ? "1px solid rgba(34,197,94,0.6)"
          : "1px solid rgba(55,65,81,0.5)",
        background: dateMode === mode ? "rgba(34,197,94,0.15)" : "transparent",
        color: dateMode === mode ? "#4ade80" : "#9ca3af",
        cursor: "pointer",
        fontSize: "0.75rem",
        fontWeight: dateMode === mode ? 700 : 400,
        transition: "all 0.15s"
      }}
    >
      {label}
    </button>
  );

  /* ─── Render ─── */
  return (
    <div>
      <div className="page-title">Invoice</div>
      <div className="page-subtitle">
        Generate professional invoices for your customers.
      </div>

      {/* ════════════════ STEP 1 — Form ════════════════ */}
      {!generated ? (
        <div className="card">
          <div className="section-title-row">
            <div className="section-title">New invoice</div>
          </div>

          <form className="form" onSubmit={onGenerate} style={{ marginTop: "0.6rem" }}>

            {/* Invoice # */}
            <div className="field">
              <label className="field-label">Invoice number</label>
              <input
                className="field-input"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                placeholder="INV-20260225-001"
                required
              />
            </div>

            {/* Customer */}
            <div className="field">
              <label className="field-label">Customer / shop</label>
              <select
                className="field-select"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                required
              >
                <option value="">— select customer —</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shopName}{c.city ? ` — ${c.city}` : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* Date mode selector */}
            <div className="field">
              <label className="field-label">Date period</label>
              <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.55rem" }}>
                <ModeBtn mode="today" label="Today" />
                <ModeBtn mode="single" label="Single day" />
                <ModeBtn mode="range" label="Date range" />
              </div>

              {dateMode === "today" && (
                <div
                  style={{
                    padding: "0.5rem 0.75rem",
                    borderRadius: "0.6rem",
                    background: "rgba(34,197,94,0.08)",
                    border: "1px solid rgba(34,197,94,0.2)",
                    fontSize: "0.8rem",
                    color: "#4ade80"
                  }}
                >
                  📅 {fmtLong(todayISO())}
                </div>
              )}

              {dateMode === "single" && (
                <input
                  className="field-input"
                  type="date"
                  value={singleDate}
                  onChange={(e) => setSingleDate(e.target.value)}
                  required
                />
              )}

              {dateMode === "range" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
                  <div>
                    <div className="field-label" style={{ marginBottom: "0.3rem" }}>From</div>
                    <input
                      className="field-input"
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <div className="field-label" style={{ marginBottom: "0.3rem" }}>To</div>
                    <input
                      className="field-input"
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Authorized by */}
            <div
              style={{
                padding: "0.85rem",
                borderRadius: "0.75rem",
                border: "1px solid rgba(55,65,81,0.5)",
                background: "rgba(15,23,42,0.4)",
                marginBottom: "0.1rem"
              }}
            >
              <div
                style={{
                  fontSize: "0.68rem",
                  textTransform: "uppercase" as const,
                  letterSpacing: "0.1em",
                  color: "#6b7280",
                  marginBottom: "0.65rem",
                  fontWeight: 700
                }}
              >
                Authorized by (for invoice footer)
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.55rem", marginBottom: "0.65rem" }}>
                <div className="field" style={{ margin: 0 }}>
                  <label className="field-label">Name</label>
                  <input
                    className="field-input"
                    placeholder="e.g. Ruwan Perera"
                    value={signerName}
                    onChange={(e) => setSignerName(e.target.value)}
                  />
                </div>
                <div className="field" style={{ margin: 0 }}>
                  <label className="field-label">Post / Title</label>
                  <input
                    className="field-input"
                    placeholder="e.g. Manager, CEO"
                    value={signerPost}
                    onChange={(e) => setSignerPost(e.target.value)}
                  />
                </div>
              </div>

              {/* Signature checkbox toggle */}
              <div style={{ marginBottom: "0.65rem" }}>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.55rem",
                    cursor: "pointer",
                    userSelect: "none"
                  }}
                >
                  <input
                    type="checkbox"
                    checked={useSignature}
                    onChange={(e) => {
                      setUseSignature(e.target.checked);
                      if (!e.target.checked) {
                        const c = sigCanvasRef.current;
                        if (c) c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
                        setHasSig(false);
                      }
                    }}
                    style={{ width: 16, height: 16, accentColor: "#4ade80", cursor: "pointer" }}
                  />
                  <span style={{ fontSize: "0.8rem", color: "#e5e7eb", fontWeight: 500 }}>
                    Add digital signature
                  </span>
                  <span style={{ fontSize: "0.7rem", color: "#6b7280" }}>
                    (unchecked = blank line for manual signing)
                  </span>
                </label>
              </div>

              {/* Signature pad */}
              {useSignature && <div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "0.35rem"
                  }}
                >
                  <label className="field-label" style={{ margin: 0 }}>
                    Draw signature
                  </label>
                  {hasSig && (
                    <button
                      type="button"
                      onClick={clearSig}
                      style={{
                        fontSize: "0.7rem",
                        color: "#f87171",
                        background: "rgba(239,68,68,0.1)",
                        border: "1px solid rgba(239,68,68,0.3)",
                        borderRadius: "999px",
                        padding: "0.15rem 0.6rem",
                        cursor: "pointer"
                      }}
                    >
                      ✕ Clear
                    </button>
                  )}
                </div>
                <div
                  style={{
                    position: "relative",
                    borderRadius: "0.6rem",
                    overflow: "hidden",
                    border: hasSig
                      ? "1.5px solid rgba(34,197,94,0.5)"
                      : "1.5px dashed rgba(55,65,81,0.7)",
                    background: "#f8fafc",
                    userSelect: "none"
                  }}
                >
                  {!hasSig && (
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        pointerEvents: "none",
                        color: "#cbd5e1",
                        fontSize: "0.78rem",
                        fontStyle: "italic"
                      }}
                    >
                      ✍ Sign here
                    </div>
                  )}
                  <canvas
                    ref={sigCanvasRef}
                    width={600}
                    height={120}
                    style={{
                      width: "100%",
                      height: "90px",
                      display: "block",
                      cursor: "crosshair",
                      touchAction: "none"
                    }}
                    onMouseDown={onMouseDown}
                    onMouseMove={onMouseMove}
                    onMouseUp={endStroke}
                    onMouseLeave={endStroke}
                    onTouchStart={onTouchStart}
                    onTouchMove={onTouchMove}
                    onTouchEnd={endStroke}
                  />
                </div>
                <div style={{ fontSize: "0.65rem", color: "#6b7280", marginTop: "0.3rem" }}>
                  {hasSig ? "✅ Signature captured — will appear in PDF" : "Draw your signature above."}
                </div>
              </div>}
            </div>

            <button className="btn btn-primary" type="submit" style={{ marginTop: "0.75rem" }}>
              Generate invoice →
            </button>
          </form>
        </div>

      ) : (
        /* ════════════════ STEP 2 — Preview ════════════════ */
        <div>
          {/* Action bar */}
          <div
            style={{
              display: "flex",
              gap: "0.6rem",
              alignItems: "center",
              marginBottom: "1rem",
              flexWrap: "wrap"
            }}
          >
            <button
              className="btn btn-ghost"
              onClick={() => setGenerated(false)}
              style={{ fontSize: "0.8rem" }}
            >
              ← Back
            </button>
            <button
              className="btn btn-primary"
              onClick={handleDownload}
              disabled={downloading}
              style={{ fontSize: "0.8rem" }}
            >
              {downloading ? "Preparing…" : "⬇ Download / Print PDF"}
            </button>
            <span className="badge-soft" style={{ marginLeft: "auto" }}>
              {lines.length} record{lines.length !== 1 ? "s" : ""}
            </span>
          </div>

          {/* ── Invoice preview card ── */}
          <div
            className="card"
            style={{
              padding: "1.4rem",
              background: "radial-gradient(circle at top left, rgba(21,128,61,0.07), rgba(2,6,23,0.98))"
            }}
          >
            {/* Header */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                flexWrap: "wrap",
                gap: "0.75rem",
                marginBottom: "1rem"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <img
                  src="/logo.png"
                  alt="Richel Garden"
                  style={{ width: 46, height: 46, borderRadius: "0.8rem", objectFit: "cover", border: "2px solid rgba(34,197,94,0.25)", flexShrink: 0 }}
                  onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                />
                <div>
                  <div style={{ fontSize: "1.15rem", fontWeight: 800, color: "#4ade80", letterSpacing: "0.04em" }}>
                    RICHEL GARDEN
                  </div>
                  <div style={{ fontSize: "0.68rem", color: "#6b7280", marginTop: "2px" }}>
                    Organic Ceylon Spices &amp; Coffee · richelgarden.store
                  </div>
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <div style={{ fontSize: "1rem", fontWeight: 800, color: "#e5e7eb" }}>
                  INVOICE #{invoiceNo}
                </div>
                <div style={{ fontSize: "0.72rem", color: "#9ca3af", marginTop: "0.2rem" }}>
                  Issued: {fmtShort(todayISO())}
                </div>
              </div>
            </div>

            {/* Divider */}
            <div
              style={{
                height: "2px",
                background: "linear-gradient(90deg,#22c55e,#86efac,rgba(134,239,172,0))",
                borderRadius: "2px",
                marginBottom: "1rem"
              }}
            />

            {/* Bill to + period */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: "1rem",
                marginBottom: "1.1rem"
              }}
            >
              <div>
                <div style={{ fontSize: "0.58rem", textTransform: "uppercase", letterSpacing: "0.1em", color: "#6b7280", marginBottom: "0.3rem", fontWeight: 700 }}>
                  Bill To
                </div>
                <div style={{ fontSize: "0.92rem", fontWeight: 700, color: "#f9fafb" }}>{customer?.shopName}</div>
                {customer?.contactName && (
                  <div style={{ fontSize: "0.75rem", color: "#9ca3af" }}>{customer.contactName}</div>
                )}
                {(customer?.city || customer?.district) && (
                  <div style={{ fontSize: "0.75rem", color: "#9ca3af" }}>
                    {[customer?.city, customer?.district].filter(Boolean).join(", ")}
                  </div>
                )}
                {customer?.phone && (
                  <div style={{ fontSize: "0.75rem", color: "#9ca3af" }}>{customer.phone}</div>
                )}
              </div>
              <div>
                <div style={{ fontSize: "0.58rem", textTransform: "uppercase", letterSpacing: "0.1em", color: "#6b7280", marginBottom: "0.3rem", fontWeight: 700 }}>
                  Period
                </div>
                <div style={{ fontSize: "0.88rem", fontWeight: 700, color: "#f9fafb" }}>
                  {effectiveFrom === effectiveTo
                    ? fmtLong(effectiveFrom)
                    : `${fmtShort(effectiveFrom)} — ${fmtShort(effectiveTo)}`}
                </div>
                <div style={{ fontSize: "0.72rem", color: "#9ca3af", marginTop: "0.15rem" }}>
                  {lines.length} transaction{lines.length !== 1 ? "s" : ""}
                </div>
              </div>
            </div>

            {/* Table or empty */}
            {lines.length === 0 ? (
              <div
                style={{
                  padding: "1.5rem",
                  textAlign: "center",
                  color: "#9ca3af",
                  fontSize: "0.82rem",
                  border: "1px dashed rgba(55,65,81,0.6)",
                  borderRadius: "0.75rem"
                }}
              >
                No sales found for this customer in the selected period.
                <br />
                <span style={{ fontSize: "0.72rem" }}>
                  Make sure sales have a date in range and are linked to this customer.
                </span>
              </div>
            ) : (
              <>
                {/* Table header */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "28px 1fr 90px 46px 90px 92px",
                    gap: "0.4rem",
                    padding: "0.5rem 0.65rem",
                    background: "rgba(34,197,94,0.15)",
                    border: "1px solid rgba(34,197,94,0.3)",
                    borderRadius: "0.55rem 0.55rem 0 0",
                    fontSize: "0.62rem",
                    fontWeight: 700,
                    color: "#86efac",
                    letterSpacing: "0.06em",
                    textTransform: "uppercase"
                  }}
                >
                  <span>#</span>
                  <span>Product</span>
                  <span>Date</span>
                  <span style={{ textAlign: "center" }}>Qty</span>
                  <span style={{ textAlign: "right" }}>Unit Price</span>
                  <span style={{ textAlign: "right" }}>Subtotal</span>
                </div>

                {/* Rows */}
                <div
                  style={{
                    border: "1px solid rgba(34,197,94,0.2)",
                    borderTop: "none",
                    borderRadius: "0 0 0.55rem 0.55rem",
                    overflow: "hidden",
                    marginBottom: "0.85rem"
                  }}
                >
                  {lines.map((line, i) => (
                    <div
                      key={line.saleId}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "28px 1fr 90px 46px 90px 92px",
                        gap: "0.4rem",
                        padding: "0.55rem 0.65rem",
                        borderBottom: i < lines.length - 1 ? "1px solid rgba(31,41,55,0.7)" : "none",
                        background: i % 2 === 0 ? "rgba(15,23,42,0.75)" : "rgba(15,23,42,0.4)",
                        alignItems: "center"
                      }}
                    >
                      <span style={{ fontSize: "0.68rem", color: "#6b7280" }}>{i + 1}</span>
                      <div>
                        <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#f9fafb" }}>{line.productName}</div>
                        <span
                          style={{
                            fontSize: "0.6rem",
                            color: "#86efac",
                            background: "rgba(34,197,94,0.1)",
                            border: "1px solid rgba(34,197,94,0.25)",
                            borderRadius: "999px",
                            padding: "0.02rem 0.35rem",
                            display: "inline-block",
                            marginTop: "0.1rem"
                          }}
                        >
                          {line.brandTag}
                        </span>
                      </div>
                      <span style={{ fontSize: "0.7rem", color: "#9ca3af" }}>{fmtShort(line.date)}</span>
                      <span style={{ textAlign: "center", fontSize: "0.85rem", fontWeight: 700, color: "#4ade80" }}>
                        {line.quantity}
                      </span>
                      <span style={{ textAlign: "right", fontSize: "0.77rem", color: "#d1d5db" }}>
                        {line.unitPrice > 0 ? `Rs. ${line.unitPrice.toLocaleString()}` : "—"}
                      </span>
                      <span style={{ textAlign: "right", fontSize: "0.82rem", fontWeight: 700, color: line.unitPrice > 0 ? "#fde68a" : "#6b7280" }}>
                        {line.unitPrice > 0 ? `Rs. ${line.subtotal.toLocaleString()}` : "—"}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Totals */}
                <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "1rem" }}>
                  <div style={{ width: "260px", border: "1px solid rgba(55,65,81,0.6)", borderRadius: "0.75rem", overflow: "hidden" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "0.55rem 0.85rem", background: "rgba(15,23,42,0.6)", fontSize: "0.78rem", color: "#9ca3af" }}>
                      <span>Total packets</span>
                      <span style={{ fontWeight: 600, color: "#e5e7eb" }}>{lines.reduce((s, l) => s + l.quantity, 0)}</span>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "0.7rem 0.85rem", background: "rgba(34,197,94,0.15)", border: "1px solid rgba(34,197,94,0.3)", fontSize: "1rem", fontWeight: 800, color: "#4ade80" }}>
                      <span>TOTAL</span>
                      <span>Rs. {total.toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Signature preview */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-end",
                marginTop: "1.5rem",
                paddingTop: "1rem",
                borderTop: "1px solid rgba(31,41,55,0.6)",
                flexWrap: "wrap",
                gap: "1rem"
              }}
            >
              <div style={{ minWidth: "160px" }}>
                <div style={{ fontSize: "0.6rem", textTransform: "uppercase", letterSpacing: "0.1em", color: "#6b7280", marginBottom: "0.4rem", fontWeight: 700 }}>
                  Authorized Signature
                </div>
                {sigSnapshot ? (
                  <img
                    src={sigSnapshot}
                    alt="Signature"
                    style={{ maxWidth: "180px", maxHeight: "60px", display: "block", marginBottom: "4px", filter: "invert(1)" }}
                  />
                ) : (
                  <div style={{ height: "42px", borderBottom: "1.5px solid rgba(75,85,99,0.7)", width: "160px", marginBottom: "4px" }} />
                )}
              </div>

              {(signerName || signerPost) && (
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "0.6rem", textTransform: "uppercase", letterSpacing: "0.1em", color: "#6b7280", marginBottom: "0.4rem", fontWeight: 700 }}>
                    Authorized By
                  </div>
                  {signerName && (
                    <div style={{ fontSize: "0.9rem", fontWeight: 700, color: "#f9fafb" }}>{signerName}</div>
                  )}
                  {signerPost && (
                    <div style={{ fontSize: "0.75rem", color: "#9ca3af" }}>{signerPost}</div>
                  )}
                  <div style={{ fontSize: "0.7rem", color: "#6b7280", marginTop: "2px" }}>Richel Garden</div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div style={{ marginTop: "1rem", paddingTop: "0.75rem", borderTop: "1px solid rgba(31,41,55,0.5)", fontSize: "0.65rem", color: "#6b7280", textAlign: "center" }}>
              Thank you for your business! · Richel Garden Spices &amp; Coffee · richelgarden.store
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InvoicePage;
