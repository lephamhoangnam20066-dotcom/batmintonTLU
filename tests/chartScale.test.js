// Thang trục tung của biểu đồ canvas: nhãn luôn "tròn", tối đa 5 vạch, luôn chứa giá trị lớn nhất.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { niceScale } from '../js/views/chartView.js';

describe('niceScale', () => {
  it('dữ liệu rỗng hoặc toàn 0 → thang 0..1', () => {
    assert.deepEqual(niceScale(0), { max: 1, step: 1, ticks: 1 });
    assert.deepEqual(niceScale(-5), { max: 1, step: 1, ticks: 1 });
  });

  it('bước nhảy luôn là 1, 2 hoặc 5 × 10^n', () => {
    for (const max of [0.7, 1, 3, 4.5, 7, 12, 99, 130, 2_579_000, 980_000, 5_000_001]) {
      const { step } = niceScale(max);
      const mantissa = step / 10 ** Math.floor(Math.log10(step) + 1e-9);
      assert.ok([1, 2, 5].some((m) => Math.abs(mantissa - m) < 1e-6), `max=${max} step=${step}`);
    }
  });

  it('thang luôn bao được giá trị lớn nhất và có tối đa 5 vạch', () => {
    for (const max of [0.0123, 0.05, 1, 4.5, 11, 19, 20, 21, 250, 2_579_000, 987_654_321]) {
      const s = niceScale(max);
      assert.ok(s.max >= max, `max=${max} → ${s.max}`);
      assert.ok(s.ticks >= 1 && s.ticks <= 5, `max=${max} ticks=${s.ticks}`);
      assert.ok(Math.abs(s.max - s.step * s.ticks) < 1e-9 * s.max);
    }
  });

  it('ví dụ cụ thể: doanh thu 2,58 triệu → 0–3 triệu, bước 1 triệu', () => {
    assert.deepEqual(niceScale(2_579_000), { max: 3_000_000, step: 1_000_000, ticks: 3 });
  });

  it('tỷ lệ lấp đầy 4,5% → 0–5%, bước 1%', () => {
    const s = niceScale(0.045);
    assert.ok(Math.abs(s.step - 0.01) < 1e-12 && s.ticks === 5);
  });

  it('số đếm (integer) không bao giờ có bước nhỏ hơn 1', () => {
    assert.equal(niceScale(1, { integer: true }).step, 1);
    assert.equal(niceScale(3, { integer: true }).step, 1);
    assert.deepEqual(niceScale(11, { integer: true }), { max: 15, step: 5, ticks: 3 });
  });
});
