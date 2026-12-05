// js/controllers/profileController.js
// Hồ sơ cá nhân: sửa họ tên, số điện thoại và đổi mật khẩu.

import { UserModel } from '../models/User.js';
import { validatePasswordChange, validateProfile } from '../services/validationService.js';
import { sha256Hex } from '../utils/hash.js';
import { onSubmit, renderPasswordForm, renderProfileForm } from '../views/authView.js';
import { bindPasswordToggles, clearErrors, readForm, setBusy, showErrors, showFormError } from '../views/formView.js';
import { renderHeader } from '../views/layoutView.js';
import { toast } from '../views/toastView.js';

export function init({ user, root }) {
  const profileForm = document.getElementById('profile-form');
  const passwordForm = document.getElementById('password-form');
  renderProfileForm(profileForm, user);
  renderPasswordForm(passwordForm);
  bindPasswordToggles(document);

  onSubmit(profileForm, (form, button) => {
    clearErrors(form);
    const values = readForm(form);
    const check = validateProfile(values);
    if (!check.ok) return showErrors(form, check.errors);
    setBusy(button, true);
    const updated = UserModel.update(user.id, {
      fullName: values.fullName.replace(/\s+/g, ' '),
      phone: values.phone,
    });
    setBusy(button, false);
    if (!updated) {
      showFormError(form, 'Không tìm thấy tài khoản. Vui lòng đăng nhập lại.');
      return;
    }
    renderHeader({ user: updated, root, active: '' });
    toast.success('Đã cập nhật hồ sơ cá nhân.');
  });

  onSubmit(passwordForm, async (form, button) => {
    clearErrors(form);
    const values = readForm(form);
    const check = validatePasswordChange(values);
    if (!check.ok) return showErrors(form, check.errors);
    setBusy(button, true);
    try {
      const current = UserModel.findById(user.id);
      if (!current || current.passwordHash !== (await sha256Hex(values.currentPassword))) {
        showErrors(form, { currentPassword: 'Mật khẩu hiện tại không đúng.' });
        return;
      }
      UserModel.update(user.id, { passwordHash: await sha256Hex(values.newPassword) });
      form.reset();
      toast.success('Đổi mật khẩu thành công.');
    } catch (error) {
      console.error(error);
      showFormError(form, 'Không thể đổi mật khẩu lúc này. Vui lòng thử lại.');
    } finally {
      setBusy(button, false);
    }
  });
}
