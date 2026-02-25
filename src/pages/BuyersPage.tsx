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
import { Buyer } from "../types";
import { Modal } from "../components/ui/Modal";

const defaultForm = {
  name: "",
  city: "",
  phone: "",
  address: "",
  notes: ""
};

const BuyersPage: React.FC = () => {
  const [items, setItems] = useState<Buyer[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Buyer | null>(null);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(defaultForm);

  const load = async () => {
    const snap = await getDocs(
      query(collection(db, "buyers"), orderBy("createdAt", "desc"))
    );
    setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
  };

  useEffect(() => { load().catch(console.error); }, []);

  const openAdd = () => {
    setEditing(null);
    setForm(defaultForm);
    setModalOpen(true);
  };

  const openEdit = (item: Buyer) => {
    setEditing(item);
    setForm({
      name: item.name,
      city: item.city ?? "",
      phone: item.phone ?? "",
      address: item.address ?? "",
      notes: item.notes ?? ""
    });
    setModalOpen(true);
  };

  const closeModal = () => { setModalOpen(false); setEditing(null); };

  const onDelete = async (id: string) => {
    if (!window.confirm("Delete this supplier? This cannot be undone.")) return;
    await deleteDoc(doc(db, "buyers", id));
    await load();
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setLoading(true);
    try {
      const data = {
        name: form.name.trim(),
        city: form.city,
        phone: form.phone,
        address: form.address,
        notes: form.notes
      };
      if (editing) {
        await updateDoc(doc(db, "buyers", editing.id), data);
      } else {
        await addDoc(collection(db, "buyers"), { ...data, createdAt: Date.now() });
      }
      closeModal();
      await load();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="page-title">Suppliers</div>
      <div className="page-subtitle">
        People who supply coffee, cinnamon and other bulk spices. Tap ＋ to add.
      </div>

      <div className="card">
        <div className="section-title-row">
          <div className="section-title">All suppliers</div>
          <span className="badge-soft">{items.length} suppliers</span>
        </div>
        <div className="list">
          {items.map((item) => (
            <div key={item.id} className="list-row">
              <div className="list-content">
                <div className="list-title">{item.name}</div>
                <div className="list-subtitle">
                  {item.city || "—"}{item.phone ? ` · ${item.phone}` : ""}
                </div>
                {item.address && (
                  <div className="list-subtitle">{item.address}</div>
                )}
              </div>
              <div className="row-actions">
                <button className="btn-icon" title="Edit" onClick={() => openEdit(item)}>✎</button>
                <button
                  className="btn-icon btn-icon-danger"
                  title="Delete"
                  onClick={() => onDelete(item.id)}
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
          {items.length === 0 && (
            <div className="list-row">
              <div className="list-subtitle">No suppliers yet. Tap ＋ to add.</div>
            </div>
          )}
        </div>
      </div>

      <button className="fab" onClick={openAdd} title="Add supplier">＋</button>

      <Modal open={modalOpen} onClose={closeModal} title={editing ? "Edit supplier" : "New supplier"}>
        <form className="form" onSubmit={onSubmit}>
          <div className="field">
            <label className="field-label">Name *</label>
            <input
              className="field-input"
              placeholder="Supplier name"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="field-label">City</label>
            <input
              className="field-input"
              placeholder="e.g. Matale"
              value={form.city}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="field-label">Phone</label>
            <input
              className="field-input"
              placeholder="07X XXX XXXX"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="field-label">Address</label>
            <input
              className="field-input"
              placeholder="Village / town"
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="field-label">Notes</label>
            <textarea
              className="field-input"
              rows={2}
              placeholder="What they supply, quality notes…"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </div>
          <button className="btn btn-primary" disabled={loading} type="submit">
            {loading ? "Saving..." : editing ? "Update supplier" : "Save supplier"}
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default BuyersPage;
