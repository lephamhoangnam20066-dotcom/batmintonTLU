// js/controllers/authController.js
// Đăng ký, đăng nhập, đăng xuất và phân quyền truy cập trang.

import { DEMO_ACCOUNTS, ROLE } from '../config.js';
import { UserModel } from '../models/User.js';
import { validateLogin, validateRegistration } from '../services/validationService.js';
import { sha256Hex } from '../utils/hash.js';
import { fillLogin, onSubmit, renderDemoBox, renderLoginForm, renderRegisterForm } from '../views/authView.js';
import { bindPasswordToggles, clearErrors, readForm, setBusy, showErrors, showFormError } from '../views/formView.js';
import { toast } from '../views/toastView.js';
import { getRoot, setFlash } from './context.js';

/** Đường dẫn trang hiện tại tính từ thư mục gốc của site (vd: "history.html", "admin/bookings.html"). */
function currentPagePath(root) {
  const parts = window.location.pathname.split('/').filter(Boolean);
  const take = root ? 2 : 1;
  return parts.slice(-take).join('/') + window.location.search;
}

/** Chỉ chấp nhận đường dẫn tương đối trong site để tránh chuyển hướng ra ngoài. */
export function safeRedirectTarget(target) {
  if (typeof target !== 'string' || !target) return null;
  if (!/^[\w\-./]+(\?[\w\-.%=&]*)?(#[\w\-]*)?$/.test(target)) return null;
  if (target.startsWith('/') || target.includes('..') || target.includes('//')) return null;
  return target;
}

/**
 * Kiểm tra quyền truy cập trang; chuyển hướng nếu không đủ quyền.
 * @param {'public'|'guest'|'auth'|'admin'} access
 * @returns {boolean} true nếu được phép ở lại trang
 */
export function guardPage(access, user, root) {
  if (access === 'auth' && !user) {
    window.location.replace(`${root}login.html?redirect=${encodeURIComponent(currentPagePath(root))}`);
    return false;
  }
  if (access === 'admin') {
    if (!user) {
      window.location.replace(`${root}login.html?redirect=${encodeURIComponent(currentPagePath(root))}`);
      return false;
    }
    if (user.role !== ROLE.ADMIN) {
      setFlash('Bạn không có quyền truy cập khu vực quản trị.', 'error');
      window.location.replace(`${root}index.html`);
      return false;
    }
  }
  if (access === 'guest' && user) {
    window.location.replace(user.role === ROLE.ADMIN ? `${root}admin/dashboard.html` : `${root}index.html`);
    return false;
  }
  return true;
}

function afterAuth(user) {
  const isAdmin = user.role === ROLE.ADMIN;
  const requested = safeRedirectTarget(new URLSearchParams(window.location.search).get('redirect'));
  const allowed = requested && (isAdmin || !requested.startsWith('admin/'));
  const fallback = isAdmin ? 'admin/dashboard.html' : 'index.html';
  window.location.assign(`${getRoot()}${allowed ? requested : fallback}`);
}

export function logout() {
  UserModel.clearSession();
  setFlash('Bạn đã đăng xuất.', 'info');
  window.location.assign(`${getRoot()}index.html`);
}

export function initLogin() {
  const form = document.getElementById('login-form');
  renderLoginForm(form);
  renderDemoBox(document.getElementById('demo-box'));
  bindPasswordToggles(document);

  document.getElementById('demo-box').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-demo]');
    if (btn) fillLogin(form, DEMO_ACCOUNTS[btn.dataset.demo]);
  });

  onSubmit(form, async (f, button) => {
    clearErrors(f);
    const values = readForm(f);
    const check = validateLogin(values);
    if (!check.ok) return showErrors(f, check.errors);

    setBusy(button, true);
    try {
      const user = UserModel.findByEmail(values.email);
      const hash = await sha256Hex(values.password);
      if (!user || user.passwordHash !== hash) {
        showFormError(f, 'Email hoặc mật khẩu không đúng.');
        return;
      }
      UserModel.setSession(user.id);
      setFlash(`Xin chào ${user.fullName}!`, 'success');
      afterAuth(user);
    } catch (error) {
      console.error(error);
      showFormError(f, 'Không thể đăng nhập lúc này. Vui lòng thử lại.');
    } finally {
      setBusy(button, false);
    }
  });
}

export function initRegister() {
  const form = document.getElementById('register-form');
  renderRegisterForm(form);
  bindPasswordToggles(document);

  onSubmit(form, async (f, button) => {
    clearErrors(f);
    const values = readForm(f);
    const existing = UserModel.all().map((u) => u.email);
    const check = validateRegistration(values, existing);
    if (!check.ok) return showErrors(f, check.errors);

    setBusy(button, true);
    try {
      const user = UserModel.create({
        fullName: values.fullName.replace(/\s+/g, ' '),
        email: values.email.toLowerCase(),
        phone: values.phone,
        role: ROLE.CUSTOMER,
        passwordHash: await sha256Hex(values.password),
      });
      UserModel.setSession(user.id);
      setFlash('Đăng ký thành công! Chào mừng bạn đến với BatmintonTL.', 'success');
      afterAuth(user);
    } catch (error) {
      console.error(error);
      toast.error('Không thể tạo tài khoản lúc này. Vui lòng thử lại.');
    } finally {
      setBusy(button, false);
    }
  });
}
