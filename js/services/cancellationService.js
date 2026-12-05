// js/services/cancellationService.js
// Chính sách hủy sân & hoàn tiền. Hàm thuần.
//   ≥ 24 giờ trước giờ chơi        → hoàn 100%
//   ≥ 2 giờ và < 24 giờ            → hoàn 50%
//   < 2 giờ                        → không cho hủy
// Số tiền hoàn tính trên SỐ TIỀN KHÁCH ĐÃ THANH TOÁN (paidAmount): đơn "trả tiền tại sân" chưa thu
// thì không có khoản nào để hoàn (hủy miễn phí).

import { BOOKING_STATUS as S, BOOKING_STATUS_LABELS, CONFIG } from '../config.js';
import { hoursBetween } from '../utils/date.js';
import { formatMoney } from '../utils/format.js';
import { bookingStart } from './bookingService.js';

const CANCELLABLE = [S.PENDING, S.CONFIRMED];

/** Tỷ lệ hoàn theo số giờ còn lại; null = không được hủy. */
export function getRefundRate(hoursBefore, cfg = CONFIG) {
  const { fullRefundHours, partialRefundHours, partialRefundRate } = cfg.refund;
  if (hoursBefore >= fullRefundHours) return 1;
  if (hoursBefore >= partialRefundHours) return partialRefundRate;
  return null;
}

/**
 * Đánh giá việc hủy đơn tại thời điểm `now` (chưa thay đổi gì).
 * @param {object} booking
 * @param {Date} now
 * @param {{byAdmin?: boolean}} options  Quản trị viên hủy → luôn được, hoàn 100% số đã thu.
 */
export function evaluateCancellation(booking, now, { byAdmin = false } = {}, cfg = CONFIG) {
  const paidAmount = booking.paidAmount || 0;
  const hoursBefore = hoursBetween(now, bookingStart(booking));

  if (!CANCELLABLE.includes(booking.status)) {
    return {
      allowed: false,
      code: 'INVALID_STATUS',
      reason: `Đơn đang ở trạng thái "${BOOKING_STATUS_LABELS[booking.status]}" nên không thể hủy.`,
      hoursBefore,
      paidAmount,
      refundRate: 0,
      refundAmount: 0,
    };
  }

  if (byAdmin) {
    return { allowed: true, hoursBefore, paidAmount, refundRate: 1, refundAmount: paidAmount, reason: null };
  }

  const refundRate = getRefundRate(hoursBefore, cfg);
  if (refundRate === null) {
    return {
      allowed: false,
      code: 'TOO_LATE',
      reason: `Chỉ được hủy khi còn ít nhất ${cfg.refund.partialRefundHours} giờ trước giờ chơi.`,
      hoursBefore,
      paidAmount,
      refundRate: 0,
      refundAmount: 0,
    };
  }
  return {
    allowed: true,
    hoursBefore,
    paidAmount,
    refundRate,
    refundAmount: Math.round(paidAmount * refundRate),
    reason: null,
  };
}

/** Câu mô tả chính sách áp dụng cho đơn (hiển thị trong hộp xác nhận hủy). */
export function describeRefund(evaluation) {
  if (!evaluation.allowed) return evaluation.reason;
  const percent = Math.round(evaluation.refundRate * 100);
  if (evaluation.paidAmount === 0) {
    return `Bạn chưa thanh toán đơn này nên không phát sinh khoản hoàn (hủy miễn phí, tỷ lệ hoàn ${percent}%).`;
  }
  return `Tỷ lệ hoàn ${percent}% trên ${formatMoney(evaluation.paidAmount)} đã thanh toán.`;
}

/**
 * Thực hiện hủy đơn (trả về bản ghi mới, không sửa bản gốc).
 * @returns {{ok:true, booking:object, evaluation:object}|{ok:false, message:string, evaluation:object}}
 */
export function cancelBooking(booking, now, { byAdmin = false, reason = null } = {}, cfg = CONFIG) {
  const evaluation = evaluateCancellation(booking, now, { byAdmin }, cfg);
  if (!evaluation.allowed) return { ok: false, code: evaluation.code, message: evaluation.reason, evaluation };
  return {
    ok: true,
    evaluation,
    booking: {
      ...booking,
      status: S.CANCELLED,
      cancelledAt: now.toISOString(),
      cancelledBy: byAdmin ? 'admin' : 'customer',
      cancelReason: reason || (byAdmin ? 'Quản trị viên hủy' : 'Khách hàng hủy'),
      refundAmount: evaluation.refundAmount,
      expiresAt: null,
    },
  };
}
