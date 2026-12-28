#!/usr/bin/env node
/**
 * Cổng kiểm tra quy chuẩn đồng bộ Single Source of Truth cho Common UI Kit (`@core/ui`):
 *   1. `no-direct-ui-vendor`: Cấm import trực tiếp thư viện UI vendor bên ngoài `src/core/ui/**`.
 *   2. `no-legacy-button-variant`: Cấm dùng variant cũ (`primary`, `danger`, `danger-outline`).
 *   3. `no-raw-form-control`: Cấm dùng thẻ `<input>`, `<textarea>`, `<select>` thô ngoài `src/core/ui/**`
 *      (trừ `<input type="file|hidden|color|date|time|datetime-local|month|week">`).
 *   4. `no-raw-table`: Cấm dùng `<table>` thô ngoài `src/core/ui/**` (phải dùng `<Table>` hoặc `<DataTable>`).
 *   5. `no-direct-loader-spin`: Cấm dùng `<Loader2 ... animate-spin>` ngoài `spinner.tsx` (phải dùng `<Spinner />`).
 *
 * Bỏ qua 1 dòng có chủ đích: thêm comment `ui-convention-ok` trên cùng dòng.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCAN_DIRS = ['src/modules', 'src/project-modules', 'src/core/data', 'src/core/hooks'];
const BASELINE_FILE = join(ROOT, 'scripts', 'ui-conventions-baseline.json');
const SUPPRESS = 'ui-convention-ok';

const DIRECT_VENDOR_IMPORT =
  /from\s+['"](?:radix-ui|@radix-ui\/[^'"]+|sonner|cmdk|vaul|embla-carousel-react|react-day-picker|react-resizable-panels|input-otp)['"]/;
const LEGACY_BUTTON_VARIANT = /\bvariant=(?:"(?:primary|danger|danger-outline)"|'?(?:primary|danger|danger-outline)'?)/;
const RAW_FORM_TAG = /<(?:input|textarea|select)(?=[\s>])/;
const ALLOWED_RAW_INPUT_TYPE = /\btype=["'](?:file|hidden|color|date|time|datetime-local|month|week)["']/;
const RAW_TABLE_TAG = /<table(?=[\s>])/;
const DIRECT_LOADER_SPIN = /<Loader2\b[^>]*animate-spin/;

const toPosix = (p) => p.split(sep).join('/');

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = toPosix(relative(ROOT, full));
    if (statSync(full).isDirectory()) {
      walk(full, out);
    } else if (
      (name.endsWith('.ts') || name.endsWith('.tsx')) &&
      !name.endsWith('.test.ts') &&
      !name.endsWith('.test.tsx')
    ) {
      out.push(rel);
    }
  }
  return out;
}

function checkFile(rel) {
  const lines = readFileSync(join(ROOT, rel), 'utf8').split('\n');
  const isTsx = rel.endsWith('.tsx');
  const problems = [];

  lines.forEach((raw, idx) => {
    if (raw.includes(SUPPRESS)) return;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*')) return;

    if (DIRECT_VENDOR_IMPORT.test(raw)) {
      problems.push({ line: idx + 1, rule: 'no-direct-ui-vendor', text: trimmed });
    }
    if (isTsx && LEGACY_BUTTON_VARIANT.test(raw)) {
      problems.push({ line: idx + 1, rule: 'no-legacy-button-variant', text: trimmed });
    }
    if (isTsx && RAW_FORM_TAG.test(raw)) {
      const snippet = lines.slice(idx, Math.min(lines.length, idx + 4)).join(' ');
      const isAllowedNativeInput = /<input\b/.test(raw) && ALLOWED_RAW_INPUT_TYPE.test(snippet);
      if (!isAllowedNativeInput) {
        problems.push({ line: idx + 1, rule: 'no-raw-form-control', text: trimmed });
      }
    }
    if (isTsx && RAW_TABLE_TAG.test(raw)) {
      problems.push({ line: idx + 1, rule: 'no-raw-table', text: trimmed });
    }
    if (isTsx && DIRECT_LOADER_SPIN.test(raw)) {
      problems.push({ line: idx + 1, rule: 'no-direct-loader-spin', text: trimmed });
    }
  });

  return problems;
}

const files = SCAN_DIRS.flatMap((d) => (existsSync(join(ROOT, d)) ? walk(join(ROOT, d), []) : []));
const results = new Map(files.map((f) => [f, checkFile(f)]));

if (process.argv.includes('--write-baseline')) {
  const dirty = [...results].filter(([, p]) => p.length > 0).map(([f]) => f).sort();
  writeFileSync(BASELINE_FILE, `${JSON.stringify(dirty, null, 2)}\n`);
  console.log(`check-ui-conventions: baseline ghi ${dirty.length} file.`);
  process.exit(0);
}

const baseline = new Set(existsSync(BASELINE_FILE) ? JSON.parse(readFileSync(BASELINE_FILE, 'utf8')) : []);
let failed = 0;

for (const [file, problems] of results) {
  if (baseline.has(file)) continue;
  for (const p of problems) {
    failed++;
    console.error(`${file}:${p.line}  [${p.rule}]  ${p.text.slice(0, 140)}`);
  }
}

if (failed > 0) {
  console.error(
    `\ncheck-ui-conventions: ${failed} vi phạm. Dùng component chuẩn từ @core/ui (hoặc thêm "${SUPPRESS}" nếu có lý do đặc biệt).`,
  );
  process.exit(1);
}

console.log(`check-ui-conventions: OK (${files.length} file, ${baseline.size} file cũ trong baseline).`);
