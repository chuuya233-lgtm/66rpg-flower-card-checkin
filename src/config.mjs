import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');

function loadDotEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }

    if (!(key in process.env) || process.env[key] === '') {
      process.env[key] = val;
    }
  }
}

export function getBeijingDateStr(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function getBeijingTimeStr(date = new Date()) {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function getBeijingWeekdayName(date = new Date()) {
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    weekday: 'long',
  }).format(date);
}

export function isPastStopDate(stopAfterDate) {
  if (!stopAfterDate) return false;
  const trimmed = stopAfterDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    console.warn(`[WARN] STOP_AFTER_DATE 格式无效 ("${trimmed}")，应为 YYYY-MM-DD，已忽略。`);
    return false;
  }
  return getBeijingDateStr() > trimmed;
}

export function loadConfig() {
  loadDotEnv();

  const extraUrlsRaw =
    process.env.EXTRA_URLS !== undefined
      ? process.env.EXTRA_URLS
      : 'https://www.66rpg.com/home';

  const extraUrls = extraUrlsRaw
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);

  const rawMode = (process.env.CHECKIN_MODE || 'weekend').trim().toLowerCase();
  const checkinMode = rawMode === 'daily' ? 'daily' : 'weekend';

  return {
    targetUrl: (process.env.TARGET_URL || 'https://www.66rpg.com/').trim(),
    extraUrls,
    checkinMode,
    keepaliveWednesday: String(process.env.KEEPALIVE_WEDNESDAY ?? 'true').toLowerCase() !== 'false',
    sessionB64: (process.env.SESSION_B64 || '').trim(),
    qqEmail: (process.env.QQ_EMAIL || '').trim(),
    qqAuthCode: (process.env.QQ_AUTH_CODE || '').trim(),
    notifyTo: (process.env.NOTIFY_TO || process.env.QQ_EMAIL || '').trim(),
    notifyOnSuccess: String(process.env.NOTIFY_ON_SUCCESS || '').toLowerCase() === 'true',
    uploadScreenshot: String(process.env.UPLOAD_SCREENSHOT || '').toLowerCase() === 'true',
    stopAfterDate: (process.env.STOP_AFTER_DATE || '').trim(),
    ghPat: (process.env.GH_PAT || '').trim(),
    githubRepository: (process.env.GITHUB_REPOSITORY || '').trim(),
    isGitHubActions: process.env.GITHUB_ACTIONS === 'true',
    maxRetries: Math.max(1, Number.parseInt(process.env.MAX_RETRIES || '3', 10) || 3),
  };
}
