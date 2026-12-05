// tests/bookingService.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOKING_STATUS as S, COURT_STATUS, PAYMENT_METHOD } from '../js/config.js';
import {
  ERR,
  applyAutoTransitions,
  canCheckIn,
  checkIn,
  completeBooking,
  computeSelection,
  confirmPayment,
  createBooking,
  filterBookings,
  findConflicts,
  findOpenBookingsForCourt,
  generateBookingCode,
  getSlotInfo,
  secondsUntilPaymentExpires,
  sortBookingsDesc,
  validateBookingRequest,
} from '../js/services/bookingService.js';
import { addDays } from '../js/utils/date.js';
import { NOW, TODAY, ctxOf, makeBooking, makeCourts } from './fixtures.js';

const at = (y, m, d, h, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s);
const req = (o = {}) => ({ courtId: 'c1', date: '2026-12-08', startHour: 17, endHour: 18, ...o });
const USER = { id: 'u1', fullName: 'Nguyễn Văn A', phone: '0912345678', email: 'a@example.com' };

// ── Mã đơn ───────────────────────────────────────────────────────────────────
test('mã đơn có dạng BTL-YYYYMMDD-XXXX và tăng dần trong ngày', () => {
  const now = at(2026, 12, 7, 9);
  assert.equal(generateBookingCode(now, []), 'BTL-20261207-0001');
  assert.equal(generateBookingCode(now, ['BTL-20261207-0001', 'BTL-20261207-0007', 'BTL-20261206-0099']), 'BTL-20261207-0008');
  assert.match(generateBookingCode(now, []), /^BTL-\d{8}-\d{4}$/);
});

// ── Trùng lịch ───────────────────────────────────────────────────────────────
test('không cho 2 đơn trùng sân và trùng khung giờ', () => {
  const existing = [makeBooking({ startHour: 17, endHour: 19 })];
  assert.equal(findConflicts(existing, req({ startHour: 18, endHour: 19 })).length, 1, 'trùng một phần');
  assert.equal(findConflicts(existing, req({ startHour: 16, endHour: 18 })).length, 1, 'trùng đầu');
  assert.equal(findConflicts(existing, req({ startHour: 17, endHour: 19 })).length, 1, 'trùng hoàn toàn');
  assert.equal(findConflicts(existing, req({ startHour: 15, endHour: 20 })).length, 1, 'bao trùm');
});

test('khung liền kề, khác sân, khác ngày thì không trùng', () => {
  const existing = [makeBooking({ startHour: 17, endHour: 19 })];
  assert.equal(findConflicts(existing, req({ startHour: 19, endHour: 20 })).length, 0, 'ngay sau');
  assert.equal(findConflicts(existing, req({ startHour: 16, endHour: 17 })).length, 0, 'ngay trước');
  assert.equal(findConflicts(existing, req({ courtId: 'c2' })).length, 0, 'khác sân');
  assert.equal(findConflicts(existing, req({ date: '2026-12-09' })).length, 0, 'khác ngày');
});

test('đơn "Đã hủy" không giữ chỗ; mọi trạng thái khác đều giữ chỗ', () => {
  const free = [makeBooking({ status: S.CANCELLED })];
  assert.equal(findConflicts(free, req()).length, 0);
  for (const status of [S.PENDING, S.CONFIRMED, S.CHECKED_IN, S.COMPLETED, S.NO_SHOW]) {
    assert.equal(findConflicts([makeBooking({ status })], req()).length, 1, status);
  }
});

test('validateBookingRequest từ chối khung đã đặt kèm mã CONFLICT', () => {
  const res = validateBookingRequest(req(), ctxOf([makeBooking()]));
  assert.equal(res.ok, false);
  assert.equal(res.code, ERR.CONFLICT);
  assert.equal(res.conflicts.length, 1);
});

// ── Giới hạn số khung ───────────────────────────────────────────────────────
test('đặt 1, 2, 3 khung liên tiếp được chấp nhận', () => {
  for (const n of [1, 2, 3]) {
    const res = validateBookingRequest(req({ startHour: 8, endHour: 8 + n }), ctxOf());
    assert.equal(res.ok, true, `${n} khung`);
  }
});

test('đặt 4 khung liên tiếp bị từ chối', () => {
  const res = validateBookingRequest(req({ startHour: 8, endHour: 12 }), ctxOf());
  assert.equal(res.ok, false);
  assert.equal(res.code, ERR.TOO_MANY_SLOTS);
  assert.match(res.message, /3 khung/);
});

test('khung ngoài giờ mở cửa (05:00–23:00) hoặc sai thứ tự bị từ chối', () => {
  assert.equal(validateBookingRequest(req({ startHour: 4, endHour: 5 }), ctxOf()).code, ERR.OUT_OF_HOURS);
  assert.equal(validateBookingRequest(req({ startHour: 22, endHour: 24 }), ctxOf()).code, ERR.OUT_OF_HOURS);
  assert.equal(validateBookingRequest(req({ startHour: 22, endHour: 23 }), ctxOf()).ok, true, 'khung cuối 22:00–23:00');
  assert.equal(validateBookingRequest(req({ startHour: 5, endHour: 6 }), ctxOf()).ok, true, 'khung đầu 05:00–06:00');
  assert.equal(validateBookingRequest(req({ startHour: 10, endHour: 10 }), ctxOf()).code, ERR.INVALID_RANGE);
});

// ── Giới hạn thời gian ───────────────────────────────────────────────────────
test('đặt đúng ngày thứ 14 được chấp nhận, ngày thứ 15 bị từ chối', () => {
  const day14 = addDays(TODAY, 14);
  const day15 = addDays(TODAY, 15);
  assert.equal(validateBookingRequest(req({ date: day14 }), ctxOf()).ok, true);
  const res = validateBookingRequest(req({ date: day15 }), ctxOf());
  assert.equal(res.ok, false);
  assert.equal(res.code, ERR.TOO_FAR);
});

test('không được đặt khung giờ đã qua', () => {
  // NOW = 10:00 hôm nay
  assert.equal(validateBookingRequest(req({ date: TODAY, startHour: 9, endHour: 10 }), ctxOf()).code, ERR.PAST_SLOT);
  assert.equal(validateBookingRequest(req({ date: '2026-12-06' }), ctxOf()).code, ERR.PAST_SLOT, 'ngày hôm qua');
});

test('biên giờ: khung bắt đầu đúng lúc hiện tại là đã qua; khung kế tiếp đặt được', () => {
  assert.equal(validateBookingRequest(req({ date: TODAY, startHour: 10, endHour: 11 }), ctxOf()).code, ERR.PAST_SLOT);
  assert.equal(validateBookingRequest(req({ date: TODAY, startHour: 11, endHour: 12 }), ctxOf()).ok, true);
  const justBefore = at(2026, 12, 7, 10, 59, 59);
  assert.equal(validateBookingRequest(req({ date: TODAY, startHour: 11, endHour: 12 }), ctxOf([], makeCourts(), justBefore)).ok, true);
  const atStart = at(2026, 12, 7, 11, 0, 0);
  assert.equal(validateBookingRequest(req({ date: TODAY, startHour: 11, endHour: 12 }), ctxOf([], makeCourts(), atStart)).code, ERR.PAST_SLOT);
});

test('sân bảo trì không cho đặt; sân không tồn tại bị từ chối', () => {
  const courts = makeCourts();
  courts[0].status = COURT_STATUS.MAINTENANCE;
  assert.equal(validateBookingRequest(req(), ctxOf([], courts)).code, ERR.COURT_MAINTENANCE);
  assert.equal(validateBookingRequest(req({ courtId: 'zzz' }), ctxOf()).code, ERR.COURT_NOT_FOUND);
});

test('ngày không hợp lệ bị từ chối', () => {
  assert.equal(validateBookingRequest(req({ date: '2026-02-31' }), ctxOf()).code, ERR.INVALID_DATE);
  assert.equal(validateBookingRequest(req({ date: 'abc' }), ctxOf()).code, ERR.INVALID_DATE);
});

test('tổng tiền được tính khi kiểm tra hợp lệ', () => {
  const res = validateBookingRequest(req({ startHour: 16, endHour: 19 }), ctxOf());
  assert.equal(res.total, 260000);
});

// ── Tạo đơn ──────────────────────────────────────────────────────────────────
test('createBooking – chuyển khoản: "Chờ thanh toán", hết hạn sau 15 phút', () => {
  const res = createBooking(req({ startHour: 17, endHour: 19 }), ctxOf(), { user: USER, paymentMethod: PAYMENT_METHOD.TRANSFER });
  assert.equal(res.ok, true);
  const b = res.booking;
  assert.equal(b.status, S.PENDING);
  assert.equal(b.amount, 200000);
  assert.equal(b.paidAmount, 0);
  assert.match(b.code, /^BTL-20261207-0001$/);
  assert.equal(new Date(b.expiresAt).getTime() - new Date(b.createdAt).getTime(), 15 * 60 * 1000);
});

test('createBooking – trả tiền tại sân: "Đã xác nhận" ngay', () => {
  const res = createBooking(req(), ctxOf(), { user: USER, paymentMethod: PAYMENT_METHOD.CASH });
  assert.equal(res.booking.status, S.CONFIRMED);
  assert.equal(res.booking.expiresAt, null);
});

test('createBooking từ chối trùng lịch, 4 khung, phương thức sai', () => {
  const ctx = ctxOf([makeBooking()]);
  assert.equal(createBooking(req(), ctx, { user: USER, paymentMethod: 'cash' }).code, ERR.CONFLICT);
  assert.equal(createBooking(req({ startHour: 8, endHour: 12 }), ctxOf(), { user: USER, paymentMethod: 'cash' }).code, ERR.TOO_MANY_SLOTS);
  assert.equal(createBooking(req(), ctxOf(), { user: USER, paymentMethod: 'bitcoin' }).code, ERR.INVALID_PAYMENT);
});

test('createBooking: đơn thứ hai trong ngày nhận mã -0002', () => {
  const first = createBooking(req(), ctxOf(), { user: USER, paymentMethod: 'cash' }).booking;
  const second = createBooking(req({ startHour: 19, endHour: 20 }), ctxOf([first]), { user: USER, paymentMethod: 'cash' }).booking;
  assert.equal(second.code, 'BTL-20261207-0002');
});

// ── Trạng thái ô trên lưới ──────────────────────────────────────────────────
test('getSlotInfo phân biệt trống / đã đặt / đã qua / bảo trì', () => {
  const courts = makeCourts();
  const bookings = [makeBooking({ courtId: 'c1', startHour: 17, endHour: 19 })];
  const base = { court: courts[0], date: '2026-12-08', bookings, now: NOW };
  assert.equal(getSlotInfo({ ...base, hour: 16 }).state, 'free');
  assert.equal(getSlotInfo({ ...base, hour: 17 }).state, 'booked');
  assert.equal(getSlotInfo({ ...base, hour: 18 }).state, 'booked');
  assert.equal(getSlotInfo({ ...base, hour: 19 }).state, 'free');
  assert.equal(getSlotInfo({ ...base, date: TODAY, hour: 9 }).state, 'past');
  assert.equal(getSlotInfo({ ...base, date: TODAY, hour: 10 }).state, 'past');
  assert.equal(getSlotInfo({ ...base, date: TODAY, hour: 11 }).state, 'free');
  assert.equal(getSlotInfo({ ...base, court: { ...courts[0], status: COURT_STATUS.MAINTENANCE }, hour: 16 }).state, 'maintenance');
});

// ── Chọn khung trên lưới ────────────────────────────────────────────────────
const selCtx = (bookings = []) => ({ courts: makeCourts(), date: '2026-12-08', bookings, now: NOW });

test('computeSelection: chọn mới, mở rộng liền kề, thu hẹp, bỏ chọn', () => {
  let r = computeSelection(null, { courtId: 'c1', hour: 17 }, selCtx());
  assert.deepEqual(r.selection, { courtId: 'c1', startHour: 17, endHour: 18 });
  r = computeSelection(r.selection, { courtId: 'c1', hour: 18 }, selCtx());
  assert.deepEqual(r.selection, { courtId: 'c1', startHour: 17, endHour: 19 });
  r = computeSelection(r.selection, { courtId: 'c1', hour: 16 }, selCtx());
  assert.deepEqual(r.selection, { courtId: 'c1', startHour: 16, endHour: 19 });
  r = computeSelection(r.selection, { courtId: 'c1', hour: 16 }, selCtx());
  assert.deepEqual(r.selection, { courtId: 'c1', startHour: 17, endHour: 19 }, 'bấm đầu → thu hẹp');
  r = computeSelection(r.selection, { courtId: 'c1', hour: 18 }, selCtx());
  assert.deepEqual(r.selection, { courtId: 'c1', startHour: 17, endHour: 18 }, 'bấm cuối → thu hẹp');
  r = computeSelection(r.selection, { courtId: 'c1', hour: 17 }, selCtx());
  assert.equal(r.selection, null, 'khung duy nhất → bỏ chọn');
});

test('computeSelection: chọn sang sân khác thì bắt đầu lại', () => {
  const prev = { courtId: 'c1', startHour: 17, endHour: 19 };
  const r = computeSelection(prev, { courtId: 'c2', hour: 20 }, selCtx());
  assert.deepEqual(r.selection, { courtId: 'c2', startHour: 20, endHour: 21 });
});

test('computeSelection: mở rộng lên khung thứ 4 bị từ chối, giữ nguyên lựa chọn cũ', () => {
  const prev = { courtId: 'c1', startHour: 17, endHour: 20 };
  const r = computeSelection(prev, { courtId: 'c1', hour: 20 }, selCtx());
  assert.equal(r.error.code, ERR.TOO_MANY_SLOTS);
  assert.deepEqual(r.selection, prev);
});

test('computeSelection: bấm ô đã đặt → báo xung đột để gợi ý', () => {
  const bookings = [makeBooking({ courtId: 'c1', startHour: 18, endHour: 19 })];
  const r = computeSelection(null, { courtId: 'c1', hour: 18 }, selCtx(bookings));
  assert.equal(r.selection, null);
  assert.deepEqual(r.conflict, { courtId: 'c1', startHour: 18, endHour: 19 });
});

test('computeSelection: vùng chọn bắc qua ô đã đặt → xung đột, giữ lựa chọn cũ', () => {
  const bookings = [makeBooking({ courtId: 'c1', startHour: 18, endHour: 19 })];
  const prev = { courtId: 'c1', startHour: 17, endHour: 18 };
  const r = computeSelection(prev, { courtId: 'c1', hour: 19 }, selCtx(bookings));
  assert.deepEqual(r.selection, prev);
  assert.deepEqual(r.conflict, { courtId: 'c1', startHour: 17, endHour: 20 });
});

test('computeSelection: ô đã qua hoặc sân bảo trì không chọn được', () => {
  const past = computeSelection(null, { courtId: 'c1', hour: 8 }, { ...selCtx(), date: TODAY });
  assert.equal(past.error.code, ERR.PAST_SLOT);
  const courts = makeCourts();
  courts[1].status = COURT_STATUS.MAINTENANCE;
  const maint = computeSelection(null, { courtId: 'c2', hour: 12 }, { ...selCtx(), courts });
  assert.equal(maint.error.code, ERR.COURT_MAINTENANCE);
});

// ── Vòng đời đơn ─────────────────────────────────────────────────────────────
test('đơn chuyển khoản chờ thanh toán đúng 15 phút chưa bị hủy, quá 15 phút thì tự hủy', () => {
  const created = at(2026, 12, 7, 9, 0, 0);
  const b = makeBooking({ status: S.PENDING, paidAmount: 0, createdAt: created.toISOString() });
  const exactly = applyAutoTransitions([b], at(2026, 12, 7, 9, 15, 0));
  assert.equal(exactly.bookings[0].status, S.PENDING);
  assert.equal(exactly.changes.length, 0);
  const over = applyAutoTransitions([b], at(2026, 12, 7, 9, 15, 1));
  assert.equal(over.bookings[0].status, S.CANCELLED);
  assert.equal(over.bookings[0].cancelledBy, 'system');
  assert.equal(over.changes[0].to, S.CANCELLED);
});

test('đơn đã hủy tự động không còn giữ chỗ', () => {
  const b = makeBooking({ status: S.PENDING, paidAmount: 0, createdAt: at(2026, 12, 7, 9, 0).toISOString() });
  const { bookings } = applyAutoTransitions([b], at(2026, 12, 7, 9, 20));
  assert.equal(findConflicts(bookings, req()).length, 0);
});

test('quá 15 phút kể từ giờ bắt đầu mà chưa check-in → "Vắng mặt"; đúng 15 phút thì chưa', () => {
  const b = makeBooking({ date: '2026-12-07', startHour: 14, endHour: 15 });
  assert.equal(applyAutoTransitions([b], at(2026, 12, 7, 13, 59)).bookings[0].status, S.CONFIRMED);
  assert.equal(applyAutoTransitions([b], at(2026, 12, 7, 14, 15, 0)).bookings[0].status, S.CONFIRMED);
  assert.equal(applyAutoTransitions([b], at(2026, 12, 7, 14, 15, 1)).bookings[0].status, S.NO_SHOW);
});

test('đơn đã check-in được chuyển "Hoàn thành" khi hết giờ chơi', () => {
  const b = makeBooking({ status: S.CHECKED_IN, date: '2026-12-07', startHour: 14, endHour: 16 });
  assert.equal(applyAutoTransitions([b], at(2026, 12, 7, 15, 59)).bookings[0].status, S.CHECKED_IN);
  const done = applyAutoTransitions([b], at(2026, 12, 7, 16, 0)).bookings[0];
  assert.equal(done.status, S.COMPLETED);
  assert.ok(done.completedAt);
});

test('applyAutoTransitions không sửa mảng gốc và bỏ qua đơn đã kết thúc', () => {
  const list = [makeBooking({ status: S.COMPLETED, date: '2026-12-01' }), makeBooking({ status: S.CANCELLED })];
  const snapshot = JSON.stringify(list);
  const res = applyAutoTransitions(list, NOW);
  assert.equal(JSON.stringify(list), snapshot);
  assert.equal(res.changes.length, 0);
});

test('confirmPayment: "Chờ thanh toán" → "Đã xác nhận", ghi nhận đã thu đủ', () => {
  const b = makeBooking({ status: S.PENDING, paidAmount: 0, amount: 200000, createdAt: at(2026, 12, 7, 9, 50).toISOString() });
  const res = confirmPayment(b, NOW);
  assert.equal(res.ok, true);
  assert.equal(res.booking.status, S.CONFIRMED);
  assert.equal(res.booking.paidAmount, 200000);
});

test('confirmPayment từ chối đơn đã quá hạn thanh toán', () => {
  const b = makeBooking({ status: S.PENDING, paidAmount: 0, createdAt: at(2026, 12, 7, 9, 40).toISOString() });
  assert.equal(confirmPayment(b, NOW).code, ERR.PAYMENT_EXPIRED);
});

test('confirmPayment: đơn trả tại sân chưa thu → ghi nhận đã thu; đơn đã thu đủ thì từ chối', () => {
  const cash = makeBooking({ paymentMethod: 'cash', paidAmount: 0 });
  assert.equal(confirmPayment(cash, NOW).booking.paidAmount, cash.amount);
  assert.equal(confirmPayment(makeBooking(), NOW).ok, false);
});

test('check-in: chỉ đơn "Đã xác nhận", trong ngày chơi và chưa quá 15 phút sau giờ bắt đầu', () => {
  const b = makeBooking({ date: '2026-12-07', startHour: 11, endHour: 12, paymentMethod: 'cash', paidAmount: 0 });
  const ok = checkIn(b, at(2026, 12, 7, 10, 30));
  assert.equal(ok.ok, true);
  assert.equal(ok.booking.status, S.CHECKED_IN);
  assert.equal(ok.booking.paidAmount, b.amount, 'trả tại sân → thu tiền khi check-in');
  assert.equal(canCheckIn(b, at(2026, 12, 7, 11, 15)).ok, true);
  assert.equal(canCheckIn(b, at(2026, 12, 7, 11, 16)).code, ERR.CHECKIN_TOO_LATE);
  assert.equal(canCheckIn(makeBooking({ date: '2026-12-08' }), NOW).code, ERR.CHECKIN_TOO_EARLY);
  assert.equal(canCheckIn(makeBooking({ status: S.PENDING }), NOW).code, ERR.INVALID_STATUS);
});

test('completeBooking chỉ áp dụng cho đơn đã check-in', () => {
  assert.equal(completeBooking(makeBooking({ status: S.CHECKED_IN }), NOW).booking.status, S.COMPLETED);
  assert.equal(completeBooking(makeBooking(), NOW).ok, false);
});

test('secondsUntilPaymentExpires đếm ngược 15 phút', () => {
  const b = makeBooking({ createdAt: at(2026, 12, 7, 9, 50).toISOString() });
  assert.equal(secondsUntilPaymentExpires(b, NOW), 5 * 60);
  assert.equal(secondsUntilPaymentExpires(b, at(2026, 12, 7, 10, 30)), 0);
});

// ── Truy vấn ────────────────────────────────────────────────────────────────
test('filterBookings theo ngày, trạng thái, mã đơn và số điện thoại', () => {
  const list = [
    makeBooking({ code: 'BTL-20261207-0001', id: 'BTL-20261207-0001', date: '2026-12-08', customerPhone: '0911111111' }),
    makeBooking({ code: 'BTL-20261207-0002', id: 'BTL-20261207-0002', date: '2026-12-09', customerPhone: '0922222222', status: S.CANCELLED }),
  ];
  assert.equal(filterBookings(list, { date: '2026-12-08' }).length, 1);
  assert.equal(filterBookings(list, { status: S.CANCELLED }).length, 1);
  assert.equal(filterBookings(list, { query: '0002' }).length, 1);
  assert.equal(filterBookings(list, { query: 'btl-20261207' }).length, 2);
  assert.equal(filterBookings(list, { query: '0922 222 222' }).length, 1, 'SĐT có dấu cách');
  assert.equal(filterBookings(list, { query: '0933' }).length, 0);
  assert.equal(filterBookings(list, {}).length, 2);
});

test('sortBookingsDesc: mới nhất lên trước', () => {
  const a = makeBooking({ date: '2026-12-08', startHour: 9, endHour: 10 });
  const b = makeBooking({ date: '2026-12-09', startHour: 7, endHour: 8 });
  const c = makeBooking({ date: '2026-12-09', startHour: 18, endHour: 19 });
  assert.deepEqual(sortBookingsDesc([a, b, c]).map((x) => x.id), [c.id, b.id, a.id]);
});

test('findOpenBookingsForCourt: chỉ đơn còn hiệu lực trong tương lai', () => {
  const list = [
    makeBooking({ courtId: 'c1' }),
    makeBooking({ courtId: 'c1', status: S.CANCELLED }),
    makeBooking({ courtId: 'c1', date: '2026-12-01', status: S.COMPLETED }),
    makeBooking({ courtId: 'c2' }),
  ];
  assert.equal(findOpenBookingsForCourt(list, 'c1', NOW).length, 1);
});
