// js/views/bookingView.js
// Hiển thị đặt sân: hộp thoại xác nhận, thanh toán chuyển khoản (QR giả lập), đặt thành công,
// lịch sử đặt sân và chi tiết đơn. View chỉ dựng HTML và chuyển sự kiện cho controller.

import {
  BOOKING_STATUS as S,
  BOOKING_STATUS_LABELS,
  CONFIG,
  COURT_TYPE_LABELS,
  PAYMENT_METHOD as PM,
  PAYMENT_METHOD_LABELS,
} from '../config.js';
import { ICONS, esc } from '../utils/dom.js';
import { fakeQrSvg } from '../utils/fakeQr.js';
import {
  formatCountdown, formatDate, formatDateLong, formatDateTime, formatLeadTime, formatMoney, formatTimeRange,
} from '../utils/format.js';
import { openModal } from './modalView.js';

// ── Thành phần nhỏ dùng chung ────────────────────────────────────────────────
export const statusBadge = (status) =>
  `<span class="badge badge--${esc(status)}">${esc(BOOKING_STATUS_LABELS[status] || status)}</span>`;

export function paymentText(booking) {
  const method = PAYMENT_METHOD_LABELS[booking.paymentMethod] || '—';
  const paid = (booking.paidAmount || 0) >= booking.amount && booking.amount > 0;
  return `${method} · ${paid ? 'đã thanh toán' : 'chưa thanh toán'}`;
}

const courtLine = (b) =>
  `${esc(b.courtName)} <span class="tag${b.courtType === 'vip' ? ' tag--vip' : ''}">${esc(COURT_TYPE_LABELS[b.courtType] || '')}</span>`;

// ── Hộp thoại xác nhận đặt sân ───────────────────────────────────────────────
function checkoutHtml(summary) {
  const lines = summary.lines
    .map((l) => `<li><span>${formatTimeRange(l.hour, l.hour + 1)}</span><span class="money">${formatMoney(l.price)}</span></li>`)
    .join('');
  return `
    <form id="checkout-form" novalidate>
      <div class="form-error" role="alert" id="checkout-error"></div>
      <dl class="kv">
        <div><dt>Sân</dt><dd>${esc(summary.courtName)} <span class="tag${summary.courtType === 'vip' ? ' tag--vip' : ''}">${esc(COURT_TYPE_LABELS[summary.courtType])}</span></dd></div>
        <div><dt>Ngày chơi</dt><dd>${esc(formatDateLong(summary.date))}</dd></div>
        <div><dt>Khung giờ</dt><dd>${formatTimeRange(summary.startHour, summary.endHour)} (${summary.endHour - summary.startHour} giờ)</dd></div>
        <div><dt>Người đặt</dt><dd>${esc(summary.customerName)} · ${esc(summary.customerPhone)}</dd></div>
      </dl>
      <ul class="price-lines" aria-label="Chi tiết giá từng khung">${lines}</ul>
      <dl class="kv"><div class="kv__total"><dt>Tổng tiền</dt><dd class="money">${formatMoney(summary.total)}</dd></div></dl>
      <fieldset class="radio-cards">
        <legend class="field__label" style="margin-bottom:8px">Phương thức thanh toán</legend>
        <label class="radio-card">
          <input type="radio" name="payment" value="${PM.TRANSFER}" checked>
          <span class="radio-card__body"><strong>Chuyển khoản (mã QR)</strong><span>Thanh toán trong ${CONFIG.paymentTimeoutMinutes} phút để giữ chỗ, quá hạn đơn tự hủy.</span></span>
        </label>
        <label class="radio-card">
          <input type="radio" name="payment" value="${PM.CASH}">
          <span class="radio-card__body"><strong>Trả tiền tại sân</strong><span>Đơn được xác nhận ngay. Thanh toán khi đến sân, check-in trong ${CONFIG.noShowGraceMinutes} phút đầu giờ.</span></span>
        </label>
      </fieldset>
    </form>`;
}

/**
 * Mở hộp thoại xác nhận đặt sân.
 * @param {object} summary  {courtName, courtType, date, startHour, endHour, lines, total, customerName, customerPhone}
 * @param {{onConfirm:(method:string)=>void, onClose?:Function}} handlers
 */
export function openCheckoutModal(summary, handlers) {
  const modal = openModal({
    title: 'Xác nhận đặt sân',
    content: checkoutHtml(summary),
    footer:
      '<button type="button" class="btn btn--ghost" data-modal-close>Quay lại</button>' +
      '<button type="button" class="btn btn--primary" data-action="confirm">Xác nhận đặt sân</button>',
    onClose: handlers.onClose,
  });
  const confirmBtn = modal.el.querySelector('[data-action="confirm"]');
  const submit = () => {
    const method = modal.el.querySelector('input[name="payment"]:checked')?.value;
    handlers.onConfirm(method);
  };
  confirmBtn.addEventListener('click', submit);
  modal.el.querySelector('#checkout-form').addEventListener('submit', (event) => {
    event.preventDefault();
    submit();
  });
  return {
    modal,
    setBusy(busy) {
      confirmBtn.disabled = busy;
      confirmBtn.classList.toggle('is-loading', busy);
    },
    showError(message) {
      modal.el.querySelector('#checkout-error').textContent = message;
    },
  };
}

// ── Bước thanh toán chuyển khoản (mô phỏng) ──────────────────────────────────
/**
 * Hiển thị màn thanh toán chuyển khoản trong `modal` (dùng lại cho cả luồng đặt sân và nút "Thanh toán" ở lịch sử).
 * @param {object} modal  đối tượng trả về từ openModal
 * @param {object} booking
 * @param {{getSecondsLeft:()=>number, onPaid:()=>void, onLater:()=>void, onExpired:()=>void}} handlers
 */
export function renderPaymentStep(modal, booking, handlers) {
  modal.setTitle('Thanh toán chuyển khoản');
  modal.setContent(`
    <div class="pay">
      <figure class="pay__qr" style="margin:0">
        ${fakeQrSvg(booking.code)}
        <figcaption>Mã QR giả lập — chỉ để minh họa, không dùng để thanh toán thật</figcaption>
      </figure>
      <div>
        <div class="form-error" role="alert" id="pay-error"></div>
        <dl class="kv">
          <div><dt>Ngân hàng</dt><dd>${esc(CONFIG.bank.bankName)}</dd></div>
          <div><dt>Số tài khoản</dt><dd>${esc(CONFIG.bank.accountNumber)}</dd></div>
          <div><dt>Chủ tài khoản</dt><dd>${esc(CONFIG.bank.accountHolder)}</dd></div>
          <div><dt>Số tiền</dt><dd class="money">${formatMoney(booking.amount)}</dd></div>
          <div><dt>Nội dung chuyển khoản</dt><dd class="pay__content">${esc(booking.code)}</dd></div>
        </dl>
        <p class="pay__timer" id="pay-timer" role="timer">Giữ chỗ còn <strong id="pay-countdown">--:--</strong></p>
      </div>
    </div>
    <p class="muted mb-0">Sau khi chuyển khoản, bấm <strong>“Tôi đã chuyển khoản”</strong> để xác nhận đơn.</p>`);
  modal.setFooter(
    '<button type="button" class="btn btn--ghost" data-action="later">Thanh toán sau</button>' +
      '<button type="button" class="btn btn--primary" data-action="paid">Tôi đã chuyển khoản</button>',
  );

  const countdown = modal.el.querySelector('#pay-countdown');
  const timer = modal.el.querySelector('#pay-timer');
  const paidBtn = modal.el.querySelector('[data-action="paid"]');
  let expiredNotified = false;
  const tick = () => {
    const left = handlers.getSecondsLeft();
    countdown.textContent = formatCountdown(left);
    if (left <= 0) {
      timer.classList.add('is-expired');
      timer.innerHTML = 'Đã hết thời gian giữ chỗ — đơn sẽ tự hủy.';
      paidBtn.disabled = true;
      clearInterval(interval);
      if (!expiredNotified) {
        expiredNotified = true;
        handlers.onExpired();
      }
    }
  };
  const interval = setInterval(tick, 1000);
  modal.onClose(() => clearInterval(interval));
  tick();

  paidBtn.addEventListener('click', handlers.onPaid);
  modal.el.querySelector('[data-action="later"]').addEventListener('click', handlers.onLater);
  return {
    setBusy(busy) {
      paidBtn.disabled = busy;
      paidBtn.classList.toggle('is-loading', busy);
    },
    showError(message) {
      const el = modal.el.querySelector('#pay-error');
      if (el) el.textContent = message;
    },
  };
}

/** Mở hộp thoại thanh toán độc lập (từ trang lịch sử). */
export function openPaymentModal(booking, handlers) {
  const modal = openModal({ title: 'Thanh toán chuyển khoản', content: '', footer: '', onClose: handlers.onClose });
  const step = renderPaymentStep(modal, booking, handlers);
  return { modal, ...step };
}

// ── Đặt sân thành công ───────────────────────────────────────────────────────
export function renderSuccessStep(modal, booking, { historyHref }) {
  const paid = (booking.paidAmount || 0) >= booking.amount;
  const note =
    booking.paymentMethod === PM.CASH
      ? `Đơn đã được xác nhận. Vui lòng thanh toán <strong>${formatMoney(booking.amount)}</strong> tại sân và check-in trong ${CONFIG.noShowGraceMinutes} phút đầu giờ, nếu không đơn sẽ chuyển sang “Vắng mặt”.`
      : paid
        ? 'Hệ thống đã ghi nhận chuyển khoản. Đơn của bạn đã được xác nhận.'
        : `Đơn đang chờ thanh toán. Vui lòng chuyển khoản trong ${CONFIG.paymentTimeoutMinutes} phút, quá hạn đơn sẽ tự hủy.`;
  modal.setTitle('Đặt sân thành công');
  modal.setContent(`
    <div class="success-box">
      <div class="success-box__icon" aria-hidden="true">✓</div>
      <h3>Cảm ơn bạn đã đặt sân!</h3>
      <p class="success-box__code">${esc(booking.code)}</p>
    </div>
    <dl class="kv">
      <div><dt>Sân</dt><dd>${courtLine(booking)}</dd></div>
      <div><dt>Thời gian</dt><dd>${esc(formatDate(booking.date))} · ${formatTimeRange(booking.startHour, booking.endHour)}</dd></div>
      <div><dt>Trạng thái</dt><dd>${statusBadge(booking.status)}</dd></div>
      <div class="kv__total"><dt>Tổng tiền</dt><dd class="money">${formatMoney(booking.amount)}</dd></div>
    </dl>
    <div class="notice notice--success">${note}</div>`);
  modal.setFooter(
    `<a class="btn btn--outline" href="${esc(historyHref)}">Xem lịch sử đặt sân</a>` +
      '<button type="button" class="btn btn--primary" data-modal-close data-autofocus>Đóng</button>',
  );
  modal.el.querySelector('[data-autofocus]')?.focus();
}

// ── Lịch sử đặt sân ──────────────────────────────────────────────────────────
export function renderHistoryFilters(host, { options, active }) {
  host.innerHTML = options
    .map(
      (o) =>
        `<button type="button" class="chip" data-filter="${esc(o.value)}" aria-pressed="${o.value === active}">${esc(o.label)} <span class="chip__count">${o.count}</span></button>`,
    )
    .join('');
}

/**
 * @param {HTMLElement} host
 * @param {{booking:object, canPay:boolean, canCancel:boolean, note?:string}[]} items
 * @param {{emptyTitle:string, emptyText:string, emptyHref?:string}} empty
 */
export function renderBookingList(host, items, empty) {
  if (items.length === 0) {
    host.innerHTML =
      `<div class="empty">${ICONS.calendar}<h3>${esc(empty.emptyTitle)}</h3><p>${esc(empty.emptyText)}</p>` +
      (empty.emptyHref ? `<a class="btn btn--primary" href="${esc(empty.emptyHref)}">Đặt sân ngay</a>` : '') +
      '</div>';
    return;
  }
  host.innerHTML =
    '<ul class="booking-list">' +
    items
      .map(({ booking: b, canPay, canCancel, note }) => `
        <li class="card booking-card" data-id="${esc(b.id)}">
          <div class="booking-card__top">
            <span class="booking-card__code">${esc(b.code)}</span>${statusBadge(b.status)}
          </div>
          <div class="booking-card__meta">
            <span>Sân<strong>${esc(b.courtName)}</strong></span>
            <span>Ngày<strong>${esc(formatDate(b.date))}</strong></span>
            <span>Khung giờ<strong>${formatTimeRange(b.startHour, b.endHour)}</strong></span>
            <span>Tổng tiền<strong class="money">${formatMoney(b.amount)}</strong></span>
          </div>
          <div class="booking-card__foot">
            ${note ? `<p class="booking-card__note">${esc(note)}</p>` : '<span class="booking-card__note"></span>'}
            ${canPay ? '<button type="button" class="btn btn--primary btn--sm" data-action="pay">Thanh toán</button>' : ''}
            <button type="button" class="btn btn--outline btn--sm" data-action="detail">Chi tiết</button>
            ${canCancel ? '<button type="button" class="btn btn--danger-outline btn--sm" data-action="cancel">Hủy đơn</button>' : ''}
          </div>
        </li>`)
      .join('') +
    '</ul>';
}

/** Ủy quyền sự kiện cho các nút trong danh sách đơn: handler(action, bookingId). */
export function bindBookingActions(host, handler) {
  host.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-action]');
    const card = event.target.closest('[data-id]');
    if (btn && card) handler(btn.dataset.action, card.dataset.id);
  });
}

// ── Chi tiết đơn ─────────────────────────────────────────────────────────────
function timelineHtml(b) {
  const rows = [{ at: b.createdAt, text: 'Tạo đơn đặt sân' }];
  if (b.paidAt && b.paymentMethod === PM.TRANSFER) rows.push({ at: b.paidAt, text: `Đã thanh toán ${formatMoney(b.amount)} (chuyển khoản)` });
  else if (b.confirmedAt) rows.push({ at: b.confirmedAt, text: 'Đơn được xác nhận (trả tiền tại sân)' });
  if (b.checkedInAt) rows.push({ at: b.checkedInAt, text: 'Check-in tại sân' });
  if (b.paidAt && b.paymentMethod === PM.CASH && b.checkedInAt) rows.push({ at: b.paidAt, text: `Thu tiền tại sân ${formatMoney(b.amount)}` });
  if (b.completedAt) rows.push({ at: b.completedAt, text: 'Hoàn thành' });
  if (b.status === S.NO_SHOW) rows.push({ at: null, text: `Vắng mặt — không check-in trong ${CONFIG.noShowGraceMinutes} phút đầu giờ`, bad: true });
  if (b.cancelledAt) {
    const by = { customer: 'khách hàng', admin: 'quản trị viên', system: 'hệ thống' }[b.cancelledBy] || '';
    rows.push({
      at: b.cancelledAt,
      bad: true,
      text: `Đã hủy${by ? ` bởi ${by}` : ''}${b.cancelReason ? ` — ${b.cancelReason}` : ''}${b.refundAmount ? `; hoàn ${formatMoney(b.refundAmount)}` : ''}`,
    });
  }
  return (
    '<ol class="timeline">' +
    rows.map((r) => `<li${r.bad ? ' class="is-bad"' : ''}>${esc(r.text)}${r.at ? `<time>${esc(formatDateTime(r.at))}</time>` : ''}</li>`).join('') +
    '</ol>'
  );
}

/**
 * Hộp chi tiết đơn.
 * @param {object} booking
 * @param {{canPay:boolean, canCancel:boolean, showCustomer?:boolean, onPay?:Function, onCancel?:Function}} options
 */
export function openDetailModal(booking, options) {
  const b = booking;
  const refund = b.status === S.CANCELLED || b.refundAmount > 0;
  const footer =
    '<button type="button" class="btn btn--ghost" data-modal-close>Đóng</button>' +
    (options.canPay ? '<button type="button" class="btn btn--primary" data-action="pay">Thanh toán</button>' : '') +
    (options.canCancel ? '<button type="button" class="btn btn--danger-outline" data-action="cancel">Hủy đơn</button>' : '');
  const modal = openModal({
    title: `Đơn ${b.code}`,
    size: 'md',
    content: `
      <dl class="kv">
        <div><dt>Trạng thái</dt><dd>${statusBadge(b.status)}</dd></div>
        <div><dt>Sân</dt><dd>${courtLine(b)}</dd></div>
        <div><dt>Ngày chơi</dt><dd>${esc(formatDateLong(b.date))}</dd></div>
        <div><dt>Khung giờ</dt><dd>${formatTimeRange(b.startHour, b.endHour)} (${b.endHour - b.startHour} giờ)</dd></div>
        ${options.showCustomer ? `<div><dt>Khách hàng</dt><dd>${esc(b.customerName)}<br><span class="muted">${esc(b.customerPhone)}</span></dd></div>` : ''}
        <div><dt>Thanh toán</dt><dd>${esc(paymentText(b))}</dd></div>
        <div><dt>Đã thanh toán</dt><dd class="money">${formatMoney(b.paidAmount || 0)}</dd></div>
        ${refund ? `<div><dt>Đã hoàn lại</dt><dd class="money">${formatMoney(b.refundAmount || 0)}</dd></div>` : ''}
        <div class="kv__total"><dt>Tổng tiền</dt><dd class="money">${formatMoney(b.amount)}</dd></div>
      </dl>
      <h3 style="font-size:1rem">Diễn biến đơn</h3>
      ${timelineHtml(b)}`,
    footer,
  });
  modal.el.querySelector('[data-action="pay"]')?.addEventListener('click', () => options.onPay?.(modal));
  modal.el.querySelector('[data-action="cancel"]')?.addEventListener('click', () => options.onCancel?.(modal));
  return modal;
}

// ── Hộp xác nhận hủy đơn ─────────────────────────────────────────────────────
/** HTML nội dung hộp xác nhận hủy (hiển thị số tiền được hoàn TRƯỚC khi khách xác nhận). */
export function cancelMessageHtml(booking, evaluation, policyText) {
  const percent = Math.round(evaluation.refundRate * 100);
  return `
    <p>Bạn sắp hủy đơn <strong>${esc(booking.code)}</strong><br>
    <span class="muted">${esc(booking.courtName)} · ${esc(formatDate(booking.date))} · ${formatTimeRange(booking.startHour, booking.endHour)}</span></p>
    <dl class="kv">
      <div><dt>Còn lại trước giờ chơi</dt><dd>${esc(formatLeadTime(evaluation.hoursBefore))}</dd></div>
      <div><dt>Đã thanh toán</dt><dd class="money">${formatMoney(evaluation.paidAmount)}</dd></div>
      <div><dt>Tỷ lệ hoàn tiền</dt><dd>${percent}%</dd></div>
      <div class="kv__total"><dt>Số tiền được hoàn</dt><dd class="money">${formatMoney(evaluation.refundAmount)}</dd></div>
    </dl>
    <p class="muted mb-0">${esc(policyText)} Thao tác này không thể hoàn tác.</p>`;
}
