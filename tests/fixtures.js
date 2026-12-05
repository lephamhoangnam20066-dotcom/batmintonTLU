// tests/fixtures.js – dữ liệu dùng chung cho các bộ test (không chứa test).
import { BOOKING_STATUS as S, COURT_STATUS, COURT_TYPE, DEFAULT_PRICE_RULES } from '../js/config.js';

/** Thứ Hai 07/12/2026 10:00 (giờ địa phương). Thứ Bảy/Chủ nhật gần nhất: 12/12 và 13/12. */
export const NOW = new Date(2026, 11, 7, 10, 0, 0);
export const TODAY = '2026-12-07';

export const makeCourts = () => [
  { id: 'c1', name: 'Sân 1', type: COURT_TYPE.STANDARD, status: COURT_STATUS.ACTIVE },
  { id: 'c2', name: 'Sân 2', type: COURT_TYPE.STANDARD, status: COURT_STATUS.ACTIVE },
  { id: 'c3', name: 'Sân 3', type: COURT_TYPE.STANDARD, status: COURT_STATUS.ACTIVE },
  { id: 'c4', name: 'Sân 4', type: COURT_TYPE.STANDARD, status: COURT_STATUS.ACTIVE },
  { id: 'v1', name: 'Sân VIP 1', type: COURT_TYPE.VIP, status: COURT_STATUS.ACTIVE },
  { id: 'v2', name: 'Sân VIP 2', type: COURT_TYPE.VIP, status: COURT_STATUS.ACTIVE },
];

export const rules = DEFAULT_PRICE_RULES.map((r) => ({ ...r }));

let counter = 0;
export function makeBooking(overrides = {}) {
  counter += 1;
  const base = {
    id: `BTL-20261201-${String(counter).padStart(4, '0')}`,
    code: `BTL-20261201-${String(counter).padStart(4, '0')}`,
    userId: 'u1',
    customerName: 'Nguyễn Văn A',
    customerPhone: '0912345678',
    courtId: 'c1',
    courtName: 'Sân 1',
    courtType: COURT_TYPE.STANDARD,
    date: '2026-12-08',
    startHour: 17,
    endHour: 18,
    amount: 100000,
    paidAmount: 100000,
    refundAmount: 0,
    paymentMethod: 'transfer',
    status: S.CONFIRMED,
    createdAt: new Date(2026, 11, 7, 9, 0, 0).toISOString(),
    expiresAt: null,
    confirmedAt: null,
    paidAt: null,
    checkedInAt: null,
    completedAt: null,
    cancelledAt: null,
    cancelReason: null,
    cancelledBy: null,
  };
  return { ...base, ...overrides };
}

export const ctxOf = (bookings = [], courts = makeCourts(), now = NOW) => ({ courts, bookings, rules, now });
