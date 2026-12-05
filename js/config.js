// js/config.js
// ─────────────────────────────────────────────────────────────────────────────
// TOÀN BỘ QUY TẮC NGHIỆP VỤ nằm ở đây để dễ chỉnh sửa.
// File này không phụ thuộc DOM/localStorage nên dùng được cả trong unit test.
// ─────────────────────────────────────────────────────────────────────────────

export const CONFIG = Object.freeze({
  appName: 'BatmintonTL',

  // Giờ hoạt động & khung giờ (mỗi khung = 60 phút, tính theo giờ bắt đầu: 5 → 05:00–06:00)
  openHour: 5,
  closeHour: 23,
  slotMinutes: 60,

  // Giới hạn khi đặt sân
  maxSlotsPerBooking: 3, // tối đa 3 khung liên tiếp trên cùng một sân
  maxAdvanceDays: 14, // chỉ đặt trước tối đa 14 ngày (tính theo ngày lịch)

  // Giá
  weekendSurchargeRate: 0.2, // Thứ Bảy, Chủ nhật +20%
  vipPriceMultiplier: 1.5, // Sân VIP = giá sân thường × 1,5

  // Hủy sân & hoàn tiền (tính theo số giờ còn lại tới giờ bắt đầu)
  refund: Object.freeze({
    fullRefundHours: 24, // >= 24 giờ: hoàn 100%
    partialRefundHours: 2, // >= 2 giờ và < 24 giờ: hoàn 50%; < 2 giờ: không cho hủy
    partialRefundRate: 0.5,
  }),

  // Vòng đời đơn
  paymentTimeoutMinutes: 15, // đơn chuyển khoản "Chờ thanh toán" quá 15 phút → tự hủy
  noShowGraceMinutes: 15, // quá 15 phút sau giờ bắt đầu mà chưa check-in → "Vắng mặt"

  // Giao diện
  lifecycleTickSeconds: 20, // chu kỳ tự cập nhật trạng thái đơn khi đang mở trang
  searchPageSize: 9, // số kết quả "Tìm nhanh" hiển thị mỗi lần

  // Thông tin chuyển khoản (mô phỏng)
  bank: Object.freeze({
    bankName: 'Ngân hàng MB (mô phỏng)',
    accountNumber: '0123 456 789',
    accountHolder: 'BATMINTONTL',
  }),
});

// ── Hằng số dùng chung ───────────────────────────────────────────────────────
export const COURT_TYPE = Object.freeze({ STANDARD: 'standard', VIP: 'vip' });
export const COURT_TYPE_LABELS = Object.freeze({ standard: 'Sân thường', vip: 'Sân VIP' });

export const COURT_STATUS = Object.freeze({ ACTIVE: 'active', MAINTENANCE: 'maintenance' });
export const COURT_STATUS_LABELS = Object.freeze({ active: 'Hoạt động', maintenance: 'Bảo trì' });

export const ROLE = Object.freeze({ ADMIN: 'admin', CUSTOMER: 'customer' });

export const BOOKING_STATUS = Object.freeze({
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  CHECKED_IN: 'checked_in',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  NO_SHOW: 'no_show',
});

export const BOOKING_STATUS_LABELS = Object.freeze({
  pending: 'Chờ thanh toán',
  confirmed: 'Đã xác nhận',
  checked_in: 'Đã check-in',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
  no_show: 'Vắng mặt',
});

export const PAYMENT_METHOD = Object.freeze({ TRANSFER: 'transfer', CASH: 'cash' });
export const PAYMENT_METHOD_LABELS = Object.freeze({
  transfer: 'Chuyển khoản (QR)',
  cash: 'Trả tiền tại sân',
});

export const SLOT_STATE = Object.freeze({
  FREE: 'free',
  BOOKED: 'booked',
  PAST: 'past',
  MAINTENANCE: 'maintenance',
});

// ── Bảng giá mặc định (₫/giờ, ngày thường) ───────────────────────────────────
// Sân VIP = giá sân thường × vipPriceMultiplier. Quản trị viên có thể chỉnh trong trang "Bảng giá".
const STANDARD_TIERS = [
  { startHour: 5, endHour: 17, price: 60000, label: 'Giờ thường' },
  { startHour: 17, endHour: 22, price: 100000, label: 'Giờ cao điểm' },
  { startHour: 22, endHour: 23, price: 70000, label: 'Giờ khuya' },
];

export const DEFAULT_PRICE_RULES = Object.freeze([
  ...STANDARD_TIERS.map((t, i) => ({ id: `pr_std_${i + 1}`, courtType: COURT_TYPE.STANDARD, ...t })),
  ...STANDARD_TIERS.map((t, i) => ({
    id: `pr_vip_${i + 1}`,
    courtType: COURT_TYPE.VIP,
    ...t,
    price: Math.round(t.price * CONFIG.vipPriceMultiplier),
  })),
]);

// ── Tài khoản demo (hiển thị ở trang đăng nhập & README) ─────────────────────
export const DEMO_ACCOUNTS = Object.freeze({
  admin: Object.freeze({ email: 'admin@batmintontl.vn', password: 'Admin@123' }),
  customer: Object.freeze({ email: 'khach@batmintontl.vn', password: 'Khach@123' }),
});

// ── Khóa localStorage ────────────────────────────────────────────────────────
export const STORAGE_KEYS = Object.freeze({
  users: 'btl_users',
  courts: 'btl_courts',
  priceRules: 'btl_price_rules',
  bookings: 'btl_bookings',
  session: 'btl_session',
  seeded: 'btl_seeded_v1',
  pendingSelection: 'btl_pending_selection', // sessionStorage: lựa chọn đang dở khi chuyển sang đăng nhập
});
