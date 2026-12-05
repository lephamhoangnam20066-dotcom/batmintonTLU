// js/controllers/adminPricesController.js
// Quản lý bảng giá theo khung giờ và loại sân.

import { COURT_TYPE, COURT_TYPE_LABELS } from '../config.js';
import { PriceRuleModel } from '../models/PriceRule.js';
import { findUncoveredHours, validatePriceRule } from '../services/pricingService.js';
import { bindRowActions, openPriceForm, renderPriceTables } from '../views/adminView.js';
import { confirmDialog } from '../views/modalView.js';
import { toast } from '../views/toastView.js';
import { formatTimeRange } from '../utils/format.js';
import { emitBookingsChanged, onBookingsChanged } from './context.js';

export function init() {
  const host = document.getElementById('price-tables');

  function render() {
    const rules = PriceRuleModel.all();
    renderPriceTables(host, {
      rules,
      gaps: {
        [COURT_TYPE.STANDARD]: findUncoveredHours(COURT_TYPE.STANDARD, rules),
        [COURT_TYPE.VIP]: findUncoveredHours(COURT_TYPE.VIP, rules),
      },
    });
  }

  const toRule = (values, id) => ({
    id,
    courtType: values.courtType,
    startHour: Number(values.startHour),
    endHour: Number(values.endHour),
    price: Number(values.price),
    label: (values.label || '').trim(),
  });

  document.getElementById('add-rule').addEventListener('click', () => {
    openPriceForm({
      onSubmit(values) {
        const rule = toRule(values);
        const check = validatePriceRule(rule, PriceRuleModel.all());
        if (!check.ok) return check;
        PriceRuleModel.create(rule);
        emitBookingsChanged();
        render();
        toast.success('Đã thêm khung giá mới.');
        return { ok: true };
      },
    });
  });

  bindRowActions(host, async (action, id) => {
    const rule = PriceRuleModel.findById(id);
    if (!rule) return;

    if (action === 'edit') {
      openPriceForm({
        rule,
        onSubmit(values) {
          const next = toRule(values, id);
          const check = validatePriceRule(next, PriceRuleModel.all());
          if (!check.ok) return check;
          PriceRuleModel.update(id, { courtType: next.courtType, startHour: next.startHour, endHour: next.endHour, price: next.price, label: next.label });
          emitBookingsChanged();
          render();
          toast.success('Đã lưu khung giá.');
          return { ok: true };
        },
      });
    }

    if (action === 'delete') {
      const ok = await confirmDialog({
        title: 'Xóa khung giá?',
        message: `Khung ${formatTimeRange(rule.startHour, rule.endHour)} của ${COURT_TYPE_LABELS[rule.courtType]} sẽ bị xóa. Nếu không có khung giá khác phủ các giờ này, khách sẽ không đặt được các giờ đó. Đơn đã tạo không bị ảnh hưởng.`,
        confirmText: 'Xóa khung giá',
        cancelText: 'Giữ lại',
        tone: 'danger',
      });
      if (!ok) return;
      PriceRuleModel.remove(id);
      emitBookingsChanged();
      render();
      toast.success('Đã xóa khung giá.');
    }
  });

  onBookingsChanged(render);
  render();
}
