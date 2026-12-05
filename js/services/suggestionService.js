// js/services/suggestionService.js
// Gợi ý phương án thay thế khi khung giờ bị trùng + "Tìm nhanh" sân trống. Hàm thuần.

import { CONFIG, COURT_STATUS } from '../config.js';
import { diffDays, isValidDateStr, toDateStr } from '../utils/date.js';
import { formatHour } from '../utils/format.js';
import { validateBookingRequest } from './bookingService.js';

const isOk = (req, ctx, cfg) => validateBookingRequest(req, ctx, cfg);

function toOption(check, req, extra) {
  return {
    courtId: check.court.id,
    courtName: check.court.name,
    courtType: check.court.type,
    date: req.date,
    startHour: req.startHour,
    endHour: req.endHour,
    total: check.total,
    ...extra,
  };
}

/**
 * Gợi ý tối đa `limit` (mặc định 3) phương án gần nhất khi khung giờ khách chọn bị trùng:
 *  - "other_court": cùng khung giờ nhưng ở sân khác (ưu tiên sân kề bên, cùng loại sân);
 *  - "shift_time": cùng sân nhưng dịch sang khung giờ lân cận (ưu tiên dịch ít giờ nhất, sớm hơn trước).
 * Hai nhóm được xen kẽ (sân khác → giờ lân cận → sân khác …) để khách có lựa chọn đa dạng.
 *
 * @param {{courtId:string, date:string, startHour:number, endHour:number}} request
 * @param {{courts:object[], bookings:object[], rules:object[], now:Date}} ctx
 */
export function suggestAlternatives(request, ctx, { limit = 3 } = {}, cfg = CONFIG) {
  const { courts } = ctx;
  const duration = request.endHour - request.startHour;
  if (!Number.isInteger(duration) || duration < 1 || duration > cfg.maxSlotsPerBooking) return [];

  const originalIndex = Math.max(0, courts.findIndex((c) => c.id === request.courtId));
  const original = courts.find((c) => c.id === request.courtId);

  // A. Cùng giờ, sân khác
  const sameTime = courts
    .map((court, index) => ({
      court,
      distance: Math.abs(index - originalIndex) + (original && court.type !== original.type ? 0.5 : 0),
    }))
    .filter(({ court }) => court.id !== request.courtId && court.status === COURT_STATUS.ACTIVE)
    .sort((a, b) => a.distance - b.distance)
    .map(({ court }) => {
      const req = { ...request, courtId: court.id };
      const check = isOk(req, ctx, cfg);
      return check.ok ? toOption(check, req, { kind: 'other_court', shiftHours: 0 }) : null;
    })
    .filter(Boolean);

  // B. Cùng sân, dịch giờ
  const shifted = [];
  const span = cfg.closeHour - cfg.openHour;
  for (let k = 1; k <= span; k++) {
    for (const sign of [-1, 1]) {
      const startHour = request.startHour + sign * k;
      const req = { ...request, startHour, endHour: startHour + duration };
      const check = isOk(req, ctx, cfg);
      if (check.ok) shifted.push(toOption(check, req, { kind: 'shift_time', shiftHours: sign * k }));
    }
  }

  // Xen kẽ A, B, A, B …
  const result = [];
  let a = 0;
  let b = 0;
  while (result.length < limit && (a < sameTime.length || b < shifted.length)) {
    if (a < sameTime.length) result.push(sameTime[a++]);
    if (result.length < limit && b < shifted.length) result.push(shifted[b++]);
  }
  return result;
}

/**
 * "Tìm nhanh": trả về mọi lựa chọn còn trống, sắp xếp từ rẻ đến đắt.
 * @param {{date:string, duration:number, fromHour:number, toHour:number, courtType?:'any'|'standard'|'vip'}} query
 * @param {{courts:object[], bookings:object[], rules:object[], now:Date}} ctx
 * @returns {{ok:boolean, message?:string, results:object[]}}
 */
export function searchAvailability(query, ctx, cfg = CONFIG) {
  const { date, duration, fromHour, toHour } = query;
  const courtType = query.courtType || 'any';
  const bad = (message) => ({ ok: false, message, results: [] });

  if (!isValidDateStr(date)) return bad('Vui lòng chọn ngày hợp lệ.');
  const ahead = diffDays(toDateStr(ctx.now), date);
  if (ahead < 0) return bad('Không thể tìm khung giờ đã qua.');
  if (ahead > cfg.maxAdvanceDays) return bad(`Chỉ được đặt trước tối đa ${cfg.maxAdvanceDays} ngày.`);
  if (!Number.isInteger(duration) || duration < 1) return bad('Số giờ muốn chơi phải từ 1 giờ trở lên.');
  if (duration > cfg.maxSlotsPerBooking) return bad(`Mỗi đơn tối đa ${cfg.maxSlotsPerBooking} giờ liên tiếp.`);
  if (!Number.isInteger(fromHour) || !Number.isInteger(toHour) || toHour <= fromHour) {
    return bad('Khoảng thời gian mong muốn không hợp lệ (giờ kết thúc phải sau giờ bắt đầu).');
  }
  if (fromHour < cfg.openHour || toHour > cfg.closeHour) {
    return bad(`Sân mở cửa từ ${formatHour(cfg.openHour)} đến ${formatHour(cfg.closeHour)}.`);
  }
  if (toHour - fromHour < duration) {
    return bad(`Khoảng ${formatHour(fromHour)} – ${formatHour(toHour)} ngắn hơn ${duration} giờ muốn chơi.`);
  }

  const results = [];
  ctx.courts.forEach((court, index) => {
    if (courtType !== 'any' && court.type !== courtType) return;
    for (let startHour = fromHour; startHour + duration <= toHour; startHour++) {
      const req = { courtId: court.id, date, startHour, endHour: startHour + duration };
      const check = isOk(req, ctx, cfg);
      if (check.ok) results.push({ ...toOption(check, req, {}), courtOrder: index });
    }
  });
  results.sort((x, y) => x.total - y.total || x.startHour - y.startHour || x.courtOrder - y.courtOrder);
  return { ok: true, results };
}
