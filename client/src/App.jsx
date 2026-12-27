import { useEffect, useRef, useState } from "react";

const SLOTS = ["Morning fasting", "After breakfast", "After lunch", "After dinner"];
const today = () => new Date().toISOString().slice(0, 10);

async function api(path, { method = "GET", body, token } = {}) {
  const res = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.errors?.join(" ") || "Something went wrong.");
  return data;
}

/* Floating CSS-only 3D scene behind every screen: glossy orbs, morphing
   blobs and a perspective grid floor. Purely decorative. */
function Scene() {
  return (
    <div className="scene" aria-hidden="true">
      <div className="blob blob-1" />
      <div className="blob blob-2" />
      <div className="orb orb-1" />
      <div className="orb orb-2" />
      <div className="orb orb-3" />
      <div className="orb orb-4" />
      <div className="grid-floor" />
    </div>
  );
}

/* Subtle pointer-driven 3D tilt for glass cards (disabled for touch /
   reduced-motion users via CSS). */
function useTilt() {
  const ref = useRef(null);
  const onMouseMove = (e) => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--ry", `${(x * 7).toFixed(2)}deg`);
    el.style.setProperty("--rx", `${(-y * 7).toFixed(2)}deg`);
  };
  const onMouseLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };
  return { ref, onMouseMove, onMouseLeave };
}

/* Animated count-up for the report stat cards. */
function CountUp({ value, decimals = 0 }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (value == null) return;
    const target = Number(value);
    const start = performance.now();
    const duration = 750;
    let frame;
    const tick = (now) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(target * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown.toFixed(decimals)}</>;
}

const valueClass = (v) => (v < 70 ? "value-low" : v > 180 ? "value-high" : "value-ok");

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem("sweety-user") || "null"));
  const [token, setToken] = useState(localStorage.getItem("sweety-token") || "");
  const [mode, setMode] = useState("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [readings, setReadings] = useState([]);
  const [form, setForm] = useState({ date: today(), slot: SLOTS[0], value: "" });
  const [editing, setEditing] = useState(null);
  const [reportType, setReportType] = useState("daily");
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const authTilt = useTilt();
  const addTilt = useTilt();
  const reportTilt = useTilt();
  const listTilt = useTilt();

  const load = async () => {
    if (!token) return;
    try {
      setReadings(await api("/api/readings", { token }));
      setReport(await api(`/api/reports/${reportType}`, { token }));
    } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, [token, reportType]);

  const submitAuth = async (e) => {
    e.preventDefault(); setError("");
    try {
      const data = await api(`/api/auth/${mode}`, { method: "POST", body: authForm });
      localStorage.setItem("sweety-token", data.token);
      localStorage.setItem("sweety-user", JSON.stringify(data.user));
      setToken(data.token); setUser(data.user);
    } catch (err) { setError(err.message); }
  };

  const logout = () => {
    localStorage.removeItem("sweety-token"); localStorage.removeItem("sweety-user");
    setToken(""); setUser(null); setReadings([]); setReport(null);
  };

  const submitReading = async (e) => {
    e.preventDefault(); setError("");
    const body = { ...form, value: form.value === "" ? "" : Number(form.value) };
    try {
      if (editing) await api(`/api/readings/${editing}`, { method: "PUT", body, token });
      else await api("/api/readings", { method: "POST", body, token });
      setEditing(null); setForm({ date: today(), slot: SLOTS[0], value: "" });
      load();
    } catch (err) { setError(err.message); }
  };

  const remove = async (id) => {
    if (!confirm("Delete this reading?")) return;
    try { await api(`/api/readings/${id}`, { method: "DELETE", token }); load(); }
    catch (err) { setError(err.message); }
  };

  if (!user) return (
    <>
      <Scene />
      <main className="auth-wrap">
        <section className="card narrow tilt" {...authTilt}>
          <div className="logo-drop" aria-hidden="true" />
          <h1>Sweety</h1>
          <p className="tagline">Blood Glucose Tracker</p>
          {error && <p className="error">{error}</p>}
          <form onSubmit={submitAuth}>
            {mode === "register" && (
              <label className="field"><span>Name</span>
                <input placeholder="Your name" value={authForm.name} required
                  onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} />
              </label>)}
            <label className="field"><span>Email</span>
              <input placeholder="you@example.com" type="email" value={authForm.email} required
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} />
            </label>
            <label className="field"><span>Password</span>
              <input placeholder="Password" type="password" value={authForm.password} required
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} />
            </label>
            <button>{mode === "login" ? "Login" : "Create account"}</button>
          </form>
          <p className="sub">
            {mode === "login" ? "New here? " : "Already registered? "}
            <a href="#" onClick={(e) => { e.preventDefault(); setMode(mode === "login" ? "register" : "login"); }}>
              {mode === "login" ? "Create account" : "Login"}</a>
          </p>
          <span className="demo-pill">Demo: demo@sweety.local / demo1234 (after seed)</span>
        </section>
      </main>
    </>
  );

  const stats = report?.stats;
  return (
    <>
      <Scene />
      <main>
        <header className="topbar">
          <div className="brand">
            <div className="logo-drop small" aria-hidden="true" />
            <div>
              <h1>Sweety</h1>
              <small>Blood Glucose Tracker</small>
            </div>
          </div>
          <span className="user-chip">
            <span className="avatar">{(user.name || "?").trim().charAt(0).toUpperCase()}</span>
            Hi {user.name}
          </span>
          <button className="ghost" onClick={logout}>Logout</button>
        </header>
        {error && <p className="error">{error}</p>}

        <section className="card tilt" {...addTilt}>
          <h2>{editing ? "Edit reading" : "Add reading"}</h2>
          <form className="row" onSubmit={submitReading}>
            <label className="field"><span>Date</span>
              <input type="date" max={today()} value={form.date} required
                onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </label>
            <label className="field"><span>Slot</span>
              <select value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value })}>
                {SLOTS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label className="field"><span>Glucose mg/dl</span>
              <input type="number" placeholder="40–600" value={form.value} required
                onChange={(e) => setForm({ ...form, value: e.target.value })} />
            </label>
            <button className="add-btn">{editing ? "Save" : "Add"}</button>
            {editing && (
              <button type="button" className="ghost add-btn"
                onClick={() => { setEditing(null); setForm({ date: today(), slot: SLOTS[0], value: "" }); }}>
                Cancel
              </button>
            )}
          </form>
        </section>

        <section className="card tilt" {...reportTilt}>
          <h2>Reports</h2>
          <div className="row tabs">
            {[["daily", "Daily"], ["month-to-date", "Month to date"], ["previous-month", "Previous month"]].map(([t, label]) => (
              <button key={t} className={`tab ${reportType === t ? "active" : ""}`}
                onClick={() => setReportType(t)}>{label}</button>
            ))}
          </div>
          {stats?.empty ? (
            <div className="empty-state">
              <div className="logo-drop" aria-hidden="true" />
              <p className="sub">No readings in this period yet.</p>
            </div>
          ) : stats && (
            <div className="stats">
              <div className="stat stat-count"><b><CountUp value={stats.count} /></b><span>Readings</span></div>
              <div className="stat stat-high"><b><CountUp value={stats.highest} /></b><span>Highest</span></div>
              <div className="stat stat-low"><b><CountUp value={stats.lowest} /></b><span>Lowest</span></div>
              <div className="stat stat-avg"><b><CountUp value={stats.average} decimals={1} /></b><span>Average mg/dl</span></div>
            </div>
          )}
          {reportType === "daily" && report?.readings?.length > 0 && (
            <div className="slot-list">
              {report.readings.map((r) => (
                <span key={r.id} className="slot-chip">{r.slot}: <b>{r.value} mg/dl</b></span>
              ))}
            </div>
          )}
        </section>

        <section className="card tilt" {...listTilt}>
          <h2>My readings</h2>
          {!readings.length ? (
            <div className="empty-state">
              <div className="logo-drop" aria-hidden="true" />
              <p className="sub">No readings yet. Add your first one above.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Date</th><th>Slot</th><th>Value</th><th></th></tr></thead>
                <tbody>{readings.map((r) => (
                  <tr key={r.id}>
                    <td>{r.date}</td>
                    <td>{r.slot}</td>
                    <td><span className={`value-pill ${valueClass(r.value)}`}>{r.value} mg/dl</span></td>
                    <td className="actions">
                      <button className="small ghost"
                        onClick={() => { setEditing(r.id); setForm({ date: r.date, slot: r.slot, value: r.value }); }}>
                        Edit
                      </button>{" "}
                      <button className="small danger" onClick={() => remove(r.id)}>Delete</button>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </>
  );
}
