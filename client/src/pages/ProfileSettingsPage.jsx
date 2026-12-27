import { useEffect, useState } from "react";
import { formatNumber, MGDL_PER_MMOL } from "../utils/glucose.js";
import { IconAlert, IconCheck, IconEye, IconEyeOff, IconLogout } from "../components/Icons.jsx";

export default function ProfileSettingsPage({ user, onUpdateProfile, onUpdatePassword, onLogout }) {
  const [name, setName] = useState(user?.name || "");
  const [unit, setUnit] = useState(user?.unit || "mg/dl");
  const [lowThreshold, setLowThreshold] = useState(String(user?.low_threshold ?? 70));
  const [highThreshold, setHighThreshold] = useState(String(user?.high_threshold ?? 180));
  const [profileMsg, setProfileMsg] = useState("");
  const [profileErr, setProfileErr] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [showPwForm, setShowPwForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    setName(user?.name || "");
    setUnit(user?.unit || "mg/dl");
    setLowThreshold(String(user?.low_threshold ?? 70));
    setHighThreshold(String(user?.high_threshold ?? 180));
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileMsg("");
    setProfileErr("");
    setSavingProfile(true);
    try {
      await onUpdateProfile({
        name,
        unit,
        low_threshold: Number(lowThreshold),
        high_threshold: Number(highThreshold),
      });
      setProfileMsg("Saved.");
      setTimeout(() => setProfileMsg(""), 2200);
    } catch (err) {
      setProfileErr(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    setPwMsg("");
    setPwErr("");
    setSavingPw(true);
    try {
      await onUpdatePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setPwMsg("Password updated.");
    } catch (err) {
      setPwErr(err.message);
    } finally {
      setSavingPw(false);
    }
  };

  const previewLow = Number(lowThreshold) || 70;
  const previewHigh = Number(highThreshold) || 180;

  return (
    <div className="drawer-settings">
      <form onSubmit={handleSaveProfile} noValidate className="simple-settings-form">
        <div className="profile-head">
          <span className="avatar avatar-lg">{(user?.name || "?").trim().charAt(0).toUpperCase()}</span>
          <div>
            <strong>{user?.name}</strong>
            <p className="card-sub">{user?.email}</p>
          </div>
        </div>

        <label className="field">
          <span>Name</span>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <div className="field">
          <span>Measurement unit</span>
          <div className="seg-toggle">
            <button
              type="button"
              className={`seg-btn ${unit === "mg/dl" ? "active" : ""}`}
              onClick={() => setUnit("mg/dl")}
            >
              mg/dl
            </button>
            <button
              type="button"
              className={`seg-btn ${unit === "mmol/L" ? "active" : ""}`}
              onClick={() => setUnit("mmol/L")}
            >
              mmol/L
            </button>
          </div>
        </div>

        <div className="thresholds-row">
          <label className="field">
            <span>Low (mg/dl)</span>
            <input
              type="number"
              min="40"
              max="150"
              value={lowThreshold}
              onChange={(e) => setLowThreshold(e.target.value)}
            />
            <small className="field-hint">≈ {(previewLow / MGDL_PER_MMOL).toFixed(1)} mmol/L</small>
          </label>

          <label className="field">
            <span>High (mg/dl)</span>
            <input
              type="number"
              min="100"
              max="400"
              value={highThreshold}
              onChange={(e) => setHighThreshold(e.target.value)}
            />
            <small className="field-hint">≈ {(previewHigh / MGDL_PER_MMOL).toFixed(1)} mmol/L</small>
          </label>
        </div>

        <div className="threshold-preview">
          <span className="status-badge badge-low">Low &lt;{formatNumber(previewLow, unit, 0)}</span>
          <span className="status-badge badge-normal">Normal {formatNumber(previewLow, unit, 0)}–{formatNumber(previewHigh, unit, 0)}</span>
          <span className="status-badge badge-high">High &gt;{formatNumber(previewHigh, unit, 0)}</span>
        </div>

        {profileErr && (
          <div className="inline-alert alert-error" role="alert">
            <IconAlert size={17} />
            <span>{profileErr}</span>
          </div>
        )}
        {profileMsg && (
          <div className="inline-alert alert-success" role="status">
            <IconCheck size={17} />
            <span>{profileMsg}</span>
          </div>
        )}

        <button type="submit" className="btn btn-primary btn-block" disabled={savingProfile}>
          {savingProfile ? "Saving…" : "Save preferences"}
        </button>
      </form>

      <div className="drawer-divider" />

      <div className="drawer-section">
        <button
          type="button"
          className="btn btn-outline btn-block"
          onClick={() => setShowPwForm((v) => !v)}
        >
          {showPwForm ? "Hide password form" : "Change password"}
        </button>

        {showPwForm && (
          <form onSubmit={handleSavePassword} noValidate className="simple-settings-form" style={{ marginTop: 12 }}>
            <label className="field">
              <span>Current password</span>
              <div className="password-wrap">
                <input
                  type={showCurrent ? "text" : "password"}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                />
                <button type="button" className="eye-btn" onClick={() => setShowCurrent((v) => !v)} aria-label="Toggle password">
                  {showCurrent ? <IconEyeOff size={18} /> : <IconEye size={18} />}
                </button>
              </div>
            </label>
            <label className="field">
              <span>New password</span>
              <div className="password-wrap">
                <input
                  type={showNew ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 6 characters"
                />
                <button type="button" className="eye-btn" onClick={() => setShowNew((v) => !v)} aria-label="Toggle password">
                  {showNew ? <IconEyeOff size={18} /> : <IconEye size={18} />}
                </button>
              </div>
            </label>
            {pwErr && (
              <div className="inline-alert alert-error" role="alert">
                <IconAlert size={17} />
                <span>{pwErr}</span>
              </div>
            )}
            {pwMsg && (
              <div className="inline-alert alert-success" role="status">
                <IconCheck size={17} />
                <span>{pwMsg}</span>
              </div>
            )}
            <button type="submit" className="btn btn-primary btn-block" disabled={savingPw}>
              {savingPw ? "Updating…" : "Update password"}
            </button>
          </form>
        )}
      </div>

      <button type="button" className="btn btn-danger-outline btn-block" onClick={onLogout}>
        <IconLogout size={16} /> Logout
      </button>
    </div>
  );
}
