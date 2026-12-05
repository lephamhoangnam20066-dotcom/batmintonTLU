// js/controllers/dashboardController.js
// Thống kê: doanh thu theo ngày/tháng, tỷ lệ lấp đầy từng sân, khung giờ đông nhất (biểu đồ canvas tự vẽ).

import { BookingModel } from '../models/Booking.js';
import { CourtModel } from '../models/Court.js';
import { resetDemoData } from '../models/Database.js';
import {
  bookingsByHour, busiestHours, occupancyByCourt, revenueByDay, revenueByMonth, summarize,
} from '../services/statsService.js';
import { addDays, monthOf, toDateStr } from '../utils/date.js';
import { formatMoney, formatPercent } from '../utils/format.js';
import { renderCharts, renderKpis } from '../views/dashboardView.js';
import { confirmDialog } from '../views/modalView.js';
import { toast } from '../views/toastView.js';
import { getRoot, onBookingsChanged, setFlash } from './context.js';

export function init() {
  const rangeSelect = document.getElementById('range');

  function render() {
    const rangeDays = Number(rangeSelect.value) || 14;
    const bookings = BookingModel.all();
    const courts = CourtModel.all();
    const today = toDateStr(new Date());
    const from = addDays(today, -(rangeDays - 1));

    const stats = summarize(bookings, courts, today, rangeDays);
    renderKpis(document.getElementById('kpis'), [
      { label: 'Doanh thu hôm nay', value: formatMoney(stats.revenueToday), sub: 'Đã thu − đã hoàn, tính theo ngày chơi' },
      { label: 'Doanh thu tháng này', value: formatMoney(stats.revenueMonth), sub: `Tháng ${today.slice(5, 7)}/${today.slice(0, 4)}` },
      { label: 'Đơn đặt hôm nay', value: String(stats.bookingsToday), sub: 'Không tính đơn đã hủy' },
      { label: 'Lấp đầy trung bình', value: formatPercent(stats.averageOccupancy, 1), sub: `${rangeDays} ngày gần nhất · tỷ lệ hủy ${formatPercent(stats.cancellationRate, 0)}` },
    ]);

    const daily = revenueByDay(bookings, from, today);
    const monthly = revenueByMonth(bookings, monthOf(today), 6);
    const occupancy = occupancyByCourt(bookings, courts, from, today);
    const hours = bookingsByHour(bookings, from, today);
    renderCharts({
      rangeDays,
      daily: { labels: daily.map((d) => `${d.date.slice(8)}/${d.date.slice(5, 7)}`), values: daily.map((d) => d.revenue) },
      monthly: { labels: monthly.map((m) => `${m.month.slice(5)}/${m.month.slice(0, 4)}`), values: monthly.map((m) => m.revenue) },
      occupancy: { labels: occupancy.map((o) => o.courtName), values: occupancy.map((o) => o.rate) },
      hours: { labels: hours.map((h) => `${h.hour}h`), values: hours.map((h) => h.count) },
      busiest: busiestHours(bookings, from, today, 3),
    });
  }

  rangeSelect.addEventListener('change', render);
  onBookingsChanged(render);

  document.getElementById('reset-demo').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Đặt lại dữ liệu mẫu?',
      message: 'Toàn bộ sân, bảng giá, đơn đặt và tài khoản bạn đã tạo sẽ bị xóa và thay bằng dữ liệu mẫu ban đầu. Bạn sẽ được đăng xuất.',
      confirmText: 'Đặt lại dữ liệu',
      cancelText: 'Hủy bỏ',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await resetDemoData();
      setFlash('Đã đặt lại dữ liệu mẫu. Vui lòng đăng nhập lại.', 'success');
      window.location.assign(`${getRoot()}login.html`);
    } catch (error) {
      console.error(error);
      toast.error('Không thể đặt lại dữ liệu.');
    }
  });

  render();
}
