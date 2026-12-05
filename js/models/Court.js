// js/models/Court.js
// Đọc/ghi danh sách sân trong localStorage.

import { COURT_STATUS, STORAGE_KEYS } from '../config.js';
import { readJSON, uid, writeJSON } from '../utils/storage.js';

const key = STORAGE_KEYS.courts;

export const CourtModel = {
  all: () => readJSON(key, []),
  saveAll: (list) => writeJSON(key, list),

  findById(id) {
    return this.all().find((c) => c.id === id) || null;
  },

  create({ name, type, status = COURT_STATUS.ACTIVE, note = '' }) {
    const court = { id: uid('court'), name: name.trim(), type, status, note: note.trim(), createdAt: new Date().toISOString() };
    this.saveAll([...this.all(), court]);
    return court;
  },

  update(id, patch) {
    let updated = null;
    this.saveAll(
      this.all().map((c) => {
        if (c.id !== id) return c;
        updated = { ...c, ...patch };
        return updated;
      }),
    );
    return updated;
  },

  remove(id) {
    this.saveAll(this.all().filter((c) => c.id !== id));
  },
};
