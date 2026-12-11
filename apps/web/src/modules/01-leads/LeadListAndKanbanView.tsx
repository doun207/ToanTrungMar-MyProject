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
  Filter,
  MessageSquare,
  Phone,
  RotateCcw,
} from 'lucide-react';
import {
  PIPELINE_STATUS_LABELS,
  UI_VOCABULARY,
  formatLeadLocationLabel,
  type LeadItemDto,
  type PriceCheckAlertDto,
  type ProductCatalogDto,
  type SalesAssigneeOptionDto,
} from '@toantrung/contracts';
import type { StandardDatePreset } from '@/components/common/StandardDateRangeDropdown';
import {
  STATUS_BADGE_STYLES,
  STATUS_ROW_ACCENTS,
  evaluateLeadFraudCriteria,
  formatCompactLeadCode,
  getB2bFollowUpHorizon,
  type FraudEvaluationResult,
} from './leads-helpers';
import {
  type ExcelColKey,
  extractKdStageNotes,
  formatRealtimeStamp,
  formatYmdToVi,
  resolveChannelOnlyLabel,
  toVnYmd,
} from './lead-list-helpers';
import { LeadPreviewTableView } from './LeadPreviewTableView';
import { LeadKanbanBoardView } from './LeadKanbanBoardView';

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
      <LeadPreviewTableView
        leads={leads}
        displayedLeads={displayedLeads}
        sortedDisplayedLeads={sortedDisplayedLeads}
        activePaginatedLeads={activePaginatedLeads}
        priceCheckAlerts={priceCheckAlerts}
        fraudByLeadId={fraudByLeadId}
        showLostReasonCol={showLostReasonCol}
        dateSortDir={dateSortDir}
        setDateSortDir={setDateSortDir}
        safePage={safePage}
        pageSize={pageSize}
        totalPages={totalPages}
        totalFilteredCount={totalFilteredCount}
        setCurrentPage={setCurrentPage}
        onOpenLeadDetail={onOpenLeadDetail}
      />
    );
  }

  if (mode === 'table') {
    return (
      <>
        {/* Mobile / Tablet Card-View Alternative (< 1024px) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 lg:hidden">
          {activePaginatedLeads.length === 0 ? (
            <div className="md:col-span-2 rounded-2xl border border-slate-200 bg-white py-10 px-4 text-center text-sm text-slate-500">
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
                      <h3
                        data-full-text={(lead.companyName || lead.contactName || 'Khách hàng mới').replace(
                          /\s*\(nghi (dò|khảo) giá\)/i,
                          '',
                        )}
                        className="font-semibold text-slate-900 text-sm truncate"
                      >
                        {(lead.companyName || lead.contactName || 'Khách hàng mới').replace(
                          /\s*\(nghi (dò|khảo) giá\)/i,
                          '',
                        )}
                      </h3>
                      <p
                        data-full-text={lead.projectName ? lead.projectName : 'Chưa cập nhật tên dự án'}
                        className="text-[13px] text-slate-600 truncate mt-0.5"
                      >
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
        <div className="hidden lg:block bg-slate-100/80 border border-slate-200/90 rounded-2xl p-2.5 overflow-visible shadow-2xs">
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
                    className={`py-3 px-3.5 ${showLostReasonCol ? 'w-[19%]' : 'w-[22%]'} bg-white/95 border-y border-l border-slate-200 rounded-l-xl`}
                  >
                    Khách hàng / dự án
                  </th>
                  <th
                    scope="col"
                    className={`py-3 px-2.5 ${showLostReasonCol ? 'w-[12%]' : 'w-[13%]'} bg-white/95 border-y border-slate-200`}
                  >
                    <span>Liên hệ &amp; nguồn</span>
                  </th>
                  <th
                    scope="col"
                    className={`py-3 px-2.5 ${showLostReasonCol ? 'w-[17%]' : 'w-[19%]'} bg-white/95 border-y border-slate-200 relative`}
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
                    className={`py-3 px-2.5 ${showLostReasonCol ? 'w-[14%]' : 'w-[16%]'} bg-white/95 border-y border-slate-200`}
                  >
                    <span>Trạng thái / lịch theo dõi</span>
                  </th>
                  {showLostReasonCol && (
                    <th scope="col" className="py-3 px-2.5 w-[13%] bg-white/95 border-y border-slate-200">
                      <span>Lý do thất bại</span>
                    </th>
                  )}
                  <th
                    scope="col"
                    className={`py-3 px-2.5 ${showLostReasonCol ? 'w-[12%]' : 'w-[14%]'} bg-white/95 border-y border-slate-200 relative`}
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
                      onClick={() => {
                        setOpenCol(null);
                        setDateSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
                        setCurrentPage(1);
                      }}
                      aria-label="Sắp xếp Ngày nhận"
                      title={
                        dateSortDir === 'desc'
                          ? 'Đang sắp xếp Mới → Cũ (bấm để đảo sang Cũ → Mới)'
                          : 'Đang sắp xếp Cũ → Mới (bấm để đảo sang Mới → Cũ)'
                      }
                      className="group inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 -mx-1.5 text-left font-semibold text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 transition"
                    >
                      <span>Ngày nhận</span>
                      {dateSortDir === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                      )}
                    </button>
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
                        className="group cursor-pointer transition-colors rounded-xl"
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
                              data-full-text={primaryCustomerLabel}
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
                            <div
                              data-full-text={secondaryProjectLine}
                              className="text-xs text-slate-600 truncate max-w-full leading-relaxed"
                            >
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
                              <div
                                data-full-text={lead.contactName}
                                className="text-xs text-slate-600 truncate max-w-full"
                              >
                                {lead.contactName}
                              </div>
                            )}
                          </div>
                        </td>

                        {/* Cột 3: Sản phẩm + Chủng loại con + Hãng nằm trực tiếp bên dưới */}
                        <td className="py-4 px-3 align-middle bg-white group-hover:bg-blue-50/50 border-y border-slate-200/90">
                          {(() => {
                            const note = lead.customProductNote || '';
                            const extractedTags = Array.from(
                              note.matchAll(/\[Dịch vụ khác:\s*([^\]]+)\]/gi),
                              (m) => m[1].trim(),
                            );
                            const pitchTags = extractedTags.filter(
                              (t) => !/^Hãng LED:/i.test(t) && /\bP\d+(?:\.\d+)?\b/i.test(t),
                            );
                            const brandTags = Array.from(
                              note.matchAll(/\[Dịch vụ khác:\s*Hãng LED:\s*([^\]]+)\]/gi),
                              (m) => m[1].trim(),
                            ).filter(Boolean);

                            if (!primaryProduct && pitchTags.length === 0 && brandTags.length === 0) {
                              return (
                                <span className="text-xs text-slate-400">
                                  {UI_VOCABULARY.fallbacks.unclassified}
                                </span>
                              );
                            }

                            const displayProductLabel =
                              pitchTags.length > 0
                                ? pitchTags[0]
                                : primaryProduct?.productName || UI_VOCABULARY.fallbacks.unclassified;
                            const extraCount =
                              Math.max(0, pitchTags.length - 1) + extraProducts.length;

                            return (
                              <div className="flex flex-col items-start gap-1">
                                {(primaryProduct || pitchTags.length > 0) && (
                                  <div className="flex items-center gap-1.5 flex-wrap max-w-full">
                                    <span
                                      data-full-text={displayProductLabel}
                                      className="px-2.5 py-0.5 rounded-md bg-blue-50 text-[#1E3A8A] border border-blue-200/80 text-xs font-semibold truncate max-w-full"
                                    >
                                      {displayProductLabel}
                                    </span>
                                    {extraCount > 0 && (
                                      <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                                        +{extraCount}
                                      </span>
                                    )}
                                  </div>
                                )}
                                {brandTags.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1">
                                    {brandTags.map((b) => (
                                      <span
                                        key={b}
                                        className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold whitespace-nowrap"
                                      >
                                        {b}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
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
                          <div
                            data-full-text={lead.assignedSalesName || 'Chưa phân bổ'}
                            className="text-xs font-semibold text-slate-900 truncate max-w-full"
                          >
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
    <LeadKanbanBoardView
      leads={leads}
      displayedLeads={displayedLeads}
      priceCheckAlerts={priceCheckAlerts}
      fraudByLeadId={fraudByLeadId}
      onSelectLeadDirect={onSelectLeadDirect}
    />
  );
});
