'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Crown,
  Filter,
  FolderPlus,
  MessageSquare,
  Phone,
  RotateCcw,
} from 'lucide-react';
import {
  CONTACT_CHANNEL_LABELS,
  PIPELINE_STATUSES,
  PIPELINE_STATUS_LABELS,
  UI_VOCABULARY,
  formatContactChannelClean,
  formatLeadLocationLabel,
  type LeadItemDto,
  type PriceCheckAlertDto,
  type ProductCatalogDto,
  type SalesAssigneeOptionDto,
} from '@toantrung/contracts';
import type { StandardDatePreset } from '@/components/common/StandardDateRangeDropdown';
import {
  ActiveColumnFiltersBar,
  ColumnFilterHeader,
  useTableColumnFilters,
} from '@/components/common/TableColumnFilter';
import {
  KANBAN_COLUMN_THEMES,
  STATUS_BADGE_STYLES,
  STATUS_ROW_ACCENTS,
  evaluateLeadFraudCriteria,
  formatCompactLeadCode,
  getB2bFollowUpHorizon,
  type FraudEvaluationResult,
} from './leads-helpers';

type ExcelColKey = 'product' | 'sales' | 'date';

function toVnYmd(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function formatYmdToVi(ymd: string): string {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatRealtimeStamp(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} ${dd}/${mo}/${d.getFullYear()}`;
}

function extractKdStageNotes(lead: LeadItemDto): Array<{ id: number; dateShort: string; timeShort: string; stage: string | null; text: string }> {
  const acts = lead.activities || [];
  const items: Array<{ id: number; dateShort: string; timeShort: string; stage: string | null; text: string; ts: number }> = [];
  for (const act of acts) {
    if (act.actionType !== 'add_note' && act.actionType !== 'status_change') continue;
    const raw = (act.noteContent || '').trim();
    if (!raw) continue;
    if (/^\[Đồng bộ tự động từ Gmail:/i.test(raw)) continue;
    if (/^Tiếp nhận Lead từ/i.test(raw)) continue;
    if (/^Chuyển trạng thái Pipeline/i.test(raw) && !act.reason) continue;
    const d = new Date(act.createdAt);
    const validDate = !Number.isNaN(d.getTime());
    const dateShort = validDate
      ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
      : '';
    const timeShort = validDate
      ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      : '';
    const stageKey = (act.toStatus || act.fromStatus) as keyof typeof PIPELINE_STATUS_LABELS | null;
    const stage = stageKey ? PIPELINE_STATUS_LABELS[stageKey] || null : null;
    items.push({
      id: act.id,
      dateShort,
      timeShort,
      stage,
      text: raw,
      ts: validDate ? d.getTime() : 0,
    });
  }
  return items
    .sort((a, b) => b.ts - a.ts)
    .map(({ ts: _ts, ...rest }) => rest);
}

function resolveChannelOnlyLabel(lead: LeadItemDto): string | null {
  if (lead.contactChannel === 'form_web') return null;
  if (lead.contactChannel === 'zalo') return 'Zalo';
  if (lead.contactChannel === 'hotline') return 'SĐT / Hotline';
  if (lead.contactChannel === 'email') return 'Email';
  if (lead.contactChannel === 'fanpage') return 'Fanpage';
  if (lead.contactChannel === 'google_lead_form') return 'Form Google Ads';
  return formatContactChannelClean(lead.contactChannel);
}

export interface LeadListAndKanbanViewProps {
  mode: 'table' | 'kanban';
  previewMode?: boolean;
  leads: LeadItemDto[];
  displayedLeads: LeadItemDto[];
  paginatedLeads: LeadItemDto[];
  priceCheckAlerts: PriceCheckAlertDto[];
  fraudByLeadId: Map<number, FraudEvaluationResult>;
  safePage: number;
  pageSize: number;
  totalPages: number;
  totalFilteredCount: number;
  setPageSize: React.Dispatch<React.SetStateAction<number>>;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  onOpenLeadDetail: (leadId: number) => void;
  onOpenLeadPipeline?: (leadId: number) => void;
  onSelectLeadDirect: (leadId: number) => void;
  onOpenInvestigative: (lead: LeadItemDto) => void;
  products?: ProductCatalogDto[];
  salesOptions?: SalesAssigneeOptionDto[];
  sourceWebsiteFilter?: string;
  setSourceWebsiteFilter?: React.Dispatch<React.SetStateAction<string>>;
  productIdFilter?: string;
  setProductIdFilter?: React.Dispatch<React.SetStateAction<string>>;
  statusFilter?: string;
  setStatusFilter?: React.Dispatch<React.SetStateAction<string>>;
  salesIdFilter?: string;
  setSalesIdFilter?: React.Dispatch<React.SetStateAction<string>>;
  dateRangePreset?: StandardDatePreset;
  setDateRangePreset?: React.Dispatch<React.SetStateAction<StandardDatePreset>>;
  hasAnyActiveFilter?: boolean;
  onResetAllFilters?: () => void;
}

export const LeadListAndKanbanView = React.memo(function LeadListAndKanbanView({
  mode,
  previewMode = false,
  leads,
  displayedLeads,
  paginatedLeads,
  priceCheckAlerts,
  fraudByLeadId,
  safePage,
  pageSize,
  totalPages,
  totalFilteredCount,
  setPageSize,
  setCurrentPage,
  onOpenLeadDetail,
  onOpenLeadPipeline,
  onSelectLeadDirect,
  onOpenInvestigative,
  products = [],
  salesOptions = [],
  productIdFilter = 'all',
  setProductIdFilter,
  statusFilter = 'all',
  salesIdFilter = 'all',
  setSalesIdFilter,
  hasAnyActiveFilter = false,
  onResetAllFilters,
}: LeadListAndKanbanViewProps) {
  const [openCol, setOpenCol] = useState<ExcelColKey | null>(null);
  const [prodSearch, setProdSearch] = useState('');
  const [dateSortDir, setDateSortDir] = useState<'desc' | 'asc'>('desc');
  const [dateFromFilter, setDateFromFilter] = useState<string>('');
  const [dateToFilter, setDateToFilter] = useState<string>('');
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const tableHeaderRef = useRef<HTMLTableSectionElement | null>(null);

  const hasDateFilter = Boolean(dateFromFilter || dateToFilter || selectedDates.length > 0);

  const availableDateOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of displayedLeads) {
      const ymd = toVnYmd(l.createdAt || l.contactedAt);
      if (!ymd) continue;
      counts.set(ymd, (counts.get(ymd) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([ymd, count]) => ({ ymd, label: formatYmdToVi(ymd), count }));
  }, [displayedLeads]);

  const sortedDisplayedLeads = useMemo(() => {
    const selectedSet = selectedDates.length > 0 ? new Set(selectedDates) : null;
    const arr = displayedLeads.filter((lead) => {
      if (!hasDateFilter) return true;
      const ymd = toVnYmd(lead.createdAt || lead.contactedAt);
      if (!ymd) return false;
      if (dateFromFilter && ymd < dateFromFilter) return false;
      if (dateToFilter && ymd > dateToFilter) return false;
      if (selectedSet && !selectedSet.has(ymd)) return false;
      return true;
    });
    arr.sort((a, b) => {
      const ta = new Date(a.createdAt || a.contactedAt).getTime();
      const tb = new Date(b.createdAt || b.contactedAt).getTime();
      return dateSortDir === 'asc' ? ta - tb : tb - ta;
    });
    return arr;
  }, [displayedLeads, dateSortDir, hasDateFilter, dateFromFilter, dateToFilter, selectedDates]);

  const activePaginatedLeads = useMemo(() => {
    if (!hasDateFilter && sortedDisplayedLeads.length === 0) return paginatedLeads;
    return sortedDisplayedLeads.slice((safePage - 1) * pageSize, safePage * pageSize);
  }, [hasDateFilter, sortedDisplayedLeads, paginatedLeads, safePage, pageSize]);

  const kdNotesByLeadId = useMemo(() => {
    const map = new Map<number, ReturnType<typeof extractKdStageNotes>>();
    for (const lead of activePaginatedLeads) {
      map.set(lead.id, extractKdStageNotes(lead));
    }
    return map;
  }, [activePaginatedLeads]);

  const clearDateColumnFilter = () => {
    setDateFromFilter('');
    setDateToFilter('');
    setSelectedDates([]);
    setCurrentPage(1);
  };

  const showLostReasonCol = statusFilter === 'lost';

  const previewAccessors = useMemo<Record<string, (lead: LeadItemDto) => string>>(
    () => ({
      customer: (lead) =>
        `${lead.projectName || ''} ${lead.companyName || ''} ${lead.contactName || ''} ${formatCompactLeadCode(lead.leadCode)}`.trim(),
      product: (lead) =>
        lead.products.length > 0 ? lead.products.map((p) => p.productName).join(', ') : 'Chưa có sản phẩm',
      sales: (lead) => lead.assignedSalesName || 'Chưa phân bổ',
    }),
    [],
  );

  const previewColFilter = useTableColumnFilters(sortedDisplayedLeads, previewAccessors);
  const previewRows = useMemo(() => {
    if (previewColFilter.activeFilterCount > 0) {
      return previewColFilter.filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);
    }
    return activePaginatedLeads;
  }, [previewColFilter.activeFilterCount, previewColFilter.filteredRows, activePaginatedLeads, safePage, pageSize]);

  useEffect(() => {
    if (!openCol) return;
    const onMouseDown = (e: MouseEvent) => {
      if (tableHeaderRef.current && !tableHeaderRef.current.contains(e.target as Node)) {
        setOpenCol(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenCol(null);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openCol]);

  const filteredProductsForPopover = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.productName.toLowerCase().includes(q));
  }, [products, prodSearch]);

  const renderColHeaderBtn = (
    col: ExcelColKey,
    label: string,
    isActive: boolean,
    canFilter: boolean,
  ) => {
    if (!canFilter) return <span>{label}</span>;
    return (
      <button
        type="button"
        onClick={() => {
          setProdSearch('');
          setOpenCol((prev) => (prev === col ? null : col));
        }}
        className={`group inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 -mx-1.5 text-left font-semibold transition ${
          isActive
            ? 'bg-blue-100/90 text-[#0F275C]'
            : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
        }`}
        title={`Lọc theo ${label} (kiểu Excel)`}
      >
        <span>{label}</span>
        {isActive ? (
          <Filter className="w-3 h-3 text-[#1E3A8A] shrink-0" />
        ) : (
          <ChevronDown className="w-3 h-3 text-slate-400 group-hover:text-slate-700 shrink-0" />
        )}
      </button>
    );
  };

  if (mode === 'table' && previewMode) {
    return (
      <div className="space-y-2">
        <ActiveColumnFiltersBar
          filters={previewColFilter.filters}
          labels={{
            customer: 'Khách hàng / Dự án',
            product: 'Sản phẩm',
            sales: 'Người phụ trách',
          }}
          onClearOne={(k) => previewColFilter.setColumnFilter(k, null)}
          onClearAll={previewColFilter.clearAllFilters}
        />
      <div className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
        {/* Mobile (< md): Danh sách xếp dọc phân cách bằng đường kẻ mảnh & khoảng cách thoáng */}
        <div className="md:hidden divide-y divide-slate-100">
          {previewRows.length === 0 ? (
            <div className="py-12 px-4 text-center text-sm text-slate-500">
              Không có hồ sơ Lead nào khớp bộ lọc đang chọn.
            </div>
          ) : (
            previewRows.map((lead) => {
              const fraud =
                fraudByLeadId.get(lead.id) || evaluateLeadFraudCriteria(lead, leads, priceCheckAlerts);
              const channelLabel = resolveChannelOnlyLabel(lead);
              const primaryProduct = lead.products[0];
              const extraProductsCount = Math.max(0, lead.products.length - 1);
              const receivedDateObj = new Date(lead.createdAt || lead.contactedAt);
              const titleText =
                (lead.projectName || lead.companyName || lead.contactName || 'Khách hàng mới').trim();
              const subCustomer =
                lead.projectName && (lead.companyName || lead.contactName)
                  ? lead.companyName || lead.contactName
                  : lead.contactName && lead.companyName
                    ? lead.contactName
                    : null;

              const actionAlerts: Array<{ label: string; cls: string }> = [];
              if (lead.spamStatus !== 'NONE') {
                actionAlerts.push({
                  label: lead.spamStatus === 'CONFIRMED' ? 'Spam' : 'Chờ duyệt Spam',
                  cls: 'bg-rose-50 text-rose-700 border-rose-200',
                });
              } else {
                if (!lead.receivedConfirmedAt) {
                  actionAlerts.push({
                    label: 'Chờ tiếp nhận',
                    cls: 'bg-amber-50 text-amber-800 border-amber-200',
                  });
                }
                if (fraud.hasDuplicatePhone || lead.isDuplicateAlert) {
                  actionAlerts.push({
                    label: 'Nghi trùng',
                    cls: 'bg-rose-50 text-rose-700 border-rose-200',
                  });
                }
                if (lead.isQuoteOverdue7Days) {
                  actionAlerts.push({
                    label: 'Báo giá quá 7 ngày',
                    cls: 'bg-rose-50 text-rose-700 border-rose-200',
                  });
                }
                if (fraud.hasPriceProbeBehavior || lead.isPriceCheckSuspect) {
                  actionAlerts.push({
                    label: 'Nghi dò giá',
                    cls: 'bg-orange-50 text-orange-800 border-orange-200',
                  });
                }
              }

              return (
                <button
                  key={lead.id}
                  type="button"
                  onClick={() => onOpenLeadDetail(lead.id)}
                  className="w-full text-left px-4 py-3.5 hover:bg-slate-50/70 transition space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 text-sm leading-snug break-words">
                        {titleText}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {subCustomer && <span className="text-slate-700">{subCustomer}</span>}
                        <span className="font-mono text-[11px]">{formatCompactLeadCode(lead.leadCode)}</span>
                        <span>· {lead.phone}</span>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-slate-600 shrink-0">
                      {PIPELINE_STATUS_LABELS[lead.pipelineStatus]}
                    </span>
                  </div>

                  {actionAlerts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {actionAlerts.map((al) => (
                        <span
                          key={al.label}
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${al.cls}`}
                        >
                          {al.label}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="truncate max-w-full">
                      {channelLabel && <span>{channelLabel} · </span>}
                      <span>
                        {primaryProduct ? `${primaryProduct.productName}${extraProductsCount > 0 ? ` +${extraProductsCount}` : ''}` : 'Chưa phân loại SP'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-slate-600">
                      <span className="font-medium text-slate-800">
                        {lead.assignedSalesName || 'Chưa phân bổ'}
                      </span>
                      <span>· {receivedDateObj.toLocaleDateString('vi-VN')}</span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Desktop (md+): Bảng danh sách thoáng sạch, điểm đọc đầu tiên là tên khách / dự án */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
              <tr>
                <th scope="col" className="py-2.5 px-4 min-w-[240px]">
                  <ColumnFilterHeader
                    colKey="customer"
                    label="Khách hàng / Dự án"
                    filters={previewColFilter.filters}
                    options={previewColFilter.getUniqueOptions('customer')}
                    onChangeFilter={(k, v) => {
                      previewColFilter.setColumnFilter(k, v);
                      setCurrentPage(1);
                    }}
                  />
                </th>
                <th scope="col" className="py-2.5 px-3 min-w-[160px]">
                  <span>Liên hệ &amp; Nguồn</span>
                </th>
                <th scope="col" className="py-2.5 px-3 min-w-[150px]">
                  <ColumnFilterHeader
                    colKey="product"
                    label="Sản phẩm"
                    filters={previewColFilter.filters}
                    options={previewColFilter.getUniqueOptions('product')}
                    onChangeFilter={(k, v) => {
                      previewColFilter.setColumnFilter(k, v);
                      setCurrentPage(1);
                    }}
                  />
                </th>
                <th scope="col" className="py-2.5 px-3 min-w-[155px]">
                  <span>Tiến độ &amp; Cần xử lý</span>
                </th>
                {showLostReasonCol && (
                  <th scope="col" className="py-2.5 px-3 min-w-[160px]">
                    <span>Lý do thất bại</span>
                  </th>
                )}
                <th scope="col" className="py-2.5 px-3 min-w-[140px]">
                  <ColumnFilterHeader
                    colKey="sales"
                    label="Người phụ trách"
                    filters={previewColFilter.filters}
                    options={previewColFilter.getUniqueOptions('sales')}
                    onChangeFilter={(k, v) => {
                      previewColFilter.setColumnFilter(k, v);
                      setCurrentPage(1);
                    }}
                  />
                </th>
                <th scope="col" className="py-2.5 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setDateSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 -mx-1.5 font-semibold text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 transition"
                    title="Sắp xếp theo Ngày nhận"
                  >
                    <span>Ngày nhận</span>
                    {dateSortDir === 'asc' ? (
                      <ArrowUp className="w-3.5 h-3.5 text-[#1E3A8A]" />
                    ) : (
                      <ArrowDown className="w-3.5 h-3.5 text-[#1E3A8A]" />
                    )}
                  </button>
                </th>
                <th scope="col" className="py-3 px-4 text-right">
                  Mở
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
              {previewRows.length === 0 ? (
                <tr>
                  <td colSpan={showLostReasonCol ? 8 : 7} className="py-12 px-4 text-center text-slate-500">
                    Không có hồ sơ Lead nào khớp bộ lọc đang chọn.
                  </td>
                </tr>
              ) : (
                previewRows.map((lead) => {
                  const fraud =
                    fraudByLeadId.get(lead.id) || evaluateLeadFraudCriteria(lead, leads, priceCheckAlerts);
                  const channelLabel = resolveChannelOnlyLabel(lead);
                  const primaryProduct = lead.products[0];
                  const extraProductsCount = Math.max(0, lead.products.length - 1);
                  const receivedDateObj = new Date(lead.createdAt || lead.contactedAt);
                  const milestoneStamp =
                    lead.pipelineStatus === 'quote_sent'
                      ? formatRealtimeStamp(lead.quoteSentAt || lead.statusChangedAt)
                      : lead.pipelineStatus === 'won' || lead.pipelineStatus === 'lost'
                        ? formatRealtimeStamp(lead.closedAt || lead.statusChangedAt)
                        : null;
                  const milestonePrefix =
                    lead.pipelineStatus === 'quote_sent'
                      ? 'Gửi BG:'
                      : lead.pipelineStatus === 'won'
                        ? 'Chốt:'
                        : lead.pipelineStatus === 'lost'
                          ? 'Thất bại:'
                          : null;
                  const primaryHeadline = (
                    lead.projectName ||
                    lead.companyName ||
                    lead.contactName ||
                    'Khách hàng mới'
                  ).replace(/\s*\(nghi (dò|khảo) giá\)/i, '');
                  const secondaryCustomer =
                    lead.projectName && (lead.companyName || lead.contactName)
                      ? lead.companyName || lead.contactName
                      : lead.companyName && lead.contactName
                        ? lead.contactName
                        : null;

                  const actionFlags: Array<{ label: string; cls: string }> = [];
                  if (lead.spamStatus !== 'NONE') {
                    actionFlags.push({
                      label: lead.spamStatus === 'CONFIRMED' ? 'Spam' : 'Chờ duyệt Spam',
                      cls: 'bg-rose-50 text-rose-700 border-rose-200',
                    });
                  } else {
                    if (!lead.receivedConfirmedAt) {
                      actionFlags.push({
                        label: 'Chờ tiếp nhận',
                        cls: 'bg-amber-50 text-amber-800 border-amber-200',
                      });
                    }
                    if (fraud.hasDuplicatePhone || lead.isDuplicateAlert) {
                      actionFlags.push({
                        label: 'Nghi trùng',
                        cls: 'bg-rose-50 text-rose-700 border-rose-200',
                      });
                    }
                    if (lead.isQuoteOverdue7Days) {
                      actionFlags.push({
                        label: 'Quá hạn >7 ngày',
                        cls: 'bg-rose-50 text-rose-700 border-rose-200',
                      });
                    }
                    if (fraud.hasPriceProbeBehavior || lead.isPriceCheckSuspect) {
                      actionFlags.push({
                        label: 'Nghi dò giá',
                        cls: 'bg-orange-50 text-orange-800 border-orange-200',
                      });
                    }
                  }

                  return (
                    <tr
                      key={lead.id}
                      onClick={() => onOpenLeadDetail(lead.id)}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                    >
                      <th scope="row" className="py-3.5 px-4 text-left align-top font-normal">
                        <div className="font-semibold text-slate-900 leading-snug line-clamp-2">
                          {primaryHeadline}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          {secondaryCustomer && (
                            <span className="text-slate-700 font-medium">{secondaryCustomer}</span>
                          )}
                          <span className="font-mono text-[11px] text-slate-400">
                            {formatCompactLeadCode(lead.leadCode)}
                          </span>
                          <span>· {formatLeadLocationLabel(lead)}</span>
                        </div>
                      </th>

                      <td className="py-3.5 px-3 align-top">
                        <div className="font-mono text-xs font-bold text-[#1E3A8A]">
                          {lead.phone}
                        </div>
                        {channelLabel && (
                          <div className="mt-1 text-xs text-slate-600 flex flex-wrap items-center gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium">
                              {channelLabel}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-3 align-top text-xs">
                        {primaryProduct ? (
                          <div className="text-slate-800 font-medium leading-snug">
                            <span>{primaryProduct.productName}</span>
                            {extraProductsCount > 0 && (
                              <span className="ml-1 text-slate-500">+{extraProductsCount}</span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">Chưa có sản phẩm</span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 align-top text-xs space-y-1.5">
                        <div className="font-medium text-slate-800">
                          {PIPELINE_STATUS_LABELS[lead.pipelineStatus]}
                        </div>
                        {milestoneStamp && milestonePrefix && (
                          <div
                            className="inline-flex items-center gap-1 text-[11px] text-slate-500 tabular-nums"
                            title="Thời gian hệ thống ghi nhận realtime — không thể chỉnh sửa"
                          >
                            <Clock className="w-3 h-3 shrink-0 text-slate-400" />
                            <span>{milestonePrefix} {milestoneStamp}</span>
                          </div>
                        )}
                        {actionFlags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {actionFlags.map((flag) => (
                              <span
                                key={flag.label}
                                className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${flag.cls}`}
                              >
                                {flag.label}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      {showLostReasonCol && (
                        <td className="py-3.5 px-3 align-top text-xs">
                          {lead.lostReason ? (
                            <span className="text-rose-700 font-medium leading-snug line-clamp-2" title={lead.lostReason}>
                              {lead.lostReason}
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">Chưa ghi nhận lý do</span>
                          )}
                        </td>
                      )}

                      <td className="py-3.5 px-3 align-top text-xs">
                        <div className="font-medium text-slate-900">
                          {lead.assignedSalesName || 'Chưa phân bổ'}
                        </div>
                        <div
                          className={`mt-0.5 text-[11px] ${
                            lead.receivedConfirmedAt ? 'text-slate-500' : 'text-amber-700 font-medium'
                          }`}
                        >
                          {lead.receivedConfirmedAt ? 'Đã tiếp nhận' : 'Chờ tiếp nhận'}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 align-top whitespace-nowrap text-xs text-slate-500 tabular-nums">
                        {receivedDateObj.toLocaleDateString('vi-VN')}
                      </td>

                      <td
                        className="py-3.5 px-4 align-top text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onOpenLeadDetail(lead.id)}
                          className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#1E3A8A]"
                        >
                          Chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Phân trang */}
        <div className="px-4 py-2.5 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            Hiển thị{' '}
            <strong className="text-slate-900 tabular-nums">
              {displayedLeads.length === 0 ? 0 : (safePage - 1) * pageSize + 1}
            </strong>
            –
            <strong className="text-slate-900 tabular-nums">
              {Math.min(safePage * pageSize, displayedLeads.length)}
            </strong>{' '}
            / <strong className="text-[#1E3A8A] tabular-nums">{totalFilteredCount}</strong> Lead
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="min-h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-semibold text-slate-700 disabled:opacity-40"
            >
              Trang trước
            </button>
            <span className="px-2 font-semibold text-slate-700 tabular-nums">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-semibold text-slate-700 disabled:opacity-40"
            >
              Trang sau
            </button>
          </div>
        </div>
      </div>
      </div>
    );
  }

  if (mode === 'table') {
    return (
      <>
        {/* Mobile Card-View Alternative (< 768px) */}
        <div className="md:hidden space-y-4">
          {activePaginatedLeads.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white py-10 px-4 text-center text-sm text-slate-500">
              Không có hồ sơ Lead nào khớp bộ lọc đang chọn.
            </div>
          ) : (
            activePaginatedLeads.map((lead) => {
              const cleanDigits = lead.phone.replace(/\D/g, '');
              const fraud =
                fraudByLeadId.get(lead.id) || evaluateLeadFraudCriteria(lead, leads, priceCheckAlerts);
              const primaryProduct = lead.products[0];
              const extraProductsCount = Math.max(0, lead.products.length - 1);
              const receivedDateObj = new Date(lead.createdAt || lead.contactedAt);

              return (
                <div
                  key={lead.id}
                  onClick={() => onOpenLeadDetail(lead.id)}
                  className={`rounded-2xl border p-3.5 shadow-2xs transition active:scale-[0.99] space-y-2.5 ${
                    lead.spamStatus !== 'NONE'
                      ? 'bg-red-50/70 border-red-300 border-l-4 border-l-red-600'
                      : `bg-white border-slate-200/90 ${STATUS_ROW_ACCENTS[lead.pipelineStatus]}`
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900 text-sm truncate">
                        {(lead.companyName || lead.contactName || 'Khách hàng mới').replace(
                          /\s*\(nghi (dò|khảo) giá\)/i,
                          '',
                        )}
                      </h3>
                      <p className="text-[13px] text-slate-600 truncate mt-0.5">
                        {lead.projectName ? lead.projectName : 'Chưa cập nhật tên dự án'}
                      </p>
                      <span className="font-mono text-[11px] text-slate-500 mt-0.5 block">
                        {formatCompactLeadCode(lead.leadCode)} ·{' '}
                        {receivedDateObj.toLocaleDateString('vi-VN', {
                          day: '2-digit',
                          month: '2-digit',
                        })}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg border text-xs shrink-0 ${
                        STATUS_BADGE_STYLES[lead.pipelineStatus]
                      }`}
                    >
                      {PIPELINE_STATUS_LABELS[lead.pipelineStatus]}
                    </span>
                  </div>

                  {/* Separated Warning Badges */}
                  {(lead.spamStatus !== 'NONE' ||
                    fraud.hasPriceProbeBehavior ||
                    lead.isDuplicateAlert ||
                    fraud.hasDuplicatePhone ||
                    fraud.duplicateProjectName) && (
                    <div className="flex flex-wrap gap-1.5">
                      {lead.spamStatus !== 'NONE' &&
                        !(
                          fraud.hasPriceProbeBehavior &&
                          lead.spamStatus === 'PENDING_REVIEW' &&
                          (!lead.spamReason ||
                            lead.spamReason.toLowerCase().includes('khảo giá') ||
                            lead.spamReason.toLowerCase().includes('dò giá'))
                        ) && (
                          <span className="px-2 py-0.5 rounded-md bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-1">
                            <Ban className="w-3 h-3" />
                            Spam · {lead.spamStatus === 'CONFIRMED' ? 'Đã xác nhận' : 'Chờ duyệt'}
                          </span>
                        )}
                      {fraud.hasPriceProbeBehavior && (
                        <span className="px-2 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-orange-800 text-xs font-semibold">
                          Nghi dò giá
                        </span>
                      )}
                      {(lead.isDuplicateAlert || fraud.hasDuplicatePhone || fraud.duplicateProjectName) && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                          Trùng lặp ({fraud.duplicateProjectName ? 'Dự án' : 'SĐT'})
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700">
                    <div className="flex items-center gap-1.5 font-mono font-semibold text-slate-900">
                      <Phone className="w-4 h-4 text-[#1E3A8A]" />
                      <span>{lead.phone}</span>
                    </div>
                    <span className="text-xs text-slate-500">
                      Sales:{' '}
                      <strong className="text-slate-800">
                        {lead.assignedSalesName || 'Chưa giao'}
                      </strong>
                    </span>
                  </div>

                  {/* Main Product + +N Indicator */}
                  {primaryProduct && (
                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-md bg-blue-50 text-[#1E3A8A] border border-blue-200 text-xs font-medium truncate">
                        {primaryProduct.productName}
                      </span>
                      {extraProductsCount > 0 && (
                        <span className="px-2 py-1 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold shrink-0">
                          +{extraProductsCount}
                        </span>
                      )}
                    </div>
                  )}

                  {!lead.isAnonymized && cleanDigits.length >= 9 && (
                    <div
                      className="pt-2.5 border-t border-slate-100 grid grid-cols-2 gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <a
                        href={`tel:${cleanDigits}`}
                        className="h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs transition"
                      >
                        <Phone className="w-4 h-4" />
                        <span>Gọi ngay</span>
                      </a>
                      <a
                        href={`https://zalo.me/${cleanDigits}`}
                        target="_blank"
                        rel="noreferrer"
                        className="h-10 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[#1E3A8A] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                      >
                        <span>Mở Zalo</span>
                      </a>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Bảng 7 cột dạng hàng thẻ tách biệt rõ từng Lead (border-spacing-y-2.5 trên nền slate-100/80) */}
        <div className="hidden md:block bg-slate-100/80 border border-slate-200/90 rounded-2xl p-2.5 overflow-visible shadow-2xs">
          {(hasAnyActiveFilter || hasDateFilter) && (
            <div className="px-3.5 py-2 mb-2 rounded-xl bg-blue-50/90 border border-blue-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#0F275C] font-medium">
                Đang áp dụng bộ lọc đa cột — còn{' '}
                <strong>{hasDateFilter ? sortedDisplayedLeads.length : totalFilteredCount}</strong> hồ sơ Lead khớp điều kiện.
              </span>
              <button
                type="button"
                onClick={() => {
                  clearDateColumnFilter();
                  onResetAllFilters?.();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-[#1E3A8A] font-semibold hover:bg-blue-50 transition"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Xóa tất cả bộ lọc</span>
              </button>
            </div>
          )}
          <div
            tabIndex={0}
            role="region"
            aria-label="Bảng danh sách Lead"
            className="overflow-x-auto overflow-y-visible"
          >
            <table className="w-full min-w-[980px] xl:min-w-0 xl:table-fixed text-left border-separate border-spacing-y-2.5 text-sm">
              <thead
                ref={tableHeaderRef}
                className="text-slate-600 text-xs font-semibold sticky top-0 z-20"
              >
                <tr className="bg-white/95 shadow-2xs">
                  <th
                    scope="col"
                    className={`py-3 px-3.5 ${showLostReasonCol ? 'w-[21%]' : 'w-[25%]'} bg-white/95 border-y border-l border-slate-200 rounded-l-xl`}
                  >
                    Khách hàng / dự án
                  </th>
                  <th
                    scope="col"
                    className={`py-3 px-2.5 ${showLostReasonCol ? 'w-[13%]' : 'w-[15%]'} bg-white/95 border-y border-slate-200`}
                  >
                    <span>Liên hệ &amp; nguồn</span>
                  </th>
                  <th
                    scope="col"
                    className={`py-3 px-2.5 ${showLostReasonCol ? 'w-[13%]' : 'w-[15%]'} bg-white/95 border-y border-slate-200 relative`}
                  >
                    {renderColHeaderBtn(
                      'product',
                      'Sản phẩm',
                      productIdFilter !== 'all',
                      Boolean(setProductIdFilter),
                    )}
                    {openCol === 'product' && setProductIdFilter && (
                      <div className="absolute left-0 top-full mt-1 w-64 rounded-xl border border-slate-200 bg-white shadow-xl p-2 z-50 text-xs font-normal space-y-1.5">
                        <input
                          type="text"
                          value={prodSearch}
                          onChange={(e) => setProdSearch(e.target.value)}
                          placeholder="Tìm nhanh sản phẩm..."
                          className="w-full h-7 px-2 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                        />
                        <div className="max-h-52 overflow-y-auto space-y-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setProductIdFilter('all');
                              setCurrentPage(1);
                              setOpenCol(null);
                            }}
                            className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left ${
                              productIdFilter === 'all'
                                ? 'bg-blue-50 text-[#1E3A8A] font-semibold'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>Tất cả sản phẩm</span>
                            {productIdFilter === 'all' && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                          {filteredProductsForPopover.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setProductIdFilter(String(p.id));
                                setCurrentPage(1);
                                setOpenCol(null);
                              }}
                              className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left ${
                                productIdFilter === String(p.id)
                                  ? 'bg-blue-50 text-[#1E3A8A] font-semibold'
                                  : 'text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <span className="truncate">{p.productName}</span>
                              {productIdFilter === String(p.id) && <Check className="w-3.5 h-3.5 shrink-0" />}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </th>
                  <th
                    scope="col"
                    className={`py-3 px-2.5 ${showLostReasonCol ? 'w-[15%]' : 'w-[17%]'} bg-white/95 border-y border-slate-200`}
                  >
                    <span>Trạng thái / lịch theo dõi</span>
                  </th>
                  {showLostReasonCol && (
                    <th scope="col" className="py-3 px-2.5 w-[14%] bg-white/95 border-y border-slate-200">
                      <span>Lý do thất bại</span>
                    </th>
                  )}
                  <th
                    scope="col"
                    className={`py-3 px-2.5 ${showLostReasonCol ? 'w-[14%]' : 'w-[16%]'} bg-white/95 border-y border-slate-200 relative`}
                  >
                    {renderColHeaderBtn(
                      'sales',
                      'Sales phụ trách',
                      salesIdFilter !== 'all',
                      Boolean(setSalesIdFilter),
                    )}
                    {openCol === 'sales' && setSalesIdFilter && (
                      <div className="absolute right-0 top-full mt-1 w-56 rounded-xl border border-slate-200 bg-white shadow-xl p-1.5 z-50 text-xs font-normal">
                        <div className="max-h-56 overflow-y-auto space-y-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSalesIdFilter('all');
                              setCurrentPage(1);
                              setOpenCol(null);
                            }}
                            className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left ${
                              salesIdFilter === 'all'
                                ? 'bg-blue-50 text-[#1E3A8A] font-semibold'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>Tất cả Sales</span>
                            {salesIdFilter === 'all' && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSalesIdFilter('unassigned');
                              setCurrentPage(1);
                              setOpenCol(null);
                            }}
                            className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left ${
                              salesIdFilter === 'unassigned'
                                ? 'bg-blue-50 text-[#1E3A8A] font-semibold'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <span>Chưa phân bổ</span>
                            {salesIdFilter === 'unassigned' && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                          {salesOptions.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setSalesIdFilter(String(s.id));
                                setCurrentPage(1);
                                setOpenCol(null);
                              }}
                              className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left ${
                                salesIdFilter === String(s.id)
                                  ? 'bg-blue-50 text-[#1E3A8A] font-semibold'
                                  : 'text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <span className="truncate">{s.fullName}</span>
                              {salesIdFilter === String(s.id) && <Check className="w-3.5 h-3.5 shrink-0" />}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </th>
                  <th scope="col" className="py-3 px-2 w-[108px] bg-white/95 border-y border-slate-200 relative">
                    <button
                      type="button"
                      onClick={() => setOpenCol((prev) => (prev === 'date' ? null : 'date'))}
                      aria-label="Lọc và chọn Ngày nhận"
                      title="Sắp xếp, chọn khoảng ngày hoặc lọc theo Ngày nhận"
                      className={`group inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 -mx-1.5 text-left font-semibold transition ${
                        hasDateFilter
                          ? 'bg-blue-100/90 text-[#0F275C]'
                          : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                      }`}
                    >
                      <span>Ngày nhận</span>
                      {hasDateFilter ? (
                        <Filter className="w-3 h-3 text-[#1E3A8A] shrink-0" />
                      ) : dateSortDir === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                      )}
                    </button>

                    {openCol === 'date' && (
                      <div className="absolute right-0 top-full mt-1 w-72 rounded-xl border border-slate-200 bg-white shadow-xl p-2.5 z-50 text-xs font-normal space-y-2.5">
                        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                          <span className="font-semibold text-slate-900">Lọc &amp; chọn Ngày nhận</span>
                          {hasDateFilter && (
                            <button
                              type="button"
                              onClick={clearDateColumnFilter}
                              className="text-[11px] font-semibold text-rose-600 hover:underline"
                            >
                              Xóa lọc ngày
                            </button>
                          )}
                        </div>

                        {/* Sắp xếp */}
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDateSortDir('desc');
                              setCurrentPage(1);
                            }}
                            className={`h-7 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition ${
                              dateSortDir === 'desc'
                                ? 'bg-blue-50 border-blue-300 text-[#1E3A8A]'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <ArrowDown className="w-3 h-3" />
                            <span>Mới → Cũ</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDateSortDir('asc');
                              setCurrentPage(1);
                            }}
                            className={`h-7 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition ${
                              dateSortDir === 'asc'
                                ? 'bg-blue-50 border-blue-300 text-[#1E3A8A]'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <ArrowUp className="w-3 h-3" />
                            <span>Cũ → Mới</span>
                          </button>
                        </div>

                        {/* Chọn khoảng ngày Từ - Đến */}
                        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                          <div>
                            <label
                              htmlFor="lead-col-date-from"
                              className="block text-[10px] font-semibold text-slate-500 mb-1"
                            >
                              Từ ngày
                            </label>
                            <input
                              id="lead-col-date-from"
                              type="date"
                              value={dateFromFilter}
                              onChange={(e) => {
                                setDateFromFilter(e.target.value);
                                setCurrentPage(1);
                              }}
                              className="w-full h-8 px-1.5 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white text-[11px] text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="lead-col-date-to"
                              className="block text-[10px] font-semibold text-slate-500 mb-1"
                            >
                              Đến ngày
                            </label>
                            <input
                              id="lead-col-date-to"
                              type="date"
                              value={dateToFilter}
                              onChange={(e) => {
                                setDateToFilter(e.target.value);
                                setCurrentPage(1);
                              }}
                              className="w-full h-8 px-1.5 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white text-[11px] text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                            />
                          </div>
                        </div>

                        {/* Tick chọn ngày cụ thể */}
                        <div className="pt-1 border-t border-slate-100 space-y-1">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Chọn ngày cụ thể
                          </p>
                          <div className="max-h-40 overflow-y-auto space-y-0.5 pr-0.5 [scrollbar-width:thin]">
                            {availableDateOptions.length === 0 ? (
                              <div className="py-2 text-center text-[11px] text-slate-400">
                                Chưa có ngày nào
                              </div>
                            ) : (
                              availableDateOptions.map((opt) => {
                                const checked = selectedDates.includes(opt.ymd);
                                return (
                                  <button
                                    key={opt.ymd}
                                    type="button"
                                    onClick={() => {
                                      setSelectedDates((prev) =>
                                        prev.includes(opt.ymd)
                                          ? prev.filter((x) => x !== opt.ymd)
                                          : [...prev, opt.ymd],
                                      );
                                      setCurrentPage(1);
                                    }}
                                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition ${
                                      checked
                                        ? 'bg-blue-50 text-[#1E3A8A] font-semibold'
                                        : 'text-slate-700 hover:bg-slate-50'
                                    }`}
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <span
                                        className={`w-3.5 h-3.5 rounded border grid place-items-center shrink-0 ${
                                          checked
                                            ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                                            : 'border-slate-300 bg-white'
                                        }`}
                                      >
                                        {checked && <Check className="w-2.5 h-2.5" />}
                                      </span>
                                      <span className="tabular-nums">{opt.label}</span>
                                    </span>
                                    <span className="text-[10px] text-slate-400 tabular-nums">
                                      {opt.count}
                                    </span>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </th>
                  <th
                    scope="col"
                    className={`py-3 px-3 text-right ${showLostReasonCol ? 'w-[116px]' : 'w-[128px]'} bg-white/95 border-y border-r border-slate-200 rounded-r-xl`}
                  >
                    Liên hệ
                  </th>
                </tr>
              </thead>
              <tbody>
                {activePaginatedLeads.length === 0 ? (
                  <tr>
                    <td
                      colSpan={showLostReasonCol ? 8 : 7}
                      className="py-12 px-4 text-center text-slate-500 text-sm bg-white rounded-xl border border-slate-200"
                    >
                      Không có hồ sơ Lead nào khớp bộ lọc đang chọn.
                    </td>
                  </tr>
                ) : (
                  activePaginatedLeads.map((lead) => {
                    const cleanDigits = lead.phone.replace(/\D/g, '');
                    const fraud =
                      fraudByLeadId.get(lead.id) ||
                      evaluateLeadFraudCriteria(lead, leads, priceCheckAlerts);
                    const primaryProduct = lead.products[0];
                    const extraProducts = lead.products.slice(1);
                    const horizon = getB2bFollowUpHorizon(lead);

                    const isPriceShoppingReasonOnly =
                      fraud.hasPriceProbeBehavior &&
                      lead.spamStatus === 'PENDING_REVIEW' &&
                      (!lead.spamReason ||
                        lead.spamReason.toLowerCase().includes('khảo giá') ||
                        lead.spamReason.toLowerCase().includes('dò giá'));
                    const showSpamBadge = lead.spamStatus !== 'NONE' && !isPriceShoppingReasonOnly;

                    // C06: Không lặp tên khách hàng ở nhiều cột
                    const hasCompany = Boolean(lead.companyName && lead.companyName.trim());
                    const primaryCustomerLabel = (
                      lead.companyName ||
                      lead.contactName ||
                      'Khách hàng chưa cập nhật tên'
                    ).replace(/\s*\(nghi (dò|khảo) giá\)/i, '');

                    const secondaryProjectLine = lead.projectName
                      ? lead.projectName
                      : lead.province || lead.hcmDistrict
                        ? formatLeadLocationLabel(lead)
                        : null;

                    // Nhãn cảnh báo chất lượng gọn, đúng mức đã xác minh (C03 & C06)
                    let qualityBadge: { label: string; className: string } | null = null;
                    if (showSpamBadge) {
                      qualityBadge = {
                        label: UI_VOCABULARY.qualityFlags.suspectedSpam,
                        className: 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100',
                      };
                    } else if (
                      fraud.duplicateScenario === 'SCENARIO_1_ACTIVE_DUP' ||
                      fraud.duplicateScenario === 'SCENARIO_3_MULTI_CONTRACTOR' ||
                      (fraud.duplicateScenario === 'NONE' && (lead.isDuplicateAlert || fraud.hasDuplicatePhone))
                    ) {
                      qualityBadge = {
                        label: UI_VOCABULARY.qualityFlags.suspectedDuplicate,
                        className: 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100',
                      };
                    } else if (
                      fraud.duplicateScenario === 'SCENARIO_2_WON_RETURNING' ||
                      fraud.duplicateScenario === 'SCENARIO_2_LOST_RETURNING'
                    ) {
                      qualityBadge = {
                        label: UI_VOCABULARY.qualityFlags.returningCustomer,
                        className: 'bg-sky-50 border-sky-200 text-sky-800 hover:bg-sky-100',
                      };
                    } else if (
                      fraud.hasPriceProbeBehavior ||
                      lead.hasMissingSubjectContent ||
                      !lead.isPhoneNormalized
                    ) {
                      qualityBadge = {
                        label: UI_VOCABULARY.qualityFlags.needsReview,
                        className: 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100',
                      };
                    }

                    const compactSourceLabel = resolveChannelOnlyLabel(lead);
                    const milestoneStamp =
                      lead.pipelineStatus === 'quote_sent'
                        ? formatRealtimeStamp(lead.quoteSentAt || lead.statusChangedAt)
                        : lead.pipelineStatus === 'won' || lead.pipelineStatus === 'lost'
                          ? formatRealtimeStamp(lead.closedAt || lead.statusChangedAt)
                          : null;
                    const milestonePrefix =
                      lead.pipelineStatus === 'quote_sent'
                        ? 'Đã gửi BG:'
                        : lead.pipelineStatus === 'won'
                          ? 'Chốt lúc:'
                          : lead.pipelineStatus === 'lost'
                            ? 'Thất bại lúc:'
                            : null;
                    const receivedDateObj = new Date(lead.createdAt || lead.contactedAt);

                    return (
                      <tr
                        key={lead.id}
                        onClick={() => onOpenLeadDetail(lead.id)}
                        className="group cursor-pointer transition-all shadow-[0_1px_3px_rgba(15,23,42,0.07)] hover:shadow-md rounded-xl"
                      >
                        {/* Cột 1: Khách hàng / dự án + dấu hiệu Nghi trùng / Quay lại ngay tại tên khách & mã gọn */}
                        <th scope="row" className={`sticky start-0 z-[1] bg-white group-hover:bg-blue-50/50 border-y border-slate-200/90 rounded-l-xl py-4 px-3.5 align-middle font-normal ${STATUS_ROW_ACCENTS[lead.pipelineStatus].replace('border-l-2', 'border-l-4')}`}>
                          <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenLeadDetail(lead.id);
                              }}
                              className="font-semibold text-slate-900 group-hover:text-[#1E3A8A] hover:underline truncate text-left block focus-visible:outline-2 focus-visible:outline-[#1E3A8A]"
                            >
                              {primaryCustomerLabel}
                            </button>
                            {qualityBadge && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenInvestigative(lead);
                                }}
                                className={`inline-flex items-center whitespace-nowrap gap-1 shrink-0 min-h-5 px-2 py-0.5 rounded-full border text-[11px] font-semibold transition-colors ${qualityBadge.className}`}
                              >
                                <AlertTriangle aria-hidden="true" className="w-3 h-3 shrink-0" />
                                <span>{qualityBadge.label}</span>
                              </button>
                            )}
                          </div>
                          {secondaryProjectLine ? (
                            <div className="text-xs text-slate-600 truncate max-w-full leading-relaxed">
                              {secondaryProjectLine}
                            </div>
                          ) : lead.hasMissingSubjectContent ? (
                            <div className="text-[11px] text-amber-700 truncate max-w-full">
                              Thiếu tiêu đề nội dung biểu mẫu
                            </div>
                          ) : null}
                          <div
                            className="text-[11px] font-mono text-slate-500 truncate max-w-full"
                            title={`Mã hồ sơ đầy đủ: ${lead.leadCode}`}
                          >
                            {formatCompactLeadCode(lead.leadCode)}
                          </div>
                          </div>
                        </th>

                        {/* Cột 2: Liên hệ (chỉ hiển thị SĐT & người liên hệ — ẩn hoàn toàn nhãn kênh/nguồn bên dưới SĐT) */}
                        <td className="py-4 px-3 align-middle bg-white group-hover:bg-blue-50/50 border-y border-slate-200/90">
                          <div className="space-y-1">
                            <div className="font-mono font-bold text-[#1E3A8A] tabular-nums whitespace-nowrap">
                              {lead.phone}
                            </div>
                            {hasCompany && lead.contactName && (
                              <div className="text-xs text-slate-600 truncate max-w-full">
                                {lead.contactName}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Cột 3: Sản phẩm ("Chưa phân loại" thay câu dài lặp) */}
                        <td className="py-4 px-3 align-middle bg-white group-hover:bg-blue-50/50 border-y border-slate-200/90">
                          {primaryProduct ? (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="px-2.5 py-1 rounded-md bg-blue-50 text-[#1E3A8A] border border-blue-200/80 text-xs font-medium truncate max-w-full">
                                {primaryProduct.productName}
                              </span>
                              {extraProducts.length > 0 && (
                                <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                                  +{extraProducts.length}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">
                              {UI_VOCABULARY.fallbacks.unclassified}
                            </span>
                          )}
                        </td>

                        {/* Cột 4: Trạng thái / lịch theo dõi + thời gian hoàn thành realtime (chỉ đọc) */}
                        <td className="py-4 px-3 align-middle bg-white group-hover:bg-blue-50/50 border-y border-slate-200/90">
                          {(() => {
                            const kdNotes = kdNotesByLeadId.get(lead.id) || [];
                            return (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center whitespace-nowrap min-h-6 px-2.5 py-0.5 rounded-full border text-xs ${STATUS_BADGE_STYLES[lead.pipelineStatus]}`}
                                >
                                  {PIPELINE_STATUS_LABELS[lead.pipelineStatus]}
                                </span>
                                {kdNotes.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      (onOpenLeadPipeline ?? onOpenLeadDetail)(lead.id);
                                    }}
                                    title={kdNotes
                                      .slice(0, 3)
                                      .map(
                                        (n) =>
                                          `${n.dateShort}${n.timeShort ? ` ${n.timeShort}` : ''}${
                                            n.stage ? ` [${n.stage}]` : ''
                                          }: ${n.text}`,
                                      )
                                      .join('\n')}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 hover:bg-blue-100 border border-blue-200/80 text-[#1E3A8A] text-[11px] font-semibold transition"
                                  >
                                    <MessageSquare className="w-3 h-3 shrink-0" />
                                    <span>{kdNotes.length}</span>
                                  </button>
                                )}
                              </div>
                            );
                          })()}
                          {milestoneStamp && milestonePrefix && (
                            <div
                              className="inline-flex items-center gap-1 text-[11px] text-slate-600 font-medium mt-1.5 tabular-nums"
                              title="Thời gian hệ thống ghi nhận realtime — không thể chỉnh sửa"
                            >
                              <Clock aria-hidden="true" className="w-3 h-3 shrink-0 text-slate-400" />
                              <span>
                                {milestonePrefix} {milestoneStamp}
                              </span>
                            </div>
                          )}
                          {horizon.scheduledDate ? (
                            <div className="text-[11px] text-slate-500 mt-1">
                              Hẹn liên hệ: {horizon.scheduledDate}
                            </div>
                          ) : lead.isQuoteOverdue7Days ? (
                            <div className="text-[11px] text-amber-700 font-medium mt-1">
                              Báo giá quá 7 ngày chưa phản hồi
                            </div>
                          ) : null}
                        </td>

                        {/* Cột Lý do thất bại: hiện khi lọc trạng thái Thất bại */}
                        {showLostReasonCol && (
                          <td className="py-4 px-3 align-middle bg-white group-hover:bg-blue-50/50 border-y border-slate-200/90">
                            {lead.lostReason ? (
                              <span
                                className="text-xs font-medium text-rose-700 leading-snug line-clamp-2"
                                title={lead.lostReason}
                              >
                                {lead.lostReason}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400 italic">Chưa ghi nhận lý do</span>
                            )}
                          </td>
                        )}

                        {/* Cột 5: Sales phụ trách */}
                        <td className="py-4 px-3 align-middle bg-white group-hover:bg-blue-50/50 border-y border-slate-200/90">
                          <div className="text-xs font-semibold text-slate-900 truncate max-w-full">
                            {lead.assignedSalesName || 'Chưa phân bổ'}
                          </div>
                          <div className="mt-1">
                            {lead.receivedConfirmedAt ? (
                              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                                <CheckCircle2 aria-hidden="true" className="w-3 h-3 shrink-0" />
                                <span>{UI_VOCABULARY.acceptanceStatus.accepted}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 font-medium">
                                <Clock aria-hidden="true" className="w-3 h-3 shrink-0" />
                                <span>{UI_VOCABULARY.acceptanceStatus.pending}</span>
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Cột 6: Ngày nhận */}
                        <td className="py-4 px-2.5 align-middle whitespace-nowrap tabular-nums bg-white group-hover:bg-blue-50/50 border-y border-slate-200/90">
                          <div className="text-xs font-medium text-slate-800">
                            {receivedDateObj.toLocaleDateString('vi-VN')}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1">
                            {receivedDateObj.toLocaleTimeString('vi-VN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </td>

                        {/* Cột 7: Liên hệ nhanh */}
                        <td
                          className="py-4 px-3 align-middle text-right whitespace-nowrap bg-white group-hover:bg-blue-50/50 border-y border-r border-slate-200/90 rounded-r-xl"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {!lead.isAnonymized && cleanDigits.length >= 9 ? (
                            <div className="inline-flex items-center justify-end gap-1">
                              <a
                                href={`tel:${cleanDigits}`}
                                aria-label={`Gọi ${lead.phone}`}
                                className="min-h-8 px-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 border border-slate-200 text-xs font-medium inline-flex items-center gap-1 transition-colors"
                              >
                                <Phone aria-hidden="true" className="w-3 h-3" />
                                <span>Gọi</span>
                              </a>
                              <a
                                href={`https://zalo.me/${cleanDigits}`}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Mở Zalo ${lead.phone}`}
                                className="min-h-8 px-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#1E3A8A] border border-slate-200 text-xs font-medium inline-flex items-center transition-colors"
                              >
                                <span>Zalo</span>
                              </a>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Phân trang mặc định 20 dòng/trang */}
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                Hiển thị{' '}
                <strong className="text-slate-900 tabular-nums">
                  {displayedLeads.length === 0 ? 0 : (safePage - 1) * pageSize + 1}
                </strong>
                –
                <strong className="text-slate-900 tabular-nums">
                  {Math.min(safePage * pageSize, displayedLeads.length)}
                </strong>{' '}
                trong tổng số{' '}
                <strong className="text-[#1E3A8A] tabular-nums">{totalFilteredCount}</strong> Lead
              </span>

              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <span>Mỗi trang:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="min-h-7 px-2 rounded-lg border border-slate-200 bg-white text-slate-800 font-semibold"
                >
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </label>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="min-h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-semibold text-slate-700 disabled:opacity-40"
              >
                Trang trước
              </button>
              <span className="px-2.5 py-1 font-semibold text-slate-700 tabular-nums">
                Trang {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="min-h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-semibold text-slate-700 disabled:opacity-40"
              >
                Trang sau
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  /* UI-04: Standardized Kanban 5-Column View with Distinct Color Themes */
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 pb-3">
      {PIPELINE_STATUSES.map((statusKey) => {
        const colLeads = displayedLeads.filter((l) => l.pipelineStatus === statusKey);
        const theme = KANBAN_COLUMN_THEMES[statusKey];
        return (
          <div
            key={statusKey}
            className={`min-w-0 border rounded-2xl p-3 flex flex-col gap-2.5 min-h-[520px] ${theme.wrap}`}
          >
            <div
              className={`flex items-center justify-between px-3 py-2 rounded-xl ${theme.headerBg}`}
            >
              <span className="text-sm font-extrabold">
                {PIPELINE_STATUS_LABELS[statusKey]}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold shadow-2xs ${theme.badge}`}
              >
                {colLeads.length}
              </span>
            </div>

            <div className="space-y-2.5 flex-1 flex flex-col">
              {colLeads.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-400 border border-dashed border-slate-300/80 rounded-xl bg-white/60">
                  <FolderPlus className="w-8 h-8 text-slate-300 mb-1.5" />
                  <p className="text-sm font-semibold text-slate-500">Chưa có hồ sơ</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Không có Lead ở giai đoạn này
                  </p>
                </div>
              ) : (
                colLeads.map((lead) => {
                  const primaryProduct = lead.products[0];
                  const extraCount = Math.max(0, lead.products.length - 1);
                  const fraud =
                    fraudByLeadId.get(lead.id) ||
                    evaluateLeadFraudCriteria(lead, leads, priceCheckAlerts);
                  const isPriceShoppingReasonOnly =
                    fraud.hasPriceProbeBehavior &&
                    lead.spamStatus === 'PENDING_REVIEW' &&
                    (!lead.spamReason ||
                      lead.spamReason.toLowerCase().includes('khảo giá') ||
                      lead.spamReason.toLowerCase().includes('dò giá'));
                  const showSpamBadge = lead.spamStatus !== 'NONE' && !isPriceShoppingReasonOnly;

                  return (
                    <div
                      key={lead.id}
                      onClick={() => onSelectLeadDirect(lead.id)}
                      className={`cursor-pointer rounded-xl p-3.5 border shadow-2xs hover:shadow-md transition-all flex flex-col justify-between min-h-[172px] ${
                        showSpamBadge
                          ? 'bg-red-50/70 border-red-300 border-l-4 border-l-red-600 hover:border-red-500'
                          : `bg-white border-slate-200/90 ${STATUS_ROW_ACCENTS[lead.pipelineStatus]} hover:border-[#1E3A8A]`
                      }`}
                    >
                      {/* Card Region 1: Header (Code & Contact Channel) */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#1E3A8A]">
                            {lead.leadCode}
                          </span>
                          <span className="text-xs px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                            {CONTACT_CHANNEL_LABELS[lead.contactChannel]}
                          </span>
                        </div>

                        {/* Card Region 2: Primary Customer & Secondary Project */}
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 line-clamp-1">
                            {(lead.companyName || lead.contactName || lead.phone).replace(
                              /\s*\(nghi (dò|khảo) giá\)/i,
                              '',
                            )}
                          </h3>
                          <p className="text-xs text-slate-600 line-clamp-1 mt-0.5 min-h-[16px]">
                            {lead.projectName
                              ? `Dự án: ${lead.projectName}`
                              : formatLeadLocationLabel(lead)}
                          </p>
                        </div>

                        {/* Card Region 3: Product + Warnings */}
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          {fraud.isCustomerWonVIP && (
                            <span className="text-xs px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 font-extrabold inline-flex items-center gap-1 shadow-2xs">
                              <Crown className="w-3 h-3 fill-slate-950 text-slate-950" />
                              <span>VIP ĐÃ MUA</span>
                            </span>
                          )}
                          {primaryProduct && (
                            <span className="text-xs px-2 py-0.5 rounded-md bg-blue-50 text-[#1E3A8A] border border-blue-200/80 font-semibold truncate max-w-[190px]">
                              {primaryProduct.productName}
                            </span>
                          )}
                          {extraCount > 0 && (
                            <span className="text-xs px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold">
                              +{extraCount}
                            </span>
                          )}
                          {showSpamBadge && (
                            <span className="text-xs px-2 py-0.5 rounded-md bg-red-600 text-white font-semibold inline-flex items-center gap-1">
                              <Ban className="w-3 h-3" />
                              Spam
                            </span>
                          )}
                          {fraud.hasPriceProbeBehavior && (
                            <span className="text-xs px-2 py-0.5 rounded-md bg-orange-50 text-orange-800 border border-orange-200 font-semibold">
                              Nghi dò giá
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Card Region 4: Aligned Footer */}
                      <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="truncate font-semibold text-slate-700">
                          {lead.assignedSalesName || 'Chưa phân bổ'}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A]">
                          <span>Chi tiết</span>
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
});
