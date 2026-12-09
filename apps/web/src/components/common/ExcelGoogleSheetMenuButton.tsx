'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileSpreadsheet, FolderUp, Loader2 } from 'lucide-react';

export interface ExcelGoogleSheetMenuItem {
  id: string;
  label: string;
  description?: string;
  extension?: string;
  kind: 'import' | 'export_xlsx' | 'export_csv' | 'sync_gsheet';
  href?: string;
  onClick?: () => void;
  badge?: number;
}

export interface ExcelGoogleSheetMenuButtonProps {
  label?: string;
  align?: 'left' | 'right';
  items: ExcelGoogleSheetMenuItem[];
}

const KIND_STYLE: Record<
  ExcelGoogleSheetMenuItem['kind'],
  {
    hoverClass: string;
    iconBoxClass: string;
    iconClass: string;
    pillClass: string;
    icon: 'up' | 'down' | 'sheet';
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
    defaultDesc: 'Tải lên dữ liệu từ tệp bảng tính',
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
    defaultDesc: 'Định dạng tối ưu cho Google Sheets',
  },
  sync_gsheet: {
    hoverClass: 'hover:bg-emerald-50/80 focus-visible:bg-emerald-50/80',
    iconBoxClass: 'bg-emerald-50 border-emerald-100',
    iconClass: 'text-emerald-700',
    pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    icon: 'sheet',
    defaultExt: 'SHEET',
    defaultDesc: 'Đồng bộ trực tiếp lên Google Sheets',
  },
};

function formatMenuItemTitle(rawLabel: string): string {
  const cleaned = rawLabel
    .replace(/\s*\(\.(?:xlsx\s*\/\s*csv|xlsx|csv)\)\s*$/i, '')
    .trim();
  return cleaned || rawLabel;
}

/**
 * Nút gộp "Excel / Google Sheet" đồng nhất trên toàn hệ thống CRM (M01–M04).
 */
export function ExcelGoogleSheetMenuButton({
  label = 'Excel / Google Sheet',
  align = 'right',
  items,
}: ExcelGoogleSheetMenuButtonProps) {
  const [open, setOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadErr, setDownloadErr] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const handleDownloadHref = async (item: ExcelGoogleSheetMenuItem) => {
    if (!item.href || downloadingId) return;
    setDownloadingId(item.id);
    setDownloadErr(null);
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
      let fileName =
        item.kind === 'export_csv'
          ? `BaoCao_ToanTrung_${new Date().toISOString().slice(0, 10)}.csv`
          : `BaoCao_ToanTrung_${new Date().toISOString().slice(0, 10)}.xlsx`;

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
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (items.length === 0) return null;

  const hasImport = items.some((i) => i.kind === 'import');
  const hasExport = items.some((i) => i.kind !== 'import');

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
        className={`h-8 px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-2xs ${
          open
            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
            : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40 text-slate-700'
        }`}
      >
        <FileSpreadsheet aria-hidden="true" className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
        <span>{label}</span>
        <ChevronDown
          aria-hidden="true"
          className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
            open ? 'rotate-180 text-emerald-700' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute ${
            align === 'left' ? 'left-0' : 'left-0 lg:left-auto lg:right-0'
          } top-full mt-2 w-72 sm:w-80 rounded-2xl border border-slate-200/90 bg-white shadow-xl shadow-slate-900/10 overflow-hidden z-50 text-xs`}
        >
          <div className="bg-slate-50/90 border-b border-slate-100 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center justify-between">
            <span>{hasImport && hasExport ? 'Nhập & Xuất bảng tính' : 'Xuất dữ liệu bảng tính'}</span>
            <span className="text-[10px] font-semibold normal-case text-slate-400">
              {items.length} tùy chọn
            </span>
          </div>

          <div className="p-1.5 space-y-0.5">
            {downloadErr && (
              <div className="mx-1 mb-1 rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-[11px] text-rose-700 font-medium">
                {downloadErr}
              </div>
            )}
            {items.map((item, idx) => {
              const cfg = KIND_STYLE[item.kind];
              const isDownloading = downloadingId === item.id;
              const Icon = isDownloading
                ? Loader2
                : cfg.icon === 'up'
                  ? FolderUp
                  : cfg.icon === 'down'
                    ? Download
                    : FileSpreadsheet;
              const prevIsImport = idx > 0 && items[idx - 1]?.kind === 'import';
              const showDivider = hasImport && hasExport && item.kind !== 'import' && prevIsImport;
              const displayTitle = formatMenuItemTitle(item.label);
              const displayDesc = item.description ?? cfg.defaultDesc;
              const displayExt = item.extension ?? cfg.defaultExt;

              const inner = (
                <>
                  <span
                    className={`w-8 h-8 rounded-lg border grid place-items-center shrink-0 ${cfg.iconBoxClass}`}
                  >
                    <Icon className={`w-4 h-4 ${cfg.iconClass} ${isDownloading ? 'animate-spin' : ''}`} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-slate-800 truncate leading-tight">
                      {isDownloading ? 'Đang xuất tệp...' : displayTitle}
                    </span>
                    <span className="block text-[11px] font-normal text-slate-500 truncate mt-0.5">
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

              const node = item.href ? (
                <button
                  type="button"
                  role="menuitem"
                  disabled={Boolean(downloadingId)}
                  onClick={() => void handleDownloadHref(item)}
                  className={cls}
                >
                  {inner}
                </button>
              ) : (
                <button
                  type="button"
                  role="menuitem"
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
                  {showDivider && <div className="my-1 border-t border-slate-100" role="separator" />}
                  {node}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
