// js/models/User.js
// Đọc/ghi người dùng và phiên đăng nhập trong localStorage. Không chứa logic nghiệp vụ.

import { STORAGE_KEYS } from '../config.js';
import { readJSON, removeKey, uid, writeJSON } from '../utils/storage.js';

const key = STORAGE_KEYS.users;

export const UserModel = {
  all: () => readJSON(key, []),
  saveAll: (list) => writeJSON(key, list),

  findById(id) {
    return this.all().find((u) => u.id === id) || null;
  },

  findByEmail(email) {
    const needle = String(email || '').trim().toLowerCase();
    return this.all().find((u) => u.email.toLowerCase() === needle) || null;
  },

  /** Thêm người dùng mới (passwordHash đã được băm ở controller). */
  create(data) {
    const user = { id: uid('u'), createdAt: new Date().toISOString(), ...data };
    this.saveAll([...this.all(), user]);
    return user;
  },

  update(id, patch) {
    let updated = null;
    this.saveAll(
      this.all().map((u) => {
        if (u.id !== id) return u;
        updated = { ...u, ...patch };
        return updated;
      }),
    );
    return updated;
  },

  /** Bản sao không chứa mật khẩu đã băm — dùng khi đưa dữ liệu ra view. */
  toPublic(user) {
    if (!user) return null;
    const { passwordHash, ...rest } = user; // eslint-disable-line no-unused-vars
    return rest;
  },

  // ── Phiên đăng nhập ──
  setSession(userId) {
    writeJSON(STORAGE_KEYS.session, { userId, at: new Date().toISOString() });
  },
  clearSession() {
    removeKey(STORAGE_KEYS.session);
  },
  getCurrentUser() {
    const session = readJSON(STORAGE_KEYS.session, null);
    return session ? this.findById(session.userId) : null;
  },
};
