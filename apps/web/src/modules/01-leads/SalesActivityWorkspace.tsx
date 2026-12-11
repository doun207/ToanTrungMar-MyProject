'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  RefreshCw,
  ShieldBan,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '@/core/http/client';
import { subscribeDataSync } from '@/core/http/data-sync-bus';
import { useSession } from '@/core/session/SessionContext';
import type { PersonalDashboardPayload } from '@/app/(workspace)/dashboard/dashboard-helpers';
import type { ShiftBriefingDto } from '@/components/notifications/ShiftCatchUpModal';
import {
  GoogleAdsDateRangePicker,
  type GoogleAdsDateApplyPayload,
} from '@/components/common/GoogleAdsDateRangePicker';
import { ExcelGoogleSheetMenuButton } from '@/components/common/ExcelGoogleSheetMenuButton';
import {
  formatVnDateTime,
  getInitials,
  getTodayVnYmd,
  type ActionBucketKey,
  type ActionGroupKey,
  type BarMetricMode,
  type SalesActivityPayload,
  type SalesChartRow,
} from './sales-activity-helpers';
import { SalesActivityChartsAndActionBar } from './SalesActivityChartsAndActionBar';
import { SalesActionQueueSection } from './SalesActionQueueSection';
import { SalesAssignedLeadsSection } from './SalesAssignedLeadsSection';
import { SalesDailyWorkLogSection } from './SalesDailyWorkLogSection';
import { SalesLossAndRiskSection } from './SalesLossAndRiskSection';
import { SalesQuickActionModals } from './SalesQuickActionModals';

export function SalesActivityWorkspace() {
  const { user } = useSession();
  const userId = user?.id ?? null;
  const userRoleCode = user?.roleCode ?? null;
  const userFullName = user?.fullName ?? '';

  const searchParams = useSearchParams();
  const urlSalesId = searchParams?.get('salesId') || '';
  const urlBriefing = searchParams?.get('briefing') === '1';
  const urlTab = searchParams?.get('tab') || null;

  const [salesId, setSalesId] = useState<string>(urlSalesId || 'all');
  const [barMetricMode, setBarMetricMode] = useState<BarMetricMode>('grouped');
  const [preset, setPreset] = useState<string>('30D');
  const [from, setFrom] = useState<string>('');
  const [to, setTo] = useState<string>('');
  const [dailyDate, setDailyDate] = useState<string>(() => getTodayVnYmd());
  const [actionGroup, setActionGroup] = useState<ActionGroupKey>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [activeBucket, setActiveBucket] = useState<ActionBucketKey>(null);

  const [data, setData] = useState<SalesActivityPayload | null>(null);
  const [briefing, setBriefing] = useState<ShiftBriefingDto | null>(null);
  const [personal, setPersonal] = useState<PersonalDashboardPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [detailLeadId, setDetailLeadId] = useState<number | null>(null);

  const dailySectionRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const reqSeqRef = useRef<number>(0);
  const lastAppliedUrlSalesIdRef = useRef<string>(urlSalesId);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (urlSalesId && urlSalesId !== lastAppliedUrlSalesIdRef.current) {
      lastAppliedUrlSalesIdRef.current = urlSalesId;
      setSalesId(urlSalesId);
    }
  }, [urlSalesId]);

  const isDesignerBlocked = userRoleCode === 'DESIGNER';

  const fetchAll = useCallback(
    async (opts?: { includeAuxiliary?: boolean }) => {
      if (!userId || userRoleCode === 'DESIGNER') {
        setIsLoading(false);
        return;
      }
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = ++reqSeqRef.current;

      setIsLoading(true);
      setErrorMsg(null);
      try {
        const qs = new URLSearchParams({
          preset,
          salesId,
          status: 'all',
          dailyDate,
          actionGroup,
        });
        if (preset === 'CUSTOM' && from && to) {
          qs.set('from', from);
          qs.set('to', to);
        }
        if (debouncedSearch) {
          qs.set('search', debouncedSearch);
        }

        const shouldFetchAux = opts?.includeAuxiliary !== false;
        const [salesRes, briefingRes, personalRes] = await Promise.all([
          apiRequest<SalesActivityPayload>(`/api/v1/sales/activity?${qs.toString()}`, {
            skipCache: true,
            signal: controller.signal,
          }),
          shouldFetchAux
            ? apiRequest<ShiftBriefingDto>('/api/v1/notifications/shift-briefing', {
                skipCache: true,
                signal: controller.signal,
              }).catch(() => null)
            : Promise.resolve(null),
          shouldFetchAux
            ? apiRequest<PersonalDashboardPayload>('/api/v1/dashboard/personal', {
                skipCache: true,
                signal: controller.signal,
              }).catch(() => null)
            : Promise.resolve(null),
        ]);

        if (controller.signal.aborted || seq !== reqSeqRef.current) return;
        setData(salesRes);
        if (briefingRes) setBriefing(briefingRes);
        if (personalRes) setPersonal(personalRes);
      } catch (err) {
        if (controller.signal.aborted || seq !== reqSeqRef.current) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setErrorMsg(
          err instanceof Error ? err.message : 'Không thể tải dữ liệu hoạt động kinh doanh.',
        );
      } finally {
        if (!controller.signal.aborted && seq === reqSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [userId, userRoleCode, preset, from, to, salesId, dailyDate, actionGroup, debouncedSearch],
  );

  useEffect(() => {
    void fetchAll({ includeAuxiliary: true });
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchAll]);

  // Chống vòng lặp API (SAL-15): debounce 450ms khi tab /leads cập nhật dữ liệu mới
  useEffect(() => {
    let syncTimer: number | null = null;
    const unsub = subscribeDataSync(['leads', 'reports', 'notifications'], () => {
      if (syncTimer !== null) window.clearTimeout(syncTimer);
      syncTimer = window.setTimeout(() => {
        void fetchAll({ includeAuxiliary: true });
      }, 450);
    });
    return () => {
      if (syncTimer !== null) window.clearTimeout(syncTimer);
      unsub();
    };
  }, [fetchAll]);

  const handleApplyDate = (next: GoogleAdsDateApplyPayload) => {
    setPreset(next.preset);
    setFrom(next.from);
    setTo(next.to);
  };

  const maxSalesBarValue = useMemo(() => {
    if (!data || data.bySalesChart.length === 0) return 1;
    if (barMetricMode === 'new_lead') return Math.max(1, ...data.bySalesChart.map((r) => r.newLead));
    if (barMetricMode === 'quoting') {
      return Math.max(1, ...data.bySalesChart.map((r) => r.quoting + r.quoteSent));
    }
    if (barMetricMode === 'won') return Math.max(1, ...data.bySalesChart.map((r) => r.won));
    if (barMetricMode === 'lost') return Math.max(1, ...data.bySalesChart.map((r) => r.lost));
    return Math.max(
      1,
      ...data.bySalesChart.flatMap((r) => [r.newLead, r.quoting + r.quoteSent, r.won, r.lost]),
    );
  }, [data, barMetricMode]);

  const selectedSalesName = useMemo(() => {
    if (!data) return 'Toàn đội ngũ';
    if (data.scope.restrictToSelf) return userFullName || 'Cá nhân';
    if (!data.scope.salesId) return 'Toàn đội ngũ';
    return (
      data.salesList.find((s) => s.id === data.scope.salesId)?.fullName ||
      `Sales #${data.scope.salesId}`
    );
  }, [data, userFullName]);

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
      return { ...s, wonCount, winRatePct };
    });
  }, [data?.bySalesSummary, data?.bySalesChart]);

  const slaHealthByLeadId = useMemo(() => {
    const map = new Map<
      number,
      {
        key: 'quote_overdue' | 'pending_receive' | 'stagnant' | 'won' | 'lost' | 'ok';
        label: string;
        cls: string;
        idleDays: number;
      }
    >();
    const overdue7dSet = new Set((data?.actionNeeded?.quoteOverdue7d.items || []).map((i) => i.leadId));
    const pendingSet = new Set((data?.actionNeeded?.pendingReceive.items || []).map((i) => i.leadId));
    const followUpSet = new Set((data?.actionNeeded?.overdueFollowUp.items || []).map((i) => i.leadId));
    const nowMs = Date.now();
    for (const lead of data?.leads || []) {
      const refIso = lead.lastActivityAt || lead.updatedAt || lead.createdAt;
      const idleDays = Math.max(
        0,
        Math.floor((nowMs - new Date(refIso).getTime()) / (1000 * 60 * 60 * 24)),
      );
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
        followUpSet.has(lead.id)
      ) {
        map.set(lead.id, {
          key: 'stagnant',
          label: idleDays >= 7 ? `Im ắng ${idleDays} ngày` : 'Cần cập nhật ghi chú',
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
          label: 'Đúng nhịp chăm sóc',
          cls: 'bg-teal-50 text-teal-700 border-teal-200',
          idleDays,
        });
      }
    }
    return map;
  }, [data?.leads, data?.actionNeeded]);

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
        title: 'Dự án cần giữ nhịp chăm sóc',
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

  if (isDesignerBlocked) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-3">
        <ShieldBan className="w-10 h-10 text-rose-500 mx-auto" />
        <h1 className="text-base font-bold text-slate-900">
          Tài khoản Thiết kế không truy cập màn hình Kinh doanh
        </h1>
        <p className="text-xs text-slate-500">
          Theo phân quyền hệ thống, bộ phận Thiết kế tác nghiệp trực tiếp tại AI Design Studio.
        </p>
        <Link
          href="/design"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F275C] text-white text-xs font-bold"
        >
          <span>Mở AI Design Studio</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    );
  }

  const salesLeadExportQuery = salesId !== 'all' ? `?salesId=${encodeURIComponent(salesId)}` : '';
  const salesLeadPdfQuery =
    salesId !== 'all' ? `?salesId=${encodeURIComponent(salesId)}&format=pdf` : '?format=pdf';

  return (
    <div className="space-y-3.5">
      {/* HEADER & BỘ LỌC TOÀN TRANG */}
      <section className="rounded-2xl bg-white border border-slate-200/75 p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#EEF2FF] text-[#1E3A8A] grid place-items-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">
                Trung tâm Kinh doanh
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#1E3A8A] text-xs font-semibold">
                {selectedSalesName}
              </span>
              <span className="px-2 py-0.5 rounded-full border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                Chỉ xem hoạt động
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
              Theo dõi quy trình làm việc, tiến độ chăm sóc SLA và nhật ký hoạt động của đội ngũ Kinh doanh. Thao tác xử lý hồ sơ thực hiện bên Quản lí khách.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!data?.scope.restrictToSelf && (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
              <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                aria-label="Chọn nhân viên Sales"
                data-testid="header-sales-select"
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
            onClick={() => void fetchAll({ includeAuxiliary: true })}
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
                description:
                  'Tạo & mở thẳng Google Sheet có sẵn bảng hiệu suất Sales và danh sách hồ sơ',
                kind: 'open_gsheet',
                googleSheetExport: {
                  source: 'sales',
                  params: {
                    preset,
                    ...(preset === 'CUSTOM' && from && to ? { from, to } : {}),
                    ...(salesId !== 'all' ? { salesId } : {}),
                    dailyDate,
                  },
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

      {/* KHỐI 1: CẢNH BÁO TỒN ĐỌNG & TUÂN THỦ QUY TRÌNH SLA (CHỈ XEM) */}
      <SalesActionQueueSection
        data={data}
        briefing={briefing}
        personal={personal}
        initialTabFromUrl={urlTab}
        hasBriefingParam={urlBriefing}
        onOpenLeadDetail={(leadId) => setDetailLeadId(leadId)}
      />

      {/* KPI TỔNG QUAN & BIỂU ĐỒ NGUYÊN BẢN FEEDBACK 2 */}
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

      {/* BẢNG KIỂM SOÁT HIỆU SUẤT TỪNG NHÂN VIÊN SALES (Giám đốc / Trưởng phòng check nhanh) */}
      {salesControlRows.length > 0 && (
        <section className="rounded-2xl bg-white border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Bảng kiểm soát hiệu suất từng nhân viên Sales
              </h2>
              <p className="text-[11px] text-slate-500">
                Nhấn vào 1 nhân viên để lọc hồ sơ hoặc bấm &ldquo;Soi HĐ hôm nay&rdquo; để xem chi tiết nhật ký làm việc.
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
                  <th className="py-2.5 px-3 font-semibold text-right">Cần bám sát</th>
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
                      <td className="py-2.5 pl-3 pr-4 text-slate-600">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 max-w-[230px]">
                            <div className="truncate font-medium">
                              {row.lastBusinessActivityLabel || 'Chưa ghi nhận'}
                            </div>
                            {row.lastBusinessActivityAt && (
                              <div className="text-[10px] text-slate-400 tabular-nums">
                                {formatVnDateTime(row.lastBusinessActivityAt)}
                              </div>
                            )}
                          </div>
                          {!data?.scope.restrictToSelf && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSalesId(String(row.salesId));
                                setDailyDate(getTodayVnYmd());
                                dailySectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                              }}
                              className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-[11px] font-semibold text-[#1E3A8A] shrink-0"
                            >
                              Soi HĐ hôm nay
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* KHỐI 3: NHẬT KÝ CÔNG VIỆC TRONG NGÀY & GIÁM SÁT HOẠT ĐỘNG NVKD */}
      <div ref={dailySectionRef}>
        <SalesDailyWorkLogSection
          data={data}
          salesId={salesId}
          onChangeSalesId={(nextId) => setSalesId(nextId)}
          dailyDate={dailyDate}
          onChangeDailyDate={(nextYmd) => setDailyDate(nextYmd)}
          actionGroup={actionGroup}
          onChangeActionGroup={(nextGrp) => setActionGroup(nextGrp)}
          searchInput={searchInput}
          onChangeSearchInput={(nextVal) => setSearchInput(nextVal)}
          onOpenLeadDetail={(leadId) => setDetailLeadId(leadId)}
        />
      </div>

      {/* KHỐI 4: PHÂN TÍCH LÝ DO THẤT BẠI & RADAR DÒ GIÁ */}
      <SalesLossAndRiskSection
        lossAndRisk={data?.lossAndRisk}
        allLeads={data?.leads || []}
        totalLostCount={data?.kpis.lostCount ?? 0}
        isAnonymized={Boolean(data?.scope.isAnonymized)}
        restrictToSelf={Boolean(data?.scope.restrictToSelf)}
        onOpenLeadDetail={(leadId) => setDetailLeadId(leadId)}
      />

      {/* HỒ SƠ SALES PHỤ TRÁCH (CHẾ ĐỘ KIỂM TRA QUY TRÌNH - CHỈ XEM) */}
      <SalesAssignedLeadsSection
        leads={data?.leads || []}
        slaHealthByLeadId={slaHealthByLeadId}
        searchInput={searchInput}
        onChangeSearchInput={setSearchInput}
        restrictToSelf={Boolean(data?.scope.restrictToSelf)}
        onSelectSalesFilter={(nextId) => setSalesId(nextId)}
        onOpenLeadDetail={(leadId) => setDetailLeadId(leadId)}
      />

      <SalesQuickActionModals
        detailLeadId={detailLeadId}
        onCloseDetail={() => setDetailLeadId(null)}
        isAnonymized={Boolean(data?.scope.isAnonymized)}
      />
    </div>
  );
}
