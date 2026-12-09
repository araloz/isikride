import { apiFetch, toQuery } from "./client.js";

// Yönetici uçları — sadece role = "admin" (backend: routes/admin.js, tracking /live)

export async function getStats() {
  const data = await apiFetch("/admin/stats");
  return { stats: data.stats, timeoutWorker: data.timeoutWorker };
}

// status: "open" | "resolved" | "dismissed" | "all"
export async function listFlags(status = "open") {
  const data = await apiFetch(`/admin/flags${toQuery({ status })}`);
  return data.flags;
}

// action: "resolve" | "dismiss"
export async function closeFlag(id, action, note = "") {
  const body = note.trim() ? { note: note.trim() } : {};
  return apiFetch(`/admin/flags/${encodeURIComponent(id)}/${action}`, { method: "POST", body });
}

// filter: "all" | "students" | "admins" | "suspended" | "flagged" | "new"
export async function listUsers(search = "", filter = "all") {
  const data = await apiFetch(`/admin/users${toQuery({ search, filter })}`);
  return data.users;
}

// status: "upcoming" | "in_progress" | "done" | "cancelled"
export async function listRides(status = "upcoming") {
  const data = await apiFetch(`/admin/rides${toQuery({ status })}`);
  return data.rides;
}

// Sürücünün yanıtını bekleyen koltuk istekleri
export async function listPendingBookings() {
  const data = await apiFetch("/admin/bookings");
  return data.bookings;
}

export async function suspendUser(id, reason) {
  return apiFetch(`/admin/users/${encodeURIComponent(id)}/suspend`, {
    method: "POST",
    body: { reason }
  });
}

export async function unsuspendUser(id) {
  return apiFetch(`/admin/users/${encodeURIComponent(id)}/unsuspend`, { method: "POST" });
}

export async function listAuditLogs(action = "", limit = 50) {
  const data = await apiFetch(`/admin/audit-logs${toQuery({ action, limit })}`);
  return data.logs;
}

export async function listLiveRides() {
  const data = await apiFetch("/tracking/live");
  return data.rides;
}
