// js/services/statsService.js
// Thống kê doanh thu, tỷ lệ lấp đầy, khung giờ đông nhất. Hàm thuần.
//
// Quy ước:
//  - Doanh thu của một đơn = tiền đã thu − tiền đã hoàn (đơn hủy hoàn 50% vẫn giữ lại 50%).
//  - Doanh thu được ghi nhận theo NGÀY CHƠI (date của đơn).
//  - Lấp đầy / giờ đông tính trên mọi đơn còn giữ chỗ (khác "Đã hủy").

import { CONFIG } from '../config.js';
import { addDays, addMonths, dateRange, monthOf } from '../utils/date.js';
import { isBlocking } from './bookingService.js';

export const netRevenue = (booking) => Math.max(0, (booking.paidAmount || 0) - (booking.refundAmount || 0));

/** Doanh thu từng ngày trong khoảng [from, to] (gồm cả ngày không có đơn = 0). */
export function revenueByDay(bookings, from, to) {
  const rows = new Map(dateRange(from, to).map((date) => [date, { date, revenue: 0, bookings: 0 }]));
  for (const b of bookings) {
    const row = rows.get(b.date);
    if (!row) continue;
    row.revenue += netRevenue(b);
    if (isBlocking(b)) row.bookings += 1;
  }
  return [...rows.values()];
}

/** Doanh thu `months` tháng gần nhất kết thúc ở `endMonth` ('YYYY-MM'), thứ tự cũ → mới. */
export function revenueByMonth(bookings, endMonth, months = 6) {
  const list = [];
  for (let i = months - 1; i >= 0; i--) list.push({ month: addMonths(endMonth, -i), revenue: 0, bookings: 0 });
  const index = new Map(list.map((row) => [row.month, row]));
  for (const b of bookings) {
    const row = index.get(monthOf(b.date));
    if (!row) continue;
    row.revenue += netRevenue(b);
    if (isBlocking(b)) row.bookings += 1;
  }
  return list;
}

/** Tỷ lệ lấp đầy từng sân = số giờ đã đặt / tổng số giờ mở cửa trong khoảng [from, to]. */
export function occupancyByCourt(bookings, courts, from, to, cfg = CONFIG) {
  const days = dateRange(from, to).length;
  const hoursPerDay = cfg.closeHour - cfg.openHour;
  const booked = new Map(courts.map((c) => [c.id, 0]));
  for (const b of bookings) {
    if (!isBlocking(b) || b.date < from || b.date > to || !booked.has(b.courtId)) continue;
    booked.set(b.courtId, booked.get(b.courtId) + (b.endHour - b.startHour));
  }
  return courts.map((court) => {
    const bookedHours = booked.get(court.id);
    const totalHours = days * hoursPerDay;
    return {
      courtId: court.id,
      courtName: court.name,
      bookedHours,
      totalHours,
      rate: totalHours > 0 ? bookedHours / totalHours : 0,
    };
  });
}

/** Số lượt đặt theo từng khung giờ trong ngày (mọi giờ mở cửa đều có mặt, kể cả = 0). */
export function bookingsByHour(bookings, from, to, cfg = CONFIG) {
  const counts = new Map();
  for (let h = cfg.openHour; h < cfg.closeHour; h++) counts.set(h, 0);
  for (const b of bookings) {
    if (!isBlocking(b) || b.date < from || b.date > to) continue;
    for (let h = b.startHour; h < b.endHour; h++) {
      if (counts.has(h)) counts.set(h, counts.get(h) + 1);
    }
  }
  return [...counts].map(([hour, count]) => ({ hour, count }));
}

/** Các khung giờ đông nhất (nhiều lượt đặt nhất), tối đa `top` khung có count > 0. */
export function busiestHours(bookings, from, to, top = 3, cfg = CONFIG) {
  return bookingsByHour(bookings, from, to, cfg)
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count || a.hour - b.hour)
    .slice(0, top);
}

/** Số liệu tổng quan cho thẻ KPI. `today` = 'YYYY-MM-DD'. */
export function summarize(bookings, courts, today, rangeDays = 14, cfg = CONFIG) {
  const from = addDays(today, -(rangeDays - 1));
  const month = monthOf(today);
  const todayBookings = bookings.filter((b) => b.date === today);
  const monthBookings = bookings.filter((b) => monthOf(b.date) === month);
  const rangeBookings = bookings.filter((b) => b.date >= from && b.date <= today);
  const occupancy = occupancyByCourt(bookings, courts, from, today, cfg);
  const avgOccupancy = occupancy.length ? occupancy.reduce((sum, row) => sum + row.rate, 0) / occupancy.length : 0;
  const cancelled = rangeBookings.filter((b) => !isBlocking(b)).length;
  return {
    revenueToday: todayBookings.reduce((s, b) => s + netRevenue(b), 0),
    revenueMonth: monthBookings.reduce((s, b) => s + netRevenue(b), 0),
    bookingsToday: todayBookings.filter(isBlocking).length,
    averageOccupancy: avgOccupancy,
    cancellationRate: rangeBookings.length ? cancelled / rangeBookings.length : 0,
  };
}
