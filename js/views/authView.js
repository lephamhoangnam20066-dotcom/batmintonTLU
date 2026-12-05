// js/views/authView.js
// Biểu mẫu đăng nhập, đăng ký và hồ sơ cá nhân. View chỉ dựng HTML và chuyển sự kiện submit cho controller.

import { DEMO_ACCOUNTS } from '../config.js';
import { esc } from '../utils/dom.js';
import { fieldHtml } from './formView.js';

const errorBox = '<div class="form-error" role="alert"></div>';

export function renderLoginForm(form) {
  form.innerHTML =
    errorBox +
    fieldHtml({ id: 'email', label: 'Email', type: 'email', required: true, autocomplete: 'username', placeholder: 'ten@example.com' }) +
    fieldHtml({ id: 'password', label: 'Mật khẩu', type: 'password', required: true, autocomplete: 'current-password', password: true }) +
    '<button type="submit" class="btn btn--primary btn--lg btn--block">Đăng nhập</button>';
}

export function renderDemoBox(host) {
  host.innerHTML = `
    <p><strong>Tài khoản demo</strong> (bấm để điền sẵn):</p>
    <div class="btn-group">
      <button type="button" class="btn btn--outline btn--sm" data-demo="customer">Khách hàng</button>
      <button type="button" class="btn btn--outline btn--sm" data-demo="admin">Quản trị viên</button>
    </div>
    <p class="muted" style="margin:10px 0 0;font-size:.82rem">
      Khách: <code>${esc(DEMO_ACCOUNTS.customer.email)}</code> / <code>${esc(DEMO_ACCOUNTS.customer.password)}</code><br>
      Admin: <code>${esc(DEMO_ACCOUNTS.admin.email)}</code> / <code>${esc(DEMO_ACCOUNTS.admin.password)}</code>
    </p>`;
}

export function fillLogin(form, { email, password }) {
  form.elements.email.value = email;
  form.elements.password.value = password;
  form.elements.password.focus();
}

export function renderRegisterForm(form) {
  form.innerHTML =
    errorBox +
    fieldHtml({ id: 'fullName', label: 'Họ và tên', required: true, autocomplete: 'name', placeholder: 'Nguyễn Văn A' }) +
    '<div class="form-row">' +
    fieldHtml({ id: 'email', label: 'Email', type: 'email', required: true, autocomplete: 'email', placeholder: 'ten@example.com' }) +
    fieldHtml({ id: 'phone', label: 'Số điện thoại', type: 'tel', required: true, autocomplete: 'tel', placeholder: '09xxxxxxxx', hint: '10 chữ số, bắt đầu bằng 0', attrs: 'inputmode="numeric" maxlength="10"' }) +
    '</div>' +
    fieldHtml({ id: 'password', label: 'Mật khẩu', type: 'password', required: true, autocomplete: 'new-password', hint: 'Ít nhất 8 ký tự, gồm cả chữ và số', password: true }) +
    fieldHtml({ id: 'confirmPassword', label: 'Nhập lại mật khẩu', type: 'password', required: true, autocomplete: 'new-password', password: true }) +
    '<button type="submit" class="btn btn--primary btn--lg btn--block">Tạo tài khoản</button>';
}

export function renderProfileForm(form, user) {
  form.innerHTML =
    errorBox +
    fieldHtml({ id: 'pf-email', name: 'email', label: 'Email (không thể thay đổi)', type: 'email', value: user.email, readonly: true }) +
    fieldHtml({ id: 'pf-fullName', name: 'fullName', label: 'Họ và tên', value: user.fullName, required: true, autocomplete: 'name' }) +
    fieldHtml({ id: 'pf-phone', name: 'phone', label: 'Số điện thoại', type: 'tel', value: user.phone, required: true, autocomplete: 'tel', hint: '10 chữ số, bắt đầu bằng 0', attrs: 'inputmode="numeric" maxlength="10"' }) +
    '<button type="submit" class="btn btn--primary">Lưu thay đổi</button>';
}

export function renderPasswordForm(form) {
  form.innerHTML =
    errorBox +
    fieldHtml({ id: 'pw-current', name: 'currentPassword', label: 'Mật khẩu hiện tại', type: 'password', required: true, autocomplete: 'current-password', password: true }) +
    fieldHtml({ id: 'pw-new', name: 'newPassword', label: 'Mật khẩu mới', type: 'password', required: true, autocomplete: 'new-password', hint: 'Ít nhất 8 ký tự, gồm cả chữ và số', password: true }) +
    fieldHtml({ id: 'pw-confirm', name: 'confirmPassword', label: 'Nhập lại mật khẩu mới', type: 'password', required: true, autocomplete: 'new-password', password: true }) +
    '<button type="submit" class="btn btn--primary">Đổi mật khẩu</button>';
}

/** Gắn submit cho form; handler nhận (form, submitButton). */
export function onSubmit(form, handler) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    handler(form, form.querySelector('button[type="submit"]'));
  });
}
