// js/utils/format.js
// Định dạng hiển thị theo chuẩn Việt Nam. Tự cài đặt (không phụ thuộc Intl/ICU) để kết quả
// luôn giống nhau trên mọi trình duyệt và trong Node.js.

import { pad, parseDateStr } from './date.js';

const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const WEEKDAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** 60000 → '60.000 ₫' */
export function formatMoney(amount) {
  const n = Math.round(Number(amount) || 0);
  const digits = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${n < 0 ? '-' : ''}${digits} ₫`;
}

/** Rút gọn cho trục biểu đồ: 1.500.000 → '1,5 tr', 60.000 → '60k'. */
export function formatCompactMoney(amount) {
  const n = Math.round(Number(amount) || 0);
  if (Math.abs(n) >= 1_000_000) return `${trimDecimal(n / 1_000_000)} tr`;
  if (Math.abs(n) >= 1000) return `${trimDecimal(n / 1000)}k`;
  return String(n);
}

function trimDecimal(value) {
  return String(Math.round(value * 10) / 10).replace('.', ',');
}

/** '2026-12-08' → '08/12/2026' */
export function formatDate(dateStr) {
  if (!parseDateStr(dateStr)) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

/** '2026-12-08' → 'Thứ Ba, 08/12/2026' */
export function formatDateLong(dateStr) {
  const d = parseDateStr(dateStr);
  if (!d) return '';
  return `${WEEKDAYS[d.getDay()]}, ${formatDate(dateStr)}`;
}

/** 'CN', 'T2' … 'T7' */
export function weekdayShort(dateStr) {
  const d = parseDateStr(dateStr);
  return d ? WEEKDAYS_SHORT[d.getDay()] : '';
}

/** '2026-12-08' → '08/12' */
export function formatDayMonth(dateStr) {
  return parseDateStr(dateStr) ? `${dateStr.slice(8)}/${dateStr.slice(5, 7)}` : '';
}

/** Đọc ngày người dùng gõ 'dd/mm/yyyy' (cũng nhận d/m/yyyy, dấu - hoặc .) → 'YYYY-MM-DD'; sai định dạng → null. */
export function parseDisplayDate(text) {
  const m = /^\s*(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\s*$/.exec(String(text || ''));
  if (!m) return null;
  const iso = `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  return parseDateStr(iso) ? iso : null;
}

export function weekdayName(dateStr) {
  const d = parseDateStr(dateStr);
  return d ? WEEKDAYS[d.getDay()] : '';
}

/** ISO/Date → 'dd/mm/yyyy HH:mm' (giờ địa phương). */
export function formatDateTime(value) {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 5 → '05:00' */
export const formatHour = (hour) => `${pad(hour)}:00`;

/** (17, 19) → '17:00 – 19:00' */
export const formatTimeRange = (startHour, endHour) => `${formatHour(startHour)} – ${formatHour(endHour)}`;

/** 0.456 → '45,6%' */
export function formatPercent(ratio, digits = 0) {
  return `${(ratio * 100).toFixed(digits).replace('.', ',')}%`;
}

/** 2 → '2 giờ' */
export const formatDuration = (hours) => `${hours} giờ`;

/** mm:ss cho đồng hồ đếm ngược. */
export function formatCountdown(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

/** 26.5 giờ → '1 ngày 2 giờ'; 5.25 giờ → '5 giờ 15 phút'; 0.5 giờ → '30 phút'. */
export function formatLeadTime(hours) {
  const totalMinutes = Math.max(0, Math.floor(hours * 60));
  const days = Math.floor(totalMinutes / 1440);
  const h = Math.floor((totalMinutes % 1440) / 60);
  const m = totalMinutes % 60;
  if (days > 0) return h > 0 ? `${days} ngày ${h} giờ` : `${days} ngày`;
  if (h > 0) return m > 0 ? `${h} giờ ${m} phút` : `${h} giờ`;
  return `${m} phút`;
}
