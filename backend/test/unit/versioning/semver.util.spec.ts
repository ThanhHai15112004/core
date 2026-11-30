import { describe, it, expect } from '@jest/globals';
import {
  compareSemver,
  diffSemverBump,
  isValidSemver,
  parseSemver,
  satisfiesSemverRange,
} from '@packages/kernel/index.js';

describe('semver.util', () => {
  it('validates and parses SemVer strings including prerelease/build metadata', () => {
    expect(isValidSemver('1.2.3')).toBe(true);
    expect(isValidSemver('2.0.0-rc.1+build.42')).toBe(true);
    expect(isValidSemver('1.2')).toBe(false);
    expect(isValidSemver('01.2.3')).toBe(false);

    const parsed = parseSemver('2.1.4-beta.2+sha123');
    expect(parsed).toMatchObject({
      major: 2,
      minor: 1,
      patch: 4,
      prerelease: ['beta', '2'],
      build: ['sha123'],
    });
  });

  it('compares SemVer precedence and bump diffs accurately', () => {
    expect(compareSemver('1.0.0', '1.0.1')).toBe(-1);
    expect(compareSemver('1.2.0', '1.2.0')).toBe(0);
    expect(compareSemver('2.0.0', '1.9.9')).toBe(1);
    expect(compareSemver('1.0.0-alpha.1', '1.0.0')).toBe(-1);
    expect(compareSemver('1.0.0-alpha.2', '1.0.0-alpha.10')).toBe(-1);

    expect(diffSemverBump('1.0.0', '1.0.1')).toBe('patch');
    expect(diffSemverBump('1.0.0', '1.1.0')).toBe('minor');
    expect(diffSemverBump('1.0.0', '2.0.0')).toBe('major');
    expect(diffSemverBump('1.0.0', '1.0.0')).toBe('none');
    expect(diffSemverBump('1.2.0', '1.1.0')).toBe('downgrade');
  });

  it('evaluates SemVer ranges (^, ~, >=, <, *, ||)', () => {
    expect(satisfiesSemverRange('1.4.2', '^1.0.0')).toBe(true);
    expect(satisfiesSemverRange('2.0.0', '^1.0.0')).toBe(false);
    expect(satisfiesSemverRange('1.2.5', '~1.2.0')).toBe(true);
    expect(satisfiesSemverRange('1.3.0', '~1.2.0')).toBe(false);
    expect(satisfiesSemverRange('1.5.0', '>=1.2.0 <2.0.0')).toBe(true);
    expect(satisfiesSemverRange('2.1.0', '^1.0.0 || ^2.0.0')).toBe(true);
    expect(satisfiesSemverRange('0.9.5', '<1.0.0')).toBe(true);
    expect(satisfiesSemverRange('1.0.0', '<1.0.0')).toBe(false);
  });
});
