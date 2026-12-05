// js/controllers/lifecycleController.js
// Chạy các quy tắc tự động theo thời gian (tự hủy đơn quá hạn thanh toán, "Vắng mặt", "Hoàn thành")
// khi mở trang, định kỳ, khi quay lại tab và khi dữ liệu đổi ở tab khác.

import { BOOKING_STATUS as S, CONFIG, STORAGE_KEYS } from '../config.js';
import { BookingModel } from '../models/Booking.js';
import { applyAutoTransitions } from '../services/bookingService.js';
import { toast } from '../views/toastView.js';
import { emitBookingsChanged } from './context.js';

/**
 * Áp dụng quy tắc vòng đời cho toàn bộ đơn. Trả về danh sách thay đổi.
 * @param {Date} now
 * @param {object|null} user  người đang đăng nhập — chỉ báo toast cho đơn của họ
 */
export function runLifecycle(now = new Date(), user = null) {
  const { bookings, changes } = applyAutoTransitions(BookingModel.all(), now);
  if (changes.length === 0) return changes;
  BookingModel.saveAll(bookings);
  emitBookingsChanged();
  if (user) {
    for (const change of changes) {
      if (change.booking.userId !== user.id) continue;
      if (change.to === S.CANCELLED) {
        toast.warning(`Đơn ${change.id} đã tự hủy vì quá ${CONFIG.paymentTimeoutMinutes} phút chưa thanh toán.`);
      } else if (change.to === S.NO_SHOW) {
        toast.info(`Đơn ${change.id} chuyển sang “Vắng mặt” do không check-in trong ${CONFIG.noShowGraceMinutes} phút đầu giờ.`);
      }
    }
  }
  return changes;
}

/** Bật cập nhật định kỳ. `getUser` trả về người dùng hiện tại. */
export function startLifecycle(getUser) {
  const run = () => runLifecycle(new Date(), getUser());
  setInterval(run, CONFIG.lifecycleTickSeconds * 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) run();
  });
  // Tab khác thay đổi đơn → làm mới giao diện ở tab này.
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEYS.bookings || event.key === STORAGE_KEYS.courts || event.key === STORAGE_KEYS.priceRules) {
      emitBookingsChanged();
    }
  });
}
