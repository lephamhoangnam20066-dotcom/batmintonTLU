// js/controllers/context.js
// Tiện ích dùng chung cho các controller: nạp dữ liệu, sự kiện "đơn thay đổi", thông báo chờ qua trang.

import { BookingModel } from '../models/Booking.js';
import { CourtModel } from '../models/Court.js';
import { PriceRuleModel } from '../models/PriceRule.js';
import { readJSON, removeKey, writeJSON } from '../utils/storage.js';

export const BOOKINGS_CHANGED = 'btl:bookings-changed';
const FLASH_KEY = 'btl_flash';

/** Dữ liệu đầu vào cho các service: sân, bảng giá, đơn và thời điểm hiện tại. */
export function loadContext(now = new Date()) {
  return { courts: CourtModel.all(), rules: PriceRuleModel.all(), bookings: BookingModel.all(), now };
}

export const emitBookingsChanged = () => document.dispatchEvent(new CustomEvent(BOOKINGS_CHANGED));
export const onBookingsChanged = (handler) => document.addEventListener(BOOKINGS_CHANGED, handler);

export const getRoot = () => document.body.dataset.root || '';

/** Lưu thông báo để hiển thị sau khi chuyển trang (ví dụ sau khi đăng xuất). */
export function setFlash(message, type = 'success') {
  writeJSON(FLASH_KEY, { message, type }, { session: true });
}

export function consumeFlash() {
  const flash = readJSON(FLASH_KEY, null, { session: true });
  if (flash) removeKey(FLASH_KEY, { session: true });
  return flash;
}
