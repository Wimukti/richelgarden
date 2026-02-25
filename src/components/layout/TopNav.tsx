import { Link } from "react-router-dom";

interface TopNavProps {
  onMenuOpen?: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({ onMenuOpen }) => {
  return (
    <header className="top-nav">
      {/* Hamburger — mobile only */}
      <button
        className="hamburger-btn"
        onClick={onMenuOpen}
        aria-label="Open navigation menu"
      >
        <svg
          width={20}
          height={20}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
        >
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>

      {/* Brand — centred on mobile, left-aligned on desktop */}
      <Link
        to="/dashboard"
        style={{ display: "flex", alignItems: "center", gap: "0.55rem", textDecoration: "none" }}
      >
        <img
          src="/logo.png"
          alt="Richel Garden logo"
          style={{ width: 30, height: 30, borderRadius: "0.75rem", objectFit: "cover" }}
        />
        <div className="top-nav-title">
          <span className="top-nav-title-main">RICHEL GARDEN</span>
          <span className="top-nav-title-sub">Organic Ceylon spices &amp; coffee</span>
        </div>
      </Link>

      {/* Spacer – keeps brand centred on mobile by balancing the hamburger */}
      <div style={{ width: 36 }} className="top-nav-right-spacer" />
    </header>
  );
};
