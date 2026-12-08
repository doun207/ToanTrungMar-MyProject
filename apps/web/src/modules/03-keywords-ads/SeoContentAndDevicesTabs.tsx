'use client';

import React, { useMemo, useState } from 'react';
import { ExternalLink, Search, X } from 'lucide-react';
import {
  formatSafePeriodComparison,
  type M03AdsSeoDashboardDto,
} from '@toantrung/contracts';
import {
  MktSpreadsheetCalcBar,
  type useMktExcelSelection,
} from '@/components/common/MktSpreadsheetCalcBar';
import {
  ActiveColumnFiltersBar,
  ColumnFilterHeader,
  useTableColumnFilters,
} from '@/components/common/TableColumnFilter';

type SeoSpecTables = M03AdsSeoDashboardDto['seo']['tables'];

export interface SeoContentTabSectionProps {
  rows: NonNullable<SeoSpecTables['content']>['rows'];
  formatWorkflowStatus: (raw: string) => string;
  onScoreArticle: (articleId: number) => void;
}

export function SeoContentTabSection({
  rows,
  formatWorkflowStatus,
  onScoreArticle,
}: SeoContentTabSectionProps) {
  const [contentQuery, setContentQuery] = useState('');
  const [workflowFilter, setWorkflowFilter] = useState<'ALL' | 'published' | 'draft' | 'other'>('ALL');

  const filteredRows = useMemo(() => {
    const q = contentQuery.trim().toLowerCase();
    return rows.filter((art) => {
      if (workflowFilter === 'published' && art.workflowStatus !== 'published') return false;
      if (workflowFilter === 'draft' && art.workflowStatus !== 'draft') return false;
      if (
        workflowFilter === 'other' &&
        (art.workflowStatus === 'published' || art.workflowStatus === 'draft')
      ) {
        return false;
      }
      if (!q) return true;
      const hay = [
        art.title,
        art.targetUrl || '',
        art.targetQuery,
        art.targetWebsite || '',
        art.owner || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [rows, contentQuery, workflowFilter]);

  return (
    <div className="space-y-0">
      <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={contentQuery}
              onChange={(e) => setContentQuery(e.target.value)}
              placeholder="Tìm tiêu đề, từ khóa, URL, người phụ trách..."
              className="h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 w-64 focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>
          <select
            aria-label="Lọc trạng thái bài viết"
            value={workflowFilter}
            onChange={(e) => setWorkflowFilter(e.target.value as typeof workflowFilter)}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
          >
            <option value="ALL">Mọi trạng thái</option>
            <option value="draft">Bản nháp / Chờ duyệt</option>
            <option value="other">Đang viết / Biên tập</option>
            <option value="published">Đã xuất bản</option>
          </select>
        </div>
        <span className="text-[11px] font-medium text-slate-500 tabular-nums">
          {filteredRows.length}/{rows.length} bài viết
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <th scope="col" className="py-2.5 px-4 text-left font-semibold">
              Tiêu đề bài viết
            </th>
            <th scope="col" className="py-2.5 px-3 text-left font-semibold">
              Từ khóa mục tiêu
            </th>
            <th scope="col" className="py-2.5 px-3 text-left font-semibold">
              Website nguồn
            </th>
            <th scope="col" className="py-2.5 px-3 text-left font-semibold">
              Người phụ trách
            </th>
            <th scope="col" className="py-2.5 px-3 text-left font-semibold">
              Trạng thái bài viết
            </th>
            <th scope="col" className="py-2.5 px-4 text-right font-semibold">
              Cập nhật gần nhất
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {filteredRows.length === 0 ? (
            <tr>
              <td colSpan={6} className="py-10 text-center text-slate-400">
                {rows.length === 0
                  ? 'Chưa có bài viết SEO nào trong danh sách cho phạm vi website đang chọn.'
                  : 'Không có bài viết SEO nào khớp bộ lọc hiện tại.'}
              </td>
            </tr>
          ) : (
            filteredRows.map((art) => (
              <tr key={art.contentId} className="hover:bg-slate-50/70">
                <td className="py-2.5 px-4 font-medium text-slate-900 max-w-[340px]">
                  <div className="truncate" title={art.title}>
                    {art.title}
                  </div>
                  {art.targetUrl && (
                    <div
                      className="text-[11px] font-mono text-slate-400 truncate"
                      title={art.targetUrl}
                    >
                      {art.targetUrl}
                    </div>
                  )}
                </td>
                <td className="py-2.5 px-3 text-slate-700">{art.targetQuery}</td>
                <td className="py-2.5 px-3 text-slate-600">
                  {art.targetWebsite || 'Chưa phân loại'}
                </td>
                <td className="py-2.5 px-3 text-slate-600">{art.owner}</td>
                <td className="py-2.5 px-3">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                      art.workflowStatus === 'published'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : art.publishError
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}
                  >
                    {formatWorkflowStatus(art.workflowStatus)}
                  </span>
                </td>
                <td className="py-2.5 px-4 text-right text-slate-500 tabular-nums">
                  <div className="inline-flex items-center justify-end gap-2">
                    <span>{new Date(art.updatedAt).toLocaleDateString('vi-VN')}</span>
                    <button
                      type="button"
                      onClick={() => onScoreArticle(art.contentId)}
                      className="px-2 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-[#0F275C] hover:text-white text-[11px] font-bold text-[#0F275C] transition"
                    >
                      Chấm điểm B2B
                    </button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      </div>
    </div>
  );
}

export interface SeoDevicesCountriesSectionProps {
  rows: NonNullable<SeoSpecTables['deviceCountry']>;
}

export function SeoDevicesCountriesSection({ rows }: SeoDevicesCountriesSectionProps) {
  const [dimQuery, setDimQuery] = useState('');
  const q = dimQuery.trim().toLowerCase();
  const deviceRows = rows.filter(
    (r) => r.dimensionType === 'DEVICE' && (!q || r.dimensionKey.toLowerCase().includes(q)),
  );
  const countryRows = rows.filter(
    (r) => r.dimensionType === 'COUNTRY' && (!q || r.dimensionKey.toLowerCase().includes(q)),
  );

  const renderDimTable = (
    title: string,
    subtitle: string,
    tableRows: typeof rows,
    emptyMsg: string,
  ) => (
    <section className="rounded-xl border border-slate-200 overflow-hidden bg-white">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
        <h3 className="text-xs font-bold text-slate-900">{title}</h3>
        <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>
      </div>
      <div className="overflow-x-auto max-h-[380px]">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 sticky top-0">
              <th scope="col" className="py-2 px-4 text-left font-semibold">
                Phân loại
              </th>
              <th scope="col" className="py-2 px-3 text-right font-semibold">
                Click
              </th>
              <th scope="col" className="py-2 px-3 text-right font-semibold">
                Hiển thị
              </th>
              <th scope="col" className="py-2 px-3 text-right font-semibold">
                CTR
              </th>
              <th scope="col" className="py-2 px-4 text-right font-semibold">
                Vị trí TB
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tableRows.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-400">
                  {emptyMsg}
                </td>
              </tr>
            ) : (
              tableRows.map((r) => (
                <tr key={`${r.dimensionType}-${r.dimensionKey}`} className="hover:bg-slate-50/70">
                  <th scope="row" className="py-2.5 px-4 font-semibold text-slate-900 text-left">
                    {r.dimensionKey}
                  </th>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-900 tabular-nums">
                    {r.clicks.toLocaleString('vi-VN')}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                    {r.impressions.toLocaleString('vi-VN')}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                    {r.ctrPct !== null ? `${r.ctrPct}%` : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-600 tabular-nums">
                    {r.averagePosition !== null ? r.averagePosition : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <div className="p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={dimQuery}
            onChange={(e) => setDimQuery(e.target.value)}
            placeholder="Tìm thiết bị hoặc mã quốc gia..."
            className="h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 w-64 focus:outline-none focus:border-[#1E3A8A]"
          />
        </div>
        <span className="text-[11px] font-medium text-slate-500 tabular-nums">
          {deviceRows.length} thiết bị · {countryRows.length} quốc gia
        </span>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {renderDimTable(
        `Theo Thiết bị (${deviceRows.length})`,
        'Tìm kiếm theo Desktop, Mobile, Tablet',
        deviceRows,
        'Chưa đủ dữ liệu thiết bị (Search Console trễ chuẩn 1–2 ngày hoặc website đang chọn chưa có quyền GSC).',
      )}
      {renderDimTable(
        `Theo Quốc gia (${countryRows.length})`,
        'Quốc gia phát sinh lượt tìm kiếm',
        countryRows,
        'Chưa đủ dữ liệu quốc gia (Search Console trễ chuẩn 1–2 ngày hoặc website đang chọn chưa có quyền GSC).',
      )}
      </div>
    </div>
  );
}

export interface SeoPagesTabSectionProps {
  crossFilterQuery: string | null;
  onClearCrossFilterQuery: () => void;
  queryPageLinksCount: number;
  pageRowsFiltered: SeoSpecTables['pages']['rows'];
  seoExcelCalc: ReturnType<typeof useMktExcelSelection>;
  onJumpToPageQueries: (pageKey: string) => void;
  websiteDomain?: string | null;
}

export function SeoPagesTabSection({
  crossFilterQuery,
  onClearCrossFilterQuery,
  queryPageLinksCount,
  pageRowsFiltered,
  seoExcelCalc,
  onJumpToPageQueries,
  websiteDomain,
}: SeoPagesTabSectionProps) {
  const [pageQuery, setPageQuery] = useState('');
  const [onlyWithClicks, setOnlyWithClicks] = useState(false);

  const baseDisplayPages = useMemo(() => {
    const q = pageQuery.trim().toLowerCase();
    return pageRowsFiltered.filter((r) => {
      if (onlyWithClicks && r.clicks <= 0) return false;
      if (q && !r.key.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [pageRowsFiltered, pageQuery, onlyWithClicks]);

  const pageColAccessors = useMemo(
    () => ({
      url: (r: SeoSpecTables['pages']['rows'][number]) => r.key,
      clicks: (r: SeoSpecTables['pages']['rows'][number]) => r.clicks,
      impressions: (r: SeoSpecTables['pages']['rows'][number]) => r.impressions,
      ctr: (r: SeoSpecTables['pages']['rows'][number]) =>
        r.ctrPct !== null ? `${r.ctrPct.toFixed(2)}%` : '—',
      position: (r: SeoSpecTables['pages']['rows'][number]) =>
        r.averagePosition !== null ? r.averagePosition.toFixed(1) : '—',
      change: (r: SeoSpecTables['pages']['rows'][number]) =>
        formatSafePeriodComparison(r.clicks, r.previousClicks).label,
    }),
    [],
  );

  const pageColFilter = useTableColumnFilters(baseDisplayPages, pageColAccessors);
  const displayPages = pageColFilter.filteredRows;

  const baseDomain = (websiteDomain || 'toantrung.com.vn')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  return (
    <div className="space-y-0">
      <div className="px-4 py-2 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={pageQuery}
              onChange={(e) => setPageQuery(e.target.value)}
              placeholder="Lọc theo đường dẫn URL trang đích..."
              className="h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 w-64 focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyWithClicks}
              onChange={(e) => setOnlyWithClicks(e.target.checked)}
              className="accent-[#1E3A8A]"
            />
            <span>Có Click &gt; 0</span>
          </label>
        </div>
        <span className="text-[11px] font-medium text-slate-500 tabular-nums">
          {displayPages.length}/{pageRowsFiltered.length} trang đích
        </span>
      </div>
      {crossFilterQuery && (
        <div className="px-4 py-2.5 bg-emerald-50/80 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-semibold shrink-0">Đang lọc trang đích cho từ khóa:</span>
            <span className="font-semibold bg-white px-2 py-0.5 rounded border border-emerald-200 truncate max-w-[460px]">
              &ldquo;{crossFilterQuery}&rdquo;
            </span>
          </div>
          <button
            type="button"
            onClick={onClearCrossFilterQuery}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-emerald-200 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-900 shrink-0"
          >
            <X className="w-3 h-3" />
            <span>Xóa lọc</span>
          </button>
        </div>
      )}
      <MktSpreadsheetCalcBar
        title="Bảng Trang đích SEO"
        excelMode={seoExcelCalc.excelMode}
        onToggleExcelMode={seoExcelCalc.toggleExcelMode}
        stats={seoExcelCalc.stats}
        onClear={seoExcelCalc.clearSelection}
      />
      <div className="px-3 py-1.5">
        <ActiveColumnFiltersBar
          filters={pageColFilter.filters}
          labels={{
            url: 'URL trang đích',
            clicks: 'Click tìm kiếm',
            impressions: 'Hiển thị tìm kiếm',
            ctr: 'CTR',
            position: 'Vị trí trung bình',
            change: 'So kỳ trước',
          }}
          onClearOne={(k) => pageColFilter.setColumnFilter(k, null)}
          onClearAll={pageColFilter.clearAllFilters}
        />
      </div>
      <div
        tabIndex={0}
        role="region"
        aria-label="Bảng trang đích SEO"
        className="overflow-x-auto max-h-[68vh]"
      >
        <table className="w-full text-xs border-separate border-spacing-0 [&_td]:border-r [&_td]:border-b [&_td]:border-slate-200/80 [&_th]:border-r [&_th]:border-b [&_th]:border-slate-200">
          <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10">
            <tr className="bg-slate-200/75 text-[10px] font-mono font-bold text-slate-500 select-none">
              {(queryPageLinksCount > 0
                ? ['A', 'B', 'C', 'D', 'E', 'F', 'G']
                : ['A', 'B', 'C', 'D', 'E', 'F']
              ).map((l) => (
                <th key={`pg-col-${l}`} scope="col" className="py-1 px-2 text-center">
                  {l}
                </th>
              ))}
            </tr>
            <tr className="border-b border-slate-200">
              <th scope="col" className="py-2.5 px-4 text-left font-semibold">
                <ColumnFilterHeader
                  colKey="url"
                  label="URL trang đích"
                  filters={pageColFilter.filters}
                  options={pageColFilter.getUniqueOptions('url')}
                  onChangeFilter={pageColFilter.setColumnFilter}
                />
              </th>
              <th scope="col" className="py-2.5 px-3 text-right font-semibold">
                <ColumnFilterHeader
                  colKey="clicks"
                  label="Click tìm kiếm"
                  align="right"
                  filters={pageColFilter.filters}
                  options={pageColFilter.getUniqueOptions('clicks')}
                  onChangeFilter={pageColFilter.setColumnFilter}
                />
              </th>
              <th scope="col" className="py-2.5 px-3 text-right font-semibold">
                <ColumnFilterHeader
                  colKey="impressions"
                  label="Hiển thị tìm kiếm"
                  align="right"
                  filters={pageColFilter.filters}
                  options={pageColFilter.getUniqueOptions('impressions')}
                  onChangeFilter={pageColFilter.setColumnFilter}
                />
              </th>
              <th scope="col" className="py-2.5 px-3 text-right font-semibold">
                <ColumnFilterHeader
                  colKey="ctr"
                  label="CTR"
                  align="right"
                  filters={pageColFilter.filters}
                  options={pageColFilter.getUniqueOptions('ctr')}
                  onChangeFilter={pageColFilter.setColumnFilter}
                />
              </th>
              <th scope="col" className="py-2.5 px-3 text-right font-semibold">
                <ColumnFilterHeader
                  colKey="position"
                  label="Vị trí trung bình"
                  align="right"
                  filters={pageColFilter.filters}
                  options={pageColFilter.getUniqueOptions('position')}
                  onChangeFilter={pageColFilter.setColumnFilter}
                />
              </th>
              <th scope="col" className="py-2.5 px-3 text-right font-semibold">
                <ColumnFilterHeader
                  colKey="change"
                  label="So kỳ trước"
                  align="right"
                  filters={pageColFilter.filters}
                  options={pageColFilter.getUniqueOptions('change')}
                  onChangeFilter={pageColFilter.setColumnFilter}
                />
              </th>
              {queryPageLinksCount > 0 && (
                <th scope="col" className="py-2.5 px-4 text-right font-semibold">
                  Từ khóa
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {displayPages.length === 0 ? (
              <tr>
                <td
                  colSpan={queryPageLinksCount > 0 ? 7 : 6}
                  className="py-10 text-center text-slate-400"
                >
                  Không có dữ liệu trang đích phù hợp trong phạm vi đang chọn.
                </td>
              </tr>
            ) : (
              displayPages.map((r) => {
                const cmp = formatSafePeriodComparison(r.clicks, r.previousClicks);
                const fullPageHref = /^https?:\/\//i.test(r.key)
                  ? r.key
                  : `https://${baseDomain}${r.key.startsWith('/') ? r.key : `/${r.key}`}`;
                return (
                  <tr key={r.key} className="odd:bg-white even:bg-slate-50/40 hover:bg-blue-50/30">
                    <td
                      className="py-2.5 px-4 font-mono text-[11px] max-w-[420px] truncate"
                      title={fullPageHref}
                    >
                      <a
                        href={fullPageHref}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-[#1E3A8A] hover:underline max-w-full"
                      >
                        <span className="truncate">{r.key}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </td>
                    <td
                      onClick={() => seoExcelCalc.toggleCell(`p:${r.key}:clicks`, 'Click', r.clicks)}
                      className={`py-2.5 px-3 text-right font-semibold text-slate-900 tabular-nums ${seoExcelCalc.cellClass(`p:${r.key}:clicks`)}`}
                    >
                      {r.clicks.toLocaleString('vi-VN')}
                    </td>
                    <td
                      onClick={() =>
                        seoExcelCalc.toggleCell(`p:${r.key}:impr`, 'Hiển thị', r.impressions)
                      }
                      className={`py-2.5 px-3 text-right text-slate-600 tabular-nums ${seoExcelCalc.cellClass(`p:${r.key}:impr`)}`}
                    >
                      {r.impressions.toLocaleString('vi-VN')}
                    </td>
                    <td
                      onClick={() => seoExcelCalc.toggleCell(`p:${r.key}:ctr`, 'CTR', r.ctrPct)}
                      className={`py-2.5 px-3 text-right text-slate-600 tabular-nums ${seoExcelCalc.cellClass(`p:${r.key}:ctr`)}`}
                    >
                      {r.ctrPct !== null ? `${r.ctrPct}%` : '—'}
                    </td>
                    <td
                      onClick={() =>
                        seoExcelCalc.toggleCell(`p:${r.key}:pos`, 'Vị trí TB', r.averagePosition)
                      }
                      className={`py-2.5 px-3 text-right text-slate-600 tabular-nums ${seoExcelCalc.cellClass(`p:${r.key}:pos`)}`}
                    >
                      {r.averagePosition !== null ? r.averagePosition : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[11px] text-slate-600 tabular-nums">
                      {cmp.label}
                    </td>
                    {queryPageLinksCount > 0 && (
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onJumpToPageQueries(r.key)}
                          className="text-[11px] font-semibold text-[#1E3A8A] hover:underline"
                          title="Xem từ khóa kéo traffic vào trang này"
                        >
                          Từ khóa →
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
          {displayPages.length > 0 &&
            (() => {
              const totalClicks = displayPages.reduce((s, r) => s + r.clicks, 0);
              const totalImpr = displayPages.reduce((s, r) => s + r.impressions, 0);
              const aggCtr = totalImpr > 0 ? ((totalClicks / totalImpr) * 100).toFixed(2) : null;
              const posRows = displayPages.filter((r) => r.averagePosition !== null);
              const avgPos =
                posRows.length > 0
                  ? (
                      posRows.reduce((s, r) => s + (r.averagePosition || 0), 0) / posRows.length
                    ).toFixed(1)
                  : null;
              return (
                <tfoot className="bg-blue-50/90 border-t-2 border-[#1E3A8A]/40 font-bold text-[#0F275C] sticky bottom-0">
                  <tr>
                    <td className="py-2.5 px-4">Σ TỔNG ({displayPages.length} trang đích)</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {totalClicks.toLocaleString('vi-VN')}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {totalImpr.toLocaleString('vi-VN')}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {aggCtr !== null ? `${aggCtr}%` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{avgPos ?? '—'}</td>
                    <td className="py-2.5 px-3 text-right text-slate-400 font-normal">—</td>
                    {queryPageLinksCount > 0 && <td className="py-2.5 px-4" />}
                  </tr>
                </tfoot>
              );
            })()}
        </table>
      </div>
    </div>
  );
}
