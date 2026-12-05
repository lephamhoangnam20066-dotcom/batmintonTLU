// js/models/PriceRule.js
// Đọc/ghi bảng giá (theo loại sân và khung giờ) trong localStorage.

import { STORAGE_KEYS } from '../config.js';
import { readJSON, uid, writeJSON } from '../utils/storage.js';

const key = STORAGE_KEYS.priceRules;

export const PriceRuleModel = {
  all: () => readJSON(key, []),
  saveAll: (list) => writeJSON(key, list),

  findById(id) {
    return this.all().find((r) => r.id === id) || null;
  },

  create({ courtType, startHour, endHour, price, label = '' }) {
    const rule = { id: uid('pr'), courtType, startHour, endHour, price, label };
    this.saveAll([...this.all(), rule]);
    return rule;
  },

  update(id, patch) {
    let updated = null;
    this.saveAll(
      this.all().map((r) => {
        if (r.id !== id) return r;
        updated = { ...r, ...patch };
        return updated;
      }),
    );
    return updated;
  },

  remove(id) {
    this.saveAll(this.all().filter((r) => r.id !== id));
  },
};
