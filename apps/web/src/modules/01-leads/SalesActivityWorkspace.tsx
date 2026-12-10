'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  FileText,
  Filter,
  RefreshCw,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '@/core/http/client';
import { subscribeDataSync } from '@/core/http/data-sync-bus';
import { useSession } from '@/core/session/SessionContext';
import { GoogleAdsDateRangePicker, type GoogleAdsDateApplyPayload } from '@/components/common/GoogleAdsDateRangePicker';
import { ExcelGoogleSheetMenuButton } from '@/components/common/ExcelGoogleSheetMenuButton';
import { formatCompactLeadCode } from '@/modules/01-leads/leads-helpers';
import {
  ACTION_BADGE_MAP,
  STATUS_BADGE_MAP,
  buildCleanedChatStream,
  formatVnDateTime,
  getHumanSalesCareNote,
  getInitials,
  type ActionBucketKey,
  type BarMetricMode,
  type CleanedChatMessage,
  type SalesActivityPayload,
  type SalesChartRow,
} from './sales-activity-helpers';
import { SalesActivityChartsAndActionBar } from './SalesActivityChartsAndActionBar';

export function SalesActivityWorkspace() {
  const { user } = useSession();
  const searchParams = useSearchParams();
  const initialSalesId = searchParams?.get('salesId') || 'all';

  const [salesId, setSalesId] = useState<string>(initialSalesId);
  const [barMetricMode, setBarMetricMode] = useState<BarMetricMode>('grouped');
  const [preset, setPreset] = useState<string>('30D');
  const [from, setFrom] = useState<string>('');
  const [to, setTo] = useState<string>('');
  const [actionTypeFilter, setActionTypeFilter] = useState<string>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'leads' | 'activities'>('leads');
  const [slaQuickFilter, setSlaQuickFilter] = useState<
    'all' | 'need_action' | 'quoting' | 'won'
  >('all');
  const [includeSystemLogs, setIncludeSystemLogs] = useState<boolean>(false);
  const [activeBucket, setActiveBucket] = useState<ActionBucketKey>(null);

  const [data, setData] = useState<SalesActivityPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const urlSalesId = searchParams?.get('salesId');
    if (urlSalesId && urlSalesId !== salesId) {
      setSalesId(urlSalesId);
    }
  }, [searchParams, salesId]);

  const fetchData = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({
        preset,
        salesId,
        status: 'all',
        actionType: actionTypeFilter,
      });
      if (preset === 'CUSTOM' && from && to) {
        qs.set('from', from);
        qs.set('to', to);
      }
      if (debouncedSearch) {
        qs.set('search', debouncedSearch);
      }
      const res = await apiRequest<SalesActivityPayload>(`/api/v1/sales/activity?${qs.toString()}`, {
        skipCache: true,
      });
      setData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải dữ liệu hoạt động kinh doanh.');
    } finally {
      setIsLoading(false);
    }
  }, [user, preset, from, to, salesId, actionTypeFilter, debouncedSearch]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  useEffect(() => {
    const unsub = subscribeDataSync(['leads', 'reports', 'notifications'], () => {
      void fetchData();
    });
    return () => unsub();
  }, [fetchData]);

  const handleApplyDate = (next: GoogleAdsDateApplyPayload) => {
    setPreset(next.preset);
    setFrom(next.from);
    setTo(next.to);
  };

  const maxSalesBarValue = useMemo(() => {
    if (!data || data.bySalesChart.length === 0) return 1;
    if (barMetricMode === 'new_lead') {
      return Math.max(1, ...data.bySalesChart.map((r) => r.newLead));
    }
    if (barMetricMode === 'quoting') {
      return Math.max(1, ...data.bySalesChart.map((r) => r.quoting + r.quoteSent));
    }
    if (barMetricMode === 'won') {
      return Math.max(1, ...data.bySalesChart.map((r) => r.won));
    }
    if (barMetricMode === 'lost') {
      return Math.max(1, ...data.bySalesChart.map((r) => r.lost));
    }
    return Math.max(
      1,
      ...data.bySalesChart.flatMap((r) => [r.newLead, r.quoting + r.quoteSent, r.won, r.lost]),
    );
  }, [data, barMetricMode]);

  const selectedSalesName = useMemo(() => {
    if (!data) return 'Toàn đội ngũ';
    if (data.scope.restrictToSelf) return user?.fullName || 'Cá nhân';
    if (!data.scope.salesId) return 'Toàn đội ngũ';
    return (
      data.salesList.find((s) => s.id === data.scope.salesId)?.fullName ||
      `Sales #${data.scope.salesId}`
    );
  }, [data, user?.fullName]);

  const cleanedActivities = useMemo(
    () => buildCleanedChatStream(data?.activities || []),
    [data?.activities],
  );

  const visibleActivities = useMemo(() => {
    if (includeSystemLogs) return cleanedActivities;
    return cleanedActivities.filter((a) => !a.isSystemActor);
  }, [cleanedActivities, includeSystemLogs]);

  const leadActivitiesGrouped = useMemo(() => {
    const map = new Map<
      number,
      {
        leadId: number;
        leadCode: string;
        customerLabel: string;
        sourceWebsite: string | null;
        pipelineStatus: string;
        latestAt: string;
        items: CleanedChatMessage[];
      }
    >();
    for (const item of visibleActivities) {
      const existing = map.get(item.leadId);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(item.leadId, {
          leadId: item.leadId,
          leadCode: item.leadCode,
          customerLabel: item.customerLabel,
          sourceWebsite: item.sourceWebsite,
          pipelineStatus: item.pipelineStatus,
          latestAt: item.createdAt,
          items: [item],
        });
      }
    }
    return Array.from(map.values());
  }, [visibleActivities]);

  const salesControlRows = useMemo(() => {
    const summaries = data?.bySalesSummary || [];
    const chartMap = new Map<number, SalesChartRow>();
    for (const c of data?.bySalesChart || []) {
      if (c.salesUserId !== null) chartMap.set(c.salesUserId, c);
    }
    return summaries.map((s) => {
      const chart = chartMap.get(s.salesId);
      const wonCount = chart?.won ?? 0;
      const totalChart = chart?.total ?? s.assignedInPeriod;
      const winRatePct = totalChart > 0 ? Math.round((wonCount / totalChart) * 100) : 0;
      return {
        ...s,
        wonCount,
        winRatePct,
      };
    });
  }, [data?.bySalesSummary, data?.bySalesChart]);

  const slaHealthByLeadId = useMemo(() => {
    const map = new Map<
      number,
      { key: 'quote_overdue' | 'pending_receive' | 'stagnant' | 'won' | 'lost' | 'ok'; label: string; cls: string; idleDays: number }
    >();
    const overdue7dSet = new Set((data?.actionNeeded?.quoteOverdue7d.items || []).map((i) => i.leadId));
    const pendingSet = new Set((data?.actionNeeded?.pendingReceive.items || []).map((i) => i.leadId));
    const followUpSet = new Set((data?.actionNeeded?.overdueFollowUp.items || []).map((i) => i.leadId));
    const nowMs = Date.now();
    for (const lead of data?.leads || []) {
      const refIso = lead.lastActivityAt || lead.updatedAt || lead.createdAt;
      const idleDays = Math.max(0, Math.floor((nowMs - new Date(refIso).getTime()) / (1000 * 60 * 60 * 24)));
      if (overdue7dSet.has(lead.id)) {
        map.set(lead.id, {
          key: 'quote_overdue',
          label: 'Quá hạn BG >7 ngày',
          cls: 'bg-rose-50 text-rose-700 border-rose-200',
          idleDays,
        });
      } else if (!lead.receivedAt || pendingSet.has(lead.id)) {
        map.set(lead.id, {
          key: 'pending_receive',
          label: 'Chưa bấm tiếp nhận',
          cls: 'bg-amber-50 text-amber-800 border-amber-200',
          idleDays,
        });
      } else if (
        lead.pipelineStatus !== 'won' &&
        lead.pipelineStatus !== 'lost' &&
        (followUpSet.has(lead.id) || idleDays >= 3)
      ) {
        map.set(lead.id, {
          key: 'stagnant',
          label: idleDays >= 3 ? `Đứng im ${idleDays} ngày` : 'Chậm tương tác',
          cls: 'bg-orange-50 text-orange-800 border-orange-200',
          idleDays,
        });
      } else if (lead.pipelineStatus === 'won') {
        map.set(lead.id, {
          key: 'won',
          label: 'Đã chốt hợp đồng',
          cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
          idleDays,
        });
      } else if (lead.pipelineStatus === 'lost') {
        map.set(lead.id, {
          key: 'lost',
          label: 'Đã đóng (Thất bại)',
          cls: 'bg-slate-100 text-slate-600 border-slate-200',
          idleDays,
        });
      } else {
        map.set(lead.id, {
          key: 'ok',
          label: 'Đúng tiến độ SLA',
          cls: 'bg-teal-50 text-teal-700 border-teal-200',
          idleDays,
        });
      }
    }
    return map;
  }, [data?.leads, data?.actionNeeded]);

  const slaCounts = useMemo(() => {
    const allLeads = data?.leads || [];
    let needAction = 0;
    let quoting = 0;
    let won = 0;
    for (const lead of allLeads) {
      const h = slaHealthByLeadId.get(lead.id);
      if (h?.key === 'quote_overdue' || h?.key === 'pending_receive' || h?.key === 'stagnant') {
        needAction += 1;
      }
      if (lead.pipelineStatus === 'quoting' || lead.pipelineStatus === 'quote_sent') {
        quoting += 1;
      }
      if (lead.pipelineStatus === 'won') {
        won += 1;
      }
    }
    return { all: allLeads.length, needAction, quoting, won };
  }, [data?.leads, slaHealthByLeadId]);

  const slaQuickFilteredLeads = useMemo(() => {
    const base = data?.leads || [];
    if (slaQuickFilter === 'all') return base;
    return base.filter((lead) => {
      const h = slaHealthByLeadId.get(lead.id);
      if (slaQuickFilter === 'need_action') {
        return h?.key === 'quote_overdue' || h?.key === 'pending_receive' || h?.key === 'stagnant';
      }
      if (slaQuickFilter === 'quoting') {
        return lead.pipelineStatus === 'quoting' || lead.pipelineStatus === 'quote_sent';
      }
      if (slaQuickFilter === 'won') return lead.pipelineStatus === 'won';
      return true;
    });
  }, [data?.leads, slaQuickFilter, slaHealthByLeadId]);

  const salesLeadExportQuery = salesId !== 'all' ? `?salesId=${encodeURIComponent(salesId)}` : '';
  const salesLeadPdfQuery = salesId !== 'all'
    ? `?salesId=${encodeURIComponent(salesId)}&format=pdf`
    : '?format=pdf';

  const activeBucketInfo = useMemo(() => {
    if (!activeBucket || !data?.actionNeeded) return null;
    if (activeBucket === 'pendingReceive') {
      return {
        title: 'Lead chờ tiếp nhận',
        tone: 'amber' as const,
        items: data.actionNeeded.pendingReceive.items,
      };
    }
    if (activeBucket === 'overdueFollowUp') {
      return {
        title: 'Việc theo dõi quá hạn',
        tone: 'rose' as const,
        items: data.actionNeeded.overdueFollowUp.items,
      };
    }
    return {
      title: 'Báo giá quá 7 ngày chưa phản hồi',
      tone: 'orange' as const,
      items: data.actionNeeded.quoteOverdue7d.items,
    };
  }, [activeBucket, data?.actionNeeded]);

  return (
    <div className="space-y-3">
      {/* HEADER & FILTERS */}
      <section className="rounded-2xl bg-white border border-slate-200/75 p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#EEF2FF] text-[#1E3A8A] grid place-items-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">
                Kiểm soát Đội ngũ Kinh doanh
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#1E3A8A] text-xs font-semibold">
                {selectedSalesName}
              </span>
              {salesId !== 'all' && !data?.scope.restrictToSelf && (
                <button
                  type="button"
                  onClick={() => setSalesId('all')}
                  className="px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1"
                >
                  <span>Xem toàn đội</span>
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Nắm nhanh tình trạng tiếp nhận khách, báo giá quá hạn và nhật ký làm việc thực tế từng nhân sự Sales.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!data?.scope.restrictToSelf && (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
              <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                aria-label="Chọn nhân viên Sales"
                value={salesId}
                onChange={(e) => setSalesId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none pr-1"
              >
                <option value="all">Tất cả Sales</option>
                {(data?.salesList || []).map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <GoogleAdsDateRangePicker
            preset={preset}
            from={from}
            to={to}
            allowAll={true}
            size="sm"
            align="right"
            onApply={handleApplyDate}
          />

          <button
            type="button"
            onClick={() => void fetchData()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>

          <ExcelGoogleSheetMenuButton
            includePdfPrint={false}
            label="Xuất dữ liệu Kinh doanh (Excel · Sheet · PDF)"
            items={[
              {
                id: 'sales-open-gsheet-direct',
                label: 'Mở thẳng trên Google Sheets',
                description: 'Đẩy danh sách Lead đang lọc theo Sales lên Google Sheets ngay',
                kind: 'open_gsheet',
                googleSheetExport: {
                  source: 'leads',
                  params: salesId !== 'all' ? { salesId } : {},
                },
              },
              {
                id: 'sales-export-xlsx',
                label: 'Xuất danh sách Lead theo Sales (.xlsx)',
                description: 'Tải file Excel danh sách Lead đang lọc theo nhân sự phụ trách',
                kind: 'export_xlsx',
                href: `/api/v1/leads/export${salesLeadExportQuery}`,
              },
              {
                id: 'sales-export-pdf',
                label: 'Tải file PDF theo Sales (.pdf)',
                description: 'Tải trực tiếp tệp PDF danh sách Lead theo nhân sự phụ trách',
                kind: 'export_pdf',
                href: `/api/v1/leads/export${salesLeadPdfQuery}`,
              },
            ]}
          />
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* TẦNG 1: 4 THẺ KPI + DRAWER HÀNH ĐỘNG + BIỂU ĐỒ COLLAPSIBLE */}
      <SalesActivityChartsAndActionBar
        data={data}
        salesId={salesId}
        setSalesId={setSalesId}
        barMetricMode={barMetricMode}
        setBarMetricMode={setBarMetricMode}
        maxSalesBarValue={maxSalesBarValue}
        activeBucket={activeBucket}
        setActiveBucket={setActiveBucket}
        activeBucketInfo={activeBucketInfo}
      />

      {/* TẦNG 2: BẢNG KIỂM SOÁT HIỆU SUẤT TỪNG NHÂN VIÊN SALES */}
      {salesControlRows.length > 0 && (
        <section className="rounded-2xl bg-white border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Bảng kiểm soát hiệu suất từng nhân viên Sales
              </h2>
              <p className="text-[11px] text-slate-500">
                Nhấn vào 1 nhân viên để lọc toàn bộ hồ sơ &amp; nhật ký làm việc ở bảng bên dưới.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] text-slate-500 uppercase tracking-wider border-b border-slate-200 bg-slate-50">
                <tr>
                  <th className="py-2.5 pl-4 pr-3 font-semibold">Nhân viên Sales</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Đang mở</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Chờ tiếp nhận</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Đã gửi báo giá</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Quá hạn &gt;7d</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Đã chốt</th>
                  <th className="py-2.5 pl-3 pr-4 font-semibold">Hoạt động gần nhất</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {salesControlRows.map((row) => {
                  const isRowSelected = String(row.salesId) === salesId;
                  return (
                    <tr
                      key={`ctrl-${row.salesId}`}
                      onClick={() => {
                        if (!data?.scope.restrictToSelf) {
                          setSalesId((prev) =>
                            prev === String(row.salesId) ? 'all' : String(row.salesId),
                          );
                        }
                      }}
                      className={`transition ${
                        !data?.scope.restrictToSelf ? 'cursor-pointer' : ''
                      } ${
                        isRowSelected
                          ? 'bg-blue-50/80 ring-1 ring-inset ring-[#1E3A8A]/25'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-2.5 pl-4 pr-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-full bg-[#1E3A8A]/10 text-[#1E3A8A] text-[10px] font-extrabold grid place-items-center shrink-0">
                            {getInitials(row.salesName)}
                          </span>
                          <span className="font-bold text-slate-900">{row.salesName}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-800 tabular-nums">
                        {row.openLeadCount}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            row.currentPendingReceiveCount > 0
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'text-slate-400'
                          }`}
                        >
                          {row.currentPendingReceiveCount}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-indigo-700 tabular-nums">
                        {row.quotesSentInPeriod}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            row.currentOverdueCount > 0
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {row.currentOverdueCount}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        {row.wonCount} ({row.winRatePct}%)
                      </td>
                      <td className="py-2.5 pl-3 pr-4 text-slate-600 max-w-[280px]">
                        <div className="truncate font-medium">
                          {row.lastBusinessActivityLabel || 'Chưa ghi nhận'}
                        </div>
                        {row.lastBusinessActivityAt && (
                          <div className="text-[10px] text-slate-400 tabular-nums">
                            {formatVnDateTime(row.lastBusinessActivityAt)}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TẦNG 3: 2 TAB CHI TIẾT (KIỂM SOÁT TIẾN ĐỘ & SLA SALES | NHẬT KÝ LÀM VIỆC THỰC TẾ) */}
      <section className="rounded-2xl bg-white border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-xl bg-slate-100/90 p-1 text-xs self-start">
            <button
              type="button"
              onClick={() => setActiveTab('leads')}
              className={`px-3.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
                activeTab === 'leads'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Kiểm soát tiến độ &amp; SLA Sales ({data?.leads.length ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('activities')}
              className={`px-3.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
                activeTab === 'activities'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Nhật ký làm việc thực tế ({leadActivitiesGrouped.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm mã Lead, khách hàng, ghi chú..."
                className="w-56 rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1E3A8A] focus:bg-white focus:outline-none"
              />
            </div>

            {activeTab === 'activities' && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  aria-label="Lọc loại hoạt động"
                  value={actionTypeFilter}
                  onChange={(e) => setActionTypeFilter(e.target.value)}
                  className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
                >
                  <option value="all">Mọi loại thao tác</option>
                  <option value="status_change">Chuyển trạng thái</option>
                  <option value="add_note">Ghi chú tương tác</option>
                  <option value="reassign_sales">Chuyển giao Sales</option>
                  <option value="confirm_receive">Xác nhận tiếp nhận</option>
                  <option value="update_info">Cập nhật hồ sơ</option>
                  <option value="create_lead">Tiếp nhận Lead mới</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {activeTab === 'leads' ? (
          <div className="space-y-2.5 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'all', label: `Tất cả (${slaCounts.all})` },
                    { key: 'need_action', label: `Cần đôn đốc (${slaCounts.needAction})` },
                    { key: 'quoting', label: `Đang báo giá (${slaCounts.quoting})` },
                    { key: 'won', label: `Đã chốt (${slaCounts.won})` },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setSlaQuickFilter(chip.key)}
                    className={`px-3 py-1 rounded-full border text-[11px] font-semibold transition tabular-nums ${
                      slaQuickFilter === chip.key
                        ? 'bg-[#0F275C] text-white border-[#0F275C] shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-slate-500 tabular-nums">
                Đang hiện <strong className="text-slate-800">{slaQuickFilteredLeads.length}</strong> hồ sơ Sales phụ trách
              </span>
            </div>

            <div className="overflow-x-auto max-h-[560px] rounded-xl border border-slate-200/80">
              <table className="w-full text-left text-xs">
                <thead className="text-[11px] text-slate-500 uppercase tracking-wider border-b border-slate-200 bg-slate-50 sticky top-0 z-20">
                  <tr>
                    <th className="py-2.5 pl-4 pr-3 font-semibold">Hồ sơ &amp; Sales</th>
                    <th className="py-2.5 px-3 font-semibold">Trạng thái &amp; SLA</th>
                    <th className="py-2.5 px-3 font-semibold">Ghi chú chăm sóc Sales</th>
                    <th className="py-2.5 pl-3 pr-4 font-semibold text-right">Mở</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {!data || slaQuickFilteredLeads.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-xs text-slate-400">
                        Không có hồ sơ Sales nào khớp bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    slaQuickFilteredLeads.map((lead) => {
                      const humanNote = getHumanSalesCareNote(
                        lead.lastActivityNote,
                        lead.lastActivityType,
                      );
                      const slaHealth = slaHealthByLeadId.get(lead.id);
                      const needsUrgentSla =
                        slaHealth?.key === 'pending_receive' ||
                        slaHealth?.key === 'quote_overdue' ||
                        slaHealth?.key === 'stagnant';
                      const primaryBadgeLabel =
                        needsUrgentSla && slaHealth ? slaHealth.label : lead.pipelineStatusLabel;
                      const primaryBadgeCls =
                        needsUrgentSla && slaHealth
                          ? slaHealth.cls
                          : STATUS_BADGE_MAP[lead.pipelineStatus] ||
                            'bg-slate-100 text-slate-700 border-slate-200';
                      return (
                        <tr key={lead.id} className="hover:bg-slate-50/80 transition align-middle">
                          <td className="py-3 pl-4 pr-3 max-w-[300px]">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[11px] font-bold text-[#1E3A8A] shrink-0" title={lead.leadCode}>
                                {formatCompactLeadCode(lead.leadCode)}
                              </span>
                              <span className="font-semibold text-slate-900 truncate">
                                {lead.customerLabel}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                              <span className="font-medium text-slate-700">{lead.assignedSalesName}</span>
                              {lead.productLabel && lead.productLabel !== 'Chưa chọn SP'
                                ? ` · ${lead.productLabel}`
                                : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${primaryBadgeCls}`}
                            >
                              {primaryBadgeLabel}
                            </span>
                            <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                              Nhận {formatVnDateTime(lead.createdAt)}
                              {needsUrgentSla ? ` · ${lead.pipelineStatusLabel}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3 max-w-[340px]">
                            {humanNote ? (
                              <div className="space-y-0.5">
                                <p className="text-slate-700 font-medium truncate" title={humanNote}>
                                  {humanNote}
                                </p>
                                <span className="block text-[10px] text-slate-400 tabular-nums">
                                  {lead.lastActivityLabel ? `${lead.lastActivityLabel} · ` : ''}
                                  {formatVnDateTime(lead.lastActivityAt)}
                                </span>
                              </div>
                            ) : (
                              <div className="space-y-0.5">
                                <span className="text-slate-400 italic text-[11px]">
                                  Chưa có tương tác Sales
                                </span>
                                <span className="block text-[10px] text-slate-400 tabular-nums">
                                  Tiếp nhận {formatVnDateTime(lead.lastActivityAt || lead.createdAt)}
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                            <Link
                              href={`/leads?highlight=${lead.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-200 text-slate-700 hover:text-[#1E3A8A] text-[11px] font-semibold transition"
                            >
                              <span>Xem</span>
                              <ArrowRight className="w-3 h-3" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-slate-50/50">
            <div className="px-4 py-2.5 border-b border-slate-200/70 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-600">
                Nhật ký thao tác người thật <strong>theo từng hồ sơ Lead</strong> (mặc định ẩn log đồng bộ kỹ thuật cho gọn mắt).
              </span>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={includeSystemLogs}
                  onChange={(e) => setIncludeSystemLogs(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#1E3A8A] rounded"
                />
                <span>Hiện thêm log tự động từ Web/Gmail</span>
              </label>
            </div>

            <div className="p-4 max-h-[600px] overflow-y-auto space-y-3 [scrollbar-width:thin]">
              {!data || leadActivitiesGrouped.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400 bg-white rounded-2xl border border-dashed border-slate-200">
                  Chưa có thao tác Sales/Quản lý phù hợp bộ lọc hiện tại.
                </div>
              ) : (
                leadActivitiesGrouped.map((grp) => (
                  <div
                    key={grp.leadId}
                    className="rounded-xl bg-white border border-slate-200/90 overflow-hidden shadow-2xs"
                  >
                    <div className="px-3.5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <Link
                          href={`/leads?highlight=${grp.leadId}`}
                          className="font-mono font-bold text-[#1E3A8A] hover:underline inline-flex items-center gap-1"
                        >
                          <span>{formatCompactLeadCode(grp.leadCode)}</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                        <strong className="text-slate-900 truncate max-w-[260px]">
                          {grp.customerLabel}
                        </strong>
                        {grp.sourceWebsite && (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1E3A8A] text-[10px] font-semibold">
                            {grp.sourceWebsite}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        Cập nhật cuối: {formatVnDateTime(grp.latestAt)} · {grp.items.length} bước
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {grp.items.map((act) => (
                        <div
                          key={act.id}
                          className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                                  ACTION_BADGE_MAP[act.actionType] ||
                                  'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {act.cleanBadgeLabel}
                              </span>
                              <strong className="text-slate-800">{act.actorName}</strong>
                              {act.changes.map((chg, idx) => (
                                <span
                                  key={`${act.id}-${chg.fieldKey}-${idx}`}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-[11px] text-slate-700"
                                >
                                  <span className="text-slate-500">{chg.fieldLabel}:</span>
                                  {chg.from && chg.from !== '—' && (
                                    <>
                                      <span className="text-slate-600">{chg.from}</span>
                                      <span className="text-slate-400">→</span>
                                    </>
                                  )}
                                  <strong className="text-slate-900">{chg.to}</strong>
                                </span>
                              ))}
                            </div>
                            {act.cleanSummary && (
                              <p className="text-xs text-slate-600">{act.cleanSummary}</p>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums shrink-0">
                            {formatVnDateTime(act.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
