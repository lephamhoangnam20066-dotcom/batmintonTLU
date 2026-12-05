// js/utils/storage.js
// Lớp mỏng bọc localStorage/sessionStorage. Chỉ các model được phép dùng trực tiếp.

function backend(session) {
  return session ? globalThis.sessionStorage : globalThis.localStorage;
}

export function readJSON(key, fallback = null, { session = false } = {}) {
  try {
    const raw = backend(session).getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeJSON(key, value, { session = false } = {}) {
  backend(session).setItem(key, JSON.stringify(value));
}

export function removeKey(key, { session = false } = {}) {
  backend(session).removeItem(key);
}

/** Tạo id ngắn, đủ duy nhất cho dữ liệu cục bộ. */
export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
