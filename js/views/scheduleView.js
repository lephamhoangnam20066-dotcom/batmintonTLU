// js/views/scheduleView.js
// Hiển thị trang chủ: thanh chọn ngày, lưới lịch sân, thanh tổng tiền, gợi ý, tìm nhanh, bảng giá.
// View chỉ dựng HTML và chuyển sự kiện cho controller; không chứa luật nghiệp vụ.

import { CONFIG, COURT_TYPE_LABELS, SLOT_STATE } from '../config.js';
import { esc } from '../utils/dom.js';
import { isWeekend } from '../utils/date.js';
import {
  formatDate, formatDateLong, formatDayMonth, formatHour, formatMoney, formatTimeRange, weekdayName, weekdayShort,
} from '../utils/format.js';

const $ = (id) => document.getElementById(id);

// ── Thanh chọn ngày ─────────────────────────────────────────────────────────
/**
 * Dải chọn ngày (chỉ các ngày đặt được: hôm nay → +14 ngày) — hiển thị dd/mm bất kể ngôn ngữ trình duyệt.
 * @param {{date:string, min:string, max:string, days:string[], isToday:boolean, weekend:boolean}} model
 */
export function renderDateBar({ date, min, max, days, isToday, weekend }) {
  const strip = $('day-strip');
  const hadFocus = strip.contains(document.activeElement);
  strip.innerHTML = days
    .map(
      (d) =>
        `<button type="button" class="day-chip${isWeekend(d) ? ' is-weekend' : ''}" data-date="${d}" aria-pressed="${d === date}" ` +
        `aria-label="${esc(formatDateLong(d))}"><span class="day-chip__dow">${weekdayShort(d)}</span><span class="day-chip__date">${formatDayMonth(d)}</span></button>`,
    )
    .join('');
  const active = strip.querySelector('[aria-pressed="true"]');
  if (active) {
    strip.scrollLeft = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
    if (hadFocus) active.focus({ preventScroll: true });
  }
  $('date-prev').disabled = date <= min;
  $('date-next').disabled = date >= max;
  $('date-today').disabled = isToday;
  $('date-label').innerHTML =
    `${esc(formatDateLong(date))}` +
    (isToday ? ' <span class="tag tag--info">Hôm nay</span>' : '') +
    (weekend ? ` <span class="tag tag--vip">Cuối tuần +${Math.round(CONFIG.weekendSurchargeRate * 100)}%</span>` : '');
}

// ── Lưới lịch sân ───────────────────────────────────────────────────────────
function slotHtml(court, cell) {
  const range = formatTimeRange(cell.hour, cell.hour + 1);
  const price = cell.price === null ? '—' : formatMoney(cell.price);
  const base = `data-court-id="${esc(court.id)}" data-hour="${cell.hour}"`;
  const name = esc(court.name);

  if (cell.selected) {
    return (
      `<button type="button" class="slot slot--selected" ${base} aria-pressed="true" aria-label="${name}, ${range}, đang chọn, ${price}">` +
      `<span class="slot__price">${price}</span><span class="slot__note">Đang chọn</span></button>`
    );
  }
  switch (cell.state) {
    case SLOT_STATE.FREE:
      if (cell.price === null) {
        return `<button type="button" class="slot slot--past" ${base} disabled aria-label="${name}, ${range}, chưa có giá"><span class="slot__note">Chưa có giá</span></button>`;
      }
      return (
        `<button type="button" class="slot slot--free" ${base} aria-pressed="false" aria-label="${name}, ${range}, còn trống, ${price}${cell.offPeak ? ', giờ vắng giá tốt' : ''}">` +
        `<span class="slot__price">${price}</span>` +
        (cell.offPeak ? '<span class="slot__tag">Giờ vắng – giá tốt</span>' : '') +
        '</button>'
      );
    case SLOT_STATE.BOOKED:
      return cell.mine
        ? `<button type="button" class="slot slot--own" ${base} title="Đơn của bạn" aria-label="${name}, ${range}, đơn của bạn"><span class="slot__note">Của bạn</span></button>`
        : `<button type="button" class="slot slot--booked" ${base} title="Đã có người đặt — bấm để xem gợi ý" aria-label="${name}, ${range}, đã được đặt, bấm để xem gợi ý"><span class="slot__note">Đã đặt</span></button>`;
    case SLOT_STATE.PAST:
      return `<button type="button" class="slot slot--past" ${base} disabled aria-label="${name}, ${range}, đã qua giờ"><span class="slot__note">Đã qua</span></button>`;
    default:
      return `<button type="button" class="slot slot--maintenance" ${base} disabled aria-label="${name}, ${range}, sân bảo trì"><span class="slot__note">Bảo trì</span></button>`;
  }
}

/**
 * @param {{date:string, hours:number[], courts:{id:string,name:string,type:string,status:string,cells:object[]}[]}} model
 */
export function renderGrid(model) {
  const host = $('schedule');
  if (model.courts.length === 0) {
    host.innerHTML = '<div class="empty"><h3>Chưa có sân nào</h3><p>Quản trị viên chưa thêm sân.</p></div>';
    return;
  }
  const head = model.courts
    .map(
      (c) =>
        `<th scope="col" class="schedule__court${c.type === 'vip' ? ' is-vip' : ''}${c.status !== 'active' ? ' is-maint' : ''}">` +
        `<span class="schedule__court-name">${esc(c.name)}</span>` +
        `<span class="schedule__court-meta">${esc(COURT_TYPE_LABELS[c.type] || '')}${c.status !== 'active' ? ' · Bảo trì' : ''}</span></th>`,
    )
    .join('');
  const rows = model.hours
    .map((hour, i) => {
      const cells = model.courts.map((c) => `<td>${slotHtml(c, c.cells[i])}</td>`).join('');
      return `<tr><th scope="row" class="schedule__time">${formatHour(hour)}</th>${cells}</tr>`;
    })
    .join('');
  const focused = host.contains(document.activeElement) ? document.activeElement.dataset : null;
  host.innerHTML =
    `<table class="schedule" aria-label="Lịch sân ngày ${esc(formatDate(model.date))}">` +
    `<thead><tr><th scope="col" class="schedule__corner">Giờ</th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
  // Giữ vị trí focus bàn phím sau khi vẽ lại lưới.
  if (focused && focused.courtId) {
    host.querySelector(`.slot[data-court-id="${CSS.escape(focused.courtId)}"][data-hour="${focused.hour}"]:not([disabled])`)?.focus({ preventScroll: true });
  }
}

// ── Thanh tổng tiền ─────────────────────────────────────────────────────────
/**
 * @param {null|{courtName:string, courtType:string, date:string, startHour:number, endHour:number, total:number, weekend:boolean, canBook:boolean}} model
 */
export function renderBookingBar(model) {
  const host = $('booking-bar');
  if (!model) {
    host.className = 'booking-bar booking-bar--empty';
    host.innerHTML = `<p class="booking-bar__hint">Bấm vào ô <strong>trống</strong> để chọn khung giờ — chọn tối đa ${CONFIG.maxSlotsPerBooking} khung liên tiếp trên cùng một sân. Tổng tiền cập nhật ngay.</p>`;
    return;
  }
  const hours = model.endHour - model.startHour;
  host.className = 'booking-bar';
  host.innerHTML =
    '<div class="booking-bar__info">' +
    `<strong>${esc(model.courtName)}</strong> <span class="tag${model.courtType === 'vip' ? ' tag--vip' : ''}">${esc(COURT_TYPE_LABELS[model.courtType])}</span>` +
    `<span class="booking-bar__sub">${esc(formatDateLong(model.date))} · ${formatTimeRange(model.startHour, model.endHour)} (${hours} giờ)` +
    `${model.weekend ? ` · đã gồm phụ thu cuối tuần +${Math.round(CONFIG.weekendSurchargeRate * 100)}%` : ''}</span></div>` +
    `<div class="booking-bar__total">Tổng tiền<strong class="money" id="booking-total">${formatMoney(model.total)}</strong></div>` +
    '<div class="booking-bar__actions">' +
    '<button type="button" class="btn btn--ghost" data-action="clear">Bỏ chọn</button>' +
    '<button type="button" class="btn btn--primary" data-action="book">Đặt sân</button></div>';
}

// ── Gợi ý phương án thay thế ────────────────────────────────────────────────
function suggestionWhy(item) {
  if (item.kind === 'other_court') return 'Cùng khung giờ, ở sân khác';
  const n = Math.abs(item.shiftHours);
  return `Cùng sân, ${item.shiftHours < 0 ? 'sớm hơn' : 'muộn hơn'} ${n} giờ`;
}

/**
 * @param {null|{conflict:{courtName:string, date:string, startHour:number, endHour:number}, items:object[], note?:string}} model
 */
export function renderSuggestions(model) {
  const host = $('suggestions');
  if (!model) {
    host.innerHTML = '';
    return;
  }
  const { conflict, items } = model;
  const list = items.length
    ? '<ul class="suggest__list">' +
      items
        .map(
          (s, i) =>
            '<li class="suggest__item">' +
            `<div class="suggest__main"><strong>${esc(s.courtName)} · ${formatTimeRange(s.startHour, s.endHour)}</strong>` +
            `<span class="suggest__why">${suggestionWhy(s)} · ${esc(COURT_TYPE_LABELS[s.courtType])}</span></div>` +
            `<span class="suggest__price money">${formatMoney(s.total)}</span>` +
            `<button type="button" class="btn btn--primary btn--sm" data-suggestion="${i}">Chọn phương án này</button></li>`,
        )
        .join('') +
      '</ul>'
    : '<p class="mb-0">Rất tiếc, hôm nay không còn phương án phù hợp. Hãy thử chọn ngày khác hoặc dùng mục <a href="#tim-nhanh">Tìm nhanh</a>.</p>';
  host.innerHTML =
    '<section class="suggest" role="region" aria-label="Gợi ý phương án thay thế">' +
    '<div class="suggest__head"><div>' +
    `<h3>${esc(conflict.courtName)} đã có người đặt ${formatTimeRange(conflict.startHour, conflict.endHour)}</h3>` +
    `<p>${items.length ? `Gợi ý ${items.length} phương án gần nhất cho bạn:` : 'Không có phương án thay thế.'}</p></div>` +
    '<button type="button" class="btn btn--ghost btn--sm" data-action="dismiss-suggestions">Đóng</button></div>' +
    `${list}</section>`;
}

// ── Tìm nhanh ───────────────────────────────────────────────────────────────
const hourOptions = (from, to, selected) => {
  let html = '';
  for (let h = from; h <= to; h++) html += `<option value="${h}"${h === selected ? ' selected' : ''}>${formatHour(h)}</option>`;
  return html;
};

export function initSearchForm({ days, today, duration = 2, fromHour = 17, toHour = 21 }) {
  $('s-date').innerHTML = days
    .map((d) => `<option value="${d}">${d === today ? 'Hôm nay – ' : ''}${esc(weekdayName(d))}, ${esc(formatDate(d))}</option>`)
    .join('');
  let durations = '';
  for (let d = 1; d <= CONFIG.maxSlotsPerBooking; d++) durations += `<option value="${d}"${d === duration ? ' selected' : ''}>${d} giờ</option>`;
  $('s-duration').innerHTML = durations;
  $('s-from').innerHTML = hourOptions(CONFIG.openHour, CONFIG.closeHour - 1, fromHour);
  $('s-to').innerHTML = hourOptions(CONFIG.openHour + 1, CONFIG.closeHour, toHour);
}

export function readSearchForm() {
  return {
    date: $('s-date').value,
    duration: Number($('s-duration').value),
    fromHour: Number($('s-from').value),
    toHour: Number($('s-to').value),
    courtType: $('s-type').value,
  };
}

/**
 * @param {{ok:boolean, message?:string, results:object[], visible:number, date:string}} model
 */
export function renderSearchResults(model) {
  const host = $('search-results');
  if (!model) {
    host.innerHTML = '';
    return;
  }
  if (!model.ok) {
    host.innerHTML = `<div class="results"><div class="notice notice--danger" role="alert">${esc(model.message)}</div></div>`;
    return;
  }
  if (model.results.length === 0) {
    host.innerHTML =
      '<div class="results"><div class="empty"><h3>Không còn sân trống phù hợp</h3>' +
      '<p>Hãy thử mở rộng khoảng giờ, giảm số giờ chơi, đổi loại sân hoặc chọn ngày khác.</p></div></div>';
    return;
  }
  const shown = model.results.slice(0, model.visible);
  const remaining = model.results.length - shown.length;
  host.innerHTML =
    '<div class="results" aria-live="polite">' +
    `<div class="results__head"><h3>Tìm thấy ${model.results.length} lựa chọn còn trống</h3>` +
    `<span class="muted">Sắp xếp từ rẻ đến đắt · ${esc(formatDateLong(model.date))}</span></div>` +
    '<ul class="results__list">' +
    shown
      .map(
        (r, i) =>
          '<li class="result">' +
          `<span class="result__name">${esc(r.courtName)} <span class="tag${r.courtType === 'vip' ? ' tag--vip' : ''}">${esc(COURT_TYPE_LABELS[r.courtType])}</span></span>` +
          `<span class="result__time">${formatTimeRange(r.startHour, r.endHour)} · ${r.endHour - r.startHour} giờ</span>` +
          `<span class="result__price money">${formatMoney(r.total)}</span>` +
          `<button type="button" class="btn btn--primary btn--sm" data-result="${i}">Chọn</button></li>`,
      )
      .join('') +
    '</ul>' +
    (remaining > 0 ? `<div class="results__more"><button type="button" class="btn btn--ghost" data-action="more-results">Xem thêm ${remaining} lựa chọn</button></div>` : '') +
    '</div>';
}

// ── Bảng giá ────────────────────────────────────────────────────────────────
export function renderPriceTable(bands) {
  const host = $('price-table');
  const cell = (v) => (v === null ? '—' : formatMoney(v));
  host.innerHTML =
    '<div class="card table-card"><div class="table-scroll"><table class="table price-table">' +
    '<caption class="visually-hidden">Bảng giá thuê sân theo giờ</caption>' +
    '<thead><tr><th rowspan="2">Khung giờ</th><th colspan="2" class="text-center">Thứ Hai – Thứ Sáu</th><th colspan="2" class="text-center">Thứ Bảy – Chủ nhật</th></tr>' +
    '<tr><th>Sân thường</th><th>Sân VIP</th><th>Sân thường</th><th>Sân VIP</th></tr></thead><tbody>' +
    bands
      .map(
        (b) =>
          `<tr><td><strong>${formatTimeRange(b.startHour, b.endHour)}</strong></td>` +
          `<td class="price">${cell(b.standard)}</td><td class="price">${cell(b.vip)}</td>` +
          `<td class="price">${cell(b.standardWeekend)}</td><td class="price">${cell(b.vipWeekend)}</td></tr>`,
      )
      .join('') +
    '</tbody></table></div></div>' +
    '<ul class="price-notes">' +
    `<li>Giá tính theo giờ (mỗi khung ${CONFIG.slotMinutes} phút). Thứ Bảy, Chủ nhật cộng thêm ${Math.round(CONFIG.weekendSurchargeRate * 100)}%.</li>` +
    `<li>Sân VIP có giá bằng sân thường × ${String(CONFIG.vipPriceMultiplier).replace('.', ',')} (điều hòa, đèn chống chói).</li>` +
    `<li>Mỗi đơn tối đa ${CONFIG.maxSlotsPerBooking} khung liên tiếp trên cùng một sân; đặt trước tối đa ${CONFIG.maxAdvanceDays} ngày.</li>` +
    '</ul>';
}

// ── Gắn sự kiện ─────────────────────────────────────────────────────────────
/**
 * @param {{onSlot:Function, onDateNav:Function, onClear:Function, onBook:Function, onSuggestion:Function,
 *          onDismissSuggestions:Function, onSearch:Function, onResultPick:Function, onMoreResults:Function}} h
 */
export function bindScheduleEvents(h) {
  $('schedule').addEventListener('click', (event) => {
    const btn = event.target.closest('.slot[data-court-id]');
    if (btn && !btn.disabled) h.onSlot({ courtId: btn.dataset.courtId, hour: Number(btn.dataset.hour) });
  });
  $('date-prev').addEventListener('click', () => h.onDateNav({ type: 'prev' }));
  $('date-next').addEventListener('click', () => h.onDateNav({ type: 'next' }));
  $('date-today').addEventListener('click', () => h.onDateNav({ type: 'today' }));
  $('day-strip').addEventListener('click', (event) => {
    const chip = event.target.closest('[data-date]');
    if (chip) h.onDateNav({ type: 'pick', value: chip.dataset.date });
  });

  $('booking-bar').addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (action === 'clear') h.onClear();
    if (action === 'book') h.onBook();
  });
  $('suggestions').addEventListener('click', (event) => {
    const pick = event.target.closest('[data-suggestion]');
    if (pick) h.onSuggestion(Number(pick.dataset.suggestion));
    if (event.target.closest('[data-action="dismiss-suggestions"]')) h.onDismissSuggestions();
  });
  $('search-form').addEventListener('submit', (event) => {
    event.preventDefault();
    h.onSearch();
  });
  $('search-results').addEventListener('click', (event) => {
    const pick = event.target.closest('[data-result]');
    if (pick) h.onResultPick(Number(pick.dataset.result));
    if (event.target.closest('[data-action="more-results"]')) h.onMoreResults();
  });
}

export function focusElement(id) {
  const el = $(id);
  if (el) {
    el.scrollIntoView({ block: 'start' });
  }
}
