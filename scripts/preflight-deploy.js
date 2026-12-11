'use strict';

/**
 * Production Cutover Preflight Checker (read-only, zero DB mutations).
 * Usage: npm run deploy:preflight
 */

const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '..');
const { disableDemoAccounts } = require(
  path.join(REPO_ROOT, 'packages', 'database', 'scripts', 'disable-demo-accounts.js'),
);

const DEFAULT_SECRETS = new Set([
  'dev-ephemeral-session-secret-change-in-production',
  'ci-ephemeral-session-secret-minimum-32-chars-2026',
  'change-me-in-production',
]);

function checkEnvRule(results, key, opts) {
  const raw = (process.env[key] || '').trim();
  const status = opts.required ? 'FAIL' : 'WARN';
  if (!raw) {
    results.push({ key, status, message: `Chưa thiết lập ${key}.` });
    return;
  }
  if (opts.minLen && raw.length < opts.minLen) {
    results.push({ key, status, message: `${key} quá ngắn (cần >= ${opts.minLen} ký tự).` });
    return;
  }
  if (opts.noDefault && DEFAULT_SECRETS.has(raw)) {
    results.push({ key, status: 'FAIL', message: `${key} đang dùng giá trị mặc định/dev, không an toàn.` });
    return;
  }
  if (opts.custom) {
    const customMsg = opts.custom(raw);
    if (customMsg) {
      results.push({ key, status, message: customMsg });
      return;
    }
  }
  results.push({ key, status: 'PASS', message: opts.okMessage || 'Đã cấu hình hợp lệ.' });
}

function checkStorageWritable(results) {
  const storageRoot = (process.env.STORAGE_ROOT || '').trim();
  if (!storageRoot) {
    results.push({
      key: 'STORAGE_ROOT',
      status: 'WARN',
      message: 'Chưa đặt STORAGE_ROOT (Render Production bắt buộc trỏ về /data/storage trên Persistent Disk).',
    });
    return;
  }
  const probeFile = path.join(storageRoot, `.preflight_probe_${process.pid}.tmp`);
  try {
    fs.mkdirSync(storageRoot, { recursive: true });
    fs.writeFileSync(probeFile, 'ok', 'utf8');
    results.push({ key: 'STORAGE_ROOT', status: 'PASS', message: `Thư mục lưu trữ ghi được (${storageRoot}).` });
  } catch (err) {
    results.push({
      key: 'STORAGE_ROOT',
      status: 'FAIL',
      message: `Không ghi được vào ${storageRoot}: ${err instanceof Error ? err.message : String(err)}`,
    });
  } finally {
    try {
      if (fs.existsSync(probeFile)) fs.unlinkSync(probeFile);
    } catch {
      // ignore probe cleanup error
    }
  }
}

async function checkDatabaseCutover(results) {
  const dbUrl = (process.env.PG_DATABASE_URL || process.env.DATABASE_URL || '').trim();
  if (!dbUrl || !/^postgres(ql)?:\/\//i.test(dbUrl)) {
    results.push({
      key: 'DB_CUTOVER',
      status: 'FAIL',
      message: 'Chưa trỏ DATABASE_URL/PG_DATABASE_URL sang Neon PostgreSQL.',
    });
    return;
  }

  let client;
  try {
    const { PrismaClient } = require(
      path.join(REPO_ROOT, 'packages', 'database', 'generated', 'postgres-client'),
    );
    client = new PrismaClient({ datasources: { db: { url: dbUrl } } });
    await client.$queryRaw`SELECT 1`;
    results.push({ key: 'DB_CONNECT', status: 'PASS', message: 'Kết nối Neon PostgreSQL thành công.' });

    const audit = await disableDemoAccounts({ apply: false, client });
    if (audit.activeDemoCount > 0) {
      results.push({
        key: 'DEMO_ACCOUNTS',
        status: 'FAIL',
        message: `Còn ${audit.activeDemoCount} tài khoản demo đang bật (${audit.activeDemoEmails.join(', ')}). Chạy: npm run db:disable-demo-accounts -- --apply`,
      });
    } else {
      results.push({ key: 'DEMO_ACCOUNTS', status: 'PASS', message: 'Đã khóa toàn bộ 11 tài khoản demo.' });
    }

    if (audit.nonDemoActiveAdminCount < 1) {
      results.push({
        key: 'REAL_ADMIN',
        status: 'FAIL',
        message: 'Chưa có tài khoản ADMIN thật ngoài danh sách demo. Chạy: npm run db:provision:admin',
      });
    } else {
      results.push({
        key: 'REAL_ADMIN',
        status: 'PASS',
        message: `Đã có ${audit.nonDemoActiveAdminCount} tài khoản ADMIN thật.`,
      });
    }
  } catch (err) {
    results.push({
      key: 'DB_CONNECT',
      status: 'FAIL',
      message: `Lỗi kết nối/truy vấn PostgreSQL: ${err instanceof Error ? err.message : String(err)}`,
    });
  } finally {
    if (client) {
      await client.$disconnect().catch(() => null);
    }
  }
}

async function main() {
  const results = [];

  checkEnvRule(results, 'SESSION_SECRET', { required: true, minLen: 32, noDefault: true });
  checkEnvRule(results, 'VAULT_MASTER_KEY', { required: true, minLen: 32, noDefault: true });
  checkEnvRule(results, 'WEBHOOK_SECRET', { required: true, minLen: 16 });
  checkEnvRule(results, 'GMAIL_PUSH_VERIFICATION_TOKEN', { required: false, minLen: 16 });
  checkEnvRule(results, 'SKIP_SEED_ACCOUNTS', {
    required: true,
    custom: (v) => (v === 'true' ? null : 'Nên đặt SKIP_SEED_ACCOUNTS=true trên server vận hành thật.'),
  });
  checkEnvRule(results, 'PUBLIC_WEBHOOK_BASE_URL', {
    required: true,
    custom: (v) =>
      v.startsWith('https://') && !v.includes('localhost') && !v.includes('127.0.0.1')
        ? null
        : 'PUBLIC_WEBHOOK_BASE_URL phải là domain HTTPS công khai (không dùng localhost).',
  });
  checkEnvRule(results, 'DATABASE_URL', {
    required: true,
    custom: (v) => {
      if (!/^postgres(ql)?:\/\//i.test(v)) return 'DATABASE_URL phải dùng PostgreSQL (Neon) khi deploy thật.';
      if (v.includes('-pooler') && (!v.includes('pgbouncer=true') || !v.includes('connection_limit='))) {
        return 'Neon pooler URL cần có đủ ?pgbouncer=true&connection_limit=15&sslmode=require.';
      }
      return null;
    },
  });
  checkEnvRule(results, 'DIRECT_URL', {
    required: true,
    custom: (v) => (/^postgres(ql)?:\/\//i.test(v) ? null : 'DIRECT_URL phải là URL PostgreSQL trực tiếp (non-pooler).'),
  });

  checkStorageWritable(results);
  await checkDatabaseCutover(results);

  const failCount = results.filter((r) => r.status === 'FAIL').length;
  const warnCount = results.filter((r) => r.status === 'WARN').length;

  console.log('\n=== TOÀN TRUNG CRM V2 — DEPLOY PREFLIGHT CHECKLIST ===');
  for (const r of results) {
    console.log(`[${r.status.padEnd(4)}] ${r.key.padEnd(30)} ${r.message}`);
  }
  console.log(`\nTổng kết: PASS=${results.filter((r) => r.status === 'PASS').length}, WARN=${warnCount}, FAIL=${failCount}`);
  process.exit(failCount > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('[deploy:preflight] Fatal:', err);
  process.exit(1);
});
