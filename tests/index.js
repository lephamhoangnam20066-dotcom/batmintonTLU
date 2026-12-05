// tests/index.js
// Cầu nối cho lệnh `node --test tests/` (script "test" trong package.json).
//  • Node 18–20: lệnh duyệt thư mục tests/ và tự chạy từng tệp *.test.js; tệp này không làm gì thêm.
//  • Node ≥ 21 : đối số `tests/` không còn được hiểu là thư mục mà là một đường dẫn tệp (Node sẽ nạp
//    tests/index.js), nên tệp này nạp thủ công mọi tệp *.test.js để lệnh vẫn chạy được.
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const major = Number(process.versions.node.split('.')[0]);
if (major >= 21) {
  const dir = dirname(fileURLToPath(import.meta.url));
  const files = readdirSync(dir).filter((name) => name.endsWith('.test.js')).sort();
  for (const name of files) await import(pathToFileURL(join(dir, name)).href);
}
