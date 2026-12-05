// tests/utils.test.js – ngày giờ, định dạng, băm mật khẩu, mã QR giả lập, dữ liệu mẫu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { BOOKING_STATUS as S, DEMO_ACCOUNTS } from '../js/config.js';
import { applyAutoTransitions, findConflicts, isBlocking } from '../js/services/bookingService.js';
import {
  addDays, addMonths, dateRange, diffDays, isValidDateStr, isWeekend, minutesBetween, parseDateStr, slotDate, toDateStr,
} from '../js/utils/date.js';
import { fakeQrMatrix, fakeQrSvg } from '../js/utils/fakeQr.js';
import {
  formatCompactMoney, formatCountdown, formatDate, formatDateLong, formatDateTime, formatHour, formatLeadTime, formatMoney, formatPercent, formatTimeRange, parseDisplayDate, weekdayShort, formatDayMonth,
} from '../js/utils/format.js';
import { sha256Hex, sha256HexFallback } from '../js/utils/hash.js';
import { createSeedData } from '../js/utils/seed.js';

// ── date ─────────────────────────────────────────────────────────────────────
test('date: toDateStr / parseDateStr dùng giờ địa phương và khứ hồi chính xác', () => {
  assert.equal(toDateStr(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  const d = parseDateStr('2026-12-07');
  assert.equal(d.getHours(), 0);
  assert.equal(toDateStr(d), '2026-12-07');
  assert.equal(parseDateStr('2026-02-30'), null);
  assert.equal(isValidDateStr('2026-13-01'), false);
  assert.equal(isValidDateStr('2024-02-29'), true);
  assert.equal(isValidDateStr('2026-02-29'), false);
});

test('date: addDays qua tháng/năm, diffDays, dateRange', () => {
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(diffDays('2026-12-07', '2026-12-21'), 14);
  assert.equal(diffDays('2026-12-07', '2026-12-06'), -1);
  assert.deepEqual(dateRange('2026-12-30', '2027-01-01'), ['2026-12-30', '2026-12-31', '2027-01-01']);
});

test('date: cuối tuần, tháng, khung giờ', () => {
  assert.equal(isWeekend('2026-12-12'), true);
  assert.equal(isWeekend('2026-12-13'), true);
  assert.equal(isWeekend('2026-12-14'), false);
  assert.equal(addMonths('2026-11', 3), '2027-02');
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.equal(slotDate('2026-12-07', 17).getHours(), 17);
  assert.equal(minutesBetween(slotDate('2026-12-07', 17), slotDate('2026-12-07', 18)), 60);
});

// ── format ───────────────────────────────────────────────────────────────────
test('format: tiền kiểu vi-VN, ngày dd/mm/yyyy', () => {
  assert.equal(formatMoney(60000), '60.000 ₫');
  assert.equal(formatMoney(1250000), '1.250.000 ₫');
  assert.equal(formatMoney(0), '0 ₫');
  assert.equal(formatMoney(999), '999 ₫');
  assert.equal(formatMoney(-50000), '-50.000 ₫');
  assert.equal(formatDate('2026-12-07'), '07/12/2026');
  assert.equal(formatDate('bad'), '');
  assert.equal(formatDateLong('2026-12-07'), 'Thứ Hai, 07/12/2026');
  assert.equal(formatDateLong('2026-12-13'), 'Chủ nhật, 13/12/2026');
  assert.equal(formatDateTime(new Date(2026, 11, 7, 9, 5)), '07/12/2026 09:05');
});

test('format: giờ, khoảng giờ, phần trăm, rút gọn, đếm ngược', () => {
  assert.equal(formatHour(5), '05:00');
  assert.equal(formatTimeRange(17, 19), '17:00 – 19:00');
  assert.equal(formatPercent(0.456, 1), '45,6%');
  assert.equal(formatPercent(0.5), '50%');
  assert.equal(formatCompactMoney(60000), '60k');
  assert.equal(formatCompactMoney(1500000), '1,5 tr');
  assert.equal(formatCompactMoney(900), '900');
  assert.equal(formatCountdown(900), '15:00');
  assert.equal(formatCountdown(65), '01:05');
  assert.equal(formatCountdown(-3), '00:00');
  assert.equal(formatLeadTime(26.5), '1 ngày 2 giờ');
  assert.equal(formatLeadTime(48), '2 ngày');
  assert.equal(formatLeadTime(5.25), '5 giờ 15 phút');
  assert.equal(formatLeadTime(0.5), '30 phút');
});

// ── hash ─────────────────────────────────────────────────────────────────────
test('hash: sha256Hex trùng với SHA-256 chuẩn; không lưu mật khẩu gốc', async () => {
  for (const text of ['', 'abc', 'Admin@123', 'Mật khẩu tiếng Việt ✓', 'x'.repeat(200)]) {
    const expected = createHash('sha256').update(text).digest('hex');
    assert.equal(await sha256Hex(text), expected, text);
    assert.equal(sha256HexFallback(text), expected, `fallback: ${text}`);
  }
  const h = await sha256Hex('Admin@123');
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.ok(!h.includes('Admin'));
});

// ── mã QR giả lập ────────────────────────────────────────────────────────────
test('fakeQr: ổn định theo nội dung, có 3 ô định vị, trả về SVG', () => {
  const a = fakeQrMatrix('BTL-20261207-0001');
  const b = fakeQrMatrix('BTL-20261207-0001');
  const c = fakeQrMatrix('BTL-20261207-0002');
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.equal(a.length, 29);
  assert.equal(a[0][0] && a[0][6] && a[6][0] && a[6][6], true, 'góc ô định vị trên-trái');
  assert.equal(a[0][22] && a[22][0], true, 'ô định vị trên-phải và dưới-trái');
  assert.equal(a[3][3], true, 'lõi ô định vị');
  assert.equal(a[1][1], false, 'vòng trắng bên trong');
  const svg = fakeQrSvg('BTL-20261207-0001');
  assert.match(svg, /^<svg /);
  assert.ok(svg.includes('BTL-20261207-0001'));
});

// ── dữ liệu mẫu ──────────────────────────────────────────────────────────────
const NOW = new Date(2026, 11, 7, 14, 30, 0);
const seed = createSeedData({ now: NOW, passwordHashes: { admin: 'hash-admin', customer: 'hash-customer' } });

test('seed: 6 sân (4 thường + 2 VIP), 6 quy tắc giá, 2 tài khoản demo đúng vai trò', () => {
  assert.equal(seed.courts.length, 6);
  assert.equal(seed.courts.filter((c) => c.type === 'standard').length, 4);
  assert.equal(seed.courts.filter((c) => c.type === 'vip').length, 2);
  assert.equal(seed.priceRules.length, 6);
  const admin = seed.users.find((u) => u.email === DEMO_ACCOUNTS.admin.email);
  const demo = seed.users.find((u) => u.email === DEMO_ACCOUNTS.customer.email);
  assert.equal(admin.role, 'admin');
  assert.equal(demo.role, 'customer');
  assert.equal(admin.passwordHash, 'hash-admin');
  assert.ok(seed.users.every((u) => !('password' in u)), 'không có mật khẩu gốc');
});

test('seed: khoảng 30 đơn trong 14 ngày gần nhất (+ vài đơn sắp tới), mã đơn đúng định dạng và duy nhất', () => {
  const recent = seed.bookings.filter((x) => x.date <= '2026-12-07' && x.date >= '2026-11-24');
  assert.ok(recent.length >= 28 && recent.length <= 32, `số đơn gần đây = ${recent.length}`);
  assert.ok(seed.bookings.some((x) => x.date > '2026-12-07'), 'có đơn sắp tới');
  assert.ok(seed.bookings.every((x) => x.date >= '2026-11-24'));
  const codes = seed.bookings.map((x) => x.code);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(codes.every((c) => /^BTL-\d{8}-\d{4}$/.test(c)));
});

test('seed: không có hai đơn (khác "Đã hủy") trùng sân và trùng khung giờ', () => {
  const active = seed.bookings.filter(isBlocking);
  for (const x of active) {
    const clash = findConflicts(active, x, x.id);
    assert.equal(clash.length, 0, `${x.code} trùng ${clash.map((c) => c.code)}`);
  }
});

test('seed: trạng thái nhất quán với quy tắc vòng đời (chạy lại không đổi gì) và đủ các trạng thái', () => {
  const { changes } = applyAutoTransitions(seed.bookings, NOW);
  assert.equal(changes.length, 0, JSON.stringify(changes.map((c) => [c.id, c.from, c.to])));
  const statuses = new Set(seed.bookings.map((x) => x.status));
  for (const s of [S.COMPLETED, S.CANCELLED, S.NO_SHOW, S.CONFIRMED]) assert.ok(statuses.has(s), s);
});

test('seed: đơn hủy có số tiền hoàn hợp lệ; khách demo có lịch sử', () => {
  for (const x of seed.bookings.filter((y) => y.status === S.CANCELLED)) {
    assert.ok(x.refundAmount >= 0 && x.refundAmount <= x.paidAmount, x.code);
  }
  const mine = seed.bookings.filter((x) => x.userId === 'u_demo');
  assert.ok(mine.length >= 6);
  assert.ok(mine.some((x) => x.date > '2026-12-07'));
});

test('seed: lặp lại được (cùng thời điểm → cùng dữ liệu) và vẫn hợp lệ ở nhiều giờ khác nhau', () => {
  const again = createSeedData({ now: NOW, passwordHashes: { admin: 'hash-admin', customer: 'hash-customer' } });
  assert.deepEqual(again.bookings, seed.bookings);
  for (const hour of [0, 6, 12, 16, 23]) {
    const now = new Date(2026, 11, 7, hour, 10);
    const data = createSeedData({ now, passwordHashes: { admin: 'a', customer: 'c' } });
    assert.equal(applyAutoTransitions(data.bookings, now).changes.length, 0, `giờ ${hour}`);
    const active = data.bookings.filter(isBlocking);
    assert.ok(active.every((x) => findConflicts(active, x, x.id).length === 0), `trùng lịch lúc ${hour}h`);
    assert.ok(data.bookings.length >= 30, `số đơn lúc ${hour}h = ${data.bookings.length}`);
  }
});

test('format: nhập ngày dd/mm/yyyy, nhãn ngày ngắn', () => {
  assert.equal(parseDisplayDate('08/12/2026'), '2026-12-08');
  assert.equal(parseDisplayDate(' 8/1/2027 '), '2027-01-08');
  assert.equal(parseDisplayDate('08-12-2026'), '2026-12-08');
  assert.equal(parseDisplayDate('31/02/2026'), null);
  assert.equal(parseDisplayDate('2026-12-08'), null);
  assert.equal(parseDisplayDate(''), null);
  assert.equal(weekdayShort('2026-12-07'), 'T2');
  assert.equal(weekdayShort('2026-12-13'), 'CN');
  assert.equal(formatDayMonth('2026-12-08'), '08/12');
});
