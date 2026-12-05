// js/services/validationService.js
// Kiểm tra dữ liệu biểu mẫu (đăng ký, đăng nhập, hồ sơ, sân). Hàm thuần.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^0\d{9}$/; // SĐT Việt Nam: 10 chữ số, bắt đầu bằng 0

export const isValidEmail = (email) => typeof email === 'string' && EMAIL_RE.test(email.trim());
export const isValidPhone = (phone) => typeof phone === 'string' && PHONE_RE.test(phone.trim());

/** Mật khẩu ≥ 8 ký tự, có ít nhất 1 chữ cái và 1 chữ số. */
export function isValidPassword(password) {
  return typeof password === 'string' && password.length >= 8 && /[A-Za-zÀ-ỹ]/.test(password) && /\d/.test(password);
}

export function validateFullName(name) {
  const value = (name || '').trim().replace(/\s+/g, ' ');
  if (value.length < 2) return 'Vui lòng nhập họ tên (ít nhất 2 ký tự).';
  if (value.length > 60) return 'Họ tên tối đa 60 ký tự.';
  return null;
}

export function validateEmailField(email) {
  if (!email || !email.trim()) return 'Vui lòng nhập email.';
  if (!isValidEmail(email)) return 'Email không hợp lệ (ví dụ: ten@example.com).';
  return null;
}

export function validatePhoneField(phone) {
  if (!phone || !phone.trim()) return 'Vui lòng nhập số điện thoại.';
  if (!isValidPhone(phone)) return 'Số điện thoại phải gồm 10 chữ số và bắt đầu bằng số 0.';
  return null;
}

export function validatePasswordField(password) {
  if (!password) return 'Vui lòng nhập mật khẩu.';
  if (password.length < 8) return 'Mật khẩu phải có ít nhất 8 ký tự.';
  if (!isValidPassword(password)) return 'Mật khẩu phải có cả chữ cái và chữ số.';
  return null;
}

const compact = (errors) => {
  const out = {};
  for (const [key, value] of Object.entries(errors)) if (value) out[key] = value;
  return out;
};

/**
 * @param {{fullName:string,email:string,phone:string,password:string,confirmPassword:string}} form
 * @param {string[]} existingEmails  email đã tồn tại (so sánh không phân biệt hoa/thường)
 * @returns {{ok:boolean, errors:Record<string,string>}}
 */
export function validateRegistration(form, existingEmails = []) {
  const errors = compact({
    fullName: validateFullName(form.fullName),
    email: validateEmailField(form.email),
    phone: validatePhoneField(form.phone),
    password: validatePasswordField(form.password),
  });
  if (!errors.email && existingEmails.some((e) => e.toLowerCase() === form.email.trim().toLowerCase())) {
    errors.email = 'Email này đã được đăng ký.';
  }
  if (!errors.password && form.password !== form.confirmPassword) {
    errors.confirmPassword = 'Mật khẩu nhập lại không khớp.';
  } else if (!form.confirmPassword && !errors.confirmPassword) {
    errors.confirmPassword = 'Vui lòng nhập lại mật khẩu.';
  }
  return { ok: Object.keys(errors).length === 0, errors };
}

export function validateLogin(form) {
  const errors = compact({
    email: validateEmailField(form.email),
    password: form.password ? null : 'Vui lòng nhập mật khẩu.',
  });
  return { ok: Object.keys(errors).length === 0, errors };
}

export function validateProfile(form) {
  const errors = compact({ fullName: validateFullName(form.fullName), phone: validatePhoneField(form.phone) });
  return { ok: Object.keys(errors).length === 0, errors };
}

/** @param {{currentPassword:string,newPassword:string,confirmPassword:string}} form */
export function validatePasswordChange(form) {
  const errors = compact({
    currentPassword: form.currentPassword ? null : 'Vui lòng nhập mật khẩu hiện tại.',
    newPassword: validatePasswordField(form.newPassword),
  });
  if (!errors.newPassword && form.newPassword === form.currentPassword) {
    errors.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  }
  if (!errors.newPassword && form.newPassword !== form.confirmPassword) {
    errors.confirmPassword = 'Mật khẩu nhập lại không khớp.';
  }
  return { ok: Object.keys(errors).length === 0, errors };
}

/** Kiểm tra dữ liệu sân (thêm/sửa). `others` = các sân khác để kiểm tra trùng tên. */
export function validateCourt(form, others = []) {
  const errors = {};
  const name = (form.name || '').trim();
  if (name.length < 2) errors.name = 'Vui lòng nhập tên sân (ít nhất 2 ký tự).';
  else if (name.length > 40) errors.name = 'Tên sân tối đa 40 ký tự.';
  else if (others.some((c) => c.name.trim().toLowerCase() === name.toLowerCase())) errors.name = 'Tên sân đã tồn tại.';
  if (!['standard', 'vip'].includes(form.type)) errors.type = 'Vui lòng chọn loại sân.';
  if (!['active', 'maintenance'].includes(form.status)) errors.status = 'Vui lòng chọn trạng thái.';
  return { ok: Object.keys(errors).length === 0, errors };
}
