'use client';

import React from 'react';
import {
  REPORT_ITEMS,
  ROMAN_NUMERALS,
  SOURCE_GROUPS,
  fmtDec,
  fmtNum,
  fmtPct,
  fmtVnd,
  formatDateVi,
  type BossReportComputedContext,
  type ReportAuthorInput,
  type ReportSectionItemId,
} from './custom-boss-report-config';

export interface CustomBossReportPaperViewProps extends BossReportComputedContext {
  reportDocRef: React.RefObject<HTMLDivElement>;
  user?: ReportAuthorInput | null;
  reportTitle: string;
  setReportTitle: (val: string) => void;
  recipientLine: string;
  setRecipientLine: (val: string) => void;
  setMktAdditionalNotes: (val: string) => void;
  executiveSummaryBullets: string[];
  selectedIds: ReportSectionItemId[];
}

export function CustomBossReportPaperView({
  reportDocRef,
  user,
  reportTitle,
  setReportTitle,
  recipientLine,
  setRecipientLine,
  mktAdditionalNotes,
  setMktAdditionalNotes,
  executiveSummaryBullets,
  selectedIds,
  data,
  ga4Metrics,
  ga4Channels,
  ga4LandingPages,
  ga4Interactions,
  ga4Devices,
  ga4Geo,
  adsMetrics,
  adsCampaigns,
  adsSearchTerms,
  adsLandingPages,
  seoMetrics,
  seoQueries,
  seoPages,
  seoOpportunities,
  crmReceived,
  crmValid,
  crmQuoted,
  crmOverdue,
  crmWon,
  crmWinRate,
  crmAdCost,
  crmCpl,
  activeProducts,
  autoAnalysis,
}: CustomBossReportPaperViewProps) {
  return (
    <div
      ref={reportDocRef}
      className="max-w-[920px] mx-auto rounded-2xl border border-slate-200/90 bg-white shadow-[0_8px_30px_rgb(15,23,42,0.06)] overflow-hidden print:max-w-none print:border-0 print:shadow-none print:rounded-none"
    >
      {/* Masthead Midnight Navy chuẩn văn bản điều hành Toàn Trung */}
      <div className="bg-[#0B1D48] text-white px-6 sm:px-7 py-5 border-b-4 border-[#38BDF8]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 flex-1 min-w-[240px]">
            <div className="text-[11px] font-bold tracking-wider text-[#93C5FD] uppercase">
              CÔNG TY TNHH ĐIỆN TỬ VIỄN THÔNG TOÀN TRUNG · HỆ THỐNG BÁO CÁO QUẢN TRỊ
            </div>
            <input
              type="text"
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              aria-label="Tiêu đề bài báo cáo"
              className="w-full text-lg sm:text-xl font-extrabold text-white uppercase tracking-tight bg-transparent border-b border-transparent hover:border-white/30 focus:border-[#38BDF8] focus:outline-none py-0.5 print:border-0"
            />
          </div>
          <div className="text-left sm:text-right text-[11px] text-slate-200 shrink-0 space-y-0.5">
            <div>
              Phạm vi: <strong className="text-white">{data.scope.websiteLabel}</strong>
            </div>
            <div className="tabular-nums">
              Kỳ: <strong className="text-white">{formatDateVi(data.scope.startDate)} – {formatDateVi(data.scope.endDate)}</strong>
            </div>
          </div>
        </div>
      </div>

      <div className="p-5 sm:p-7 space-y-6 print:p-0 print:pt-4">
        {/* Khối thông tin hành chính 2 cột */}
        <div className="bg-slate-50/90 border border-slate-200 border-l-4 border-l-[#1E3A8A] rounded-xl px-4 py-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-slate-700 shrink-0">Kính gửi:</span>
            <input
              type="text"
              value={recipientLine}
              onChange={(e) => setRecipientLine(e.target.value)}
              className="w-full bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#0F275C] focus:outline-none text-slate-900 font-medium print:border-0"
            />
          </div>
          <div className="sm:text-right">
            <span className="font-semibold text-slate-700">Ngày lập:</span>{' '}
            <span className="font-semibold text-slate-900 tabular-nums">{new Date().toLocaleDateString('vi-VN')}</span>
          </div>
          <div>
            <span className="font-semibold text-slate-700">Người lập:</span>{' '}
            <span className="font-semibold text-slate-900">{user?.fullName || 'Team Marketing'}</span>
          </div>
          <div className="sm:text-right">
            <span className="font-semibold text-slate-700">Phạm vi số liệu:</span>{' '}
            <span className="font-semibold text-[#0F275C]">{data.scope.websiteLabel}</span>
          </div>
        </div>

        {/* Tóm tắt điều hành (Executive Summary) */}
        <section className="rounded-xl border border-blue-200/80 bg-blue-50/40 border-l-4 border-l-[#1553A2] p-4 space-y-2">
          <h3 className="text-xs font-extrabold text-[#0F275C] uppercase tracking-wide">
            Tóm tắt điều hành (Executive Summary)
          </h3>
          <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
            {executiveSummaryBullets.map((line, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1553A2] mt-1.5 shrink-0" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Các phần nội dung chi tiết theo đúng thứ tự người dùng đã tích chọn */}
        <div className="space-y-6">
          {selectedIds.map((id, idx) => {
            const roman = ROMAN_NUMERALS[idx] ?? String(idx + 1);
            const def = REPORT_ITEMS.find((i) => i.id === id);
            const grp = SOURCE_GROUPS.find((g) => g.id === def?.group);
            if (!def || !grp) return null;

            return (
              <section key={id} className="space-y-2.5 break-inside-avoid">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <h3 className="text-sm font-extrabold text-[#0F275C] uppercase flex items-center gap-2">
                    <span className="bg-[#0F275C] text-white text-[11px] font-bold px-2 py-0.5 rounded-md">
                      {roman}
                    </span>
                    <span>{def.label}</span>
                  </h3>
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${grp.badgeClass}`}>
                    {grp.badge}
                  </span>
                </div>

              {/* 1. GA4 KPI */}
              {id === 'ga4_kpi' && (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Dữ liệu đo lường trực tiếp từ Google Analytics 4 (GA4) cho thấy tổng lưu lượng truy cập và mức độ tương tác của khách hàng trên hệ thống website trong kỳ báo cáo:
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    <KpiPaperCard label="Người dùng" value={fmtNum(ga4Metrics?.users)} />
                    <KpiPaperCard label="Người dùng mới" value={fmtNum(ga4Metrics?.newUsers)} />
                    <KpiPaperCard label="Phiên truy cập" value={fmtNum(ga4Metrics?.sessions)} />
                    <KpiPaperCard label="Lượt xem trang" value={fmtNum(ga4Metrics?.pageViews)} />
                    <KpiPaperCard label="Tỷ lệ tương tác" value={fmtPct(ga4Metrics?.engagementRatePct)} />
                    <KpiPaperCard label="Lead Form GA4" value={fmtNum(ga4Metrics?.validFormLeadCount)} />
                  </div>
                </div>
              )}

              {/* 2. GA4 Channels */}
              {id === 'ga4_channels' && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">
                    Phân bổ phiên truy cập theo kênh thu hút GA4 và đối soát số lượng Lead hợp lệ ghi nhận trong CRM:
                  </p>
                  {ga4Channels.length === 0 ? (
                    <EmptySectionNotice text="Chưa có dữ liệu phân bổ kênh GA4 trong kỳ báo cáo." />
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#1B365D] text-white text-[11px] font-semibold tracking-wide">
                          <tr>
                            <th className="px-3 py-2">Kênh GA4</th>
                            <th className="px-3 py-2 text-right">Phiên</th>
                            <th className="px-3 py-2 text-right">Phiên tương tác</th>
                            <th className="px-3 py-2 text-right">Tỷ lệ tương tác</th>
                            <th className="px-3 py-2 text-right">Lead hợp lệ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                          {ga4Channels.slice(0, 12).map((row, rIdx) => (
                            <tr key={`${row.channelKey}-${rIdx}`}>
                              <td className="px-3 py-2 font-medium text-slate-800">{row.channelLabel}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtNum(row.sessions)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtNum(row.engagedSessions)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtPct(row.engagementRatePct)}</td>
                              <td className="px-3 py-2 text-right font-semibold text-[#0F275C] tabular-nums">{fmtNum(row.validLeadCount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 3. GA4 Landing Pages */}
              {id === 'ga4_landing_pages' && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">
                    Danh sách các trang đích thu hút lưu lượng và tạo chuyển đổi cao nhất từ GA4:
                  </p>
                  {ga4LandingPages.length === 0 ? (
                    <EmptySectionNotice text="Chưa có dữ liệu Trang đích GA4 trong kỳ báo cáo." />
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#1B365D] text-white text-[11px] font-semibold tracking-wide">
                          <tr>
                            <th className="px-3 py-2">Đường dẫn trang đích</th>
                            <th className="px-3 py-2 text-right">Phiên</th>
                            <th className="px-3 py-2 text-right">Người dùng mới</th>
                            <th className="px-3 py-2 text-right">Tương tác</th>
                            <th className="px-3 py-2 text-right">Lead CRM</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                          {ga4LandingPages.map((row, rIdx) => (
                            <tr key={`${row.landingPage}-${rIdx}`}>
                              <td className="px-3 py-2 font-medium text-slate-800 max-w-[320px] truncate" title={row.landingPage}>
                                {row.landingPage}
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtNum(row.sessions)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtNum(row.newUsers)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtPct(row.engagementRatePct)}</td>
                              <td className="px-3 py-2 text-right font-semibold text-[#0F275C] tabular-nums">{fmtNum(row.validLeadCount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 4. GA4 Interactions */}
              {id === 'ga4_interactions' && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">
                    Thống kê các hành động chuyển đổi trực tiếp trên website (Click Hotline, Zalo, Gửi biểu mẫu báo giá):
                  </p>
                  {ga4Interactions.length === 0 ? (
                    <EmptySectionNotice text="Chưa ghi nhận sự kiện chuyển đổi GA4 trong kỳ báo cáo." />
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#1B365D] text-white text-[11px] font-semibold tracking-wide">
                          <tr>
                            <th className="px-3 py-2">Hành vi chuyển đổi</th>
                            <th className="px-3 py-2">Sự kiện GA4</th>
                            <th className="px-3 py-2 text-right">Số lượt</th>
                            <th className="px-3 py-2 text-right">Người dùng</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                          {ga4Interactions.map((row) => (
                            <tr key={row.actionKey}>
                              <td className="px-3 py-2 font-medium text-slate-800">{row.actionLabel}</td>
                              <td className="px-3 py-2 text-slate-500 font-mono text-[11px]">{row.mappedEventName || '—'}</td>
                              <td className="px-3 py-2 text-right font-semibold text-[#0F275C] tabular-nums">{fmtNum(row.count)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtNum(row.users)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 5. GA4 Devices & Geo */}
              {id === 'ga4_devices_geo' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-slate-200 overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 text-xs font-semibold text-slate-700 border-b border-slate-200">
                      Thiết bị truy cập (GA4)
                    </div>
                    {ga4Devices.length === 0 ? (
                      <div className="p-3 text-xs text-slate-400">Chưa có dữ liệu thiết bị.</div>
                    ) : (
                      <table className="w-full text-xs">
                        <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                          {ga4Devices.map((d) => (
                            <tr key={d.deviceCategory}>
                              <td className="px-3 py-1.5 font-medium text-slate-700 capitalize">{d.deviceCategory}</td>
                              <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{fmtNum(d.sessions)} phiên</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                  <div className="rounded-lg border border-slate-200 overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 text-xs font-semibold text-slate-700 border-b border-slate-200">
                      Top Khu vực truy cập (GA4)
                    </div>
                    {ga4Geo.length === 0 ? (
                      <div className="p-3 text-xs text-slate-400">Chưa có dữ liệu khu vực.</div>
                    ) : (
                      <table className="w-full text-xs">
                        <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                          {ga4Geo.map((g) => (
                            <tr key={g.locationLabel}>
                              <td className="px-3 py-1.5 font-medium text-slate-700">{g.locationLabel}</td>
                              <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{fmtNum(g.sessions)} phiên</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}

              {/* 6. Ads KPI */}
              {id === 'ads_kpi' && (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Tổng hợp ngân sách và hiệu quả quảng cáo Google Ads đối soát trực tiếp với Lead hợp lệ từ CRM:
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    <KpiPaperCard label="Chi phí Ads" value={fmtVnd(adsMetrics?.cost ?? crmAdCost)} highlight />
                    <KpiPaperCard label="Lượt nhấp (Clicks)" value={fmtNum(adsMetrics?.clicks)} />
                    <KpiPaperCard label="Hiển thị" value={fmtNum(adsMetrics?.impressions)} />
                    <KpiPaperCard label="CTR trung bình" value={fmtPct(adsMetrics?.ctrPct)} />
                    <KpiPaperCard label="CPC trung bình" value={fmtVnd(adsMetrics?.avgCpc)} />
                    <KpiPaperCard label="CPL (Chi phí/Lead)" value={fmtVnd(adsMetrics?.costPerValidLead ?? crmCpl)} highlight />
                  </div>
                </div>
              )}

              {/* 7. Ads Campaigns */}
              {id === 'ads_campaigns' && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">
                    Chi tiết hiệu suất từng chiến dịch Google Ads kèm số lượng Lead hợp lệ đối soát và chi phí trên mỗi Lead (CPL):
                  </p>
                  {adsCampaigns.length === 0 ? (
                    <EmptySectionNotice text="Chưa có dữ liệu chiến dịch Google Ads trong kỳ báo cáo." />
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#1B365D] text-white text-[11px] font-semibold tracking-wide">
                          <tr>
                            <th className="px-3 py-2">Chiến dịch</th>
                            <th className="px-3 py-2 text-right">Chi phí</th>
                            <th className="px-3 py-2 text-right">Clicks</th>
                            <th className="px-3 py-2 text-right">CTR</th>
                            <th className="px-3 py-2 text-right">CPC</th>
                            <th className="px-3 py-2 text-right">Lead hợp lệ</th>
                            <th className="px-3 py-2 text-right">CPL</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                          {adsCampaigns.slice(0, 15).map((c) => (
                            <tr key={c.campaignId}>
                              <td className="px-3 py-2 font-medium text-slate-800">{c.campaignName}</td>
                              <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmtVnd(c.cost)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtNum(c.clicks)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtPct(c.ctrPct)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtVnd(c.avgCpc)}</td>
                              <td className="px-3 py-2 text-right font-semibold text-[#0F275C] tabular-nums">{fmtNum(c.validAttributedLeadCount)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtVnd(c.costPerValidLead)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 8. Ads Search Terms */}
              {id === 'ads_search_terms' && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">
                    Các truy vấn tìm kiếm thực tế của khách hàng mang lại lượt nhấp quảng cáo cao nhất:
                  </p>
                  {adsSearchTerms.length === 0 ? (
                    <EmptySectionNotice text="Chưa có dữ liệu Cụm từ tìm kiếm Google Ads trong kỳ báo cáo." />
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#1B365D] text-white text-[11px] font-semibold tracking-wide">
                          <tr>
                            <th className="px-3 py-2">Cụm từ tìm kiếm</th>
                            <th className="px-3 py-2">Chiến dịch</th>
                            <th className="px-3 py-2 text-right">Clicks</th>
                            <th className="px-3 py-2 text-right">Hiển thị</th>
                            <th className="px-3 py-2 text-right">Chi phí</th>
                            <th className="px-3 py-2 text-right">Chuyển đổi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                          {adsSearchTerms.map((st, sIdx) => (
                            <tr key={`${st.searchTerm}-${sIdx}`}>
                              <td className="px-3 py-2 font-medium text-slate-800">{st.searchTerm}</td>
                              <td className="px-3 py-2 text-slate-500">{st.campaignName}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtNum(st.clicks)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtNum(st.impressions)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtVnd(st.cost)}</td>
                              <td className="px-3 py-2 text-right font-semibold text-[#0F275C] tabular-nums">{fmtDec(st.conversions, 1)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 9. Ads Landing Pages */}
              {id === 'ads_landing_pages' && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">
                    Hiệu suất các đường dẫn đích (Landing Page) chạy Google Ads:
                  </p>
                  {adsLandingPages.length === 0 ? (
                    <EmptySectionNotice text="Chưa có dữ liệu Trang đích Google Ads trong kỳ báo cáo." />
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#1B365D] text-white text-[11px] font-semibold tracking-wide">
                          <tr>
                            <th className="px-3 py-2">URL Trang đích</th>
                            <th className="px-3 py-2 text-right">Clicks</th>
                            <th className="px-3 py-2 text-right">CTR</th>
                            <th className="px-3 py-2 text-right">CPC</th>
                            <th className="px-3 py-2 text-right">Chi phí</th>
                            <th className="px-3 py-2 text-right">Chuyển đổi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                          {adsLandingPages.map((lp, lIdx) => (
                            <tr key={`${lp.url}-${lIdx}`}>
                              <td className="px-3 py-2 font-medium text-slate-800 max-w-[320px] truncate" title={lp.url}>{lp.url}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtNum(lp.clicks)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtPct(lp.ctrPct)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtVnd(lp.avgCpc)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtVnd(lp.cost)}</td>
                              <td className="px-3 py-2 text-right font-semibold text-[#0F275C] tabular-nums">{fmtDec(lp.conversions, 1)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 10. SEO KPI */}
              {id === 'seo_kpi' && (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Kết quả hiển thị và tìm kiếm tự nhiên từ Google Search Console (GSC) trong kỳ báo cáo:
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                    <KpiPaperCard label="Clicks SEO" value={fmtNum(seoMetrics?.organicSearchClicks)} highlight />
                    <KpiPaperCard label="Lượt hiển thị" value={fmtNum(seoMetrics?.organicSearchImpressions)} />
                    <KpiPaperCard label="CTR tự nhiên" value={fmtPct(seoMetrics?.organicSearchCtrPct)} />
                    <KpiPaperCard label="Vị trí trung bình" value={fmtDec(seoMetrics?.averageSearchPosition, 1)} />
                    <KpiPaperCard label="Lead SEO hợp lệ" value={fmtNum(seoMetrics?.organicValidLeadCount)} highlight />
                  </div>
                </div>
              )}

              {/* 11. SEO Queries */}
              {id === 'seo_queries' && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">
                    Top từ khóa tự nhiên mang lại lượt truy cập cao nhất trên Google Tìm kiếm:
                  </p>
                  {seoQueries.length === 0 ? (
                    <EmptySectionNotice text="Chưa có dữ liệu từ khóa Google Search Console trong kỳ báo cáo." />
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#1B365D] text-white text-[11px] font-semibold tracking-wide">
                          <tr>
                            <th className="px-3 py-2">Từ khóa tìm kiếm</th>
                            <th className="px-3 py-2 text-right">Clicks</th>
                            <th className="px-3 py-2 text-right">Hiển thị</th>
                            <th className="px-3 py-2 text-right">CTR</th>
                            <th className="px-3 py-2 text-right">Vị trí TB</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                          {seoQueries.map((q) => (
                            <tr key={q.key}>
                              <td className="px-3 py-2 font-medium text-slate-800">{q.key}</td>
                              <td className="px-3 py-2 text-right font-semibold text-[#0F275C] tabular-nums">{fmtNum(q.clicks)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtNum(q.impressions)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtPct(q.ctrPct)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtDec(q.averagePosition, 1)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 12. SEO Pages */}
              {id === 'seo_pages' && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">
                    Các trang sản phẩm và bài viết SEO đạt hiệu suất tìm kiếm tốt nhất:
                  </p>
                  {seoPages.length === 0 ? (
                    <EmptySectionNotice text="Chưa có dữ liệu trang đích SEO trong kỳ báo cáo." />
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#1B365D] text-white text-[11px] font-semibold tracking-wide">
                          <tr>
                            <th className="px-3 py-2">URL Trang SEO</th>
                            <th className="px-3 py-2 text-right">Clicks</th>
                            <th className="px-3 py-2 text-right">Hiển thị</th>
                            <th className="px-3 py-2 text-right">CTR</th>
                            <th className="px-3 py-2 text-right">Vị trí TB</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                          {seoPages.map((p) => (
                            <tr key={p.key}>
                              <td className="px-3 py-2 font-medium text-slate-800 max-w-[340px] truncate" title={p.key}>{p.key}</td>
                              <td className="px-3 py-2 text-right font-semibold text-[#0F275C] tabular-nums">{fmtNum(p.clicks)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtNum(p.impressions)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtPct(p.ctrPct)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtDec(p.averagePosition, 1)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 13. SEO Opportunities */}
              {id === 'seo_opportunities' && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">
                    Nhóm từ khóa có lượt hiển thị tốt nhưng tỷ lệ nhấp (CTR) còn thấp — ưu tiên tối ưu tiêu đề &amp; nội dung trong kỳ tới:
                  </p>
                  {seoOpportunities.length === 0 ? (
                    <EmptySectionNotice text="Chưa phát hiện từ khóa cơ hội nổi bật trong kỳ báo cáo." />
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#1B365D] text-white text-[11px] font-semibold tracking-wide">
                          <tr>
                            <th className="px-3 py-2">Từ khóa cơ hội</th>
                            <th className="px-3 py-2 text-right">Hiển thị</th>
                            <th className="px-3 py-2 text-right">CTR hiện tại</th>
                            <th className="px-3 py-2 text-right">Vị trí TB</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                          {seoOpportunities.map((o) => (
                            <tr key={o.query}>
                              <td className="px-3 py-2 font-medium text-slate-800">{o.query}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtNum(o.impressions)}</td>
                              <td className="px-3 py-2 text-right text-amber-700 font-semibold tabular-nums">{fmtPct(o.ctrPct)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtDec(o.averagePosition, 1)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 14. CRM KPI */}
              {id === 'crm_kpi' && (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Tổng quan phễu chuyển đổi khách hàng từ lúc tiếp nhận đến khi chốt hợp đồng trên hệ thống CRM Quản lí khách:
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    <KpiPaperCard label="Lead tiếp nhận" value={fmtNum(crmReceived)} />
                    <KpiPaperCard label="Lead hợp lệ" value={fmtNum(crmValid)} highlight />
                    <KpiPaperCard label="Đã báo giá" value={fmtNum(crmQuoted)} />
                    <KpiPaperCard label="Quá hạn >7 ngày" value={fmtNum(crmOverdue)} warn={crmOverdue > 0} />
                    <KpiPaperCard label="Chốt thành công" value={fmtNum(crmWon)} highlight />
                    <KpiPaperCard label="Tỷ lệ chốt" value={fmtPct(crmWinRate)} highlight />
                  </div>
                </div>
              )}

              {/* 15. CRM Websites */}
              {id === 'crm_websites' && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">
                    Đối chiếu sản lượng Lead, chi phí quảng cáo và kết quả chốt đơn trên từng Website hệ thống Toàn Trung:
                  </p>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#1B365D] text-white text-[11px] font-semibold tracking-wide">
                        <tr>
                          <th className="px-3 py-2">Website nguồn</th>
                          <th className="px-3 py-2 text-right">Tiếp nhận</th>
                          <th className="px-3 py-2 text-right">Hợp lệ</th>
                          <th className="px-3 py-2 text-right">Chi phí Ads</th>
                          <th className="px-3 py-2 text-right">Lead Ads</th>
                          <th className="px-3 py-2 text-right">Chốt</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                        {data.tables.byWebsite.map((w) => (
                          <tr key={w.website}>
                            <td className="px-3 py-2 font-medium text-slate-800">{w.website}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{fmtNum(w.leadCount)}</td>
                            <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmtNum(w.validCount)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{fmtVnd(w.adCost)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{fmtNum(w.adLeadCount)}</td>
                            <td className="px-3 py-2 text-right font-semibold text-emerald-700 tabular-nums">{fmtNum(w.wonCount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 16. CRM Channels */}
              {id === 'crm_channels' && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">
                    Hiệu suất các kênh tiếp nhận khách hàng (Zalo, Hotline, Form Website, Facebook, Email, Nhập tay...):
                  </p>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#1B365D] text-white text-[11px] font-semibold tracking-wide">
                        <tr>
                          <th className="px-3 py-2">Kênh tiếp nhận</th>
                          <th className="px-3 py-2 text-right">Tiếp nhận</th>
                          <th className="px-3 py-2 text-right">Hợp lệ</th>
                          <th className="px-3 py-2 text-right">Đã báo giá</th>
                          <th className="px-3 py-2 text-right">Chốt</th>
                          <th className="px-3 py-2 text-right">Tỷ lệ chốt</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                        {data.tables.byChannel.map((ch) => (
                          <tr key={ch.channel}>
                            <td className="px-3 py-2 font-medium text-slate-800">{ch.channel}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{fmtNum(ch.leadCount)}</td>
                            <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmtNum(ch.validCount)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{fmtNum(ch.quotedCount)}</td>
                            <td className="px-3 py-2 text-right font-semibold text-emerald-700 tabular-nums">{fmtNum(ch.wonCount)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {ch.validCount > 0 ? fmtPct((ch.wonCount / ch.validCount) * 100) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 17. CRM Products */}
              {id === 'crm_products' && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">
                    Thống kê các nhóm mặt hàng Toàn Trung có phát sinh nhu cầu hỏi giá trong kỳ:
                  </p>
                  {activeProducts.length === 0 ? (
                    <EmptySectionNotice text="Chưa có sản phẩm phát sinh trong kỳ báo cáo." />
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-slate-200">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#1B365D] text-white text-[11px] font-semibold tracking-wide">
                          <tr>
                            <th className="px-3 py-2">Sản phẩm / Mặt hàng</th>
                            <th className="px-3 py-2 text-right">Lead hỏi giá</th>
                            <th className="px-3 py-2 text-right">Hợp lệ</th>
                            <th className="px-3 py-2 text-right">Đã báo giá</th>
                            <th className="px-3 py-2 text-right">Chốt</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                          {activeProducts.slice(0, 15).map((p) => (
                            <tr key={p.productId}>
                              <td className="px-3 py-2 font-medium text-slate-800">{p.productName}</td>
                              <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmtNum(p.leadCount)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtNum(p.validCount)}</td>
                              <td className="px-3 py-2 text-right tabular-nums">{fmtNum(p.quotedCount)}</td>
                              <td className="px-3 py-2 text-right font-semibold text-emerald-700 tabular-nums">{fmtNum(p.wonCount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 18. CRM Sales */}
              {id === 'crm_sales' && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-600">
                    Tiến độ xử lý khách hàng, báo giá và tỷ lệ chốt đơn của từng nhân sự Kinh doanh:
                  </p>
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#1B365D] text-white text-[11px] font-semibold tracking-wide">
                        <tr>
                          <th className="px-3 py-2">Nhân viên Kinh doanh</th>
                          <th className="px-3 py-2 text-right">Tiếp nhận</th>
                          <th className="px-3 py-2 text-right">Hợp lệ</th>
                          <th className="px-3 py-2 text-right">Đã báo giá</th>
                          <th className="px-3 py-2 text-right">Quá hạn &gt;7d</th>
                          <th className="px-3 py-2 text-right">Chốt</th>
                          <th className="px-3 py-2 text-right">Tỷ lệ chốt</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 [&>tr:nth-child(even)]:bg-slate-50/75 [&>tr:hover]:bg-blue-50/30 [&>tr>td]:px-3.5 [&>tr>td]:py-2">
                        {data.tables.bySales.map((s) => (
                          <tr key={s.salesId ?? s.salesName}>
                            <td className="px-3 py-2 font-medium text-slate-800">{s.salesName}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{fmtNum(s.leadCount)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{fmtNum(s.validCount)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{fmtNum(s.quotedCount)}</td>
                            <td className={`px-3 py-2 text-right tabular-nums ${s.overdueCount > 0 ? 'font-bold text-rose-600' : ''}`}>
                              {fmtNum(s.overdueCount)}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-emerald-700 tabular-nums">{fmtNum(s.wonCount)}</td>
                            <td className="px-3 py-2 text-right font-semibold text-[#0F275C] tabular-nums">
                              {fmtPct(s.validCount > 0 ? (s.wonCount / s.validCount) * 100 : null)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 19. Executive Insights & Action Plan */}
              {id === 'exec_insights' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-1.5">
                      <div className="text-xs font-bold text-emerald-900">Điểm nổi bật trong kỳ</div>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-emerald-950/90 leading-relaxed">
                        {autoAnalysis.highlights.length > 0 ? (
                          autoAnalysis.highlights.map((h, i) => <li key={i}>{h}</li>)
                        ) : (
                          <li>Hệ thống ghi nhận dữ liệu vận hành ổn định trong kỳ báo cáo.</li>
                        )}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-1.5">
                      <div className="text-xs font-bold text-amber-900">Cảnh báo &amp; Điểm cần cải thiện</div>
                      <ul className="list-disc pl-4 space-y-1 text-xs text-amber-950/90 leading-relaxed">
                        {autoAnalysis.warnings.length > 0 ? (
                          autoAnalysis.warnings.map((w, i) => <li key={i}>{w}</li>)
                        ) : (
                          <li>Chưa ghi nhận cảnh báo rủi ro nghiêm trọng trong kỳ báo cáo.</li>
                        )}
                      </ul>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5">
                    <div className="text-xs font-bold text-[#0F275C]">Đề xuất hành động kỳ tới</div>
                    <ol className="list-decimal pl-5 space-y-1 text-xs text-slate-700 leading-relaxed">
                      {autoAnalysis.actions.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ol>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 block">
                      Ghi chú &amp; Đề xuất bổ sung của Team Marketing (tùy chọn — sẽ xuất vào file Word/PDF):
                    </label>
                    <textarea
                      rows={3}
                      value={mktAdditionalNotes}
                      onChange={(e) => setMktAdditionalNotes(e.target.value)}
                      placeholder="Nhập thêm nhận định chuyên sâu, kế hoạch ngân sách hoặc đề xuất riêng gửi Ban Giám đốc..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#0F275C] print:border-0 print:px-0"
                    />
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Khối chữ ký xác nhận cuối bài báo cáo */}
      <div className="pt-6 mt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6 sm:gap-4 text-center text-xs break-inside-avoid">
        <div>
          <div className="font-bold text-slate-800">Người lập báo cáo</div>
          <div className="text-[11px] text-slate-400 italic">(Ký, ghi rõ họ tên)</div>
          <div className="border-b border-dotted border-slate-300 w-36 mx-auto mt-14 mb-1.5" />
          <div className="font-semibold text-slate-700">{user?.fullName || 'Team Marketing'}</div>
        </div>
        <div>
          <div className="font-bold text-slate-800">Trưởng bộ phận Marketing</div>
          <div className="text-[11px] text-slate-400 italic">(Kiểm tra &amp; xác nhận)</div>
          <div className="border-b border-dotted border-slate-300 w-36 mx-auto mt-14" />
        </div>
        <div>
          <div className="font-bold text-slate-800">Ban Giám đốc</div>
          <div className="text-[11px] text-slate-400 italic">(Phê duyệt)</div>
          <div className="border-b border-dotted border-slate-300 w-36 mx-auto mt-14" />
        </div>
      </div>
      </div>
    </div>
  );
}

function KpiPaperCard({
  label,
  value,
  highlight,
  warn,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  warn?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border px-3 py-2.5 ${
        warn
          ? 'border-rose-200 bg-rose-50/60'
          : highlight
            ? 'border-[#0F275C]/25 bg-[#0F275C]/[0.04]'
            : 'border-slate-200 bg-slate-50/50'
      }`}
    >
      <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div
        className={`mt-1 text-base font-extrabold tabular-nums ${
          warn ? 'text-rose-700' : highlight ? 'text-[#0F275C]' : 'text-slate-900'
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function EmptySectionNotice({ text }: { text: string }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-3 text-xs text-slate-500 italic">
      {text}
    </div>
  );
}
