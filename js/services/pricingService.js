// js/services/pricingService.js
// Tính giá sân. Hàm thuần: không đụng DOM, không đụng localStorage.

import { CONFIG, COURT_TYPE, DEFAULT_PRICE_RULES } from '../config.js';
import { isWeekend } from '../utils/date.js';
import { formatHour } from '../utils/format.js';

/** Tìm quy tắc giá áp dụng cho (loại sân, giờ bắt đầu khung). Khung [startHour, endHour). */
export function findPriceRule(rules, courtType, hour) {
  return rules.find((r) => r.courtType === courtType && hour >= r.startHour && hour < r.endHour) || null;
}

/**
 * Giá nền (ngày thường) của một khung giờ.
 * Sân VIP: dùng quy tắc VIP nếu có; nếu chưa khai báo thì = giá sân thường × hệ số VIP.
 * Trả về null nếu không có giá cho khung giờ này.
 */
export function getBasePrice(courtType, hour, rules = DEFAULT_PRICE_RULES, cfg = CONFIG) {
  const direct = findPriceRule(rules, courtType, hour);
  if (direct) return direct.price;
  if (courtType === COURT_TYPE.VIP) {
    const standard = findPriceRule(rules, COURT_TYPE.STANDARD, hour);
    if (standard) return Math.round(standard.price * cfg.vipPriceMultiplier);
  }
  return null;
}

/** Giá thực tế của một khung giờ trong một ngày cụ thể (đã cộng phụ thu cuối tuần). */
export function getSlotPrice(courtType, dateStr, hour, rules = DEFAULT_PRICE_RULES, cfg = CONFIG) {
  const base = getBasePrice(courtType, hour, rules, cfg);
  if (base === null) return null;
  return isWeekend(dateStr) ? Math.round(base * (1 + cfg.weekendSurchargeRate)) : base;
}

/**
 * Tổng tiền cho các khung [startHour, endHour) của một sân.
 * @returns {{ total:number, lines:{hour:number, price:number}[], missingHours:number[] }}
 */
export function calculateTotal({ courtType, date, startHour, endHour }, rules = DEFAULT_PRICE_RULES, cfg = CONFIG) {
  const lines = [];
  const missingHours = [];
  let total = 0;
  for (let hour = startHour; hour < endHour; hour++) {
    const price = getSlotPrice(courtType, date, hour, rules, cfg);
    if (price === null) {
      missingHours.push(hour);
    } else {
      lines.push({ hour, price });
      total += price;
    }
  }
  return { total, lines, missingHours };
}

/** Bảng giá từng giờ trong ngày: [{hour, price|null}] cho mọi khung từ giờ mở đến giờ đóng cửa. */
export function getDayPrices(courtType, dateStr, rules = DEFAULT_PRICE_RULES, cfg = CONFIG) {
  const out = [];
  for (let hour = cfg.openHour; hour < cfg.closeHour; hour++) {
    out.push({ hour, price: getSlotPrice(courtType, dateStr, hour, rules, cfg) });
  }
  return out;
}

/**
 * Các khung "Giờ vắng – giá tốt": khung có giá THẤP NHẤT trong ngày của loại sân đó.
 * Nếu cả ngày chỉ có một mức giá thì không có giờ vắng.
 */
export function getOffPeakHours(courtType, dateStr, rules = DEFAULT_PRICE_RULES, cfg = CONFIG) {
  const priced = getDayPrices(courtType, dateStr, rules, cfg).filter((p) => p.price !== null);
  if (priced.length === 0) return [];
  const prices = priced.map((p) => p.price);
  const min = Math.min(...prices);
  if (min === Math.max(...prices)) return [];
  return priced.filter((p) => p.price === min).map((p) => p.hour);
}

/**
 * Gom bảng giá thành các "dải giờ" liên tiếp có cùng mức giá để hiển thị công khai.
 * @returns {{startHour:number,endHour:number,standard:number|null,vip:number|null,standardWeekend:number|null,vipWeekend:number|null}[]}
 */
export function buildPriceBands(rules = DEFAULT_PRICE_RULES, cfg = CONFIG) {
  const weekend = (price) => (price === null ? null : Math.round(price * (1 + cfg.weekendSurchargeRate)));
  const bands = [];
  for (let hour = cfg.openHour; hour < cfg.closeHour; hour++) {
    const standard = getBasePrice(COURT_TYPE.STANDARD, hour, rules, cfg);
    const vip = getBasePrice(COURT_TYPE.VIP, hour, rules, cfg);
    const last = bands[bands.length - 1];
    if (last && last.standard === standard && last.vip === vip) {
      last.endHour = hour + 1;
    } else {
      bands.push({ startHour: hour, endHour: hour + 1, standard, vip, standardWeekend: weekend(standard), vipWeekend: weekend(vip) });
    }
  }
  return bands;
}

/** Những giờ mở cửa chưa có giá (kể cả sau khi áp dụng quy tắc dự phòng của VIP). */
export function findUncoveredHours(courtType, rules = DEFAULT_PRICE_RULES, cfg = CONFIG) {
  const out = [];
  for (let hour = cfg.openHour; hour < cfg.closeHour; hour++) {
    if (getBasePrice(courtType, hour, rules, cfg) === null) out.push(hour);
  }
  return out;
}

/**
 * Kiểm tra một quy tắc giá khi thêm/sửa.
 * @param {{id?:string, courtType:string, startHour:number, endHour:number, price:number}} rule
 * @returns {{ok:boolean, errors:Record<string,string>}}
 */
export function validatePriceRule(rule, rules = [], cfg = CONFIG) {
  const errors = {};
  const isType = Object.values(COURT_TYPE).includes(rule.courtType);
  if (!isType) errors.courtType = 'Vui lòng chọn loại sân.';

  const startOk = Number.isInteger(rule.startHour) && rule.startHour >= cfg.openHour && rule.startHour < cfg.closeHour;
  const endOk = Number.isInteger(rule.endHour) && rule.endHour > cfg.openHour && rule.endHour <= cfg.closeHour;
  if (!startOk) errors.startHour = `Giờ bắt đầu phải từ ${formatHour(cfg.openHour)} đến ${formatHour(cfg.closeHour - 1)}.`;
  if (!endOk) errors.endHour = `Giờ kết thúc phải từ ${formatHour(cfg.openHour + 1)} đến ${formatHour(cfg.closeHour)}.`;
  if (startOk && endOk && rule.endHour <= rule.startHour) errors.endHour = 'Giờ kết thúc phải sau giờ bắt đầu.';

  if (!Number.isFinite(rule.price) || rule.price <= 0) {
    errors.price = 'Giá phải là số lớn hơn 0.';
  } else if (rule.price % 1000 !== 0) {
    errors.price = 'Giá nên là bội số của 1.000 ₫.';
  }

  if (!errors.startHour && !errors.endHour && !errors.courtType) {
    const clash = rules.find(
      (r) => r.id !== rule.id && r.courtType === rule.courtType && r.startHour < rule.endHour && rule.startHour < r.endHour,
    );
    if (clash) {
      errors.startHour = `Trùng với khung ${formatHour(clash.startHour)} – ${formatHour(clash.endHour)} đã có giá.`;
    }
  }
  return { ok: Object.keys(errors).length === 0, errors };
}
