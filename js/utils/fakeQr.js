// js/utils/fakeQr.js
// Sinh "mã QR giả lập" (KHÔNG phải QR thật, không quét được) từ một chuỗi — dùng cho màn
// thanh toán chuyển khoản mô phỏng. Ma trận được tạo từ hash của chuỗi nên cùng mã đơn
// luôn ra cùng một hình. Hàm thuần.

const SIZE = 29;

function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function xorshift(seed) {
  let x = seed || 1;
  return () => {
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    return x / 4294967296;
  };
}

/** @returns {boolean[][]} ma trận SIZE×SIZE, true = ô đen. */
export function fakeQrMatrix(text, size = SIZE) {
  const rand = xorshift(fnv1a(String(text)));
  const m = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved = Array.from({ length: size }, () => Array(size).fill(false));

  const finder = (r0, c0) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        reserved[rr][cc] = true;
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const ring = r === 0 || r === 6 || c === 0 || c === 6;
        const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        m[rr][cc] = inside && (ring || core);
      }
    }
  };
  finder(0, 0);
  finder(0, size - 7);
  finder(size - 7, 0);

  // Đường timing
  for (let i = 8; i < size - 8; i++) {
    m[6][i] = m[i][6] = i % 2 === 0;
    reserved[6][i] = reserved[i][6] = true;
  }
  // Dữ liệu giả
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!reserved[r][c]) m[r][c] = rand() < 0.48;
    }
  }
  return m;
}

/** Trả về chuỗi SVG của mã QR giả lập. */
export function fakeQrSvg(text, { size = SIZE, quiet = 2 } = {}) {
  const matrix = fakeQrMatrix(text, size);
  const total = size + quiet * 2;
  let path = '';
  matrix.forEach((row, r) => {
    row.forEach((on, c) => {
      if (on) path += `M${c + quiet} ${r + quiet}h1v1h-1z`;
    });
  });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" role="img" ` +
    `aria-label="Mã QR giả lập cho đơn ${String(text).replace(/[<>&"]/g, '')}" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="#fff"/><path d="${path}" fill="#0f2f1a"/></svg>`
  );
}
