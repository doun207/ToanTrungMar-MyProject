'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const REPO_ROOT = path.resolve(__dirname, '../../../../..');

if (!require.extensions['.ts']) {
  require.extensions['.ts'] = function compileTs(mod, filename) {
    const source = fs.readFileSync(filename, 'utf8');
    const transpiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
      fileName: filename,
    });
    mod._compile(transpiled.outputText, filename);
  };
}

const origResolve = Module._resolveFilename;
Module._resolveFilename = function resolveNotifTest(request, parent, isMain, options) {
  if (request === '@toantrung/contracts') {
    return path.join(REPO_ROOT, 'packages/contracts/src/common/index.ts');
  }
  if (request.startsWith('@toantrung/contracts/')) {
    const sub = request.slice('@toantrung/contracts/'.length);
    return path.join(REPO_ROOT, 'packages/contracts/src', sub, 'index.ts');
  }
  if (request === '@toantrung/database') {
    return path.join(REPO_ROOT, 'packages/database/src/index.ts');
  }
  try {
    return origResolve.call(this, request, parent, isMain, options);
  } catch (err) {
    if (request.startsWith('.') && parent && parent.filename) {
      const candidateTs = path.resolve(path.dirname(parent.filename), `${request}.ts`);
      if (fs.existsSync(candidateTs)) return candidateTs;
      const candidateIndexTs = path.resolve(path.dirname(parent.filename), request, 'index.ts');
      if (fs.existsSync(candidateIndexTs)) return candidateIndexTs;
    }
    throw err;
  }
};

const {
  isNonDeliverableDemoEmail,
  parseEmailList,
  resolveDeliverableEmailRecipients,
} = require('../notifications/delivery.service.ts');

test('NOTIF-01: isNonDeliverableDemoEmail distinguishes seeded/demo/local addresses from real emails', () => {
  assert.equal(isNonDeliverableDemoEmail('admin@toantrung.vn'), true);
  assert.equal(isNonDeliverableDemoEmail('sales.lead@toantrung.vn'), true);
  assert.equal(isNonDeliverableDemoEmail('ADMIN2@TOANTRUNG.VN'), true);
  assert.equal(isNonDeliverableDemoEmail('qa@toantrung.local'), true);
  assert.equal(isNonDeliverableDemoEmail('test@example.com'), true);
  assert.equal(isNonDeliverableDemoEmail(''), true);
  assert.equal(isNonDeliverableDemoEmail('vtv55hd@gmail.com'), false);
  assert.equal(isNonDeliverableDemoEmail('nvkd@toantrung.com.vn'), false);
});

test('NOTIF-02: resolveDeliverableEmailRecipients routes demo users to fallbackRecipient and deduplicates', () => {
  const recipients = resolveDeliverableEmailRecipients(
    [
      { email: 'sales.lead@toantrung.vn', fullName: 'Truong Phong Sales' },
      { email: 'admin2@toantrung.vn', fullName: 'Admin 2' },
      { email: 'admin3@toantrung.vn', fullName: 'Admin 3' },
    ],
    'vtv55hd@gmail.com',
  );
  assert.deepEqual(recipients, ['vtv55hd@gmail.com']);
});

test('NOTIF-03: resolveDeliverableEmailRecipients keeps real employee emails and includes fallbackRecipient once', () => {
  const recipients = resolveDeliverableEmailRecipients(
    [
      { email: 'sales.real@toantrung.com.vn', fullName: 'Sales Real' },
      { email: 'admin2@toantrung.vn', fullName: 'Admin 2' },
      { email: 'VTV55HD@gmail.com', fullName: 'Same Fallback Case' },
    ],
    'vtv55hd@gmail.com',
  );
  assert.deepEqual(recipients, ['sales.real@toantrung.com.vn', 'vtv55hd@gmail.com']);
});

test('NOTIF-04: delivery-config route supports test_offline_delayed with clamped delay, testEmail override, and persisted receipt', () => {
  const routePath = path.join(
    REPO_ROOT,
    'apps/api/src/app/api/v1/notifications/delivery-config/route.ts',
  );
  const src = fs.readFileSync(routePath, 'utf8');
  assert.match(src, /action === 'test_offline_delayed'/);
  assert.match(src, /Math\.min\(60,\s*Math\.max\(5/);
  assert.match(src, /body\.testEmail/);
  assert.match(src, /prisma\.notification\.create/);
  assert.match(src, /bumpDomainRevisions\(\['notifications'\],\s*'test_offline_delayed'\)/);
  assert.match(src, /sendWebPushToUser\(/);
  assert.match(src, /resolveDeliverableEmailRecipients\(/);
  assert.match(src, /sendEmailAlert\(/);
  assert.match(src, /saveLastOfflineTestReceipt\(/);
});

test('NOTIF-05: delivery.service hardens Gmail SMTP formatting, Web Push urgency, and offline receipt storage', () => {
  const servicePath = path.join(
    REPO_ROOT,
    'apps/api/src/core/notifications/delivery.service.ts',
  );
  const src = fs.readFileSync(servicePath, 'utf8');
  assert.match(src, /urgency:\s*'high'/);
  assert.match(src, /replace\(\/\\s\+\/g,\s*''\)/);
  assert.match(src, /from:\s*\{\s*name:/);
  assert.match(src, /text:\s*plainText/);
  assert.match(src, /notif_last_offline_test_v1/);
});

test('NOTIF-06: parseEmailList & resolveDeliverableEmailRecipients support multiple Gmail recipients and deduplicate', () => {
  const list = parseEmailList(
    'vtv55hd@gmail.com, sales@toantrung.com.vn; admin@toantrung.vn\nVTV55HD@gmail.com, bad-email, ceo@toantrung.com.vn',
  );
  assert.deepEqual(list, ['vtv55hd@gmail.com', 'sales@toantrung.com.vn', 'ceo@toantrung.com.vn']);

  const merged = resolveDeliverableEmailRecipients(
    [
      { email: 'admin@toantrung.vn', fullName: 'Admin Demo' },
      { email: 'nvkd@toantrung.com.vn', fullName: 'Sales Real' },
    ],
    'vtv55hd@gmail.com, ceo@toantrung.com.vn, NVKD@toantrung.com.vn',
  );
  assert.deepEqual(merged, ['vtv55hd@gmail.com', 'ceo@toantrung.com.vn', 'NVKD@toantrung.com.vn']);
});

test('NOTIF-07: boot instrumentation starts shift flush ticker and delivery service supports adminReceiveAll + sendInstant24x7 + RBAC', () => {
  const instrPath = path.join(REPO_ROOT, 'apps/web/src/instrumentation.ts');
  const instrSrc = fs.readFileSync(instrPath, 'utf8');
  assert.match(instrSrc, /ensureShiftFlushTicker\(\)/);

  const servicePath = path.join(REPO_ROOT, 'apps/api/src/core/notifications/delivery.service.ts');
  const src = fs.readFileSync(servicePath, 'utf8');
  assert.match(src, /adminReceiveAll:\s*boolean/);
  assert.match(src, /sendInstant24x7:\s*boolean/);
  assert.match(src, /export async function resolveRecipientsWithAdmin/);
  assert.match(src, /const isAdminMonitor = roleCode === 'ADMIN' && cfg\.adminReceiveAll !== false/);
  assert.equal(src.includes('/leads?briefing=1'), false, 'Keep /sales?briefing=1 invariant intact');
});

test('NOTIF-08: Lead creation, transfer, Gmail sync, and tracking webhook all notify resolved Admin + Sales recipients', () => {
  const files = [
    'apps/api/src/modules/01-leads/lead-bulk-and-mutations.service.ts',
    'apps/api/src/modules/01-leads/lead-lifecycle-mutations.service.ts',
    'apps/api/src/modules/01-leads/gmail-sync.service.ts',
    'apps/api/src/modules/02-tracking-sync/service.ts',
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    assert.match(src, /resolveRecipientsWithAdmin/, `${rel} must call resolveRecipientsWithAdmin`);
  }
});
