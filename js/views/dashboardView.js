// js/views/dashboardView.js
// Trang thống kê của quản trị viên: thẻ KPI, 4 biểu đồ cột vẽ bằng canvas, danh sách giờ đông nhất.

import { esc } from '../utils/dom.js';
import { formatCompactMoney, formatMoney, formatPercent } from '../utils/format.js';
import { drawBarChart } from './chartView.js';

const charts = new Map();

function chart(id, options) {
  charts.get(id)?.destroy();
  charts.set(id, drawBarChart(document.getElementById(id), options));
}

export function renderKpis(host, kpis) {
  host.innerHTML = kpis
    .map(
      (k) =>
        `<article class="card kpi"><p class="kpi__label">${esc(k.label)}</p><p class="kpi__value">${esc(k.value)}</p>${k.sub ? `<p class="kpi__sub">${esc(k.sub)}</p>` : ''}</article>`,
    )
    .join('');
}

/**
 * @param {{daily:{labels:string[],values:number[]}, monthly:{labels:string[],values:number[]},
 *          occupancy:{labels:string[],values:number[]}, hours:{labels:string[],values:number[]},
 *          busiest:{hour:number,count:number}[], rangeDays:number}} model
 */
export function renderCharts(model) {
  document.getElementById('range-label-day').textContent = `${model.rangeDays} ngày gần nhất`;
  document.getElementById('range-label-occ').textContent = `${model.rangeDays} ngày gần nhất`;
  document.getElementById('range-label-hour').textContent = `${model.rangeDays} ngày gần nhất`;

  chart('chart-day', {
    ...model.daily,
    formatValue: formatMoney,
    formatAxis: formatCompactMoney,
    ariaLabel: `Biểu đồ cột doanh thu theo ngày trong ${model.rangeDays} ngày gần nhất`,
  });
  chart('chart-month', {
    ...model.monthly,
    formatValue: formatMoney,
    formatAxis: formatCompactMoney,
    ariaLabel: 'Biểu đồ cột doanh thu theo tháng',
  });
  chart('chart-occupancy', {
    ...model.occupancy,
    formatValue: (v) => formatPercent(v, 1),
    formatAxis: (v) => formatPercent(v, Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? 0 : 1),
    ariaLabel: 'Biểu đồ cột tỷ lệ lấp đầy từng sân',
  });
  chart('chart-hours', {
    ...model.hours,
    formatValue: (v) => `${v} lượt đặt`,
    formatAxis: (v) => String(Math.round(v)),
    integerAxis: true,
    ariaLabel: 'Biểu đồ cột số lượt đặt theo khung giờ',
  });

  const list = document.getElementById('busiest-list');
  list.innerHTML = model.busiest.length
    ? model.busiest
        .map(
          (r, i) =>
            `<li><span>Top ${i + 1}: <strong>${String(r.hour).padStart(2, '0')}:00 – ${String(r.hour + 1).padStart(2, '0')}:00</strong></span><span>${r.count} lượt đặt</span></li>`,
        )
        .join('')
    : '<li>Chưa có dữ liệu đặt sân trong khoảng này.</li>';
}

export function destroyCharts() {
  charts.forEach((c) => c.destroy());
  charts.clear();
}
