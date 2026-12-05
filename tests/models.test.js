// tests/models.test.js – kiểm tra lớp Model bằng localStorage giả lập trong bộ nhớ.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';

class MemoryStorage {
  #map = new Map();
  getItem(k) { return this.#map.has(k) ? this.#map.get(k) : null; }
  setItem(k, v) { this.#map.set(k, String(v)); }
  removeItem(k) { this.#map.delete(k); }
  clear() { this.#map.clear(); }
}
globalThis.localStorage = new MemoryStorage();
globalThis.sessionStorage = new MemoryStorage();

const { UserModel } = await import('../js/models/User.js');
const { CourtModel } = await import('../js/models/Court.js');
const { PriceRuleModel } = await import('../js/models/PriceRule.js');
const { BookingModel } = await import('../js/models/Booking.js');
const { ensureSeeded, resetDemoData } = await import('../js/models/Database.js');
const { sha256Hex } = await import('../js/utils/hash.js');
const { DEMO_ACCOUNTS } = await import('../js/config.js');

beforeEach(() => localStorage.clear());

test('lần chạy đầu tự tạo dữ liệu mẫu, lần sau không ghi đè', async () => {
  assert.equal(await ensureSeeded(new Date(2026, 11, 7, 10)), true);
  assert.equal(CourtModel.all().length, 6);
  assert.equal(PriceRuleModel.all().length, 6);
  assert.ok(BookingModel.all().length >= 30);
  CourtModel.update('court_1', { name: 'Sân Đã Đổi' });
  assert.equal(await ensureSeeded(new Date(2026, 11, 7, 10)), false);
  assert.equal(CourtModel.findById('court_1').name, 'Sân Đã Đổi');
});

test('tài khoản demo lưu mật khẩu đã băm SHA-256, không lưu mật khẩu gốc', async () => {
  await ensureSeeded();
  const raw = localStorage.getItem('btl_users');
  assert.ok(!raw.includes(DEMO_ACCOUNTS.admin.password));
  assert.ok(!raw.includes(DEMO_ACCOUNTS.customer.password));
  const admin = UserModel.findByEmail('ADMIN@batmintontl.vn');
  assert.equal(admin.role, 'admin');
  assert.equal(admin.passwordHash, await sha256Hex(DEMO_ACCOUNTS.admin.password));
  assert.equal(UserModel.toPublic(admin).passwordHash, undefined);
});

test('phiên đăng nhập: đặt, đọc, xóa', async () => {
  await ensureSeeded();
  assert.equal(UserModel.getCurrentUser(), null);
  UserModel.setSession('u_demo');
  assert.equal(UserModel.getCurrentUser().email, DEMO_ACCOUNTS.customer.email);
  UserModel.clearSession();
  assert.equal(UserModel.getCurrentUser(), null);
});

test('User.create / update', async () => {
  await ensureSeeded();
  const u = UserModel.create({ fullName: 'Test', email: 't@example.com', phone: '0900000000', role: 'customer', passwordHash: 'x' });
  assert.ok(u.id.startsWith('u_'));
  assert.equal(UserModel.update(u.id, { fullName: 'Đổi tên' }).fullName, 'Đổi tên');
  assert.equal(UserModel.findById(u.id).fullName, 'Đổi tên');
  assert.equal(UserModel.update('nope', {}), null);
});

test('Court: thêm, sửa, xóa', async () => {
  await ensureSeeded();
  const c = CourtModel.create({ name: '  Sân 7 ', type: 'standard' });
  assert.equal(c.name, 'Sân 7');
  assert.equal(c.status, 'active');
  CourtModel.update(c.id, { status: 'maintenance' });
  assert.equal(CourtModel.findById(c.id).status, 'maintenance');
  CourtModel.remove(c.id);
  assert.equal(CourtModel.findById(c.id), null);
  assert.equal(CourtModel.all().length, 6);
});

test('PriceRule: thêm, sửa, xóa', async () => {
  await ensureSeeded();
  const r = PriceRuleModel.create({ courtType: 'standard', startHour: 5, endHour: 6, price: 1000 });
  PriceRuleModel.update(r.id, { price: 2000 });
  assert.equal(PriceRuleModel.findById(r.id).price, 2000);
  PriceRuleModel.remove(r.id);
  assert.equal(PriceRuleModel.all().length, 6);
});

test('Booking: save thêm mới hoặc thay thế theo id; lọc theo người dùng', async () => {
  await ensureSeeded();
  const before = BookingModel.all().length;
  const mine = BookingModel.listByUser('u_demo');
  assert.ok(mine.length >= 6);
  const first = mine[0];
  BookingModel.save({ ...first, status: 'cancelled' });
  assert.equal(BookingModel.all().length, before);
  assert.equal(BookingModel.findById(first.id).status, 'cancelled');
  BookingModel.save({ ...first, id: 'NEW', code: 'NEW' });
  assert.equal(BookingModel.all().length, before + 1);
});

test('dữ liệu hỏng trong localStorage không làm sập model', () => {
  localStorage.setItem('btl_courts', '{không phải json');
  assert.deepEqual(CourtModel.all(), []);
});

test('resetDemoData đặt lại dữ liệu và đăng xuất', async () => {
  await ensureSeeded();
  UserModel.setSession('u_demo');
  CourtModel.remove('court_1');
  await resetDemoData();
  assert.equal(CourtModel.all().length, 6);
  assert.equal(UserModel.getCurrentUser(), null);
});
