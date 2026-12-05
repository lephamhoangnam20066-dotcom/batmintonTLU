// js/views/chartView.js
// Biểu đồ cột tự vẽ bằng thẻ <canvas> (không dùng thư viện). Hỗ trợ màn hình độ phân giải cao (DPR),
// tự vẽ lại khi đổi kích thước, tooltip khi rê chuột/chạm vào cột và màu lấy từ biến CSS.

const cssVar = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

/**
 * Chọn thang trục tung "đẹp": bước nhảy là 1, 2 hoặc 5 × 10^n và có tối đa 5 vạch,
 * nhờ đó nhãn luôn tròn (0 – 1 – 2 – 3…, không bao giờ 1,25).
 * @param {number} max giá trị lớn nhất của dữ liệu
 * @param {{integer?:boolean}} [options] integer: bước nhảy tối thiểu là 1 (dùng cho số đếm)
 * @returns {{max:number, step:number, ticks:number}}
 */
export function niceScale(max, { integer = false } = {}) {
  if (!(max > 0)) return { max: 1, step: 1, ticks: 1 };
  const start = Math.floor(Math.log10(max)) - 2;
  for (let e = start; e <= start + 6; e++) {
    for (const f of [1, 2, 5]) {
      const step = f * 10 ** e;
      if (integer && step < 1) continue;
      const ticks = Math.ceil(max / step - 1e-9);
      if (ticks <= 5) return { max: step * ticks, step, ticks };
    }
  }
  return { max, step: max / 4, ticks: 4 };
}

function topRoundedBar(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h));
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

/**
 * Vẽ biểu đồ cột.
 * @param {HTMLCanvasElement} canvas
 * @param {{labels:string[], values:number[], formatValue:(v:number)=>string, formatAxis?:(v:number)=>string,
 *          ariaLabel:string, emptyText?:string, highlightMax?:boolean, integerAxis?:boolean}} options
 * @returns {{redraw:Function, destroy:Function}}
 */
export function drawBarChart(canvas, options) {
  const { labels, values, formatValue, formatAxis = formatValue, ariaLabel, emptyText = 'Chưa có dữ liệu', highlightMax = true, integerAxis = false } = options;
  const ctx = canvas.getContext('2d');
  let hovered = -1;
  let layout = null;

  canvas.setAttribute('role', 'img');
  const best = values.length ? values.indexOf(Math.max(...values)) : -1;
  canvas.setAttribute(
    'aria-label',
    `${ariaLabel}.${best >= 0 && values[best] > 0 ? ` Cao nhất: ${labels[best]} – ${formatValue(values[best])}.` : ''}`,
  );

  function draw() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(220, rect.width);
    const height = Math.max(160, rect.height);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const primary = cssVar('--color-primary', '#166534');
    const primaryDark = cssVar('--color-primary-dark', '#14532d');
    const accent = cssVar('--color-accent', '#b45309');
    const muted = cssVar('--color-text-muted', '#55655a');
    const grid = cssVar('--color-border', '#d9e4db');
    const font = cssVar('--font-sans', 'system-ui, sans-serif');

    const maxValue = Math.max(0, ...values);
    const scale = niceScale(maxValue, { integer: integerAxis });
    const niceMax = scale.max;
    const ticks = scale.ticks;
    ctx.font = `11px ${font}`;
    const axisTexts = Array.from({ length: ticks + 1 }, (_, i) => formatAxis(scale.step * i));
    const left = Math.ceil(Math.max(...axisTexts.map((t) => ctx.measureText(t).width))) + 14;
    const right = 10;
    const top = 22;
    const bottom = 30;
    const plotW = width - left - right;
    const plotH = height - top - bottom;
    const n = values.length;
    const slot = n ? plotW / n : plotW;
    const barW = Math.min(Math.max(slot * 0.62, 4), 48);

    // Lưới ngang + nhãn trục tung
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1;
    for (let i = 0; i <= ticks; i++) {
      const y = Math.round(top + plotH * (1 - i / ticks)) + 0.5;
      ctx.strokeStyle = grid;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(width - right, y);
      ctx.stroke();
      ctx.fillStyle = muted;
      ctx.fillText(axisTexts[i], left - 8, y);
    }

    layout = { left, top, plotW, plotH, slot, barW, n, width, height };

    if (n === 0 || maxValue === 0) {
      ctx.fillStyle = muted;
      ctx.textAlign = 'center';
      ctx.font = `13px ${font}`;
      ctx.fillText(emptyText, left + plotW / 2, top + plotH / 2);
    }

    // Cột
    const labelStep = Math.max(1, Math.ceil(40 / Math.max(slot, 1)));
    ctx.textAlign = 'center';
    values.forEach((value, i) => {
      const h = (value / niceMax) * plotH;
      const x = left + slot * i + (slot - barW) / 2;
      const y = top + plotH - h;
      ctx.fillStyle = i === hovered ? accent : highlightMax && i === best && value > 0 ? primaryDark : primary;
      if (h > 0) {
        topRoundedBar(ctx, x, y, barW, h, 4);
        ctx.fill();
      }
      if (i % labelStep === 0 || i === hovered) {
        ctx.fillStyle = i === hovered ? primaryDark : muted;
        ctx.font = `${i === hovered ? '700 ' : ''}11px ${font}`;
        ctx.textBaseline = 'top';
        ctx.fillText(labels[i], x + barW / 2, top + plotH + 8);
      }
    });

    // Tooltip
    if (hovered >= 0 && hovered < n) {
      const text1 = labels[hovered];
      const text2 = formatValue(values[hovered]);
      ctx.font = `600 12px ${font}`;
      const boxW = Math.max(ctx.measureText(text1).width, ctx.measureText(text2).width) + 20;
      const boxH = 40;
      const cx = left + slot * hovered + slot / 2;
      const barTop = top + plotH - (values[hovered] / niceMax) * plotH;
      const bx = Math.min(Math.max(cx - boxW / 2, 2), width - boxW - 2);
      const by = Math.max(barTop - boxH - 8, 2);
      ctx.fillStyle = primaryDark;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(bx, by, boxW, boxH, 8) : ctx.rect(bx, by, boxW, boxH);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text1, bx + boxW / 2, by + 13);
      ctx.font = `800 13px ${font}`;
      ctx.fillText(text2, bx + boxW / 2, by + 28);
    }
  }

  function indexAt(event) {
    if (!layout) return -1;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left - layout.left;
    if (x < 0 || x > layout.plotW) return -1;
    const i = Math.floor(x / layout.slot);
    return i >= 0 && i < layout.n ? i : -1;
  }
  const onMove = (event) => {
    const i = indexAt(event);
    if (i !== hovered) {
      hovered = i;
      draw();
    }
  };
  const onLeave = () => {
    if (hovered !== -1) {
      hovered = -1;
      draw();
    }
  };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onMove);
  canvas.addEventListener('pointerleave', onLeave);

  let frame = 0;
  const redraw = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  };
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(redraw) : null;
  if (observer) observer.observe(canvas);
  else window.addEventListener('resize', redraw);

  draw();
  return {
    redraw,
    destroy() {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', redraw);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
    },
  };
}
