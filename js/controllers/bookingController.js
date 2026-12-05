// js/controllers/bookingController.js
// Luồng đặt sân, thanh toán, hủy đơn và xem chi tiết — dùng chung cho trang chủ, lịch sử và quản trị.

import { BOOKING_STATUS as S, CONFIG, PAYMENT_METHOD as PM } from '../config.js';
import { BookingModel } from '../models/Booking.js';
import {
  ERR, confirmPayment, createBooking, secondsUntilPaymentExpires, validateBookingRequest,
} from '../services/bookingService.js';
import { cancelBooking, describeRefund, evaluateCancellation } from '../services/cancellationService.js';
import { formatMoney } from '../utils/format.js';
import {
  cancelMessageHtml, openCheckoutModal, openDetailModal, openPaymentModal, renderPaymentStep, renderSuccessStep,
} from '../views/bookingView.js';
import { confirmDialog } from '../views/modalView.js';
import { toast } from '../views/toastView.js';
import { emitBookingsChanged, getRoot, loadContext } from './context.js';
import { runLifecycle } from './lifecycleController.js';

const historyHref = () => `${getRoot()}history.html`;

// ── Thanh toán chuyển khoản ──────────────────────────────────────────────────
function paymentHandlers(modalRef, booking, user) {
  const holder = { step: null };
  const handlers = {
    getSecondsLeft: () => secondsUntilPaymentExpires(BookingModel.findById(booking.id) || booking, new Date()),
    onPaid() {
      const current = BookingModel.findById(booking.id);
      if (!current) {
        holder.step.showError('Không tìm thấy đơn.');
        return;
      }
      const result = confirmPayment(current, new Date());
      if (!result.ok) {
        holder.step.showError(result.message);
        return;
      }
      BookingModel.save(result.booking);
      emitBookingsChanged();
      toast.success(`Đã ghi nhận thanh toán. Đơn ${result.booking.code} đã được xác nhận.`);
      renderSuccessStep(modalRef.modal, result.booking, { historyHref: historyHref() });
    },
    onLater() {
      modalRef.modal.close();
      toast.info(`Đơn được giữ chỗ trong ${CONFIG.paymentTimeoutMinutes} phút. Bạn có thể thanh toán ở mục “Lịch sử đặt sân”.`);
    },
    onExpired() {
      // Chờ quá 1 giây rồi chạy quy tắc để đơn được hủy ngay khi vượt mốc.
      setTimeout(() => runLifecycle(new Date(), user), 1200);
    },
  };
  return { handlers, bind: (step) => { holder.step = step; } };
}

/** Mở màn thanh toán cho một đơn đang "Chờ thanh toán" (nút "Thanh toán" ở lịch sử). */
export function openPayment(bookingId, user) {
  const booking = BookingModel.findById(bookingId);
  if (!booking || booking.status !== S.PENDING) {
    toast.warning('Đơn này không còn ở trạng thái chờ thanh toán.');
    return;
  }
  const ref = {};
  const { handlers, bind } = paymentHandlers(ref, booking, user);
  const opened = openPaymentModal(booking, handlers);
  ref.modal = opened.modal;
  bind(opened);
}

// ── Đặt sân ──────────────────────────────────────────────────────────────────
/**
 * Mở hộp xác nhận đặt sân.
 * @param {{user:object, request:{courtId:string,date:string,startHour:number,endHour:number}, onConflict:(req:object)=>void, onBooked?:(b:object)=>void, onDone:()=>void}} params
 */
export function startCheckout({ user, request, onConflict, onBooked, onDone }) {
  const check = validateBookingRequest(request, loadContext());
  if (!check.ok) {
    toast.error(check.message);
    if (check.code === ERR.CONFLICT) onConflict(request);
    else onDone?.();
    return;
  }
  const summary = {
    courtName: check.court.name,
    courtType: check.court.type,
    date: request.date,
    startHour: request.startHour,
    endHour: request.endHour,
    lines: check.pricing.lines,
    total: check.total,
    customerName: user.fullName,
    customerPhone: user.phone,
  };
  const ref = {};
  const view = openCheckoutModal(summary, {
    onClose: () => onDone?.(),
    onConfirm: (paymentMethod) => {
      view.setBusy(true);
      view.showError('');
      // Đọc lại dữ liệu mới nhất ngay lúc xác nhận để tránh trùng lịch với tab/khách khác.
      const result = createBooking(request, loadContext(), { user, paymentMethod });
      if (!result.ok) {
        view.setBusy(false);
        view.showError(result.message);
        if (result.code === ERR.CONFLICT) {
          view.modal.close();
          onConflict(request);
        }
        return;
      }
      BookingModel.save(result.booking);
      onBooked?.(result.booking);
      emitBookingsChanged();
      if (paymentMethod === PM.TRANSFER) {
        ref.modal = view.modal;
        const { handlers, bind } = paymentHandlers(ref, result.booking, user);
        bind(renderPaymentStep(view.modal, result.booking, handlers));
        toast.info(`Đã tạo đơn ${result.booking.code}. Vui lòng thanh toán trong ${CONFIG.paymentTimeoutMinutes} phút.`);
      } else {
        toast.success(`Đặt sân thành công! Mã đơn ${result.booking.code}.`);
        renderSuccessStep(view.modal, result.booking, { historyHref: historyHref() });
      }
    },
  });
}

// ── Hủy đơn ──────────────────────────────────────────────────────────────────
/**
 * Luồng hủy đơn: hiện số tiền được hoàn → xác nhận bằng modal → hủy.
 * @returns {Promise<boolean>} true nếu đã hủy
 */
export async function cancelFlow(bookingId, { byAdmin = false } = {}) {
  const booking = BookingModel.findById(bookingId);
  if (!booking) {
    toast.error('Không tìm thấy đơn.');
    return false;
  }
  const evaluation = evaluateCancellation(booking, new Date(), { byAdmin });
  if (!evaluation.allowed) {
    toast.error(evaluation.reason);
    return false;
  }
  const confirmed = await confirmDialog({
    title: byAdmin ? 'Hủy đơn của khách?' : 'Xác nhận hủy đơn',
    message: cancelMessageHtml(booking, evaluation, byAdmin ? 'Quản trị viên hủy đơn: hoàn 100% số tiền khách đã thanh toán.' : describeRefund(evaluation)),
    messageIsHtml: true,
    confirmText: 'Xác nhận hủy',
    cancelText: 'Giữ đơn',
    tone: 'danger',
  });
  if (!confirmed) return false;

  const fresh = BookingModel.findById(bookingId);
  const result = fresh ? cancelBooking(fresh, new Date(), { byAdmin }) : { ok: false, message: 'Không tìm thấy đơn.' };
  if (!result.ok) {
    toast.error(result.message);
    return false;
  }
  if (result.evaluation.refundAmount !== evaluation.refundAmount) {
    // Trong lúc xem hộp thoại đã qua mốc thời gian đổi mức hoàn → yêu cầu xác nhận lại.
    toast.warning('Mức hoàn tiền vừa thay đổi do đã qua mốc thời gian. Vui lòng xem và xác nhận lại.');
    return cancelFlow(bookingId, { byAdmin });
  }
  BookingModel.save(result.booking);
  emitBookingsChanged();
  const refund = result.booking.refundAmount;
  toast.success(
    refund > 0
      ? `Đã hủy đơn ${booking.code}. Số tiền hoàn lại: ${formatMoney(refund)}.`
      : `Đã hủy đơn ${booking.code}. Không phát sinh khoản hoàn tiền.`,
  );
  return true;
}

// ── Chi tiết ─────────────────────────────────────────────────────────────────
/**
 * @param {string} bookingId
 * @param {{user:object, byAdmin?:boolean}} options
 */
export function showBookingDetail(bookingId, { user, byAdmin = false }) {
  const booking = BookingModel.findById(bookingId);
  if (!booking) {
    toast.error('Không tìm thấy đơn.');
    return;
  }
  const cancellable = booking.status === S.PENDING || booking.status === S.CONFIRMED;
  openDetailModal(booking, {
    showCustomer: byAdmin,
    canPay: !byAdmin && booking.status === S.PENDING && booking.paymentMethod === PM.TRANSFER,
    canCancel: cancellable,
    onPay: (modal) => {
      modal.close();
      openPayment(bookingId, user);
    },
    onCancel: async (modal) => {
      if (await cancelFlow(bookingId, { byAdmin })) modal.close();
    },
  });
}
