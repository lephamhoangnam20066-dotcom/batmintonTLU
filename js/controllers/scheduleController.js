// js/controllers/scheduleController.js
// Trang chủ: lịch sân dạng lưới, chọn khung giờ, gợi ý khi trùng, "Tìm nhanh" và bảng giá.

import { CONFIG, STORAGE_KEYS } from '../config.js';
import { computeSelection, getSlotInfo, validateBookingRequest } from '../services/bookingService.js';
import { buildPriceBands, getOffPeakHours, getSlotPrice } from '../services/pricingService.js';
import { searchAvailability, suggestAlternatives } from '../services/suggestionService.js';
import { addDays, dateRange, isWeekend, toDateStr } from '../utils/date.js';
import { readJSON, removeKey, writeJSON } from '../utils/storage.js';
import {
  bindScheduleEvents, initSearchForm, readSearchForm, renderBookingBar, renderDateBar, renderGrid,
  renderPriceTable, renderSearchResults, renderSuggestions,
} from '../views/scheduleView.js';
import { toast } from '../views/toastView.js';
import { formatTimeRange } from '../utils/format.js';
import { startCheckout } from './bookingController.js';
import { loadContext, onBookingsChanged } from './context.js';

const hoursOfDay = () => {
  const hours = [];
  for (let h = CONFIG.openHour; h < CONFIG.closeHour; h++) hours.push(h);
  return hours;
};

export function init({ user, root }) {
  const bounds = () => {
    const today = toDateStr(new Date());
    return { today, min: today, max: addDays(today, CONFIG.maxAdvanceDays) };
  };

  const state = {
    date: bounds().today,
    selection: null, // {courtId, startHour, endHour}
    suggestions: null, // model đang hiển thị
    suggestionItems: [],
    search: null, // {ok, message, results, visible, date}
    lastSignature: '',
  };

  // Khôi phục lựa chọn dở dang trước khi chuyển sang đăng nhập.
  const pending = readJSON(STORAGE_KEYS.pendingSelection, null, { session: true });
  if (pending && user) {
    removeKey(STORAGE_KEYS.pendingSelection, { session: true });
    if (pending.date >= bounds().min && pending.date <= bounds().max) {
      state.date = pending.date;
      state.selection = pending.selection;
    }
  }

  // ── Dựng mô hình hiển thị cho lưới ────────────────────────────────────────
  function buildGridModel(ctx) {
    const dayBookings = ctx.bookings.filter((b) => b.date === state.date);
    const hours = hoursOfDay();
    return {
      date: state.date,
      hours,
      courts: ctx.courts.map((court) => {
        const offPeak = new Set(getOffPeakHours(court.type, state.date, ctx.rules));
        const sel = state.selection && state.selection.courtId === court.id ? state.selection : null;
        return {
          ...court,
          cells: hours.map((hour) => {
            const info = getSlotInfo({ court, date: state.date, hour, bookings: dayBookings, now: ctx.now });
            return {
              hour,
              state: info.state,
              price: getSlotPrice(court.type, state.date, hour, ctx.rules),
              offPeak: offPeak.has(hour),
              selected: Boolean(sel && hour >= sel.startHour && hour < sel.endHour),
              mine: Boolean(user && info.booking && info.booking.userId === user.id),
            };
          }),
        };
      }),
    };
  }

  /** Kiểm tra lựa chọn hiện tại còn hợp lệ không (đơn mới có thể vừa chiếm chỗ, hoặc đã qua giờ). */
  function revalidateSelection(ctx) {
    if (!state.selection) return;
    const check = validateBookingRequest({ ...state.selection, date: state.date }, ctx);
    if (!check.ok) {
      toast.warning(`Lựa chọn của bạn không còn khả dụng: ${check.message}`);
      state.selection = null;
    }
  }

  function bookingBarModel(ctx) {
    if (!state.selection) return null;
    const court = ctx.courts.find((c) => c.id === state.selection.courtId);
    if (!court) return null;
    const check = validateBookingRequest({ ...state.selection, date: state.date }, ctx);
    return {
      courtName: court.name,
      courtType: court.type,
      date: state.date,
      startHour: state.selection.startHour,
      endHour: state.selection.endHour,
      total: check.ok ? check.total : 0,
      weekend: isWeekend(state.date),
    };
  }

  // ── Vẽ lại giao diện ──────────────────────────────────────────────────────
  function render({ force = true } = {}) {
    const ctx = loadContext();
    revalidateSelection(ctx);
    const { min, max, today } = bounds();
    if (state.date < min) state.date = min; // qua nửa đêm: ngày đang xem đã thành quá khứ
    const grid = buildGridModel(ctx);
    const signature = JSON.stringify([state.date, grid.courts.map((c) => [c.name, c.type, c.cells.map((x) => `${x.state}${x.selected ? 's' : ''}${x.mine ? 'm' : ''}${x.price}${x.offPeak ? 'o' : ''}`)])]);
    if (!force && signature === state.lastSignature) return;
    state.lastSignature = signature;

    renderDateBar({ date: state.date, min, max, days: dateRange(min, max), isToday: state.date === today, weekend: isWeekend(state.date) });
    renderGrid(grid);
    renderBookingBar(bookingBarModel(ctx));
  }

  function showSuggestions(conflict) {
    const ctx = loadContext();
    const court = ctx.courts.find((c) => c.id === conflict.courtId);
    const items = suggestAlternatives({ ...conflict, date: state.date }, ctx, { limit: 3 });
    state.suggestions = { conflict: { courtName: court ? court.name : 'Khung giờ', ...conflict, date: state.date }, items };
    state.suggestionItems = items;
    renderSuggestions(state.suggestions);
    document.getElementById('suggestions').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function clearSuggestions() {
    state.suggestions = null;
    state.suggestionItems = [];
    renderSuggestions(null);
  }

  // ── Sự kiện ───────────────────────────────────────────────────────────────
  function applySelection(selection, date = state.date) {
    state.date = date;
    state.selection = selection;
    clearSuggestions();
    render();
  }

  bindScheduleEvents({
    onSlot(click) {
      const ctx = loadContext();
      const result = computeSelection(state.selection, click, { courts: ctx.courts, date: state.date, bookings: ctx.bookings, now: ctx.now });
      if (result.error) {
        toast.error(result.error.message);
        return;
      }
      if (result.conflict) {
        toast.warning('Khung giờ này đã có người đặt. Xem các gợi ý bên dưới lưới lịch.');
        showSuggestions(result.conflict);
        return;
      }
      state.selection = result.selection;
      clearSuggestions();
      render();
    },

    onDateNav(nav) {
      const { min, max, today } = bounds();
      let next = state.date;
      if (nav.type === 'prev') next = addDays(state.date, -1);
      else if (nav.type === 'next') next = addDays(state.date, 1);
      else if (nav.type === 'today') next = today;
      else if (nav.type === 'pick') next = nav.value;
      if (!next || next < min || next > max) {
        toast.warning(`Chỉ xem và đặt được từ hôm nay đến ${CONFIG.maxAdvanceDays} ngày tới.`);
        render();
        return;
      }
      state.selection = null;
      state.date = next;
      clearSuggestions();
      render();
    },

    onClear() {
      applySelection(null);
    },

    onBook() {
      if (!state.selection) return;
      if (!user) {
        writeJSON(STORAGE_KEYS.pendingSelection, { date: state.date, selection: state.selection }, { session: true });
        toast.info('Vui lòng đăng nhập để đặt sân. Lựa chọn của bạn sẽ được giữ lại.');
        setTimeout(() => window.location.assign(`${root}login.html?redirect=${encodeURIComponent('index.html#lich-san')}`), 900);
        return;
      }
      startCheckout({
        user,
        request: { ...state.selection, date: state.date },
        onConflict: (request) => {
          state.selection = null;
          render();
          showSuggestions({ courtId: request.courtId, startHour: request.startHour, endHour: request.endHour });
        },
        // Đơn vừa tạo đã chiếm các khung này → bỏ chọn trước khi lưới được vẽ lại.
        onBooked: () => {
          state.selection = null;
        },
        onDone: () => {
          state.selection = null;
          render();
        },
      });
    },

    onSuggestion(index) {
      const item = state.suggestionItems?.[index];
      if (!item) return;
      applySelection({ courtId: item.courtId, startHour: item.startHour, endHour: item.endHour }, item.date);
      toast.success(`Đã chọn ${item.courtName} · ${formatTimeRange(item.startHour, item.endHour)}. Kiểm tra rồi bấm “Đặt sân”.`);
    },

    onDismissSuggestions: clearSuggestions,

    onSearch() {
      const ctx = loadContext();
      const query = readSearchForm();
      const result = searchAvailability(query, ctx);
      state.search = { ...result, visible: CONFIG.searchPageSize, date: query.date };
      renderSearchResults(state.search);
    },

    onResultPick(index) {
      const item = state.search?.results?.[index];
      if (!item) return;
      applySelection({ courtId: item.courtId, startHour: item.startHour, endHour: item.endHour }, item.date);
      document.getElementById('lich-san').scrollIntoView({ block: 'start' });
      toast.success(`Đã chọn ${item.courtName} · ${formatTimeRange(item.startHour, item.endHour)}. Kiểm tra rồi bấm “Đặt sân”.`);
    },

    onMoreResults() {
      if (!state.search) return;
      state.search.visible += CONFIG.searchPageSize;
      renderSearchResults(state.search);
    },
  });

  // ── Khởi tạo ──────────────────────────────────────────────────────────────
  const { today, min, max } = bounds();
  initSearchForm({ days: dateRange(min, max), today });
  renderPriceTable(buildPriceBands(loadContext().rules));
  render();

  // Dữ liệu thay đổi (đặt sân, hủy, tab khác…) → vẽ lại lưới và kết quả tìm.
  onBookingsChanged(() => {
    render({ force: false });
  });
  // Giờ trôi qua → các ô chuyển sang "đã qua giờ".
  setInterval(() => render({ force: false }), 30 * 1000);

  // Mở sẵn đúng mục khi vào bằng đường dẫn có #.
  if (window.location.hash === '#lich-san' || window.location.hash === '#tim-nhanh' || window.location.hash === '#bang-gia') {
    requestAnimationFrame(() => document.querySelector(window.location.hash)?.scrollIntoView({ block: 'start' }));
  }

}
