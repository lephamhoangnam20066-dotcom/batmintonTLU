// js/utils/seed.js
// Sinh dữ liệu mẫu cho lần chạy đầu tiên: 6 sân, bảng giá, ~30 đơn trong 2 tuần gần nhất
// (+ vài đơn sắp tới) và các tài khoản demo. Hàm thuần: nhận `now` và mật khẩu đã băm,
// dùng bộ sinh số ngẫu nhiên có hạt giống cố định nên kết quả lặp lại được.

import {
  BOOKING_STATUS as S,
  COURT_STATUS,
  COURT_TYPE,
  DEFAULT_PRICE_RULES,
  DEMO_ACCOUNTS,
  PAYMENT_METHOD as PM,
  ROLE,
} from '../config.js';
import { findConflicts, generateBookingCode } from '../services/bookingService.js';
import { getRefundRate } from '../services/cancellationService.js';
import { calculateTotal } from '../services/pricingService.js';
import { MS_PER_HOUR, MS_PER_MINUTE, addDays, slotDate, toDateStr } from './date.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HOUR_POOL = [5, 6, 6, 7, 8, 9, 10, 15, 16, 17, 17, 18, 18, 18, 19, 19, 19, 20, 20, 20, 21, 21, 22];
const DURATION_POOL = [1, 1, 2, 2, 2, 3];

/**
 * @param {{now?:Date, passwordHashes:{admin:string, customer:string}}} options
 * @returns {{users:object[], courts:object[], priceRules:object[], bookings:object[]}}
 */
export function createSeedData({ now = new Date(), passwordHashes }) {
  const rand = mulberry32(20261205);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const created = new Date(now.getTime() - 30 * 24 * MS_PER_HOUR).toISOString();

  const user = (id, fullName, email, phone, role, passwordHash) => ({
    id, fullName, email, phone, role, passwordHash, createdAt: created,
  });
  const users = [
    user('u_admin', 'Quản trị viên', DEMO_ACCOUNTS.admin.email, '0901234567', ROLE.ADMIN, passwordHashes.admin),
    user('u_demo', 'Khách Demo', DEMO_ACCOUNTS.customer.email, '0912345678', ROLE.CUSTOMER, passwordHashes.customer),
    user('u_an', 'Nguyễn Văn An', 'an.nguyen@example.com', '0983111222', ROLE.CUSTOMER, passwordHashes.customer),
    user('u_binh', 'Trần Thị Bình', 'binh.tran@example.com', '0974222333', ROLE.CUSTOMER, passwordHashes.customer),
    user('u_cuong', 'Lê Hoàng Cường', 'cuong.le@example.com', '0965333444', ROLE.CUSTOMER, passwordHashes.customer),
    user('u_duc', 'Phạm Minh Đức', 'duc.pham@example.com', '0356444555', ROLE.CUSTOMER, passwordHashes.customer),
  ];
  const customers = users.filter((u) => u.role === ROLE.CUSTOMER);

  const court = (n, name, type, note) => ({
    id: `court_${n}`, name, type, status: COURT_STATUS.ACTIVE, note, createdAt: created,
  });
  const courts = [
    court(1, 'Sân 1', COURT_TYPE.STANDARD, 'Sân thường · sàn PVC'),
    court(2, 'Sân 2', COURT_TYPE.STANDARD, 'Sân thường · sàn PVC'),
    court(3, 'Sân 3', COURT_TYPE.STANDARD, 'Sân thường · sàn PVC'),
    court(4, 'Sân 4', COURT_TYPE.STANDARD, 'Sân thường · sàn PVC'),
    court(5, 'Sân VIP 1', COURT_TYPE.VIP, 'Sân VIP · điều hòa, đèn chống chói'),
    court(6, 'Sân VIP 2', COURT_TYPE.VIP, 'Sân VIP · điều hòa, đèn chống chói'),
  ];
  const priceRules = DEFAULT_PRICE_RULES.map((r) => ({ ...r }));

  const today = toDateStr(now);
  const bookings = [];

  /**
   * @param {{day:number, court:number, hour:number, hours:number, user:object, method:string, force?:string}} spec
   * force: 'completed' | 'cancelled' | 'no_show' để ép trạng thái cho đơn đã qua giờ.
   */
  function add(spec) {
    const target = courts[spec.court];
    const date = addDays(today, spec.day);
    const endHour = spec.hour + spec.hours;
    const req = { courtId: target.id, date, startHour: spec.hour, endHour };
    if (findConflicts(bookings, req).length > 0) return false;

    const amount = calculateTotal({ courtType: target.type, date, startHour: spec.hour, endHour }, priceRules).total;
    const start = slotDate(date, spec.hour);
    const end = slotDate(date, endHour);
    const createdAtMs = Math.min(start.getTime() - (12 + Math.floor(rand() * 84)) * MS_PER_HOUR, now.getTime() - 5 * MS_PER_MINUTE);
    const createdAt = new Date(createdAtMs);
    const code = generateBookingCode(createdAt, bookings.map((b) => b.code));
    const transfer = spec.method === PM.TRANSFER;
    const iso = (d) => d.toISOString();

    const booking = {
      id: code, code,
      userId: spec.user.id, customerName: spec.user.fullName, customerPhone: spec.user.phone, customerEmail: spec.user.email,
      courtId: target.id, courtName: target.name, courtType: target.type,
      date, startHour: spec.hour, endHour,
      amount, paidAmount: 0, refundAmount: 0,
      paymentMethod: spec.method,
      status: S.CONFIRMED,
      createdAt: iso(createdAt), expiresAt: null,
      confirmedAt: iso(new Date(createdAtMs + 2 * MS_PER_MINUTE)),
      paidAt: transfer ? iso(new Date(createdAtMs + 2 * MS_PER_MINUTE)) : null,
      checkedInAt: null, completedAt: null, cancelledAt: null, cancelReason: null, cancelledBy: null,
    };
    if (transfer) booking.paidAmount = amount;

    if (start > now) {
      // Đơn sắp tới: giữ nguyên "Đã xác nhận".
    } else if (end > now) {
      booking.status = S.CHECKED_IN; // đang chơi
      booking.checkedInAt = iso(new Date(start.getTime() - 5 * MS_PER_MINUTE));
      booking.paidAmount = amount;
      booking.paidAt = booking.paidAt || booking.checkedInAt;
    } else {
      const roll = spec.force ? { completed: 0.1, cancelled: 0.85, no_show: 0.97 }[spec.force] : rand();
      if (roll < 0.8) {
        booking.status = S.COMPLETED;
        booking.checkedInAt = iso(new Date(start.getTime() - 5 * MS_PER_MINUTE));
        booking.completedAt = iso(end);
        booking.paidAmount = amount;
        booking.paidAt = booking.paidAt || booking.checkedInAt;
      } else if (roll < 0.92) {
        let hoursBefore = 3 + Math.floor(rand() * 40);
        if (getRefundRate(hoursBefore) === null) hoursBefore = 3;
        const cancelledAtMs = Math.max(createdAtMs + MS_PER_MINUTE, start.getTime() - hoursBefore * MS_PER_HOUR);
        const rate = getRefundRate((start.getTime() - cancelledAtMs) / MS_PER_HOUR) ?? 0;
        booking.status = S.CANCELLED;
        booking.cancelledAt = iso(new Date(cancelledAtMs));
        booking.cancelledBy = 'customer';
        booking.cancelReason = 'Khách hàng hủy';
        booking.refundAmount = Math.round(booking.paidAmount * rate);
      } else {
        booking.status = S.NO_SHOW;
      }
    }
    bookings.push(booking);
    return true;
  }

  const demo = users[1];
  // Đơn của tài khoản demo (để trang "Lịch sử" có dữ liệu ngay).
  add({ day: -12, court: 0, hour: 18, hours: 2, user: demo, method: PM.TRANSFER, force: 'completed' });
  add({ day: -9, court: 4, hour: 19, hours: 1, user: demo, method: PM.TRANSFER, force: 'completed' });
  add({ day: -6, court: 1, hour: 17, hours: 2, user: demo, method: PM.CASH, force: 'completed' });
  add({ day: -4, court: 2, hour: 20, hours: 1, user: demo, method: PM.TRANSFER, force: 'cancelled' });
  add({ day: -2, court: 0, hour: 6, hours: 1, user: demo, method: PM.CASH, force: 'no_show' });
  add({ day: 1, court: 1, hour: 18, hours: 2, user: demo, method: PM.TRANSFER });
  add({ day: 3, court: 5, hour: 19, hours: 2, user: demo, method: PM.CASH });

  // ~25 đơn ngẫu nhiên trong 14 ngày gần nhất (kể cả hôm nay) → tổng ~30 đơn.
  let pastCount = 5;
  for (let attempt = 0; attempt < 600 && pastCount < 30; attempt++) {
    const ok = add({
      day: -13 + Math.floor(rand() * 14),
      court: Math.floor(rand() * courts.length),
      hour: pick(HOUR_POOL),
      hours: pick(DURATION_POOL),
      user: pick(customers),
      method: rand() < 0.6 ? PM.TRANSFER : PM.CASH,
    });
    if (ok) pastCount++;
  }
  // Vài đơn sắp tới của khách khác.
  let upcoming = 0;
  for (let attempt = 0; attempt < 200 && upcoming < 3; attempt++) {
    const ok = add({
      day: 1 + Math.floor(rand() * 4),
      court: Math.floor(rand() * courts.length),
      hour: pick(HOUR_POOL),
      hours: pick(DURATION_POOL),
      user: pick(customers.filter((u) => u.id !== 'u_demo')),
      method: rand() < 0.6 ? PM.TRANSFER : PM.CASH,
    });
    if (ok) upcoming++;
  }

  bookings.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return { users, courts, priceRules, bookings };
}
