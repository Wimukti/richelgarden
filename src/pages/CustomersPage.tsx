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
import { Customer } from "../types";
import { Modal } from "../components/ui/Modal";

const defaultForm = {
  shopName: "",
  contactName: "",
  city: "",
  district: "",
  phone: "",
  address: "",
  notes: ""
};

const CustomersPage: React.FC = () => {
  const [items, setItems] = useState<Customer[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(defaultForm);

  const load = async () => {
    const snap = await getDocs(
      query(collection(db, "customers"), orderBy("createdAt", "desc"))
    );
    setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
  };

  useEffect(() => { load().catch(console.error); }, []);

  const openAdd = () => {
    setEditing(null);
    setForm(defaultForm);
    setModalOpen(true);
  };

  const openEdit = (item: Customer) => {
    setEditing(item);
    setForm({
      shopName: item.shopName,
      contactName: item.contactName ?? "",
      city: item.city ?? "",
      district: item.district ?? "",
      phone: item.phone ?? "",
      address: item.address ?? "",
      notes: item.notes ?? ""
    });
    setModalOpen(true);
  };

  const closeModal = () => { setModalOpen(false); setEditing(null); };

  const onDelete = async (id: string) => {
    if (!window.confirm("Delete this customer? This cannot be undone.")) return;
    await deleteDoc(doc(db, "customers", id));
    await load();
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.shopName.trim()) return;
    setLoading(true);
    try {
      const data = {
        shopName: form.shopName.trim(),
        contactName: form.contactName,
        city: form.city,
        district: form.district,
        phone: form.phone,
        address: form.address,
        notes: form.notes
      };
      if (editing) {
        await updateDoc(doc(db, "customers", editing.id), data);
      } else {
        await addDoc(collection(db, "customers"), { ...data, createdAt: Date.now() });
      }
      closeModal();
      await load();
    } finally {
      setLoading(false);
    }
  };

  const f = (v?: string) => v || "—";

  return (
    <div>
      <div className="page-title">Customers</div>
      <div className="page-subtitle">
        Shops in different cities and districts. Tap ＋ to add.
      </div>

      <div className="card">
        <div className="section-title-row">
          <div className="section-title">All customers</div>
          <span className="badge-soft">{items.length} shops</span>
        </div>
        <div className="list">
          {items.map((item) => (
            <div key={item.id} className="list-row">
              <div className="list-content">
                <div className="list-title">{item.shopName}</div>
                <div className="list-subtitle">
                  {[item.city, item.district].filter(Boolean).join(", ") || "—"}
                  {item.phone ? ` · ${item.phone}` : ""}
                </div>
                {item.contactName && (
                  <div className="list-subtitle">Contact: {item.contactName}</div>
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
              <div className="list-subtitle">No customers yet. Tap ＋ to add.</div>
            </div>
          )}
        </div>
      </div>

      <button className="fab" onClick={openAdd} title="Add customer">＋</button>

      <Modal open={modalOpen} onClose={closeModal} title={editing ? "Edit customer" : "New customer"}>
        <form className="form" onSubmit={onSubmit}>
          <div className="field">
            <label className="field-label">Shop name *</label>
            <input
              className="field-input"
              placeholder="Shop name"
              value={form.shopName}
              onChange={(e) => setForm((f) => ({ ...f, shopName: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="field-label">Contact person</label>
            <input
              className="field-input"
              placeholder="Owner / manager"
              value={form.contactName}
              onChange={(e) => setForm((f) => ({ ...f, contactName: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="field-label">City</label>
            <input
              className="field-input"
              placeholder="e.g. Colombo"
              value={form.city}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="field-label">District</label>
            <input
              className="field-input"
              placeholder="e.g. Kandy"
              value={form.district}
              onChange={(e) => setForm((f) => ({ ...f, district: e.target.value }))}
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
              placeholder="Street, town"
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            />
          </div>
          <div className="field">
            <label className="field-label">Notes</label>
            <textarea
              className="field-input"
              rows={2}
              placeholder="Preferred products, payment terms…"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </div>
          <button className="btn btn-primary" disabled={loading} type="submit">
            {loading ? "Saving..." : editing ? "Update customer" : "Save customer"}
          </button>
        </form>
      </Modal>
    </div>
  );
};

export default CustomersPage;
