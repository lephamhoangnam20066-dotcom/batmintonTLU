// js/controllers/adminCourtsController.js
// Quản lý sân: thêm, sửa, xóa, chuyển trạng thái Hoạt động / Bảo trì.

import { COURT_STATUS } from '../config.js';
import { BookingModel } from '../models/Booking.js';
import { CourtModel } from '../models/Court.js';
import { findOpenBookingsForCourt } from '../services/bookingService.js';
import { validateCourt } from '../services/validationService.js';
import { bindRowActions, openCourtForm, renderCourtTable } from '../views/adminView.js';
import { confirmDialog } from '../views/modalView.js';
import { toast } from '../views/toastView.js';
import { emitBookingsChanged, onBookingsChanged } from './context.js';

export function init() {
  const host = document.getElementById('court-table');

  const openCount = (court) => findOpenBookingsForCourt(BookingModel.all(), court.id, new Date()).length;

  function render() {
    renderCourtTable(host, CourtModel.all().map((court) => ({ court, openBookings: openCount(court) })));
  }

  document.getElementById('add-court').addEventListener('click', () => {
    openCourtForm({
      onSubmit(values) {
        const check = validateCourt(values, CourtModel.all());
        if (!check.ok) return check;
        CourtModel.create(values);
        emitBookingsChanged();
        render();
        toast.success(`Đã thêm ${values.name.trim()}.`);
        return { ok: true };
      },
    });
  });

  bindRowActions(host, async (action, id) => {
    const court = CourtModel.findById(id);
    if (!court) return;

    if (action === 'edit') {
      openCourtForm({
        court,
        onSubmit(values) {
          const others = CourtModel.all().filter((c) => c.id !== id);
          const check = validateCourt(values, others);
          if (!check.ok) return check;
          CourtModel.update(id, { name: values.name.trim(), type: values.type, status: values.status, note: (values.note || '').trim() });
          emitBookingsChanged();
          render();
          toast.success(`Đã lưu thay đổi cho ${values.name.trim()}.`);
          return { ok: true };
        },
      });
    }

    if (action === 'toggle') {
      const toMaintenance = court.status === COURT_STATUS.ACTIVE;
      const open = openCount(court);
      if (toMaintenance) {
        const ok = await confirmDialog({
          title: `Chuyển ${court.name} sang bảo trì?`,
          message: open > 0
            ? `${court.name} còn ${open} đơn chưa hoàn thành. Sân bảo trì sẽ không nhận đơn mới, nhưng các đơn hiện có vẫn được giữ — bạn cần liên hệ khách hoặc hủy đơn tại mục “Đơn đặt”.`
            : `${court.name} sẽ không nhận đặt sân mới cho đến khi được mở lại.`,
          confirmText: 'Chuyển sang bảo trì',
          cancelText: 'Quay lại',
        });
        if (!ok) return;
      }
      CourtModel.update(id, { status: toMaintenance ? COURT_STATUS.MAINTENANCE : COURT_STATUS.ACTIVE });
      emitBookingsChanged();
      render();
      toast.success(toMaintenance ? `${court.name} đã chuyển sang bảo trì.` : `${court.name} đã hoạt động trở lại.`);
    }

    if (action === 'delete') {
      const open = openCount(court);
      if (open > 0) {
        toast.error(`Không thể xóa ${court.name}: còn ${open} đơn chưa hoàn thành. Hãy hủy các đơn đó trước hoặc chuyển sân sang bảo trì.`);
        return;
      }
      const ok = await confirmDialog({
        title: `Xóa ${court.name}?`,
        message: `Sân sẽ bị xóa khỏi hệ thống. Lịch sử các đơn đã hoàn thành của sân này vẫn được giữ lại. Thao tác này không thể hoàn tác.`,
        confirmText: 'Xóa sân',
        cancelText: 'Giữ lại',
        tone: 'danger',
      });
      if (!ok) return;
      CourtModel.remove(id);
      emitBookingsChanged();
      render();
      toast.success(`Đã xóa ${court.name}.`);
    }
  });

  onBookingsChanged(render);
  render();
}
