// js/views/formView.js
// Dựng ô nhập, đọc giá trị và hiển thị lỗi cho biểu mẫu. Chỉ lo hiển thị.

import { esc } from '../utils/dom.js';

/**
 * HTML cho một ô nhập. `options` (cho <select>): [{value,label}].
 */
export function fieldHtml({
  id, name = id, label, type = 'text', value = '', required = false, hint = '', placeholder = '',
  autocomplete = '', options = null, attrs = '', wide = false, readonly = false, password = false,
}) {
  const describedBy = `${id}-error${hint ? ` ${id}-hint` : ''}`;
  const common =
    `id="${id}" name="${name}" aria-describedby="${describedBy}"${required ? ' required aria-required="true"' : ''}` +
    `${autocomplete ? ` autocomplete="${autocomplete}"` : ''}${readonly ? ' readonly' : ''} ${attrs}`;
  let control;
  if (options) {
    control =
      `<select ${common}>` +
      options.map((o) => `<option value="${esc(o.value)}"${String(o.value) === String(value) ? ' selected' : ''}>${esc(o.label)}</option>`).join('') +
      '</select>';
  } else if (type === 'textarea') {
    control = `<textarea ${common} rows="3" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`;
  } else {
    control = `<input type="${type}" ${common} value="${esc(value)}" placeholder="${esc(placeholder)}">`;
  }
  if (password) {
    control =
      `<div class="password-wrap">${control}` +
      `<button type="button" class="password-wrap__toggle" data-toggle-password="${id}" aria-label="Hiện mật khẩu" aria-pressed="false">Hiện</button></div>`;
  }
  return (
    `<div class="field${wide ? ' field--wide' : ''}" data-field="${name}">` +
    `<label for="${id}">${esc(label)}${required ? ' <span class="field__req" aria-hidden="true">*</span>' : ''}</label>` +
    control +
    (hint ? `<span class="field__hint" id="${id}-hint">${esc(hint)}</span>` : '') +
    `<span class="field__error" id="${id}-error" role="alert"></span>` +
    '</div>'
  );
}

/** Đọc giá trị biểu mẫu thành object (không tự trim mật khẩu). */
export function readForm(form) {
  const values = {};
  for (const [key, value] of new FormData(form).entries()) {
    values[key] = typeof value === 'string' && !/password/i.test(key) ? value.trim() : value;
  }
  return values;
}

export function clearErrors(form) {
  form.querySelectorAll('.field--error').forEach((el) => el.classList.remove('field--error'));
  form.querySelectorAll('.field__error').forEach((el) => { el.textContent = ''; });
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  const summary = form.querySelector('.form-error');
  if (summary) summary.textContent = '';
}

/** Hiển thị lỗi theo từng trường và đưa focus về trường lỗi đầu tiên. */
export function showErrors(form, errors) {
  clearErrors(form);
  let first = null;
  for (const [name, message] of Object.entries(errors)) {
    const wrap = form.querySelector(`[data-field="${name}"]`);
    if (!wrap) continue;
    wrap.classList.add('field--error');
    const slot = wrap.querySelector('.field__error');
    if (slot) slot.textContent = message;
    const input = wrap.querySelector('input, select, textarea');
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      if (!first) first = input;
    }
  }
  if (first) first.focus();
}

export function showFormError(form, message) {
  const summary = form.querySelector('.form-error');
  if (summary) summary.textContent = message;
}

export function setBusy(button, busy) {
  if (!button) return;
  button.disabled = busy;
  button.classList.toggle('is-loading', busy);
}

/** Gắn nút Hiện/Ẩn mật khẩu (ủy quyền sự kiện). */
export function bindPasswordToggles(root = document) {
  root.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-toggle-password]');
    if (!btn) return;
    const input = root.querySelector(`#${btn.dataset.togglePassword}`) || document.getElementById(btn.dataset.togglePassword);
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Ẩn' : 'Hiện';
    btn.setAttribute('aria-pressed', String(show));
    btn.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
  });
}
