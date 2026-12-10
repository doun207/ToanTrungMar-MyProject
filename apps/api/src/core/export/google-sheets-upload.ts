import crypto from 'node:crypto';
import {
  getGoogleConnection,
  getValidAccessToken,
} from '../../modules/02-tracking-sync/google-oauth.service';

export interface GoogleSheetsUploadResult {
  mode: 'google_drive_direct' | 'sheets_new_clipboard';
  needsGoogleDriveScope: boolean;
  spreadsheetUrl?: string;
  title: string;
  tsvContent: string;
  hint: string;
}

/**
 * Converts a styled XLSX workbook directly into an online Google Sheet on Google Drive
 * when the workspace has an active real Google OAuth connection with `drive.file` scope;
 * otherwise returns clean TSV rows for instant 1-click paste into `https://sheets.new`.
 */
export async function uploadXlsxToGoogleSheets(
  xlsxBuffer: Buffer,
  title: string,
  tsvContent: string,
): Promise<GoogleSheetsUploadResult> {
  const conn = await getGoogleConnection();
  const token = conn && !conn.isSandboxDemo ? await getValidAccessToken() : null;
  const scopes = conn?.scopes || [];
  const hasDriveScope = scopes.some(
    (s) =>
      s.includes('auth/drive.file') ||
      s === 'https://www.googleapis.com/auth/drive',
  );

  if (!token || !hasDriveScope) {
    return {
      mode: 'sheets_new_clipboard',
      needsGoogleDriveScope: true,
      title,
      tsvContent,
      hint: 'Đã mở Google Sheets mới và chép sẵn bảng dữ liệu — bấm Ctrl + V để dán ngay. Kết nối lại Google (chọn quyền Google Drive) trong Cài đặt 1 lần để lần sau tự tạo file Sheet giữ nguyên màu sắc và cột.',
    };
  }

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
    const res = await fetch(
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

    if (!res.ok) {
      return {
        mode: 'sheets_new_clipboard',
        needsGoogleDriveScope: res.status === 401 || res.status === 403,
        title,
        tsvContent,
        hint: 'Chưa đủ quyền Google Drive hoặc phiên Google đã hết hạn — đã mở sẵn Google Sheets mới kèm dữ liệu đã chép để bạn dán (Ctrl + V).',
      };
    }

    const uploaded = (await res.json()) as { id?: string; webViewLink?: string };
    const spreadsheetUrl =
      uploaded.webViewLink ||
      (uploaded.id ? `https://docs.google.com/spreadsheets/d/${uploaded.id}/edit` : '');

    if (!spreadsheetUrl) {
      return {
        mode: 'sheets_new_clipboard',
        needsGoogleDriveScope: false,
        title,
        tsvContent,
        hint: 'Đã mở Google Sheets mới với dữ liệu vừa chép sẵn (Ctrl + V).',
      };
    }

    return {
      mode: 'google_drive_direct',
      needsGoogleDriveScope: false,
      spreadsheetUrl,
      title,
      tsvContent,
      hint: 'Đã tạo trực tiếp Google Sheet trên Google Drive của bạn và mở ngay tab mới.',
    };
  } catch {
    return {
      mode: 'sheets_new_clipboard',
      needsGoogleDriveScope: false,
      title,
      tsvContent,
      hint: 'Không thể kết nối trực tiếp Google Drive lúc này — đã mở Google Sheets mới và chép sẵn dữ liệu để bạn dán (Ctrl + V).',
    };
  }
}
