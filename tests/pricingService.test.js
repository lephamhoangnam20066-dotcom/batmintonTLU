// tests/pricingService.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { COURT_TYPE, DEFAULT_PRICE_RULES } from '../js/config.js';
import {
  buildPriceBands,
  calculateTotal,
  findUncoveredHours,
  getBasePrice,
  getDayPrices,
  getOffPeakHours,
  getSlotPrice,
  validatePriceRule,
} from '../js/services/pricingService.js';

const STD = COURT_TYPE.STANDARD;
const VIP = COURT_TYPE.VIP;
const WEEKDAY = '2026-12-08'; // Thứ Ba
const SAT = '2026-12-12';
const SUN = '2026-12-13';

test('sân thường 05:00–17:00 giá 60.000 ₫/giờ', () => {
  assert.equal(getSlotPrice(STD, WEEKDAY, 5), 60000);
  assert.equal(getSlotPrice(STD, WEEKDAY, 11), 60000);
  assert.equal(getSlotPrice(STD, WEEKDAY, 16), 60000);
});

test('biên 17:00: khung bắt đầu lúc 17:00 tính giá cao điểm 100.000 ₫, khung 16:00 vẫn là 60.000 ₫', () => {
  assert.equal(getSlotPrice(STD, WEEKDAY, 16), 60000);
  assert.equal(getSlotPrice(STD, WEEKDAY, 17), 100000);
  assert.equal(getSlotPrice(STD, WEEKDAY, 21), 100000);
});

test('biên 22:00: khung 21:00 là cao điểm, khung 22:00–23:00 giá 70.000 ₫', () => {
  assert.equal(getSlotPrice(STD, WEEKDAY, 21), 100000);
  assert.equal(getSlotPrice(STD, WEEKDAY, 22), 70000);
});

test('ngoài giờ mở cửa không có giá', () => {
  assert.equal(getSlotPrice(STD, WEEKDAY, 4), null);
  assert.equal(getSlotPrice(STD, WEEKDAY, 23), null);
});

test('Thứ Bảy và Chủ nhật cộng thêm 20%', () => {
  assert.equal(getSlotPrice(STD, SAT, 10), 72000);
  assert.equal(getSlotPrice(STD, SUN, 18), 120000);
  assert.equal(getSlotPrice(STD, SAT, 22), 84000);
  assert.equal(getSlotPrice(STD, '2026-12-11', 10), 60000, 'Thứ Sáu không phụ thu');
  assert.equal(getSlotPrice(STD, '2026-12-14', 10), 60000, 'Thứ Hai không phụ thu');
});

test('sân VIP = giá sân thường × 1,5', () => {
  assert.equal(getSlotPrice(VIP, WEEKDAY, 10), 90000);
  assert.equal(getSlotPrice(VIP, WEEKDAY, 18), 150000);
  assert.equal(getSlotPrice(VIP, WEEKDAY, 22), 105000);
  for (const hour of [5, 12, 17, 20, 22]) {
    assert.equal(getSlotPrice(VIP, WEEKDAY, hour), getSlotPrice(STD, WEEKDAY, hour) * 1.5);
  }
});

test('sân VIP cuối tuần: nhân 1,5 rồi cộng 20%', () => {
  assert.equal(getSlotPrice(VIP, SAT, 10), 108000);
  assert.equal(getSlotPrice(VIP, SUN, 19), 180000);
});

test('chưa có quy tắc VIP thì tự lấy giá sân thường × 1,5', () => {
  const onlyStandard = DEFAULT_PRICE_RULES.filter((r) => r.courtType === STD);
  assert.equal(getBasePrice(VIP, 10, onlyStandard), 90000);
  assert.equal(getSlotPrice(VIP, WEEKDAY, 18, onlyStandard), 150000);
});

test('quy tắc VIP riêng được ưu tiên hơn hệ số mặc định', () => {
  const custom = [
    ...DEFAULT_PRICE_RULES.filter((r) => r.courtType === STD),
    { id: 'x', courtType: VIP, startHour: 5, endHour: 23, price: 200000 },
  ];
  assert.equal(getSlotPrice(VIP, WEEKDAY, 10, custom), 200000);
});

test('calculateTotal cộng giá từng khung (16:00–19:00 = 60k + 100k + 100k)', () => {
  const r = calculateTotal({ courtType: STD, date: WEEKDAY, startHour: 16, endHour: 19 });
  assert.equal(r.total, 260000);
  assert.deepEqual(
    r.lines.map((l) => l.price),
    [60000, 100000, 100000],
  );
  assert.deepEqual(r.missingHours, []);
});

test('calculateTotal báo giờ chưa có giá', () => {
  const r = calculateTotal({ courtType: STD, date: WEEKDAY, startHour: 22, endHour: 24 });
  assert.deepEqual(r.missingHours, [23]);
  assert.equal(r.total, 70000);
});

test('"Giờ vắng – giá tốt": các khung giá thấp nhất trong ngày (05:00–17:00 với sân thường)', () => {
  const hours = getOffPeakHours(STD, WEEKDAY);
  assert.deepEqual(hours, [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  assert.ok(!hours.includes(17));
  assert.ok(!hours.includes(22));
});

test('giờ vắng áp dụng cả với sân VIP và ngày cuối tuần', () => {
  assert.equal(getOffPeakHours(VIP, SAT).length, 12);
});

test('giá đồng đều cả ngày thì không gắn nhãn giờ vắng', () => {
  const flat = [{ id: 'f', courtType: STD, startHour: 5, endHour: 23, price: 80000 }];
  assert.deepEqual(getOffPeakHours(STD, WEEKDAY, flat), []);
});

test('getDayPrices trả đủ 18 khung từ 05:00 đến 22:00', () => {
  const rows = getDayPrices(STD, WEEKDAY);
  assert.equal(rows.length, 18);
  assert.equal(rows[0].hour, 5);
  assert.equal(rows.at(-1).hour, 22);
});

test('findUncoveredHours phát hiện khoảng trống trong bảng giá', () => {
  assert.deepEqual(findUncoveredHours(STD), []);
  const gap = DEFAULT_PRICE_RULES.filter((r) => !(r.courtType === STD && r.startHour === 22));
  assert.deepEqual(findUncoveredHours(STD, gap), [22]);
});

test('validatePriceRule: hợp lệ', () => {
  const r = validatePriceRule({ courtType: STD, startHour: 5, endHour: 6, price: 50000 }, []);
  assert.equal(r.ok, true);
});

test('validatePriceRule: từ chối giờ sai, giá sai và khung trùng', () => {
  const existing = DEFAULT_PRICE_RULES.map((r) => ({ ...r }));
  assert.equal(validatePriceRule({ courtType: STD, startHour: 10, endHour: 9, price: 50000 }, []).ok, false);
  assert.equal(validatePriceRule({ courtType: STD, startHour: 4, endHour: 9, price: 50000 }, []).ok, false);
  assert.equal(validatePriceRule({ courtType: STD, startHour: 5, endHour: 24, price: 50000 }, []).ok, false);
  assert.equal(validatePriceRule({ courtType: STD, startHour: 5, endHour: 9, price: 0 }, []).ok, false);
  assert.equal(validatePriceRule({ courtType: STD, startHour: 5, endHour: 9, price: 55555 }, []).ok, false);
  assert.equal(validatePriceRule({ courtType: 'abc', startHour: 5, endHour: 9, price: 50000 }, []).ok, false);
  const clash = validatePriceRule({ courtType: STD, startHour: 16, endHour: 18, price: 80000 }, existing);
  assert.equal(clash.ok, false);
  assert.ok(clash.errors.startHour);
});

test('validatePriceRule: sửa chính quy tắc đó thì không tính là trùng; khác loại sân không trùng', () => {
  const existing = DEFAULT_PRICE_RULES.map((r) => ({ ...r }));
  const self = existing.find((r) => r.id === 'pr_std_2');
  assert.equal(validatePriceRule({ ...self, price: 110000 }, existing).ok, true);
  const noClashAcrossTypes = existing.filter((r) => r.courtType === STD);
  assert.equal(validatePriceRule({ courtType: VIP, startHour: 17, endHour: 22, price: 200000 }, noClashAcrossTypes).ok, true);
});

test('buildPriceBands gom các giờ cùng giá thành dải: 05–17, 17–22, 22–23', () => {
  const bands = buildPriceBands();
  assert.deepEqual(bands.map((b) => [b.startHour, b.endHour]), [[5, 17], [17, 22], [22, 23]]);
  assert.deepEqual(bands.map((b) => b.standard), [60000, 100000, 70000]);
  assert.deepEqual(bands.map((b) => b.vip), [90000, 150000, 105000]);
  assert.deepEqual(bands.map((b) => b.standardWeekend), [72000, 120000, 84000]);
  assert.deepEqual(bands.map((b) => b.vipWeekend), [108000, 180000, 126000]);
});
