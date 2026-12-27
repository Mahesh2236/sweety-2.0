const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");

export async function apiRequest(path, { method = "GET", body, token } = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const contentType = res.headers.get("content-type") || "";
  if (res.ok && !contentType.includes("application/json")) {
    throw new Error(
      `API endpoint (${API_BASE || window.location.origin}${path}) did not return JSON. Check that VITE_API_BASE_URL points to your live backend URL.`
    );
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || data.errors?.join(" ") || "Something went wrong.");
    err.status = res.status;
    throw err;
  }
  return data;
}

export const authApi = {
  login: (body) => apiRequest("/api/auth/login", { method: "POST", body }),
  register: (body) => apiRequest("/api/auth/register", { method: "POST", body }),
};

export const readingsApi = {
  list: (token) => apiRequest("/api/readings", { token }),
  create: (token, body) => apiRequest("/api/readings", { method: "POST", body, token }),
  update: (token, id, body) => apiRequest(`/api/readings/${id}`, { method: "PUT", body, token }),
  remove: (token, id) => apiRequest(`/api/readings/${id}`, { method: "DELETE", token }),
};

export const reportsApi = {
  get: (token, type, date) =>
    apiRequest(`/api/reports/${type}${date ? `?date=${encodeURIComponent(date)}` : ""}`, { token }),
};

export const profileApi = {
  get: (token) => apiRequest("/api/profile", { token }),
  update: (token, body) => apiRequest("/api/profile", { method: "PUT", body, token }),
  updatePassword: (token, body) => apiRequest("/api/profile/password", { method: "PUT", body, token }),
};

export const aiApi = {
  summary: (token, period = "weekly", refresh = false) =>
    apiRequest(`/api/ai/summary?period=${encodeURIComponent(period)}${refresh ? "&refresh=1" : ""}`, { token }),
};

export const remindersApi = {
  getPreferences: (token) => apiRequest("/api/reminders/preferences", { token }),
  updatePreferences: (token, body) => apiRequest("/api/reminders/preferences", { method: "PUT", body, token }),
  upcoming: (token) => apiRequest("/api/reminders/upcoming", { token }),
  registerToken: (token, body) => apiRequest("/api/reminders/tokens", { method: "POST", body, token }),
  removeToken: (token, body) => apiRequest("/api/reminders/tokens", { method: "DELETE", body, token }),
  sendTest: (token) => apiRequest("/api/reminders/test", { method: "POST", token }),
};
