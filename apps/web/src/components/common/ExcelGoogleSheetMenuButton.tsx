'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileSpreadsheet, FolderUp } from 'lucide-react';

export interface ExcelGoogleSheetMenuItem {
  id: string;
  label: string;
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
  { hoverClass: string; iconClass: string; icon: 'up' | 'down' | 'sheet' }
> = {
  import: {
    hoverClass: 'hover:bg-blue-50 hover:text-[#1E3A8A]',
    iconClass: 'text-[#1E3A8A]',
    icon: 'up',
  },
  export_xlsx: {
    hoverClass: 'hover:bg-emerald-50 hover:text-emerald-900',
    iconClass: 'text-emerald-700',
    icon: 'down',
  },
  export_csv: {
    hoverClass: 'hover:bg-emerald-50 hover:text-emerald-900',
    iconClass: 'text-emerald-600',
    icon: 'sheet',
  },
  sync_gsheet: {
    hoverClass: 'hover:bg-emerald-50 hover:text-emerald-900',
    iconClass: 'text-emerald-700',
    icon: 'sheet',
  },
};

/**
 * Nút gộp "Excel / Google Sheet" đồng nhất trên toàn hệ thống CRM (M01–M04).
 */
export function ExcelGoogleSheetMenuButton({
  label = 'Excel / Google Sheet',
  align = 'right',
  items,
}: ExcelGoogleSheetMenuButtonProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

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

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
        className={`h-8 px-3 rounded-[10px] border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
          open
            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
            : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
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
          } top-full mt-1.5 w-64 rounded-xl border border-slate-200 bg-white shadow-xl p-1.5 z-50 text-xs space-y-0.5`}
        >
          {items.map((item) => {
            const cfg = KIND_STYLE[item.kind];
            const Icon =
              cfg.icon === 'up' ? FolderUp : cfg.icon === 'down' ? Download : FileSpreadsheet;
            const inner = (
              <>
                <Icon className={`w-4 h-4 ${cfg.iconClass} shrink-0`} />
                <span className="flex-1 truncate">{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="rounded-full bg-[#1553A2] text-white px-1.5 py-0.2 text-[10px] font-bold tabular-nums">
                    {item.badge}
                  </span>
                )}
              </>
            );
            const cls = `w-full px-3 py-2 rounded-lg text-left font-semibold text-slate-800 ${cfg.hoverClass} flex items-center gap-2 transition`;

            if (item.href) {
              return (
                <a
                  key={item.id}
                  href={item.href}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={cls}
                >
                  {inner}
                </a>
              );
            }

            return (
              <button
                key={item.id}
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
          })}
        </div>
      )}
    </div>
  );
}
