import { Navigate, Route, Routes, useLocation, NavLink } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "./state/AuthContext";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import ProductsPage from "./pages/ProductsPage";
import RawItemsPage from "./pages/RawItemsPage";
import PackagingPage from "./pages/PackagingPage";
import BuyersPage from "./pages/BuyersPage";
import CustomersPage from "./pages/CustomersPage";
import StockMovementsPage from "./pages/StockMovementsPage";
import { TopNav } from "./components/layout/TopNav";
import { SidebarNav } from "./components/layout/SidebarNav";
import StockListPage from "./pages/StockListPage";
import InvoicePage from "./pages/ReportsPage";
import SettingsPage from "./pages/SettingsPage";
import LabelsPage from "./pages/LabelsPage";

/* ── Inline SVG icon helper ── */
const Icon: React.FC<{ path: string }> = ({ path }) => (
  <svg
    width={17}
    height={17}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ flexShrink: 0 }}
  >
    <path d={path} />
  </svg>
);

const navGroups = [
  {
    label: "Overview",
    links: [
      { to: "/dashboard", label: "Dashboard", icon: "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9z M9 22V12h6v10" },
      { to: "/sales", label: "Sales", icon: "M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z M16 3H8L6 7h12l-2-4z" }
    ]
  },
  {
    label: "Inventory",
    links: [
      { to: "/stock", label: "Stock list", icon: "M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" },
      { to: "/products", label: "Products", icon: "M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z M3.27 6.96L12 12.01l8.73-5.05 M12 22.08V12" },
      { to: "/raw-items", label: "Raw items", icon: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" },
      { to: "/containers", label: "Containers", icon: "M5 3h14l1 7H4L5 3z M4 10v11h16V10" },
      { to: "/labels", label: "Labels", icon: "M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z M7 7h.01" }
    ]
  },
  {
    label: "Management",
    links: [
      { to: "/customers", label: "Customers", icon: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75" },
      { to: "/suppliers", label: "Suppliers", icon: "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9z M9 22V12h6v10" },
      { to: "/reports", label: "Invoice", icon: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8" }
    ]
  },
  {
    label: "System",
    links: [
      { to: "/settings", label: "Settings", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" }
    ]
  }
];

const mobileTabs = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/sales", label: "Sales" },
  { to: "/stock", label: "Stock" }
];

/* ── Mobile Drawer ── */
const MobileDrawer: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { user, signOutUser } = useAuth();

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0,0,0,0.65)",
          zIndex: 200,
          opacity: open ? 1 : 0,
          pointerEvents: open ? "auto" : "none",
          transition: "opacity 0.22s"
        }}
      />
      {/* Drawer panel */}
      <div
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          bottom: 0,
          width: "80vw",
          maxWidth: 300,
          background: "linear-gradient(180deg,#060e1f 0%,#020617 100%)",
          borderRight: "1px solid rgba(34,197,94,0.15)",
          zIndex: 201,
          display: "flex",
          flexDirection: "column",
          transform: open ? "translateX(0)" : "translateX(-100%)",
          transition: "transform 0.25s cubic-bezier(0.4,0,0.2,1)",
          overflowY: "auto"
        }}
      >
        {/* Drawer header */}
        <div
          style={{
            padding: "1rem 1rem 0.75rem",
            borderBottom: "1px solid rgba(30,41,59,0.8)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
            <img
              src="/logo.png"
              alt="Logo"
              style={{ width: 30, height: 30, borderRadius: "0.6rem", objectFit: "cover" }}
            />
            <div>
              <div style={{ fontSize: "0.78rem", fontWeight: 700, letterSpacing: "0.06em" }}>
                RICHEL GARDEN
              </div>
              <div style={{ fontSize: "0.6rem", color: "#6b7280" }}>Inventory &amp; POS</div>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              width: 28,
              height: 28,
              borderRadius: "50%",
              border: "1px solid rgba(55,65,81,0.7)",
              background: "rgba(15,23,42,0.8)",
              color: "#9ca3af",
              cursor: "pointer",
              fontSize: "0.8rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "center"
            }}
          >
            ✕
          </button>
        </div>

        {/* Green accent */}
        <div
          style={{
            height: "2px",
            background: "linear-gradient(90deg,#22c55e,#4ade80,rgba(74,222,128,0))",
            margin: "0 0 0.75rem"
          }}
        />

        {/* Nav groups */}
        <div style={{ flex: 1, padding: "0 0.6rem" }}>
          {navGroups.map((group, gi) => (
            <div key={gi} style={{ marginBottom: "0.85rem" }}>
              <div
                style={{
                  fontSize: "0.58rem",
                  fontWeight: 700,
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  color: "rgba(100,116,139,0.7)",
                  padding: "0 0.4rem",
                  marginBottom: "0.2rem"
                }}
              >
                {group.label}
              </div>
              <nav style={{ display: "flex", flexDirection: "column", gap: "0.1rem" }}>
                {group.links.map((link) => (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    onClick={onClose}
                    style={({ isActive }) => ({
                      display: "flex",
                      alignItems: "center",
                      gap: "0.55rem",
                      padding: "0.5rem 0.6rem",
                      borderRadius: "0.6rem",
                      textDecoration: "none",
                      background: isActive ? "rgba(34,197,94,0.12)" : "transparent",
                      color: isActive ? "#4ade80" : "rgba(148,163,184,0.85)",
                      fontWeight: isActive ? 600 : 400,
                      fontSize: "0.82rem",
                      transition: "background 0.15s"
                    })}
                  >
                    <Icon path={link.icon} />
                    {link.label}
                  </NavLink>
                ))}
              </nav>
              {gi < navGroups.length - 1 && (
                <div
                  style={{
                    height: "1px",
                    background: "rgba(30,41,59,0.9)",
                    margin: "0.6rem 0.4rem 0"
                  }}
                />
              )}
            </div>
          ))}
        </div>

        {/* User section at bottom */}
        {user && (
          <div
            style={{
              padding: "0.85rem 1rem",
              borderTop: "1px solid rgba(30,41,59,0.8)",
              marginTop: "auto"
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "0.65rem" }}>
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt=""
                  style={{ width: 32, height: 32, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
                />
              ) : (
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: "50%",
                    background: "rgba(34,197,94,0.2)",
                    border: "1px solid rgba(34,197,94,0.3)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "0.8rem",
                    color: "#4ade80",
                    flexShrink: 0
                  }}
                >
                  {(user.displayName ?? user.email ?? "U")[0].toUpperCase()}
                </div>
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: "0.78rem", fontWeight: 600, color: "#f9fafb", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {user.displayName ?? user.email}
                </div>
                {user.displayName && (
                  <div style={{ fontSize: "0.65rem", color: "#6b7280", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {user.email}
                  </div>
                )}
              </div>
            </div>
            <button
              onClick={() => { signOutUser(); onClose(); }}
              style={{
                width: "100%",
                padding: "0.5rem",
                borderRadius: "0.6rem",
                border: "1px solid rgba(239,68,68,0.3)",
                background: "rgba(239,68,68,0.08)",
                color: "#f87171",
                fontSize: "0.78rem",
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.4rem"
              }}
            >
              ↩ Sign out
            </button>
          </div>
        )}
      </div>
    </>
  );
};

/* ── AppShell ── */
const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Close drawer on navigation
  useEffect(() => { setDrawerOpen(false); }, [location.pathname]);

  return (
    <div className="app-shell">
      <TopNav onMenuOpen={() => setDrawerOpen(true)} />

      {/* Mobile quick tabs (3 only) – hidden on desktop */}
      <div className="mobile-quick-tabs">
        {mobileTabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              isActive ? "mobile-quick-tab mobile-quick-tab-active" : "mobile-quick-tab"
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>

      {/* Mobile drawer */}
      <MobileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />

      <main className="layout-main">
        <SidebarNav />
        <section className="content">
          {children}
        </section>
      </main>
    </div>
  );
};

const App: React.FC = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#9ca3af"
        }}
      >
        Loading…
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/sales" element={<StockMovementsPage />} />
        <Route path="/stock" element={<StockListPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/raw-items" element={<RawItemsPage />} />
        <Route path="/containers" element={<PackagingPage />} />
        <Route path="/labels" element={<LabelsPage />} />
        <Route path="/barcodes" element={<Navigate to="/labels" replace />} />
        <Route path="/customers" element={<CustomersPage />} />
        <Route path="/suppliers" element={<BuyersPage />} />
        <Route path="/reports" element={<InvoicePage />} />
        <Route path="/settings" element={<SettingsPage />} />
        {/* legacy aliases */}
        <Route path="/raw" element={<Navigate to="/raw-items" replace />} />
        <Route path="/packaging" element={<Navigate to="/containers" replace />} />
        <Route path="/movements" element={<Navigate to="/sales" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AppShell>
  );
};

export default App;
