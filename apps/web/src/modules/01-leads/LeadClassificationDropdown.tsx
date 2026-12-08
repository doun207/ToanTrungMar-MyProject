'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Pencil, Plus, Settings2, Trash2, X } from 'lucide-react';
import { apiRequest } from '@/core/http/client';
import { useSession } from '@/core/session/SessionContext';

const DEFAULT_OPTIONS = [
  'Khách mới',
  'Khách cũ',
  'Giới thiệu',
  'SĐT / Hotline',
  'Zalo',
  'Website Toàn Trung',
  'Fanpage Facebook',
  'Email Dự án',
  'Hồ sơ Đấu thầu',
];

let cachedOptions: string[] | null = null;
let inflightFetch: Promise<string[]> | null = null;

async function loadClassificationOptions(): Promise<string[]> {
  if (cachedOptions) return cachedOptions;
  if (!inflightFetch) {
    inflightFetch = apiRequest<{ options?: string[] }>('/api/v1/leads/classifications')
      .then((res) => {
        const list = Array.isArray(res.options) && res.options.length > 0 ? res.options : DEFAULT_OPTIONS;
        cachedOptions = list;
        return list;
      })
      .catch(() => DEFAULT_OPTIONS)
      .finally(() => {
        inflightFetch = null;
      });
  }
  return inflightFetch;
}

export function parseClassificationString(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const result: string[] = [];
  for (const p of parts) {
    if (p === 'Khách cũ / Giới thiệu') {
      if (!result.includes('Khách cũ')) result.push('Khách cũ');
      if (!result.includes('Giới thiệu')) result.push('Giới thiệu');
    } else if (p === 'Website Toàn Trung (toantrung.com.vn)') {
      if (!result.includes('Website Toàn Trung')) result.push('Website Toàn Trung');
    } else if (p !== 'Nhập tay' && p !== 'Chưa xác định') {
      if (!result.includes(p)) result.push(p);
    }
  }
  return result;
}

interface LeadClassificationDropdownProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

export function LeadClassificationDropdown({
  id,
  value,
  onChange,
  disabled = false,
  placeholder = 'Chọn phân loại KH & nguồn dự án...',
}: LeadClassificationDropdownProps) {
  const { user } = useSession();
  const isAdmin = user?.roleCode === 'ADMIN';

  const [options, setOptions] = useState<string[]>(() => cachedOptions || DEFAULT_OPTIONS);
  const [open, setOpen] = useState(false);
  const [manageMode, setManageMode] = useState(false);
  const [newOptionText, setNewOptionText] = useState('');
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [editingText, setEditingText] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    void loadClassificationOptions().then((list) => {
      if (active) setOptions(list);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setManageMode(false);
        setEditingIdx(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const selectedList = useMemo(() => parseClassificationString(value), [value]);

  const mergedOptions = useMemo(() => {
    const out = [...options];
    for (const s of selectedList) {
      if (!out.includes(s)) out.push(s);
    }
    return out;
  }, [options, selectedList]);

  const toggleValue = (opt: string) => {
    if (disabled) return;
    const exists = selectedList.includes(opt);
    const next = exists ? selectedList.filter((item) => item !== opt) : [...selectedList, opt];
    onChange(next.join(', '));
  };

  const persistAdminOptions = async (nextOptions: string[]) => {
    setSavingAdmin(true);
    setAdminError(null);
    try {
      const res = await apiRequest<{ options: string[] }>('/api/v1/leads/classifications', {
        method: 'PATCH',
        csrfToken: user?.csrfToken,
        body: JSON.stringify({ options: nextOptions }),
      });
      const finalOpts = Array.isArray(res.options) && res.options.length > 0 ? res.options : nextOptions;
      cachedOptions = finalOpts;
      setOptions(finalOpts);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Không thể lưu danh mục.');
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleAddOption = async () => {
    const trimmed = newOptionText.trim().replace(/,/g, ' - ');
    if (!trimmed) return;
    if (options.some((o) => o.toLowerCase() === trimmed.toLowerCase())) {
      setAdminError('Mục này đã tồn tại.');
      return;
    }
    const next = [...options, trimmed];
    setNewOptionText('');
    await persistAdminOptions(next);
  };

  const handleRenameOption = async (idx: number) => {
    const trimmed = editingText.trim().replace(/,/g, ' - ');
    if (!trimmed) return;
    const oldVal = options[idx];
    const next = options.map((o, i) => (i === idx ? trimmed : o));
    setEditingIdx(null);
    setEditingText('');
    await persistAdminOptions(next);
    if (selectedList.includes(oldVal)) {
      onChange(selectedList.map((s) => (s === oldVal ? trimmed : s)).join(', '));
    }
  };

  const handleDeleteOption = async (idx: number) => {
    if (options.length <= 1) return;
    const removed = options[idx];
    const next = options.filter((_, i) => i !== idx);
    await persistAdminOptions(next);
    if (selectedList.includes(removed)) {
      onChange(selectedList.filter((s) => s !== removed).join(', '));
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-9 py-1 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-left text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1E3A8A] flex items-center justify-between gap-2 disabled:opacity-60"
      >
        <span className={selectedList.length > 0 ? 'text-slate-900 truncate' : 'text-slate-400 font-normal truncate'}>
          {selectedList.length > 0 ? selectedList.join(', ') : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180 text-[#1E3A8A]' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
          <div className="px-3 py-2 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-700">
              {manageMode ? 'Quản trị mục phân loại (Admin)' : `Chọn nhiều mục (${selectedList.length} đã chọn)`}
            </span>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setManageMode((prev) => !prev);
                  setEditingIdx(null);
                  setAdminError(null);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E3A8A] hover:underline"
              >
                <Settings2 className="w-3 h-3" />
                {manageMode ? 'Xong' : 'Thêm / Sửa (Admin)'}
              </button>
            )}
          </div>

          {!manageMode ? (
            <div className="max-h-56 overflow-y-auto p-1.5 space-y-0.5 [scrollbar-width:thin]">
              {mergedOptions.map((opt) => {
                const checked = selectedList.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => toggleValue(opt)}
                    className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition ${
                      checked
                        ? 'bg-blue-50/80 text-[#1E3A8A] font-semibold'
                        : 'text-slate-700 hover:bg-slate-50 font-medium'
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    <span
                      className={`w-4 h-4 rounded border grid place-items-center shrink-0 ${
                        checked
                          ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-2.5 space-y-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newOptionText}
                  onChange={(e) => setNewOptionText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddOption();
                    }
                  }}
                  placeholder="Nhập tên mục mới (VD: Đối tác thi công)..."
                  className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                />
                <button
                  type="button"
                  disabled={savingAdmin || !newOptionText.trim()}
                  onClick={() => void handleAddOption()}
                  className="h-8 px-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172e6e] text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm
                </button>
              </div>

              {adminError && <p className="text-[11px] text-rose-600 font-medium">{adminError}</p>}

              <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5 [scrollbar-width:thin]">
                {options.map((opt, idx) => (
                  <div
                    key={`${opt}-${idx}`}
                    className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg border border-slate-100 bg-slate-50/60 text-xs"
                  >
                    {editingIdx === idx ? (
                      <div className="flex-1 flex items-center gap-1">
                        <input
                          type="text"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleRenameOption(idx);
                            }
                          }}
                          className="flex-1 h-7 px-2 rounded border border-blue-300 bg-white text-xs text-slate-800 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={savingAdmin}
                          onClick={() => void handleRenameOption(idx)}
                          className="p-1 rounded bg-emerald-600 text-white"
                          title="Lưu"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingIdx(null)}
                          className="p-1 rounded bg-slate-200 text-slate-600"
                          title="Hủy"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="text-slate-700 font-medium truncate">{opt}</span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={savingAdmin}
                            onClick={() => {
                              setEditingIdx(idx);
                              setEditingText(opt);
                            }}
                            className="p-1 rounded hover:bg-slate-200 text-slate-500"
                            title="Đổi tên"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={savingAdmin || options.length <= 1}
                            onClick={() => void handleDeleteOption(idx)}
                            className="p-1 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 disabled:opacity-30"
                            title="Xóa mục"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
