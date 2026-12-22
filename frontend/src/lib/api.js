export const API_BASE = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");

export async function apiFetchJson(url, options) {
  const res = await fetch(API_BASE + url.replace(/^\/+/, ""), options);
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Permintaan gagal (${res.status})`);
    err.status = res.status;
    err.fields = data?.fields || null;
    throw err;
  }
  return data;
}

export function fieldErrorText(err) {
  if (!err) return "Terjadi kesalahan.";
  if (err.fields && typeof err.fields === "object") {
    const values = Object.values(err.fields).filter(Boolean);
    if (values.length) return values.join("; ");
  }
  return err.message || "Terjadi kesalahan.";
}

export function toDateInputValue(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}
