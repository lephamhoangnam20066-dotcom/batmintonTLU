// tests/cancellationService.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOKING_STATUS as S } from '../js/config.js';
import { cancelBooking, describeRefund, evaluateCancellation, getRefundRate } from '../js/services/cancellationService.js';
import { makeBooking } from './fixtures.js';

// Đơn chơi lúc 12:00 ngày 08/12/2026, đã thanh toán 200.000 ₫.
const booking = (o = {}) => makeBooking({ date: '2026-12-08', startHour: 12, endHour: 14, amount: 200000, paidAmount: 200000, ...o });
const START = new Date(2026, 11, 8, 12, 0, 0);
const before = (hours, minutes = 0) => new Date(START.getTime() - (hours * 60 + minutes) * 60 * 1000);

test('biên 24 giờ: đúng 24 giờ trước giờ chơi → hoàn 100%', () => {
  const r = evaluateCancellation(booking(), before(24));
  assert.equal(r.allowed, true);
  assert.equal(r.refundRate, 1);
  assert.equal(r.refundAmount, 200000);
});

test('hơn 24 giờ → hoàn 100%', () => {
  const r = evaluateCancellation(booking(), before(72));
  assert.equal(r.refundRate, 1);
  assert.equal(r.refundAmount, 200000);
});

test('còn 23 giờ 59 phút → chỉ hoàn 50%', () => {
  const r = evaluateCancellation(booking(), before(23, 59));
  assert.equal(r.allowed, true);
  assert.equal(r.refundRate, 0.5);
  assert.equal(r.refundAmount, 100000);
});

test('từ 2 giờ đến dưới 24 giờ → hoàn 50%', () => {
  assert.equal(evaluateCancellation(booking(), before(12)).refundAmount, 100000);
  assert.equal(evaluateCancellation(booking(), before(5)).refundRate, 0.5);
});

test('biên 2 giờ: đúng 2 giờ vẫn được hủy và hoàn 50%', () => {
  const r = evaluateCancellation(booking(), before(2));
  assert.equal(r.allowed, true);
  assert.equal(r.refundRate, 0.5);
  assert.equal(r.refundAmount, 100000);
});

test('dưới 2 giờ (còn 1 giờ 59 phút) → không cho hủy', () => {
  const r = evaluateCancellation(booking(), before(1, 59));
  assert.equal(r.allowed, false);
  assert.equal(r.code, 'TOO_LATE');
  assert.equal(r.refundAmount, 0);
  assert.match(r.reason, /2 giờ/);
});

test('đã qua giờ bắt đầu → không cho hủy', () => {
  assert.equal(evaluateCancellation(booking(), new Date(START.getTime() + 60000)).allowed, false);
});

test('getRefundRate trực tiếp theo số giờ', () => {
  assert.equal(getRefundRate(48), 1);
  assert.equal(getRefundRate(24), 1);
  assert.equal(getRefundRate(23.99), 0.5);
  assert.equal(getRefundRate(2), 0.5);
  assert.equal(getRefundRate(1.99), null);
  assert.equal(getRefundRate(-1), null);
});

test('hoàn tiền tính trên số tiền đã thanh toán; chưa thanh toán thì hoàn 0 ₫', () => {
  const cash = booking({ paymentMethod: 'cash', paidAmount: 0 });
  const r = evaluateCancellation(cash, before(48));
  assert.equal(r.allowed, true);
  assert.equal(r.refundAmount, 0);
  assert.match(describeRefund(r), /chưa thanh toán/);
});

test('làm tròn số tiền hoàn 50%', () => {
  const odd = booking({ amount: 105000, paidAmount: 105000 });
  assert.equal(evaluateCancellation(odd, before(10)).refundAmount, 52500);
});

test('chỉ đơn "Chờ thanh toán" hoặc "Đã xác nhận" mới hủy được', () => {
  for (const status of [S.CHECKED_IN, S.COMPLETED, S.CANCELLED, S.NO_SHOW]) {
    const r = evaluateCancellation(booking({ status }), before(48));
    assert.equal(r.allowed, false, status);
    assert.equal(r.code, 'INVALID_STATUS');
  }
  assert.equal(evaluateCancellation(booking({ status: S.PENDING, paidAmount: 0 }), before(48)).allowed, true);
});

test('quản trị viên hủy: luôn được, hoàn 100% số đã thu', () => {
  const r = evaluateCancellation(booking(), before(1), { byAdmin: true });
  assert.equal(r.allowed, true);
  assert.equal(r.refundAmount, 200000);
});

test('cancelBooking cập nhật trạng thái, thời điểm, số tiền hoàn mà không sửa đơn gốc', () => {
  const original = booking();
  const now = before(10);
  const res = cancelBooking(original, now);
  assert.equal(res.ok, true);
  assert.equal(res.booking.status, S.CANCELLED);
  assert.equal(res.booking.refundAmount, 100000);
  assert.equal(res.booking.cancelledBy, 'customer');
  assert.equal(res.booking.cancelledAt, now.toISOString());
  assert.equal(original.status, S.CONFIRMED, 'đơn gốc không đổi');
});

test('cancelBooking từ chối khi quá muộn', () => {
  const res = cancelBooking(booking(), before(1));
  assert.equal(res.ok, false);
  assert.match(res.message, /2 giờ/);
});

test('describeRefund nêu tỷ lệ và số tiền đã thanh toán', () => {
  const text = describeRefund(evaluateCancellation(booking(), before(10)));
  assert.match(text, /50%/);
  assert.match(text, /200\.000 ₫/);
});
