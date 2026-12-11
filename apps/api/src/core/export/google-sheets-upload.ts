import crypto from 'node:crypto';
import {
  getGoogleConnection,
  getValidAccessToken,
  redactGoogleSecretsFromText,
} from '../../modules/02-tracking-sync/google-oauth.service';
import { sanitizeForFormulaInjection } from './xlsx-builder';

export interface GoogleSheetStructuredTab {
  name: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: Array<Array<string | number | null | undefined>>;
}

export interface GoogleSheetsUploadOptions {
  actorEmail?: string | null;
  structuredTabs?: GoogleSheetStructuredTab[];
  /** Optional dependency injection for offline unit tests. */
  fetchImpl?: typeof fetch;
  connectionOverride?: {
    token: string | null;
    scopes: string[];
    email?: string | null;
  };
}

export interface GoogleSheetsUploadResult {
  mode: 'google_drive_direct' | 'needs_google_auth' | 'sheets_new_clipboard';
  needsGoogleDriveScope: boolean;
  apiNotEnabled?: boolean;
  apiErrorDetail?: string;
  spreadsheetUrl?: string;
  title: string;
  tsvContent: string;
  hint: string;
}

interface ParsedGoogleError {
  status: number;
  message: string;
  reasons: string[];
  isApiDisabled: boolean;
  isScopeOrAuthError: boolean;
}

function isRealShareableEmail(email: string | null | undefined, ownerEmail?: string | null): email is string {
  if (!email) return false;
  const trimmed = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return false;
  if (trimmed.toLowerCase().endsWith('.local')) return false;
  if (ownerEmail && trimmed.toLowerCase() === ownerEmail.trim().toLowerCase()) return false;
  return true;
}

async function parseGoogleErrorResponse(res: Response): Promise<ParsedGoogleError> {
  let rawText = '';
  try {
    rawText = await res.text();
  } catch {
    rawText = '';
  }

  let message = rawText;
  const reasons: string[] = [];
  try {
    const parsed = JSON.parse(rawText) as {
      error?: {
        message?: string;
        status?: string;
        errors?: Array<{ reason?: string; message?: string }>;
        details?: Array<{ reason?: string }>;
      };
    };
    if (parsed?.error?.message) {
      message = parsed.error.message;
    }
    if (parsed?.error?.status) {
      reasons.push(parsed.error.status);
    }
    for (const item of parsed?.error?.errors || []) {
      if (item?.reason) reasons.push(item.reason);
    }
    for (const item of parsed?.error?.details || []) {
      if (item?.reason) reasons.push(item.reason);
    }
  } catch {
    // plain text response fallback
  }

  const safeMsg = redactGoogleSecretsFromText(message || `HTTP ${res.status}`).slice(0, 320);
  const combined = `${safeMsg} ${reasons.join(' ')}`.toLowerCase();

  const isApiDisabled =
    combined.includes('accessnotconfigured') ||
    combined.includes('service_disabled') ||
    combined.includes('api has not been used') ||
    combined.includes('is disabled');

  const isScopeOrAuthError =
    !isApiDisabled &&
    (res.status === 401 ||
      res.status === 403 ||
      combined.includes('insufficientpermissions') ||
      combined.includes('access_token_scope_insufficient') ||
      combined.includes('invalid_grant') ||
      combined.includes('unauthenticated'));

  return {
    status: res.status,
    message: safeMsg,
    reasons,
    isApiDisabled,
    isScopeOrAuthError,
  };
}

async function bestEffortShareWithActor(params: {
  fetchFn: typeof fetch;
  fileId: string;
  token: string;
  actorEmail?: string | null;
  ownerEmail?: string | null;
}): Promise<void> {
  if (!isRealShareableEmail(params.actorEmail, params.ownerEmail)) return;
  try {
    await params.fetchFn(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(params.fileId)}/permissions?sendNotificationEmail=false`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          role: 'writer',
          type: 'user',
          emailAddress: params.actorEmail.trim(),
        }),
      },
    );
  } catch {
    // Non-fatal: file already created cleanly on workspace owner's Drive
  }
}

function buildSheetsApiCell(
  val: string | number | null | undefined,
  opts?: {
    isTitle?: boolean;
    isSubtitle?: boolean;
    isHeader?: boolean;
    isAltRow?: boolean;
  },
) {
  const userEnteredValue =
    typeof val === 'number' && Number.isFinite(val)
      ? { numberValue: val }
      : { stringValue: sanitizeForFormulaInjection(val == null ? '' : String(val)) };

  if (opts?.isTitle) {
    return {
      userEnteredValue,
      userEnteredFormat: {
        textFormat: {
          bold: true,
          fontSize: 13,
          foregroundColor: { red: 0.043, green: 0.114, blue: 0.282 },
        },
      },
    };
  }

  if (opts?.isSubtitle) {
    return {
      userEnteredValue,
      userEnteredFormat: {
        textFormat: {
          italic: true,
          fontSize: 10,
          foregroundColor: { red: 0.392, green: 0.455, blue: 0.545 },
        },
      },
    };
  }

  if (opts?.isHeader) {
    return {
      userEnteredValue,
      userEnteredFormat: {
        backgroundColor: { red: 0.106, green: 0.212, blue: 0.365 },
        horizontalAlignment: 'CENTER',
        verticalAlignment: 'MIDDLE',
        wrapStrategy: 'WRAP',
        textFormat: {
          bold: true,
          fontSize: 10,
          foregroundColor: { red: 1, green: 1, blue: 1 },
        },
      },
    };
  }

  const borderSide = {
    style: 'SOLID',
    width: 1,
    color: { red: 0.886, green: 0.91, blue: 0.941 },
  };

  return {
    userEnteredValue,
    userEnteredFormat: {
      ...(opts?.isAltRow
        ? { backgroundColor: { red: 0.97, green: 0.98, blue: 0.99 } }
        : {}),
      verticalAlignment: 'MIDDLE',
      wrapStrategy: 'WRAP',
      borders: {
        top: borderSide,
        bottom: borderSide,
        left: borderSide,
        right: borderSide,
      },
      textFormat: {
        fontSize: 10,
        foregroundColor: { red: 0.059, green: 0.09, blue: 0.165 },
      },
    },
  };
}

async function createSpreadsheetViaSheetsApi(params: {
  fetchFn: typeof fetch;
  token: string;
  title: string;
  structuredTabs: GoogleSheetStructuredTab[];
}): Promise<
  | {
      ok: true;
      spreadsheetId: string;
      spreadsheetUrl: string;
    }
  | {
      ok: false;
      error: ParsedGoogleError;
    }
> {
  const sheetsPayload = params.structuredTabs.slice(0, 6).map((tab, idx) => {
    const safeTitle = (tab.name || `Sheet${idx + 1}`).replace(/[\\/?*[\]:]/g, '').slice(0, 80);
    const hasSubtitle = Boolean(tab.subtitle && tab.subtitle.trim().length > 0);
    const frozenRowCount = hasSubtitle ? 3 : 2;
    const rowData: Array<{ values: ReturnType<typeof buildSheetsApiCell>[] }> = [];

    rowData.push({
      values: [buildSheetsApiCell(tab.title, { isTitle: true })],
    });
    if (hasSubtitle && tab.subtitle) {
      rowData.push({
        values: [buildSheetsApiCell(tab.subtitle, { isSubtitle: true })],
      });
    }
    rowData.push({
      values: tab.headers.map((h) => buildSheetsApiCell(h, { isHeader: true })),
    });
    for (let rIdx = 0; rIdx < tab.rows.length; rIdx += 1) {
      const row = tab.rows[rIdx];
      rowData.push({
        values: row.map((cell) => buildSheetsApiCell(cell, { isAltRow: rIdx % 2 === 1 })),
      });
    }

    return {
      properties: {
        sheetId: idx + 1,
        title: safeTitle || `Sheet${idx + 1}`,
        gridProperties: {
          frozenRowCount,
        },
      },
      data: [
        {
          startRow: 0,
          startColumn: 0,
          rowData,
        },
      ],
    };
  });

  const res = await params.fetchFn('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title: params.title },
      sheets: sheetsPayload,
    }),
  });

  if (!res.ok) {
    return { ok: false, error: await parseGoogleErrorResponse(res) };
  }

  const created = (await res.json()) as {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    sheets?: Array<{ properties?: { sheetId?: number } }>;
  };

  const spreadsheetId = created.spreadsheetId || '';
  const spreadsheetUrl =
    created.spreadsheetUrl ||
    (spreadsheetId ? `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit` : '');

  if (!spreadsheetId || !spreadsheetUrl) {
    return {
      ok: false,
      error: {
        status: 502,
        message: 'Google Sheets API không trả về đường dẫn bảng tính.',
        reasons: ['EMPTY_SPREADSHEET_URL'],
        isApiDisabled: false,
        isScopeOrAuthError: false,
      },
    };
  }

  // Best-effort auto-resize columns for readability
  try {
    const requests = params.structuredTabs.slice(0, 6).map((tab, idx) => ({
      autoResizeDimensions: {
        dimensions: {
          sheetId: created.sheets?.[idx]?.properties?.sheetId ?? idx + 1,
          dimension: 'COLUMNS',
          startIndex: 0,
          endIndex: Math.max(1, tab.headers.length),
        },
      },
    }));
    if (requests.length > 0) {
      await params.fetchFn(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${params.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ requests }),
        },
      );
    }
  } catch {
    // Non-fatal formatting failure
  }

  return { ok: true, spreadsheetId, spreadsheetUrl };
}

/**
 * Converts a styled XLSX workbook directly into an online Google Sheet on Google Drive
 * (or builds it natively via Google Sheets API v4 fallback when structuredTabs are provided).
 * Returns `needs_google_auth` when Google OAuth lacks Drive/Sheets scopes or APIs are disabled.
 */
export async function uploadXlsxToGoogleSheets(
  xlsxBuffer: Buffer,
  title: string,
  tsvContent: string,
  options?: GoogleSheetsUploadOptions,
): Promise<GoogleSheetsUploadResult> {
  const fetchFn = options?.fetchImpl || fetch;

  let token: string | null = null;
  let scopes: string[] = [];
  let ownerEmail: string | null = null;

  if (options?.connectionOverride) {
    token = options.connectionOverride.token;
    scopes = options.connectionOverride.scopes || [];
    ownerEmail = options.connectionOverride.email || null;
  } else {
    const conn = await getGoogleConnection();
    token = conn && !conn.isSandboxDemo ? await getValidAccessToken() : null;
    scopes = conn?.scopes || [];
    ownerEmail = conn?.connectedEmail || null;
  }

  const hasDriveScope = scopes.some(
    (s) => s.includes('auth/drive.file') || s === 'https://www.googleapis.com/auth/drive',
  );
  const hasSheetsScope = scopes.some((s) => s.includes('auth/spreadsheets'));

  if (!token || (!hasDriveScope && !hasSheetsScope)) {
    return {
      mode: 'needs_google_auth',
      needsGoogleDriveScope: true,
      title,
      tsvContent,
      hint:
        'Tài khoản Google hiện tại chưa được cấp quyền Google Drive / Google Sheets (do kết nối trước khi bật tính năng tạo Sheet tự động). Hãy bấm "Cấp quyền Google Sheets" 1 lần để nạp bảng & số liệu thẳng vào Sheet.',
    };
  }

  let lastError: ParsedGoogleError | null = null;

  // 1. Primary path: Google Drive API v3 multipart conversion (.xlsx -> formatted Google Sheet)
  if (hasDriveScope) {
    const boundary = `tt_gsheet_${crypto.randomBytes(8).toString('hex')}`;
    const metadataPart = JSON.stringify({
      name: title,
      mimeType: 'application/vnd.google-apps.spreadsheet',
    });

    const pre = Buffer.from(
      `--${boundary}\r\n` +
        'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
        `${metadataPart}\r\n` +
        `--${boundary}\r\n` +
        'Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n',
      'utf8',
    );
    const post = Buffer.from(`\r\n--${boundary}--`, 'utf8');
    const multipartBody = Buffer.concat([pre, xlsxBuffer, post]);

    try {
      const res = await fetchFn(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': `multipart/related; boundary=${boundary}`,
          },
          body: multipartBody,
        },
      );

      if (res.ok) {
        const uploaded = (await res.json()) as { id?: string; webViewLink?: string };
        const spreadsheetUrl =
          uploaded.webViewLink ||
          (uploaded.id ? `https://docs.google.com/spreadsheets/d/${uploaded.id}/edit` : '');

        if (spreadsheetUrl) {
          if (uploaded.id) {
            await bestEffortShareWithActor({
              fetchFn,
              fileId: uploaded.id,
              token,
              actorEmail: options?.actorEmail,
              ownerEmail,
            });
          }
          return {
            mode: 'google_drive_direct',
            needsGoogleDriveScope: false,
            spreadsheetUrl,
            title,
            tsvContent,
            hint: 'Đã tạo trực tiếp Google Sheet đầy đủ bảng & số liệu và mở ngay trong tab mới.',
          };
        }
      } else {
        lastError = await parseGoogleErrorResponse(res);
      }
    } catch (err) {
      lastError = {
        status: 503,
        message: redactGoogleSecretsFromText(err instanceof Error ? err.message : 'Network error'),
        reasons: ['NETWORK_ERROR'],
        isApiDisabled: false,
        isScopeOrAuthError: false,
      };
    }
  }

  // 2. Secondary automatic fallback: Google Sheets API v4 native structured tables
  if (hasSheetsScope && options?.structuredTabs && options.structuredTabs.length > 0) {
    try {
      const sheetsRes = await createSpreadsheetViaSheetsApi({
        fetchFn,
        token,
        title,
        structuredTabs: options.structuredTabs,
      });
      if (sheetsRes.ok) {
        if (hasDriveScope) {
          await bestEffortShareWithActor({
            fetchFn,
            fileId: sheetsRes.spreadsheetId,
            token,
            actorEmail: options?.actorEmail,
            ownerEmail,
          });
        }
        return {
          mode: 'google_drive_direct',
          needsGoogleDriveScope: false,
          spreadsheetUrl: sheetsRes.spreadsheetUrl,
          title,
          tsvContent,
          hint: 'Đã tạo trực tiếp Google Sheet đầy đủ bảng & số liệu qua Google Sheets API và mở ngay.',
        };
      }
      lastError = sheetsRes.error;
    } catch (err) {
      lastError = {
        status: 503,
        message: redactGoogleSecretsFromText(err instanceof Error ? err.message : 'Network error'),
        reasons: ['SHEETS_NETWORK_ERROR'],
        isApiDisabled: false,
        isScopeOrAuthError: false,
      };
    }
  }

  // 3. Actionable failure diagnosis (no silent drop to blank sheets.new)
  if (lastError?.isApiDisabled) {
    return {
      mode: 'needs_google_auth',
      needsGoogleDriveScope: false,
      apiNotEnabled: true,
      apiErrorDetail: lastError.message,
      title,
      tsvContent,
      hint: 'Dự án Google Cloud hiện chưa bật Google Drive API hoặc Google Sheets API. Vui lòng vào Google Cloud Console bật 2 API này rồi thử lại.',
    };
  }

  if (lastError?.isScopeOrAuthError) {
    return {
      mode: 'needs_google_auth',
      needsGoogleDriveScope: true,
      apiErrorDetail: lastError.message,
      title,
      tsvContent,
      hint: 'Phiên Google Drive / Sheets đã hết hạn hoặc thiếu quyền ghi tệp. Bấm "Cấp quyền Google Sheets" để kết nối lại 1 lần và tự động xuất bảng.',
    };
  }

  return {
    mode: 'sheets_new_clipboard',
    needsGoogleDriveScope: false,
    apiErrorDetail: lastError?.message,
    title,
    tsvContent,
    hint: 'Không thể kết nối trực tiếp Google Sheets API lúc này — đã mở trang tính mới và chép sẵn dữ liệu để bạn dán (Ctrl + V).',
  };
}
