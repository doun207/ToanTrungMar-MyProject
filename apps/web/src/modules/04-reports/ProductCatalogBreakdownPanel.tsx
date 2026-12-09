'use client';

import React, { useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ChevronDown, ChevronUp, Package, Search } from 'lucide-react';
import type {
  M04LedPitchStatDto,
  M04ProductCatalogRowDto,
  M04ProductCategoryGroup,
  M04ProductCategorySummaryDto,
  M04UnclassifiedProductHintDto,
} from '@toantrung/contracts';
import { MktSpreadsheetCalcBar, useMktExcelSelection } from '@/components/common/MktSpreadsheetCalcBar';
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

const PRODUCT_REPORT_COLUMNS: ReportColumnDef[] = [
  { key: 'productCode', label: 'Mã SP', group: 'Thông tin mặt hàng', locked: true },
  { key: 'categoryLabel', label: 'Nhóm ngành', group: 'Thông tin mặt hàng' },
  { key: 'productName', label: 'Tên mặt hàng', group: 'Thông tin mặt hàng' },
  { key: 'unit', label: 'ĐVT', group: 'Thông tin mặt hàng' },
  { key: 'leadCount', label: 'Tiếp nhận', group: 'Phễu Tiếp nhận & Báo giá', align: 'right' },
  { key: 'validCount', label: 'Hợp lệ', group: 'Phễu Tiếp nhận & Báo giá', align: 'right' },
  { key: 'newLeadCount', label: 'Mới (Chưa BG)', group: 'Phễu Tiếp nhận & Báo giá', align: 'right' },
  { key: 'quotingCount', label: 'Đang BG', group: 'Phễu Tiếp nhận & Báo giá', align: 'right' },
  { key: 'quoteSentCount', label: 'Đã gửi BG', group: 'Phễu Tiếp nhận & Báo giá', align: 'right' },
  { key: 'overdueCount', label: 'Quá hạn >7n', group: 'Phễu Tiếp nhận & Báo giá', align: 'right' },
  { key: 'wonCount', label: 'Chốt', group: 'Kết quả Chốt & Tỷ lệ', align: 'right' },
  { key: 'lostCount', label: 'Thất bại', group: 'Kết quả Chốt & Tỷ lệ', align: 'right' },
  { key: 'winRatePct', label: 'Tỷ lệ chốt', group: 'Kết quả Chốt & Tỷ lệ', align: 'right' },
  { key: 'shareOfClassifiedPct', label: 'Tỷ trọng (%)', group: 'Kết quả Chốt & Tỷ lệ', align: 'right' },
];

const PRODUCT_DEFAULT_COL_KEYS = PRODUCT_REPORT_COLUMNS.map((c) => c.key);

const PRODUCT_BUILT_IN_PRESETS: ReportColumnPreset[] = [
  {
    id: 'boss_product_summary',
    name: 'Nộp Sếp (Hỏi & Chốt)',
    keys: ['productCode', 'productName', 'leadCount', 'validCount', 'wonCount', 'winRatePct', 'shareOfClassifiedPct'],
    builtIn: true,
  },
  {
    id: 'quote_followup',
    name: 'Phễu Báo giá & Quá hạn',
    keys: ['productCode', 'productName', 'newLeadCount', 'quotingCount', 'quoteSentCount', 'overdueCount'],
    builtIn: true,
  },
];

interface ProductCatalogBreakdownPanelProps {
  catalogRows: M04ProductCatalogRowDto[];
  ledPitchBreakdown?: M04LedPitchStatDto[];
  categorySummaries: M04ProductCategorySummaryDto[];
  unclassifiedHints: M04UnclassifiedProductHintDto[];
  multiProductNote?: string | null;
  leadsDrilldownHref: string;
}

type CategoryTabKey = 'all' | 'led_screen' | 'electronic_board' | 'other';

export function ProductCatalogBreakdownPanel({
  catalogRows,
  ledPitchBreakdown = [],
  categorySummaries,
  unclassifiedHints,
  multiProductNote,
  leadsDrilldownHref,
}: ProductCatalogBreakdownPanelProps) {
  const captionId = useId();
  const [activeCat, setActiveCat] = useState<CategoryTabKey>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [hintsExpanded, setHintsExpanded] = useState<boolean>(true);
  const [colModalOpen, setColModalOpen] = useState<boolean>(false);
  const [copiedTable, setCopiedTable] = useState<boolean>(false);
  const colCfg = useReportColumnConfig(
    'tt_m04_product_cols_v1',
    PRODUCT_REPORT_COLUMNS,
    PRODUCT_DEFAULT_COL_KEYS,
    PRODUCT_BUILT_IN_PRESETS,
  );
  const calc = useMktExcelSelection();

  const tabRefs = useRef<Record<CategoryTabKey, HTMLButtonElement | null>>({
    all: null,
    led_screen: null,
    electronic_board: null,
    other: null,
  });

  // Chỉ giữ những mặt hàng có ghi nhận tiếp nhận (leadCount > 0), ẩn toàn bộ mặt hàng 0 Lead
  const classifiedRows = useMemo(
    () => catalogRows.filter((r) => !r.isUnclassifiedProduct && r.leadCount > 0),
    [catalogRows],
  );
  const unclassifiedRow = useMemo(
    () => catalogRows.find((r) => r.isUnclassifiedProduct) || null,
    [catalogRows],
  );

  const totalCatalogCount = classifiedRows.length;
  const categoryTabs = useMemo<Array<{ key: CategoryTabKey; label: string }>>(() => {
    const ledCount = classifiedRows.filter((r) => r.categoryGroup === 'led_screen').length;
    const boardCount = classifiedRows.filter((r) => r.categoryGroup === 'electronic_board').length;
    const otherCount = classifiedRows.filter((r) => r.categoryGroup === 'other').length;
    return [
      { key: 'all', label: `Tất cả có phát sinh (${totalCatalogCount} SP)` },
      { key: 'led_screen', label: `Màn hình LED (${ledCount})` },
      { key: 'electronic_board', label: `Bảng điện tử (${boardCount})` },
      { key: 'other', label: `Nhu cầu khác (${otherCount})` },
    ];
  }, [classifiedRows, totalCatalogCount]);

  const visibleCatalogRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classifiedRows.filter((r) => {
      if (activeCat !== 'all' && r.categoryGroup !== activeCat) return false;
      if (
        q &&
        !r.productCode.toLowerCase().includes(q) &&
        !r.productName.toLowerCase().includes(q) &&
        !r.categoryLabel.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [classifiedRows, activeCat, searchQuery]);

  const footerTotals = useMemo(() => {
    const base = [...visibleCatalogRows];
    if (activeCat === 'all' && unclassifiedRow && !searchQuery.trim()) {
      base.push(unclassifiedRow);
    }
    const leadCount = base.reduce((s, r) => s + r.leadCount, 0);
    const validCount = base.reduce((s, r) => s + r.validCount, 0);
    const newLeadCount = base.reduce((s, r) => s + r.newLeadCount, 0);
    const quotingCount = base.reduce((s, r) => s + r.quotingCount, 0);
    const quotedCount = base.reduce((s, r) => s + r.quotedCount, 0);
    const quoteSentCount = base.reduce((s, r) => s + r.quoteSentCount, 0);
    const overdueCount = base.reduce((s, r) => s + r.overdueCount, 0);
    const wonCount = base.reduce((s, r) => s + r.wonCount, 0);
    const lostCount = base.reduce((s, r) => s + r.lostCount, 0);
    return {
      leadCount,
      validCount,
      newLeadCount,
      quotingCount,
      quotedCount,
      quoteSentCount,
      overdueCount,
      wonCount,
      lostCount,
      winRateText: validCount > 0 ? `${((wonCount / validCount) * 100).toFixed(1)}%` : '—',
    };
  }, [visibleCatalogRows, activeCat, unclassifiedRow, searchQuery]);

  const handleCatTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % categoryTabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + categoryTabs.length) % categoryTabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = categoryTabs.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      const target = categoryTabs[nextIdx];
      setActiveCat(target.key);
      tabRefs.current[target.key]?.focus();
    }
  };

  const badgeToneForCategory = (cg: M04ProductCategoryGroup) => {
    if (cg === 'led_screen') return 'bg-blue-50 text-[#1553A2] border-blue-200';
    if (cg === 'electronic_board') return 'bg-violet-50 text-violet-800 border-violet-200';
    if (cg === 'other') return 'bg-slate-100 text-slate-700 border-slate-200';
    return 'bg-amber-50 text-amber-900 border-amber-200';
  };

  const extractCatalogRecords = () => {
    const bodyRows = extractSelectedReportRows(
      colCfg.orderedColumns,
      visibleCatalogRows,
      (r, key) => {
        switch (key) {
          case 'productCode':
            return r.productCode;
          case 'categoryLabel':
            return r.categoryLabel;
          case 'productName':
            return r.productName;
          case 'unit':
            return r.unit;
          case 'leadCount':
            return r.leadCount;
          case 'validCount':
            return r.validCount;
          case 'newLeadCount':
            return r.newLeadCount;
          case 'quotingCount':
            return r.quotingCount;
          case 'quoteSentCount':
            return r.quoteSentCount;
          case 'overdueCount':
            return r.overdueCount;
          case 'wonCount':
            return r.wonCount;
          case 'lostCount':
            return r.lostCount;
          case 'winRatePct':
            return r.winRatePct !== null && r.winRatePct !== undefined ? `${r.winRatePct}%` : '—';
          case 'shareOfClassifiedPct':
            return r.shareOfClassifiedPct !== null && r.shareOfClassifiedPct !== undefined
              ? `${r.shareOfClassifiedPct}%`
              : '—';
          default:
            return '—';
        }
      },
    );
    const totalRow = extractSelectedReportRows(colCfg.orderedColumns, [footerTotals], (t, key) => {
      switch (key) {
        case 'productCode':
          return 'TỔNG CỘNG';
        case 'categoryLabel':
          return '';
        case 'productName':
          return `${visibleCatalogRows.length} mặt hàng đang hiển thị`;
        case 'unit':
          return '';
        case 'leadCount':
          return t.leadCount;
        case 'validCount':
          return t.validCount;
        case 'newLeadCount':
          return t.newLeadCount;
        case 'quotingCount':
          return t.quotingCount;
        case 'quoteSentCount':
          return t.quoteSentCount;
        case 'overdueCount':
          return t.overdueCount;
        case 'wonCount':
          return t.wonCount;
        case 'lostCount':
          return t.lostCount;
        case 'winRatePct':
          return t.winRateText;
        case 'shareOfClassifiedPct':
          return '—';
        default:
          return '—';
      }
    });
    return [...bodyRows, ...totalRow];
  };

  return (
    <div className="space-y-4">
      {/* 4 Thẻ tổng hợp theo 3 Nhóm ngành chuẩn + Nhóm chưa gắn mã SP */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {categorySummaries.map((cat) => {
          const isUnclass = cat.categoryGroup === 'unclassified';
          return (
            <div
              key={cat.categoryGroup}
              className={`rounded-[14px] border p-4 shadow-xs ${
                isUnclass
                  ? 'border-amber-200 bg-amber-50/70'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                <span className={isUnclass ? 'text-amber-900' : 'text-slate-700'}>
                  {cat.categoryLabel}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${badgeToneForCategory(
                    cat.categoryGroup,
                  )}`}
                >
                  {isUnclass
                    ? 'Cần chuẩn hóa'
                    : `${cat.activeProductCount}/${cat.catalogProductCount} SP có hỏi`}
                </span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900 tabular-nums">
                  {cat.leadCount}
                </span>
                <span className="text-xs text-slate-500">lượt Lead hỏi</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600 tabular-nums">
                <span>Hợp lệ: {cat.validCount}</span>
                <span>Báo giá: {cat.quotedCount}</span>
                <span className="font-semibold text-emerald-700">
                  Chốt: {cat.wonCount} ({cat.winRatePct !== null ? `${cat.winRatePct}%` : '—'})
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Thống kê chi tiết theo từng mã Pixel Pitch LED (P0.9 - P10) */}
      <section className="rounded-[14px] border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
              Thống kê theo Mã Pixel Pitch LED (P0.9 – P10 Indoor / Outdoor)
            </h4>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Tự động trích xuất mã Pitch từ cấu hình kỹ thuật và nhu cầu khách chọn trong từng hồ sơ.
            </p>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#1E3A8A] text-[11px] font-bold tabular-nums">
            {ledPitchBreakdown.length} mã phát sinh
          </span>
        </div>

        {ledPitchBreakdown.length === 0 ? (
          <p className="text-xs text-slate-400 py-3 text-center rounded-xl border border-dashed border-slate-200">
            Chưa có hồ sơ LED gắn mã Pitch cụ thể (P1.25, P2, P2.5, P3, P4, P5...) trong kỳ đang chọn.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {ledPitchBreakdown.map((item) => (
              <div
                key={item.pitchKey}
                className="rounded-xl border border-slate-200/85 bg-slate-50/50 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-extrabold text-[#0F275C] text-[13px]">
                      {item.pitchKey}
                    </span>
                    {item.sharePct !== null && (
                      <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold text-slate-600 tabular-nums">
                        {item.sharePct}%
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">{item.groupLabel}</p>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <div className="font-extrabold text-slate-900">
                    {item.leadCount} <span className="text-[10px] font-normal text-slate-500">hỏi</span>
                  </div>
                  <div className="text-[10.5px] text-slate-500">
                    BG: <strong className="text-indigo-700">{item.quotedCount}</strong> · Chốt:{' '}
                    <strong className="text-emerald-700">{item.wonCount}</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Khu vực gợi ý rà soát cho Lead chưa gắn mã sản phẩm (read-only, không trộn vào số chính thức) */}
      {unclassifiedRow && unclassifiedRow.leadCount > 0 && (
        <section className="rounded-[14px] border border-amber-200 bg-amber-50/60 p-3.5 text-xs text-amber-950 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span>
                Có <strong>{unclassifiedRow.leadCount}</strong> Lead chưa gắn mã sản phẩm trên{' '}
                <code className="font-mono">lead_products</code> — được tách riêng để số liệu {totalCatalogCount} mặt hàng chính xác tuyệt đối.
              </span>
            </div>
            <div className="flex items-center gap-3">
              {unclassifiedHints.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHintsExpanded((v) => !v)}
                  className="inline-flex items-center gap-1 font-semibold text-amber-900 hover:underline"
                >
                  <span>{hintsExpanded ? 'Ẩn gợi ý đối chiếu' : 'Xem gợi ý từ Tên dự án'}</span>
                  {hintsExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              )}
              <Link
                href={leadsDrilldownHref}
                className="font-bold text-[#1553A2] hover:underline shrink-0"
              >
                Gắn mã SP tại Module 01 →
              </Link>
            </div>
          </div>

          {hintsExpanded && unclassifiedHints.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 pt-1">
              {unclassifiedHints.map((h) => (
                <div
                  key={h.hintKey}
                  className="rounded-lg border border-amber-200/90 bg-white/90 px-3 py-2 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {h.suggestedProductCode ? (
                        <code className="font-mono text-[#1553A2] mr-1">{h.suggestedProductCode}</code>
                      ) : null}
                      {h.suggestedProductName}
                    </span>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-900 tabular-nums shrink-0">
                      {h.leadCount} Lead
                    </span>
                  </div>
                  {h.sampleProjects.length > 0 && (
                    <div className="text-[11px] text-slate-600 truncate">
                      Mẫu tên dự án: {h.sampleProjects.join(' · ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Bảng chi tiết 25 mặt hàng Toàn Trung */}
      <section className="rounded-[16px] border border-slate-200 bg-white shadow-xs overflow-hidden">
        {(() => {
          const pitchCounts = new Map<string, number>();
          for (const row of catalogRows) {
            for (const dim of row.requestedDimensions || []) {
              const matches = dim.match(/\bP(?:1\.25|1\.5|1\.8|2\.5|2|3\.91|3|4|5|6|8|10)\b/gi);
              if (matches) {
                for (const m of matches) {
                  const key = m.toUpperCase();
                  pitchCounts.set(key, (pitchCounts.get(key) || 0) + 1);
                }
              }
            }
          }
          const pitchEntries = Array.from(pitchCounts.entries()).sort((a, b) => b[1] - a[1]);
          if (pitchEntries.length === 0) return null;
          return (
            <div className="px-4 py-2.5 border-b border-blue-100 bg-blue-50/50 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-[#0F275C] shrink-0">
                Thống kê dòng Pitch LED phát sinh:
              </span>
              {pitchEntries.map(([pitch, count]) => (
                <span
                  key={pitch}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-blue-200 bg-white text-[#0F275C] font-semibold tabular-nums"
                >
                  <span>LED {pitch}</span>
                  <span className="text-blue-600 font-bold">({count})</span>
                </span>
              ))}
            </div>
          );
        })()}
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-[#1553A2]" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Chi tiết đủ {totalCatalogCount} Mặt hàng Toàn Trung ({visibleCatalogRows.length} mã đang hiển thị)
                </h2>
                {multiProductNote && (
                  <p className="text-xs text-slate-500">{multiProductNote}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Tìm theo mã hoặc tên mặt hàng"
                  placeholder="Tìm mã SP (LED_INDOOR, BOARD_...)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 w-64 max-w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
                Chỉ hiện mặt hàng có tiếp nhận
              </span>
            </div>
          </div>

          {/* Thanh tab lọc nhóm ngành — tuân thủ modern-web-guidance `tabs` (1 hàng ngang, không chỉ dùng màu) */}
          <div
            role="tablist"
            aria-label="Lọc theo nhóm mặt hàng Toàn Trung"
            className="flex flex-nowrap overflow-x-auto gap-1 border-b border-slate-200 -mb-3"
          >
            {categoryTabs.map((tab, idx) => {
              const selected = activeCat === tab.key;
              return (
                <button
                  key={tab.key}
                  ref={(el) => {
                    tabRefs.current[tab.key] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onKeyDown={(e) => handleCatTabKeyDown(e, idx)}
                  onClick={() => setActiveCat(tab.key)}
                  className={`relative shrink-0 whitespace-nowrap px-3.5 py-2 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    selected
                      ? 'text-[#0B1D48] after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-[#1553A2]'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <ReportSelectedExtractToolbar
          totalColsCount={PRODUCT_REPORT_COLUMNS.length}
          selectedCols={colCfg.orderedColumns}
          presets={colCfg.presets}
          activePresetId={colCfg.activePresetId}
          onSelectPreset={colCfg.selectPreset}
          onOpenCustomizer={() => setColModalOpen(true)}
          onCopyTable={() => {
            void copySelectedReportTable(colCfg.orderedColumns, extractCatalogRecords()).then(
              (ok) => {
                if (ok) {
                  setCopiedTable(true);
                  window.setTimeout(() => setCopiedTable(false), 2400);
                }
              },
            );
          }}
          copiedFeedback={copiedTable}
          onDownloadCsv={() =>
            downloadSelectedReportCsv(
              'bao-cao-mat-hang-toan-trung.csv',
              colCfg.orderedColumns,
              extractCatalogRecords(),
            )
          }
          hasRows={visibleCatalogRows.length > 0}
        />

        <MktSpreadsheetCalcBar
          title={`Kiểm toán ${totalCatalogCount} mặt hàng Toàn Trung`}
          excelMode={calc.excelMode}
          onToggleExcelMode={calc.toggleExcelMode}
          stats={calc.stats}
          onClear={calc.clearSelection}
        />

        <div
          tabIndex={0}
          role="region"
          aria-labelledby={captionId}
          className="overflow-auto max-w-full max-h-[540px] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <table className="w-full text-xs text-left tabular-nums border-separate border-spacing-0 [&_td]:border-r [&_td]:border-b [&_td]:border-slate-200/80 [&_th]:border-r [&_th]:border-b [&_th]:border-slate-200">
            <caption id={captionId} className="sr-only">
              Bảng phân tích chi tiết {totalCatalogCount} mặt hàng Toàn Trung theo trạng thái báo giá và tỷ lệ chốt
            </caption>
            <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 uppercase">
              <tr>
                {colCfg.orderedColumns.map((col) => {
                  const colTooltip =
                    col.key === 'newLeadCount'
                      ? 'Số lượt Lead hỏi mặt hàng này hiện vẫn ở trạng thái Vừa nhận thông tin (chưa báo giá)'
                      : col.key === 'shareOfClassifiedPct'
                        ? 'Tỷ trọng (%) số lượt hỏi mặt hàng này trên tổng lượt quan tâm tất cả mặt hàng trong kỳ'
                        : undefined;
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      title={colTooltip}
                      className={
                        col.key === 'productCode'
                          ? 'sticky left-0 z-20 bg-slate-100 px-3.5 py-2.5 min-w-[165px]'
                          : col.key === 'productName'
                            ? 'px-3 py-2.5 min-w-[210px]'
                            : `px-2.5 py-2.5 whitespace-nowrap ${col.align === 'right' ? 'text-right' : ''}`
                      }
                    >
                      {col.label}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visibleCatalogRows.length === 0 ? (
                <tr>
                  <td colSpan={colCfg.orderedColumns.length} className="px-4 py-8 text-center text-slate-500">
                    Chưa có mặt hàng nào ghi nhận tiếp nhận trong phạm vi đang chọn.
                  </td>
                </tr>
              ) : (
                visibleCatalogRows.map((p) => (
                  <tr
                    key={p.productCode}
                    className="odd:bg-white even:bg-slate-50/40 hover:bg-blue-50/35"
                  >
                    {colCfg.orderedColumns.map((col) => {
                      switch (col.key) {
                        case 'productCode':
                          return (
                            <th
                              key={col.key}
                              scope="row"
                              className="sticky left-0 z-[5] bg-white px-3.5 py-2 font-mono font-semibold text-slate-900 whitespace-nowrap"
                            >
                              {p.productCode}
                            </th>
                          );
                        case 'categoryLabel':
                          return (
                            <td key={col.key} className="px-3 py-2 whitespace-nowrap">
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeToneForCategory(
                                  p.categoryGroup,
                                )}`}
                              >
                                {p.categoryLabel}
                              </span>
                            </td>
                          );
                        case 'productName':
                          return (
                            <td key={col.key} className="px-3 py-2 font-medium text-slate-900">
                              <div>{p.productName}</div>
                              {p.requestedDimensions.length > 0 && (
                                <div className="text-[11px] text-slate-500">
                                  Quy cách: {p.requestedDimensions.join(', ')}
                                </div>
                              )}
                            </td>
                          );
                        case 'unit':
                          return <td key={col.key} className="px-2.5 py-2 text-slate-600">{p.unit}</td>;
                        case 'leadCount':
                          return (
                            <td
                              key={col.key}
                              onClick={() => calc.toggleCell(`cat:${p.productCode}:l`, 'Tiếp nhận', p.leadCount)}
                              className={`px-3 py-2 text-right font-bold ${calc.cellClass(`cat:${p.productCode}:l`)}`}
                            >
                              {p.leadCount}
                            </td>
                          );
                        case 'validCount':
                          return (
                            <td
                              key={col.key}
                              onClick={() => calc.toggleCell(`cat:${p.productCode}:v`, 'Hợp lệ', p.validCount)}
                              className={`px-3 py-2 text-right font-semibold text-indigo-700 ${calc.cellClass(`cat:${p.productCode}:v`)}`}
                            >
                              {p.validCount}
                            </td>
                          );
                        case 'newLeadCount':
                          return <td key={col.key} className="px-2.5 py-2 text-right">{p.newLeadCount}</td>;
                        case 'quotingCount':
                          return <td key={col.key} className="px-2.5 py-2 text-right">{p.quotingCount}</td>;
                        case 'quoteSentCount':
                          return <td key={col.key} className="px-2.5 py-2 text-right">{p.quoteSentCount}</td>;
                        case 'overdueCount':
                          return (
                            <td key={col.key} className="px-2.5 py-2 text-right">
                              {p.overdueCount > 0 ? (
                                <span className="inline-flex rounded-full bg-rose-50 border border-rose-200 px-1.5 py-0.5 font-bold text-rose-700">
                                  {p.overdueCount}
                                </span>
                              ) : (
                                '0'
                              )}
                            </td>
                          );
                        case 'wonCount':
                          return (
                            <td
                              key={col.key}
                              onClick={() => calc.toggleCell(`cat:${p.productCode}:w`, 'Chốt', p.wonCount)}
                              className={`px-2.5 py-2 text-right font-semibold text-emerald-700 ${calc.cellClass(`cat:${p.productCode}:w`)}`}
                            >
                              {p.wonCount}
                            </td>
                          );
                        case 'lostCount':
                          return <td key={col.key} className="px-2.5 py-2 text-right text-slate-600">{p.lostCount}</td>;
                        case 'winRatePct':
                          return (
                            <td key={col.key} className="px-3 py-2 text-right font-semibold text-slate-800">
                              {p.winRatePct !== null ? `${p.winRatePct}%` : '—'}
                            </td>
                          );
                        case 'shareOfClassifiedPct':
                          return (
                            <td key={col.key} className="px-3 py-2 text-right text-slate-600">
                              {p.shareOfClassifiedPct !== null ? `${p.shareOfClassifiedPct}%` : '—'}
                            </td>
                          );
                        default:
                          return null;
                      }
                    })}
                  </tr>
                ))
              )}

              {/* Dòng kiểm toán tách riêng Lead chưa gắn mã sản phẩm */}
              {activeCat === 'all' && unclassifiedRow && unclassifiedRow.leadCount > 0 && !searchQuery.trim() && (
                <tr className="bg-amber-50/75 font-medium text-amber-950">
                  {colCfg.orderedColumns.map((col) => {
                    switch (col.key) {
                      case 'productCode':
                        return (
                          <th
                            key={col.key}
                            scope="row"
                            className="sticky left-0 z-[5] bg-amber-50 px-3.5 py-2.5 font-mono font-bold text-amber-900 whitespace-nowrap"
                          >
                            CHUA_GAN_MA
                          </th>
                        );
                      case 'categoryLabel':
                        return (
                          <td key={col.key} className="px-3 py-2.5 whitespace-nowrap">
                            <span className="inline-flex rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                              Chưa chuẩn hóa
                            </span>
                          </td>
                        );
                      case 'productName':
                        return (
                          <td key={col.key} className="px-3 py-2.5 font-semibold">
                            Lead chưa chọn mã sản phẩm
                          </td>
                        );
                      case 'unit':
                        return <td key={col.key} className="px-2.5 py-2.5 text-amber-800">—</td>;
                      case 'leadCount':
                        return <td key={col.key} className="px-3 py-2.5 text-right font-bold">{unclassifiedRow.leadCount}</td>;
                      case 'validCount':
                        return <td key={col.key} className="px-3 py-2.5 text-right font-bold">{unclassifiedRow.validCount}</td>;
                      case 'newLeadCount':
                        return <td key={col.key} className="px-2.5 py-2.5 text-right">{unclassifiedRow.newLeadCount}</td>;
                      case 'quotingCount':
                        return <td key={col.key} className="px-2.5 py-2.5 text-right">{unclassifiedRow.quotingCount}</td>;
                      case 'quoteSentCount':
                        return <td key={col.key} className="px-2.5 py-2.5 text-right">{unclassifiedRow.quoteSentCount}</td>;
                      case 'overdueCount':
                        return <td key={col.key} className="px-2.5 py-2.5 text-right">{unclassifiedRow.overdueCount}</td>;
                      case 'wonCount':
                        return <td key={col.key} className="px-2.5 py-2.5 text-right">{unclassifiedRow.wonCount}</td>;
                      case 'lostCount':
                        return <td key={col.key} className="px-2.5 py-2.5 text-right">{unclassifiedRow.lostCount}</td>;
                      case 'winRatePct':
                        return (
                          <td key={col.key} className="px-3 py-2.5 text-right">
                            {unclassifiedRow.winRatePct !== null ? `${unclassifiedRow.winRatePct}%` : '—'}
                          </td>
                        );
                      case 'shareOfClassifiedPct':
                        return <td key={col.key} className="px-3 py-2.5 text-right">—</td>;
                      default:
                        return null;
                    }
                  })}
                </tr>
              )}
            </tbody>
            <tfoot className="bg-slate-100 font-bold text-slate-900">
              <tr>
                {colCfg.orderedColumns.map((col) => {
                  switch (col.key) {
                    case 'productCode':
                      return (
                        <th key={col.key} scope="row" className="sticky left-0 z-[5] bg-slate-100 px-3.5 py-2.5 text-left">
                          TỔNG CỘNG
                        </th>
                      );
                    case 'categoryLabel':
                    case 'productName':
                    case 'unit':
                      return <td key={col.key} className="px-2.5 py-2.5 text-slate-400 font-normal">—</td>;
                    case 'leadCount':
                      return <td key={col.key} className="px-3 py-2.5 text-right">{footerTotals.leadCount}</td>;
                    case 'validCount':
                      return <td key={col.key} className="px-3 py-2.5 text-right text-indigo-800">{footerTotals.validCount}</td>;
                    case 'newLeadCount':
                      return <td key={col.key} className="px-2.5 py-2.5 text-right">{footerTotals.newLeadCount}</td>;
                    case 'quotingCount':
                      return <td key={col.key} className="px-2.5 py-2.5 text-right">{footerTotals.quotingCount}</td>;
                    case 'quoteSentCount':
                      return <td key={col.key} className="px-2.5 py-2.5 text-right">{footerTotals.quoteSentCount}</td>;
                    case 'overdueCount':
                      return <td key={col.key} className="px-2.5 py-2.5 text-right text-rose-700">{footerTotals.overdueCount}</td>;
                    case 'wonCount':
                      return <td key={col.key} className="px-2.5 py-2.5 text-right text-emerald-800">{footerTotals.wonCount}</td>;
                    case 'lostCount':
                      return <td key={col.key} className="px-2.5 py-2.5 text-right">{footerTotals.lostCount}</td>;
                    case 'winRatePct':
                      return <td key={col.key} className="px-3 py-2.5 text-right">{footerTotals.winRateText}</td>;
                    case 'shareOfClassifiedPct':
                      return <td key={col.key} className="px-3 py-2.5 text-right">—</td>;
                    default:
                      return null;
                  }
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {colModalOpen && (
        <ReportColumnCustomizerModal
          open={colModalOpen}
          title="Tùy chỉnh cột — Bảng Mặt hàng Toàn Trung"
          allColumns={PRODUCT_REPORT_COLUMNS}
          selectedKeys={colCfg.selectedKeys}
          defaultKeys={PRODUCT_DEFAULT_COL_KEYS}
          presets={colCfg.presets}
          onSelectPreset={colCfg.selectPreset}
          onSavePreset={colCfg.savePreset}
          onDeletePreset={colCfg.deletePreset}
          onApply={colCfg.applyKeys}
          onClose={() => setColModalOpen(false)}
        />
      )}
    </div>
  );
}
