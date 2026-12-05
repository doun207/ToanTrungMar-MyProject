'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Clock, Search } from 'lucide-react';
import type { M04ResultsReportDto } from '@toantrung/contracts';
import {
  ActiveColumnFiltersBar,
  ColumnFilterHeader,
  useTableColumnFilters,
} from '@/components/common/TableColumnFilter';

export interface ReportsSalesPipelineSectionProps {
  data: M04ResultsReportDto;
  sortedSales: M04ResultsReportDto['tables']['bySales'];
  salesSortCol: string;
  salesSortDir: 'asc' | 'desc';
  getAriaSort: (
    col: string,
    activeCol: string,
    dir: 'asc' | 'desc',
  ) => 'ascending' | 'descending' | 'none';
  handleSalesSortClick: (col: string) => void;
  renderSortIcon: (col: string, activeCol: string, dir: 'asc' | 'desc') => React.ReactNode;
  buildLeadsDrilldownHref: (extra: Record<string, string | undefined>) => string;
  pendingPage: number;
  totalPendingPages: number;
  onPrevPendingPage: () => void;
  onNextPendingPage: () => void;
}

export function ReportsSalesPipelineSection({
  data,
  sortedSales,
  salesSortCol,
  salesSortDir,
  getAriaSort,
  handleSalesSortClick,
  renderSortIcon,
  buildLeadsDrilldownHref,
  pendingPage,
  totalPendingPages,
  onPrevPendingPage,
  onNextPendingPage,
}: ReportsSalesPipelineSectionProps) {
  const [salesQuery, setSalesQuery] = useState('');
  const [pendingQuery, setPendingQuery] = useState('');

  const filteredSalesBase = useMemo(() => {
    const q = salesQuery.trim().toLowerCase();
    if (!q) return sortedSales;
    return sortedSales.filter(
      (s) =>
        s.salesName.toLowerCase().includes(q) ||
        (s.roleLabel || '').toLowerCase().includes(q),
    );
  }, [sortedSales, salesQuery]);

  const salesColFilter = useTableColumnFilters(filteredSalesBase, {
    assignedSalesName: (s) => s.salesName,
  });
  const filteredSales = salesColFilter.filteredRows;

  const pendingLeadRows = data.tables.pendingActionLeads.rows;
  const filteredPendingBase = useMemo(() => {
    const q = pendingQuery.trim().toLowerCase();
    if (!q) return pendingLeadRows;
    return pendingLeadRows.filter((p) =>
      [p.leadCode, p.customerLabel, p.assignedSalesName, p.website]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [pendingLeadRows, pendingQuery]);

  const pendingColFilter = useTableColumnFilters(filteredPendingBase, {
    leadCode: (p) => p.leadCode,
    customerLabel: (p) => p.customerLabel,
    assignedSalesName: (p) => p.assignedSalesName,
    website: (p) => p.website,
  });
  const filteredPendingRows = pendingColFilter.filteredRows;

  return (
    <div className="space-y-4">
      {data.periodActivity && (
        <section className="rounded-[16px] border border-slate-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#0F172A]">Hoạt động xử lý trong kỳ</h2>
            <span className="text-xs text-slate-500">{data.periodActivity.definitionNote}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[11px] font-medium text-slate-500">Tiếp nhận</div>
              <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                {data.periodActivity.receivedInPeriodCount}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[11px] font-medium text-slate-500">Gửi báo giá</div>
              <div className="mt-1 text-lg font-bold text-indigo-700 tabular-nums">
                {data.periodActivity.quotedInPeriodCount}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[11px] font-medium text-slate-500">Chốt đơn</div>
              <div className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">
                {data.periodActivity.wonInPeriodCount}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[11px] font-medium text-slate-500">Đóng / Trượt</div>
              <div className="mt-1 text-lg font-bold text-slate-700 tabular-nums">
                {data.periodActivity.lostInPeriodCount}
              </div>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
              <div className="text-[11px] font-medium text-amber-800">Từ kỳ trước chuyển sang</div>
              <div className="mt-1 text-lg font-bold text-amber-900 tabular-nums">
                {data.periodActivity.fromPriorCohortCount}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Bảng hiệu suất Sales */}
      <section className="rounded-[16px] border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
          <h2 className="text-sm font-bold text-[#0F172A]">Hiệu suất theo nhân sự Kinh doanh</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={salesQuery}
                onChange={(e) => setSalesQuery(e.target.value)}
                placeholder="Tìm nhân sự Sales..."
                className="h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 w-44 sm:w-52 focus:outline-none focus:border-blue-400"
              />
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {filteredSales.length} nhân sự / nhóm
            </span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left tabular-nums">
            <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5">
                  <ColumnFilterHeader
                    colKey="assignedSalesName"
                    label="Sales phụ trách"
                    filters={salesColFilter.filters}
                    options={salesColFilter.getUniqueOptions('assignedSalesName')}
                    onChangeFilter={salesColFilter.setColumnFilter}
                  />
                </th>
                <th
                  className="px-3 py-2.5 text-right"
                  aria-sort={getAriaSort('leadCount', salesSortCol, salesSortDir)}
                >
                  <button
                    type="button"
                    onClick={() => handleSalesSortClick('leadCount')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    <span>Tiếp nhận</span>
                    {renderSortIcon('leadCount', salesSortCol, salesSortDir)}
                  </button>
                </th>
                <th
                  className="px-3 py-2.5 text-right"
                  aria-sort={getAriaSort('validCount', salesSortCol, salesSortDir)}
                >
                  <button
                    type="button"
                    onClick={() => handleSalesSortClick('validCount')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    <span>Hợp lệ</span>
                    {renderSortIcon('validCount', salesSortCol, salesSortDir)}
                  </button>
                </th>
                <th
                  className="px-3 py-2.5 text-right"
                  aria-sort={getAriaSort('quotedCount', salesSortCol, salesSortDir)}
                >
                  <button
                    type="button"
                    onClick={() => handleSalesSortClick('quotedCount')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    <span>Đã báo giá</span>
                    {renderSortIcon('quotedCount', salesSortCol, salesSortDir)}
                  </button>
                </th>
                <th
                  className="px-3 py-2.5 text-right"
                  aria-sort={getAriaSort('waitingCount', salesSortCol, salesSortDir)}
                >
                  <button
                    type="button"
                    onClick={() => handleSalesSortClick('waitingCount')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    <span>Chờ phản hồi</span>
                    {renderSortIcon('waitingCount', salesSortCol, salesSortDir)}
                  </button>
                </th>
                <th
                  className="px-3 py-2.5 text-right"
                  aria-sort={getAriaSort('overdueCount', salesSortCol, salesSortDir)}
                >
                  <button
                    type="button"
                    onClick={() => handleSalesSortClick('overdueCount')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    <span>Quá hạn &gt;7n</span>
                    {renderSortIcon('overdueCount', salesSortCol, salesSortDir)}
                  </button>
                </th>
                <th
                  className="px-3 py-2.5 text-right"
                  aria-sort={getAriaSort('wonCount', salesSortCol, salesSortDir)}
                >
                  <button
                    type="button"
                    onClick={() => handleSalesSortClick('wonCount')}
                    className="inline-flex items-center gap-1 hover:text-slate-900"
                  >
                    <span>Chốt / Tỷ lệ</span>
                    {renderSortIcon('wonCount', salesSortCol, salesSortDir)}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSales.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    {sortedSales.length === 0
                      ? 'Chưa có dữ liệu nhân sự trong kỳ chọn.'
                      : 'Không tìm thấy nhân sự phù hợp từ khóa lọc.'}
                  </td>
                </tr>
              ) : (
                filteredSales.map((s) => {
                  const rate =
                    s.validCount > 0 ? `${((s.wonCount / s.validCount) * 100).toFixed(1)}%` : '—';
                  return (
                    <tr key={s.salesId} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-medium text-slate-800">
                        {s.salesName}
                        {s.roleLabel ? (
                          <span className="text-slate-400 ml-1">({s.roleLabel})</span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 text-right">{s.leadCount}</td>
                      <td className="px-3 py-2.5 text-right font-semibold text-indigo-700">
                        {s.validCount}
                      </td>
                      <td className="px-3 py-2.5 text-right">{s.quotedCount}</td>
                      <td className="px-3 py-2.5 text-right">{s.waitingCount}</td>
                      <td className="px-3 py-2.5 text-right text-amber-700 font-semibold">
                        {s.overdueCount}
                      </td>
                      <td className="px-4 py-2.5 text-right text-emerald-700 font-semibold">
                        {s.wonCount} <span className="text-slate-500 font-normal">({rate})</span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bảng hồ sơ báo giá chờ phản hồi */}
      <section className="rounded-[16px] border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold text-[#0F172A]">
              Hồ sơ đã gửi báo giá chờ phản hồi ({data.tables.pendingActionLeads.totalRows})
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={pendingQuery}
                onChange={(e) => setPendingQuery(e.target.value)}
                placeholder="Tìm mã Lead, khách, Sales, web..."
                className="h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 w-48 sm:w-56 focus:outline-none focus:border-blue-400"
              />
            </div>
            <Link
              href={buildLeadsDrilldownHref({ status: 'quote_sent' })}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Xem trên trang Lead →
            </Link>
          </div>
        </div>
        <div className="overflow-x-auto">
          <ActiveColumnFiltersBar
            filters={pendingColFilter.filters}
            labels={{
              leadCode: 'Mã Lead',
              customerLabel: 'Khách hàng / Dự án',
              assignedSalesName: 'Sales',
              website: 'Website',
            }}
            onClearOne={(k) => pendingColFilter.setColumnFilter(k, null)}
            onClearAll={pendingColFilter.clearAllFilters}
          />
          <table className="w-full text-xs text-left tabular-nums">
            <thead className="bg-slate-50 text-slate-600 uppercase border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5">
                  <ColumnFilterHeader
                    colKey="leadCode"
                    label="Mã Lead"
                    filters={pendingColFilter.filters}
                    options={pendingColFilter.getUniqueOptions('leadCode')}
                    onChangeFilter={pendingColFilter.setColumnFilter}
                  />
                </th>
                <th className="px-3 py-2.5">
                  <ColumnFilterHeader
                    colKey="customerLabel"
                    label="Khách hàng / Dự án"
                    filters={pendingColFilter.filters}
                    options={pendingColFilter.getUniqueOptions('customerLabel')}
                    onChangeFilter={pendingColFilter.setColumnFilter}
                  />
                </th>
                <th className="px-3 py-2.5">
                  <ColumnFilterHeader
                    colKey="assignedSalesName"
                    label="Sales"
                    filters={pendingColFilter.filters}
                    options={pendingColFilter.getUniqueOptions('assignedSalesName')}
                    onChangeFilter={pendingColFilter.setColumnFilter}
                  />
                </th>
                <th className="px-3 py-2.5">
                  <ColumnFilterHeader
                    colKey="website"
                    label="Website"
                    filters={pendingColFilter.filters}
                    options={pendingColFilter.getUniqueOptions('website')}
                    onChangeFilter={pendingColFilter.setColumnFilter}
                  />
                </th>
                <th className="px-4 py-2.5 text-right">Đã chờ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPendingRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    {pendingLeadRows.length === 0
                      ? 'Không có hồ sơ báo giá chờ phản hồi trong phạm vi đang chọn.'
                      : 'Không tìm thấy hồ sơ khớp từ khóa lọc.'}
                  </td>
                </tr>
              ) : (
                filteredPendingRows.map((p) => (
                  <tr key={p.leadId} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-semibold text-[#1E3A8A]">
                      <Link
                        href={buildLeadsDrilldownHref({ highlightLeadId: String(p.leadId) })}
                        className="hover:underline"
                      >
                        {p.leadCode}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-slate-800">{p.customerLabel}</td>
                    <td className="px-3 py-2.5 text-slate-600">{p.assignedSalesName}</td>
                    <td className="px-3 py-2.5 text-slate-600">{p.website}</td>
                    <td className="px-4 py-2.5 text-right font-semibold">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] ${
                          p.waitingDays >= 7
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {p.waitingDays} ngày
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {totalPendingPages > 1 && (
          <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-end gap-2 text-xs">
            <button
              type="button"
              disabled={pendingPage <= 1}
              onClick={onPrevPendingPage}
              className="p-1.5 rounded border border-slate-200 disabled:opacity-40"
              aria-label="Trang trước"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="tabular-nums">
              Trang {pendingPage}/{totalPendingPages}
            </span>
            <button
              type="button"
              disabled={pendingPage >= totalPendingPages}
              onClick={onNextPendingPage}
              className="p-1.5 rounded border border-slate-200 disabled:opacity-40"
              aria-label="Trang sau"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
