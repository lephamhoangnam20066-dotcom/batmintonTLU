// tests/suggestionService.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOKING_STATUS as S, COURT_STATUS } from '../js/config.js';
import { validateBookingRequest } from '../js/services/bookingService.js';
import { searchAvailability, suggestAlternatives } from '../js/services/suggestionService.js';
import { NOW, TODAY, ctxOf, makeBooking, makeCourts } from './fixtures.js';

const DATE = '2026-12-08';
const busy = (courtId, startHour, endHour, extra = {}) => makeBooking({ courtId, date: DATE, startHour, endHour, ...extra });
const request = (o = {}) => ({ courtId: 'c1', date: DATE, startHour: 18, endHour: 19, ...o });

test('gợi ý đúng 3 phương án, gồm cả "sân khác cùng giờ" và "cùng sân giờ lân cận"', () => {
  const ctx = ctxOf([busy('c1', 18, 19)]);
  const list = suggestAlternatives(request(), ctx);
  assert.equal(list.length, 3);
  assert.ok(list.some((s) => s.kind === 'other_court'));
  assert.ok(list.some((s) => s.kind === 'shift_time'));
});

test('mọi phương án gợi ý đều hợp lệ (không trùng, không quá khứ, đủ giờ)', () => {
  const ctx = ctxOf([busy('c1', 18, 19), busy('c2', 18, 19), busy('c1', 17, 18)]);
  const list = suggestAlternatives(request(), ctx);
  assert.equal(list.length, 3);
  for (const s of list) {
    const res = validateBookingRequest({ courtId: s.courtId, date: s.date, startHour: s.startHour, endHour: s.endHour }, ctx);
    assert.equal(res.ok, true, JSON.stringify(s));
    assert.equal(s.endHour - s.startHour, 1);
    assert.equal(s.total, res.total);
  }
});

test('phương án "sân khác" ưu tiên sân kề bên và cùng loại; không đề xuất sân đang bị đặt', () => {
  const ctx = ctxOf([busy('c1', 18, 19), busy('c2', 18, 19)]);
  const others = suggestAlternatives(request(), ctx, { limit: 10 }).filter((s) => s.kind === 'other_court');
  assert.equal(others[0].courtId, 'c3', 'c2 bận nên sân kề gần nhất còn trống là c3');
  assert.ok(!others.some((s) => s.courtId === 'c2' || s.courtId === 'c1'));
  assert.deepEqual(others.map((s) => s.courtId), ['c3', 'c4', 'v1', 'v2']);
});

test('phương án "dịch giờ" gần nhất trước: ±1 giờ rồi ±2 giờ, giờ sớm hơn đứng trước', () => {
  const ctx = ctxOf([busy('c1', 18, 19)]);
  const shifts = suggestAlternatives(request(), ctx, { limit: 8 }).filter((s) => s.kind === 'shift_time');
  assert.deepEqual(shifts.slice(0, 4).map((s) => s.shiftHours), [-1, 1, -2, 2]);
  assert.deepEqual(shifts.slice(0, 2).map((s) => s.startHour), [17, 19]);
});

test('giữ nguyên số khung khi gợi ý (đặt 2 giờ thì gợi ý 2 giờ)', () => {
  const ctx = ctxOf([busy('c1', 18, 19)]);
  const list = suggestAlternatives(request({ startHour: 18, endHour: 20 }), ctx);
  assert.ok(list.length > 0);
  assert.ok(list.every((s) => s.endHour - s.startHour === 2));
});

test('bỏ qua sân bảo trì khi gợi ý sân khác', () => {
  const courts = makeCourts();
  courts.slice(1).forEach((c) => { c.status = COURT_STATUS.MAINTENANCE; });
  const ctx = ctxOf([busy('c1', 18, 19)], courts);
  const list = suggestAlternatives(request(), ctx, { limit: 5 });
  assert.ok(list.length > 0);
  assert.ok(list.every((s) => s.kind === 'shift_time'));
});

test('tất cả sân khác đều bận cùng giờ → chỉ còn gợi ý dịch giờ', () => {
  const full = makeCourts().map((c) => busy(c.id, 18, 19));
  const list = suggestAlternatives(request(), ctxOf(full));
  assert.equal(list.length, 3);
  assert.ok(list.every((s) => s.kind === 'shift_time' && s.courtId === 'c1'));
  assert.deepEqual(list.map((s) => s.shiftHours), [-1, 1, -2]);
});

test('tôn trọng giới hạn limit và bỏ qua khung đã qua giờ', () => {
  const ctx = ctxOf([makeBooking({ courtId: 'c1', date: TODAY, startHour: 12, endHour: 13 })]);
  const list = suggestAlternatives({ courtId: 'c1', date: TODAY, startHour: 12, endHour: 13 }, ctx, { limit: 10 });
  assert.ok(list.every((s) => s.startHour > 10), 'NOW = 10:00 nên không gợi ý khung ≤ 10:00');
  assert.equal(suggestAlternatives(request(), ctxOf([busy('c1', 18, 19)]), { limit: 2 }).length, 2);
});

test('yêu cầu không hợp lệ (độ dài 0 hoặc > 3 khung) không có gợi ý', () => {
  assert.deepEqual(suggestAlternatives(request({ endHour: 18 }), ctxOf()), []);
  assert.deepEqual(suggestAlternatives(request({ startHour: 8, endHour: 12 }), ctxOf()), []);
});

// ── Tìm nhanh ────────────────────────────────────────────────────────────────
const query = (o = {}) => ({ date: DATE, duration: 2, fromHour: 17, toHour: 21, courtType: 'any', ...o });

test('tìm nhanh: kết quả sắp xếp từ rẻ đến đắt', () => {
  const { ok, results } = searchAvailability(query({ fromHour: 15, toHour: 21 }), ctxOf());
  assert.equal(ok, true);
  assert.ok(results.length > 0);
  for (let i = 1; i < results.length; i++) assert.ok(results[i - 1].total <= results[i].total, `vị trí ${i}`);
  assert.equal(results[0].total, 120000, 'rẻ nhất: 2 giờ trong khung giờ vắng (60k + 60k)');
  assert.ok(results[0].endHour <= 17);
});

test('tìm nhanh: chỉ trả về khung nằm trọn trong khoảng thời gian mong muốn', () => {
  const { results } = searchAvailability(query(), ctxOf());
  assert.ok(results.every((r) => r.startHour >= 17 && r.endHour <= 21 && r.endHour - r.startHour === 2));
  // 17–21 với 2 giờ → các điểm bắt đầu 17, 18, 19 × 6 sân = 18 lựa chọn
  assert.equal(results.length, 18);
});

test('tìm nhanh: lọc theo loại sân', () => {
  const vip = searchAvailability(query({ courtType: 'vip' }), ctxOf()).results;
  assert.ok(vip.length > 0 && vip.every((r) => r.courtType === 'vip'));
  assert.equal(vip[0].total, 300000, 'VIP 17–19 = 150k × 2');
  const std = searchAvailability(query({ courtType: 'standard' }), ctxOf()).results;
  assert.ok(std.every((r) => r.courtType === 'standard'));
  assert.equal(std[0].total, 200000);
});

test('tìm nhanh: loại bỏ lựa chọn đã bị đặt, sân bảo trì và giờ đã qua', () => {
  const courts = makeCourts();
  courts[0].status = COURT_STATUS.MAINTENANCE;
  const ctx = ctxOf([busy('c2', 17, 19), busy('c3', 19, 20, { status: S.PENDING })], courts);
  const { results } = searchAvailability(query(), ctx);
  assert.ok(!results.some((r) => r.courtId === 'c1'), 'sân bảo trì');
  assert.ok(!results.some((r) => r.courtId === 'c2' && r.startHour < 19), 'c2 bận 17–19');
  assert.ok(!results.some((r) => r.courtId === 'c3' && r.startHour <= 19 && r.endHour > 19), 'c3 bận 19–20');
  const today = searchAvailability({ ...query({ date: TODAY }), fromHour: 8, toHour: 13 }, ctxOf()).results;
  assert.ok(today.every((r) => r.startHour > 10), 'hôm nay chỉ còn các khung sau 10:00');
});

test('tìm nhanh: cuối tuần giá cao hơn 20%', () => {
  const weekday = searchAvailability(query({ courtType: 'standard' }), ctxOf()).results[0].total;
  const weekend = searchAvailability(query({ date: '2026-12-12', courtType: 'standard' }), ctxOf()).results[0].total;
  assert.equal(weekend, weekday * 1.2);
});

test('tìm nhanh: kiểm tra đầu vào', () => {
  const ctx = ctxOf();
  assert.equal(searchAvailability(query({ date: '' }), ctx).ok, false);
  assert.equal(searchAvailability(query({ date: '2026-12-06' }), ctx).ok, false, 'ngày đã qua');
  assert.equal(searchAvailability(query({ date: '2026-12-22' }), ctx).ok, false, 'quá 14 ngày');
  assert.equal(searchAvailability(query({ date: '2026-12-21' }), ctx).ok, true, 'đúng ngày thứ 14');
  assert.equal(searchAvailability(query({ duration: 4 }), ctx).ok, false, 'tối đa 3 giờ');
  assert.equal(searchAvailability(query({ duration: 0 }), ctx).ok, false);
  assert.equal(searchAvailability(query({ fromHour: 20, toHour: 18 }), ctx).ok, false);
  assert.equal(searchAvailability(query({ fromHour: 17, toHour: 18, duration: 2 }), ctx).ok, false, 'khoảng ngắn hơn số giờ muốn chơi');
  assert.equal(searchAvailability(query({ fromHour: 4, toHour: 8 }), ctx).ok, false, 'trước giờ mở cửa');
  assert.equal(searchAvailability(query({ fromHour: 20, toHour: 24 }), ctx).ok, false, 'sau giờ đóng cửa');
});

test('tìm nhanh: không còn chỗ thì trả về danh sách rỗng nhưng hợp lệ', () => {
  const full = makeCourts().map((c) => busy(c.id, 17, 21));
  const res = searchAvailability(query(), ctxOf(full));
  assert.equal(res.ok, true);
  assert.deepEqual(res.results, []);
});
