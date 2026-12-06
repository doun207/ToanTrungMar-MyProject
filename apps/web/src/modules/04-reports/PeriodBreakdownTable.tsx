'use client';

import React, { useId, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { M04PeriodBreakdownDto } from '@toantrung/contracts';
import { MktSpreadsheetCalcBar, useMktExcelSelection } from '@/components/common/MktSpreadsheetCalcBar';
import {
  ActiveColumnFiltersBar,
  ColumnFilterHeader,
  useTableColumnFilters,
} from '@/components/common/TableColumnFilter';
import {
  ReportColumnCustomizerModal,
  ReportSelectedExtractToolbar,
  copySelectedReportTable,
  downloadSelectedReportCsv,
  extractSelectedReportRows,
  useReportColumnConfig,
  type ReportColumnDef,
  type ReportColumnPreset,
} from './ReportColumnCustomizerModal';

interface PeriodBreakdownTableProps {
  periodBreakdown: M04PeriodBreakdownDto;
}

const PERIOD_REPORT_COLUMNS: ReportColumnDef[] = [
  { key: 'label', label: 'Mốc thời gian', group: 'Định danh thời gian', locked: true },
  { key: 'received', label: 'Tiếp nhận', group: 'Phễu Khách hàng & Báo giá', align: 'right' },
  { key: 'valid', label: 'Hợp lệ', group: 'Phễu Khách hàng & Báo giá', align: 'right' },
  { key: 'quoted', label: 'Đã báo giá', group: 'Phễu Khách hàng & Báo giá', align: 'right' },
  { key: 'won', label: 'Chốt', group: 'Kết quả Chốt & Tỷ lệ', align: 'right' },
  { key: 'winRatePct', label: 'Tỷ lệ chốt', group: 'Kết quả Chốt & Tỷ lệ', align: 'right' },
  { key: 'adCost', label: 'Chi phí Ads', group: 'Chi phí & Hiệu suất Quảng cáo', align: 'right' },
  { key: 'adLeadCount', label: 'Lead Ads', group: 'Chi phí & Hiệu suất Quảng cáo', align: 'right' },
  { key: 'cpl', label: 'CPL Ads', group: 'Chi phí & Hiệu suất Quảng cáo', align: 'right' },
];

const PERIOD_DEFAULT_COL_KEYS = PERIOD_REPORT_COLUMNS.map((c) => c.key);

const PERIOD_BUILT_IN_PRESETS: ReportColumnPreset[] = [
  {
    id: 'boss_funnel',
    name: 'Nộp Sếp (Phễu & Chốt)',
    keys: ['label', 'received', 'valid', 'quoted', 'won', 'winRatePct'],
    builtIn: true,
  },
  {
    id: 'ads_cpl',
    name: 'Chi phí Ads & CPL',
    keys: ['label', 'adCost', 'adLeadCount', 'cpl', 'won'],
    builtIn: true,
  },
];

function formatVndCell(val: number | null | undefined): string {
  if (val === null || val === undefined) return '—';
  return `${Math.round(val).toLocaleString('vi-VN')} ₫`;
}

export function PeriodBreakdownTable({ periodBreakdown }: PeriodBreakdownTableProps) {
  const captionId = useId();
  const calc = useMktExcelSelection();
  const [periodQuery, setPeriodQuery] = useState('');
  const [colModalOpen, setColModalOpen] = useState(false);
  const [copiedTable, setCopiedTable] = useState(false);
  const colCfg = useReportColumnConfig(
    'tt_m04_period_cols_v1',
    PERIOD_REPORT_COLUMNS,
    PERIOD_DEFAULT_COL_KEYS,
    PERIOD_BUILT_IN_PRESETS,
  );
  const { buckets, totals, granularityLabel, timezone } = periodBreakdown;

  const filteredBucketsBase = useMemo(() => {
    const q = periodQuery.trim().toLowerCase();
    if (!q) return buckets;
    return buckets.filter(
      (b) =>
        b.label.toLowerCase().includes(q) ||
        b.bucketKey.toLowerCase().includes(q),
    );
  }, [buckets, periodQuery]);

  const bucketColFilter = useTableColumnFilters(filteredBucketsBase, {
    label: (b) => b.label,
    received: (b) => b.receivedLeadCount,
    valid: (b) => b.validLeadCount,
    quoted: (b) => b.quotedLeadCount,
    won: (b) => b.wonLeadCount,
  });
  const filteredBuckets = bucketColFilter.filteredRows;

  const totalWinRateText =
    totals.winRatePct !== null && totals.winRatePct !== undefined
      ? `${totals.winRatePct}%`
      : '—';

  const extractPeriodRecords = () => {
    const bodyRows = extractSelectedReportRows(
      colCfg.orderedColumns,
      filteredBuckets,
      (b, key) => {
        switch (key) {
          case 'label':
            return b.label;
          case 'received':
            return b.receivedLeadCount;
          case 'valid':
            return b.validLeadCount;
          case 'quoted':
            return b.quotedLeadCount;
          case 'won':
            return b.wonLeadCount;
          case 'winRatePct':
            return b.winRatePct !== null && b.winRatePct !== undefined ? `${b.winRatePct}%` : '—';
          case 'adCost':
            return formatVndCell(b.adCost);
          case 'adLeadCount':
            return b.adLeadCount;
          case 'cpl':
            return formatVndCell(b.cpl);
          default:
            return '—';
        }
      },
    );
    const totalRow = extractSelectedReportRows(colCfg.orderedColumns, [totals], (t, key) => {
      switch (key) {
        case 'label':
          return 'TỔNG CỘNG KHỚP KỲ';
        case 'received':
          return t.receivedLeadCount;
        case 'valid':
          return t.validLeadCount;
        case 'quoted':
          return t.quotedLeadCount;
        case 'won':
          return t.wonLeadCount;
        case 'winRatePct':
          return totalWinRateText;
        case 'adCost':
          return formatVndCell(t.adCost);
        case 'adLeadCount':
          return t.adLeadCount;
        case 'cpl':
          return formatVndCell(t.cpl);
        default:
          return '—';
      }
    });
    return [...bodyRows, ...totalRow];
  };

  return (
    <section className="rounded-[16px] border border-slate-200 bg-white shadow-xs overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[#0F172A]">
            Bảng chốt số liệu chính xác — {granularityLabel} ({filteredBuckets.length}/{buckets.length} mốc)
          </h2>
          <p className="text-xs text-slate-500">
            Cộng tổng các mốc thời gian khớp 100% số liệu kỳ đang lọc · Múi giờ {timezone}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={periodQuery}
              onChange={(e) => setPeriodQuery(e.target.value)}
              placeholder="Tìm mốc thời gian..."
              className="h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 w-40 sm:w-48 focus:outline-none focus:border-blue-400"
            />
          </div>
        </div>
      </div>

      <ReportSelectedExtractToolbar
        totalColsCount={PERIOD_REPORT_COLUMNS.length}
        selectedCols={colCfg.orderedColumns}
        presets={colCfg.presets}
        activePresetId={colCfg.activePresetId}
        onSelectPreset={colCfg.selectPreset}
        onOpenCustomizer={() => setColModalOpen(true)}
        onCopyTable={() => {
          void copySelectedReportTable(colCfg.orderedColumns, extractPeriodRecords()).then((ok) => {
            if (ok) {
              setCopiedTable(true);
              window.setTimeout(() => setCopiedTable(false), 2400);
            }
          });
        }}
        copiedFeedback={copiedTable}
        onDownloadCsv={() =>
          downloadSelectedReportCsv(
            'bao-cao-chi-so-xu-huong.csv',
            colCfg.orderedColumns,
            extractPeriodRecords(),
          )
        }
        hasRows={filteredBuckets.length > 0}
      />

      <MktSpreadsheetCalcBar
        title={`Chuỗi số liệu ${granularityLabel.toLowerCase()}`}
        excelMode={calc.excelMode}
        onToggleExcelMode={calc.toggleExcelMode}
        stats={calc.stats}
        onClear={calc.clearSelection}
      />

      <ActiveColumnFiltersBar
        filters={bucketColFilter.filters}
        labels={{
          label: 'Mốc thời gian',
          received: 'Tiếp nhận',
          valid: 'Hợp lệ',
          quoted: 'Đã báo giá',
          won: 'Chốt',
        }}
        onClearOne={(k) => bucketColFilter.setColumnFilter(k, null)}
        onClearAll={bucketColFilter.clearAllFilters}
      />

      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="overflow-auto max-w-full max-h-[480px] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        <table className="w-full text-xs text-left tabular-nums border-separate border-spacing-0 [&_td]:border-r [&_td]:border-b [&_td]:border-slate-200/80 [&_th]:border-r [&_th]:border-b [&_th]:border-slate-200">
          <caption id={captionId} className="sr-only">
            Bảng chốt số liệu báo cáo theo {granularityLabel}
          </caption>
          <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 uppercase">
            <tr>
              {colCfg.orderedColumns.map((col) => {
                if (col.key === 'label') {
                  return (
                    <th key={col.key} scope="col" className="sticky left-0 z-20 bg-slate-100 px-4 py-2.5 min-w-[190px]">
                      <ColumnFilterHeader
                        colKey="label"
                        label="Mốc thời gian"
                        filters={bucketColFilter.filters}
                        options={bucketColFilter.getUniqueOptions('label')}
                        onChangeFilter={bucketColFilter.setColumnFilter}
                      />
                    </th>
                  );
                }
                if (col.key === 'received' || col.key === 'valid' || col.key === 'quoted' || col.key === 'won') {
                  return (
                    <th key={col.key} scope="col" className="px-3 py-2.5 text-right whitespace-nowrap">
                      <ColumnFilterHeader
                        colKey={col.key}
                        label={col.label}
                        align="right"
                        filters={bucketColFilter.filters}
                        options={bucketColFilter.getUniqueOptions(col.key)}
                        onChangeFilter={bucketColFilter.setColumnFilter}
                      />
                    </th>
                  );
                }
                return (
                  <th key={col.key} scope="col" className="px-3 py-2.5 text-right whitespace-nowrap">
                    {col.label}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {filteredBuckets.length === 0 ? (
              <tr>
                <td colSpan={colCfg.orderedColumns.length} className="px-4 py-8 text-center text-slate-500">
                  {buckets.length === 0
                    ? 'Không có mốc thời gian nào trong phạm vi đang chọn.'
                    : 'Không tìm thấy mốc thời gian khớp từ khóa lọc.'}
                </td>
              </tr>
            ) : (
              filteredBuckets.map((b) => (
                <tr
                  key={b.bucketKey}
                  className="odd:bg-white even:bg-slate-50/40 hover:bg-blue-50/35"
                >
                  {colCfg.orderedColumns.map((col) => {
                    switch (col.key) {
                      case 'label':
                        return (
                          <th
                            key={col.key}
                            scope="row"
                            className="sticky left-0 z-[5] bg-white px-4 py-2 font-semibold text-slate-900 whitespace-nowrap"
                          >
                            <div className="flex items-center gap-1.5">
                              <span>{b.label}</span>
                              {b.isPreliminary && (
                                <span className="rounded-full bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                  Chưa chốt
                                </span>
                              )}
                            </div>
                          </th>
                        );
                      case 'received':
                        return (
                          <td
                            key={col.key}
                            onClick={() => calc.toggleCell(`pb:${b.bucketKey}:rec`, 'Tiếp nhận', b.receivedLeadCount)}
                            className={`px-3 py-2 text-right font-semibold ${calc.cellClass(`pb:${b.bucketKey}:rec`)}`}
                          >
                            {b.receivedLeadCount}
                          </td>
                        );
                      case 'valid':
                        return (
                          <td
                            key={col.key}
                            onClick={() => calc.toggleCell(`pb:${b.bucketKey}:val`, 'Hợp lệ', b.validLeadCount)}
                            className={`px-3 py-2 text-right font-semibold text-indigo-700 ${calc.cellClass(`pb:${b.bucketKey}:val`)}`}
                          >
                            {b.validLeadCount}
                          </td>
                        );
                      case 'quoted':
                        return (
                          <td
                            key={col.key}
                            onClick={() => calc.toggleCell(`pb:${b.bucketKey}:quo`, 'Đã báo giá', b.quotedLeadCount)}
                            className={`px-3 py-2 text-right ${calc.cellClass(`pb:${b.bucketKey}:quo`)}`}
                          >
                            {b.quotedLeadCount}
                          </td>
                        );
                      case 'won':
                        return (
                          <td
                            key={col.key}
                            onClick={() => calc.toggleCell(`pb:${b.bucketKey}:won`, 'Chốt', b.wonLeadCount)}
                            className={`px-3 py-2 text-right font-semibold text-emerald-700 ${calc.cellClass(`pb:${b.bucketKey}:won`)}`}
                          >
                            {b.wonLeadCount}
                          </td>
                        );
                      case 'winRatePct':
                        return (
                          <td key={col.key} className="px-3 py-2 text-right text-slate-700">
                            {b.winRatePct !== null ? `${b.winRatePct}%` : '—'}
                          </td>
                        );
                      case 'adCost':
                        return (
                          <td
                            key={col.key}
                            onClick={() => calc.toggleCell(`pb:${b.bucketKey}:cost`, 'Chi phí Ads', b.adCost)}
                            className={`px-3 py-2 text-right ${calc.cellClass(`pb:${b.bucketKey}:cost`)}`}
                          >
                            {formatVndCell(b.adCost)}
                          </td>
                        );
                      case 'adLeadCount':
                        return (
                          <td
                            key={col.key}
                            onClick={() => calc.toggleCell(`pb:${b.bucketKey}:adl`, 'Lead Ads', b.adLeadCount)}
                            className={`px-3 py-2 text-right ${calc.cellClass(`pb:${b.bucketKey}:adl`)}`}
                          >
                            {b.adLeadCount}
                          </td>
                        );
                      case 'cpl':
                        return (
                          <td key={col.key} className="px-4 py-2 text-right font-medium text-slate-800">
                            {formatVndCell(b.cpl)}
                          </td>
                        );
                      default:
                        return null;
                    }
                  })}
                </tr>
              ))
            )}
          </tbody>
          <tfoot className="bg-slate-100/95 font-bold text-slate-900">
            <tr>
              {colCfg.orderedColumns.map((col) => {
                switch (col.key) {
                  case 'label':
                    return (
                      <th key={col.key} scope="row" className="sticky left-0 z-[5] bg-slate-100 px-4 py-2.5 text-left">
                        TỔNG CỘNG KHỚP KỲ
                      </th>
                    );
                  case 'received':
                    return <td key={col.key} className="px-3 py-2.5 text-right">{totals.receivedLeadCount}</td>;
                  case 'valid':
                    return <td key={col.key} className="px-3 py-2.5 text-right text-indigo-800">{totals.validLeadCount}</td>;
                  case 'quoted':
                    return <td key={col.key} className="px-3 py-2.5 text-right">{totals.quotedLeadCount}</td>;
                  case 'won':
                    return <td key={col.key} className="px-3 py-2.5 text-right text-emerald-800">{totals.wonLeadCount}</td>;
                  case 'winRatePct':
                    return <td key={col.key} className="px-3 py-2.5 text-right">{totalWinRateText}</td>;
                  case 'adCost':
                    return <td key={col.key} className="px-3 py-2.5 text-right">{formatVndCell(totals.adCost)}</td>;
                  case 'adLeadCount':
                    return <td key={col.key} className="px-3 py-2.5 text-right">{totals.adLeadCount}</td>;
                  case 'cpl':
                    return <td key={col.key} className="px-4 py-2.5 text-right">{formatVndCell(totals.cpl)}</td>;
                  default:
                    return null;
                }
              })}
            </tr>
          </tfoot>
        </table>
      </div>

      <ReportColumnCustomizerModal
        open={colModalOpen}
        title="Tùy chỉnh cột — Bảng chốt số liệu Báo cáo"
        allColumns={PERIOD_REPORT_COLUMNS}
        selectedKeys={colCfg.selectedKeys}
        defaultKeys={PERIOD_DEFAULT_COL_KEYS}
        presets={colCfg.presets}
        onSelectPreset={colCfg.selectPreset}
        onSavePreset={colCfg.savePreset}
        onDeletePreset={colCfg.deletePreset}
        onApply={colCfg.applyKeys}
        onClose={() => setColModalOpen(false)}
      />
    </section>
  );
}
