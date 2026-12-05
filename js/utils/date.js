// js/utils/date.js
// Hàm thuần xử lý ngày/giờ theo GIỜ ĐỊA PHƯƠNG. Ngày được biểu diễn bằng chuỗi 'YYYY-MM-DD'.
// Không dùng new Date('YYYY-MM-DD') vì chuỗi này bị hiểu là UTC và lệch ngày ở một số múi giờ.

export const MS_PER_MINUTE = 60 * 1000;
export const MS_PER_HOUR = 60 * MS_PER_MINUTE;
export const MS_PER_DAY = 24 * MS_PER_HOUR;

export const pad = (n, width = 2) => String(n).padStart(width, '0');

/** Date → 'YYYY-MM-DD' (giờ địa phương). */
export function toDateStr(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isValidDateStr(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

/** 'YYYY-MM-DD' → Date (00:00 địa phương) hoặc null nếu không hợp lệ. */
export function parseDateStr(str) {
  if (!isValidDateStr(str)) return null;
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(dateStr, n) {
  const d = parseDateStr(dateStr);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

/** Số ngày lịch từ `from` đến `to` (to - from). */
export function diffDays(from, to) {
  const a = parseDateStr(from);
  const b = parseDateStr(to);
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / MS_PER_DAY);
}

/** 0 = Chủ nhật … 6 = Thứ Bảy. */
export function dayOfWeek(dateStr) {
  return parseDateStr(dateStr).getDay();
}

export function isWeekend(dateStr) {
  const d = dayOfWeek(dateStr);
  return d === 0 || d === 6;
}

/** Thời điểm bắt đầu của khung giờ `hour` trong ngày `dateStr`. */
export function slotDate(dateStr, hour, minute = 0) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute, 0, 0);
}

export function addMinutes(date, minutes) {
  return new Date(date.getTime() + minutes * MS_PER_MINUTE);
}

export function minutesBetween(from, to) {
  return (to.getTime() - from.getTime()) / MS_PER_MINUTE;
}

export function hoursBetween(from, to) {
  return (to.getTime() - from.getTime()) / MS_PER_HOUR;
}

/** Danh sách ngày (bao gồm cả hai đầu) từ `from` đến `to`. */
export function dateRange(from, to) {
  const out = [];
  const n = diffDays(from, to);
  for (let i = 0; i <= n; i++) out.push(addDays(from, i));
  return out;
}

/** 'YYYY-MM-DD' → 'YYYY-MM'. */
export const monthOf = (dateStr) => dateStr.slice(0, 7);

/** Cộng/trừ tháng cho chuỗi 'YYYY-MM'. */
export function addMonths(monthStr, n) {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** Chuỗi ISO (hoặc Date) → 'YYYY-MM-DD' theo giờ địa phương. */
export function isoToDateStr(iso) {
  return toDateStr(iso instanceof Date ? iso : new Date(iso));
}
