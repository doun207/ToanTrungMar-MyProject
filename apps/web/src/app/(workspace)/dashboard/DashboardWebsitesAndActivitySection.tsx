'use client';

import React, { memo, useMemo } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Globe,
  Layers,
  Sparkles,
} from 'lucide-react';
import type {
  ProductInsightRowDto,
  ReportsDashboardDto,
  WebsiteOverviewItemDto,
} from '@toantrung/contracts';
import { formatVnDateTime } from '@/core/format/date';
import { formatCompactLeadCode } from '@/modules/01-leads/leads-helpers';
import {
  getActivityDotColor,
  type PersonalDesignItem,
  type RecentTeamActivity,
} from './dashboard-helpers';

export interface DashboardFunnelStageItem {
  key: string;
  label: string;
  count: number;
  pct: number;
  color: string;
  dot: string;
}

export interface DashboardWebsitesAndActivitySectionProps {
  isLoading: boolean;
  hasReport: boolean;
  websiteRows: WebsiteOverviewItemDto[];
  scopeQueryForLinks: string;
  canViewLeads: boolean;
  canViewDesign?: boolean;
  rightCardTab: 'lead_overview' | 'team_activity';
  onChangeRightCardTab: (tab: 'lead_overview' | 'team_activity') => void;
  funnelStages: DashboardFunnelStageItem[];
  productInsights: ProductInsightRowDto[];
  overview: ReportsDashboardDto['overview'] | null;
  recentActivities: RecentTeamActivity[];
  recentDesigns: PersonalDesignItem[];
}

export const DashboardWebsitesAndActivitySection = memo(function DashboardWebsitesAndActivitySection({
  isLoading,
  hasReport,
  websiteRows,
  scopeQueryForLinks,
  canViewLeads,
  canViewDesign = false,
  rightCardTab,
  onChangeRightCardTab,
  funnelStages,
  productInsights,
  overview,
  recentActivities,
  recentDesigns,
}: DashboardWebsitesAndActivitySectionProps) {
  const websiteTotals = useMemo(() => {
    return websiteRows.reduce(
      (acc, ws) => ({
        leads: acc.leads + (ws.totalLeadsL1 || 0),
        validL2: acc.validL2 + (ws.validLeadsL2 || 0),
        quoting: acc.quoting + (ws.quotingAndSentCount || 0),
        won: acc.won + (ws.wonCount || 0),
      }),
      { leads: 0, validL2: 0, quoting: 0, won: 0 },
    );
  }, [websiteRows]);

  const topProducts = useMemo(() => {
    return productInsights
      .filter((p) => p.inquiryCount > 0)
      .slice()
      .sort((a, b) => b.inquiryCount - a.inquiryCount || b.wonCount - a.wonCount)
      .slice(0, 5);
  }, [productInsights]);

  const maxProductInquiry = Math.max(1, ...topProducts.map((p) => p.inquiryCount));
  const totalTeamUpdates = recentActivities.length + recentDesigns.length;

  const totalWinRateLabel =
    websiteTotals.validL2 > 0
      ? `${Math.round((websiteTotals.won / websiteTotals.validL2) * 100)}%`
      : '—';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
      {/* CỘT TRÁI (7/12): HIỆU SUẤT 4 WEBSITE & LUỒNG PHÂN BỔ */}
      <section
        aria-labelledby="dashboard-websites-matrix-heading"
        className="xl:col-span-7 rounded-2xl bg-white border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden flex flex-col justify-between"
      >
        <div>
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe aria-hidden="true" className="w-4 h-4 text-[#1E3A8A]" />
              <h2
                id="dashboard-websites-matrix-heading"
                className="text-sm font-bold text-slate-900"
              >
                Hiệu suất 4 Website &amp; Tiến độ Khách hàng
              </h2>
            </div>
            <Link
              href={`/reports?${scopeQueryForLinks}`}
              className="text-xs font-semibold text-[#1E3A8A] hover:underline inline-flex items-center gap-1"
            >
              <span>Báo cáo chi tiết</span>
              <ArrowRight aria-hidden="true" className="w-3.5 h-3.5" />
            </Link>
          </div>

          {isLoading && !hasReport ? (
            <div className="p-4 space-y-2.5">
              {[1, 2, 3, 4].map((k) => (
                <div key={k} className="h-12 rounded-xl bg-slate-50 animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[11px] text-slate-400 uppercase tracking-wider border-b border-slate-100 bg-slate-50/40">
                  <tr>
                    <th className="py-2.5 pl-4 pr-3 font-semibold">Website / Nguồn</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Khách</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Đang BG</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Đã chốt</th>
                    <th className="py-2.5 pl-3 pr-4 font-semibold text-right">Tỷ lệ chốt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {websiteRows.map((ws) => {
                    const showDomain =
                      ws.domain &&
                      ws.shortName.toLowerCase().trim() !== ws.domain.toLowerCase().trim();
                    const winRateText =
                      ws.validLeadsL2 > 0
                        ? `${Math.round((ws.wonCount / ws.validLeadsL2) * 100)}%`
                        : '—';

                    return (
                      <tr
                        key={ws.websiteId}
                        className={`transition-colors ${
                          ws.isDirectOrUnmapped
                            ? 'bg-amber-50/35 hover:bg-amber-50/60'
                            : 'hover:bg-slate-50/75'
                        }`}
                      >
                        <td className="py-3 pl-4 pr-3">
                          {ws.isDirectOrUnmapped ? (
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-slate-900">
                                  Chờ MKT phân bổ về Website
                                </span>
                                {ws.totalLeadsL1 > 0 && (
                                  <Link
                                    href={
                                      canViewLeads
                                        ? `/leads?missingWebsite=1&${scopeQueryForLinks}`
                                        : '/reports'
                                    }
                                    className="px-2 py-0.5 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold inline-flex items-center gap-1 transition"
                                  >
                                    <span>Gắn web ({ws.totalLeadsL1})</span>
                                    <ArrowRight className="w-3 h-3" />
                                  </Link>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500">
                                Zalo · Hotline · Email · Nhập tay chưa gắn tên miền web
                              </p>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-900">{ws.shortName}</span>
                              {showDomain && (
                                <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
                                  {ws.domain}
                                </span>
                              )}
                            </div>
                          )}
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="w-24 h-1 rounded-full bg-slate-100 overflow-hidden">
                              {ws.sharePct > 0 && (
                                <div
                                  style={{ width: `${Math.min(100, ws.sharePct)}%` }}
                                  className={`h-full rounded-full ${
                                    ws.isDirectOrUnmapped
                                      ? 'bg-amber-400'
                                      : 'bg-gradient-to-r from-[#1E3A8A] to-sky-400'
                                  }`}
                                />
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 tabular-nums">
                              {ws.sharePct}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-extrabold text-[#0F275C] tabular-nums">
                          {ws.totalLeadsL1}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-amber-700 tabular-nums">
                          {ws.quotingAndSentCount}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-700 tabular-nums">
                          {ws.wonCount}
                        </td>
                        <td className="py-3 pl-3 pr-4 text-right font-semibold text-slate-700 tabular-nums">
                          {winRateText}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-50/70 border-t border-slate-100 space-y-1 text-xs text-slate-500">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              Tổng tiếp nhận:{' '}
              <strong className="text-slate-900 tabular-nums">{websiteTotals.leads}</strong>
            </span>
            <div className="flex items-center gap-4 tabular-nums">
              <span>
                Đang BG: <strong className="text-amber-700">{websiteTotals.quoting}</strong>
              </span>
              <span>
                Đã chốt: <strong className="text-emerald-700">{websiteTotals.won}</strong>
              </span>
              <span>
                Tỷ lệ chốt: <strong className="text-slate-900">{totalWinRateLabel}</strong>
              </span>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            Khi Team MKT chọn Website trong hồ sơ khách, số liệu sẽ tự trừ ở dòng chờ phân bổ và cộng dồn vào đúng Website tương ứng phía trên.
          </p>
        </div>
      </section>

      {/* CỘT PHẢI (5/12): TỔNG QUAN TỪ KHÁCH HÀNG (THAY CHO ĐỘI NGŨ SALES / HOẠT ĐỘNG MỚI) */}
      <section
        aria-labelledby="dashboard-lead-insights-heading"
        className="xl:col-span-5 rounded-2xl bg-white border border-slate-200/75 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-3"
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-slate-100/90 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => onChangeRightCardTab('lead_overview')}
                className={`px-3 py-1 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
                  rightCardTab === 'lead_overview'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Phễu &amp; Sản phẩm</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeRightCardTab('team_activity')}
                className={`px-3 py-1 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
                  rightCardTab === 'team_activity'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Hoạt động KD &amp; Design</span>
                {totalTeamUpdates > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-blue-50 text-[#1E3A8A] text-[10px] font-extrabold tabular-nums">
                    {totalTeamUpdates}
                  </span>
                )}
              </button>
            </div>
            <h2 id="dashboard-lead-insights-heading" className="sr-only">
              Tổng quan từ Khách hàng
            </h2>
            <Link
              href={canViewLeads ? `/leads?${scopeQueryForLinks}` : '/reports'}
              className="text-xs font-semibold text-[#1E3A8A] hover:underline whitespace-nowrap"
            >
              Quản lí khách →
            </Link>
          </div>

          {rightCardTab === 'lead_overview' ? (
            <div className="space-y-4">
              {/* Phễu chuyển đổi khách hàng */}
              <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  <span>Phễu chuyển đổi khách hàng</span>
                  <span className="tabular-nums text-slate-700">
                    {overview?.validLeadsL2 ?? 0} khách hợp lệ
                  </span>
                </div>
                {funnelStages.length > 0 ? (
                  <>
                    <div className="h-2.5 w-full rounded-full bg-slate-200/70 overflow-hidden flex gap-0.5">
                      {funnelStages.map((st) =>
                        st.count > 0 ? (
                          <Link
                            key={st.key}
                            href={canViewLeads ? `/leads?status=${st.key}&${scopeQueryForLinks}` : '/reports'}
                            title={`${st.label}: ${st.count} (${st.pct}%)`}
                            style={{ width: `${Math.max(4, st.pct)}%` }}
                            className={`h-full ${st.color} hover:opacity-85 transition-opacity`}
                          />
                        ) : null,
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[11px]">
                      {funnelStages.map((st) => (
                        <Link
                          key={`stage-${st.key}`}
                          href={canViewLeads ? `/leads?status=${st.key}&${scopeQueryForLinks}` : '/reports'}
                          className="px-2 py-1.5 rounded-lg bg-white border border-slate-200/70 hover:border-blue-300 flex items-center justify-between gap-1.5 transition"
                        >
                          <span className="inline-flex items-center gap-1.5 text-slate-600 truncate">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${st.dot}`} />
                            <span className="truncate">{st.label}</span>
                          </span>
                          <strong className="font-bold text-slate-900 tabular-nums shrink-0">
                            {st.count}
                          </strong>
                        </Link>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-400 py-3 text-center">
                    Chưa có dữ liệu phễu trong kỳ này.
                  </p>
                )}
              </div>

              {/* Top 5 sản phẩm khách hỏi nhiều */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  <span>Sản phẩm khách quan tâm nhiều</span>
                  <Link
                    href={`/reports?${scopeQueryForLinks}`}
                    className="normal-case font-semibold text-[#1E3A8A] hover:underline"
                  >
                    Xem 26 mặt hàng
                  </Link>
                </div>

                {topProducts.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center rounded-xl border border-dashed border-slate-200">
                    Chưa có thống kê mặt hàng trong kỳ đang chọn.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {topProducts.map((p) => {
                      const pct = Math.max(8, Math.round((p.inquiryCount / maxProductInquiry) * 100));
                      return (
                        <Link
                          key={p.productId}
                          href={
                            canViewLeads
                              ? `/leads?productId=${p.productId}&${scopeQueryForLinks}`
                              : '/reports'
                          }
                          className="block p-2 rounded-xl hover:bg-slate-50 transition space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-800 truncate">
                              {p.productName}
                            </span>
                            <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                              <strong className="text-[#0F275C]">{p.inquiryCount}</strong> hỏi ·{' '}
                              <strong className="text-emerald-700">{p.wonCount}</strong> chốt
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              style={{ width: `${pct}%` }}
                              className="h-full rounded-full bg-gradient-to-r from-[#1E3A8A] to-sky-400"
                            />
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Cập nhật hoạt động Kinh doanh gần nhất */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  <span>Cập nhật Kinh doanh mới nhất</span>
                  <Link
                    href={canViewLeads ? '/sales' : '/reports'}
                    className="normal-case font-semibold text-[#1E3A8A] hover:underline"
                  >
                    Xem tab Kinh doanh →
                  </Link>
                </div>
                {recentActivities.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center rounded-xl border border-dashed border-slate-200">
                    Chưa ghi nhận hoạt động Kinh doanh mới gần đây.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 overflow-hidden max-h-[225px] overflow-y-auto [scrollbar-width:thin]">
                    {recentActivities.slice(0, 6).map((act) => (
                      <Link
                        key={act.id}
                        href={canViewLeads ? `/leads?highlight=${act.leadId}` : '/reports'}
                        className="px-3 py-2.5 flex items-start justify-between gap-2.5 bg-white hover:bg-slate-50/90 transition text-xs"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${getActivityDotColor(
                              act.actionType,
                            )}`}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[11px] font-bold text-[#1E3A8A]">
                                {formatCompactLeadCode(act.leadCode)}
                              </span>
                              {act.customerLabel && (
                                <span className="font-semibold text-slate-900 truncate max-w-[170px]">
                                  · {act.customerLabel}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 truncate mt-0.5">
                              <strong className="text-slate-700">{act.actorName}</strong>: {act.summary}
                            </p>
                          </div>
                        </div>
                        <span className="text-[10.5px] text-slate-400 tabular-nums shrink-0 whitespace-nowrap">
                          {formatVnDateTime(act.createdAt)}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* Cập nhật Thiết kế AI 3D / Banner */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-violet-600" />
                    <span>Tiến độ Thiết kế AI gần đây</span>
                  </span>
                  {canViewDesign && (
                    <Link href="/design" className="normal-case font-semibold text-violet-700 hover:underline">
                      Mở Studio →
                    </Link>
                  )}
                </div>
                {recentDesigns.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3 text-center rounded-xl border border-dashed border-slate-200">
                    Chưa có yêu cầu Thiết kế AI phát sinh.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {recentDesigns.slice(0, 3).map((des) => (
                      <Link
                        key={des.id}
                        href={canViewDesign ? '/design' : '/reports'}
                        className="px-3 py-2 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-violet-50/40 flex items-center justify-between gap-2 text-xs transition"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 truncate">{des.projectName}</p>
                          <p className="text-[11px] text-slate-500">
                            {des.leadCode ? `${formatCompactLeadCode(des.leadCode)} · ` : ''}
                            {formatVnDateTime(des.updatedAt)}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                            des.designStatus === 'completed'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-violet-50 text-violet-700 border border-violet-200'
                          }`}
                        >
                          {des.designStatus === 'completed' ? 'Hoàn tất' : 'Đang xử lý'}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
});
