import { useCallback, useEffect, useState } from "react";
import { profileApi, readingsApi } from "./services/api.js";
import { getThresholds } from "./utils/glucose.js";
import Layout from "./components/Layout.jsx";
import AuthPage from "./pages/AuthPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import MyReadingsPage from "./pages/MyReadingsPage.jsx";
import MonthlyReportsPage from "./pages/MonthlyReportsPage.jsx";
import CalendarPage from "./pages/CalendarPage.jsx";
import ProfileSettingsPage from "./pages/ProfileSettingsPage.jsx";
import { IconAlert, IconX } from "./components/Icons.jsx";

const SECTION_IDS = ["dashboard", "readings", "monthly", "calendar"];

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("sweety-user") || "null");
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem("sweety-token") || "");
  const [activeSection, setActiveSection] = useState("dashboard");
  const [profileOpen, setProfileOpen] = useState(false);
  const [readings, setReadings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [globalError, setGlobalError] = useState("");

  const persistSession = (newToken, newUser) => {
    localStorage.setItem("sweety-token", newToken);
    localStorage.setItem("sweety-user", JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  };

  const handleLogout = useCallback(() => {
    localStorage.removeItem("sweety-token");
    localStorage.removeItem("sweety-user");
    setToken("");
    setUser(null);
    setReadings([]);
    setGlobalError("");
    setProfileOpen(false);
    setActiveSection("dashboard");
    window.scrollTo({ top: 0 });
  }, []);

  const refreshData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setGlobalError("");
    try {
      const [fetchedReadings, fetchedProfile] = await Promise.all([
        readingsApi.list(token),
        profileApi.get(token).catch(() => null),
      ]);
      setReadings(Array.isArray(fetchedReadings) ? fetchedReadings : []);
      if (fetchedProfile) {
        localStorage.setItem("sweety-user", JSON.stringify(fetchedProfile));
        setUser(fetchedProfile);
      }
    } catch (err) {
      if (err.status === 401) {
        handleLogout();
      } else {
        setGlobalError(err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [token, handleLogout]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  useEffect(() => {
    if (!profileOpen) return;
    const onKey = (e) => { if (e.key === "Escape") setProfileOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [profileOpen]);

  // Smooth scroll-spy: highlight sidebar item matching visible section while scrolling.
  useEffect(() => {
    if (!user || !token) return;
    const handleScroll = () => {
      const scrollPos = window.scrollY + 140;
      let current = SECTION_IDS[0];
      for (const id of SECTION_IDS) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= scrollPos) current = id;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24) {
        current = SECTION_IDS[SECTION_IDS.length - 1];
      }
      setActiveSection(current);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [user, token]);

  const scrollToSection = useCallback((id) => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const handleAuth = ({ token: nextToken, user: nextUser }) => {
    persistSession(nextToken, nextUser);
    setActiveSection("dashboard");
    window.scrollTo({ top: 0 });
  };

  const handleSaveReading = async ({ id, date, slot, value }) => {
    const body = { date, slot, value };
    if (id) await readingsApi.update(token, id, body);
    else await readingsApi.create(token, body);
    const updated = await readingsApi.list(token);
    setReadings(Array.isArray(updated) ? updated : []);
  };

  const handleDeleteReading = async (id) => {
    if (!confirm("Delete this glucose reading?")) return;
    await readingsApi.remove(token, id);
    const updated = await readingsApi.list(token);
    setReadings(Array.isArray(updated) ? updated : []);
  };

  const handleUpdateProfile = async (payload) => {
    const res = await profileApi.update(token, payload);
    persistSession(res.token || token, res.user);
  };

  const handleUpdatePassword = async (payload) => {
    await profileApi.updatePassword(token, payload);
  };

  if (!user || !token) {
    return <AuthPage onAuth={handleAuth} />;
  }

  const unit = user.unit || "mg/dl";
  const thresholds = getThresholds(user);

  return (
    <Layout
      activePage={activeSection}
      onNavigate={scrollToSection}
      onOpenProfile={() => setProfileOpen(true)}
      user={user}
      onLogout={handleLogout}
    >
      {globalError && (
        <div className="inline-alert alert-error global-alert" role="alert">
          <IconAlert size={18} />
          <span>{globalError}</span>
          <button type="button" className="alert-dismiss" onClick={() => setGlobalError("")} aria-label="Dismiss error">
            <IconX size={16} />
          </button>
        </div>
      )}

      <div className="onepage-stack">
        <section id="dashboard" className="scroll-section">
          <DashboardPage
            user={user}
            token={token}
            readings={readings}
            unit={unit}
            thresholds={thresholds}
            onSaveReading={handleSaveReading}
            onDeleteReading={handleDeleteReading}
            onNavigate={scrollToSection}
          />
        </section>

        <section id="readings" className="scroll-section">
          <MyReadingsPage
            readings={readings}
            unit={unit}
            thresholds={thresholds}
            loading={loading}
          />
        </section>

        <section id="monthly" className="scroll-section">
          <MonthlyReportsPage
            user={user}
            readings={readings}
            unit={unit}
            thresholds={thresholds}
            loading={loading}
          />
        </section>

        <section id="calendar" className="scroll-section">
          <CalendarPage
            readings={readings}
            unit={unit}
            thresholds={thresholds}
          />
        </section>
      </div>

      {/* Top-right Profile & Settings Slide-over Drawer */}
      {profileOpen && (
        <div
          className="modal-backdrop profile-drawer-backdrop no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Profile and Settings"
          onClick={() => setProfileOpen(false)}
        >
          <div className="profile-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Profile &amp; Settings</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setProfileOpen(false)}
                aria-label="Close Profile and Settings"
              >
                <IconX size={20} />
              </button>
            </div>
            <ProfileSettingsPage
              user={user}
              onUpdateProfile={handleUpdateProfile}
              onUpdatePassword={handleUpdatePassword}
              onLogout={handleLogout}
            />
          </div>
        </div>
      )}
    </Layout>
  );
}
