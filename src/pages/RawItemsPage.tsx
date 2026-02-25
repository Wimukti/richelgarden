import { FormEvent, useEffect, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  updateDoc
} from "firebase/firestore";
import { db } from "../firebase";
import { RawItem } from "../types";
import { Modal } from "../components/ui/Modal";

type RawUnit = "g" | "kg";
const fmtRaw = (grams: number, unit: RawUnit) =>
  unit === "kg" ? `${(grams / 1000).toFixed(2)} kg` : `${grams} g`;

const defaultForm = { name: "" };

/** Convert a File to a base64 data-URL string */
const toBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const RawItemsPage: React.FC = () => {
  const [items, setItems] = useState<RawItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RawItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(defaultForm);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [rawUnit, setRawUnit] = useState<RawUnit>("g");

  const load = async () => {
    const [snap, settingsSnap] = await Promise.all([
      getDocs(query(collection(db, "rawItems"), orderBy("createdAt", "desc"))),
      getDoc(doc(db, "settings", "app"))
    ]);
    setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    if (settingsSnap.exists()) {
      const u = (settingsSnap.data() as any).rawItemUnit;
      if (u === "g" || u === "kg") setRawUnit(u);
    }
  };

  useEffect(() => { load().catch(console.error); }, []);

  const openAdd = () => {
    setEditing(null);
    setForm(defaultForm);
    setImageFile(null);
    setModalOpen(true);
  };

  const openEdit = (item: RawItem) => {
    setEditing(item);
    setForm({ name: item.name });
    setImageFile(null);
    setModalOpen(true);
  };

  const closeModal = () => { setModalOpen(false); setEditing(null); };

  const onDelete = async (id: string) => {
    if (!window.confirm("Delete this raw item? This cannot be undone.")) return;
    await deleteDoc(doc(db, "rawItems", id));
    await load();
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setLoading(true);
    try {
      // Keep existing image, or encode the new one, or null if none
      let imageUrl: string | null = editing?.imageUrl ?? null;
      if (imageFile) {
        imageUrl = await toBase64(imageFile);
      }

      if (editing) {
        await updateDoc(doc(db, "rawItems", editing.id), { name: form.name.trim(), imageUrl });
      } else {
        await addDoc(collection(db, "rawItems"), {
          name: form.name.trim(),
          stockQuantity: 0,
          imageUrl,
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
      <div className="page-title">Raw items</div>
      <div className="page-subtitle">
        Bulk materials — coffee, cinnamon, pepper etc. Add stock via Stock list.
      </div>

      <div className="card">
        <div className="section-title-row">
          <div className="section-title">All raw items</div>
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
                <div className="list-subtitle">{fmtRaw(item.stockQuantity, rawUnit)} in stock</div>
              </div>
              <div className="row-actions">
                <button className="btn-icon" title="Edit" onClick={() => openEdit(item)}>✎</button>
                <button className="btn-icon btn-icon-danger" title="Delete" onClick={() => onDelete(item.id)}>✕</button>
              </div>
            </div>
          ))}
          {items.length === 0 && (
            <div className="list-row">
              <div className="list-subtitle">No raw items yet. Tap ＋ to add.</div>
            </div>
          )}
        </div>
      </div>

      <button className="fab" onClick={openAdd} title="Add raw item">＋</button>

      <Modal open={modalOpen} onClose={closeModal} title={editing ? "Edit raw item" : "New raw item"}>
        <form className="form" onSubmit={onSubmit}>
          <div className="field">
            <label className="field-label">Name</label>
            <input
              className="field-input"
              placeholder="Ceylon Coffee"
              value={form.name}
              onChange={(e) => setForm({ name: e.target.value })}
              required
            />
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
            {loading ? "Saving..." : editing ? "Update raw item" : "Save raw item"}
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default RawItemsPage;
