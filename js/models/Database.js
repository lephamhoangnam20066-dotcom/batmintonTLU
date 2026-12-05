// js/models/Database.js
// Khởi tạo dữ liệu mẫu ở lần chạy đầu tiên và cho phép đặt lại dữ liệu demo.

import { DEMO_ACCOUNTS, STORAGE_KEYS } from '../config.js';
import { sha256Hex } from '../utils/hash.js';
import { createSeedData } from '../utils/seed.js';
import { removeKey, writeJSON } from '../utils/storage.js';
import { BookingModel } from './Booking.js';
import { CourtModel } from './Court.js';
import { PriceRuleModel } from './PriceRule.js';
import { UserModel } from './User.js';

async function writeSeed(now) {
  // Mật khẩu được băm SHA-256 trước khi lưu — không lưu mật khẩu gốc.
  const passwordHashes = {
    admin: await sha256Hex(DEMO_ACCOUNTS.admin.password),
    customer: await sha256Hex(DEMO_ACCOUNTS.customer.password),
  };
  const data = createSeedData({ now, passwordHashes });
  UserModel.saveAll(data.users);
  CourtModel.saveAll(data.courts);
  PriceRuleModel.saveAll(data.priceRules);
  BookingModel.saveAll(data.bookings);
  writeJSON(STORAGE_KEYS.seeded, { at: now.toISOString() });
}

/** Tạo dữ liệu mẫu nếu đây là lần chạy đầu (hoặc dữ liệu đã bị xóa). @returns {Promise<boolean>} true nếu vừa tạo */
export async function ensureSeeded(now = new Date()) {
  const seeded = localStorage.getItem(STORAGE_KEYS.seeded) !== null;
  if (seeded && UserModel.all().length > 0 && CourtModel.all().length > 0) return false;
  await writeSeed(now);
  return true;
}

/** Xóa toàn bộ dữ liệu và tạo lại dữ liệu mẫu (đăng xuất luôn phiên hiện tại). */
export async function resetDemoData(now = new Date()) {
  UserModel.clearSession();
  removeKey(STORAGE_KEYS.seeded);
  await writeSeed(now);
}
