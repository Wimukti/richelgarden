import { NavLink } from "react-router-dom";
import { useAuth } from "../../state/AuthContext";

/* ── Nav item icons (inline SVG paths) ── */
const Icon: React.FC<{ path: string; size?: number }> = ({ path, size = 16 }) => (
  <svg
    width={size}
    height={size}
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

const icons: Record<string, string> = {
  "/dashboard":
    "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9z M9 22V12h6v10",
  "/sales":
    "M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z M16 3H8L6 7h12l-2-4z",
  "/stock":
    "M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z",
  "/products":
    "M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z M3.27 6.96L12 12.01l8.73-5.05 M12 22.08V12",
  "/raw-items":
    "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  "/containers":
    "M5 3h14l1 7H4L5 3z M4 10v11h16V10",
  "/labels":
    "M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z M7 7h.01",
  "/customers":
    "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
  "/suppliers":
    "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9z M9 22V12h6v10",
  "/reports":
    "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8",
  "/settings":
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
};

const groups = [
  {
    label: "Overview",
    links: [
      { to: "/dashboard", label: "Dashboard" },
      { to: "/sales", label: "Sales" }
    ]
  },
  {
    label: "Inventory",
    links: [
      { to: "/stock", label: "Stock list" },
      { to: "/products", label: "Products" },
      { to: "/raw-items", label: "Raw items" },
      { to: "/containers", label: "Containers" },
      { to: "/labels", label: "Labels" }
    ]
  },
  {
    label: "Management",
    links: [
      { to: "/customers", label: "Customers" },
      { to: "/suppliers", label: "Suppliers" },
      { to: "/reports", label: "Invoice" }
    ]
  },
  {
    label: "System",
    links: [{ to: "/settings", label: "Settings" }]
  }
];

export const SidebarNav: React.FC = () => {
  const { user, signOutUser } = useAuth();

  return (
    <aside className="sidebar">
      {/* ── Brand accent stripe ── */}
      <div
        style={{
          height: "3px",
          borderRadius: "999px",
          background: "linear-gradient(90deg, #22c55e, #4ade80, #a3e635)",
          marginBottom: "1.1rem",
          boxShadow: "0 0 12px rgba(74,222,128,0.5)"
        }}
      />

      {/* ── Groups ── */}
      <div style={{ flex: 1 }}>
        {groups.map((group, gi) => (
          <div key={gi} style={{ marginBottom: "1rem" }}>
            {/* Group label */}
            <div
              style={{
                fontSize: "0.6rem",
                fontWeight: 700,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                color: "rgba(100,116,139,0.8)",
                padding: "0 0.5rem",
                marginBottom: "0.25rem"
              }}
            >
              {group.label}
            </div>

            {/* Links */}
            <nav style={{ display: "flex", flexDirection: "column", gap: "0.15rem" }}>
              {group.links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className="sidebar-link"
                >
                  {({ isActive }) => (
                    <>
                      {/* Active left accent bar */}
                      <span
                        style={{
                          position: "absolute",
                          left: 0,
                          top: "20%",
                          bottom: "20%",
                          width: "3px",
                          borderRadius: "0 3px 3px 0",
                          background: isActive
                            ? "linear-gradient(180deg,#22c55e,#4ade80)"
                            : "transparent",
                          boxShadow: isActive ? "0 0 8px rgba(74,222,128,0.7)" : "none",
                          transition: "all 0.2s"
                        }}
                      />
                      {/* Icon */}
                      <span
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          width: "1.65rem",
                          height: "1.65rem",
                          borderRadius: "0.5rem",
                          background: isActive
                            ? "rgba(34,197,94,0.18)"
                            : "transparent",
                          border: isActive
                            ? "1px solid rgba(74,222,128,0.3)"
                            : "1px solid transparent",
                          color: isActive ? "#4ade80" : "rgba(100,116,139,0.8)",
                          transition: "all 0.2s",
                          flexShrink: 0
                        }}
                      >
                        <Icon path={icons[link.to] ?? icons["/dashboard"]} size={14} />
                      </span>
                      {/* Label */}
                      <span
                        style={{
                          fontSize: "0.8rem",
                          fontWeight: isActive ? 600 : 400,
                          color: isActive ? "#e5e7eb" : "rgba(148,163,184,0.85)",
                          transition: "color 0.2s"
                        }}
                      >
                        {link.label}
                      </span>
                    </>
                  )}
                </NavLink>
              ))}
            </nav>

            {/* Divider below each group except last */}
            {gi < groups.length - 1 && (
              <div
                style={{
                  height: "1px",
                  background: "rgba(30,41,59,0.9)",
                  margin: "0.75rem 0.5rem 0"
                }}
              />
            )}
          </div>
        ))}
      </div>

      {/* ── User section at bottom ── */}
      {user && (
        <div
          style={{
            marginTop: "auto",
            paddingTop: "0.85rem",
            borderTop: "1px solid rgba(30,41,59,0.9)"
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.6rem", padding: "0 0.5rem" }}>
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt=""
                style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
              />
            ) : (
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  background: "rgba(34,197,94,0.15)",
                  border: "1px solid rgba(34,197,94,0.25)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "0.7rem",
                  color: "#4ade80",
                  flexShrink: 0
                }}
              >
                {(user.displayName ?? user.email ?? "U")[0].toUpperCase()}
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: "0.72rem",
                  fontWeight: 600,
                  color: "#f9fafb",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis"
                }}
              >
                {user.displayName ?? user.email}
              </div>
              {user.displayName && (
                <div
                  style={{
                    fontSize: "0.6rem",
                    color: "#6b7280",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis"
                  }}
                >
                  {user.email}
                </div>
              )}
            </div>
          </div>
          <button
            onClick={signOutUser}
            style={{
              width: "100%",
              padding: "0.4rem 0.5rem",
              borderRadius: "0.55rem",
              border: "1px solid rgba(239,68,68,0.25)",
              background: "rgba(239,68,68,0.07)",
              color: "#f87171",
              fontSize: "0.72rem",
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.35rem"
            }}
          >
            ↩ Sign out
          </button>
        </div>
      )}
    </aside>
  );
};
