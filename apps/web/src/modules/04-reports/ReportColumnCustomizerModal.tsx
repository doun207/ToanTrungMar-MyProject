'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Lock,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';

export interface ReportColumnDef {
  key: string;
  label: string;
  group: string;
  locked?: boolean;
  align?: 'left' | 'right' | 'center';
}

export interface ReportColumnPreset {
  id: string;
  name: string;
  keys: string[];
  builtIn?: boolean;
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

const EMPTY_PRESETS: ReportColumnPreset[] = [];

export function useReportColumnConfig(
  storageKey: string,
  allColumns: ReportColumnDef[],
  defaultKeys: string[],
  builtInPresets: ReportColumnPreset[] = EMPTY_PRESETS,
) {
  const lockedKeys = useMemo(
    () => allColumns.filter((c) => c.locked).map((c) => c.key),
    [allColumns],
  );
  const validKeySet = useMemo(() => new Set(allColumns.map((c) => c.key)), [allColumns]);

  const normalizeKeys = (keys: string[]) => {
    const clean = keys.filter((k) => validKeySet.has(k) && !lockedKeys.includes(k));
    const unique = Array.from(new Set(clean));
    return [...lockedKeys, ...unique];
  };

  const presetsStorageKey = `${storageKey}_presets_v1`;

  const [selectedKeys, setSelectedKeys] = useState<string[]>(() => normalizeKeys(defaultKeys));
  const [customPresets, setCustomPresets] = useState<ReportColumnPreset[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSelectedKeys(normalizeKeys(parsed.filter((x): x is string => typeof x === 'string')));
        }
      }
      const rawPresets = window.localStorage.getItem(presetsStorageKey);
      if (rawPresets) {
        const parsedPresets = JSON.parse(rawPresets);
        if (Array.isArray(parsedPresets)) {
          const validPresets = parsedPresets
            .filter(
              (p): p is ReportColumnPreset =>
                Boolean(p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.keys)),
            )
            .map((p) => ({
              id: p.id,
              name: p.name.trim(),
              keys: normalizeKeys(p.keys.filter((k): k is string => typeof k === 'string')),
              builtIn: false,
            }))
            .filter((p) => p.name.length > 0);
          setCustomPresets(validPresets);
        }
      }
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const applyKeys = (next: string[]) => {
    const normalized = normalizeKeys(next);
    setSelectedKeys(normalized);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(normalized));
      } catch {
        // ignore
      }
    }
  };

  const persistCustomPresets = (nextPresets: ReportColumnPreset[]) => {
    setCustomPresets(nextPresets);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(presetsStorageKey, JSON.stringify(nextPresets));
      } catch {
        // ignore
      }
    }
  };

  const allPresets = useMemo<ReportColumnPreset[]>(() => {
    const normalizedBuiltIn = builtInPresets.map((p) => ({
      ...p,
      keys: normalizeKeys(p.keys),
      builtIn: true,
    }));
    return [...normalizedBuiltIn, ...customPresets];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [builtInPresets, customPresets, validKeySet, lockedKeys]);

  const activePresetId = useMemo(() => {
    const found = allPresets.find((p) => arraysEqual(p.keys, selectedKeys));
    return found ? found.id : null;
  }, [allPresets, selectedKeys]);

  const selectPreset = (presetId: string) => {
    const found = allPresets.find((p) => p.id === presetId);
    if (found) applyKeys(found.keys);
  };

  const savePreset = (rawName: string, keys: string[]) => {
    const name = rawName.trim();
    if (!name) return;
    const normalized = normalizeKeys(keys);
    const existingIdx = customPresets.findIndex(
      (p) => p.name.toLowerCase() === name.toLowerCase(),
    );
    const nextPreset: ReportColumnPreset = {
      id: existingIdx >= 0 ? customPresets[existingIdx].id : `custom_${Date.now()}`,
      name,
      keys: normalized,
      builtIn: false,
    };
    const nextList =
      existingIdx >= 0
        ? customPresets.map((p, idx) => (idx === existingIdx ? nextPreset : p))
        : [...customPresets, nextPreset];
    persistCustomPresets(nextList);
    applyKeys(normalized);
  };

  const deletePreset = (presetId: string) => {
    const nextList = customPresets.filter((p) => p.id !== presetId);
    persistCustomPresets(nextList);
  };

  const resetToDefault = () => applyKeys(defaultKeys);

  const orderedColumns = useMemo(() => {
    const byKey = new Map(allColumns.map((c) => [c.key, c]));
    return selectedKeys
      .map((k) => byKey.get(k))
      .filter((c): c is ReportColumnDef => Boolean(c));
  }, [allColumns, selectedKeys]);

  return {
    selectedKeys,
    orderedColumns,
    applyKeys,
    resetToDefault,
    presets: allPresets,
    activePresetId,
    selectPreset,
    savePreset,
    deletePreset,
    isVisible: (key: string) => selectedKeys.includes(key),
  };
}

export function extractSelectedReportRows<T>(
  columns: ReportColumnDef[],
  rows: T[],
  getCellValue: (row: T, colKey: string) => string | number | null | undefined,
): Array<Record<string, string>> {
  return rows.map((row) => {
    const record: Record<string, string> = {};
    for (const col of columns) {
      const val = getCellValue(row, col.key);
      record[col.key] = val === null || val === undefined ? '—' : String(val);
    }
    return record;
  });
}

function sanitizeExportCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\r?\n|\t/g, ' ').trim();
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export async function copySelectedReportTable(
  columns: ReportColumnDef[],
  rows: Array<Record<string, string | number | null | undefined>>,
): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.clipboard || columns.length === 0) {
    return false;
  }
  const header = columns.map((c) => sanitizeExportCell(c.label)).join('\t');
  const lines = rows.map((row) =>
    columns.map((c) => sanitizeExportCell(row[c.key])).join('\t'),
  );
  const text = [header, ...lines].join('\n');
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function downloadSelectedReportCsv(
  filename: string,
  columns: ReportColumnDef[],
  rows: Array<Record<string, string | number | null | undefined>>,
): void {
  if (typeof window === 'undefined' || columns.length === 0) return;
  const header = columns.map((c) => escapeCsvCell(sanitizeExportCell(c.label))).join(',');
  const lines = rows.map((row) =>
    columns.map((c) => escapeCsvCell(sanitizeExportCell(row[c.key]))).join(','),
  );
  const csvContent = `\uFEFF${[header, ...lines].join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface ReportSelectedExtractToolbarProps {
  totalColsCount: number;
  selectedCols: ReportColumnDef[];
  presets: ReportColumnPreset[];
  activePresetId: string | null;
  onSelectPreset: (presetId: string) => void;
  onOpenCustomizer: () => void;
  onCopyTable: () => void;
  copiedFeedback: boolean;
  onDownloadCsv: () => void;
  hasRows: boolean;
}

export function ReportSelectedExtractToolbar({
  totalColsCount,
  selectedCols,
  presets,
  activePresetId,
  onSelectPreset,
  onOpenCustomizer,
  onCopyTable,
  copiedFeedback,
  onDownloadCsv,
  hasRows,
}: ReportSelectedExtractToolbarProps) {
  return (
    <div className="px-4 py-2 border-b border-slate-100 bg-slate-50/40 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-slate-500 mr-0.5 inline-flex items-center gap-1">
          <Bookmark className="w-3 h-3 text-slate-400" />
          <span>Mẫu báo cáo:</span>
        </span>
        {presets.map((p) => {
          const active = activePresetId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPreset(p.id)}
              className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold transition ${
                active
                  ? 'bg-[#0F275C] border-[#0F275C] text-white shadow-2xs'
                  : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 hover:text-[#1E3A8A]'
              }`}
            >
              {p.name}
            </button>
          );
        })}
        {!activePresetId && (
          <span className="h-7 px-2.5 rounded-lg border border-blue-200 bg-blue-50 text-[#1E3A8A] text-[11px] font-semibold inline-flex items-center">
            Tùy chỉnh ({selectedCols.length} cột)
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenCustomizer}
          className="h-7 px-2.5 rounded-lg border border-blue-200 bg-blue-50/80 hover:bg-blue-100 text-[#1E3A8A] text-[11px] font-semibold inline-flex items-center gap-1.5 transition"
        >
          <SlidersHorizontal className="w-3 h-3" />
          <span>Tùy chỉnh cột ({selectedCols.length}/{totalColsCount})</span>
        </button>

        <button
          type="button"
          disabled={!hasRows}
          onClick={onCopyTable}
          title="Sao chép đúng các cột đang chọn để dán thẳng vào Word / Excel / Email báo cáo Sếp"
          className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-45 ${
            copiedFeedback
              ? 'bg-emerald-600 border-emerald-600 text-white'
              : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/60 text-slate-700'
          }`}
        >
          {copiedFeedback ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3 text-emerald-700" />}
          <span>{copiedFeedback ? 'Đã chép bảng ✓' : 'Chép bảng nộp sếp'}</span>
        </button>

        <button
          type="button"
          disabled={!hasRows}
          onClick={onDownloadCsv}
          title="Tải file CSV chỉ gồm các cột đang chọn và đúng thứ tự đã sắp xếp"
          className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/60 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1.5 transition disabled:opacity-45"
        >
          <Download className="w-3 h-3 text-emerald-700" />
          <span>Xuất CSV đã chọn</span>
        </button>
      </div>
    </div>
  );
}

export interface ReportColumnCustomizerModalProps {
  open: boolean;
  title?: string;
  allColumns: ReportColumnDef[];
  selectedKeys: string[];
  defaultKeys: string[];
  presets?: ReportColumnPreset[];
  onSelectPreset?: (presetId: string) => void;
  onSavePreset?: (name: string, keys: string[]) => void;
  onDeletePreset?: (presetId: string) => void;
  onApply: (nextKeys: string[]) => void;
  onClose: () => void;
}

export function ReportColumnCustomizerModal({
  open,
  title = 'Tùy chỉnh cột & Mẫu báo cáo nộp sếp',
  allColumns,
  selectedKeys,
  defaultKeys,
  presets = [],
  onSelectPreset,
  onSavePreset,
  onDeletePreset,
  onApply,
  onClose,
}: ReportColumnCustomizerModalProps) {
  const [draftKeys, setDraftKeys] = useState<string[]>(selectedKeys);
  const [query, setQuery] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [saveAsPreset, setSaveAsPreset] = useState(false);
  const [presetName, setPresetName] = useState('');

  useEffect(() => {
    if (open) {
      setDraftKeys(selectedKeys);
      setQuery('');
      setSaveAsPreset(false);
      setPresetName('');
    }
  }, [open, selectedKeys]);

  const groupedColumns = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, ReportColumnDef[]>();
    for (const col of allColumns) {
      if (col.locked) continue;
      if (q && !col.label.toLowerCase().includes(q) && !col.group.toLowerCase().includes(q)) {
        continue;
      }
      const list = map.get(col.group) || [];
      list.push(col);
      map.set(col.group, list);
    }
    return Array.from(map.entries());
  }, [allColumns, query]);

  const colByKey = useMemo(() => new Map(allColumns.map((c) => [c.key, c])), [allColumns]);
  const lockedCols = useMemo(() => allColumns.filter((c) => c.locked), [allColumns]);
  const optionalDraftKeys = useMemo(
    () => draftKeys.filter((k) => !colByKey.get(k)?.locked && colByKey.has(k)),
    [draftKeys, colByKey],
  );

  if (!open) return null;

  const toggleCol = (key: string) => {
    setDraftKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const moveOptional = (key: string, dir: -1 | 1) => {
    const idx = optionalDraftKeys.indexOf(key);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= optionalDraftKeys.length) return;
    const nextOpt = [...optionalDraftKeys];
    const [moved] = nextOpt.splice(idx, 1);
    nextOpt.splice(targetIdx, 0, moved);
    setDraftKeys([...lockedCols.map((c) => c.key), ...nextOpt]);
  };

  const canSubmit = !saveAsPreset || presetName.trim().length > 0;

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/45 flex items-center justify-center p-3 sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-4xl max-h-[88vh] rounded-2xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden text-xs"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-blue-50 text-[#1E3A8A] grid place-items-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">{title}</h3>
              <p className="text-[11px] text-slate-500">
                Tick chọn những cột cần lấy ra viết báo cáo nộp sếp · Lưu nhóm cột để dùng lại các lần sau
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mẫu báo cáo có sẵn & đã lưu */}
        {presets.length > 0 && (
          <div className="px-5 py-2.5 border-b border-slate-100 bg-slate-50/80 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-600 mr-1">Mẫu có sẵn / đã lưu:</span>
            {presets.map((p) => {
              const isSelected = arraysEqual(p.keys, draftKeys);
              return (
                <div
                  key={p.id}
                  className={`inline-flex items-center rounded-lg border overflow-hidden ${
                    isSelected
                      ? 'bg-[#0F275C] border-[#0F275C] text-white'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setDraftKeys(p.keys);
                      onSelectPreset?.(p.id);
                    }}
                    className="h-7 px-2.5 text-[11px] font-semibold hover:opacity-90 transition"
                  >
                    {p.name}
                  </button>
                  {!p.builtIn && onDeletePreset && (
                    <button
                      type="button"
                      onClick={() => onDeletePreset(p.id)}
                      title="Xóa mẫu báo cáo này"
                      className={`h-7 px-1.5 border-l ${
                        isSelected
                          ? 'border-white/20 text-white/80 hover:text-white'
                          : 'border-slate-200 text-slate-400 hover:text-rose-600'
                      }`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 2-Column Body (Giống mẫu Google Ads Ảnh 2) */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          {/* LEFT: Các cột có thể chọn */}
          <div className="md:col-span-8 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col min-h-0">
            <div className="p-3.5 border-b border-slate-100 bg-slate-50/50">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm nhanh cột muốn hiển thị trong báo cáo..."
                  className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 [scrollbar-width:thin]">
              {groupedColumns.length === 0 ? (
                <p className="py-8 text-center text-slate-400">
                  Không tìm thấy cột nào khớp từ khóa &ldquo;{query}&rdquo;.
                </p>
              ) : (
                groupedColumns.map(([groupName, cols]) => {
                  const isCollapsed = Boolean(collapsedGroups[groupName]);
                  const selectedInGroup = cols.filter((c) => draftKeys.includes(c.key)).length;
                  return (
                    <div
                      key={groupName}
                      className="rounded-xl border border-slate-200/90 overflow-hidden bg-white"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }))
                        }
                        className="w-full px-3.5 py-2.5 bg-slate-50/80 hover:bg-slate-100/70 flex items-center justify-between gap-2 text-left transition"
                      >
                        <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                          {isCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                          )}
                          <span>{groupName}</span>
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                          Đã chọn {selectedInGroup}/{cols.length}
                        </span>
                      </button>

                      {!isCollapsed && (
                        <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {cols.map((col) => {
                            const checked = draftKeys.includes(col.key);
                            return (
                              <label
                                key={col.key}
                                className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border cursor-pointer transition select-none ${
                                  checked
                                    ? 'bg-blue-50/70 border-blue-200 text-[#0F275C] font-semibold'
                                    : 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleCol(col.key)}
                                  className="w-3.5 h-3.5 accent-[#1E3A8A] rounded shrink-0"
                                />
                                <span className="leading-snug">{col.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT: Các cột của bạn */}
          <div className="md:col-span-4 bg-slate-50/60 flex flex-col min-h-0">
            <div className="px-4 py-3 border-b border-slate-200/80 bg-white">
              <h4 className="font-bold text-slate-900 text-xs">
                Các cột đã chọn ({lockedCols.length + optionalDraftKeys.length})
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Bấm mũi tên để đổi thứ tự cột khi hiển thị &amp; xuất file
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5 [scrollbar-width:thin]">
              {lockedCols.map((col) => (
                <div
                  key={col.key}
                  className="px-3 py-2 rounded-lg bg-slate-100/90 border border-slate-200 text-slate-600 font-semibold flex items-center gap-2"
                >
                  <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{col.label}</span>
                </div>
              ))}

              {optionalDraftKeys.map((key, idx) => {
                const col = colByKey.get(key);
                if (!col) return null;
                return (
                  <div
                    key={key}
                    className="px-2.5 py-2 rounded-lg bg-white border border-slate-200/90 shadow-2xs flex items-center justify-between gap-2"
                  >
                    <span className="font-medium text-slate-800 truncate">{col.label}</span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveOptional(key, -1)}
                        title="Đưa lên trước"
                        className="p-1 rounded hover:bg-slate-100 text-slate-500 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === optionalDraftKeys.length - 1}
                        onClick={() => moveOptional(key, 1)}
                        title="Đưa xuống sau"
                        className="p-1 rounded hover:bg-slate-100 text-slate-500 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCol(key)}
                        title="Bỏ cột này"
                        className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer (Giống mẫu Google Ads: Lưu nhóm cột thành mẫu báo cáo) */}
        <div className="px-5 py-3 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {onSavePreset && (
              <>
                <label className="inline-flex items-center gap-2 cursor-pointer select-none font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={saveAsPreset}
                    onChange={(e) => setSaveAsPreset(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#1E3A8A] rounded"
                  />
                  <span>Lưu nhóm cột thành mẫu báo cáo</span>
                </label>
                {saveAsPreset && (
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Nhập tên mẫu (VD: Báo cáo họp Sếp)..."
                    className="h-8 px-3 rounded-lg border border-blue-300 bg-blue-50/30 text-xs text-slate-800 w-56 focus:outline-none focus:border-[#1E3A8A]"
                  />
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDraftKeys(defaultKeys)}
              className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Mặc định</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => {
                if (saveAsPreset && presetName.trim() && onSavePreset) {
                  onSavePreset(presetName.trim(), draftKeys);
                } else {
                  onApply(draftKeys);
                }
                onClose();
              }}
              className="h-8 px-5 rounded-lg bg-[#1A73E8] hover:bg-[#1557B0] disabled:opacity-45 text-white font-bold shadow-2xs transition"
            >
              Áp dụng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
