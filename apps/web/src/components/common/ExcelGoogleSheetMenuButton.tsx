'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderUp,
  KeyRound,
  Loader2,
  MoreHorizontal,
  Printer,
  X,
} from 'lucide-react';
import { useSession } from '@/core/session/SessionContext';
import { redirectWindowToSheetsWithTsv } from '@/core/export/client-export-helpers';

const PENDING_GSHEET_KEY = 'tt_pending_gsheet_export_v1';
let lastAutoResumedKey: string | null = null;

export interface GoogleSheetDirectExportConfig {
  source: 'reports' | 'leads' | 'tracking' | 'sales';
  params?: Record<string, string>;
}

export interface ExcelGoogleSheetMenuItem {
  id: string;
  label: string;
  description?: string;
  extension?: string;
  kind:
    | 'import'
    | 'import_gsheet'
    | 'export_xlsx'
    | 'export_csv'
    | 'export_docx'
    | 'export_pdf'
    | 'sync_gsheet'
    | 'open_gsheet';
  href?: string;
  targetBlank?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  googleSheetExport?: GoogleSheetDirectExportConfig;
  badge?: number;
}

export interface ExcelGoogleSheetMenuButtonProps {
  label?: string;
  align?: 'left' | 'right';
  includePdfPrint?: boolean;
  items: ExcelGoogleSheetMenuItem[];
}

interface GoogleAuthPromptState {
  config: GoogleSheetDirectExportConfig;
  hint: string;
  apiNotEnabled?: boolean;
  apiErrorDetail?: string;
  tsvContent: string;
}

const KIND_STYLE: Record<
  ExcelGoogleSheetMenuItem['kind'],
  {
    hoverClass: string;
    iconBoxClass: string;
    iconClass: string;
    pillClass: string;
    icon: 'up' | 'down' | 'sheet' | 'open_sheet' | 'docx' | 'pdf';
    defaultExt: string;
    defaultDesc: string;
  }
> = {
  import: {
    hoverClass: 'hover:bg-blue-50/80 focus-visible:bg-blue-50/80',
    iconBoxClass: 'bg-blue-50 border-blue-100',
    iconClass: 'text-[#1E3A8A]',
    pillClass: 'bg-blue-50 text-[#1E3A8A] border-blue-200/80',
    icon: 'up',
    defaultExt: 'XLSX / CSV',
    defaultDesc: 'Tải lên dữ liệu từ tệp Excel hoặc Google Sheets',
  },
  import_gsheet: {
    hoverClass: 'hover:bg-indigo-50/80 focus-visible:bg-indigo-50/80',
    iconBoxClass: 'bg-indigo-50 border-indigo-100',
    iconClass: 'text-indigo-700',
    pillClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    icon: 'sheet',
    defaultExt: 'SHEET',
    defaultDesc: 'Nhập trực tiếp từ liên kết Google Sheets',
  },
  export_xlsx: {
    hoverClass: 'hover:bg-emerald-50/80 focus-visible:bg-emerald-50/80',
    iconBoxClass: 'bg-emerald-50 border-emerald-100',
    iconClass: 'text-emerald-700',
    pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    icon: 'down',
    defaultExt: 'XLSX',
    defaultDesc: 'Tải bảng tính chuẩn Microsoft Excel',
  },
  export_csv: {
    hoverClass: 'hover:bg-teal-50/80 focus-visible:bg-teal-50/80',
    iconBoxClass: 'bg-teal-50 border-teal-100',
    iconClass: 'text-teal-700',
    pillClass: 'bg-teal-50 text-teal-700 border-teal-200/80',
    icon: 'sheet',
    defaultExt: 'CSV',
    defaultDesc: 'Tải tệp CSV chuẩn (không lỗi SĐT / ngày)',
  },
  open_gsheet: {
    hoverClass: 'hover:bg-green-50/80 focus-visible:bg-green-50/80',
    iconBoxClass: 'bg-green-50 border-green-200',
    iconClass: 'text-green-700',
    pillClass: 'bg-green-50 text-green-800 border-green-200',
    icon: 'open_sheet',
    defaultExt: 'SHEET',
    defaultDesc: 'Mở trực tiếp bảng tính trên Google Sheets',
  },
  export_docx: {
    hoverClass: 'hover:bg-blue-50/80 focus-visible:bg-blue-50/80',
    iconBoxClass: 'bg-blue-50 border-blue-100',
    iconClass: 'text-[#1E3A8A]',
    pillClass: 'bg-blue-50 text-[#1E3A8A] border-blue-200/80',
    icon: 'docx',
    defaultExt: 'DOCX',
    defaultDesc: 'Tải văn bản chuẩn trình bày & chỉnh sửa trên Word',
  },
  export_pdf: {
    hoverClass: 'hover:bg-rose-50/80 focus-visible:bg-rose-50/80',
    iconBoxClass: 'bg-rose-50 border-rose-100',
    iconClass: 'text-rose-700',
    pillClass: 'bg-rose-50 text-rose-700 border-rose-200/80',
    icon: 'pdf',
    defaultExt: 'PDF',
    defaultDesc: 'Tải trực tiếp tệp PDF chuẩn khổ A4',
  },
  sync_gsheet: {
    hoverClass: 'hover:bg-emerald-50/80 focus-visible:bg-emerald-50/80',
    iconBoxClass: 'bg-emerald-50 border-emerald-100',
    iconClass: 'text-emerald-700',
    pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    icon: 'sheet',
    defaultExt: 'SHEET',
    defaultDesc: 'Đồng bộ trực tiếp với Google Sheets',
  },
};

function isImportKind(kind: ExcelGoogleSheetMenuItem['kind']): boolean {
  return kind === 'import' || kind === 'import_gsheet';
}

function formatMenuItemTitle(rawLabel: string): string {
  const cleaned = rawLabel
    .replace(/\s*\(\.(?:xlsx\s*\/\s*csv|xlsx|csv|docx|doc|pdf)\)\s*$/i, '')
    .trim();
  return cleaned || rawLabel;
}

/**
 * Nút 3 chấm (`⋯`) hợp nhất Nhập & Xuất (Excel · Google Sheet · Word · PDF) đồng nhất toàn hệ thống.
 */
export function ExcelGoogleSheetMenuButton({
  label,
  align = 'right',
  includePdfPrint = true,
  items,
}: ExcelGoogleSheetMenuButtonProps) {
  const { user } = useSession();
  const userCsrf = user?.csrfToken;
  const userRoleCode = user?.roleCode;
  const canGrantGoogleAuth = userRoleCode === 'ADMIN' || userRoleCode === 'MKT_LEAD';

  const [open, setOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadErr, setDownloadErr] = useState<string | null>(null);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);
  const [createdSheetUrl, setCreatedSheetUrl] = useState<string | null>(null);
  const [authPrompt, setAuthPrompt] = useState<GoogleAuthPromptState | null>(null);
  const [isAuthorizingGoogle, setIsAuthorizingGoogle] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const executeGoogleSheetsExport = useCallback(
    async (
      itemId: string,
      config: GoogleSheetDirectExportConfig,
      sheetWin: Window | null,
    ) => {
      setDownloadingId(itemId);
      setDownloadErr(null);
      setActionSuccessMsg(null);
      setCreatedSheetUrl(null);

      try {
        const res = await fetch('/api/v1/export/google-sheets', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            ...(userCsrf ? { 'x-csrf-token': userCsrf } : {}),
          },
          body: JSON.stringify(config),
        });

        const json = (await res.json()) as {
          ok?: boolean;
          data?: {
            mode: 'google_drive_direct' | 'needs_google_auth' | 'sheets_new_clipboard';
            apiNotEnabled?: boolean;
            apiErrorDetail?: string;
            spreadsheetUrl?: string;
            tsvContent?: string;
            hint?: string;
          };
          error?: { message?: string };
        };

        if (!res.ok || !json.ok || !json.data) {
          throw new Error(
            json?.error?.message || `Không thể xuất lên Google Sheets (${res.status}).`,
          );
        }

        if (json.data.mode === 'google_drive_direct' && json.data.spreadsheetUrl) {
          const url = json.data.spreadsheetUrl;
          if (sheetWin && !sheetWin.closed) {
            sheetWin.location.replace(url);
          } else if (typeof window !== 'undefined') {
            window.open(url, '_blank', 'noopener,noreferrer');
          }
          setCreatedSheetUrl(url);
          setActionSuccessMsg(
            json.data.hint || 'Đã tạo trực tiếp Google Sheet đầy đủ bảng & số liệu.',
          );
          window.setTimeout(() => {
            setActionSuccessMsg(null);
            setCreatedSheetUrl(null);
          }, 9000);
          return;
        }

        if (json.data.mode === 'needs_google_auth') {
          try {
            if (sheetWin && !sheetWin.closed) sheetWin.close();
          } catch {
            // ignore close failure
          }
          setAuthPrompt({
            config,
            hint:
              json.data.hint ||
              'Cần cấp quyền Google Drive & Sheets 1 lần để nạp bảng & số liệu trực tiếp.',
            apiNotEnabled: json.data.apiNotEnabled,
            apiErrorDetail: json.data.apiErrorDetail,
            tsvContent: json.data.tsvContent || '',
          });
          return;
        }

        if (json.data.tsvContent && typeof navigator !== 'undefined' && navigator.clipboard) {
          try {
            await navigator.clipboard.writeText(json.data.tsvContent);
          } catch {
            // handled inside redirectWindowToSheetsWithTsv fallback
          }
        }
        redirectWindowToSheetsWithTsv(sheetWin, json.data.tsvContent || '');
        setActionSuccessMsg(
          json.data.hint ||
            'Đã mở Google Sheets mới & chép sẵn dữ liệu — bấm Ctrl + V để dán ngay!',
        );
        window.setTimeout(() => setActionSuccessMsg(null), 6500);
      } catch (err) {
        try {
          if (sheetWin && !sheetWin.closed) sheetWin.close();
        } catch {
          // ignore close failure
        }
        setDownloadErr(err instanceof Error ? err.message : 'Không thể mở Google Sheets lúc này.');
        window.setTimeout(() => setDownloadErr(null), 6500);
      } finally {
        setDownloadingId(null);
      }
    },
    [userCsrf],
  );

  const handleOpenGoogleSheetsDirect = async (item: ExcelGoogleSheetMenuItem) => {
    if (!item.googleSheetExport || downloadingId || item.disabled) return;
    setOpen(false);

    const sheetWin = typeof window !== 'undefined' ? window.open('', '_blank') : null;
    if (sheetWin && !sheetWin.closed) {
      try {
        sheetWin.document.write(
          "<!doctype html><title>Đang mở Google Sheets...</title><body style='font-family:Segoe UI,sans-serif;display:grid;place-items:center;height:90vh;color:#0B1D48;background:#F8FAFC'><div style='text-align:center'><h3>Đang tạo bảng tính trên Google Sheets...</h3><p style='color:#64748b;font-size:13px'>Hệ thống đang nạp bảng biểu & số liệu, vui lòng đợi trong giây lát.</p></div></body>",
        );
      } catch {
        // ignore cross-window write errors
      }
    }

    await executeGoogleSheetsExport(item.id, item.googleSheetExport, sheetWin);
  };

  // Auto-resume Google Sheets export immediately after OAuth callback (?google_auth=success)
  useEffect(() => {
    if (typeof window === 'undefined' || !userCsrf) return;
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('google_auth') !== 'success') return;

    let raw: string | null = null;
    try {
      raw = window.sessionStorage.getItem(PENDING_GSHEET_KEY);
    } catch {
      return;
    }
    if (!raw || lastAutoResumedKey === raw) return;

    try {
      const parsed = JSON.parse(raw) as {
        config?: GoogleSheetDirectExportConfig;
        itemId?: string;
        ts?: number;
      };
      if (!parsed?.config?.source || !parsed.ts || Date.now() - parsed.ts > 10 * 60 * 1000) {
        window.sessionStorage.removeItem(PENDING_GSHEET_KEY);
        return;
      }
      const matchingItem = items.find(
        (i) => i.googleSheetExport?.source === parsed.config?.source,
      );
      if (!matchingItem) return;

      lastAutoResumedKey = raw;
      window.sessionStorage.removeItem(PENDING_GSHEET_KEY);

      urlParams.delete('google_auth');
      urlParams.delete('email');
      urlParams.delete('name');
      const nextQs = urlParams.toString();
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${nextQs ? `?${nextQs}` : ''}`,
      );

      void executeGoogleSheetsExport(matchingItem.id, parsed.config, null);
    } catch {
      try {
        window.sessionStorage.removeItem(PENDING_GSHEET_KEY);
      } catch {
        // ignore storage cleanup error
      }
    }
  }, [items, userCsrf, executeGoogleSheetsExport]);

  const handleGrantGoogleAuth = () => {
    if (!authPrompt || isAuthorizingGoogle || typeof window === 'undefined') return;
    setIsAuthorizingGoogle(true);
    try {
      window.sessionStorage.setItem(
        PENDING_GSHEET_KEY,
        JSON.stringify({
          config: authPrompt.config,
          ts: Date.now(),
        }),
      );
    } catch {
      // non-fatal if sessionStorage unavailable
    }
    const returnPath = window.location.pathname || '/sales';
    window.location.assign(
      `/api/v1/auth/google/authorize?returnPath=${encodeURIComponent(returnPath)}&redirect=true`,
    );
  };

  const handleFallbackClipboardSheets = async () => {
    if (!authPrompt) return;
    const tsv = authPrompt.tsvContent;
    setAuthPrompt(null);
    if (tsv && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(tsv);
      } catch {
        // handled inside redirectWindowToSheetsWithTsv
      }
    }
    const win = typeof window !== 'undefined' ? window.open('', '_blank') : null;
    redirectWindowToSheetsWithTsv(win, tsv);
    setActionSuccessMsg('Đã mở Google Sheets mới & chép sẵn dữ liệu — bấm Ctrl + V để dán ngay.');
    window.setTimeout(() => setActionSuccessMsg(null), 6000);
  };

  const handleDownloadHref = async (item: ExcelGoogleSheetMenuItem) => {
    if (!item.href || downloadingId || item.disabled) return;
    setDownloadingId(item.id);
    setDownloadErr(null);
    setActionSuccessMsg(null);
    setCreatedSheetUrl(null);
    try {
      const res = await fetch(item.href, {
        method: 'GET',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        let errText = `Không thể tải tệp (${res.status}).`;
        try {
          const json = (await res.json()) as { error?: { message?: string } };
          if (json?.error?.message) errText = json.error.message;
        } catch {
          // ignore JSON parse failure on non-JSON error
        }
        throw new Error(errText);
      }

      const blob = await res.blob();
      const cd = res.headers.get('content-disposition') || '';
      const dateTag = new Date().toISOString().slice(0, 10);
      let fileName =
        item.kind === 'export_csv'
          ? `BaoCao_ToanTrung_${dateTag}.csv`
          : item.kind === 'export_docx'
            ? `BaoCao_ToanTrung_${dateTag}.docx`
            : item.kind === 'export_pdf'
              ? `BaoCao_ToanTrung_${dateTag}.pdf`
              : `BaoCao_ToanTrung_${dateTag}.xlsx`;

      const utf8Match = cd.match(/filename\*=UTF-8''([^;]+)/i);
      const asciiMatch = cd.match(/filename="([^"]+)"/i);
      if (utf8Match?.[1]) {
        try {
          fileName = decodeURIComponent(utf8Match[1].trim());
        } catch {
          fileName = utf8Match[1].trim();
        }
      } else if (asciiMatch?.[1]) {
        fileName = asciiMatch[1].trim();
      }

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
      setOpen(false);
    } catch (err) {
      setDownloadErr(err instanceof Error ? err.message : 'Không thể xuất tệp lúc này.');
    } finally {
      setDownloadingId(null);
    }
  };

  useEffect(() => {
    if (!open && !authPrompt) return;
    const onMouseDown = (e: MouseEvent) => {
      if (open && rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (authPrompt && !isAuthorizingGoogle) {
          setAuthPrompt(null);
        } else if (open) {
          setOpen(false);
        }
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, authPrompt, isAuthorizingGoogle]);

  if (items.length === 0) return null;

  const hasImport = items.some((i) => isImportKind(i.kind));
  const hasExport = items.some((i) => !isImportKind(i.kind));
  const hasExplicitPdf = items.some((i) => i.kind === 'export_pdf');

  const resolvedItems: ExcelGoogleSheetMenuItem[] = [
    ...items.filter((i) => isImportKind(i.kind)),
    ...items.filter((i) => !isImportKind(i.kind)),
    ...(includePdfPrint && hasExport && !hasExplicitPdf
      ? [
          {
            id: 'export-pdf-print',
            label: 'Xuất / In PDF',
            kind: 'export_pdf' as const,
            onClick: () => {
              if (typeof window !== 'undefined') window.print();
            },
          },
        ]
      : []),
  ];

  const hasWordOption = resolvedItems.some((i) => i.kind === 'export_docx');
  const headerTitle =
    hasImport && hasExport
      ? `Nhập & Xuất (Excel · Sheet${hasWordOption ? ' · Word' : ''} · PDF)`
      : `Xuất dữ liệu (Excel · Sheet${hasWordOption ? ' · Word' : ''} · PDF)`;
  const totalBadge = items.reduce(
    (sum, item) => sum + (item.badge && item.badge > 0 ? item.badge : 0),
    0,
  );
  const triggerAriaLabel = label || 'Nhập / Xuất tệp (Excel · Sheet · Word · PDF)';

  return (
    <div ref={rootRef} className="relative inline-block print:hidden">
      <button
        type="button"
        aria-label={triggerAriaLabel}
        title={triggerAriaLabel}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
        className={`relative h-8 w-8 rounded-[10px] border grid place-items-center transition-colors shadow-2xs ${
          open
            ? 'bg-blue-50 border-[#1E3A8A]/40 text-[#1E3A8A]'
            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700'
        }`}
      >
        <MoreHorizontal aria-hidden="true" className="w-4 h-4" />
        {totalBadge > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#1553A2] text-white text-[9px] font-bold grid place-items-center ring-2 ring-white tabular-nums">
            {totalBadge > 99 ? '99+' : totalBadge}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute ${
            align === 'left' ? 'left-0' : 'left-0 lg:left-auto lg:right-0'
          } top-full mt-2 w-[min(340px,calc(100vw-24px))] sm:w-[376px] max-w-[calc(100vw-24px)] rounded-2xl border border-slate-200/90 bg-white shadow-xl shadow-slate-900/10 overflow-hidden z-50 text-xs`}
        >
          <div className="bg-slate-50/90 border-b border-slate-100 px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center justify-between gap-2">
            <span>{headerTitle}</span>
            <span className="text-[10px] font-semibold normal-case text-slate-400 shrink-0">
              {resolvedItems.length} tùy chọn
            </span>
          </div>

          <div className="p-2 space-y-0.5">
            {downloadErr && (
              <div className="mx-1 mb-1.5 rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-[11px] text-rose-700 font-medium">
                {downloadErr}
              </div>
            )}
            {resolvedItems.map((item, idx) => {
              const cfg = KIND_STYLE[item.kind];
              const isDownloading = downloadingId === item.id;
              const Icon = isDownloading
                ? Loader2
                : cfg.icon === 'up'
                  ? FolderUp
                  : cfg.icon === 'down'
                    ? Download
                    : cfg.icon === 'open_sheet'
                      ? ExternalLink
                      : cfg.icon === 'docx'
                        ? FileText
                        : cfg.icon === 'pdf'
                          ? Printer
                          : FileSpreadsheet;
              const isFirstImport = hasImport && hasExport && idx === 0 && isImportKind(item.kind);
              const prevIsImport = idx > 0 && isImportKind(resolvedItems[idx - 1].kind);
              const isFirstExport =
                hasImport && hasExport && !isImportKind(item.kind) && (idx === 0 || prevIsImport);
              const showDivider = isFirstExport && prevIsImport;
              const displayTitle = formatMenuItemTitle(item.label);
              const displayDesc = item.description ?? cfg.defaultDesc;
              const displayExt = item.extension ?? cfg.defaultExt;

              const inner = (
                <>
                  <span
                    className={`w-8 h-8 rounded-lg border grid place-items-center shrink-0 ${cfg.iconBoxClass}`}
                  >
                    <Icon
                      className={`w-4 h-4 ${cfg.iconClass} ${isDownloading ? 'animate-spin' : ''}`}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-slate-800 leading-snug">
                      {isDownloading ? 'Đang xử lý tệp...' : displayTitle}
                    </span>
                    <span className="block text-[11px] font-normal text-slate-500 leading-snug line-clamp-2 mt-0.5">
                      {displayDesc}
                    </span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0">
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="rounded-full bg-[#1553A2] text-white px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none">
                        {item.badge}
                      </span>
                    )}
                    <span
                      className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold tracking-wide leading-none ${cfg.pillClass}`}
                    >
                      {displayExt}
                    </span>
                  </span>
                </>
              );
              const cls = `w-full px-2.5 py-2 rounded-xl text-left ${cfg.hoverClass} flex items-center gap-3 transition-colors focus:outline-none disabled:opacity-60`;

              const node = item.googleSheetExport ? (
                <button
                  type="button"
                  role="menuitem"
                  disabled={Boolean(downloadingId) || Boolean(item.disabled)}
                  onClick={() => void handleOpenGoogleSheetsDirect(item)}
                  className={cls}
                >
                  {inner}
                </button>
              ) : item.href && item.targetBlank ? (
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={cls}
                >
                  {inner}
                </a>
              ) : item.href ? (
                <button
                  type="button"
                  role="menuitem"
                  disabled={Boolean(downloadingId) || Boolean(item.disabled)}
                  onClick={() => void handleDownloadHref(item)}
                  className={cls}
                >
                  {inner}
                </button>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  disabled={Boolean(item.disabled)}
                  onClick={() => {
                    setOpen(false);
                    item.onClick?.();
                  }}
                  className={cls}
                >
                  {inner}
                </button>
              );

              return (
                <React.Fragment key={item.id}>
                  {isFirstImport && (
                    <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Nhập dữ liệu
                    </div>
                  )}
                  {showDivider && (
                    <div className="my-1.5 border-t border-slate-100" role="separator" />
                  )}
                  {isFirstExport && (
                    <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Xuất dữ liệu
                    </div>
                  )}
                  {node}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL CẤP QUYỀN GOOGLE SHEETS 1 LẦN KHI THIẾU DRIVE/SHEETS SCOPE */}
      {authPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cấp quyền xuất Google Sheets trực tiếp"
          data-testid="gsheet-auth-modal"
          className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3"
          onClick={() => !isAuthorizingGoogle && setAuthPrompt(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-8 h-8 rounded-xl grid place-items-center shrink-0 ${
                    authPrompt.apiNotEnabled
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {authPrompt.apiNotEnabled ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : (
                    <KeyRound className="w-4 h-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    {authPrompt.apiNotEnabled
                      ? 'Cần bật Google Drive / Sheets API'
                      : 'Cấp quyền tạo Google Sheets tự động (1 lần)'}
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    Nạp thẳng bảng biểu &amp; số liệu vào Google Sheet không cần nhập tay
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isAuthorizingGoogle}
                onClick={() => setAuthPrompt(null)}
                aria-label="Đóng hộp thoại cấp quyền Google Sheets"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs text-slate-700">
              <p className="leading-relaxed">{authPrompt.hint}</p>

              {authPrompt.apiErrorDetail && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900 break-words">
                  <strong>Chi tiết kỹ thuật:</strong> {authPrompt.apiErrorDetail}
                </div>
              )}

              {!authPrompt.apiNotEnabled && !canGrantGoogleAuth && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                  Vui lòng nhờ tài khoản <strong>Quản trị viên (ADMIN)</strong> hoặc{' '}
                  <strong>Trưởng phòng Marketing (MKT_LEAD)</strong> bấm cấp quyền Google Drive &amp;
                  Sheets 1 lần trong hệ thống để cả công ty dùng ngay.
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1">
                {!authPrompt.apiNotEnabled && canGrantGoogleAuth && (
                  <button
                    type="button"
                    disabled={isAuthorizingGoogle}
                    data-testid="gsheet-grant-oauth-btn"
                    onClick={handleGrantGoogleAuth}
                    className="h-9 w-full px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 transition"
                  >
                    {isAuthorizingGoogle ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="w-4 h-4" />
                    )}
                    <span>
                      {isAuthorizingGoogle
                        ? 'Đang chuyển sang Google...'
                        : 'Cấp quyền Google Sheets & tự động xuất ngay (1 lần)'}
                    </span>
                  </button>
                )}

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handleFallbackClipboardSheets()}
                    className="flex-1 h-8 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
                  >
                    Tạm mở Sheet trống &amp; chép dữ liệu (Ctrl + V)
                  </button>
                  <button
                    type="button"
                    disabled={isAuthorizingGoogle}
                    onClick={() => setAuthPrompt(null)}
                    className="h-8 px-3 rounded-xl border border-slate-200 text-[11px] font-semibold text-slate-500 hover:bg-slate-50"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {(actionSuccessMsg || downloadErr) && !open && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[60] max-w-sm rounded-xl px-4 py-3 text-xs shadow-2xl border flex items-start gap-2.5 ${
            downloadErr
              ? 'bg-rose-950 text-rose-100 border-rose-800'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          <CheckCircle2
            className={`w-4 h-4 shrink-0 mt-0.5 ${downloadErr ? 'text-rose-400' : 'text-emerald-400'}`}
          />
          <div className="leading-snug flex-1 space-y-1.5">
            <span className="block">{downloadErr || actionSuccessMsg}</span>
            {createdSheetUrl && !downloadErr && (
              <a
                href={createdSheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px]"
              >
                <span>Mở file Google Sheet vừa tạo</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setActionSuccessMsg(null);
              setDownloadErr(null);
              setCreatedSheetUrl(null);
            }}
            aria-label="Đóng thông báo"
            className="text-slate-400 hover:text-white p-0.5 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
