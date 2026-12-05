// tests/validationService.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidEmail,
  isValidPassword,
  isValidPhone,
  validateCourt,
  validateLogin,
  validatePasswordChange,
  validateProfile,
  validateRegistration,
} from '../js/services/validationService.js';

test('email hợp lệ / không hợp lệ', () => {
  for (const ok of ['a@b.vn', 'khach@batmintontl.vn', 'ten.ho+tag@mail.example.com']) assert.equal(isValidEmail(ok), true, ok);
  for (const bad of ['', 'abc', 'a@b', 'a@b.', '@b.vn', 'a b@c.vn', 'a@@b.vn', 'a@b.c']) assert.equal(isValidEmail(bad), false, bad);
});

test('SĐT Việt Nam: đúng 10 số và bắt đầu bằng 0', () => {
  for (const ok of ['0912345678', '0356444555', '0000000000']) assert.equal(isValidPhone(ok), true, ok);
  for (const bad of ['', '912345678', '09123456789', '091234567', '1912345678', '+84912345678', '09123 45678', '091234567a']) {
    assert.equal(isValidPhone(bad), false, bad);
  }
});

test('mật khẩu ≥ 8 ký tự, có chữ và số', () => {
  for (const ok of ['Admin@123', 'abcdefg1', '12345678a', 'Khach@123']) assert.equal(isValidPassword(ok), true, ok);
  for (const bad of ['', 'abc123', 'abcdefgh', '12345678', 'Ab1', '!!!!!!!!']) assert.equal(isValidPassword(bad), false, bad);
});

const valid = {
  fullName: 'Nguyễn Văn A',
  email: 'a@example.com',
  phone: '0912345678',
  password: 'Matkhau123',
  confirmPassword: 'Matkhau123',
};

test('đăng ký hợp lệ', () => {
  const r = validateRegistration(valid, ['khac@example.com']);
  assert.equal(r.ok, true);
  assert.deepEqual(r.errors, {});
});

test('đăng ký: báo lỗi từng trường', () => {
  const r = validateRegistration({ fullName: ' ', email: 'abc', phone: '123', password: 'abc', confirmPassword: '' }, []);
  assert.equal(r.ok, false);
  assert.ok(r.errors.fullName && r.errors.email && r.errors.phone && r.errors.password);
});

test('đăng ký: email trùng (không phân biệt hoa/thường) và mật khẩu nhập lại không khớp', () => {
  const dup = validateRegistration(valid, ['A@Example.com']);
  assert.match(dup.errors.email, /đã được đăng ký/);
  const mismatch = validateRegistration({ ...valid, confirmPassword: 'Khac12345' }, []);
  assert.match(mismatch.errors.confirmPassword, /không khớp/);
});

test('đăng nhập: cần email hợp lệ và mật khẩu', () => {
  assert.equal(validateLogin({ email: 'a@b.vn', password: 'x' }).ok, true);
  assert.equal(validateLogin({ email: '', password: '' }).ok, false);
  assert.ok(validateLogin({ email: 'a@b.vn', password: '' }).errors.password);
});

test('hồ sơ: họ tên và SĐT', () => {
  assert.equal(validateProfile({ fullName: 'Trần B', phone: '0987654321' }).ok, true);
  assert.ok(validateProfile({ fullName: 'T', phone: '0987654321' }).errors.fullName);
  assert.ok(validateProfile({ fullName: 'Trần B', phone: '987654321' }).errors.phone);
});

test('đổi mật khẩu: khớp, đủ mạnh và khác mật khẩu cũ', () => {
  const ok = validatePasswordChange({ currentPassword: 'Cu12345678', newPassword: 'Moi12345678', confirmPassword: 'Moi12345678' });
  assert.equal(ok.ok, true);
  assert.ok(validatePasswordChange({ currentPassword: '', newPassword: 'Moi12345678', confirmPassword: 'Moi12345678' }).errors.currentPassword);
  assert.ok(validatePasswordChange({ currentPassword: 'Cu12345678', newPassword: 'yeu', confirmPassword: 'yeu' }).errors.newPassword);
  assert.ok(validatePasswordChange({ currentPassword: 'Cu12345678', newPassword: 'Cu12345678', confirmPassword: 'Cu12345678' }).errors.newPassword);
  assert.ok(validatePasswordChange({ currentPassword: 'Cu12345678', newPassword: 'Moi12345678', confirmPassword: 'Khac12345678' }).errors.confirmPassword);
});

test('sân: tên bắt buộc, không trùng, loại và trạng thái hợp lệ', () => {
  const others = [{ name: 'Sân 1' }, { name: 'Sân VIP 1' }];
  assert.equal(validateCourt({ name: 'Sân 5', type: 'standard', status: 'active' }, others).ok, true);
  assert.ok(validateCourt({ name: '', type: 'standard', status: 'active' }, others).errors.name);
  assert.ok(validateCourt({ name: ' sân 1 ', type: 'standard', status: 'active' }, others).errors.name, 'trùng tên không phân biệt hoa/thường');
  assert.ok(validateCourt({ name: 'Sân 6', type: 'abc', status: 'active' }, others).errors.type);
  assert.ok(validateCourt({ name: 'Sân 6', type: 'vip', status: 'broken' }, others).errors.status);
});
