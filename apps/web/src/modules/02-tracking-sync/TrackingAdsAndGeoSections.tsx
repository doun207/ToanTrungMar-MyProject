'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { AlertCircle, ArrowUpDown, ExternalLink, Eye, Search } from 'lucide-react';
import {
  UI_VOCABULARY,
  type M02AdsSectionDto,
  type M02CampaignRowDto,
  type M02TrafficInteractionDto,
} from '@toantrung/contracts';
import { AnimatedMetricNumber } from '@/components/common/AnimatedMetricNumber';
import { MktSpreadsheetCalcBar, type useMktExcelSelection } from '@/components/common/MktSpreadsheetCalcBar';
import {
  ActiveColumnFiltersBar,
  ColumnFilterHeader,
  useTableColumnFilters,
} from '@/components/common/TableColumnFilter';
import type { DashboardScopeState } from '@/core/dashboard/useDashboardScope';
import type { LineageMetricType } from '@/core/components/common/KpiAuditLineageDrawer';
import { AdsExcelTableSection } from './AdsExcelTableSection';

const MarketingChannelMixCard = dynamic(
  () => import('./MarketingTrafficChart').then((m) => m.MarketingChannelMixCard),
  { ssr: false },
);
const GoogleAdsDualMetricChart = dynamic(
  () => import('./GoogleAdsDualMetricChart').then((m) => m.GoogleAdsDualMetricChart),
  { ssr: false },
);

export interface TrackingChannelsSectionProps {
  channelRows: M02TrafficInteractionDto['charts']['channelRows'];
  sourceMediumRows: NonNullable<M02TrafficInteractionDto['charts']['sourceMediumRows']>;
  ga4ExcelCalc: ReturnType<typeof useMktExcelSelection>;
  searchTerm: string;
}

export function TrackingChannelsSection({
  channelRows,
  sourceMediumRows,
  ga4ExcelCalc,
  searchTerm,
}: TrackingChannelsSectionProps) {
  const [channelQuery, setChannelQuery] = useState('');
  const [smQuery, setSmQuery] = useState('');
  const qCh = (channelQuery.trim() || searchTerm).toLowerCase();
  const qSm = (smQuery.trim() || searchTerm).toLowerCase();
  const channelBaseRows = useMemo(
    () =>
      channelRows.filter(
        (r) =>
          !qCh ||
          r.channelLabel.toLowerCase().includes(qCh) ||
          (r.source || '').toLowerCase().includes(qCh) ||
          (r.medium || '').toLowerCase().includes(qCh),
      ),
    [channelRows, qCh],
  );
  const channelColFilter = useTableColumnFilters(channelBaseRows, {
    channelLabel: (r) => r.channelLabel,
    sourceMedium: (r) => `${r.source || '—'} / ${r.medium || '—'}`,
  });

  return (
            <div className="space-y-4">
              {channelRows.length > 0 && (
                <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
                  <MarketingChannelMixCard channels={channelRows} />
                </section>
              )}

              <section className="bg-white border border-slate-200/90 rounded-[12px] shadow-2xs overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Bảng Hiệu suất kênh GA4 ({channelColFilter.filteredRows.length})
                  </span>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={channelQuery}
                      onChange={(e) => setChannelQuery(e.target.value)}
                      placeholder="Tìm kênh hoặc nguồn..."
                      className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                </div>
                <MktSpreadsheetCalcBar
                  title="Bảng Hiệu suất kênh GA4"
                  excelMode={ga4ExcelCalc.excelMode}
                  onToggleExcelMode={ga4ExcelCalc.toggleExcelMode}
                  stats={ga4ExcelCalc.stats}
                  onClear={ga4ExcelCalc.clearSelection}
                />
                <ActiveColumnFiltersBar
                  filters={channelColFilter.filters}
                  labels={{
                    channelLabel: 'Kênh marketing',
                    sourceMedium: 'Nguồn / phương thức',
                  }}
                  onClearOne={(k) => channelColFilter.setColumnFilter(k, null)}
                  onClearAll={channelColFilter.clearAllFilters}
                />
                <div tabIndex={0} role="region" aria-label="Bảng theo kênh" className="overflow-x-auto">
                  <table className="w-full text-left border-separate border-spacing-0 text-xs [&_td]:border-r [&_td]:border-b [&_td]:border-slate-200/80 [&_th]:border-r [&_th]:border-b [&_th]:border-slate-200">
                    <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 sticky top-0">
                      <tr className="bg-slate-200/75 text-[10px] font-mono font-bold text-slate-500 select-none">
                        {['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((l) => (
                          <th key={`ch-col-${l}`} scope="col" className="py-1 px-2 text-center">{l}</th>
                        ))}
                      </tr>
                      <tr>
                        <th scope="col" className="py-2.5 px-4 font-semibold">
                          <ColumnFilterHeader
                            colKey="channelLabel"
                            label="Kênh marketing"
                            filters={channelColFilter.filters}
                            options={channelColFilter.getUniqueOptions('channelLabel')}
                            onChangeFilter={channelColFilter.setColumnFilter}
                          />
                        </th>
                        <th scope="col" className="py-2.5 px-3 font-semibold">
                          <ColumnFilterHeader
                            colKey="sourceMedium"
                            label="Nguồn / phương thức"
                            filters={channelColFilter.filters}
                            options={channelColFilter.getUniqueOptions('sourceMedium')}
                            onChangeFilter={channelColFilter.setColumnFilter}
                          />
                        </th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Phiên truy cập</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Phiên có tương tác</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Tỷ lệ tương tác</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Sự kiện biểu mẫu</th>
                        <th scope="col" className="py-2.5 px-4 font-semibold text-right">Lead CRM hợp lệ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {channelRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-500">
                            Chưa đủ dữ liệu kênh GA4 trong khoảng ngày đang chọn (hệ thống tự động đồng bộ liên tục mỗi 15 phút).
                          </td>
                        </tr>
                      ) : channelColFilter.filteredRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-slate-500">
                            Không có kênh marketing nào khớp bộ lọc đang chọn.
                          </td>
                        </tr>
                      ) : (
                        channelColFilter.filteredRows
                          .map((r) => (
                            <tr key={r.channelKey} className="odd:bg-white even:bg-slate-50/40 hover:bg-blue-50/30">
                              <th scope="row" className="py-3 px-4 font-semibold text-slate-900">
                                {r.channelLabel}
                              </th>
                              <td className="py-3 px-3 text-slate-600">
                                {r.source || '—'} / {r.medium || '—'}
                              </td>
                              <td
                                onClick={() => ga4ExcelCalc.toggleCell(`ch:${r.channelKey}:sess`, 'Phiên', r.sessions)}
                                className={`py-3 px-3 text-right font-semibold tabular-nums ${ga4ExcelCalc.cellClass(`ch:${r.channelKey}:sess`)}`}
                              >
                                {r.sessions.toLocaleString('vi-VN')}
                              </td>
                              <td
                                onClick={() => ga4ExcelCalc.toggleCell(`ch:${r.channelKey}:engS`, 'Phiên tương tác', r.engagedSessions)}
                                className={`py-3 px-3 text-right text-slate-600 tabular-nums ${ga4ExcelCalc.cellClass(`ch:${r.channelKey}:engS`)}`}
                              >
                                {r.engagedSessions !== null
                                  ? r.engagedSessions.toLocaleString('vi-VN')
                                  : '—'}
                              </td>
                              <td
                                onClick={() => ga4ExcelCalc.toggleCell(`ch:${r.channelKey}:engR`, 'Tỷ lệ tương tác', r.engagementRatePct)}
                                className={`py-3 px-3 text-right text-slate-600 tabular-nums ${ga4ExcelCalc.cellClass(`ch:${r.channelKey}:engR`)}`}
                              >
                                {r.engagementRatePct !== null ? `${r.engagementRatePct}%` : '—'}
                              </td>
                              <td
                                onClick={() => ga4ExcelCalc.toggleCell(`ch:${r.channelKey}:form`, 'Sự kiện form', r.formEvents)}
                                className={`py-3 px-3 text-right text-slate-600 tabular-nums ${ga4ExcelCalc.cellClass(`ch:${r.channelKey}:form`)}`}
                              >
                                {r.formEvents !== null && r.formEvents !== undefined
                                  ? r.formEvents.toLocaleString('vi-VN')
                                  : '—'}
                              </td>
                              <td
                                onClick={() => ga4ExcelCalc.toggleCell(`ch:${r.channelKey}:lead`, 'Lead CRM', r.validLeadCount)}
                                className={`py-3 px-4 text-right font-bold text-[#0F275C] tabular-nums ${ga4ExcelCalc.cellClass(`ch:${r.channelKey}:lead`)}`}
                              >
                                {r.validLeadCount}
                              </td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {sourceMediumRows.length > 0 && (
                <section className="bg-white border border-slate-200/90 rounded-[12px] shadow-2xs overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Chi tiết nguồn truy cập
                      </h3>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Phân tích theo cặp nguồn và phương thức truy cập
                      </p>
                    </div>
                    <div className="relative w-full sm:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={smQuery}
                        onChange={(e) => setSmQuery(e.target.value)}
                        placeholder="Tìm nguồn / phương thức..."
                        className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                      />
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th scope="col" className="py-2.5 px-4 font-semibold">Nguồn / Phương thức</th>
                          <th scope="col" className="py-2.5 px-3 font-semibold text-right">User mới</th>
                          <th scope="col" className="py-2.5 px-3 font-semibold text-right">Phiên</th>
                          <th scope="col" className="py-2.5 px-3 font-semibold text-right">Phiên tương tác</th>
                          <th scope="col" className="py-2.5 px-4 font-semibold text-right">Tỷ lệ tương tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sourceMediumRows
                          .filter(
                            (sm) => !qSm || sm.sourceMedium.toLowerCase().includes(qSm),
                          )
                          .map((sm) => (
                            <tr key={sm.sourceMedium} className="hover:bg-slate-50/70">
                              <th scope="row" className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                                {sm.sourceMedium}
                              </th>
                              <td className="py-2.5 px-3 text-right font-semibold text-emerald-700 tabular-nums">
                                {sm.newUsers.toLocaleString('vi-VN')}
                              </td>
                              <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                                {sm.sessions.toLocaleString('vi-VN')}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                                {sm.engagedSessions.toLocaleString('vi-VN')}
                              </td>
                              <td className="py-2.5 px-4 text-right text-slate-600 tabular-nums">
                                {sm.engagementRatePct !== null ? `${sm.engagementRatePct}%` : '—'}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>
  );
}

function splitUrlForDisplay(rawUrl: string): { host: string; path: string } {
  try {
    const u = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
    const host = u.hostname.replace(/^www\./, '');
    const path = `${u.pathname}${u.search}` || '/';
    return { host, path };
  } catch {
    const clean = rawUrl.replace(/^https?:\/\//i, '').replace(/^www\./i, '');
    const slashIdx = clean.indexOf('/');
    if (slashIdx === -1) return { host: clean, path: '/' };
    return { host: clean.slice(0, slashIdx), path: clean.slice(slashIdx) };
  }
}

export interface TrackingAdsAndGeoSectionsProps {
  activeSection: string;
  setActiveSection: (sec: 'ads_campaigns' | 'ads_daily') => void;
  data: M02TrafficInteractionDto | null;
  ads: M02AdsSectionDto | null | undefined;
  adsSeries: M02AdsSectionDto['series'];
  campTable: M02AdsSectionDto['campaigns'] | undefined;
  adsConnected: boolean;
  adsFallbackText: string;
  adsLoading: boolean;
  adsMetricPrimary: 'cost' | 'clicks' | 'impressions' | 'conversions';
  setAdsMetricPrimary: (m: 'cost' | 'clicks' | 'impressions' | 'conversions') => void;
  adsMetricSecondary: 'cost' | 'clicks' | 'impressions' | 'conversions';
  setAdsMetricSecondary: (m: 'cost' | 'clicks' | 'impressions' | 'conversions') => void;
  compareEnabled: boolean;
  scope: { websiteId?: string; preset: string };
  updateScope: (patch: Partial<DashboardScopeState>) => void;
  adsScopeMode: 'all' | 'website';
  setAdsScopeMode: React.Dispatch<React.SetStateAction<'all' | 'website'>>;
  setAdsPage: React.Dispatch<React.SetStateAction<number>>;
  searchTerm: string;
  canDirectDesign: boolean;
  briefSubmittingId: string | null;
  handleCreateCampaignBrief: (c: M02CampaignRowDto) => Promise<void>;
  setDrawerCampaign: (c: M02CampaignRowDto | null) => void;
  refreshing: boolean;
  loadData: (opts?: { manual?: boolean }) => Promise<void>;
  setAuditLineageMetric: React.Dispatch<React.SetStateAction<LineageMetricType | null>>;
  loading: boolean;
}

export function TrackingAdsAndGeoSections(props: TrackingAdsAndGeoSectionsProps) {
  const {
    activeSection,
    setActiveSection,
    data,
    ads,
    adsSeries,
    campTable,
    adsConnected,
    adsFallbackText,
    compareEnabled,
    scope,
    updateScope,
    adsScopeMode,
    setAdsScopeMode,
    setAdsPage,
    searchTerm,
    canDirectDesign,
    briefSubmittingId,
    handleCreateCampaignBrief,
    setDrawerCampaign,
    refreshing,
    loadData,
    setAuditLineageMetric,
    loading,
  } = props;

  const [adsLpCampFilter, setAdsLpCampFilter] = useState<string>('all');
  const [adsLpMetricFilter, setAdsLpMetricFilter] = useState<'all' | 'has_clicks' | 'has_conv'>('all');
  const [adsLpSort, setAdsLpSort] = useState<'cost_desc' | 'clicks_desc' | 'conv_desc'>('cost_desc');
  const [adsLpQuery, setAdsLpQuery] = useState<string>('');
  const [adsTermQuery, setAdsTermQuery] = useState<string>('');
  const [adsTermStatusFilter, setAdsTermStatusFilter] = useState<'ALL' | 'ADDED' | 'EXCLUDED'>('ALL');

  const scopedSelectedDomain = useMemo(() => {
    if (!scope.websiteId || scope.websiteId === 'all') return '';
    return (data?.scope.domain || scope.websiteId)
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split(/[/?#]/)[0];
  }, [data?.scope.domain, scope.websiteId]);

  const strictAdsLandingPages = useMemo(() => {
    const raw = ads?.breakdowns.landingPages || [];
    if (!scopedSelectedDomain) return raw;
    return raw.filter((lp) => {
      const urlClean = (lp.url || '').trim().toLowerCase();
      if (!urlClean) return false;
      try {
        const host = new URL(/^https?:\/\//i.test(urlClean) ? urlClean : `https://${urlClean}`)
          .hostname.replace(/^www\./, '')
          .toLowerCase();
        return host === scopedSelectedDomain || host.endsWith(`.${scopedSelectedDomain}`);
      } catch {
        const host = urlClean.replace(/^www\./, '').split(/[/?#]/)[0];
        return host === scopedSelectedDomain || host.endsWith(`.${scopedSelectedDomain}`);
      }
    });
  }, [ads?.breakdowns.landingPages, scopedSelectedDomain]);

  const adsLpCampaignOptions = useMemo(() => {
    const names = new Set<string>();
    for (const lp of strictAdsLandingPages) {
      if (lp.campaignName) names.add(lp.campaignName);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [strictAdsLandingPages]);

  const filteredAdsLandingPagesBase = useMemo(() => {
    const qLp = (adsLpQuery.trim() || searchTerm).toLowerCase();
    return strictAdsLandingPages
      .filter((lp) => {
        if (
          qLp &&
          !lp.url.toLowerCase().includes(qLp) &&
          !lp.campaignName.toLowerCase().includes(qLp)
        ) {
          return false;
        }
        if (adsLpCampFilter !== 'all' && lp.campaignName !== adsLpCampFilter) {
          return false;
        }
        if (adsLpMetricFilter === 'has_clicks' && (lp.clicks || 0) <= 0) {
          return false;
        }
        if (adsLpMetricFilter === 'has_conv' && (lp.conversions || 0) <= 0) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (adsLpSort === 'clicks_desc') return (b.clicks || 0) - (a.clicks || 0);
        if (adsLpSort === 'conv_desc') return (b.conversions || 0) - (a.conversions || 0);
        return (b.cost || 0) - (a.cost || 0);
      });
  }, [strictAdsLandingPages, adsLpQuery, searchTerm, adsLpCampFilter, adsLpMetricFilter, adsLpSort]);

  const adsLpAccessors = useMemo(
    () => ({
      url: (lp: NonNullable<M02AdsSectionDto['breakdowns']['landingPages']>[number]) => lp.url,
      campaignName: (lp: NonNullable<M02AdsSectionDto['breakdowns']['landingPages']>[number]) =>
        lp.campaignName,
    }),
    [],
  );
  const adsLpColFilter = useTableColumnFilters(filteredAdsLandingPagesBase, adsLpAccessors);

  const filteredAdsSearchTermsBase = useMemo(() => {
    const raw = ads?.breakdowns.searchTerms || [];
    const qSt = (adsTermQuery.trim() || searchTerm).toLowerCase();
    return raw.filter((st) => {
      if (
        qSt &&
        !st.searchTerm.toLowerCase().includes(qSt) &&
        !st.campaignName.toLowerCase().includes(qSt) &&
        !st.adGroupName.toLowerCase().includes(qSt)
      ) {
        return false;
      }
      if (adsTermStatusFilter !== 'ALL' && st.status !== adsTermStatusFilter) {
        return false;
      }
      return true;
    });
  }, [ads?.breakdowns.searchTerms, adsTermQuery, searchTerm, adsTermStatusFilter]);

  const adsTermAccessors = useMemo(
    () => ({
      searchTerm: (st: NonNullable<M02AdsSectionDto['breakdowns']['searchTerms']>[number]) =>
        st.searchTerm,
      status: (st: NonNullable<M02AdsSectionDto['breakdowns']['searchTerms']>[number]) =>
        st.status || 'Chưa thêm',
      campaignName: (st: NonNullable<M02AdsSectionDto['breakdowns']['searchTerms']>[number]) =>
        `${st.campaignName} · ${st.adGroupName}`,
    }),
    [],
  );
  const adsTermColFilter = useTableColumnFilters(filteredAdsSearchTermsBase, adsTermAccessors);

  return (
    <>

          {/* =============================================================== */}
          {/* SECTION 5: TẤT CẢ CHIẾN DỊCH GOOGLE ADS (SUMMARY MODE)          */}
          {/* =============================================================== */}
          {activeSection === 'ads_campaigns' && (
            <div className="space-y-4">
              {ads && (
                <div
                  className={`rounded-[12px] border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 ${ads.status === 'CONNECTED'
                    ? 'bg-blue-50/70 border-blue-200 text-slate-800'
                    : 'bg-amber-50/80 border-amber-200 text-amber-900'
                    }`}
                >
                  <div className="flex items-start gap-2">
                    <AlertCircle aria-hidden="true" className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">{ads.statusMessage}</p>
                      <p className="mt-0.5 text-slate-600">{ads.metrics.reconciliationNote}</p>
                    </div>
                  </div>
                  <Link
                    href="/settings"
                    className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A] hover:underline shrink-0"
                  >
                    <span>Kiểm tra kết nối</span>
                    <ExternalLink aria-hidden="true" className="w-3.5 h-3.5" />
                  </Link>
                </div>
              )}

              {/* 6 KPI Quảng cáo (~108px) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="min-h-[108px] bg-white border border-slate-200/90 rounded-[12px] p-4 shadow-2xs flex flex-col justify-between">
                  <span className="text-xs font-medium text-slate-600">Chi phí quảng cáo</span>
                  <div className="text-2xl font-bold text-slate-900 mt-1">
                    <AnimatedMetricNumber
                      value={ads?.metrics.cost}
                      format={(v) => `${Math.round(v).toLocaleString('vi-VN')} ₫`}
                      emptyText={adsFallbackText}
                    />
                  </div>
                  <span className="text-xs text-slate-500 mt-1">
                    Đơn vị {ads?.currencyCode || 'VND'}
                  </span>
                </div>

                <div className="min-h-[108px] bg-white border border-slate-200/90 rounded-[12px] p-4 shadow-2xs flex flex-col justify-between">
                  <span className="text-xs font-medium text-slate-600">Hiển thị</span>
                  <div className="text-2xl font-bold text-slate-900 mt-1">
                    <AnimatedMetricNumber
                      value={ads?.metrics.impressions}
                      emptyText={adsFallbackText}
                    />
                  </div>
                  <span className="text-xs text-slate-500 mt-1">Lượt hiển thị</span>
                </div>

                <div className="min-h-[108px] bg-white border border-slate-200/90 rounded-[12px] p-4 shadow-2xs flex flex-col justify-between">
                  <span className="text-xs font-medium text-slate-600">Click</span>
                  <div className="text-2xl font-bold text-slate-900 mt-1">
                    <AnimatedMetricNumber value={ads?.metrics.clicks} emptyText={adsFallbackText} />
                  </div>
                  <span className="text-xs text-slate-500 mt-1">
                    CPC trung bình:{' '}
                    <strong className="text-slate-700 tabular-nums">
                      {ads?.metrics.avgCpc !== null && ads?.metrics.avgCpc !== undefined
                        ? `${ads.metrics.avgCpc.toLocaleString('vi-VN')} ₫`
                        : adsFallbackText}
                    </strong>
                  </span>
                </div>

                <div className="min-h-[108px] bg-white border border-slate-200/90 rounded-[12px] p-4 shadow-2xs flex flex-col justify-between">
                  <span className="text-xs font-medium text-slate-600">CTR</span>
                  <div className="text-2xl font-bold text-slate-900 mt-1">
                    <AnimatedMetricNumber
                      value={ads?.metrics.ctrPct}
                      format={(v) => `${v.toFixed(2)}%`}
                      emptyText={adsFallbackText}
                    />
                  </div>
                  <span className="text-xs text-slate-500 mt-1">Lượt nhấp / Hiển thị</span>
                </div>

                <div className="min-h-[108px] bg-white border border-slate-200/90 rounded-[12px] p-4 shadow-2xs flex flex-col justify-between">
                  <span className="text-xs font-medium text-slate-600">Chuyển đổi quảng cáo</span>
                  <div className="text-2xl font-bold text-slate-900 mt-1">
                    <AnimatedMetricNumber
                      value={ads?.metrics.conversions}
                      format={(v) =>
                        Number.isInteger(v) ? v.toLocaleString('vi-VN') : v.toFixed(2)
                      }
                      emptyText={adsFallbackText}
                    />
                  </div>
                  <span className="text-xs text-slate-500 mt-1">
                    Ghi nhận từ Google Ads
                  </span>
                </div>

                <div className="min-h-[108px] bg-white border border-slate-200/90 rounded-[12px] p-4 shadow-2xs flex flex-col justify-between">
                  <span className="text-xs font-medium text-slate-600">Chi phí / chuyển đổi</span>
                  <div className="text-2xl font-bold text-slate-900 mt-1">
                    <AnimatedMetricNumber
                      value={ads?.metrics.costPerConversion}
                      format={(v) => `${Math.round(v).toLocaleString('vi-VN')} ₫`}
                      emptyText={adsFallbackText}
                    />
                  </div>
                  <span className="text-xs text-slate-500 mt-1">
                    CPL hợp lệ:{' '}
                    <strong className="text-[#0F275C] tabular-nums">
                      {ads?.metrics.costPerValidLead !== null &&
                        ads?.metrics.costPerValidLead !== undefined
                        ? `${ads.metrics.costPerValidLead.toLocaleString('vi-VN')} ₫`
                        : UI_VOCABULARY.fallbacks.insufficientData}
                    </strong>
                  </span>
                </div>
              </div>

              {/* Đối soát CRM */}
              <div className="rounded-[12px] bg-white border border-slate-200/90 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <span>
                    Lead từ quảng cáo:{' '}
                    <strong className="text-slate-900 tabular-nums">
                      {ads?.metrics.attributedLeadCount ?? 0}
                    </strong>
                  </span>
                  <span>
                    Lead quảng cáo hợp lệ:{' '}
                    <strong className="text-[#0F275C] tabular-nums">
                      {ads?.metrics.validAttributedLeadCount ?? 0}
                    </strong>
                  </span>
                  <span>
                    Chốt từ quảng cáo:{' '}
                    <strong className="text-emerald-700 tabular-nums">
                      {ads?.metrics.wonAttributedLeadCount ?? 0}
                    </strong>
                  </span>
                </div>
                <Link
                  href={`/leads?websiteId=${encodeURIComponent(scope.websiteId || 'all')}`}
                  className="text-[#1E3A8A] font-semibold hover:underline"
                >
                  Xem danh sách Lead →
                </Link>
              </div>

              {/* Biểu đồ 2 chỉ số chuẩn Google Ads */}
              <GoogleAdsDualMetricChart
                series={adsSeries}
                previousSeries={ads?.previousSeries}
                compareEnabled={compareEnabled}
                adsConnected={adsConnected}
                loading={loading && !data}
              />

              <AdsExcelTableSection
                campaigns={campTable?.rows || []}
                adsConnected={adsConnected}
                scopeWebsiteId={scope.websiteId || 'all'}
                scopeDateLabel={data ? `${data.scope.startDate} → ${data.scope.endDate}` : scope.preset}
                adsScopeMode={adsScopeMode}
                onChangeAdsScopeMode={(mode) => {
                  setAdsScopeMode(mode);
                  setAdsPage(1);
                }}
                searchTerm={searchTerm}
                canDirectDesign={canDirectDesign}
                briefSubmittingId={briefSubmittingId}
                onCreateBrief={(c) => void handleCreateCampaignBrief(c)}
                onOpenDrawer={(c) => setDrawerCampaign(c)}
                dateFrom={data?.scope.startDate}
                dateTo={data?.scope.endDate}
                controlledViewMode="summary"
                onChangeViewMode={(mode) =>
                  setActiveSection(mode === 'daily' ? 'ads_daily' : 'ads_campaigns')
                }
              />
            </div>
          )}

          {/* =============================================================== */}
          {/* SECTION 6: CHI PHÍ THEO NGÀY (DAILY MODE TRỰC TIẾP)             */}
          {/* =============================================================== */}
          {activeSection === 'ads_daily' && (
            <div className="space-y-4">
              {ads && ads.status !== 'CONNECTED' && (
                <div className="rounded-[12px] border bg-amber-50/80 border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-center justify-between gap-2">
                  <span>{ads.statusMessage}</span>
                  <Link href="/settings" className="font-semibold text-[#1E3A8A] hover:underline shrink-0">
                    Kiểm tra kết nối →
                  </Link>
                </div>
              )}

              <div className="rounded-[12px] bg-white border border-slate-200/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <span>
                    Tổng chi phí kỳ:{' '}
                    <strong className="text-slate-900 tabular-nums">
                      {ads?.metrics.cost !== null && ads?.metrics.cost !== undefined
                        ? `${Math.round(ads.metrics.cost).toLocaleString('vi-VN')} ₫`
                        : adsFallbackText}
                    </strong>
                  </span>
                  <span>
                    Click:{' '}
                    <strong className="text-slate-900 tabular-nums">
                      {ads?.metrics.clicks !== null && ads?.metrics.clicks !== undefined
                        ? ads.metrics.clicks.toLocaleString('vi-VN')
                        : adsFallbackText}
                    </strong>
                  </span>
                  <span>
                    Lead quảng cáo hợp lệ:{' '}
                    <strong className="text-[#0F275C] tabular-nums">
                      {ads?.metrics.validAttributedLeadCount ?? 0}
                    </strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('ads_campaigns')}
                  className="text-[#1E3A8A] font-semibold hover:underline"
                >
                  Xem chi phí &amp; hiệu suất Ads →
                </button>
              </div>

              <AdsExcelTableSection
                campaigns={campTable?.rows || []}
                adsConnected={adsConnected}
                scopeWebsiteId={scope.websiteId || 'all'}
                scopeDateLabel={data ? `${data.scope.startDate} → ${data.scope.endDate}` : scope.preset}
                adsScopeMode={adsScopeMode}
                onChangeAdsScopeMode={(mode) => {
                  setAdsScopeMode(mode);
                  setAdsPage(1);
                }}
                searchTerm={searchTerm}
                canDirectDesign={canDirectDesign}
                briefSubmittingId={briefSubmittingId}
                onCreateBrief={(c) => void handleCreateCampaignBrief(c)}
                onOpenDrawer={(c) => setDrawerCampaign(c)}
                dateFrom={data?.scope.startDate}
                dateTo={data?.scope.endDate}
                controlledViewMode="daily"
                onChangeViewMode={(mode) =>
                  setActiveSection(mode === 'summary' ? 'ads_campaigns' : 'ads_daily')
                }
              />
            </div>
          )}

          {/* =============================================================== */}
          {/* SECTION 6B: TRANG ĐÍCH QUẢNG CÁO                                */}
          {/* =============================================================== */}
          {activeSection === 'ads_landing_pages' && (
            <div className="space-y-4">
              {ads && ads.status !== 'CONNECTED' && (
                <div className="rounded-[12px] border bg-amber-50/80 border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-center justify-between gap-2">
                  <span>{ads.statusMessage}</span>
                  <Link href="/settings" className="font-semibold text-[#1E3A8A] hover:underline shrink-0">
                    Kiểm tra kết nối →
                  </Link>
                </div>
              )}

              <section className="bg-white border border-slate-200/90 rounded-[12px] shadow-2xs overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Trang đích quảng cáo ({strictAdsLandingPages.length})
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {scopedSelectedDomain
                        ? `Đang lọc riêng URL thuộc ${scopedSelectedDomain} (hỗ trợ lọc nhiều cột đồng thời)`
                        : 'Hiệu suất từng URL đích chạy Google Ads (hỗ trợ lọc nhiều cột đồng thời)'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div className="relative w-full sm:w-52">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={adsLpQuery}
                        onChange={(e) => setAdsLpQuery(e.target.value)}
                        placeholder="Tìm URL hoặc chiến dịch..."
                        className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                      />
                    </div>
                    <select
                      aria-label="Lọc theo Chiến dịch"
                      value={adsLpCampFilter}
                      onChange={(e) => setAdsLpCampFilter(e.target.value)}
                      className="h-8 max-w-[200px] px-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium"
                    >
                      <option value="all">Tất cả chiến dịch</option>
                      {adsLpCampaignOptions.map((cname) => (
                        <option key={cname} value={cname}>
                          {cname}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Lọc theo hiệu suất"
                      value={adsLpMetricFilter}
                      onChange={(e) =>
                        setAdsLpMetricFilter(e.target.value as 'all' | 'has_clicks' | 'has_conv')
                      }
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 font-medium"
                    >
                      <option value="all">Tất cả chỉ số</option>
                      <option value="has_clicks">Có lượt nhấp (&gt; 0)</option>
                      <option value="has_conv">Có chuyển đổi (&gt; 0)</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setAdsLpSort((prev) =>
                          prev === 'cost_desc'
                            ? 'clicks_desc'
                            : prev === 'clicks_desc'
                              ? 'conv_desc'
                              : 'cost_desc',
                        )
                      }
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5 text-[#1E3A8A]" />
                      <span>
                        {adsLpSort === 'cost_desc'
                          ? 'Chi phí giảm dần'
                          : adsLpSort === 'clicks_desc'
                            ? 'Click giảm dần'
                            : 'Chuyển đổi giảm dần'}
                      </span>
                    </button>
                  </div>
                </div>
                <div className="px-4 pt-2">
                  <ActiveColumnFiltersBar
                    filters={adsLpColFilter.filters}
                    labels={{
                      url: 'URL trang đích',
                      campaignName: 'Chiến dịch',
                    }}
                    onClearOne={(k) => adsLpColFilter.setColumnFilter(k, null)}
                    onClearAll={adsLpColFilter.clearAllFilters}
                  />
                </div>
                <div tabIndex={0} role="region" aria-label="Bảng Trang đích Google Ads" className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th scope="col" className="py-2.5 px-4 font-semibold min-w-[300px]">
                          <ColumnFilterHeader
                            colKey="url"
                            label="URL trang đích"
                            popoverWidthClass="w-[380px] sm:w-[460px]"
                            formatOptionLabel={(val) => {
                              const { host, path } = splitUrlForDisplay(val);
                              return (
                                <span className="block leading-tight">
                                  <span className="font-mono font-semibold text-slate-900 block">
                                    {path}
                                  </span>
                                  <span className="text-[10px] text-slate-400">{host}</span>
                                </span>
                              );
                            }}
                            filters={adsLpColFilter.filters}
                            options={adsLpColFilter.getUniqueOptions('url')}
                            onChangeFilter={adsLpColFilter.setColumnFilter}
                          />
                        </th>
                        <th scope="col" className="py-2.5 px-3 font-semibold">
                          <ColumnFilterHeader
                            colKey="campaignName"
                            label="Chiến dịch"
                            filters={adsLpColFilter.filters}
                            options={adsLpColFilter.getUniqueOptions('campaignName')}
                            onChangeFilter={adsLpColFilter.setColumnFilter}
                          />
                        </th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Lượt nhấp</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Hiển thị</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">CTR</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">CPC TB</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Chi phí</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Chuyển đổi</th>
                        <th scope="col" className="py-2.5 px-4 font-semibold text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(() => {
                        const rawLandingPages = strictAdsLandingPages;
                        const filteredLandingPages = adsLpColFilter.filteredRows;
                        if (rawLandingPages.length === 0) {
                          return (
                            <tr>
                              <td colSpan={9} className="py-8 px-4 text-center text-slate-600">
                                <div role="status" aria-live="polite" className="max-w-xl mx-auto space-y-2.5">
                                  <p>
                                    {ads?.breakdowns.landingPageAvailabilityNote ||
                                      'Chưa có dữ liệu trang đích Google Ads trong phạm vi đang chọn.'}
                                  </p>
                                  <div className="flex flex-wrap items-center justify-center gap-2">
                                    {ads?.breakdowns.dataState === 'SYNCING' && (
                                      <button
                                        type="button"
                                        onClick={() => void loadData({ manual: true })}
                                        disabled={refreshing}
                                        className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#172E6E] disabled:opacity-60 transition"
                                      >
                                        {refreshing ? 'Đang tải lại…' : 'Tải lại dữ liệu'}
                                      </button>
                                    )}
                                    {ads?.breakdowns.dataState === 'NO_ACTIVITY_IN_PERIOD' && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => updateScope({ preset: 'YESTERDAY' })}
                                          className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition"
                                        >
                                          Xem Hôm qua
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => updateScope({ preset: '7D' })}
                                          className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition"
                                        >
                                          Xem 7 ngày
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => updateScope({ preset: '30D' })}
                                          className="px-2.5 py-1 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#172E6E] transition"
                                        >
                                          Xem 30 ngày
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          );
                        }
                        if (filteredLandingPages.length === 0) {
                          return (
                            <tr>
                              <td colSpan={9} className="py-6 text-center text-slate-500">
                                Không có URL trang đích nào khớp với bộ lọc đang chọn.
                              </td>
                            </tr>
                          );
                        }
                        return filteredLandingPages.map((lp, idx) => {
                          const matchedCamp = (campTable?.rows || []).find(
                            (r) => r.campaignName === lp.campaignName,
                          );
                          const { host, path } = splitUrlForDisplay(lp.url);
                          return (
                            <tr key={`${lp.url}-${lp.campaignName}-${idx}`} className="hover:bg-slate-50/70">
                              <th scope="row" className="py-2.5 px-4 font-mono text-[11px] font-medium text-slate-900 min-w-[300px] max-w-[440px]">
                                <a
                                  href={lp.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[#1A73E8] hover:underline flex items-start gap-1.5 max-w-full"
                                  title={lp.url}
                                >
                                  <span className="min-w-0 leading-tight">
                                    <span className="block break-all font-semibold">{path}</span>
                                    <span className="block text-[10px] text-slate-400 font-normal">
                                      {host}
                                    </span>
                                  </span>
                                  <ExternalLink className="w-3 h-3 shrink-0 mt-0.5" />
                                </a>
                              </th>
                              <td className="py-2.5 px-3 text-slate-600 max-w-[200px] truncate" title={lp.campaignName}>
                                {lp.campaignName}
                              </td>
                              <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                                {lp.clicks.toLocaleString('vi-VN')}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                                {lp.impressions.toLocaleString('vi-VN')}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                                {lp.ctrPct !== null ? `${lp.ctrPct.toFixed(2)}%` : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                                {lp.avgCpc !== null ? `${Math.round(lp.avgCpc).toLocaleString('vi-VN')} ₫` : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-semibold text-slate-900 tabular-nums">
                                {Math.round(lp.cost).toLocaleString('vi-VN')} ₫
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-700 tabular-nums">
                                {Number.isInteger(lp.conversions)
                                  ? lp.conversions.toLocaleString('vi-VN')
                                  : lp.conversions.toFixed(2)}
                              </td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <a
                                    href={lp.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>Mở web</span>
                                  </a>
                                  {matchedCamp && (
                                    <button
                                      type="button"
                                      onClick={() => setDrawerCampaign(matchedCamp)}
                                      className="px-2 py-1 rounded-md border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-[11px] font-semibold text-[#1E3A8A] inline-flex items-center gap-1"
                                    >
                                      <Eye className="w-3 h-3" />
                                      <span>Chi tiết</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* =============================================================== */}
          {/* SECTION 6C: CỤM TỪ TÌM KIẾM THỰC TẾ                             */}
          {/* =============================================================== */}
          {activeSection === 'ads_search_terms' && (
            <div className="space-y-4">
              {ads && ads.status !== 'CONNECTED' && (
                <div className="rounded-[12px] border bg-amber-50/80 border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-center justify-between gap-2">
                  <span>{ads.statusMessage}</span>
                  <Link href="/settings" className="font-semibold text-[#1E3A8A] hover:underline shrink-0">
                    Kiểm tra kết nối →
                  </Link>
                </div>
              )}

              <section className="bg-white border border-slate-200/90 rounded-[12px] shadow-2xs overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Cụm từ tìm kiếm ({ads?.breakdowns.searchTerms?.length ?? 0})
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Truy vấn thực tế người dùng tìm trên Google dẫn tới nhấp quảng cáo
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div className="relative w-full sm:w-56">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={adsTermQuery}
                        onChange={(e) => setAdsTermQuery(e.target.value)}
                        placeholder="Tìm cụm từ hoặc chiến dịch..."
                        className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                      />
                    </div>
                    <select
                      aria-label="Lọc trạng thái cụm từ"
                      value={adsTermStatusFilter}
                      onChange={(e) =>
                        setAdsTermStatusFilter(e.target.value as 'ALL' | 'ADDED' | 'EXCLUDED')
                      }
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
                    >
                      <option value="ALL">Mọi trạng thái</option>
                      <option value="ADDED">Đã thêm (ADDED)</option>
                      <option value="EXCLUDED">Loại trừ (EXCLUDED)</option>
                    </select>
                  </div>
                </div>
                <div className="px-4 pt-2">
                  <ActiveColumnFiltersBar
                    filters={adsTermColFilter.filters}
                    labels={{
                      searchTerm: 'Cụm từ tìm kiếm',
                      status: 'Trạng thái',
                      campaignName: 'Nhóm QC / Chiến dịch',
                    }}
                    onClearOne={(k) => adsTermColFilter.setColumnFilter(k, null)}
                    onClearAll={adsTermColFilter.clearAllFilters}
                  />
                </div>
                <div tabIndex={0} role="region" aria-label="Bảng Cụm từ tìm kiếm Google Ads" className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th scope="col" className="py-2.5 px-4 font-semibold">
                          <ColumnFilterHeader
                            colKey="searchTerm"
                            label="Cụm từ tìm kiếm"
                            filters={adsTermColFilter.filters}
                            options={adsTermColFilter.getUniqueOptions('searchTerm')}
                            onChangeFilter={adsTermColFilter.setColumnFilter}
                          />
                        </th>
                        <th scope="col" className="py-2.5 px-3 font-semibold">
                          <ColumnFilterHeader
                            colKey="status"
                            label="Trạng thái"
                            filters={adsTermColFilter.filters}
                            options={adsTermColFilter.getUniqueOptions('status')}
                            onChangeFilter={adsTermColFilter.setColumnFilter}
                          />
                        </th>
                        <th scope="col" className="py-2.5 px-3 font-semibold">
                          <ColumnFilterHeader
                            colKey="campaignName"
                            label="Nhóm QC / Chiến dịch"
                            filters={adsTermColFilter.filters}
                            options={adsTermColFilter.getUniqueOptions('campaignName')}
                            onChangeFilter={adsTermColFilter.setColumnFilter}
                          />
                        </th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Hiển thị</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Lượt nhấp</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">CTR</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Chi phí</th>
                        <th scope="col" className="py-2.5 px-4 font-semibold text-right">Chuyển đổi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(ads?.breakdowns.searchTerms || []).length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 px-4 text-center text-slate-600">
                            <div role="status" aria-live="polite" className="max-w-xl mx-auto space-y-2.5">
                              <p>
                                {ads?.breakdowns.searchTermAvailabilityNote ||
                                  'Chưa có dữ liệu cụm từ tìm kiếm Google Ads trong phạm vi đang chọn.'}
                              </p>
                              <div className="flex flex-wrap items-center justify-center gap-2">
                                {ads?.breakdowns.dataState === 'SYNCING' && (
                                  <button
                                    type="button"
                                    onClick={() => void loadData({ manual: true })}
                                    disabled={refreshing}
                                    className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#172E6E] disabled:opacity-60 transition"
                                  >
                                    {refreshing ? 'Đang tải lại…' : 'Tải lại dữ liệu'}
                                  </button>
                                )}
                                {ads?.breakdowns.dataState === 'NO_ACTIVITY_IN_PERIOD' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => updateScope({ preset: 'YESTERDAY' })}
                                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition"
                                    >
                                      Xem Hôm qua
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => updateScope({ preset: '7D' })}
                                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition"
                                    >
                                      Xem 7 ngày
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => updateScope({ preset: '30D' })}
                                      className="px-2.5 py-1 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#172E6E] transition"
                                    >
                                      Xem 30 ngày
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : adsTermColFilter.filteredRows.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-6 text-center text-slate-500">
                            Không có cụm từ tìm kiếm nào khớp với bộ lọc đang chọn.
                          </td>
                        </tr>
                      ) : (
                        adsTermColFilter.filteredRows.map((st, idx) => (
                            <tr key={`${st.searchTerm}-${st.campaignName}-${idx}`} className="hover:bg-slate-50/70">
                              <th scope="row" className="py-2.5 px-4 font-semibold text-slate-900">
                                {st.searchTerm}
                              </th>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${st.status === 'ADDED'
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                      : st.status === 'EXCLUDED'
                                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                        : 'bg-slate-100 text-slate-600'
                                    }`}
                                >
                                  {st.status || 'Chưa thêm'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">
                                <div className="font-medium text-slate-800">{st.adGroupName}</div>
                                <div className="text-[11px] text-slate-500">{st.campaignName}</div>
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                                {st.impressions.toLocaleString('vi-VN')}
                              </td>
                              <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                                {st.clicks.toLocaleString('vi-VN')}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600 tabular-nums">
                                {st.ctrPct !== null ? `${st.ctrPct.toFixed(2)}%` : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-semibold text-slate-900 tabular-nums">
                                {Math.round(st.cost).toLocaleString('vi-VN')} ₫
                              </td>
                              <td className="py-2.5 px-4 text-right tabular-nums">
                                {Number.isInteger(st.conversions)
                                  ? st.conversions.toLocaleString('vi-VN')
                                  : st.conversions.toFixed(2)}
                              </td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
    </>
  );
}
