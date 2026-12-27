import { useState } from "react";
import {
  IconCalendar,
  IconDashboard,
  IconLogout,
  IconMenu,
  IconReadings,
  IconReports,
  IconX,
} from "./Icons.jsx";

export const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", shortLabel: "Home", icon: IconDashboard },
  { id: "readings", label: "My Readings", shortLabel: "Readings", icon: IconReadings },
  { id: "monthly", label: "Monthly Overview", shortLabel: "Monthly", icon: IconReports },
  { id: "calendar", label: "Calendar", shortLabel: "Calendar", icon: IconCalendar },
];

export default function Layout({ activePage, onNavigate, onOpenProfile, user, onLogout, children }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleNav = (id) => {
    onNavigate(id);
    setDrawerOpen(false);
  };

  const initial = (user?.name || "?").trim().charAt(0).toUpperCase();
  const currentTitle = NAV_ITEMS.find((n) => n.id === activePage)?.label || "Dashboard";

  return (
    <div className="app-shell">
      {/* Desktop Sidebar & Mobile Slide-over Drawer */}
      <aside className={`sidebar ${drawerOpen ? "sidebar-open" : ""}`} aria-label="Primary navigation">
        <div className="sidebar-brand">
          <div className="logo-drop small" aria-hidden="true" />
          <div>
            <strong>Sweety</strong>
            <span>Glucose Tracker</span>
          </div>
          <button
            type="button"
            className="icon-btn drawer-close"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close menu"
          >
            <IconX size={20} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`nav-item ${activePage === id ? "nav-active" : ""}`}
              onClick={() => handleNav(id)}
              aria-current={activePage === id ? "page" : undefined}
            >
              <Icon size={19} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button type="button" className="nav-item logout-item" onClick={onLogout}>
            <IconLogout size={18} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {drawerOpen && <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />}

      <div className="app-main">
        {/* Desktop Top-Right Profile Bar */}
        <div className="desktop-topbar no-print">
          <button
            type="button"
            className="profile-trigger"
            onClick={onOpenProfile}
            title="Profile & Settings"
            aria-label="Open Profile and Settings"
          >
            <span className="profile-trigger-name">{user?.name}</span>
            <span className="avatar">{initial}</span>
          </button>
        </div>

        {/* Mobile Header */}
        <header className="mobile-header no-print">
          <button type="button" className="icon-btn" onClick={() => setDrawerOpen(true)} aria-label="Open menu">
            <IconMenu size={22} />
          </button>
          <div className="mobile-brand">
            <div className="logo-drop xs" aria-hidden="true" />
            <strong>{currentTitle}</strong>
          </div>
          <button type="button" className="avatar-btn" onClick={onOpenProfile} aria-label="Profile & Settings">
            {initial}
          </button>
        </header>

        <div className="page-container">{children}</div>
      </div>

      {/* Mobile Bottom Navigation (4 main sections) */}
      <nav className="bottom-nav bottom-nav-4 no-print" aria-label="Mobile navigation">
        {NAV_ITEMS.map(({ id, shortLabel, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`bottom-nav-item ${activePage === id ? "active" : ""}`}
            onClick={() => handleNav(id)}
            aria-current={activePage === id ? "page" : undefined}
          >
            <Icon size={20} />
            <span>{shortLabel}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
