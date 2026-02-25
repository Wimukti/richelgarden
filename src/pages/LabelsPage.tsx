import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc
} from "firebase/firestore";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { db } from "../firebase";
import { Label, LabelType } from "../types";
import { Modal } from "../components/ui/Modal";

/** Convert a File to a base64 data-URL string */
const toBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const typeLabel: Record<LabelType, string> = {
  barcode: "Barcode",
  logo: "Logo",
  sticker: "Sticker"
};

const typeColor: Record<LabelType, { bg: string; border: string; text: string }> = {
  barcode: { bg: "rgba(59,130,246,0.12)", border: "rgba(59,130,246,0.3)", text: "#93c5fd" },
  logo: { bg: "rgba(168,85,247,0.12)", border: "rgba(168,85,247,0.3)", text: "#c4b5fd" },
  sticker: { bg: "rgba(251,191,36,0.1)", border: "rgba(251,191,36,0.25)", text: "#fde68a" }
};

const defaultForm = {
  name: "",
  type: "barcode" as LabelType,
  barcodeValue: ""
};

const LabelsPage: React.FC = () => {
  const [items, setItems] = useState<Label[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Label | null>(null);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(defaultForm);
  const [imageFile, setImageFile] = useState<File | null>(null);

  // ── Scanner state ──
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);

  const stopScanner = useCallback(() => {
    if (controlsRef.current) {
      try { controlsRef.current.stop(); } catch (_) { /* ignore */ }
      controlsRef.current = null;
    }
    setScanning(false);
  }, []);

  const startScanner = useCallback(async () => {
    setScanMsg(null);
    setScanning(true);
    // Give React time to render the <video> element
    await new Promise((r) => setTimeout(r, 150));
    if (!videoRef.current) {
      setScanMsg("Camera element not ready. Please try again.");
      setScanning(false);
      return;
    }
    try {
      const reader = new BrowserMultiFormatReader();
      const controls = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current,
        (result) => {
          if (result) {
            const text = result.getText();
            setForm((f) => ({ ...f, barcodeValue: text }));
            setScanMsg(`✅ Scanned: ${text}`);
            stopScanner();
          }
        }
      );
      controlsRef.current = controls;
    } catch (err: any) {
      setScanMsg("❌ Camera access denied or not available. Enter the number manually.");
      setScanning(false);
    }
  }, [stopScanner]);

  // Stop scanner when modal is closed
  useEffect(() => {
    if (!modalOpen) stopScanner();
  }, [modalOpen, stopScanner]);

  // ── Data ──
  const load = async () => {
    const snap = await getDocs(query(collection(db, "labels"), orderBy("createdAt", "desc")));
    setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
  };

  useEffect(() => { load().catch(console.error); }, []);

  const openAdd = () => {
    setEditing(null);
    setForm(defaultForm);
    setImageFile(null);
    setScanMsg(null);
    setModalOpen(true);
  };

  const openEdit = (item: Label) => {
    setEditing(item);
    setForm({ name: item.name, type: item.type, barcodeValue: item.barcodeValue ?? "" });
    setImageFile(null);
    setScanMsg(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    stopScanner();
    setModalOpen(false);
    setEditing(null);
  };

  const onDelete = async (id: string) => {
    if (!window.confirm("Delete this label? This cannot be undone.")) return;
    await deleteDoc(doc(db, "labels", id));
    await load();
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setLoading(true);
    try {
      let imageUrl: string | null = editing?.imageUrl ?? null;
      if (imageFile) imageUrl = await toBase64(imageFile);

      const data: Record<string, unknown> = {
        name: form.name.trim(),
        type: form.type,
        imageUrl,
        barcodeValue: form.type === "barcode" && form.barcodeValue.trim()
          ? form.barcodeValue.trim()
          : null
      };

      if (editing) {
        await updateDoc(doc(db, "labels", editing.id), data);
      } else {
        await addDoc(collection(db, "labels"), {
          ...data,
          stockQuantity: 0,
          createdAt: Date.now()
        });
      }
      closeModal();
      await load();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="page-title">Labels</div>
      <div className="page-subtitle">
        Barcode labels, logos and stickers used on products. Add stock via Stock list.
      </div>

      <div className="card">
        <div className="section-title-row">
          <div className="section-title">All labels</div>
          <span className="badge-soft">{items.length} labels</span>
        </div>
        <div className="list">
          {items.map((item) => {
            const tc = typeColor[item.type];
            return (
              <div key={item.id} className="list-row">
                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: "0.4rem",
                      objectFit: "cover",
                      flexShrink: 0
                    }}
                  />
                )}
                <div className="list-content">
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                    <div className="list-title">{item.name}</div>
                    <span
                      style={{
                        fontSize: "0.62rem",
                        padding: "0.05rem 0.4rem",
                        borderRadius: "999px",
                        background: tc.bg,
                        border: `1px solid ${tc.border}`,
                        color: tc.text
                      }}
                    >
                      {typeLabel[item.type]}
                    </span>
                  </div>

                  {/* Barcode value pill */}
                  {item.type === "barcode" && item.barcodeValue && (
                    <div
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.3rem",
                        marginTop: "0.25rem",
                        background: "rgba(15,23,42,0.8)",
                        border: "1px solid rgba(55,65,81,0.8)",
                        borderRadius: "0.4rem",
                        padding: "0.18rem 0.55rem"
                      }}
                    >
                      <span style={{ fontSize: "0.6rem", color: "#6b7280" }}>▐▌</span>
                      <span
                        style={{
                          fontFamily: "monospace",
                          fontSize: "0.75rem",
                          letterSpacing: "0.08em",
                          color: "#e5e7eb"
                        }}
                      >
                        {item.barcodeValue}
                      </span>
                    </div>
                  )}

                  <div className="list-subtitle" style={{ marginTop: "0.2rem" }}>
                    {item.stockQuantity} in stock
                  </div>
                </div>
                <div className="row-actions">
                  <button className="btn-icon" title="Edit" onClick={() => openEdit(item)}>✎</button>
                  <button
                    className="btn-icon btn-icon-danger"
                    title="Delete"
                    onClick={() => onDelete(item.id)}
                  >✕</button>
                </div>
              </div>
            );
          })}
          {items.length === 0 && (
            <div className="list-row">
              <div className="list-subtitle">No labels yet. Tap ＋ to add.</div>
            </div>
          )}
        </div>
      </div>

      <button className="fab" onClick={openAdd} title="Add label">＋</button>

      {/* ── Modal ── */}
      <Modal open={modalOpen} onClose={closeModal} title={editing ? "Edit label" : "New label"}>
        <form className="form" onSubmit={onSubmit}>

          {/* Type */}
          <div className="field">
            <label className="field-label">Type</label>
            <select
              className="field-select"
              value={form.type}
              onChange={(e) => {
                stopScanner();
                setScanMsg(null);
                setForm((f) => ({ ...f, type: e.target.value as LabelType, barcodeValue: "" }));
              }}
            >
              <option value="barcode">Barcode</option>
              <option value="logo">Logo</option>
              <option value="sticker">Sticker</option>
            </select>
          </div>

          {/* Name */}
          <div className="field">
            <label className="field-label">Name</label>
            <input
              className="field-input"
              placeholder="e.g. McFlare Coffee 100g barcode"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </div>

          {/* ── Barcode number + scanner (only when type === barcode) ── */}
          {form.type === "barcode" && (
            <div className="field">
              <label className="field-label">Barcode number</label>

              {/* Input row */}
              <div style={{ display: "flex", gap: "0.45rem", alignItems: "stretch" }}>
                <input
                  className="field-input"
                  style={{ flex: 1, fontFamily: "monospace", letterSpacing: "0.08em" }}
                  placeholder="e.g. 1234567890128"
                  value={form.barcodeValue}
                  onChange={(e) => setForm((f) => ({ ...f, barcodeValue: e.target.value }))}
                />
                <button
                  type="button"
                  title={scanning ? "Stop scanner" : "Scan with camera"}
                  onClick={scanning ? stopScanner : startScanner}
                  style={{
                    flexShrink: 0,
                    padding: "0 0.75rem",
                    borderRadius: "0.7rem",
                    border: scanning
                      ? "1px solid rgba(239,68,68,0.5)"
                      : "1px solid rgba(74,222,128,0.4)",
                    background: scanning
                      ? "rgba(239,68,68,0.1)"
                      : "rgba(34,197,94,0.1)",
                    color: scanning ? "#f87171" : "#4ade80",
                    cursor: "pointer",
                    fontSize: "0.78rem",
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.3rem"
                  }}
                >
                  {scanning ? (
                    <>
                      <span
                        style={{
                          display: "inline-block",
                          width: "8px",
                          height: "8px",
                          borderRadius: "50%",
                          background: "#f87171",
                          animation: "pulse 1s infinite"
                        }}
                      />
                      Stop
                    </>
                  ) : (
                    <>📷 Scan</>
                  )}
                </button>
              </div>

              {/* Camera viewfinder */}
              {scanning && (
                <div
                  style={{
                    marginTop: "0.6rem",
                    position: "relative",
                    borderRadius: "0.75rem",
                    overflow: "hidden",
                    border: "2px solid rgba(74,222,128,0.4)",
                    background: "#000",
                    aspectRatio: "4/3"
                  }}
                >
                  <video
                    ref={videoRef}
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                    autoPlay
                    muted
                    playsInline
                  />
                  {/* Crosshair overlay */}
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      pointerEvents: "none"
                    }}
                  >
                    <div
                      style={{
                        width: "70%",
                        height: "30%",
                        border: "2px solid rgba(74,222,128,0.8)",
                        borderRadius: "0.5rem",
                        boxShadow: "0 0 0 2000px rgba(0,0,0,0.35)"
                      }}
                    />
                  </div>
                  {/* Scanning label */}
                  <div
                    style={{
                      position: "absolute",
                      bottom: "0.5rem",
                      left: 0,
                      right: 0,
                      textAlign: "center",
                      fontSize: "0.7rem",
                      color: "#4ade80",
                      fontWeight: 600,
                      textShadow: "0 1px 4px #000"
                    }}
                  >
                    Point camera at barcode
                  </div>
                </div>
              )}

              {/* Status message */}
              {scanMsg && (
                <div
                  style={{
                    marginTop: "0.4rem",
                    fontSize: "0.72rem",
                    padding: "0.4rem 0.6rem",
                    borderRadius: "0.5rem",
                    background: scanMsg.startsWith("✅")
                      ? "rgba(34,197,94,0.1)"
                      : "rgba(239,68,68,0.1)",
                    border: scanMsg.startsWith("✅")
                      ? "1px solid rgba(34,197,94,0.3)"
                      : "1px solid rgba(239,68,68,0.3)",
                    color: scanMsg.startsWith("✅") ? "#4ade80" : "#f87171"
                  }}
                >
                  {scanMsg}
                </div>
              )}
            </div>
          )}

          {/* Image */}
          <div className="field">
            <label className="field-label">Image (optional)</label>
            {editing?.imageUrl && !imageFile && (
              <img
                src={editing.imageUrl}
                alt="Current"
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: "0.4rem",
                  objectFit: "cover",
                  marginBottom: "0.4rem"
                }}
              />
            )}
            <input
              className="field-input"
              type="file"
              accept="image/*"
              onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
            />
          </div>

          <button className="btn btn-primary" disabled={loading} type="submit">
            {loading ? "Saving..." : editing ? "Update label" : "Save label"}
          </button>
        </form>
      </Modal>

      {/* Pulse animation */}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
      `}</style>
    </div>
  );
};

export default LabelsPage;
