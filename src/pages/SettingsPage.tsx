import { FormEvent, useEffect, useState } from "react";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc
} from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../state/AuthContext";
import { OWNER_EMAIL } from "../state/AuthContext";

type AllowedUser = {
  email: string;
  displayName?: string;
  addedAt: number;
};

type TabId = "general" | "users" | "lowstock";

type RawUnit = "g" | "kg";

type LowStockSettings = {
  enabled: boolean;
  thresholdProducts: number;
  thresholdRaw: number;
  thresholdContainers: number;
  thresholdLabels: number;
};

const SettingsPage: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TabId>("general");

  // ── Users tab state ──
  const [allowedUsers, setAllowedUsers] = useState<AllowedUser[]>([]);
  const [newEmail, setNewEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadUsers = async () => {
    const snap = await getDocs(
      query(collection(db, "allowedUsers"), orderBy("addedAt", "asc"))
    );
    setAllowedUsers(snap.docs.map((d) => ({ email: d.id, ...(d.data() as any) })));
  };

  useEffect(() => {
    if (activeTab === "users") loadUsers().catch(console.error);
  }, [activeTab]);

  const showMsg = (type: "ok" | "err", text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 4000);
  };

  const onAddUser = async (e: FormEvent) => {
    e.preventDefault();
    const email = newEmail.trim().toLowerCase();
    if (!email || !email.includes("@")) {
      showMsg("err", "Enter a valid email address.");
      return;
    }
    if (allowedUsers.find((u) => u.email === email)) {
      showMsg("err", `${email} already has access.`);
      return;
    }
    setSaving(true);
    try {
      await setDoc(doc(db, "allowedUsers", email), {
        email,
        displayName: "",
        addedAt: Date.now()
      });
      setNewEmail("");
      showMsg("ok", `Access granted to ${email}.`);
      await loadUsers();
    } catch {
      showMsg("err", "Failed to add user. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const onRemove = async (email: string) => {
    if (email === OWNER_EMAIL) {
      showMsg("err", "The primary admin account cannot be removed.");
      return;
    }
    if (email === user?.email) {
      showMsg("err", "You cannot remove your own access.");
      return;
    }
    if (!window.confirm(`Remove access for ${email}?`)) return;
    setSaving(true);
    try {
      await deleteDoc(doc(db, "allowedUsers", email));
      showMsg("ok", `Access removed for ${email}.`);
      await loadUsers();
    } catch {
      showMsg("err", "Failed to remove user. Try again.");
    } finally {
      setSaving(false);
    }
  };

  // ── Display prefs state ──
  const [rawUnit, setRawUnit] = useState<RawUnit>("g");
  const [dispSaving, setDispSaving] = useState(false);
  const [dispMsg, setDispMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadDisplayPrefs = async () => {
    const snap = await getDoc(doc(db, "settings", "app"));
    if (snap.exists()) {
      const d = snap.data() as any;
      if (d.rawItemUnit) setRawUnit(d.rawItemUnit as RawUnit);
    }
  };

  const saveDisplayPrefs = async () => {
    setDispSaving(true);
    try {
      await setDoc(doc(db, "settings", "app"), { rawItemUnit: rawUnit }, { merge: true });
      setDispMsg({ type: "ok", text: "Display preferences saved." });
      setTimeout(() => setDispMsg(null), 3500);
    } catch {
      setDispMsg({ type: "err", text: "Failed to save. Try again." });
    } finally {
      setDispSaving(false);
    }
  };

  useEffect(() => {
    loadDisplayPrefs().catch(console.error);
  }, []);

  // ── Low stock settings state ──
  const [ls, setLs] = useState<LowStockSettings>({
    enabled: true,
    thresholdProducts: 20,
    thresholdRaw: 1000,
    thresholdContainers: 50,
    thresholdLabels: 50
  });
  const [lsSaving, setLsSaving] = useState(false);
  const [lsMsg, setLsMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadLowStock = async () => {
    const snap = await getDoc(doc(db, "settings", "app"));
    if (snap.exists()) {
      const d = snap.data() as Partial<LowStockSettings>;
      setLs((prev) => ({ ...prev, ...d }));
    }
  };

  useEffect(() => {
    if (activeTab === "lowstock") loadLowStock().catch(console.error);
  }, [activeTab]);

  const saveLowStock = async () => {
    setLsSaving(true);
    try {
      await setDoc(doc(db, "settings", "app"), ls, { merge: true });
      setLsMsg({ type: "ok", text: "Low stock settings saved." });
      setTimeout(() => setLsMsg(null), 3500);
    } catch {
      setLsMsg({ type: "err", text: "Failed to save. Try again." });
    } finally {
      setLsSaving(false);
    }
  };

  const fmtDate = (ts: number) =>
    new Date(ts).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });

  /* ─── Tab pill button ─── */
  const Tab = ({ id, label }: { id: TabId; label: string }) => (
    <button
      type="button"
      onClick={() => setActiveTab(id)}
      style={{
        padding: "0.35rem 1rem",
        borderRadius: "999px",
        border:
          activeTab === id
            ? "1px solid rgba(34,197,94,0.6)"
            : "1px solid rgba(55,65,81,0.5)",
        background:
          activeTab === id ? "rgba(34,197,94,0.15)" : "transparent",
        color: activeTab === id ? "#4ade80" : "#9ca3af",
        cursor: "pointer",
        fontSize: "0.8rem",
        fontWeight: activeTab === id ? 700 : 400,
        transition: "all 0.15s"
      }}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div className="page-title">Settings</div>
      <div className="page-subtitle">
        Configuration for Richel Garden, McFlare &amp; Zestora inventory.
      </div>

      {/* Tab pills */}
      <div style={{ display: "flex", gap: "0.45rem", marginBottom: "1rem", flexWrap: "wrap" }}>
        <Tab id="general" label="⚙️  General" />
        <Tab id="users" label="👥  Users & Access" />
        <Tab id="lowstock" label="⚠️  Low Stock" />
      </div>

      {/* ══════════ General tab ══════════ */}
      {activeTab === "general" && (
        <>
        <div className="card">
          <div className="section-title-row">
            <div className="section-title">Account</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginTop: "0.6rem" }}>
            {user?.photoURL && (
              <img
                src={user.photoURL}
                alt={user.displayName ?? ""}
                style={{ width: 44, height: 44, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
              />
            )}
            <div>
              <div style={{ fontSize: "0.9rem", fontWeight: 600, color: "#f9fafb" }}>
                {user?.displayName ?? "—"}
              </div>
              <div style={{ fontSize: "0.75rem", color: "#9ca3af", marginTop: "0.1rem" }}>
                {user?.email}
              </div>
              {user?.email === OWNER_EMAIL && (
                <span
                  style={{
                    display: "inline-block",
                    marginTop: "0.25rem",
                    fontSize: "0.65rem",
                    padding: "0.05rem 0.5rem",
                    borderRadius: "999px",
                    background: "rgba(251,191,36,0.12)",
                    border: "1px solid rgba(251,191,36,0.3)",
                    color: "#fde68a"
                  }}
                >
                  👑 Primary admin
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Display preferences card */}
        <div className="card" style={{ marginTop: "0.85rem" }}>
          <div className="section-title-row">
            <div className="section-title">📐 Display Preferences</div>
          </div>
          <div style={{ fontSize: "0.78rem", color: "#9ca3af", marginBottom: "1rem", lineHeight: 1.6 }}>
            Choose how raw item quantities are displayed across the whole platform.
          </div>

          {/* g / kg toggle */}
          <div style={{ marginBottom: "1rem" }}>
            <div className="field-label" style={{ marginBottom: "0.5rem" }}>Raw item unit</div>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              {(["g", "kg"] as RawUnit[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setRawUnit(u)}
                  style={{
                    flex: 1,
                    padding: "0.65rem",
                    borderRadius: "0.75rem",
                    border: rawUnit === u
                      ? "1.5px solid rgba(96,165,250,0.7)"
                      : "1px solid rgba(55,65,81,0.5)",
                    background: rawUnit === u
                      ? "rgba(59,130,246,0.15)"
                      : "rgba(15,23,42,0.4)",
                    color: rawUnit === u ? "#93c5fd" : "#6b7280",
                    fontWeight: rawUnit === u ? 700 : 400,
                    fontSize: "0.92rem",
                    cursor: "pointer",
                    transition: "all 0.15s"
                  }}
                >
                  {u === "g" ? "g  (grams)" : "kg  (kilograms)"}
                </button>
              ))}
            </div>
            <div style={{ fontSize: "0.7rem", color: "#4b5563", marginTop: "0.4rem" }}>
              {rawUnit === "g"
                ? "Example: 1500 g · values stored and shown in grams."
                : "Example: 1.50 kg · values are stored in grams, displayed in kg."}
            </div>
          </div>

          {dispMsg && (
            <div
              style={{
                marginBottom: "0.75rem",
                padding: "0.45rem 0.7rem",
                borderRadius: "0.55rem",
                fontSize: "0.75rem",
                background: dispMsg.type === "ok" ? "rgba(34,197,94,0.1)" : "rgba(239,68,68,0.1)",
                border: `1px solid ${dispMsg.type === "ok" ? "rgba(34,197,94,0.3)" : "rgba(239,68,68,0.3)"}`,
                color: dispMsg.type === "ok" ? "#4ade80" : "#f87171"
              }}
            >
              {dispMsg.type === "ok" ? "✅" : "❌"} {dispMsg.text}
            </div>
          )}

          <button
            className="btn btn-primary"
            onClick={saveDisplayPrefs}
            disabled={dispSaving}
            style={{ width: "100%" }}
          >
            {dispSaving ? "Saving…" : "💾 Save display preferences"}
          </button>
        </div>
        </>
      )}

      {/* ══════════ Low Stock tab ══════════ */}
      {activeTab === "lowstock" && (
        <div className="card">
          <div className="section-title-row">
            <div className="section-title">⚠️ Low Stock Alerts</div>
          </div>
          <div style={{ fontSize: "0.78rem", color: "#9ca3af", marginBottom: "1rem", lineHeight: 1.6 }}>
            When enabled, the Dashboard shows a warning section for items below the thresholds.
          </div>

          {/* Enable toggle */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0.75rem 0.9rem",
              borderRadius: "0.75rem",
              background: ls.enabled ? "rgba(34,197,94,0.08)" : "rgba(15,23,42,0.5)",
              border: `1px solid ${ls.enabled ? "rgba(34,197,94,0.25)" : "rgba(55,65,81,0.5)"}`,
              marginBottom: "1rem",
              cursor: "pointer"
            }}
            onClick={() => setLs((p) => ({ ...p, enabled: !p.enabled }))}
          >
            <div>
              <div style={{ fontSize: "0.85rem", fontWeight: 600, color: ls.enabled ? "#4ade80" : "#9ca3af" }}>
                {ls.enabled ? "✅ Alerts enabled" : "Low stock alerts"}
              </div>
              <div style={{ fontSize: "0.7rem", color: "#6b7280", marginTop: "0.1rem" }}>
                {ls.enabled ? "Dashboard will show the low stock warning section." : "Tap to enable."}
              </div>
            </div>
            <div
              style={{
                width: 42,
                height: 24,
                borderRadius: "999px",
                background: ls.enabled
                  ? "linear-gradient(135deg,#22c55e,#4ade80)"
                  : "rgba(55,65,81,0.6)",
                position: "relative",
                transition: "background 0.2s",
                flexShrink: 0
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 3,
                  left: ls.enabled ? 21 : 3,
                  width: 18,
                  height: 18,
                  borderRadius: "50%",
                  background: "#fff",
                  transition: "left 0.2s",
                  boxShadow: "0 1px 4px rgba(0,0,0,0.3)"
                }}
              />
            </div>
          </div>

          {/* Thresholds */}
          <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem", marginBottom: "1rem" }}>
            {[
              { key: "thresholdProducts" as const, label: "Finished products", unit: "packets", color: "#4ade80" },
              { key: "thresholdRaw" as const, label: "Raw items", unit: rawUnit === "kg" ? "kg" : "grams", color: "#60a5fa" },
              { key: "thresholdContainers" as const, label: "Containers", unit: "pieces", color: "#a78bfa" },
              { key: "thresholdLabels" as const, label: "Labels", unit: "pieces", color: "#f472b6" }
            ].map(({ key, label, unit, color }) => (
              <div key={key} className="field">
                <label className="field-label" style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>{label}</span>
                  <span style={{ color }}>below {ls[key]} {unit}</span>
                </label>
                <input
                  className="field-input"
                  type="number"
                  min={0}
                  value={ls[key]}
                  onChange={(e) => setLs((p) => ({ ...p, [key]: Number(e.target.value) }))}
                  disabled={!ls.enabled}
                  style={{ opacity: ls.enabled ? 1 : 0.5 }}
                />
              </div>
            ))}
          </div>

          {lsMsg && (
            <div
              style={{
                marginBottom: "0.75rem",
                padding: "0.45rem 0.7rem",
                borderRadius: "0.55rem",
                fontSize: "0.75rem",
                background: lsMsg.type === "ok" ? "rgba(34,197,94,0.1)" : "rgba(239,68,68,0.1)",
                border: `1px solid ${lsMsg.type === "ok" ? "rgba(34,197,94,0.3)" : "rgba(239,68,68,0.3)"}`,
                color: lsMsg.type === "ok" ? "#4ade80" : "#f87171"
              }}
            >
              {lsMsg.type === "ok" ? "✅" : "❌"} {lsMsg.text}
            </div>
          )}

          <button
            className="btn btn-primary"
            onClick={saveLowStock}
            disabled={lsSaving}
            style={{ width: "100%" }}
          >
            {lsSaving ? "Saving…" : "💾 Save low stock settings"}
          </button>
        </div>
      )}

      {/* ══════════ Users tab ══════════ */}
      {activeTab === "users" && (
        <div>
          {/* Info banner */}
          <div
            style={{
              marginBottom: "0.9rem",
              padding: "0.65rem 0.85rem",
              borderRadius: "0.75rem",
              background: "rgba(59,130,246,0.08)",
              border: "1px solid rgba(59,130,246,0.25)",
              fontSize: "0.76rem",
              color: "#93c5fd",
              lineHeight: 1.55
            }}
          >
            ℹ️  Only the Google accounts listed below can sign in.
          </div>

          {/* Add new user */}
          <div className="card" style={{ marginBottom: "0.9rem" }}>
            <div className="section-title-row">
              <div className="section-title">Grant access</div>
            </div>
            <form className="form" onSubmit={onAddUser} style={{ marginTop: "0.5rem" }}>
              <div className="field">
                <label className="field-label">Google email address</label>
                <input
                  className="field-input"
                  type="email"
                  placeholder="colleague@gmail.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  required
                />
              </div>

              {msg && (
                <div
                  style={{
                    padding: "0.45rem 0.7rem",
                    borderRadius: "0.55rem",
                    fontSize: "0.75rem",
                    background:
                      msg.type === "ok"
                        ? "rgba(34,197,94,0.1)"
                        : "rgba(239,68,68,0.1)",
                    border: `1px solid ${
                      msg.type === "ok"
                        ? "rgba(34,197,94,0.3)"
                        : "rgba(239,68,68,0.3)"
                    }`,
                    color: msg.type === "ok" ? "#4ade80" : "#f87171"
                  }}
                >
                  {msg.type === "ok" ? "✅" : "❌"} {msg.text}
                </div>
              )}

              <button
                className="btn btn-primary"
                type="submit"
                disabled={saving || !newEmail.trim()}
              >
                {saving ? "Adding…" : "➕ Grant access"}
              </button>
            </form>
          </div>

          {/* Authorised users list */}
          <div className="card">
            <div className="section-title-row">
              <div className="section-title">Authorised accounts</div>
              <span className="badge-soft">{allowedUsers.filter((u) => u.email !== OWNER_EMAIL).length}</span>
            </div>
            <div className="list" style={{ marginTop: "0.5rem" }}>
              {allowedUsers.length === 0 && (
                <div className="list-row">
                  <div className="list-subtitle">Loading…</div>
                </div>
              )}
              {allowedUsers.filter((u) => u.email !== OWNER_EMAIL).map((u) => {
                const isOwner = false;
                const isYou = u.email === user?.email;
                return (
                  <div key={u.email} className="list-row">
                    {/* Avatar */}
                    <div
                      style={{
                        flexShrink: 0,
                        width: 38,
                        height: 38,
                        borderRadius: "50%",
                        background: isOwner
                          ? "rgba(251,191,36,0.15)"
                          : "rgba(59,130,246,0.12)",
                        border: `1.5px solid ${
                          isOwner
                            ? "rgba(251,191,36,0.35)"
                            : "rgba(59,130,246,0.25)"
                        }`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "1rem"
                      }}
                    >
                      {isOwner ? "👑" : "👤"}
                    </div>

                    {/* Info */}
                    <div className="list-content">
                      <div
                        className="list-title"
                        style={{
                          fontFamily: "monospace",
                          fontSize: "0.8rem",
                          wordBreak: "break-all"
                        }}
                      >
                        {u.email}
                        {isYou && (
                          <span
                            style={{
                              marginLeft: "0.4rem",
                              fontSize: "0.6rem",
                              padding: "0.05rem 0.4rem",
                              borderRadius: "999px",
                              background: "rgba(34,197,94,0.12)",
                              border: "1px solid rgba(34,197,94,0.3)",
                              color: "#4ade80",
                              verticalAlign: "middle"
                            }}
                          >
                            you
                          </span>
                        )}
                      </div>
                      <div className="list-subtitle">
                        {isOwner
                          ? "Primary admin · permanent"
                          : `Added ${fmtDate(u.addedAt)}`}
                      </div>
                    </div>

                    {/* Remove button (not for owner or yourself) */}
                    {!isOwner && !isYou ? (
                      <button
                        className="btn-icon btn-icon-danger"
                        title={`Remove access for ${u.email}`}
                        onClick={() => onRemove(u.email)}
                        disabled={saving}
                      >
                        ✕
                      </button>
                    ) : (
                      <div style={{ width: 32, flexShrink: 0 }} />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SettingsPage;
