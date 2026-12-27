import { useState } from "react";
import { authApi } from "../services/api.js";
import { IconAlert, IconEye, IconEyeOff } from "../components/Icons.jsx";

export default function AuthPage({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const email = form.email.trim();
      const password = form.password.trim();
      const name = form.name.trim();
      const data = mode === "login"
        ? await authApi.login({ email, password })
        : await authApi.register({ name, email, password });
      onAuth(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-wrap">
      <section className="auth-card">
        <div className="logo-drop" aria-hidden="true" />
        <h1>Sweety</h1>
        <p className="auth-tagline">Personal Blood Glucose Tracker</p>

        {error && (
          <div className="inline-alert alert-error auth-alert" role="alert">
            <IconAlert size={18} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          {mode === "register" && (
            <label className="field">
              <span>Name</span>
              <input
                placeholder="Your full name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
          )}
          <label className="field">
            <span>Email</span>
            <input
              placeholder="you@example.com"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Password</span>
            <div className="password-wrap">
              <input
                placeholder="Password"
                type={showPassword ? "text" : "password"}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <button
                type="button"
                className="eye-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                title={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <IconEyeOff size={19} /> : <IconEye size={19} />}
              </button>
            </div>
          </label>
          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>

        <p className="auth-switch">
          {mode === "login" ? "New to Sweety? " : "Already have an account? "}
          <button
            type="button"
            className="link-btn inline"
            onClick={() => {
              setError("");
              setShowPassword(false);
              setMode(mode === "login" ? "register" : "login");
            }}
          >
            {mode === "login" ? "Create account" : "Sign in"}
          </button>
        </p>

        <div className="demo-pill">Demo account: demo@sweety.local / demo1234</div>
      </section>
    </main>
  );
}
