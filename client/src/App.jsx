import { useEffect, useState } from "react";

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
    <main className="card narrow">
      <h1>🩸 Sweety</h1><p className="sub">Blood Glucose Tracker</p>
      {error && <p className="error">{error}</p>}
      <form onSubmit={submitAuth}>
        {mode === "register" && (
          <input placeholder="Name" value={authForm.name} required
            onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} />)}
        <input placeholder="Email" type="email" value={authForm.email} required
          onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} />
        <input placeholder="Password" type="password" value={authForm.password} required
          onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} />
        <button>{mode === "login" ? "Login" : "Register"}</button>
      </form>
      <p className="sub">
        {mode === "login" ? "New here? " : "Already registered? "}
        <a href="#" onClick={(e) => { e.preventDefault(); setMode(mode === "login" ? "register" : "login"); }}>
          {mode === "login" ? "Create account" : "Login"}</a>
      </p>
      <p className="sub">Demo: demo@sweety.local / demo1234 (after seed)</p>
    </main>
  );

  const stats = report?.stats;
  return (
    <main>
      <header><h1>🩸 Sweety</h1><span>Hi {user.name}</span><button onClick={logout}>Logout</button></header>
      {error && <p className="error">{error}</p>}

      <section className="card">
        <h2>{editing ? "Edit reading" : "Add reading"}</h2>
        <form className="row" onSubmit={submitReading}>
          <input type="date" max={today()} value={form.date} required
            onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <select value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value })}>
            {SLOTS.map((s) => <option key={s}>{s}</option>)}
          </select>
          <input type="number" placeholder="mg/dl (40–600)" value={form.value} required
            onChange={(e) => setForm({ ...form, value: e.target.value })} />
          <button>{editing ? "Save" : "Add"}</button>
          {editing && <button type="button" onClick={() => setEditing(null)}>Cancel</button>}
        </form>
      </section>

      <section className="card">
        <h2>Reports</h2>
        <div className="row">
          {[["daily", "Daily"], ["month-to-date", "Month to date"], ["previous-month", "Previous month"]].map(([t, label]) => (
            <button key={t} className={reportType === t ? "active" : ""} onClick={() => setReportType(t)}>{label}</button>
          ))}
        </div>
        {stats?.empty ? <p className="sub">No readings in this period yet.</p> : stats && (
          <div className="stats">
            <div><b>{stats.count}</b><span>Readings</span></div>
            <div><b>{stats.highest}</b><span>Highest</span></div>
            <div><b>{stats.lowest}</b><span>Lowest</span></div>
            <div><b>{stats.average?.toFixed(1)}</b><span>Average mg/dl</span></div>
          </div>
        )}
        {reportType === "daily" && report?.readings?.map((r) => (
          <p key={r.id} className="sub">{r.slot}: <b>{r.value} mg/dl</b></p>
        ))}
      </section>

      <section className="card">
        <h2>My readings</h2>
        {!readings.length && <p className="sub">No readings yet. Add your first one above.</p>}
        <table><thead><tr><th>Date</th><th>Slot</th><th>Value</th><th></th></tr></thead>
          <tbody>{readings.map((r) => (
            <tr key={r.id}><td>{r.date}</td><td>{r.slot}</td><td>{r.value} mg/dl</td>
              <td><button onClick={() => { setEditing(r.id); setForm({ date: r.date, slot: r.slot, value: r.value }); }}>Edit</button>{" "}
                  <button onClick={() => remove(r.id)}>Delete</button></td></tr>
          ))}</tbody></table>
      </section>
    </main>
  );
}
