// js/views/toastView.js
// Thông báo dạng toast (thành công / lỗi / cảnh báo / thông tin). Thay cho alert().

import { esc } from '../utils/dom.js';

const ICONS = { success: '✓', error: '!', warning: '!', info: 'i' };
const MAX_VISIBLE = 4;

function region() {
  let el = document.getElementById('toast-root');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast-root';
    document.body.appendChild(el);
  }
  el.className = 'toast-region';
  el.setAttribute('aria-live', 'polite');
  return el;
}

/**
 * @param {string} message
 * @param {'success'|'error'|'warning'|'info'} type
 * @param {{duration?: number}} options  duration (ms); 0 = không tự đóng
 */
export function showToast(message, type = 'success', { duration } = {}) {
  const host = region();
  while (host.children.length >= MAX_VISIBLE) host.firstElementChild.remove();

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.innerHTML =
    `<span class="toast__icon" aria-hidden="true">${ICONS[type] || 'i'}</span>` +
    `<span class="toast__text">${esc(message)}</span>` +
    '<button type="button" class="toast__close" aria-label="Đóng thông báo">×</button>';

  const dismiss = () => toast.remove();
  toast.querySelector('.toast__close').addEventListener('click', dismiss);
  host.appendChild(toast);

  const ms = duration ?? (type === 'error' || type === 'warning' ? 6500 : 4200);
  if (ms > 0) setTimeout(dismiss, ms);
  return dismiss;
}

export const toast = {
  success: (message, options) => showToast(message, 'success', options),
  error: (message, options) => showToast(message, 'error', options),
  warning: (message, options) => showToast(message, 'warning', options),
  info: (message, options) => showToast(message, 'info', options),
};
