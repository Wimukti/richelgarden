import { useAuth } from "../state/AuthContext";

const LoginPage: React.FC = () => {
  const { signInWithGoogle, authError } = useAuth();

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1rem",
        background:
          "radial-gradient(ellipse at 20% 20%, rgba(34,197,94,0.12) 0%, transparent 50%), " +
          "radial-gradient(ellipse at 80% 80%, rgba(56,189,248,0.08) 0%, transparent 50%), " +
          "#020617",
        position: "relative",
        overflow: "hidden"
      }}
    >
      {/* Decorative blobs */}
      <div
        style={{
          position: "absolute",
          top: "-10%",
          left: "-5%",
          width: "45vw",
          height: "45vw",
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(34,197,94,0.07) 0%, transparent 70%)",
          pointerEvents: "none"
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: "-15%",
          right: "-8%",
          width: "55vw",
          height: "55vw",
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(56,189,248,0.06) 0%, transparent 70%)",
          pointerEvents: "none"
        }}
      />

      {/* Card */}
      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: 400,
          borderRadius: "1.75rem",
          overflow: "hidden",
          background:
            "linear-gradient(145deg, rgba(15,23,42,0.96) 0%, rgba(2,6,23,0.99) 100%)",
          border: "1px solid rgba(34,197,94,0.2)",
          boxShadow:
            "0 0 0 1px rgba(34,197,94,0.06), 0 32px 80px rgba(0,0,0,0.7), 0 0 60px rgba(34,197,94,0.06)"
        }}
      >
        {/* Hero image */}
        <div style={{ position: "relative", height: 200, overflow: "hidden" }}>
          <img
            src="/cover.png"
            alt="Richel Garden"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              display: "block",
              filter: "brightness(0.82) saturate(1.1)"
            }}
          />
          {/* Gradient fade into card */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(to bottom, rgba(2,6,23,0) 40%, rgba(2,6,23,0.98) 100%)"
            }}
          />
          {/* Logo badge overlapping */}
          <div
            style={{
              position: "absolute",
              bottom: -28,
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 2
            }}
          >
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: "1.1rem",
                border: "2px solid rgba(34,197,94,0.5)",
                boxShadow: "0 0 24px rgba(34,197,94,0.4), 0 8px 24px rgba(0,0,0,0.5)",
                overflow: "hidden"
              }}
            >
              <img
                src="/logo.png"
                alt="Logo"
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            </div>
          </div>
        </div>

        {/* Body */}
        <div style={{ padding: "2.5rem 1.5rem 1.75rem", textAlign: "center" }}>
          {/* Brand */}
          <div
            style={{
              fontSize: "0.65rem",
              letterSpacing: "0.22em",
              textTransform: "uppercase",
              color: "rgba(74,222,128,0.75)",
              marginBottom: "0.3rem",
              fontWeight: 600
            }}
          >
            Richel Garden Spices
          </div>
          <div
            style={{
              fontSize: "1.55rem",
              fontWeight: 800,
              letterSpacing: "0.03em",
              background: "linear-gradient(135deg,#e5e7eb 0%,#9ca3af 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent"
            }}
          >
            Inventory &amp; POS
          </div>
          <div
            style={{
              fontSize: "0.75rem",
              color: "#6b7280",
              marginTop: "0.35rem",
              lineHeight: 1.55
            }}
          >
            Richel Garden · McFlare · Zestora
          </div>

          {/* Brand divider */}
          <div
            style={{
              margin: "1.25rem auto",
              height: "1px",
              maxWidth: 200,
              background:
                "linear-gradient(90deg, transparent, rgba(34,197,94,0.4), transparent)"
            }}
          />

          {/* Feature pills */}
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              gap: "0.5rem",
              flexWrap: "wrap",
              marginBottom: "1.4rem"
            }}
          >
            {["Stock tracking", "Invoices", "Sales"].map((f) => (
              <span
                key={f}
                style={{
                  fontSize: "0.65rem",
                  padding: "0.2rem 0.6rem",
                  borderRadius: "999px",
                  border: "1px solid rgba(55,65,81,0.7)",
                  color: "#9ca3af",
                  background: "rgba(15,23,42,0.6)"
                }}
              >
                {f}
              </span>
            ))}
          </div>

          {/* Error */}
          {authError && (
            <div
              style={{
                marginBottom: "1rem",
                padding: "0.65rem 0.85rem",
                borderRadius: "0.75rem",
                background: "rgba(239,68,68,0.1)",
                border: "1px solid rgba(239,68,68,0.3)",
                color: "#fca5a5",
                fontSize: "0.76rem",
                textAlign: "left",
                lineHeight: 1.5
              }}
            >
              <strong>🚫 Access denied</strong>
              <br />
              {authError}
            </div>
          )}

          {/* Sign-in button */}
          <button
            onClick={signInWithGoogle}
            style={{
              width: "100%",
              padding: "0.75rem 1rem",
              borderRadius: "0.85rem",
              border: "none",
              background: "linear-gradient(135deg,#22c55e,#4ade80,#a3e635)",
              color: "#022c22",
              fontWeight: 700,
              fontSize: "0.9rem",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.6rem",
              boxShadow: "0 8px 28px rgba(34,197,94,0.4)",
              transition: "opacity 0.15s, transform 0.12s",
              letterSpacing: "0.01em"
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLButtonElement).style.opacity = "0.92";
              (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-1px)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLButtonElement).style.opacity = "1";
              (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)";
            }}
          >
            {/* Google G icon */}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#134e4a"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#134e4a"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                fill="#134e4a"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#134e4a"
              />
            </svg>
            Sign in with Google
          </button>

          <div
            style={{
              marginTop: "1rem",
              fontSize: "0.65rem",
              color: "#4b5563",
              lineHeight: 1.6
            }}
          >
            Access restricted to authorised accounts only.
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
