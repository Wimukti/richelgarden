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
import { PackagingItem } from "../types";
import { Modal } from "../components/ui/Modal";

const defaultForm = {
  name: "",
  kind: "packet" as PackagingItem["kind"],
  capacity: 100,
  capacityUnit: "g" as PackagingItem["capacityUnit"]
};

/** Convert a File to a base64 data-URL string */
const toBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const PackagingPage: React.FC = () => {
  const [items, setItems] = useState<PackagingItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PackagingItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(defaultForm);
  const [imageFile, setImageFile] = useState<File | null>(null);

  const load = async () => {
    const snap = await getDocs(
      query(collection(db, "packagingItems"), orderBy("createdAt", "desc"))
    );
    setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
  };

  useEffect(() => { load().catch(console.error); }, []);

  const openAdd = () => {
    setEditing(null);
    setForm(defaultForm);
    setImageFile(null);
    setModalOpen(true);
  };

  const openEdit = (item: PackagingItem) => {
    setEditing(item);
    setForm({
      name: item.name,
      kind: item.kind,
      capacity: item.capacity,
      capacityUnit: item.capacityUnit
    });
    setImageFile(null);
    setModalOpen(true);
  };

  const closeModal = () => { setModalOpen(false); setEditing(null); };

  const onDelete = async (id: string) => {
    if (!window.confirm("Delete this container? This cannot be undone.")) return;
    await deleteDoc(doc(db, "packagingItems", id));
    await load();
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
        kind: form.kind,
        capacity: Number(form.capacity),
        capacityUnit: form.capacityUnit,
        imageUrl
      };

      if (editing) {
        await updateDoc(doc(db, "packagingItems", editing.id), data);
      } else {
        await addDoc(collection(db, "packagingItems"), {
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
      <div className="page-title">Containers</div>
      <div className="page-subtitle">
        Packets, tins, bottles and other packaging. Add stock via Stock list.
      </div>

      <div className="card">
        <div className="section-title-row">
          <div className="section-title">All containers</div>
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
                  {item.kind} · {item.capacity}{item.capacityUnit}
                </div>
                <div className="list-subtitle">{item.stockQuantity} pieces in stock</div>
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
          ))}
          {items.length === 0 && (
            <div className="list-row">
              <div className="list-subtitle">No containers yet. Tap ＋ to add.</div>
            </div>
          )}
        </div>
      </div>

      <button className="fab" onClick={openAdd} title="Add container">＋</button>

      <Modal open={modalOpen} onClose={closeModal} title={editing ? "Edit container" : "New container"}>
        <form className="form" onSubmit={onSubmit}>
          <div className="field">
            <label className="field-label">Type</label>
            <select
              className="field-select"
              value={form.kind}
              onChange={(e) =>
                setForm((f) => ({ ...f, kind: e.target.value as PackagingItem["kind"] }))
              }
            >
              <option value="packet">Packet</option>
              <option value="bottle">Bottle</option>
              <option value="tin">Tin</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="field">
            <label className="field-label">Name</label>
            <input
              className="field-input"
              placeholder="Coffee packet 100g"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </div>
          <div className="field">
            <label className="field-label">Capacity (grams / ml)</label>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <input
                className="field-input"
                style={{ flex: 1 }}
                type="number"
                min={1}
                value={form.capacity}
                onChange={(e) => setForm((f) => ({ ...f, capacity: Number(e.target.value) }))}
              />
              <select
                className="field-select"
                style={{ width: "80px" }}
                value={form.capacityUnit}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    capacityUnit: e.target.value as PackagingItem["capacityUnit"]
                  }))
                }
              >
                <option value="g">g</option>
                <option value="ml">ml</option>
              </select>
            </div>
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
            {loading ? "Saving..." : editing ? "Update container" : "Save container"}
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default PackagingPage;
