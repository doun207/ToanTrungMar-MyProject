'use client';

import React, { useState } from 'react';
import { Calculator, Search } from 'lucide-react';
import type { M04ResultsReportDto } from '@toantrung/contracts';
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

export type ReconcileTabKey = 'website' | 'channel' | 'campaign';

const CHANNEL_REPORT_COLUMNS: ReportColumnDef[] = [
  { key: 'channel', label: 'Kênh Marketing', group: 'Định danh kênh', locked: true },
  { key: 'leadCount', label: 'Tiếp nhận', group: 'Phễu Khách hàng', align: 'right' },
  { key: 'validCount', label: 'Hợp lệ', group: 'Phễu Khách hàng', align: 'right' },
  { key: 'shareOfValidPct', label: 'Tỷ trọng hợp lệ', group: 'Phễu Khách hàng', align: 'right' },
  { key: 'quotedCount', label: 'Đã báo giá', group: 'Báo giá & Chốt đơn', align: 'right' },
  { key: 'wonCount', label: 'Chốt / Tỷ lệ', group: 'Báo giá & Chốt đơn', align: 'right' },
];
const CHANNEL_DEFAULT_COL_KEYS = CHANNEL_REPORT_COLUMNS.map((c) => c.key);
const CHANNEL_BUILT_IN_PRESETS: ReportColumnPreset[] = [
  {
    id: 'boss_channel_summary',
    name: 'Nộp Sếp (Kênh hiệu quả)',
    keys: ['channel', 'validCount', 'shareOfValidPct', 'wonCount'],
    builtIn: true,
  },
];

const CAMPAIGN_REPORT_COLUMNS: ReportColumnDef[] = [
  { key: 'campaignName', label: 'Chiến dịch', group: 'Định danh Chiến dịch', locked: true },
  { key: 'websiteDomain', label: 'Website gắn', group: 'Định danh Chiến dịch' },
  { key: 'adCost', label: 'Chi phí', group: 'Chi phí & Hiệu suất Ads', align: 'right' },
  { key: 'clicks', label: 'Clicks', group: 'Chi phí & Hiệu suất Ads', align: 'right' },
  { key: 'validAttributedAdLeadCount', label: 'Lead từ Ads', group: 'Chuyển đổi & Kết quả', align: 'right' },
  { key: 'costPerValidAdLead', label: 'CPL Ads', group: 'Chi phí & Hiệu suất Ads', align: 'right' },
  { key: 'wonLeadCount', label: 'Chốt', group: 'Chuyển đổi & Kết quả', align: 'right' },
];
const CAMPAIGN_DEFAULT_COL_KEYS = CAMPAIGN_REPORT_COLUMNS.map((c) => c.key);
const CAMPAIGN_BUILT_IN_PRESETS: ReportColumnPreset[] = [
  {
    id: 'boss_campaign_summary',
    name: 'Nộp Sếp (Chi phí & Chốt)',
    keys: ['campaignName', 'websiteDomain', 'adCost', 'validAttributedAdLeadCount', 'costPerValidAdLead', 'wonLeadCount'],
    builtIn: true,
  },
];

export interface RatioMetricOption {
  key: string;
  label: string;
  kind: 'vnd' | 'count';
}

export const RECONCILE_TABS: Array<{ key: ReconcileTabKey; label: string }> = [
  { key: 'website', label: 'Theo Website' },
  { key: 'channel', label: 'Theo Kênh Marketing' },
  { key: 'campaign', label: 'Theo Chiến dịch' },
];

export interface ReportsReconcileSectionProps {
  data: M04ResultsReportDto;
  reconcileSearch: string;
  setReconcileSearch: (val: string) => void;
  ratioCalcOpen: boolean;
  setRatioCalcOpen: React.Dispatch<React.SetStateAction<boolean>>;
  tabListId: string;
  activeTab: ReconcileTabKey;
  tabRefs: React.MutableRefObject<Record<ReconcileTabKey, HTMLButtonElement | null>>;
  handleSelectReconcileTab: (key: ReconcileTabKey) => void;
  handleTabKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => void;
  selectedNumOpt: RatioMetricOption;
  selectedDenOpt: RatioMetricOption;
  setRatioNumKey: (val: string) => void;
  setRatioDenKey: (val: string) => void;
  ratioOptions: RatioMetricOption[];
  ratioAsPercent: boolean;
  setRatioAsPercent: (val: boolean) => void;
  getAriaSort: (col: string) => 'ascending' | 'descending' | 'none';
  handleSortClick: (col: string) => void;
  renderSortIcon: (col: string) => React.ReactNode;
  sortedWebsites: M04ResultsReportDto['tables']['byWebsite'];
  sortedChannels: M04ResultsReportDto['tables']['byChannel'];
  sortedCampaigns: M04ResultsReportDto['tables']['byCampaign'];
  handleQuickFilterWebsite: (website: string) => void;
  formatVnd: (val: number) => string;
  computeRowRatioLabel: (row: Record<string, unknown>) => string;
}

export function ReportsReconcileSection(props: ReportsReconcileSectionProps) {
  const {
    data,
    reconcileSearch,
    setReconcileSearch,
    ratioCalcOpen,
    setRatioCalcOpen,
    tabListId,
    activeTab,
    tabRefs,
    handleSelectReconcileTab,
    handleTabKeyDown,
    selectedNumOpt,
    selectedDenOpt,
    setRatioNumKey,
    setRatioDenKey,
    ratioOptions,
    ratioAsPercent,
    setRatioAsPercent,
    getAriaSort,
    handleSortClick,
    renderSortIcon,
    sortedWebsites,
    sortedChannels,
    sortedCampaigns,
    handleQuickFilterWebsite,
    formatVnd,
    computeRowRatioLabel,
  } = props;

  const [colModalOpen, setColModalOpen] = useState(false);
  const [copiedTable, setCopiedTable] = useState(false);

  const channelColCfg = useReportColumnConfig(
    'tt_m04_reconcile_channel_cols_v1',
    CHANNEL_REPORT_COLUMNS,
    CHANNEL_DEFAULT_COL_KEYS,
    CHANNEL_BUILT_IN_PRESETS,
  );
  const campaignColCfg = useReportColumnConfig(
    'tt_m04_reconcile_campaign_cols_v1',
    CAMPAIGN_REPORT_COLUMNS,
    CAMPAIGN_DEFAULT_COL_KEYS,
    CAMPAIGN_BUILT_IN_PRESETS,
  );

  const isChannelTab = activeTab === 'channel';
  const activeColCfg = isChannelTab ? channelColCfg : campaignColCfg;
  const activeAllColumns = isChannelTab ? CHANNEL_REPORT_COLUMNS : CAMPAIGN_REPORT_COLUMNS;
  const activeDefaultKeys = isChannelTab ? CHANNEL_DEFAULT_COL_KEYS : CAMPAIGN_DEFAULT_COL_KEYS;

  const extractReconcileRecords = () => {
    if (isChannelTab) {
      return extractSelectedReportRows(channelColCfg.orderedColumns, sortedChannels, (c, key) => {
        switch (key) {
          case 'channel':
            return c.channel;
          case 'leadCount':
            return c.leadCount;
          case 'validCount':
            return c.validCount;
          case 'shareOfValidPct':
            return c.shareOfValidPct !== null && c.shareOfValidPct !== undefined
              ? `${c.shareOfValidPct}%`
              : '—';
          case 'quotedCount':
            return c.quotedCount;
          case 'wonCount':
            return `${c.wonCount} (${
              c.winRatePct !== null && c.winRatePct !== undefined ? `${c.winRatePct}%` : '—'
            })`;
          default:
            return '—';
        }
      });
    }
    return extractSelectedReportRows(
      campaignColCfg.orderedColumns,
      sortedCampaigns ?? [],
      (camp, key) => {
        switch (key) {
          case 'campaignName':
            return camp.campaignName;
          case 'websiteDomain':
            return camp.websiteDomain || 'Dùng chung';
          case 'adCost':
            return camp.adCost !== null ? formatVnd(camp.adCost) : '—';
          case 'clicks':
            return camp.clicks.toLocaleString('vi-VN');
          case 'validAttributedAdLeadCount':
            return camp.validAttributedAdLeadCount;
          case 'costPerValidAdLead':
            return camp.costPerValidAdLead !== null ? formatVnd(camp.costPerValidAdLead) : '—';
          case 'wonLeadCount':
            return camp.wonLeadCount;
          default:
            return '—';
        }
      },
    );
  };

  return (
                <div className="rounded-[16px] border border-slate-200 bg-white shadow-xs overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/70">
                    <div>
                      <h2 className="text-sm font-bold text-[#0F172A]">Đối chiếu nguồn &amp; hiệu quả</h2>
                      {data.metrics.adReconciliationNote && (
                        <p className="text-xs text-slate-500 mt-0.5">
                          {data.metrics.adReconciliationNote}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={reconcileSearch}
                          onChange={(e) => setReconcileSearch(e.target.value)}
                          placeholder="Tìm website, kênh, chiến dịch..."
                          className="h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-400 w-48 sm:w-56"
                        />
                      </div>

                      <button
                        type="button"
                        aria-pressed={ratioCalcOpen}
                        onClick={() => setRatioCalcOpen((v) => !v)}
                        className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                          ratioCalcOpen
                            ? 'bg-emerald-600 border-emerald-600 text-white shadow-2xs'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Calculator className="w-3.5 h-3.5" />
                        <span>{ratioCalcOpen ? 'Đang bật Tính Nhanh' : 'Tính Nhanh'}</span>
                      </button>

                      <div
                        role="tablist"
                        aria-labelledby={tabListId}
                        className="flex flex-wrap gap-1"
                      >
                        <span id={tabListId} className="sr-only">
                          Chọn nhóm đối chiếu
                        </span>
                        {RECONCILE_TABS.map((t, idx) => {
                          const selected = activeTab === t.key;
                          return (
                            <button
                              key={t.key}
                              ref={(el) => {
                                tabRefs.current[t.key] = el;
                              }}
                              type="button"
                              role="tab"
                              id={`reconcile-tab-${t.key}`}
                              aria-selected={selected}
                              aria-controls={`reconcile-panel-${t.key}`}
                              tabIndex={selected ? 0 : -1}
                              onClick={() => handleSelectReconcileTab(t.key)}
                              onKeyDown={(e) => handleTabKeyDown(e, idx)}
                              className={`h-8 px-3 rounded-lg text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                                selected
                                  ? 'bg-[#0B1D48] text-white'
                                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              {t.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {(activeTab === 'channel' || activeTab === 'campaign') && (
                    <ReportSelectedExtractToolbar
                      totalColsCount={activeAllColumns.length}
                      selectedCols={activeColCfg.orderedColumns}
                      presets={activeColCfg.presets}
                      activePresetId={activeColCfg.activePresetId}
                      onSelectPreset={activeColCfg.selectPreset}
                      onOpenCustomizer={() => setColModalOpen(true)}
                      onCopyTable={() => {
                        void copySelectedReportTable(
                          activeColCfg.orderedColumns,
                          extractReconcileRecords(),
                        ).then((ok) => {
                          if (ok) {
                            setCopiedTable(true);
                            window.setTimeout(() => setCopiedTable(false), 2400);
                          }
                        });
                      }}
                      copiedFeedback={copiedTable}
                      onDownloadCsv={() =>
                        downloadSelectedReportCsv(
                          isChannelTab
                            ? 'bao-cao-kenh-marketing.csv'
                            : 'bao-cao-chien-dich-ads.csv',
                          activeColCfg.orderedColumns,
                          extractReconcileRecords(),
                        )
                      }
                      hasRows={
                        isChannelTab
                          ? sortedChannels.length > 0
                          : (sortedCampaigns ?? []).length > 0
                      }
                    />
                  )}

                  {/* Thanh tính tỷ lệ A ÷ B */}
                  {ratioCalcOpen && (
                    <div className="px-4 py-2.5 bg-blue-50/60 border-b border-blue-100 flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-[#1E3A8A]">Cột tính thêm:</span>
                      <select
                        value={selectedNumOpt.key}
                        onChange={(e) => setRatioNumKey(e.target.value)}
                        aria-label="Tử số A"
                        className="h-8 px-2 rounded-lg border border-blue-200 bg-white text-slate-800 font-medium"
                      >
                        {ratioOptions.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <span className="font-bold text-slate-500">÷</span>
                      <select
                        value={selectedDenOpt.key}
                        onChange={(e) => setRatioDenKey(e.target.value)}
                        aria-label="Mẫu số B"
                        className="h-8 px-2 rounded-lg border border-blue-200 bg-white text-slate-800 font-medium"
                      >
                        {ratioOptions.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <label className="inline-flex items-center gap-1.5 ml-1 px-2 py-1 rounded-lg bg-white border border-blue-200 cursor-pointer font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={ratioAsPercent}
                          onChange={(e) => setRatioAsPercent(e.target.checked)}
                        />
                        <span>Hiển thị %</span>
                      </label>
                    </div>
                  )}

                  <div
                    role="tabpanel"
                    id={`reconcile-panel-${activeTab}`}
                    aria-labelledby={`reconcile-tab-${activeTab}`}
                    tabIndex={0}
                    className="overflow-x-auto focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-300"
                  >
                    {activeTab === 'website' && (
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                          <tr>
                            <th className="px-4 py-2.5">Website nguồn</th>
                            <th className="px-3 py-2.5 text-right" aria-sort={getAriaSort('adCost')}>
                              <button
                                type="button"
                                onClick={() => handleSortClick('adCost')}
                                className="inline-flex items-center gap-1 hover:text-slate-900"
                              >
                                <span>Chi phí Ads</span>
                                {renderSortIcon('adCost')}
                              </button>
                            </th>
                            <th className="px-3 py-2.5 text-right" aria-sort={getAriaSort('lead')}>
                              <button
                                type="button"
                                onClick={() => handleSortClick('lead')}
                                className="inline-flex items-center gap-1 hover:text-slate-900"
                              >
                                <span>Tiếp nhận</span>
                                {renderSortIcon('lead')}
                              </button>
                            </th>
                            <th className="px-3 py-2.5 text-right" aria-sort={getAriaSort('valid')}>
                              <button
                                type="button"
                                onClick={() => handleSortClick('valid')}
                                className="inline-flex items-center gap-1 hover:text-slate-900"
                              >
                                <span>Hợp lệ</span>
                                {renderSortIcon('valid')}
                              </button>
                            </th>
                            <th className="px-3 py-2.5 text-right">Lead từ Ads</th>
                            <th className="px-3 py-2.5 text-right" aria-sort={getAriaSort('cpl')}>
                              <button
                                type="button"
                                onClick={() => handleSortClick('cpl')}
                                className="inline-flex items-center gap-1 hover:text-slate-900"
                              >
                                <span>CPL Ads</span>
                                {renderSortIcon('cpl')}
                              </button>
                            </th>
                            <th className="px-3 py-2.5 text-right" aria-sort={getAriaSort('won')}>
                              <button
                                type="button"
                                onClick={() => handleSortClick('won')}
                                className="inline-flex items-center gap-1 hover:text-slate-900"
                              >
                                <span>Chốt / Tỷ lệ</span>
                                {renderSortIcon('won')}
                              </button>
                            </th>
                            {ratioCalcOpen && (
                              <th className="px-3 py-2.5 text-right text-[#1E3A8A]">
                                {selectedNumOpt.label} ÷ {selectedDenOpt.label}
                              </th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 tabular-nums">
                          {sortedWebsites.length === 0 ? (
                            <tr>
                              <td
                                colSpan={ratioCalcOpen ? 8 : 7}
                                className="px-4 py-8 text-center text-xs text-slate-500"
                              >
                                Không có dữ liệu website khớp bộ lọc.
                              </td>
                            </tr>
                          ) : (
                            sortedWebsites.map((w) => (
                              <tr key={w.website} className="hover:bg-slate-50">
                                <td className="px-4 py-2.5 font-medium text-slate-800">
                                  {!w.isUnclassifiedWebsite ? (
                                    <button
                                      type="button"
                                      onClick={() => handleQuickFilterWebsite(w.website)}
                                      className="hover:text-blue-700 hover:underline text-left"
                                      title="Lọc nhanh báo cáo theo website này"
                                    >
                                      {w.website}
                                    </button>
                                  ) : (
                                    <span>{w.website}</span>
                                  )}
                                </td>
                                <td className="px-3 py-2.5 text-right text-slate-700">
                                  {w.adCost !== null && w.adCost !== undefined
                                    ? formatVnd(w.adCost)
                                    : '—'}
                                </td>
                                <td className="px-3 py-2.5 text-right text-slate-700">
                                  {w.leadCount}
                                </td>
                                <td className="px-3 py-2.5 text-right font-semibold text-indigo-700">
                                  {w.validCount}
                                </td>
                                <td className="px-3 py-2.5 text-right text-slate-700">
                                  {w.adLeadCount}
                                </td>
                                <td className="px-3 py-2.5 text-right font-semibold text-blue-700">
                                  {w.cpl !== null ? formatVnd(w.cpl) : '—'}
                                </td>
                                <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                                  {w.wonCount}
                                  <span className="text-xs font-normal text-slate-500 ml-1">
                                    (
                                    {w.winRatePct !== null && w.winRatePct !== undefined
                                      ? `${w.winRatePct}%`
                                      : '—'}
                                    )
                                  </span>
                                </td>
                                {ratioCalcOpen && (
                                  <td className="px-3 py-2.5 text-right font-bold text-[#1E3A8A] bg-blue-50/40">
                                    {computeRowRatioLabel(w as unknown as Record<string, unknown>)}
                                  </td>
                                )}
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    )}

                    {activeTab === 'channel' && (
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                          <tr>
                            {channelColCfg.orderedColumns.map((col) => {
                              switch (col.key) {
                                case 'channel':
                                  return (
                                    <th key={col.key} className="px-4 py-2.5">
                                      Kênh Marketing
                                    </th>
                                  );
                                case 'leadCount':
                                  return (
                                    <th
                                      key={col.key}
                                      className="px-3 py-2.5 text-right"
                                      aria-sort={getAriaSort('lead')}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleSortClick('lead')}
                                        className="inline-flex items-center gap-1 hover:text-slate-900"
                                      >
                                        <span>Tiếp nhận</span>
                                        {renderSortIcon('lead')}
                                      </button>
                                    </th>
                                  );
                                case 'validCount':
                                  return (
                                    <th
                                      key={col.key}
                                      className="px-3 py-2.5 text-right"
                                      aria-sort={getAriaSort('valid')}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleSortClick('valid')}
                                        className="inline-flex items-center gap-1 hover:text-slate-900"
                                      >
                                        <span>Hợp lệ</span>
                                        {renderSortIcon('valid')}
                                      </button>
                                    </th>
                                  );
                                case 'shareOfValidPct':
                                  return (
                                    <th key={col.key} className="px-3 py-2.5 text-right">
                                      Tỷ trọng hợp lệ
                                    </th>
                                  );
                                case 'quotedCount':
                                  return (
                                    <th
                                      key={col.key}
                                      className="px-3 py-2.5 text-right"
                                      aria-sort={getAriaSort('quoted')}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleSortClick('quoted')}
                                        className="inline-flex items-center gap-1 hover:text-slate-900"
                                      >
                                        <span>Đã báo giá</span>
                                        {renderSortIcon('quoted')}
                                      </button>
                                    </th>
                                  );
                                case 'wonCount':
                                  return (
                                    <th
                                      key={col.key}
                                      className="px-3 py-2.5 text-right"
                                      aria-sort={getAriaSort('won')}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleSortClick('won')}
                                        className="inline-flex items-center gap-1 hover:text-slate-900"
                                      >
                                        <span>Chốt / Tỷ lệ</span>
                                        {renderSortIcon('won')}
                                      </button>
                                    </th>
                                  );
                                default:
                                  return null;
                              }
                            })}
                            {ratioCalcOpen && (
                              <th className="px-3 py-2.5 text-right text-[#1E3A8A]">
                                {selectedNumOpt.label} ÷ {selectedDenOpt.label}
                              </th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 tabular-nums">
                          {sortedChannels.length === 0 ? (
                            <tr>
                              <td
                                colSpan={
                                  channelColCfg.orderedColumns.length + (ratioCalcOpen ? 1 : 0)
                                }
                                className="px-4 py-8 text-center text-xs text-slate-500"
                              >
                                Không có dữ liệu kênh Marketing khớp bộ lọc.
                              </td>
                            </tr>
                          ) : (
                            sortedChannels.map((c) => (
                              <tr key={c.channel} className="hover:bg-slate-50">
                                {channelColCfg.orderedColumns.map((col) => {
                                  switch (col.key) {
                                    case 'channel':
                                      return (
                                        <td key={col.key} className="px-4 py-2.5 font-medium text-slate-800">
                                          {c.channel}
                                        </td>
                                      );
                                    case 'leadCount':
                                      return (
                                        <td key={col.key} className="px-3 py-2.5 text-right text-slate-700">
                                          {c.leadCount}
                                        </td>
                                      );
                                    case 'validCount':
                                      return (
                                        <td
                                          key={col.key}
                                          className="px-3 py-2.5 text-right font-semibold text-indigo-700"
                                        >
                                          {c.validCount}
                                        </td>
                                      );
                                    case 'shareOfValidPct':
                                      return (
                                        <td key={col.key} className="px-3 py-2.5 text-right text-slate-600">
                                          {c.shareOfValidPct !== null && c.shareOfValidPct !== undefined
                                            ? `${c.shareOfValidPct}%`
                                            : '—'}
                                        </td>
                                      );
                                    case 'quotedCount':
                                      return (
                                        <td key={col.key} className="px-3 py-2.5 text-right text-slate-700">
                                          {c.quotedCount}
                                        </td>
                                      );
                                    case 'wonCount':
                                      return (
                                        <td
                                          key={col.key}
                                          className="px-3 py-2.5 text-right font-semibold text-emerald-700"
                                        >
                                          {c.wonCount}
                                          <span className="text-xs font-normal text-slate-500 ml-1">
                                            (
                                            {c.winRatePct !== null && c.winRatePct !== undefined
                                              ? `${c.winRatePct}%`
                                              : '—'}
                                            )
                                          </span>
                                        </td>
                                      );
                                    default:
                                      return null;
                                  }
                                })}
                                {ratioCalcOpen && (
                                  <td className="px-3 py-2.5 text-right font-bold text-[#1E3A8A] bg-blue-50/40">
                                    {computeRowRatioLabel(c as unknown as Record<string, unknown>)}
                                  </td>
                                )}
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    )}

                    {activeTab === 'campaign' && (
                      <table className="w-full text-sm text-left">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                          <tr>
                            {campaignColCfg.orderedColumns.map((col) => {
                              switch (col.key) {
                                case 'campaignName':
                                  return (
                                    <th key={col.key} className="px-4 py-2.5">
                                      Chiến dịch
                                    </th>
                                  );
                                case 'websiteDomain':
                                  return (
                                    <th key={col.key} className="px-3 py-2.5">
                                      Website gắn
                                    </th>
                                  );
                                case 'adCost':
                                  return (
                                    <th
                                      key={col.key}
                                      className="px-3 py-2.5 text-right"
                                      aria-sort={getAriaSort('adCost')}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleSortClick('adCost')}
                                        className="inline-flex items-center gap-1 hover:text-slate-900"
                                      >
                                        <span>Chi phí</span>
                                        {renderSortIcon('adCost')}
                                      </button>
                                    </th>
                                  );
                                case 'clicks':
                                  return (
                                    <th
                                      key={col.key}
                                      className="px-3 py-2.5 text-right"
                                      aria-sort={getAriaSort('clicks')}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleSortClick('clicks')}
                                        className="inline-flex items-center gap-1 hover:text-slate-900"
                                      >
                                        <span>Clicks</span>
                                        {renderSortIcon('clicks')}
                                      </button>
                                    </th>
                                  );
                                case 'validAttributedAdLeadCount':
                                  return (
                                    <th
                                      key={col.key}
                                      className="px-3 py-2.5 text-right"
                                      aria-sort={getAriaSort('valid')}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleSortClick('valid')}
                                        className="inline-flex items-center gap-1 hover:text-slate-900"
                                      >
                                        <span>Lead từ Ads</span>
                                        {renderSortIcon('valid')}
                                      </button>
                                    </th>
                                  );
                                case 'costPerValidAdLead':
                                  return (
                                    <th
                                      key={col.key}
                                      className="px-3 py-2.5 text-right"
                                      aria-sort={getAriaSort('cpl')}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleSortClick('cpl')}
                                        className="inline-flex items-center gap-1 hover:text-slate-900"
                                      >
                                        <span>CPL Ads</span>
                                        {renderSortIcon('cpl')}
                                      </button>
                                    </th>
                                  );
                                case 'wonLeadCount':
                                  return (
                                    <th
                                      key={col.key}
                                      className="px-3 py-2.5 text-right"
                                      aria-sort={getAriaSort('won')}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleSortClick('won')}
                                        className="inline-flex items-center gap-1 hover:text-slate-900"
                                      >
                                        <span>Chốt</span>
                                        {renderSortIcon('won')}
                                      </button>
                                    </th>
                                  );
                                default:
                                  return null;
                              }
                            })}
                            {ratioCalcOpen && (
                              <th className="px-3 py-2.5 text-right text-[#1E3A8A]">
                                {selectedNumOpt.label} ÷ {selectedDenOpt.label}
                              </th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 tabular-nums">
                          {(sortedCampaigns ?? []).length === 0 ? (
                            <tr>
                              <td
                                colSpan={
                                  campaignColCfg.orderedColumns.length + (ratioCalcOpen ? 1 : 0)
                                }
                                className="px-4 py-8 text-center text-xs text-slate-500"
                              >
                                Không có chiến dịch phù hợp trong phạm vi đang chọn.
                              </td>
                            </tr>
                          ) : (
                            (sortedCampaigns ?? []).map((camp) => (
                              <tr key={camp.campaignId} className="hover:bg-slate-50">
                                {campaignColCfg.orderedColumns.map((col) => {
                                  switch (col.key) {
                                    case 'campaignName':
                                      return (
                                        <td key={col.key} className="px-4 py-2.5">
                                          <div className="font-medium text-slate-800">
                                            {camp.campaignName}
                                          </div>
                                          <div className="text-[11px] text-slate-500">
                                            {camp.attributionStatus === 'MULTI_WEBSITE_UNSPLIT'
                                              ? 'Chạy chung nhiều website'
                                              : camp.attributionStatus === 'UNATTRIBUTED'
                                                ? 'Chưa rõ tên miền đích'
                                                : camp.platform === 'google_ads'
                                                  ? 'Google Ads'
                                                  : camp.platform}
                                          </div>
                                        </td>
                                      );
                                    case 'websiteDomain':
                                      return (
                                        <td key={col.key} className="px-3 py-2.5 text-xs text-slate-600">
                                          {camp.websiteDomain || 'Dùng chung'}
                                        </td>
                                      );
                                    case 'adCost':
                                      return (
                                        <td
                                          key={col.key}
                                          className="px-3 py-2.5 text-right font-semibold text-slate-900"
                                        >
                                          {camp.adCost !== null ? formatVnd(camp.adCost) : '—'}
                                        </td>
                                      );
                                    case 'clicks':
                                      return (
                                        <td key={col.key} className="px-3 py-2.5 text-right text-slate-700">
                                          {camp.clicks.toLocaleString('vi-VN')}
                                        </td>
                                      );
                                    case 'validAttributedAdLeadCount':
                                      return (
                                        <td
                                          key={col.key}
                                          className="px-3 py-2.5 text-right font-semibold text-indigo-700"
                                        >
                                          {camp.validAttributedAdLeadCount}
                                        </td>
                                      );
                                    case 'costPerValidAdLead':
                                      return (
                                        <td
                                          key={col.key}
                                          className="px-3 py-2.5 text-right font-semibold text-blue-700"
                                        >
                                          {camp.costPerValidAdLead !== null
                                            ? formatVnd(camp.costPerValidAdLead)
                                            : '—'}
                                        </td>
                                      );
                                    case 'wonLeadCount':
                                      return (
                                        <td
                                          key={col.key}
                                          className="px-3 py-2.5 text-right font-semibold text-emerald-700"
                                        >
                                          {camp.wonLeadCount}
                                        </td>
                                      );
                                    default:
                                      return null;
                                  }
                                })}
                                {ratioCalcOpen && (
                                  <td className="px-3 py-2.5 text-right font-bold text-[#1E3A8A] bg-blue-50/40">
                                    {computeRowRatioLabel(
                                      camp as unknown as Record<string, unknown>,
                                    )}
                                  </td>
                                )}
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>

                  <ReportColumnCustomizerModal
                    open={colModalOpen}
                    title={
                      isChannelTab
                        ? 'Tùy chỉnh cột — Đối chiếu theo Kênh Marketing'
                        : 'Tùy chỉnh cột — Đối chiếu theo Chiến dịch'
                    }
                    allColumns={activeAllColumns}
                    selectedKeys={activeColCfg.selectedKeys}
                    defaultKeys={activeDefaultKeys}
                    presets={activeColCfg.presets}
                    onSelectPreset={activeColCfg.selectPreset}
                    onSavePreset={activeColCfg.savePreset}
                    onDeletePreset={activeColCfg.deletePreset}
                    onApply={activeColCfg.applyKeys}
                    onClose={() => setColModalOpen(false)}
                  />
                </div>
  );
}
