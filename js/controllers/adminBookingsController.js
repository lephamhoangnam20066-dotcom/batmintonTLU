// js/controllers/adminBookingsController.js
// Quản lý đơn đặt: xem theo ngày, tìm theo mã đơn/SĐT, xác nhận thanh toán, check-in, hoàn thành, hủy.

import { BOOKING_STATUS as S, BOOKING_STATUS_LABELS } from '../config.js';
import { BookingModel } from '../models/Booking.js';
import {
  canCheckIn, checkIn, completeBooking, confirmPayment, countByStatus, filterBookings, sortBookingsAsc, sortBookingsDesc,
} from '../services/bookingService.js';
import { netRevenue } from '../services/statsService.js';
import { toDateStr } from '../utils/date.js';
import { formatMoney } from '../utils/format.js';
import {
  bindBookingFilters, bindRowActions, initBookingFilters, readBookingFilters, renderBookingSummary, renderBookingTable,
  setBookingFilterDate,
} from '../views/adminView.js';
import { confirmDialog } from '../views/modalView.js';
import { toast } from '../views/toastView.js';
import { cancelFlow, showBookingDetail } from './bookingController.js';
import { emitBookingsChanged, onBookingsChanged } from './context.js';

export function init({ user }) {
  const tableHost = document.getElementById('booking-table');
  const summaryHost = document.getElementById('booking-summary');
  const hint = document.getElementById('filter-hint');

  initBookingFilters({
    date: toDateStr(new Date()),
    statusOptions: [{ value: '', label: 'Tất cả trạng thái' }, ...Object.values(S).map((s) => ({ value: s, label: BOOKING_STATUS_LABELS[s] }))],
  });

  function render() {
    const now = new Date();
    const filters = readBookingFilters();
    const searching = filters.query.trim().length > 0;
    // Có từ khóa → tìm trên mọi ngày; không thì xem theo ngày đã chọn.
    // Ngày gõ sai định dạng → chưa lọc theo ngày (đã báo lỗi tại ô nhập).
    const matched = filterBookings(BookingModel.all(), {
      date: searching ? '' : filters.date,
      status: filters.status,
      query: filters.query,
    });
    const rows = searching ? sortBookingsDesc(matched) : sortBookingsAsc(matched);
    hint.textContent = searching
      ? `Đang tìm “${filters.query.trim()}” trong tất cả các ngày (bỏ qua bộ lọc ngày).`
      : 'Hiển thị đơn theo ngày đã chọn. Nhập mã đơn hoặc số điện thoại để tìm trên mọi ngày.';

    renderBookingSummary(summaryHost, {
      total: rows.length,
      revenue: rows.reduce((sum, b) => sum + netRevenue(b), 0),
      byStatus: countByStatus(rows),
    });

    renderBookingTable(
      tableHost,
      rows.map((booking) => {
        const check = booking.status === S.CONFIRMED ? canCheckIn(booking, now) : { ok: false };
        return {
          booking,
          canConfirm: booking.status === S.PENDING || (booking.status === S.CONFIRMED && (booking.paidAmount || 0) < booking.amount),
          canCheckIn: check.ok,
          checkInHint: booking.status === S.CONFIRMED && !check.ok ? check.message : '',
          canComplete: booking.status === S.CHECKED_IN,
          canCancel: booking.status === S.PENDING || booking.status === S.CONFIRMED,
        };
      }),
      { message: searching ? 'Không tìm thấy đơn khớp từ khóa.' : 'Ngày này chưa có đơn nào hoặc không có đơn đúng trạng thái đã chọn.' },
    );
  }

  bindBookingFilters((resetToday) => {
    if (resetToday) {
      setBookingFilterDate(toDateStr(new Date()));
      document.getElementById('f-query').value = '';
    }
    render();
  });

  bindRowActions(tableHost, async (action, id) => {
    const booking = BookingModel.findById(id);
    if (!booking) return;
    const now = new Date();

    if (action === 'detail') {
      showBookingDetail(id, { user, byAdmin: true });
    } else if (action === 'confirm') {
      const ok = await confirmDialog({
        title: 'Xác nhận đã nhận thanh toán?',
        message: `Xác nhận đã nhận ${formatMoney(booking.amount)} cho đơn ${booking.code} (${booking.customerName}).`,
        confirmText: 'Đã nhận tiền',
        cancelText: 'Quay lại',
      });
      if (!ok) return;
      const result = confirmPayment(BookingModel.findById(id), new Date());
      if (!result.ok) return toast.error(result.message);
      BookingModel.save(result.booking);
      emitBookingsChanged();
      toast.success(`Đã xác nhận thanh toán cho đơn ${booking.code}.`);
    } else if (action === 'checkin') {
      const result = checkIn(booking, now);
      if (!result.ok) return toast.error(result.message);
      BookingModel.save(result.booking);
      emitBookingsChanged();
      toast.success(`Đã check-in đơn ${booking.code}.`);
    } else if (action === 'complete') {
      const result = completeBooking(booking, now);
      if (!result.ok) return toast.error(result.message);
      BookingModel.save(result.booking);
      emitBookingsChanged();
      toast.success(`Đơn ${booking.code} đã hoàn thành.`);
    } else if (action === 'cancel') {
      await cancelFlow(id, { byAdmin: true });
    }
  });

  onBookingsChanged(render);
  setInterval(render, 30 * 1000);
  render();
}
