// js/views/modalView.js
// Hộp thoại (modal) tự làm: có bẫy phím Tab, đóng bằng Esc/nhấp nền, trả focus khi đóng.
// confirmDialog() thay thế cho confirm() của trình duyệt.

import { esc } from '../utils/dom.js';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const stack = [];
let uidCounter = 0;

function syncBodyLock() {
  document.body.classList.toggle('is-modal-open', stack.length > 0);
}

/**
 * Mở modal.
 * @param {{title:string, content?:string, footer?:string, size?:'sm'|'md'|'lg', dismissible?:boolean, onClose?:Function, initialFocus?:string}} options
 * @returns {{el:HTMLElement, body:HTMLElement, footer:HTMLElement, close:Function, setTitle:Function, setContent:Function, setFooter:Function, onClose:Function}}
 */
export function openModal({ title, content = '', footer = '', size = 'md', dismissible = true, onClose, initialFocus } = {}) {
  const opener = document.activeElement;
  const id = `modal-${++uidCounter}`;
  const closeHandlers = onClose ? [onClose] : [];

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML =
    `<div class="modal modal--${size}" role="dialog" aria-modal="true" aria-labelledby="${id}-title">` +
    '<div class="modal__head">' +
    `<h2 class="modal__title" id="${id}-title">${esc(title)}</h2>` +
    (dismissible ? '<button type="button" class="modal__close" aria-label="Đóng hộp thoại">×</button>' : '') +
    '</div>' +
    `<div class="modal__body">${content}</div>` +
    `<div class="modal__foot">${footer}</div>` +
    '</div>';

  const dialog = backdrop.querySelector('.modal');
  const body = backdrop.querySelector('.modal__body');
  const foot = backdrop.querySelector('.modal__foot');
  let closed = false;

  const api = {
    el: dialog,
    body,
    footer: foot,
    setTitle: (text) => { backdrop.querySelector('.modal__title').textContent = text; },
    setContent: (html) => { body.innerHTML = html; },
    setFooter: (html) => { foot.innerHTML = html; },
    onClose: (fn) => closeHandlers.push(fn),
    close() {
      if (closed) return;
      closed = true;
      const index = stack.indexOf(api);
      if (index >= 0) stack.splice(index, 1);
      backdrop.remove();
      syncBodyLock();
      closeHandlers.forEach((fn) => fn());
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus();
    },
  };

  backdrop.addEventListener('mousedown', (event) => {
    if (dismissible && event.target === backdrop) api.close();
  });
  backdrop.addEventListener('click', (event) => {
    if (event.target.closest('.modal__close')) api.close();
    if (event.target.closest('[data-modal-close]')) api.close();
  });
  backdrop.addEventListener('keydown', (event) => {
    if (stack[stack.length - 1] !== api) return;
    if (event.key === 'Escape' && dismissible) {
      event.stopPropagation();
      api.close();
    } else if (event.key === 'Tab') {
      const items = Array.from(dialog.querySelectorAll(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  });

  stack.push(api);
  document.body.appendChild(backdrop);
  syncBodyLock();

  const target =
    (initialFocus && dialog.querySelector(initialFocus)) ||
    dialog.querySelector('[data-autofocus]') ||
    dialog.querySelector('.modal__foot .btn--primary, .modal__foot .btn--danger') ||
    dialog.querySelector(FOCUSABLE) ||
    dialog;
  if (target === dialog) dialog.setAttribute('tabindex', '-1');
  target.focus();
  return api;
}

/**
 * Hộp xác nhận tự làm (thay confirm()). Trả về Promise<boolean>.
 * @param {{title:string, message:string, confirmText?:string, cancelText?:string, tone?:'primary'|'danger', messageIsHtml?:boolean}} options
 */
export function confirmDialog({ title, message, confirmText = 'Xác nhận', cancelText = 'Quay lại', tone = 'primary', messageIsHtml = false }) {
  return new Promise((resolve) => {
    let answer = false;
    const modal = openModal({
      title,
      size: 'sm',
      content: `<div class="confirm__message">${messageIsHtml ? message : `<p>${esc(message)}</p>`}</div>`,
      footer:
        `<button type="button" class="btn btn--ghost" data-answer="no">${esc(cancelText)}</button>` +
        `<button type="button" class="btn ${tone === 'danger' ? 'btn--danger' : 'btn--primary'}" data-answer="yes">${esc(confirmText)}</button>`,
      onClose: () => resolve(answer),
    });
    modal.el.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-answer]');
      if (!btn) return;
      answer = btn.dataset.answer === 'yes';
      modal.close();
    });
    // Mặc định focus vào nút an toàn ("Quay lại") khi thao tác nguy hiểm.
    if (tone === 'danger') modal.el.querySelector('[data-answer="no"]').focus();
  });
}
