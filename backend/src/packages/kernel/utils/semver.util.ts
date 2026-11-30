/**
 * Bộ tiện ích Semantic Versioning (SemVer 2.0.0) thuần TypeScript — không phụ thuộc package ngoài.
 * Hỗ trợ: parse, validate, compare (bao gồm prerelease), diff bump, và đánh giá range (^, ~, >=, <=, >, <, =, *, ||).
 */
export const SEMVER_REGEX =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

export interface ParsedSemver {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease: readonly string[];
  readonly build: readonly string[];
  readonly raw: string;
}

export type SemverBumpType = 'major' | 'minor' | 'patch' | 'prerelease' | 'none' | 'downgrade';

export function isValidSemver(value: string): boolean {
  return typeof value === 'string' && SEMVER_REGEX.test(value.trim());
}

export function parseSemver(value: string): ParsedSemver | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/^v/i, '');
  const match = SEMVER_REGEX.exec(trimmed);
  if (!match) return null;

  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  const prerelease = match[4] ? match[4].split('.') : [];
  const build = match[5] ? match[5].split('.') : [];

  return {
    major,
    minor,
    patch,
    prerelease,
    build,
    raw: trimmed,
  };
}

function compareIdentifiers(a: string, b: string): -1 | 0 | 1 {
  const aNum = /^\d+$/.test(a);
  const bNum = /^\d+$/.test(b);
  if (aNum && bNum) {
    const na = Number(a);
    const nb = Number(b);
    return na < nb ? -1 : na > nb ? 1 : 0;
  }
  if (aNum && !bNum) return -1;
  if (!aNum && bNum) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    return a === b ? 0 : a < b ? -1 : 1;
  }

  if (pa.major !== pb.major) return pa.major < pb.major ? -1 : 1;
  if (pa.minor !== pb.minor) return pa.minor < pb.minor ? -1 : 1;
  if (pa.patch !== pb.patch) return pa.patch < pb.patch ? -1 : 1;

  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0;
  if (pa.prerelease.length === 0) return 1;
  if (pb.prerelease.length === 0) return -1;

  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i++) {
    const ia = pa.prerelease[i];
    const ib = pb.prerelease[i];
    if (ia === undefined) return -1;
    if (ib === undefined) return 1;
    const cmp = compareIdentifiers(ia, ib);
    if (cmp !== 0) return cmp;
  }
  return 0;
}

export function diffSemverBump(fromVersion: string, toVersion: string): SemverBumpType {
  const cmp = compareSemver(toVersion, fromVersion);
  if (cmp < 0) return 'downgrade';
  if (cmp === 0) return 'none';

  const from = parseSemver(fromVersion);
  const to = parseSemver(toVersion);
  if (!from || !to) return 'patch';

  if (to.major > from.major) return 'major';
  if (to.minor > from.minor) return 'minor';
  if (to.patch > from.patch) return 'patch';
  return 'prerelease';
}

function satisfiesSingleComparator(version: ParsedSemver, comp: string): boolean {
  const trimmed = comp.trim();
  if (!trimmed || trimmed === '*') return true;

  if (trimmed.startsWith('^')) {
    const target = parseSemver(trimmed.slice(1));
    if (!target) return false;
    if (compareSemver(version.raw, target.raw) < 0) return false;
    if (target.major > 0) {
      return version.major === target.major;
    }
    if (target.minor > 0) {
      return version.major === 0 && version.minor === target.minor;
    }
    return version.major === 0 && version.minor === 0 && version.patch === target.patch;
  }

  if (trimmed.startsWith('~')) {
    const target = parseSemver(trimmed.slice(1));
    if (!target) return false;
    if (compareSemver(version.raw, target.raw) < 0) return false;
    return version.major === target.major && version.minor === target.minor;
  }

  const opMatch = /^(>=|<=|>|<|=)?\s*(.+)$/.exec(trimmed);
  if (!opMatch) return false;
  const op = opMatch[1] ?? '=';
  const rawTarget = opMatch[2]!.trim();
  if (rawTarget === '*' || rawTarget.toLowerCase() === 'x') return true;

  // Hỗ trợ dạng rút gọn "1.x" hoặc "1.2.x"
  const wildcardMatch = /^(\d+)(?:\.(\d+|x|\*))?(?:\.(x|\*))?$/i.exec(rawTarget);
  if (
    wildcardMatch &&
    (rawTarget.includes('x') || rawTarget.includes('*') || !parseSemver(rawTarget))
  ) {
    const reqMajor = Number(wildcardMatch[1]);
    const reqMinorRaw = wildcardMatch[2];
    if (version.major !== reqMajor) return false;
    if (reqMinorRaw && reqMinorRaw !== 'x' && reqMinorRaw !== '*') {
      return version.minor === Number(reqMinorRaw);
    }
    return true;
  }

  const target = parseSemver(rawTarget);
  if (!target) return false;
  const cmp = compareSemver(version.raw, target.raw);

  switch (op) {
    case '>=':
      return cmp >= 0;
    case '<=':
      return cmp <= 0;
    case '>':
      return cmp > 0;
    case '<':
      return cmp < 0;
    case '=':
    default:
      return cmp === 0;
  }
}

export function satisfiesSemverRange(version: string, range: string): boolean {
  const parsed = parseSemver(version);
  if (!parsed) return false;
  const normalizedRange = range.trim();
  if (!normalizedRange || normalizedRange === '*') return true;

  const orClauses = normalizedRange
    .split('||')
    .map((c) => c.trim())
    .filter(Boolean);

  for (const clause of orClauses) {
    const andParts = clause.split(/\s+/).filter(Boolean);
    const allMatch = andParts.every((part) => satisfiesSingleComparator(parsed, part));
    if (allMatch) return true;
  }
  return false;
}
