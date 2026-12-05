// js/utils/dom.js
// Tiện ích DOM dùng trong view/controller. Mọi dữ liệu người dùng đưa vào HTML phải đi qua esc().

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escape ký tự đặc biệt HTML (chống XSS khi ghép chuỗi). */
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ESCAPES[ch]);

export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => Array.from(root.querySelectorAll(selector));

/** Chữ cái đầu của họ tên cho ảnh đại diện. */
export function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/);
  return (parts[parts.length - 1][0] || '?').toUpperCase();
}

export function debounce(fn, wait = 150) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

/** Cuộn mượt tới phần tử (tôn trọng prefers-reduced-motion qua CSS scroll-behavior). */
export function scrollToElement(el) {
  if (el) el.scrollIntoView({ block: 'start' });
}

/** Biểu tượng SVG dùng chung (không dùng emoji để hiển thị đồng nhất trên mọi thiết bị). */
export const ICONS = {
  shuttle:
    '<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4v14M10 6l3 12M22 6l-3 12M7 9l5 9M25 9l-5 9"/><circle cx="16" cy="25" r="4.5" fill="currentColor" stroke="none"/></svg>',
  calendar:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="empty__icon"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>',
  search:
    '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="empty__icon"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
};
