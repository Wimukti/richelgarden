import { FormEvent, useEffect, useState } from "react";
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
import { db } from "../firebase";
import { Label, PackagingItem, Product, RawItem } from "../types";
import { Modal } from "../components/ui/Modal";

const defaultForm = {
  name: "",
  brandTag: "Richel Garden",
  rawItemId: "",
  packagingItemId: "",
  labelIds: [] as string[]
};

/** Convert a File to a base64 data-URL string */
const toBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const ProductsPage: React.FC = () => {
  const [items, setItems] = useState<Product[]>([]);
  const [rawItems, setRawItems] = useState<RawItem[]>([]);
  const [packagingItems, setPackagingItems] = useState<PackagingItem[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(defaultForm);
  const [imageFile, setImageFile] = useState<File | null>(null);

  const load = async () => {
    const [productsSnap, rawSnap, packagingSnap, labelsSnap] = await Promise.all([
      getDocs(query(collection(db, "products"), orderBy("createdAt", "desc"))),
      getDocs(query(collection(db, "rawItems"), orderBy("createdAt", "desc"))),
      getDocs(query(collection(db, "packagingItems"), orderBy("createdAt", "desc"))),
      getDocs(query(collection(db, "labels"), orderBy("createdAt", "desc")))
    ]);
    setItems(productsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    setRawItems(rawSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    setPackagingItems(packagingSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    setLabels(labelsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
  };

  useEffect(() => { load().catch(console.error); }, []);

  const openAdd = () => {
    setEditing(null);
    setForm(defaultForm);
    setImageFile(null);
    setModalOpen(true);
  };

  const openEdit = (item: Product) => {
    setEditing(item);
    setForm({
      name: item.name,
      brandTag: item.brandTag,
      rawItemId: item.rawItemId,
      packagingItemId: item.packagingItemId,
      labelIds: item.labelIds ?? []
    });
    setImageFile(null);
    setModalOpen(true);
  };

  const closeModal = () => { setModalOpen(false); setEditing(null); };

  const onDelete = async (id: string) => {
    if (!window.confirm("Delete this product? This cannot be undone.")) return;
    await deleteDoc(doc(db, "products", id));
    await load();
  };

  const toggleLabel = (id: string) => {
    setForm((f) => ({
      ...f,
      labelIds: f.labelIds.includes(id)
        ? f.labelIds.filter((l) => l !== id)
        : [...f.labelIds, id]
    }));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setLoading(true);
    try {
      let imageUrl: string | null = editing?.imageUrl ?? null;
      if (imageFile) {
        imageUrl = await toBase64(imageFile);
      }

      const data = {
        name: form.name.trim(),
        brandTag: form.brandTag,
        rawItemId: form.rawItemId,
        packagingItemId: form.packagingItemId,
        labelIds: form.labelIds,
        imageUrl
      };

      if (editing) {
        await updateDoc(doc(db, "products", editing.id), data);
      } else {
        await addDoc(collection(db, "products"), {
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

  const rawName = (id: string) => rawItems.find((r) => r.id === id)?.name ?? "—";
  const packLabel = (id: string) => {
    const p = packagingItems.find((p) => p.id === id);
    return p ? `${p.name} (${p.capacity}${p.capacityUnit})` : "—";
  };
  const labelNames = (ids: string[]) =>
    (ids ?? []).map((id) => labels.find((l) => l.id === id)?.name ?? "?").join(", ") || "None";

  return (
    <div>
      <div className="page-title">Products</div>
      <div className="page-subtitle">
        Finished products linked to a raw item, container and labels. Tap ＋ to add.
      </div>

      <div className="card">
        <div className="section-title-row">
          <div className="section-title">All products</div>
          <span className="badge-soft">{items.length} items</span>
        </div>
        <div className="list">
          {items.map((item) => (
            <div key={item.id} className="list-row">
              {item.imageUrl && (
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  style={{ width: 40, height: 40, borderRadius: "0.4rem", objectFit: "cover", flexShrink: 0 }}
                />
              )}
              <div className="list-content">
                <div className="list-title">{item.name}</div>
                <div className="list-subtitle">
                  {item.brandTag} · {rawName(item.rawItemId)} · {packLabel(item.packagingItemId)}
                </div>
                <div className="list-subtitle">
                  Labels: {labelNames(item.labelIds)}
                </div>
                <div className="list-subtitle">{item.stockQuantity} packets in stock</div>
              </div>
              <div className="row-actions">
                <button className="btn-icon" title="Edit" onClick={() => openEdit(item)}>✎</button>
                <button className="btn-icon btn-icon-danger" title="Delete" onClick={() => onDelete(item.id)}>✕</button>
              </div>
            </div>
          ))}
          {items.length === 0 && (
            <div className="list-row">
              <div className="list-subtitle">No products yet. Tap ＋ to add your first.</div>
            </div>
          )}
        </div>
      </div>

      <button className="fab" onClick={openAdd} title="Add product">＋</button>

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={editing ? "Edit product" : "New product"}
      >
        <form className="form" onSubmit={onSubmit}>
          <div className="field">
            <label className="field-label">Name</label>
            <input
              className="field-input"
              placeholder="McFlare Coffee 100g"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </div>
          <div className="field">
            <label className="field-label">Brand tag</label>
            <select
              className="field-select"
              value={form.brandTag}
              onChange={(e) => setForm((f) => ({ ...f, brandTag: e.target.value }))}
            >
              <option>Richel Garden</option>
              <option>McFlare</option>
              <option>Zestora</option>
            </select>
          </div>
          <div className="field">
            <label className="field-label">Raw item</label>
            <select
              className="field-select"
              value={form.rawItemId}
              onChange={(e) => setForm((f) => ({ ...f, rawItemId: e.target.value }))}
            >
              <option value="">Select raw item</option>
              {rawItems.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="field-label">Container / packing</label>
            <select
              className="field-select"
              value={form.packagingItemId}
              onChange={(e) => setForm((f) => ({ ...f, packagingItemId: e.target.value }))}
            >
              <option value="">Select container</option>
              {packagingItems.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.kind} {p.capacity}{p.capacityUnit}
                </option>
              ))}
            </select>
          </div>

          {/* ── Labels multi-select ── */}
          <div className="field">
            <label className="field-label">
              Labels{" "}
              <span style={{ color: "#9ca3af", fontWeight: 400 }}>
                (select one or more)
              </span>
            </label>
            {labels.length === 0 ? (
              <div style={{ fontSize: "0.8rem", color: "#9ca3af" }}>
                No labels yet — add some in the Labels page first.
              </div>
            ) : (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.4rem",
                  background: "rgba(15,23,42,0.6)",
                  border: "1px solid rgba(148,163,184,0.15)",
                  borderRadius: "0.5rem",
                  padding: "0.5rem 0.6rem"
                }}
              >
                {labels.map((lbl) => {
                  const checked = form.labelIds.includes(lbl.id);
                  return (
                    <label
                      key={lbl.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.5rem",
                        cursor: "pointer",
                        padding: "0.3rem 0",
                        borderRadius: "0.3rem"
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleLabel(lbl.id)}
                        style={{ width: 16, height: 16, accentColor: "#22c55e" }}
                      />
                      <span style={{ fontSize: "0.9rem" }}>
                        {lbl.name}
                        <span
                          style={{
                            marginLeft: "0.4rem",
                            fontSize: "0.72rem",
                            color: "#9ca3af"
                          }}
                        >
                          ({lbl.type})
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="field">
            <label className="field-label">Image (optional)</label>
            {editing?.imageUrl && !imageFile && (
              <img
                src={editing.imageUrl}
                alt="Current"
                style={{ width: 60, height: 60, borderRadius: "0.4rem", objectFit: "cover", marginBottom: "0.4rem" }}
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
            {loading ? "Saving..." : editing ? "Update product" : "Save product"}
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default ProductsPage;
