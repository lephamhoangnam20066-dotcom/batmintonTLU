// js/views/adminView.js
// Hiển thị khu vực quản trị: bảng sân, bảng giá, bảng đơn đặt và các biểu mẫu thêm/sửa.

import {
  BOOKING_STATUS as S,
  BOOKING_STATUS_LABELS,
  CONFIG,
  COURT_STATUS,
  COURT_STATUS_LABELS,
  COURT_TYPE,
  COURT_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
} from '../config.js';
import { ICONS, esc } from '../utils/dom.js';
import { formatDate, formatDateTime, formatHour, formatMoney, formatTimeRange, parseDisplayDate } from '../utils/format.js';
import { clearErrors, fieldHtml, readForm, showErrors } from './formView.js';
import { openModal } from './modalView.js';
import { statusBadge } from './bookingView.js';

const typeTag = (type) => `<span class="tag${type === COURT_TYPE.VIP ? ' tag--vip' : ''}">${esc(COURT_TYPE_LABELS[type] || type)}</span>`;

// ── Quản lý sân ──────────────────────────────────────────────────────────────
/**
 * @param {HTMLElement} host
 * @param {{court:object, openBookings:number}[]} rows
 */
export function renderCourtTable(host, rows) {
  if (rows.length === 0) {
    host.innerHTML = `<div class="empty">${ICONS.calendar}<h3>Chưa có sân nào</h3><p>Bấm “Thêm sân” để tạo sân đầu tiên.</p></div>`;
    return;
  }
  host.innerHTML =
    '<div class="card table-card"><div class="table-scroll"><table class="table">' +
    '<thead><tr><th>Tên sân</th><th>Loại sân</th><th>Trạng thái</th><th>Đơn sắp tới</th><th>Thao tác</th></tr></thead><tbody>' +
    rows
      .map(({ court: c, openBookings }) => {
        const maint = c.status === COURT_STATUS.MAINTENANCE;
        return (
          `<tr data-id="${esc(c.id)}">` +
          `<td><strong>${esc(c.name)}</strong>${c.note ? `<span class="table__sub">${esc(c.note)}</span>` : ''}</td>` +
          `<td>${typeTag(c.type)}</td>` +
          `<td><span class="badge badge--${c.status}">${esc(COURT_STATUS_LABELS[c.status])}</span></td>` +
          `<td>${openBookings}</td>` +
          '<td><div class="actions">' +
          '<button type="button" class="btn btn--outline btn--sm" data-action="edit">Sửa</button>' +
          `<button type="button" class="btn btn--ghost btn--sm" data-action="toggle">${maint ? 'Mở lại hoạt động' : 'Chuyển bảo trì'}</button>` +
          '<button type="button" class="btn btn--danger-outline btn--sm" data-action="delete">Xóa</button>' +
          '</div></td></tr>'
        );
      })
      .join('') +
    '</tbody></table></div></div>';
}

/** Ủy quyền sự kiện cho nút trong bảng: handler(action, id). */
export function bindRowActions(host, handler) {
  host.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-action]');
    const row = event.target.closest('[data-id]');
    if (btn && row && !btn.disabled) handler(btn.dataset.action, row.dataset.id);
  });
}

/**
 * Hộp thoại thêm/sửa sân.
 * @param {{court?:object, onSubmit:(values:object)=>{ok:boolean, errors?:object}}} options
 */
export function openCourtForm({ court, onSubmit }) {
  const editing = Boolean(court);
  const modal = openModal({
    title: editing ? `Sửa ${court.name}` : 'Thêm sân mới',
    size: 'sm',
    content:
      '<form id="court-form" novalidate><div class="form-error" role="alert"></div>' +
      fieldHtml({ id: 'cf-name', name: 'name', label: 'Tên sân', value: court?.name ?? '', required: true, attrs: 'maxlength="40" data-autofocus' }) +
      fieldHtml({
        id: 'cf-type', name: 'type', label: 'Loại sân', value: court?.type ?? COURT_TYPE.STANDARD, required: true,
        options: Object.entries(COURT_TYPE_LABELS).map(([value, label]) => ({ value, label })),
      }) +
      fieldHtml({
        id: 'cf-status', name: 'status', label: 'Trạng thái', value: court?.status ?? COURT_STATUS.ACTIVE, required: true,
        options: Object.entries(COURT_STATUS_LABELS).map(([value, label]) => ({ value, label })),
        hint: 'Sân bảo trì không cho khách đặt.',
      }) +
      fieldHtml({ id: 'cf-note', name: 'note', label: 'Ghi chú', type: 'textarea', value: court?.note ?? '' }) +
      '</form>',
    footer:
      '<button type="button" class="btn btn--ghost" data-modal-close>Hủy bỏ</button>' +
      `<button type="submit" form="court-form" class="btn btn--primary">${editing ? 'Lưu thay đổi' : 'Thêm sân'}</button>`,
  });
  const form = modal.el.querySelector('#court-form');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearErrors(form);
    const result = onSubmit(readForm(form));
    if (result.ok) modal.close();
    else showErrors(form, result.errors || {});
  });
  return modal;
}

// ── Bảng giá ────────────────────────────────────────────────────────────────
/**
 * @param {HTMLElement} host
 * @param {{rules:object[], gaps:{standard:number[], vip:number[]}}} model
 */
export function renderPriceTables(host, { rules, gaps }) {
  const weekendRate = Math.round(CONFIG.weekendSurchargeRate * 100);
  const block = (type) => {
    const list = rules.filter((r) => r.courtType === type).sort((a, b) => a.startHour - b.startHour);
    const rows = list.length
      ? list
          .map(
            (r) =>
              `<tr data-id="${esc(r.id)}"><td><strong>${formatTimeRange(r.startHour, r.endHour)}</strong>${r.label ? `<span class="table__sub">${esc(r.label)}</span>` : ''}</td>` +
              `<td class="money"><strong>${formatMoney(r.price)}</strong></td>` +
              `<td class="money">${formatMoney(Math.round(r.price * (1 + CONFIG.weekendSurchargeRate)))}</td>` +
              '<td><div class="actions"><button type="button" class="btn btn--outline btn--sm" data-action="edit">Sửa</button>' +
              '<button type="button" class="btn btn--danger-outline btn--sm" data-action="delete">Xóa</button></div></td></tr>',
          )
          .join('')
      : '<tr><td colspan="4" class="muted">Chưa có khung giá nào.</td></tr>';
    const gap = gaps[type] || [];
    const gapNote = gap.length
      ? `<div class="notice notice--warning" role="status">Chưa có giá cho: ${gap.map(formatHour).join(', ')} — khách sẽ không đặt được các khung này.</div>`
      : '';
    const vipNote =
      type === COURT_TYPE.VIP
        ? `<p class="muted" style="font-size:.88rem">Giờ nào chưa khai báo giá VIP riêng sẽ tự tính = giá sân thường × ${String(CONFIG.vipPriceMultiplier).replace('.', ',')}.</p>`
        : '';
    return (
      `<section class="card card--pad" aria-labelledby="pt-${type}"><h2 class="card__title" id="pt-${type}">${esc(COURT_TYPE_LABELS[type])}</h2>${vipNote}${gapNote}` +
      '<div class="table-scroll"><table class="table" style="min-width:520px">' +
      `<thead><tr><th>Khung giờ</th><th>Giá / giờ (T2–T6)</th><th>Cuối tuần (+${weekendRate}%)</th><th>Thao tác</th></tr></thead><tbody>${rows}</tbody></table></div></section>`
    );
  };
  host.innerHTML = block(COURT_TYPE.STANDARD) + block(COURT_TYPE.VIP);
}

/**
 * Hộp thoại thêm/sửa khung giá.
 * @param {{rule?:object, onSubmit:(values:object)=>{ok:boolean, errors?:object}}} options
 */
export function openPriceForm({ rule, onSubmit }) {
  const editing = Boolean(rule);
  const startOptions = [];
  const endOptions = [];
  for (let h = CONFIG.openHour; h < CONFIG.closeHour; h++) startOptions.push({ value: h, label: formatHour(h) });
  for (let h = CONFIG.openHour + 1; h <= CONFIG.closeHour; h++) endOptions.push({ value: h, label: formatHour(h) });
  const modal = openModal({
    title: editing ? 'Sửa khung giá' : 'Thêm khung giá',
    size: 'sm',
    content:
      '<form id="price-form" novalidate><div class="form-error" role="alert"></div>' +
      fieldHtml({
        id: 'pf-type', name: 'courtType', label: 'Loại sân', value: rule?.courtType ?? COURT_TYPE.STANDARD, required: true,
        options: Object.entries(COURT_TYPE_LABELS).map(([value, label]) => ({ value, label })),
      }) +
      '<div class="form-row">' +
      fieldHtml({ id: 'pf-start', name: 'startHour', label: 'Từ giờ', value: rule?.startHour ?? CONFIG.openHour, required: true, options: startOptions }) +
      fieldHtml({ id: 'pf-end', name: 'endHour', label: 'Đến giờ', value: rule?.endHour ?? CONFIG.openHour + 1, required: true, options: endOptions }) +
      '</div>' +
      fieldHtml({ id: 'pf-price', name: 'price', label: 'Giá mỗi giờ (₫, ngày thường)', type: 'number', value: rule?.price ?? '', required: true, attrs: 'min="1000" step="1000" inputmode="numeric"', hint: 'Cuối tuần tự cộng thêm 20%.' }) +
      fieldHtml({ id: 'pf-label', name: 'label', label: 'Tên khung (tùy chọn)', value: rule?.label ?? '', placeholder: 'Ví dụ: Giờ cao điểm' }) +
      '</form>',
    footer:
      '<button type="button" class="btn btn--ghost" data-modal-close>Hủy bỏ</button>' +
      `<button type="submit" form="price-form" class="btn btn--primary">${editing ? 'Lưu thay đổi' : 'Thêm khung giá'}</button>`,
  });
  const form = modal.el.querySelector('#price-form');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearErrors(form);
    const result = onSubmit(readForm(form));
    if (result.ok) modal.close();
    else showErrors(form, result.errors || {});
  });
  return modal;
}

// ── Đơn đặt ─────────────────────────────────────────────────────────────────
export function initBookingFilters({ date, statusOptions }) {
  document.getElementById('f-date').value = formatDate(date);
  document.getElementById('f-status').innerHTML = statusOptions
    .map((o) => `<option value="${esc(o.value)}">${esc(o.label)}</option>`)
    .join('');
}

/** Đọc bộ lọc; ngày gõ 'dd/mm/yyyy' được đổi sang 'YYYY-MM-DD' (rỗng nếu chưa hợp lệ, kèm báo lỗi tại ô nhập). */
export function readBookingFilters() {
  const dateInput = document.getElementById('f-date');
  const raw = dateInput.value.trim();
  const date = parseDisplayDate(raw) || '';
  const invalid = raw !== '' && !date;
  dateInput.closest('.field').classList.toggle('field--error', invalid);
  dateInput.setAttribute('aria-invalid', String(invalid));
  document.getElementById('f-date-error').textContent = invalid ? 'Nhập ngày theo dạng dd/mm/yyyy.' : '';
  return {
    date,
    dateInvalid: invalid,
    status: document.getElementById('f-status').value,
    query: document.getElementById('f-query').value,
  };
}

/** Đặt lại ô ngày (nhận 'YYYY-MM-DD'). */
export function setBookingFilterDate(date) {
  document.getElementById('f-date').value = formatDate(date);
}

export function bindBookingFilters(handler) {
  const form = document.getElementById('booking-filters');
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('input', () => handler(false));
  form.addEventListener('change', () => handler(false));
  document.getElementById('f-today').addEventListener('click', () => handler(true));
}

export function renderBookingSummary(host, { total, revenue, byStatus }) {
  const pills = Object.values(S)
    .filter((s) => byStatus[s])
    .map((s) => `<span class="pill">${esc(BOOKING_STATUS_LABELS[s])}: <strong>${byStatus[s]}</strong></span>`)
    .join('');
  host.innerHTML = `<span class="pill">Số đơn: <strong>${total}</strong></span>${pills}<span class="pill">Doanh thu (đã thu − hoàn): <strong class="money">${formatMoney(revenue)}</strong></span>`;
}

/**
 * @param {HTMLElement} host
 * @param {{booking:object, canConfirm:boolean, canCheckIn:boolean, checkInHint:string, canComplete:boolean, canCancel:boolean}[]} items
 * @param {{message:string}} empty
 */
export function renderBookingTable(host, items, empty) {
  if (items.length === 0) {
    host.innerHTML = `<div class="empty">${ICONS.search}<h3>Không có đơn phù hợp</h3><p>${esc(empty.message)}</p></div>`;
    return;
  }
  host.innerHTML =
    '<div class="card table-card"><div class="table-scroll"><table class="table" style="min-width:900px">' +
    '<thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>Sân</th><th>Ngày · giờ</th><th>Tổng tiền</th><th>Thanh toán</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>' +
    items
      .map(({ booking: b, canConfirm, canCheckIn, checkInHint, canComplete, canCancel }) => {
        const paid = (b.paidAmount || 0) >= b.amount;
        return (
          `<tr data-id="${esc(b.id)}">` +
          `<td><strong class="nowrap">${esc(b.code)}</strong><span class="table__sub">Tạo ${esc(formatDateTime(b.createdAt))}</span></td>` +
          `<td>${esc(b.customerName)}<span class="table__sub">${esc(b.customerPhone)}</span></td>` +
          `<td>${esc(b.courtName)}</td>` +
          `<td class="nowrap">${esc(formatDate(b.date))}<span class="table__sub">${formatTimeRange(b.startHour, b.endHour)}</span></td>` +
          `<td class="money">${formatMoney(b.amount)}${b.refundAmount ? `<span class="table__sub">Hoàn ${formatMoney(b.refundAmount)}</span>` : ''}</td>` +
          `<td>${esc(PAYMENT_METHOD_LABELS[b.paymentMethod] || '—')}<span class="table__sub">${paid ? 'Đã thanh toán' : 'Chưa thanh toán'}</span></td>` +
          `<td>${statusBadge(b.status)}</td>` +
          '<td><div class="actions">' +
          (canConfirm ? '<button type="button" class="btn btn--primary btn--sm" data-action="confirm">Xác nhận TT</button>' : '') +
          (canCheckIn ? '<button type="button" class="btn btn--primary btn--sm" data-action="checkin">Check-in</button>' : '') +
          (canComplete ? '<button type="button" class="btn btn--outline btn--sm" data-action="complete">Hoàn thành</button>' : '') +
          '<button type="button" class="btn btn--ghost btn--sm" data-action="detail">Chi tiết</button>' +
          (canCancel ? '<button type="button" class="btn btn--danger-outline btn--sm" data-action="cancel">Hủy</button>' : '') +
          `</div>${!canCheckIn && checkInHint ? `<span class="table__sub">${esc(checkInHint)}</span>` : ''}</td></tr>`
        );
      })
      .join('') +
    '</tbody></table></div></div>';
}
