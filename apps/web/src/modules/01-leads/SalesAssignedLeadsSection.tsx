'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ClipboardCheck,
  ExternalLink,
  MapPin,
  Search,
} from 'lucide-react';
import { formatCompactLeadCode } from './leads-helpers';
import {
  STATUS_BADGE_MAP,
  formatVnDateTime,
  getHumanSalesCareNote,
  getInitials,
  type ProductGroupKey,
  type SalesLeadItem,
} from './sales-activity-helpers';

export type SlaHealthKey = 'quote_overdue' | 'pending_receive' | 'stagnant' | 'won' | 'lost' | 'ok';

export interface SlaHealthInfo {
  key: SlaHealthKey;
  label: string;
  cls: string;
  idleDays: number;
}

type AssignedFilterChip = 'all' | 'pending_receive' | 'urgent' | 'quoting' | 'won' | 'lost';
type SortOption = 'priority' | 'newest' | 'updated' | 'idle_desc';

interface SalesAssignedLeadsSectionProps {
  leads: SalesLeadItem[];
  slaHealthByLeadId: Map<number, SlaHealthInfo>;
  searchInput: string;
  onChangeSearchInput: (value: string) => void;
  restrictToSelf: boolean;
  onSelectSalesFilter: (salesId: string) => void;
  onOpenLeadDetail: (leadId: number) => void;
}

const PAGE_STEP = 15;

function normalizeProductGroupKey(val: string | null | undefined): ProductGroupKey {
  if (val === 'led_screen' || val === 'electronic_board') return val;
  return 'other';
}

function getSlaPriorityScore(lead: SalesLeadItem, sla?: SlaHealthInfo): number {
  let base = 20;
  if (sla?.key === 'quote_overdue') base = 100;
  else if (sla?.key === 'pending_receive') base = 90;
  else if (sla?.key === 'stagnant') base = 80;
  else if (lead.pipelineStatus === 'quoting' || lead.pipelineStatus === 'quote_sent') base = 40;
  else if (lead.pipelineStatus === 'new_lead') base = 30;
  else if (lead.pipelineStatus === 'won') base = 10;
  else if (lead.pipelineStatus === 'lost') base = 0;

  if (lead.needsManagerAttention && lead.pipelineStatus !== 'won' && lead.pipelineStatus !== 'lost') {
    base += 15;
  }
  return base;
}

function renderPipelineProgressBars(pipelineStatus: string) {
  const isLost = pipelineStatus === 'lost';
  const filledSteps =
    pipelineStatus === 'won'
      ? 4
      : pipelineStatus === 'quote_sent'
        ? 3
        : pipelineStatus === 'quoting'
          ? 2
          : 1;
  const activeColor =
    pipelineStatus === 'won'
      ? 'bg-emerald-500'
      : pipelineStatus === 'quote_sent'
        ? 'bg-indigo-500'
        : pipelineStatus === 'quoting'
          ? 'bg-amber-500'
          : 'bg-sky-500';

  return (
    <div className="flex items-center gap-1" aria-hidden="true">
      {[1, 2, 3, 4].map((step) => {
        let colorCls = 'bg-slate-200';
        if (isLost) {
          colorCls = step === 1 ? 'bg-rose-400' : 'bg-rose-100';
        } else if (step <= filledSteps) {
          colorCls = activeColor;
        }
        return <span key={step} className={`h-1.5 flex-1 rounded-full ${colorCls}`} />;
      })}
    </div>
  );
}

export function SalesAssignedLeadsSection({
  leads,
  slaHealthByLeadId,
  searchInput,
  onChangeSearchInput,
  restrictToSelf,
  onSelectSalesFilter,
  onOpenLeadDetail,
}: SalesAssignedLeadsSectionProps) {
  const [filterChip, setFilterChip] = useState<AssignedFilterChip>('all');
  const [productFilter, setProductFilter] = useState<'all' | ProductGroupKey>('all');
  const [sortBy, setSortBy] = useState<SortOption>('priority');
  const [pageLimit, setPageLimit] = useState<number>(PAGE_STEP);

  useEffect(() => {
    setPageLimit(PAGE_STEP);
  }, [filterChip, productFilter, sortBy, searchInput]);

  const chipCounts = useMemo(() => {
    let pendingReceive = 0;
    let urgent = 0;
    let quoting = 0;
    let won = 0;
    let lost = 0;
    for (const lead of leads) {
      const sla = slaHealthByLeadId.get(lead.id);
      if (sla?.key === 'pending_receive') pendingReceive += 1;
      if (
        sla?.key === 'quote_overdue' ||
        sla?.key === 'stagnant' ||
        (Boolean(lead.needsManagerAttention) &&
          lead.pipelineStatus !== 'won' &&
          lead.pipelineStatus !== 'lost')
      ) {
        urgent += 1;
      }
      if (lead.pipelineStatus === 'quoting' || lead.pipelineStatus === 'quote_sent') quoting += 1;
      if (lead.pipelineStatus === 'won') won += 1;
      if (lead.pipelineStatus === 'lost') lost += 1;
    }
    return {
      all: leads.length,
      pending_receive: pendingReceive,
      urgent,
      quoting,
      won,
      lost,
    };
  }, [leads, slaHealthByLeadId]);

  const filteredSortedLeads = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    const list = leads.filter((lead) => {
      const sla = slaHealthByLeadId.get(lead.id);
      if (filterChip === 'pending_receive' && sla?.key !== 'pending_receive') return false;
      if (filterChip === 'urgent') {
        const isUrgent =
          sla?.key === 'quote_overdue' ||
          sla?.key === 'stagnant' ||
          (Boolean(lead.needsManagerAttention) &&
            lead.pipelineStatus !== 'won' &&
            lead.pipelineStatus !== 'lost');
        if (!isUrgent) return false;
      }
      if (
        filterChip === 'quoting' &&
        lead.pipelineStatus !== 'quoting' &&
        lead.pipelineStatus !== 'quote_sent'
      ) {
        return false;
      }
      if (filterChip === 'won' && lead.pipelineStatus !== 'won') return false;
      if (filterChip === 'lost' && lead.pipelineStatus !== 'lost') return false;

      if (productFilter !== 'all' && normalizeProductGroupKey(lead.productGroup) !== productFilter) {
        return false;
      }

      if (q) {
        const haystack = [
          lead.leadCode,
          lead.customerLabel,
          lead.projectName,
          lead.productLabel,
          lead.areaLabel,
          lead.assignedSalesName,
          lead.sourceWebsite,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      const slaA = slaHealthByLeadId.get(a.id);
      const slaB = slaHealthByLeadId.get(b.id);
      if (sortBy === 'priority') {
        const scoreDiff = getSlaPriorityScore(b, slaB) - getSlaPriorityScore(a, slaA);
        if (scoreDiff !== 0) return scoreDiff;
        const idleDiff = (slaB?.idleDays ?? 0) - (slaA?.idleDays ?? 0);
        if (idleDiff !== 0) return idleDiff;
      } else if (sortBy === 'idle_desc') {
        const idleDiff = (slaB?.idleDays ?? 0) - (slaA?.idleDays ?? 0);
        if (idleDiff !== 0) return idleDiff;
      } else if (sortBy === 'updated') {
        const updDiff = new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        if (updDiff !== 0) return updDiff;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return sorted;
  }, [leads, slaHealthByLeadId, filterChip, productFilter, searchInput, sortBy]);

  const visibleLeads = useMemo(
    () => filteredSortedLeads.slice(0, pageLimit),
    [filteredSortedLeads, pageLimit],
  );
  const remainingCount = Math.max(0, filteredSortedLeads.length - visibleLeads.length);

  return (
    <section
      data-testid="sales-assigned-leads-section"
      aria-label="Hồ sơ Sales phụ trách"
      className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-3.5 space-y-3"
    >
      {/* HÀNG 1: TIÊU ĐỀ & BỘ LỌC TRẠNG THÁI SLA */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-[#EEF2FF] text-[#1E3A8A] grid place-items-center shrink-0">
            <ClipboardCheck className="w-4 h-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                Hồ sơ Sales phụ trách ({filteredSortedLeads.length})
              </h2>
              {filteredSortedLeads.length !== leads.length && (
                <span className="text-[11px] text-slate-500 tabular-nums">
                  / {leads.length} hồ sơ trong kỳ
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Kiểm tra tiến trình 4 bước, nhịp chăm sóc SLA và lịch sử tương tác của từng hồ sơ (chế độ chỉ xem).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'all', label: `Tất cả (${chipCounts.all})` },
              { key: 'pending_receive', label: `Chờ tiếp nhận (${chipCounts.pending_receive})` },
              { key: 'urgent', label: `Cần đôn đốc (${chipCounts.urgent})` },
              { key: 'quoting', label: `Đang báo giá (${chipCounts.quoting})` },
              { key: 'won', label: `Đã chốt (${chipCounts.won})` },
              { key: 'lost', label: `Thất bại (${chipCounts.lost})` },
            ] as const
          ).map((chip) => (
            <button
              key={chip.key}
              type="button"
              data-testid={`assigned-filter-${chip.key}`}
              onClick={() => setFilterChip(chip.key)}
              className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold transition tabular-nums ${
                filterChip === chip.key
                  ? 'bg-[#0F275C] text-white border-[#0F275C] shadow-2xs'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* HÀNG 2: TÌM KIẾM + LỌC NHÓM SP + SẮP XẾP */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => onChangeSearchInput(e.target.value)}
            placeholder="Tìm mã Lead, khách, dự án, SP, Sales..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1E3A8A] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Lọc theo nhóm sản phẩm"
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value as 'all' | ProductGroupKey)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#1E3A8A] focus:bg-white focus:outline-none"
          >
            <option value="all">Tất cả nhóm SP</option>
            <option value="led_screen">Màn hình LED</option>
            <option value="electronic_board">Bảng điện tử</option>
            <option value="other">Nhóm khác / Chưa phân loại</option>
          </select>

          <select
            aria-label="Sắp xếp danh sách hồ sơ"
            data-testid="assigned-sort-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-[#1E3A8A] focus:bg-white focus:outline-none"
          >
            <option value="priority">Ưu tiên SLA cần kiểm tra trước</option>
            <option value="newest">Mới tiếp nhận gần đây</option>
            <option value="updated">Mới cập nhật gần đây</option>
            <option value="idle_desc">Im ắng lâu nhất trước</option>
          </select>
        </div>
      </div>

      {/* TRẠNG THÁI RỖNG */}
      {visibleLeads.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
          Không có hồ sơ Sales nào khớp bộ lọc hiện tại.
        </div>
      ) : (
        <>
          {/* DESKTOP TABLE (hidden on <768px) */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] text-slate-500 uppercase tracking-wider border-b border-slate-200 bg-slate-50">
                <tr>
                  <th className="py-2.5 pl-3.5 pr-3 font-semibold">Khách hàng &amp; Dự án</th>
                  <th className="py-2.5 px-3 font-semibold">Sales &amp; Sức khỏe SLA</th>
                  <th className="py-2.5 px-3 font-semibold">Tiến trình 4 bước</th>
                  <th className="py-2.5 px-3 font-semibold">Ghi chú chăm sóc mới nhất</th>
                  <th className="py-2.5 pl-3 pr-3.5 font-semibold text-right">Kiểm tra</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {visibleLeads.map((lead) => {
                  const sla = slaHealthByLeadId.get(lead.id);
                  const needsUrgentSla =
                    sla?.key === 'pending_receive' ||
                    sla?.key === 'quote_overdue' ||
                    sla?.key === 'stagnant';
                  const badgeLabel =
                    needsUrgentSla && sla ? sla.label : sla?.label || lead.pipelineStatusLabel;
                  const badgeCls =
                    sla?.cls ||
                    STATUS_BADGE_MAP[lead.pipelineStatus] ||
                    'bg-slate-100 text-slate-700 border-slate-200';
                  const humanNote = getHumanSalesCareNote(
                    lead.lastActivityNote,
                    lead.lastActivityType,
                  );

                  return (
                    <tr
                      key={lead.id}
                      data-testid={`assigned-lead-row-${lead.id}`}
                      className="hover:bg-slate-50/75 transition align-middle"
                    >
                      {/* CỘT 1: KHÁCH HÀNG & DỰ ÁN */}
                      <td className="py-2.5 pl-3.5 pr-3 max-w-[300px]">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => onOpenLeadDetail(lead.id)}
                            className="font-mono text-[11px] font-bold text-[#1E3A8A] hover:underline shrink-0"
                            title={lead.leadCode}
                          >
                            {formatCompactLeadCode(lead.leadCode)}
                          </button>
                          <span
                            data-full-text={lead.customerLabel}
                            className="font-bold text-slate-900 truncate max-w-[190px]"
                          >
                            {lead.customerLabel}
                          </span>
                          {lead.needsManagerAttention &&
                            lead.pipelineStatus !== 'won' &&
                            lead.pipelineStatus !== 'lost' && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                                Cần QL hỗ trợ
                              </span>
                            )}
                          {Boolean(lead.reopenCount && lead.reopenCount > 0) && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold">
                              Mở lại ×{lead.reopenCount}
                            </span>
                          )}
                          {lead.isSuspectedPriceCheck && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                              Nghi dò giá
                            </span>
                          )}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          {lead.projectName && (
                            <span
                              data-full-text={lead.projectName}
                              className="truncate max-w-[160px] text-slate-700 font-medium"
                            >
                              {lead.projectName}
                            </span>
                          )}
                          {lead.productLabel && lead.productLabel !== 'Chưa chọn SP' && (
                            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold max-w-[130px] truncate">
                              {lead.productLabel}
                            </span>
                          )}
                          {lead.areaLabel && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[95px]">{lead.areaLabel}</span>
                            </span>
                          )}
                          {lead.sourceWebsite && (
                            <span className="text-[10px] text-slate-400">{lead.sourceWebsite}</span>
                          )}
                        </div>
                      </td>

                      {/* CỘT 2: SALES & SỨC KHỎE SLA */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="w-5 h-5 rounded-full bg-[#1E3A8A]/10 text-[#1E3A8A] text-[9px] font-extrabold grid place-items-center shrink-0">
                            {getInitials(lead.assignedSalesName)}
                          </span>
                          {lead.assignedSalesId && !restrictToSelf ? (
                            <button
                              type="button"
                              onClick={() => onSelectSalesFilter(String(lead.assignedSalesId))}
                              className="font-semibold text-slate-800 hover:text-[#1E3A8A] hover:underline truncate max-w-[135px]"
                              title="Lọc toàn bộ trang theo nhân viên này"
                            >
                              {lead.assignedSalesName}
                            </button>
                          ) : (
                            <span className="font-semibold text-slate-800 truncate max-w-[135px]">
                              {lead.assignedSalesName}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${badgeCls}`}
                          >
                            {badgeLabel}
                          </span>
                          <span
                            className={`text-[10px] tabular-nums ${
                              (lead.activityCount ?? 0) === 0 &&
                              lead.pipelineStatus !== 'won' &&
                              lead.pipelineStatus !== 'lost'
                                ? 'text-amber-700 font-semibold'
                                : 'text-slate-400'
                            }`}
                          >
                            {lead.activityCount ?? 0} tương tác
                          </span>
                        </div>
                      </td>

                      {/* CỘT 3: TIẾN TRÌNH 4 BƯỚC (CHỈ XEM) */}
                      <td className="py-2.5 px-3 min-w-[175px]">
                        <div className="space-y-1.5 max-w-[190px]">
                          {renderPipelineProgressBars(lead.pipelineStatus)}
                          <div>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                                STATUS_BADGE_MAP[lead.pipelineStatus] ||
                                'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {lead.pipelineStatusLabel}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 tabular-nums truncate">
                            Nhận {formatVnDateTime(lead.createdAt)}
                            {lead.firstQuoteSentAt ? ` · BG ${formatVnDateTime(lead.firstQuoteSentAt)}` : ''}
                          </div>
                        </div>
                      </td>

                      {/* CỘT 4: GHI CHÚ CHĂM SÓC MỚI NHẤT */}
                      <td className="py-2.5 px-3 max-w-[270px]">
                        {humanNote ? (
                          <div className="space-y-0.5">
                            <p data-full-text={humanNote} className="text-slate-700 font-medium truncate">
                              {humanNote}
                            </p>
                            <span className="block text-[10px] text-slate-400 tabular-nums truncate">
                              {lead.lastActivityLabel ? `${lead.lastActivityLabel} · ` : ''}
                              {formatVnDateTime(lead.lastActivityAt)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">
                            Chưa có tương tác Sales
                          </span>
                        )}
                      </td>

                      {/* CỘT 5: KIỂM TRA (CHỈ XEM) */}
                      <td className="py-2.5 pl-3 pr-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            data-testid={`assigned-inspect-lead-${lead.id}`}
                            onClick={() => onOpenLeadDetail(lead.id)}
                            className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 text-[11px] font-semibold text-[#1E3A8A] inline-flex items-center gap-1"
                          >
                            <span>Soi nhanh</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>

                          <Link
                            href={`/leads?highlight=${lead.id}`}
                            title="Mở hồ sơ bên Quản lí khách"
                            aria-label={`Mở ${lead.leadCode} bên Quản lí khách`}
                            className="h-7 w-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600 grid place-items-center"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* MOBILE CARD LIST (<768px — responsive 390px không tràn ngang) */}
          <div className="md:hidden space-y-2.5">
            {visibleLeads.map((lead) => {
              const sla = slaHealthByLeadId.get(lead.id);
              const badgeCls =
                sla?.cls ||
                STATUS_BADGE_MAP[lead.pipelineStatus] ||
                'bg-slate-100 text-slate-700 border-slate-200';
              const humanNote = getHumanSalesCareNote(lead.lastActivityNote, lead.lastActivityType);

              return (
                <article
                  key={`m-${lead.id}`}
                  className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-3 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onOpenLeadDetail(lead.id)}
                          className="font-mono text-[11px] font-bold text-[#1E3A8A] underline"
                        >
                          {formatCompactLeadCode(lead.leadCode)}
                        </button>
                        <span className="font-bold text-slate-900 break-words">
                          {lead.customerLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {lead.assignedSalesName}
                        {lead.productLabel && lead.productLabel !== 'Chưa chọn SP'
                          ? ` · ${lead.productLabel}`
                          : ''}
                        {lead.areaLabel ? ` · ${lead.areaLabel}` : ''}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${badgeCls}`}
                    >
                      {sla?.label || lead.pipelineStatusLabel}
                    </span>
                  </div>

                  <div className="space-y-1">
                    {renderPipelineProgressBars(lead.pipelineStatus)}
                    <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                      <span>{lead.pipelineStatusLabel}</span>
                      <span className="tabular-nums">{lead.activityCount ?? 0} tương tác</span>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-600 line-clamp-2">
                    {humanNote || 'Chưa có ghi chú chăm sóc Sales.'}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenLeadDetail(lead.id)}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#1E3A8A] inline-flex items-center gap-1"
                    >
                      <span>Soi nhanh</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                    <Link
                      href={`/leads?highlight=${lead.id}`}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
                    >
                      <span>Quản lí khách</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>

          {/* PHÂN TRANG TẠI CHỖ (15 dòng/lần) */}
          {(remainingCount > 0 || pageLimit > PAGE_STEP) && (
            <div className="flex items-center justify-center gap-2 pt-1">
              {remainingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setPageLimit((prev) => prev + PAGE_STEP)}
                  className="px-4 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition tabular-nums"
                >
                  Xem thêm {Math.min(PAGE_STEP, remainingCount)} hồ sơ (còn {remainingCount})
                </button>
              )}
              {pageLimit > PAGE_STEP && (
                <button
                  type="button"
                  onClick={() => setPageLimit(PAGE_STEP)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-500 transition"
                >
                  Thu gọn
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
