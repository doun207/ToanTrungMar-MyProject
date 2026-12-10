'use client';

import React, { memo, startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Filter, Search, X } from 'lucide-react';

const VI_COLLATOR = new Intl.Collator('vi');

export interface ColumnFilterValue {
  searchText?: string;
  selectedValues?: string[];
}

export type ColumnFilterMap = Record<string, ColumnFilterValue>;

export function useTableColumnFilters<T>(
  rows: T[],
  accessors: Record<string, (row: T) => string | number | null | undefined>,
) {
  const [filters, setFilters] = useState<ColumnFilterMap>({});
  // Giữ accessors trong ref để tránh việc truyền inline object làm vỡ useMemo ở mọi render
  const accessorsRef = useRef(accessors);
  accessorsRef.current = accessors;

  // Cache kết quả unique options theo từng cột, chỉ reset khi tham chiếu `rows` đổi
  const uniqueOptionsCache = useMemo(
    () => new Map<string, Array<{ value: string; count: number }>>(),
    [rows],
  );

  const getUniqueOptions = useCallback(
    (colKey: string): Array<{ value: string; count: number }> => {
      const cached = uniqueOptionsCache.get(colKey);
      if (cached) return cached;
      const accessor = accessorsRef.current[colKey];
      if (!accessor) return [];
      const counts = new Map<string, number>();
      for (const row of rows) {
        const raw = accessor(row);
        const val =
          raw === null || raw === undefined || String(raw).trim() === ''
            ? '—'
            : String(raw).trim();
        counts.set(val, (counts.get(val) || 0) + 1);
      }
      const computed = Array.from(counts.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count || VI_COLLATOR.compare(a.value, b.value));
      uniqueOptionsCache.set(colKey, computed);
      return computed;
    },
    [rows, uniqueOptionsCache],
  );

  const filteredRows = useMemo(() => {
    const activeEntries = Object.entries(filters).filter(([, fv]) => {
      const hasSearch = Boolean(fv.searchText && fv.searchText.trim());
      const hasSelected = Boolean(fv.selectedValues && fv.selectedValues.length > 0);
      return hasSearch || hasSelected;
    });
    if (activeEntries.length === 0) return rows;

    const currentAccessors = accessorsRef.current;
    return rows.filter((row) => {
      for (const [colKey, fv] of activeEntries) {
        const accessor = currentAccessors[colKey];
        if (!accessor) continue;
        const raw = accessor(row);
        const val =
          raw === null || raw === undefined || String(raw).trim() === ''
            ? '—'
            : String(raw).trim();
        if (fv.searchText && fv.searchText.trim()) {
          if (!val.toLowerCase().includes(fv.searchText.trim().toLowerCase())) {
            return false;
          }
        }
        if (fv.selectedValues && fv.selectedValues.length > 0) {
          if (!fv.selectedValues.includes(val)) {
            return false;
          }
        }
      }
      return true;
    });
  }, [rows, filters]);

  const setColumnFilter = useCallback((colKey: string, next: ColumnFilterValue | null) => {
    startTransition(() => {
      setFilters((prev) => {
        const copy = { ...prev };
        if (
          !next ||
          ((!next.searchText || !next.searchText.trim()) &&
            (!next.selectedValues || next.selectedValues.length === 0))
        ) {
          delete copy[colKey];
        } else {
          copy[colKey] = next;
        }
        return copy;
      });
    });
  }, []);

  const clearAllFilters = useCallback(() => {
    startTransition(() => {
      setFilters({});
    });
  }, []);

  const activeFilterCount = useMemo(
    () =>
      Object.values(filters).filter(
        (fv) =>
          Boolean(fv.searchText && fv.searchText.trim()) ||
          Boolean(fv.selectedValues && fv.selectedValues.length > 0),
      ).length,
    [filters],
  );

  return {
    filters,
    filteredRows,
    setColumnFilter,
    clearAllFilters,
    getUniqueOptions,
    activeFilterCount,
  };
}

export interface ColumnFilterHeaderProps {
  colKey: string;
  label: string;
  align?: 'left' | 'right';
  popoverWidthClass?: string;
  formatOptionLabel?: (value: string) => React.ReactNode;
  filters: ColumnFilterMap;
  options: Array<{ value: string; count: number }>;
  onChangeFilter: (colKey: string, next: ColumnFilterValue | null) => void;
}

export const ColumnFilterHeader = memo(function ColumnFilterHeader({
  colKey,
  label,
  align = 'left',
  popoverWidthClass,
  formatOptionLabel,
  filters,
  options,
  onChangeFilter,
}: ColumnFilterHeaderProps) {
  const [open, setOpen] = useState(false);
  const [optSearch, setOptSearch] = useState('');
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const current = filters[colKey];
  const isActive = Boolean(
    (current?.searchText && current.searchText.trim()) ||
      (current?.selectedValues && current.selectedValues.length > 0),
  );

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const visibleOptions = useMemo(() => {
    const q = optSearch.trim().toLowerCase();
    const base = q ? options.filter((o) => o.value.toLowerCase().includes(q)) : options;
    return base.slice(0, 60);
  }, [options, optSearch]);

  const selectedSet = useMemo(() => new Set(current?.selectedValues || []), [current]);

  const toggleValue = (val: string) => {
    const next = new Set(selectedSet);
    if (next.has(val)) next.delete(val);
    else next.add(val);
    onChangeFilter(colKey, {
      searchText: current?.searchText,
      selectedValues: Array.from(next),
    });
  };

  return (
    <div
      ref={wrapRef}
      className={`relative inline-flex items-center gap-1 ${
        align === 'right' ? 'justify-end w-full' : 'justify-start'
      }`}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`inline-flex items-center gap-1 rounded px-1 py-0.5 text-left transition ${
          isActive
            ? 'text-[#1E3A8A] bg-blue-50/90 font-semibold'
            : 'hover:text-slate-900 hover:bg-slate-100/80'
        }`}
        title={`Lọc theo cột: ${label}`}
      >
        <span>{label}</span>
        <Filter
          className={`w-3 h-3 shrink-0 print:hidden ${isActive ? 'text-[#1E3A8A]' : 'text-slate-400'}`}
        />
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute top-full mt-1.5 z-50 ${popoverWidthClass || 'w-60'} rounded-xl border border-slate-200 bg-white shadow-xl p-2.5 text-left font-normal normal-case tracking-normal text-xs space-y-2 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100">
            <span className="font-semibold text-slate-900 truncate">Lọc: {label}</span>
            {isActive && (
              <button
                type="button"
                onClick={() => {
                  onChangeFilter(colKey, null);
                  setOptSearch('');
                }}
                className="text-[11px] font-semibold text-rose-600 hover:underline shrink-0"
              >
                Xóa lọc
              </button>
            )}
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={current?.searchText || ''}
              onChange={(e) => {
                const val = e.target.value;
                setOptSearch(val);
                onChangeFilter(colKey, {
                  searchText: val,
                  selectedValues: current?.selectedValues,
                });
              }}
              placeholder="Gõ từ khóa lọc cột..."
              className="w-full h-8 pl-7 pr-6 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
            />
            {current?.searchText && (
              <button
                type="button"
                onClick={() => {
                  setOptSearch('');
                  onChangeFilter(colKey, {
                    searchText: '',
                    selectedValues: current?.selectedValues,
                  });
                }}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="max-h-44 overflow-y-auto space-y-0.5 pr-0.5 [scrollbar-width:thin]">
            {visibleOptions.length === 0 ? (
              <div className="py-3 text-center text-[11px] text-slate-400">
                Không có giá trị phù hợp
              </div>
            ) : (
              visibleOptions.map((opt) => {
                const checked = selectedSet.has(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    title={opt.value}
                    onClick={() => toggleValue(opt.value)}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition ${
                      checked
                        ? 'bg-blue-50 text-[#1E3A8A] font-semibold'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-3.5 h-3.5 rounded border grid place-items-center shrink-0 ${
                          checked
                            ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {checked && <Check className="w-2.5 h-2.5" />}
                      </span>
                      {formatOptionLabel ? (
                        <span className="min-w-0 break-all">{formatOptionLabel(opt.value)}</span>
                      ) : (
                        <span className="truncate">{opt.value}</span>
                      )}
                    </span>
                    <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                      {opt.count}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
});

export function ActiveColumnFiltersBar({
  filters,
  labels,
  onClearOne,
  onClearAll,
}: {
  filters: ColumnFilterMap;
  labels: Record<string, string>;
  onClearOne: (colKey: string) => void;
  onClearAll: () => void;
}) {
  const entries = Object.entries(filters).filter(
    ([, fv]) =>
      Boolean(fv.searchText && fv.searchText.trim()) ||
      Boolean(fv.selectedValues && fv.selectedValues.length > 0),
  );
  if (entries.length === 0) return null;

  return (
    <div className="px-3 py-2 rounded-lg bg-blue-50/70 border border-blue-200/80 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[#1E3A8A] font-semibold">Đang lọc cột:</span>
        {entries.map(([k, fv]) => {
          const parts: string[] = [];
          if (fv.searchText?.trim()) parts.push(`"${fv.searchText.trim()}"`);
          if (fv.selectedValues && fv.selectedValues.length > 0) {
            parts.push(
              fv.selectedValues.length <= 2
                ? fv.selectedValues.join(', ')
                : `${fv.selectedValues.length} mục`,
            );
          }
          return (
            <span
              key={k}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-blue-200 text-slate-800"
            >
              <span className="text-slate-500">{labels[k] || k}:</span>
              <strong className="font-semibold">{parts.join(' · ')}</strong>
              <button
                type="button"
                onClick={() => onClearOne(k)}
                className="text-slate-400 hover:text-rose-600 ml-0.5 font-bold"
                aria-label={`Bỏ lọc ${labels[k] || k}`}
              >
                ×
              </button>
            </span>
          );
        })}
      </div>
      <button
        type="button"
        onClick={onClearAll}
        className="text-xs font-semibold text-rose-700 hover:underline shrink-0"
      >
        Xóa tất cả bộ lọc
      </button>
    </div>
  );
}
