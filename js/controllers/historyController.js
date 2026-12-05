// js/controllers/historyController.js
// Trang "Lịch sử đặt sân" của khách hàng: lọc theo trạng thái, xem chi tiết, thanh toán, hủy đơn.

import { BOOKING_STATUS as S, BOOKING_STATUS_LABELS, CONFIG, PAYMENT_METHOD as PM } from '../config.js';
import { BookingModel } from '../models/Booking.js';
import { bookingStart, countByStatus, sortBookingsDesc } from '../services/bookingService.js';
import { addMinutes, pad } from '../utils/date.js';
import { formatDateTime, formatMoney } from '../utils/format.js';
import { bindBookingActions, renderBookingList, renderHistoryFilters } from '../views/bookingView.js';
import { cancelFlow, openPayment, showBookingDetail } from './bookingController.js';
import { onBookingsChanged } from './context.js';

const ORDER = [S.PENDING, S.CONFIRMED, S.CHECKED_IN, S.COMPLETED, S.CANCELLED, S.NO_SHOW];

function noteFor(booking) {
  if (booking.status === S.PENDING) {
    const deadline = addMinutes(new Date(booking.createdAt), CONFIG.paymentTimeoutMinutes);
    return `Cần thanh toán trước ${pad(deadline.getHours())}:${pad(deadline.getMinutes())} để giữ chỗ.`;
  }
  if (booking.status === S.CONFIRMED) {
    const lastCancel = new Date(bookingStart(booking).getTime() - CONFIG.refund.partialRefundHours * 3600 * 1000);
    if (lastCancel > new Date()) return `Có thể hủy đến ${formatDateTime(lastCancel)}.`;
    return 'Đã quá hạn hủy đơn (dưới 2 giờ trước giờ chơi).';
  }
  if (booking.status === S.CANCELLED && booking.refundAmount) return `Đã hoàn ${formatMoney(booking.refundAmount)}.`;
  return '';
}

export function init({ user }) {
  const filtersHost = document.getElementById('status-filters');
  const listHost = document.getElementById('booking-list');
  let active = 'all';

  function render() {
    const all = sortBookingsDesc(BookingModel.listByUser(user.id));
    const counts = countByStatus(all);
    renderHistoryFilters(filtersHost, {
      active,
      options: [
        { value: 'all', label: 'Tất cả', count: all.length },
        ...ORDER.map((status) => ({ value: status, label: BOOKING_STATUS_LABELS[status], count: counts[status] || 0 })),
      ],
    });
    const shown = active === 'all' ? all : all.filter((b) => b.status === active);
    renderBookingList(
      listHost,
      shown.map((booking) => ({
        booking,
        canPay: booking.status === S.PENDING && booking.paymentMethod === PM.TRANSFER,
        canCancel: booking.status === S.PENDING || booking.status === S.CONFIRMED,
        note: noteFor(booking),
      })),
      active === 'all'
        ? { emptyTitle: 'Bạn chưa có đơn đặt sân nào', emptyText: 'Chọn khung giờ trống trên lịch sân để đặt ngay.', emptyHref: 'index.html#lich-san' }
        : { emptyTitle: `Không có đơn “${BOOKING_STATUS_LABELS[active]}”`, emptyText: 'Thử chọn trạng thái khác hoặc xem tất cả đơn.' },
    );
  }

  filtersHost.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-filter]');
    if (!chip) return;
    active = chip.dataset.filter;
    render();
    filtersHost.querySelector(`[data-filter="${active}"]`)?.focus();
  });

  bindBookingActions(listHost, (action, id) => {
    if (action === 'detail') showBookingDetail(id, { user });
    else if (action === 'pay') openPayment(id, user);
    else if (action === 'cancel') cancelFlow(id);
  });

  onBookingsChanged(render);
  setInterval(render, 60 * 1000); // cập nhật ghi chú "có thể hủy đến…" theo thời gian
  render();
}
