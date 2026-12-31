const API_URL = import.meta.env.VITE_API_URL || "/api";
const SESSION_KEY = "expense-tracker-session";

export function getSession() {
  const saved = localStorage.getItem(SESSION_KEY);
  return saved ? JSON.parse(saved) : null;
}

export function saveSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

async function request(path, options = {}) {
  const session = getSession();
  let response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
        ...options.headers
      },
      ...options
    });
  } catch {
    throw new Error("Could not connect to backend. Make sure the Express server is running on port 5000.");
  }

  const contentType = response.headers.get("content-type") || "";
  const text = await response.text();
  const data = text && contentType.includes("application/json") ? JSON.parse(text) : null;

  if (!response.ok) {
    throw new Error(data?.message || `Backend request failed with status ${response.status}.`);
  }

  if (!data) {
    throw new Error("Backend did not return JSON. Make sure you started the Express server, not only the React app.");
  }

  return data;
}

export function login(payload) {
  return request("/auth/login", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function register(payload) {
  return request("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function fetchTransactions(filters = {}) {
  const params = new URLSearchParams();
  if (filters.search) params.set("search", filters.search);
  if (filters.type && filters.type !== "all") params.set("type", filters.type);
  if (filters.category && filters.category !== "all") params.set("category", filters.category);
  const suffix = params.toString() ? `?${params}` : "";
  return request(`/transactions${suffix}`);
}

export function fetchSummary() {
  return request("/transactions/summary");
}

export function createTransaction(payload) {
  return request("/transactions", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function deleteTransaction(id) {
  return request(`/transactions/${id}`, {
    method: "DELETE"
  });
}
