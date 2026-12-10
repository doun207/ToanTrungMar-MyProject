'use client';

import React, { useMemo } from 'react';
import { ArrowDown, ArrowUp, Clock } from 'lucide-react';
import {
  PIPELINE_STATUS_LABELS,
  formatLeadLocationLabel,
  type LeadItemDto,
  type PriceCheckAlertDto,
} from '@toantrung/contracts';
import {
  ActiveColumnFiltersBar,
  ColumnFilterHeader,
  useTableColumnFilters,
} from '@/components/common/TableColumnFilter';
import {
  evaluateLeadFraudCriteria,
  formatCompactLeadCode,
  type FraudEvaluationResult,
} from './leads-helpers';
import { formatRealtimeStamp, resolveChannelOnlyLabel } from './lead-list-helpers';

export interface LeadPreviewTableViewProps {
  leads: LeadItemDto[];
  displayedLeads: LeadItemDto[];
  sortedDisplayedLeads: LeadItemDto[];
  activePaginatedLeads: LeadItemDto[];
  priceCheckAlerts: PriceCheckAlertDto[];
  fraudByLeadId: Map<number, FraudEvaluationResult>;
  showLostReasonCol: boolean;
  dateSortDir: 'desc' | 'asc';
  setDateSortDir: React.Dispatch<React.SetStateAction<'desc' | 'asc'>>;
  safePage: number;
  pageSize: number;
  totalPages: number;
  totalFilteredCount: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  onOpenLeadDetail: (leadId: number) => void;
}

export const LeadPreviewTableView = React.memo(function LeadPreviewTableView({
  leads,
  displayedLeads,
  sortedDisplayedLeads,
  activePaginatedLeads,
  priceCheckAlerts,
  fraudByLeadId,
  showLostReasonCol,
  dateSortDir,
  setDateSortDir,
  safePage,
  pageSize,
  totalPages,
  totalFilteredCount,
  setCurrentPage,
  onOpenLeadDetail,
}: LeadPreviewTableViewProps) {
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
                        {primaryProduct
                          ? `${primaryProduct.productName}${extraProductsCount > 0 ? ` +${extraProductsCount}` : ''}`
                          : 'Chưa phân loại SP'}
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
});
