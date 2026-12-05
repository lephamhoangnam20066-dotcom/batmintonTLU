// js/models/Booking.js
// Đọc/ghi đơn đặt sân trong localStorage.

import { STORAGE_KEYS } from '../config.js';
import { readJSON, writeJSON } from '../utils/storage.js';

const key = STORAGE_KEYS.bookings;

export const BookingModel = {
  all: () => readJSON(key, []),
  saveAll: (list) => writeJSON(key, list),

  findById(id) {
    return this.all().find((b) => b.id === id) || null;
  },

  listByUser(userId) {
    return this.all().filter((b) => b.userId === userId);
  },

  /** Thêm mới hoặc thay thế đơn có cùng id. */
  save(booking) {
    const list = this.all();
    const index = list.findIndex((b) => b.id === booking.id);
    if (index >= 0) list[index] = booking;
    else list.push(booking);
    this.saveAll(list);
    return booking;
  },
};
