'use client';

export interface ClientPdfExportPayload {
  title: string;
  subtitle?: string;
  docCode?: string;
  orientation?: 'portrait' | 'landscape';
  fileName?: string;
  metadata?: Array<{ label: string; value: string }>;
  kpis?: Array<{ label: string; value: string; sub?: string; accent?: string }>;
  sections: Array<{
    title: string;
    badge?: string;
    paragraphs?: string[];
    bullets?: string[];
    kpis?: Array<{ label: string; value: string; sub?: string; accent?: string }>;
    table?: {
      headers: string[];
      rows: string[][];
      rightCols?: number[];
      colWeights?: number[];
      footerRow?: string[];
    };
  }>;
  signatures?: Array<{ role: string; hint: string; name?: string }>;
}

/**
 * Triggers a direct binary file download in the browser from an object Blob.
 */
export function triggerBrowserBlobDownload(blob: Blob, fileName: string): void {
  const objectUrl = window.URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => {
    anchor.remove();
    window.URL.revokeObjectURL(objectUrl);
  }, 1000);
}

/**
 * Redirects a newly opened tab to `https://sheets.new` while copying clean TSV inside that focused tab.
 */
export function redirectWindowToSheetsWithTsv(
  sheetWin: Window | null,
  tsvContent: string,
): void {
  const safeJson = JSON.stringify(tsvContent).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
  const html = `<!doctype html>
<html lang="vi">
<head><meta charset="utf-8" /><title>Đang mở Google Sheets...</title></head>
<body style="font-family:'Segoe UI',sans-serif;display:grid;place-items:center;height:90vh;color:#0B1D48;background:#F8FAFC;margin:0;">
  <div style="text-align:center;max-width:420px;padding:20px;">
    <h3 style="margin:0 0 8px;">Đang chuyển sang Google Sheets...</h3>
    <p style="margin:0;color:#64748B;font-size:13px;">Hệ thống đang chép sẵn bảng dữ liệu vào bộ nhớ tạm. Khi trang tính mở ra, chỉ cần bấm <strong>Ctrl + V</strong>.</p>
  </div>
  <textarea id="tt-tsv" style="position:fixed;left:-9999px;top:0;opacity:0;" readonly></textarea>
  <script>
    (function(){
      var data = ${safeJson};
      var el = document.getElementById('tt-tsv');
      function finish(){ window.location.replace('https://sheets.new'); }
      try {
        if (el) { el.value = data; el.focus(); el.select(); document.execCommand('copy'); }
      } catch (e) { void e; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(data).then(finish, finish);
        setTimeout(finish, 400);
      } else {
        setTimeout(finish, 120);
      }
    })();
  </script>
</body>
</html>`;

  if (sheetWin && !sheetWin.closed) {
    try {
      sheetWin.document.open();
      sheetWin.document.write(html);
      sheetWin.document.close();
      return;
    } catch {
      // Fallback below if cross-origin document write fails
    }
  }
  window.open('https://sheets.new', '_blank', 'noopener,noreferrer');
}

/**
 * Copies TSV data to clipboard (if permitted) and opens a fresh Google Sheet tab synchronously.
 */
export async function openGoogleSheetsWithTsv(tsvContent: string): Promise<boolean> {
  const sheetWin = typeof window !== 'undefined' ? window.open('', '_blank') : null;
  let copied = false;
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(tsvContent);
      copied = true;
    } catch {
      copied = false;
    }
  }
  redirectWindowToSheetsWithTsv(sheetWin, tsvContent);
  return copied;
}

/**
 * Generates and directly downloads a genuine Unicode `.pdf` binary via `POST /api/v1/reports/pdf`.
 */
export async function downloadCustomReportPdf(
  payload: ClientPdfExportPayload,
  csrfToken?: string | null,
): Promise<void> {
  const res = await fetch('/api/v1/reports/pdf', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(csrfToken ? { 'x-csrf-token': csrfToken } : {}),
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let msg = `Không thể tạo tệp PDF (${res.status}).`;
    try {
      const json = (await res.json()) as { error?: { message?: string } };
      if (json?.error?.message) msg = json.error.message;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const fallbackName = `BaoCao_ToanTrung_${new Date().toISOString().slice(0, 10)}.pdf`;
  triggerBrowserBlobDownload(blob, payload.fileName || fallbackName);
}
