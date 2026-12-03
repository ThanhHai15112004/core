import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT, getFlagValue, loadSecurityPolicy } from '../../security/common.mjs';
import { validateTargetUrl } from '../../security/run-dast.mjs';
import { validateProfile } from './scoring.mjs';

export function printHelp() {
  console.log(`
Core Framework — Generic Page & Module Quality Scorecard Runner

Usage:
  node scripts/quality/run-scorecard.mjs --profile <name> [options]
  npm run quality:monitoring -- --api-url http://localhost:3006 --serve-dist

Options:
  --profile <name>                 Profile name in scripts/quality/profiles/<name>.profile.mjs
  --profile-file <path>            Custom path to a profile module
  --api-url <url>                  Backend base URL (without /api/v1), e.g. http://localhost:3006
  --fe-url <url>                   Running Frontend URL (e.g. http://localhost:5173)
  --serve-dist                     Serve production build (frontend/dist) + /api proxy locally
  --min-score <0-100>              Minimum weighted total score to pass (default: 80)
  --concurrency <N>                API burst concurrency (default: 6)
  --skip-browser                   Skip headless Chromium / frontend page checks
  --skip-security                  Skip RBAC / security header / scanner checks
  --skip-bundle                    Skip frontend/dist bundle gzip budget check
  --skip-code                      Skip arch:check / lint / check-hardcode checks
  --skip-custom                    Skip profile-specific custom checks
  --allow-non-standard-staging     Allow non-local/staging hostnames (still blocks prod.*)
  --strict                         Exit with code 1 if score < minScore or any hard gate fails
  --help, -h                       Show this help

Auth environment variables (optional, never logged):
  QUALITY_AUTH_TOKEN               Pre-issued Bearer JWT access token
  QUALITY_REFRESH_TOKEN            Optional refresh token paired with QUALITY_AUTH_TOKEN
  QUALITY_AUTH_IDENTIFIER          Login identifier/email (paired with QUALITY_AUTH_PASSWORD)
  QUALITY_AUTH_PASSWORD            Login password
  QUALITY_LOW_PRIV_TOKEN           Optional low-privilege JWT token to verify 403 RBAC denials
`);
}

export function parseScorecardArgs(argv, env = process.env) {
  const args = Array.isArray(argv) ? argv : [];
  const concurrencyRaw = getFlagValue(args, '--concurrency');
  const minScoreRaw = getFlagValue(args, '--min-score');

  return {
    help: args.includes('--help') || args.includes('-h'),
    profileName: getFlagValue(args, '--profile') ?? env.QUALITY_PROFILE ?? '',
    profileFile: getFlagValue(args, '--profile-file') ?? '',
    apiUrl: getFlagValue(args, '--api-url') ?? env.QUALITY_API_URL ?? '',
    feUrl: getFlagValue(args, '--fe-url') ?? env.QUALITY_FE_URL ?? '',
    serveDist: args.includes('--serve-dist'),
    skipBrowser: args.includes('--skip-browser'),
    skipSecurity: args.includes('--skip-security'),
    skipBundle: args.includes('--skip-bundle'),
    skipCode: args.includes('--skip-code'),
    skipCustom: args.includes('--skip-custom'),
    allowNonStandardStaging: args.includes('--allow-non-standard-staging'),
    strict: args.includes('--strict'),
    minScore: minScoreRaw !== undefined ? Number(minScoreRaw) : 80,
    concurrency: concurrencyRaw !== undefined ? Math.max(1, Number(concurrencyRaw) || 6) : 6,
  };
}

export async function loadProfile({ profileName, profileFile }) {
  let targetPath;
  if (profileFile) {
    targetPath = path.isAbsolute(profileFile) ? profileFile : path.resolve(REPO_ROOT, profileFile);
  } else if (profileName) {
    if (!/^[a-z0-9-]+$/i.test(profileName)) {
      throw new Error(`Invalid profile name "${profileName}". Use alphanumeric/hyphen characters.`);
    }
    targetPath = path.join(REPO_ROOT, 'scripts', 'quality', 'profiles', `${profileName}.profile.mjs`);
  } else {
    throw new Error('Missing --profile <name> or --profile-file <path>. Use --help for usage.');
  }

  const mod = await import(pathToFileURL(targetPath).href);
  const profile = mod.default ?? mod.profile;
  return validateProfile(profile);
}

/**
 * Prevents accidentally aiming active HTTP/browser tests at production domains.
 */
export function assertSafeTargets({ apiUrl, feUrl, allowNonStandardStaging = false }) {
  const policy = loadSecurityPolicy();
  const checked = {};

  if (apiUrl) {
    const res = validateTargetUrl(apiUrl, policy, { allowNonStandardStaging });
    if (!res.valid) throw new Error(`API target blocked: ${res.reason}`);
    checked.apiUrl = res.normalizedUrl;
  }

  if (feUrl) {
    const res = validateTargetUrl(feUrl, policy, { allowNonStandardStaging });
    if (!res.valid) throw new Error(`FE target blocked: ${res.reason}`);
    checked.feUrl = res.normalizedUrl;
  }

  return checked;
}
