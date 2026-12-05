// tests/statsService.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOKING_STATUS as S } from '../js/config.js';
import {
  bookingsByHour,
  busiestHours,
  netRevenue,
  occupancyByCourt,
  revenueByDay,
  revenueByMonth,
  summarize,
} from '../js/services/statsService.js';
import { TODAY, makeBooking, makeCourts } from './fixtures.js';

const b = (o) => makeBooking({ status: S.COMPLETED, ...o });

test('netRevenue = đã thu − đã hoàn (không âm)', () => {
  assert.equal(netRevenue(b({ paidAmount: 200000, refundAmount: 0 })), 200000);
  assert.equal(netRevenue(b({ paidAmount: 200000, refundAmount: 100000, status: S.CANCELLED })), 100000);
  assert.equal(netRevenue(b({ paidAmount: 200000, refundAmount: 200000, status: S.CANCELLED })), 0);
  assert.equal(netRevenue(b({ paidAmount: 0 })), 0);
});

test('revenueByDay: cộng doanh thu theo ngày và điền 0 cho ngày không có đơn', () => {
  const list = [
    b({ date: '2026-12-05', paidAmount: 100000 }),
    b({ date: '2026-12-05', paidAmount: 60000 }),
    b({ date: '2026-12-07', paidAmount: 90000 }),
    b({ date: '2026-12-01', paidAmount: 999999 }), // ngoài khoảng
  ];
  const rows = revenueByDay(list, '2026-12-05', '2026-12-07');
  assert.deepEqual(rows.map((r) => r.date), ['2026-12-05', '2026-12-06', '2026-12-07']);
  assert.deepEqual(rows.map((r) => r.revenue), [160000, 0, 90000]);
  assert.deepEqual(rows.map((r) => r.bookings), [2, 0, 1]);
});

test('revenueByDay: đơn hủy hoàn một phần vẫn giữ lại phần không hoàn; không tính vào số đơn', () => {
  const rows = revenueByDay(
    [b({ date: '2026-12-05', status: S.CANCELLED, paidAmount: 200000, refundAmount: 100000 })],
    '2026-12-05',
    '2026-12-05',
  );
  assert.equal(rows[0].revenue, 100000);
  assert.equal(rows[0].bookings, 0);
});

test('revenueByMonth: gộp theo tháng, thứ tự cũ → mới, qua năm', () => {
  const list = [
    b({ date: '2026-12-03', paidAmount: 100000 }),
    b({ date: '2026-12-20', paidAmount: 50000 }),
    b({ date: '2026-11-30', paidAmount: 70000 }),
    b({ date: '2026-01-15', paidAmount: 1 }),
  ];
  const rows = revenueByMonth(list, '2026-12', 3);
  assert.deepEqual(rows.map((r) => r.month), ['2026-10', '2026-11', '2026-12']);
  assert.deepEqual(rows.map((r) => r.revenue), [0, 70000, 150000]);
  const crossYear = revenueByMonth([], '2027-02', 4).map((r) => r.month);
  assert.deepEqual(crossYear, ['2026-11', '2026-12', '2027-01', '2027-02']);
});

test('occupancyByCourt: giờ đã đặt / giờ mở cửa (18 giờ mỗi ngày)', () => {
  const courts = makeCourts().slice(0, 2);
  const list = [
    b({ courtId: 'c1', date: '2026-12-05', startHour: 17, endHour: 20 }), // 3 giờ
    b({ courtId: 'c1', date: '2026-12-06', startHour: 6, endHour: 7 }), // 1 giờ
    b({ courtId: 'c2', date: '2026-12-06', startHour: 6, endHour: 8, status: S.CANCELLED }), // không tính
    b({ courtId: 'c2', date: '2026-12-01', startHour: 6, endHour: 8 }), // ngoài khoảng
  ];
  const rows = occupancyByCourt(list, courts, '2026-12-05', '2026-12-06');
  assert.equal(rows[0].bookedHours, 4);
  assert.equal(rows[0].totalHours, 36);
  assert.ok(Math.abs(rows[0].rate - 4 / 36) < 1e-9);
  assert.equal(rows[1].bookedHours, 0);
  assert.equal(rows[1].rate, 0);
});

test('occupancyByCourt: đơn "Vắng mặt" và "Chờ thanh toán" vẫn chiếm chỗ', () => {
  const courts = makeCourts().slice(0, 1);
  const list = [
    b({ status: S.NO_SHOW, date: '2026-12-05', startHour: 6, endHour: 7 }),
    b({ status: S.PENDING, date: '2026-12-05', startHour: 8, endHour: 9 }),
  ];
  assert.equal(occupancyByCourt(list, courts, '2026-12-05', '2026-12-05')[0].bookedHours, 2);
});

test('khung giờ đông nhất: đếm theo từng giờ, sắp giảm dần, bỏ qua giờ không có đơn', () => {
  const list = [
    b({ date: '2026-12-05', startHour: 18, endHour: 20 }),
    b({ courtId: 'c2', date: '2026-12-05', startHour: 19, endHour: 21 }),
    b({ courtId: 'c3', date: '2026-12-06', startHour: 19, endHour: 20 }),
    b({ courtId: 'c4', date: '2026-12-06', startHour: 6, endHour: 7, status: S.CANCELLED }),
  ];
  const all = bookingsByHour(list, '2026-12-05', '2026-12-06');
  assert.equal(all.length, 18);
  assert.equal(all.find((r) => r.hour === 19).count, 3);
  assert.equal(all.find((r) => r.hour === 6).count, 0, 'đơn hủy không tính');
  const top = busiestHours(list, '2026-12-05', '2026-12-06', 2);
  assert.deepEqual(top, [{ hour: 19, count: 3 }, { hour: 18, count: 1 }]);
});

test('summarize: doanh thu hôm nay, tháng này, số đơn hôm nay', () => {
  const courts = makeCourts();
  const list = [
    b({ date: TODAY, paidAmount: 100000 }),
    b({ date: TODAY, courtId: 'c2', paidAmount: 60000, status: S.CANCELLED, refundAmount: 30000 }),
    b({ date: '2026-12-02', paidAmount: 200000 }),
    b({ date: '2026-11-20', paidAmount: 500000 }),
  ];
  const s = summarize(list, courts, TODAY, 14);
  assert.equal(s.revenueToday, 130000);
  assert.equal(s.revenueMonth, 330000);
  assert.equal(s.bookingsToday, 1);
  assert.ok(s.averageOccupancy > 0 && s.averageOccupancy < 1);
  assert.ok(Math.abs(s.cancellationRate - 1 / 3) < 1e-9, '1 đơn hủy trong 3 đơn của 14 ngày gần nhất');
});

test('summarize với dữ liệu rỗng không chia cho 0', () => {
  const s = summarize([], makeCourts(), TODAY, 14);
  assert.equal(s.revenueToday, 0);
  assert.equal(s.averageOccupancy, 0);
  assert.equal(s.cancellationRate, 0);
});
