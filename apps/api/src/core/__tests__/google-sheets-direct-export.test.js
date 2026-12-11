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
Module._resolveFilename = function resolveGsheetTest(request, parent, isMain, options) {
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

const { uploadXlsxToGoogleSheets } = require('../export/google-sheets-upload.ts');

test('GS-01: Missing Drive & Sheets scopes returns needs_google_auth (never fake sheets.new success)', async () => {
  const res = await uploadXlsxToGoogleSheets(Buffer.from('xlsx'), 'Test_Title', 'A\tB\n1\t2', {
    connectionOverride: {
      token: 'fake-access-token',
      scopes: ['https://www.googleapis.com/auth/gmail.readonly', 'https://www.googleapis.com/auth/analytics.readonly'],
      email: 'owner@toantrung.vn',
    },
    fetchImpl: async () => {
      throw new Error('fetch should not be called when scopes are missing');
    },
  });

  assert.equal(res.mode, 'needs_google_auth');
  assert.equal(res.needsGoogleDriveScope, true);
  assert.equal(res.spreadsheetUrl, undefined);
});

test('GS-02: Drive v3 multipart upload creates Sheet directly and shares only with real non-.local actorEmail', async () => {
  const calls = [];
  const res = await uploadXlsxToGoogleSheets(Buffer.from('PK_XLSX_DATA'), 'KinhDoanh_Test', 'A\tB\n1\t2', {
    actorEmail: 'sales@toantrung.vn',
    connectionOverride: {
      token: 'valid-token',
      scopes: ['https://www.googleapis.com/auth/drive.file'],
      email: 'owner@toantrung.vn',
    },
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), method: init?.method, body: init?.body });
      if (String(url).includes('/upload/drive/v3/files')) {
        return new Response(
          JSON.stringify({
            id: 'sheet_id_123',
            webViewLink: 'https://docs.google.com/spreadsheets/d/sheet_id_123/edit',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (String(url).includes('/drive/v3/files/sheet_id_123/permissions')) {
        return new Response(JSON.stringify({ id: 'perm_1' }), { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  });

  assert.equal(res.mode, 'google_drive_direct');
  assert.equal(res.needsGoogleDriveScope, false);
  assert.equal(res.spreadsheetUrl, 'https://docs.google.com/spreadsheets/d/sheet_id_123/edit');
  assert.equal(calls.length, 2);
  const permBody = JSON.parse(String(calls[1].body));
  assert.equal(permBody.type, 'user');
  assert.equal(permBody.role, 'writer');
  assert.equal(permBody.emailAddress, 'sales@toantrung.vn');
});

test('GS-03: Drive v3 403 accessNotConfigured falls back automatically to Google Sheets API v4 with structured tabs', async () => {
  const calls = [];
  const res = await uploadXlsxToGoogleSheets(Buffer.from('PK_XLSX_DATA'), 'KinhDoanh_Fallback', 'H\nV', {
    actorEmail: 'admin@toantrung.local',
    structuredTabs: [
      {
        name: 'TongQuan_Sales',
        title: 'BAO CAO SALES',
        subtitle: 'Ky 30D',
        headers: ['STT', 'Sales', 'Da chot'],
        rows: [[1, 'Tran Kinh Doanh', 5], [2, '=SUM(A1)', 3]],
      },
      {
        name: 'HoSo_SalesPhuTrach',
        title: 'HO SO LEAD',
        headers: ['Ma Lead', 'Khach hang'],
        rows: [['TT-001', 'Cong ty ABC']],
      },
    ],
    connectionOverride: {
      token: 'valid-token',
      scopes: [
        'https://www.googleapis.com/auth/drive.file',
        'https://www.googleapis.com/auth/spreadsheets',
      ],
      email: 'owner@toantrung.vn',
    },
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), method: init?.method, body: init?.body });
      if (String(url).includes('/upload/drive/v3/files')) {
        return new Response(
          JSON.stringify({
            error: {
              code: 403,
              message: 'Google Drive API has not been used in project 123 before or it is disabled.',
              errors: [{ reason: 'accessNotConfigured' }],
            },
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (String(url) === 'https://sheets.googleapis.com/v4/spreadsheets') {
        const parsedBody = JSON.parse(String(init?.body));
        assert.equal(parsedBody.sheets.length, 2);
        assert.equal(parsedBody.sheets[0].properties.title, 'TongQuan_Sales');
        // Verify formula-injection sanitization on =SUM(A1)
        const formulaCell = parsedBody.sheets[0].data[0].rowData[4].values[1].userEnteredValue.stringValue;
        assert.ok(!formulaCell.startsWith('='), `Formula cell must be neutralized, got ${formulaCell}`);
        return new Response(
          JSON.stringify({
            spreadsheetId: 'sheets_v4_id_999',
            spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/sheets_v4_id_999/edit',
            sheets: [{ properties: { sheetId: 1 } }, { properties: { sheetId: 2 } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (String(url).includes(':batchUpdate')) {
        return new Response(JSON.stringify({}), { status: 200 });
      }
      throw new Error(`Unexpected URL (note .local email must NOT call permissions): ${url}`);
    },
  });

  assert.equal(res.mode, 'google_drive_direct');
  assert.equal(res.spreadsheetUrl, 'https://docs.google.com/spreadsheets/d/sheets_v4_id_999/edit');
  assert.equal(calls.length, 3);
});

test('GS-04: Both Drive & Sheets API disabled reports apiNotEnabled=true in needs_google_auth', async () => {
  const res = await uploadXlsxToGoogleSheets(Buffer.from('PK_XLSX_DATA'), 'Disabled_Test', 'A\n1', {
    structuredTabs: [
      { name: 'Tab1', title: 'T', headers: ['Col'], rows: [['Val']] },
    ],
    connectionOverride: {
      token: 'valid-token',
      scopes: [
        'https://www.googleapis.com/auth/drive.file',
        'https://www.googleapis.com/auth/spreadsheets',
      ],
      email: 'owner@toantrung.vn',
    },
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          error: {
            code: 403,
            message: 'Google Sheets API has not been used in project 123 or it is disabled.',
            errors: [{ reason: 'accessNotConfigured' }],
          },
        }),
        { status: 403, headers: { 'Content-Type': 'application/json' } },
      ),
  });

  assert.equal(res.mode, 'needs_google_auth');
  assert.equal(res.apiNotEnabled, true);
  assert.equal(res.needsGoogleDriveScope, false);
  assert.ok(res.apiErrorDetail && res.apiErrorDetail.includes('disabled'));
});
