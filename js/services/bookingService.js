// js/services/bookingService.js
// Logic đặt sân: kiểm tra trùng, giới hạn, chọn khung trên lưới, vòng đời đơn.
// Hàm thuần: mọi mốc thời gian được truyền vào qua tham số `now`.

import {
  BOOKING_STATUS as S,
  CONFIG,
  COURT_STATUS,
  PAYMENT_METHOD,
  SLOT_STATE,
  BOOKING_STATUS_LABELS,
} from '../config.js';
import { addMinutes, diffDays, isValidDateStr, minutesBetween, pad, slotDate, toDateStr } from '../utils/date.js';
import { formatTimeRange } from '../utils/format.js';
import { calculateTotal } from './pricingService.js';

/** Mã lỗi để controller/test phân biệt các trường hợp từ chối. */
export const ERR = Object.freeze({
  COURT_NOT_FOUND: 'COURT_NOT_FOUND',
  COURT_MAINTENANCE: 'COURT_MAINTENANCE',
  INVALID_DATE: 'INVALID_DATE',
  INVALID_RANGE: 'INVALID_RANGE',
  OUT_OF_HOURS: 'OUT_OF_HOURS',
  TOO_MANY_SLOTS: 'TOO_MANY_SLOTS',
  PAST_SLOT: 'PAST_SLOT',
  TOO_FAR: 'TOO_FAR',
  CONFLICT: 'CONFLICT',
  NO_PRICE: 'NO_PRICE',
  INVALID_PAYMENT: 'INVALID_PAYMENT',
  INVALID_STATUS: 'INVALID_STATUS',
  PAYMENT_EXPIRED: 'PAYMENT_EXPIRED',
  CHECKIN_TOO_EARLY: 'CHECKIN_TOO_EARLY',
  CHECKIN_TOO_LATE: 'CHECKIN_TOO_LATE',
});

const fail = (code, message, extra = {}) => ({ ok: false, code, message, errors: [{ code, message }], ...extra });

// ── Tiện ích về đơn ──────────────────────────────────────────────────────────
/** Đơn còn giữ chỗ = mọi đơn có trạng thái khác "Đã hủy". */
export const isBlocking = (booking) => booking.status !== S.CANCELLED;
export const bookingStart = (booking) => slotDate(booking.date, booking.startHour);
export const bookingEnd = (booking) => slotDate(booking.date, booking.endHour);
export const bookingSlotCount = (booking) => booking.endHour - booking.startHour;

/** Danh sách các đơn trùng sân + trùng khung giờ với yêu cầu (bỏ qua đơn `ignoreId`). */
export function findConflicts(bookings, { courtId, date, startHour, endHour }, ignoreId = null) {
  return bookings.filter(
    (b) =>
      isBlocking(b) &&
      b.id !== ignoreId &&
      b.courtId === courtId &&
      b.date === date &&
      b.startHour < endHour &&
      startHour < b.endHour,
  );
}

/** Mã đơn dạng BTL-YYYYMMDD-XXXX; XXXX tăng dần trong ngày tạo đơn. */
export function generateBookingCode(now, existingCodes = []) {
  const prefix = `BTL-${toDateStr(now).replaceAll('-', '')}-`;
  let max = 0;
  for (const code of existingCodes) {
    if (typeof code === 'string' && code.startsWith(prefix)) {
      const seq = Number(code.slice(prefix.length));
      if (Number.isInteger(seq) && seq > max) max = seq;
    }
  }
  if (max >= 9999) throw new Error('Đã hết mã đơn trong ngày.');
  return `${prefix}${pad(max + 1, 4)}`;
}

// ── Trạng thái từng ô trên lưới lịch ─────────────────────────────────────────
/**
 * @returns {{ state: 'free'|'booked'|'past'|'maintenance', booking: object|null }}
 */
export function getSlotInfo({ court, date, hour, bookings, now }) {
  if (court.status !== COURT_STATUS.ACTIVE) return { state: SLOT_STATE.MAINTENANCE, booking: null };
  if (slotDate(date, hour) <= now) return { state: SLOT_STATE.PAST, booking: null };
  const hit = bookings.find(
    (b) => isBlocking(b) && b.courtId === court.id && b.date === date && b.startHour <= hour && hour < b.endHour,
  );
  return hit ? { state: SLOT_STATE.BOOKED, booking: hit } : { state: SLOT_STATE.FREE, booking: null };
}

// ── Kiểm tra yêu cầu đặt sân ────────────────────────────────────────────────
/**
 * Kiểm tra toàn bộ quy tắc đặt sân cho các khung [startHour, endHour) của một sân.
 * @param {{courtId:string, date:string, startHour:number, endHour:number}} req
 * @param {{courts:object[], bookings:object[], rules:object[], now:Date}} ctx
 */
export function validateBookingRequest(req, ctx, cfg = CONFIG) {
  const { courts, bookings, rules, now } = ctx;
  const court = courts.find((c) => c.id === req.courtId);
  if (!court) return fail(ERR.COURT_NOT_FOUND, 'Không tìm thấy sân.');
  if (court.status !== COURT_STATUS.ACTIVE) {
    return fail(ERR.COURT_MAINTENANCE, `${court.name} đang bảo trì, không thể đặt.`);
  }

  const { date, startHour, endHour } = req;
  if (!isValidDateStr(date)) return fail(ERR.INVALID_DATE, 'Ngày đặt không hợp lệ.');
  if (!Number.isInteger(startHour) || !Number.isInteger(endHour) || endHour <= startHour) {
    return fail(ERR.INVALID_RANGE, 'Khung giờ không hợp lệ.');
  }
  if (startHour < cfg.openHour || endHour > cfg.closeHour) {
    return fail(ERR.OUT_OF_HOURS, `Sân chỉ mở cửa từ ${formatTimeRange(cfg.openHour, cfg.closeHour)}.`);
  }
  if (endHour - startHour > cfg.maxSlotsPerBooking) {
    return fail(ERR.TOO_MANY_SLOTS, `Mỗi đơn chỉ được đặt tối đa ${cfg.maxSlotsPerBooking} khung giờ liên tiếp.`);
  }

  const daysAhead = diffDays(toDateStr(now), date);
  if (daysAhead < 0 || slotDate(date, startHour) <= now) {
    return fail(ERR.PAST_SLOT, 'Không thể đặt khung giờ đã qua.');
  }
  if (daysAhead > cfg.maxAdvanceDays) {
    return fail(ERR.TOO_FAR, `Chỉ được đặt trước tối đa ${cfg.maxAdvanceDays} ngày.`);
  }

  const conflicts = findConflicts(bookings, { courtId: court.id, date, startHour, endHour });
  if (conflicts.length > 0) {
    return fail(ERR.CONFLICT, `Khung giờ ${formatTimeRange(startHour, endHour)} của ${court.name} đã có người đặt.`, {
      conflicts,
    });
  }

  const pricing = calculateTotal({ courtType: court.type, date, startHour, endHour }, rules, cfg);
  if (pricing.missingHours.length > 0) {
    return fail(ERR.NO_PRICE, 'Khung giờ này chưa có bảng giá. Vui lòng liên hệ quản trị viên.');
  }
  return { ok: true, court, pricing, total: pricing.total, errors: [] };
}

/**
 * Tạo đơn mới (chưa lưu). Chuyển khoản → "Chờ thanh toán"; trả tại sân → "Đã xác nhận".
 * @returns {{ok:true, booking:object}|{ok:false, code:string, message:string}}
 */
export function createBooking(req, ctx, { user, paymentMethod }, cfg = CONFIG) {
  if (!Object.values(PAYMENT_METHOD).includes(paymentMethod)) {
    return fail(ERR.INVALID_PAYMENT, 'Vui lòng chọn phương thức thanh toán.');
  }
  const check = validateBookingRequest(req, ctx, cfg);
  if (!check.ok) return check;

  const { now } = ctx;
  const code = generateBookingCode(now, ctx.bookings.map((b) => b.code));
  const isTransfer = paymentMethod === PAYMENT_METHOD.TRANSFER;
  const nowIso = now.toISOString();
  const { court } = check;

  return {
    ok: true,
    pricing: check.pricing,
    booking: {
      id: code,
      code,
      userId: user.id,
      customerName: user.fullName,
      customerPhone: user.phone,
      customerEmail: user.email,
      courtId: court.id,
      courtName: court.name,
      courtType: court.type,
      date: req.date,
      startHour: req.startHour,
      endHour: req.endHour,
      amount: check.total,
      paidAmount: 0,
      refundAmount: 0,
      paymentMethod,
      status: isTransfer ? S.PENDING : S.CONFIRMED,
      createdAt: nowIso,
      expiresAt: isTransfer ? addMinutes(now, cfg.paymentTimeoutMinutes).toISOString() : null,
      confirmedAt: isTransfer ? null : nowIso,
      paidAt: null,
      checkedInAt: null,
      completedAt: null,
      cancelledAt: null,
      cancelReason: null,
      cancelledBy: null,
    },
  };
}

// ── Chọn khung trên lưới (trạng thái "đang chọn") ────────────────────────────
/**
 * Tính lựa chọn mới sau khi người dùng bấm vào một ô.
 * @param {null|{courtId:string,startHour:number,endHour:number}} prev
 * @param {{courtId:string, hour:number}} click
 * @param {{courts:object[], date:string, bookings:object[], now:Date}} ctx
 * @returns {{selection: object|null, error: {code:string,message:string}|null, conflict: object|null}}
 *   conflict = {courtId, startHour, endHour} khi người dùng chạm vào khung đã đặt (để gợi ý phương án thay thế).
 */
export function computeSelection(prev, click, ctx, cfg = CONFIG) {
  const { courts, date, bookings, now } = ctx;
  const court = courts.find((c) => c.id === click.courtId);
  const keep = (extra = {}) => ({ selection: prev, error: null, conflict: null, ...extra });
  if (!court) return keep({ error: { code: ERR.COURT_NOT_FOUND, message: 'Không tìm thấy sân.' } });

  const info = getSlotInfo({ court, date, hour: click.hour, bookings, now });
  if (info.state === SLOT_STATE.MAINTENANCE) {
    return keep({ error: { code: ERR.COURT_MAINTENANCE, message: `${court.name} đang bảo trì, không thể đặt.` } });
  }
  if (info.state === SLOT_STATE.PAST) {
    return keep({ error: { code: ERR.PAST_SLOT, message: 'Không thể đặt khung giờ đã qua.' } });
  }
  if (info.state === SLOT_STATE.BOOKED) {
    const length = prev && prev.courtId === court.id ? prev.endHour - prev.startHour : 1;
    const startHour = Math.min(click.hour, cfg.closeHour - length);
    return keep({ conflict: { courtId: court.id, startHour, endHour: startHour + length } });
  }

  const single = { courtId: court.id, startHour: click.hour, endHour: click.hour + 1 };
  if (!prev || prev.courtId !== court.id) return { selection: single, error: null, conflict: null };

  // Bấm vào ô nằm trong vùng đã chọn → thu hẹp / bỏ chọn.
  if (click.hour >= prev.startHour && click.hour < prev.endHour) {
    const size = prev.endHour - prev.startHour;
    if (size === 1) return { selection: null, error: null, conflict: null };
    if (click.hour === prev.startHour) return { selection: { ...prev, startHour: prev.startHour + 1 }, error: null, conflict: null };
    if (click.hour === prev.endHour - 1) return { selection: { ...prev, endHour: prev.endHour - 1 }, error: null, conflict: null };
    return { selection: single, error: null, conflict: null };
  }

  // Mở rộng vùng chọn để bao phủ ô vừa bấm.
  const startHour = Math.min(prev.startHour, click.hour);
  const endHour = Math.max(prev.endHour, click.hour + 1);
  if (endHour - startHour > cfg.maxSlotsPerBooking) {
    return keep({
      error: {
        code: ERR.TOO_MANY_SLOTS,
        message: `Mỗi đơn chỉ được đặt tối đa ${cfg.maxSlotsPerBooking} khung giờ liên tiếp.`,
      },
    });
  }
  for (let hour = startHour; hour < endHour; hour++) {
    const slot = getSlotInfo({ court, date, hour, bookings, now });
    if (slot.state === SLOT_STATE.BOOKED) return keep({ conflict: { courtId: court.id, startHour, endHour } });
    if (slot.state !== SLOT_STATE.FREE) {
      return keep({ error: { code: ERR.PAST_SLOT, message: 'Vùng chọn có khung giờ không đặt được.' } });
    }
  }
  return { selection: { courtId: court.id, startHour, endHour }, error: null, conflict: null };
}

// ── Vòng đời đơn ─────────────────────────────────────────────────────────────
/**
 * Áp dụng các quy tắc tự động theo thời gian:
 *  - "Chờ thanh toán" quá {paymentTimeoutMinutes} phút → "Đã hủy"
 *  - "Đã xác nhận" quá {noShowGraceMinutes} phút kể từ giờ bắt đầu mà chưa check-in → "Vắng mặt"
 *  - "Đã check-in" khi hết giờ chơi → "Hoàn thành"
 * @returns {{bookings:object[], changes:{id:string, from:string, to:string, booking:object}[]}}
 */
export function applyAutoTransitions(bookings, now, cfg = CONFIG) {
  const changes = [];
  const nowIso = now.toISOString();
  const next = bookings.map((b) => {
    let updated = null;
    if (b.status === S.PENDING) {
      const waited = minutesBetween(new Date(b.createdAt), now);
      if (waited > cfg.paymentTimeoutMinutes) {
        updated = {
          ...b,
          status: S.CANCELLED,
          cancelledAt: nowIso,
          cancelledBy: 'system',
          cancelReason: `Quá ${cfg.paymentTimeoutMinutes} phút chưa thanh toán`,
          refundAmount: 0,
        };
      }
    } else if (b.status === S.CONFIRMED) {
      if (minutesBetween(bookingStart(b), now) > cfg.noShowGraceMinutes) {
        updated = { ...b, status: S.NO_SHOW };
      }
    } else if (b.status === S.CHECKED_IN) {
      if (now >= bookingEnd(b)) updated = { ...b, status: S.COMPLETED, completedAt: nowIso };
    }
    if (!updated) return b;
    changes.push({ id: b.id, from: b.status, to: updated.status, booking: updated });
    return updated;
  });
  return { bookings: next, changes };
}

/** Khách báo "Tôi đã chuyển khoản" / admin xác nhận thanh toán. */
export function confirmPayment(booking, now, cfg = CONFIG) {
  const nowIso = now.toISOString();
  if (booking.status === S.PENDING) {
    if (minutesBetween(new Date(booking.createdAt), now) > cfg.paymentTimeoutMinutes) {
      return fail(ERR.PAYMENT_EXPIRED, 'Đơn đã quá hạn thanh toán.');
    }
    return {
      ok: true,
      booking: { ...booking, status: S.CONFIRMED, paidAmount: booking.amount, paidAt: nowIso, confirmedAt: nowIso, expiresAt: null },
    };
  }
  // Đơn trả tại sân đã xác nhận nhưng chưa thu tiền → admin ghi nhận đã thu.
  if (booking.status === S.CONFIRMED && (booking.paidAmount || 0) < booking.amount) {
    return { ok: true, booking: { ...booking, paidAmount: booking.amount, paidAt: nowIso } };
  }
  return fail(ERR.INVALID_STATUS, 'Đơn này không cần xác nhận thanh toán.');
}

/** Có thể check-in không? Chỉ đơn "Đã xác nhận", từ đầu ngày chơi đến hết thời gian chờ. */
export function canCheckIn(booking, now, cfg = CONFIG) {
  if (booking.status !== S.CONFIRMED) {
    return fail(ERR.INVALID_STATUS, `Đơn đang ở trạng thái "${BOOKING_STATUS_LABELS[booking.status]}", không thể check-in.`);
  }
  if (now < slotDate(booking.date, 0)) {
    return fail(ERR.CHECKIN_TOO_EARLY, 'Chỉ check-in được từ ngày chơi.');
  }
  if (minutesBetween(bookingStart(booking), now) > cfg.noShowGraceMinutes) {
    return fail(ERR.CHECKIN_TOO_LATE, 'Đã quá thời gian chờ check-in.');
  }
  return { ok: true };
}

/** Check-in. Đơn trả tại sân được ghi nhận đã thu tiền khi khách đến sân. */
export function checkIn(booking, now, cfg = CONFIG) {
  const can = canCheckIn(booking, now, cfg);
  if (!can.ok) return can;
  const nowIso = now.toISOString();
  const unpaid = (booking.paidAmount || 0) < booking.amount;
  return {
    ok: true,
    booking: {
      ...booking,
      status: S.CHECKED_IN,
      checkedInAt: nowIso,
      paidAmount: unpaid ? booking.amount : booking.paidAmount,
      paidAt: unpaid ? nowIso : booking.paidAt,
    },
  };
}

/** Quản trị viên kết thúc ca chơi sớm (đơn đã check-in → hoàn thành). */
export function completeBooking(booking, now) {
  if (booking.status !== S.CHECKED_IN) {
    return fail(ERR.INVALID_STATUS, 'Chỉ đơn đã check-in mới có thể hoàn thành.');
  }
  return { ok: true, booking: { ...booking, status: S.COMPLETED, completedAt: now.toISOString() } };
}

/** Còn bao nhiêu giây để thanh toán (đơn chuyển khoản đang chờ). */
export function secondsUntilPaymentExpires(booking, now, cfg = CONFIG) {
  const deadline = addMinutes(new Date(booking.createdAt), cfg.paymentTimeoutMinutes);
  return Math.max(0, Math.ceil((deadline.getTime() - now.getTime()) / 1000));
}

// ── Truy vấn danh sách ──────────────────────────────────────────────────────
const chronological = (a, b) =>
  a.date.localeCompare(b.date) || a.startHour - b.startHour || a.createdAt.localeCompare(b.createdAt);

/** Mới nhất lên trước. */
export const sortBookingsDesc = (bookings) => [...bookings].sort((a, b) => chronological(b, a));
export const sortBookingsAsc = (bookings) => [...bookings].sort(chronological);

/**
 * Lọc đơn theo ngày / trạng thái / người đặt / từ khóa (mã đơn, SĐT hoặc tên khách).
 * Bỏ trống tiêu chí nào thì không lọc theo tiêu chí đó.
 */
export function filterBookings(bookings, { date, status, userId, query } = {}) {
  const q = (query || '').trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');
  return bookings.filter((b) => {
    if (date && b.date !== date) return false;
    if (status && b.status !== status) return false;
    if (userId && b.userId !== userId) return false;
    if (q) {
      const byCode = b.code.toLowerCase().includes(q);
      const byPhone = qDigits.length > 0 && (b.customerPhone || '').replace(/\D/g, '').includes(qDigits);
      const byName = (b.customerName || '').toLowerCase().includes(q);
      if (!byCode && !byPhone && !byName) return false;
    }
    return true;
  });
}

/** Các đơn của một sân còn hiệu lực trong tương lai (dùng để chặn xóa sân). */
export function findOpenBookingsForCourt(bookings, courtId, now) {
  const open = [S.PENDING, S.CONFIRMED, S.CHECKED_IN];
  return bookings.filter((b) => b.courtId === courtId && open.includes(b.status) && bookingEnd(b) > now);
}

export const countByStatus = (bookings) =>
  bookings.reduce((acc, b) => {
    acc[b.status] = (acc[b.status] || 0) + 1;
    return acc;
  }, {});
