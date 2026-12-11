'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  UI_VOCABULARY,
  formatSafePeriodComparison,
  hasUserPermission,
  type DashboardDatePreset,
  type ReportsDashboardDto,
} from '@toantrung/contracts';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  BellRing,
  Clock,
  FolderOpen,
  Globe,
  Megaphone,
  Moon,
  Plus,
  RefreshCw,
  Sparkles,
  Sun,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useSession } from '@/core/session/SessionContext';
import { apiRequest, peekApiCacheEntry } from '@/core/http/client';
import { subscribeDataSync } from '@/core/http/data-sync-bus';
import { loadRouteState, saveRouteState } from '@/core/http/route-state';
import { useDashboardScope } from '@/core/dashboard/useDashboardScope';
import { GoogleAdsDateRangePicker } from '@/components/common/GoogleAdsDateRangePicker';
import { AnimatedMetricNumber } from '@/components/common/AnimatedMetricNumber';
import { formatVnDate, getVnHour } from '@/core/format/date';
import {
  FunnelAnomalyGuardStrip,
  KpiAuditLineageDrawer,
  type LineageMetricType,
} from '@/core/components/common/KpiAuditLineageDrawer';
import { type ShiftBriefingDto } from '@/components/notifications/ShiftCatchUpModal';

import { DashboardWebsitesAndActivitySection } from './DashboardWebsitesAndActivitySection';
import {
  buildDashboardApiPath,
  mapToDashboardPreset,
  type PersonalDashboardPayload,
} from './dashboard-helpers';

export default function DashboardPage() {
  const { user } = useSession();
  const [auditLineageMetric, setAuditLineageMetric] = useState<LineageMetricType | null>(null);
  const { scope, hydrated, updateScope } = useDashboardScope({ includeWebsiteInUrl: false });
  const apiPath = useMemo(() => buildDashboardApiPath(scope), [scope]);

  const [reportState, setReportState] = useState<{
    path: string;
    data: ReportsDashboardDto;
  } | null>(() => {
    const cached = peekApiCacheEntry<ReportsDashboardDto>(apiPath);
    return cached ? { path: apiPath, data: cached.data } : null;
  });
  const report = reportState && reportState.path === apiPath ? reportState.data : null;

  const [personal, setPersonal] = useState<PersonalDashboardPayload | null>(() => {
    const cached = peekApiCacheEntry<PersonalDashboardPayload>('/api/v1/dashboard/personal');
    return cached ? cached.data : null;
  });
  const [shiftBriefing, setShiftBriefing] = useState<ShiftBriefingDto | null>(() => {
    const cached = peekApiCacheEntry<ShiftBriefingDto>('/api/v1/notifications/shift-briefing');
    return cached ? cached.data : null;
  });
  const [rightCardTab, setRightCardTab] = useState<'lead_overview' | 'team_activity'>(
    'lead_overview',
  );
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(
    () => !peekApiCacheEntry<ReportsDashboardDto>(apiPath),
  );
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const reqSeqRef = useRef<number>(0);
  const activePathRef = useRef<string>(apiPath);
  activePathRef.current = apiPath;

  useEffect(() => {
    const entry = peekApiCacheEntry<ReportsDashboardDto>(apiPath);
    if (entry) {
      setReportState({ path: apiPath, data: entry.data });
      setIsLoading(false);
    } else {
      setReportState(null);
      setIsLoading(true);
    }
  }, [apiPath]);

  const fetchPersonal = useCallback(async (opts?: { skipCache?: boolean }) => {
    try {
      const res = await apiRequest<PersonalDashboardPayload>('/api/v1/dashboard/personal', {
        skipCache: Boolean(opts?.skipCache),
      });
      setPersonal(res);
    } catch {
      // keep existing personal view
    }
  }, []);

  const fetchShiftBriefing = useCallback(async (opts?: { skipCache?: boolean }) => {
    try {
      const res = await apiRequest<ShiftBriefingDto>('/api/v1/notifications/shift-briefing', {
        skipCache: Boolean(opts?.skipCache),
      });
      setShiftBriefing(res);
    } catch {
      // silent fail so dashboard rendering never blocks
    }
  }, []);

  const fetchDashboard = useCallback(
    async (opts?: { manual?: boolean; silent?: boolean; signal?: AbortSignal }) => {
      const requestPath = apiPath;
      const seq = ++reqSeqRef.current;
      if (opts?.manual) setIsRefreshing(true);
      if (!opts?.silent) setFetchError(null);
      try {
        const res = await apiRequest<ReportsDashboardDto>(requestPath, {
          signal: opts?.signal,
          skipCache: Boolean(opts?.manual || opts?.silent),
          onRevalidated: (fresh) => {
            if (activePathRef.current !== requestPath) return;
            setReportState({ path: requestPath, data: fresh });
          },
        });
        if (opts?.signal?.aborted || seq !== reqSeqRef.current || activePathRef.current !== requestPath) {
          return;
        }
        setReportState({ path: requestPath, data: res });
      } catch (err) {
        if (opts?.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        if (seq === reqSeqRef.current && !opts?.silent) {
          setFetchError(
            err instanceof Error ? err.message : UI_VOCABULARY.fallbacks.loadError,
          );
        }
      } finally {
        if (!opts?.signal?.aborted && seq === reqSeqRef.current) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [apiPath],
  );

  useEffect(() => {
    if (!hydrated || !user) return;
    if (scope.preset === 'CUSTOM' && (!scope.from || !scope.to)) return;

    const controller = new AbortController();
    const cached = peekApiCacheEntry<ReportsDashboardDto>(apiPath);
    if (!cached || !cached.isFresh) {
      void fetchDashboard({ silent: Boolean(cached), signal: controller.signal });
    }
    const cachedPersonal = peekApiCacheEntry<PersonalDashboardPayload>('/api/v1/dashboard/personal');
    if (!cachedPersonal || !cachedPersonal.isFresh) {
      void fetchPersonal({ skipCache: Boolean(cachedPersonal) });
    }
    const cachedShift = peekApiCacheEntry<ShiftBriefingDto>('/api/v1/notifications/shift-briefing');
    if (!cachedShift || !cachedShift.isFresh) {
      void fetchShiftBriefing({ skipCache: Boolean(cachedShift) });
    }

    let syncDebounceTimer: number | null = null;
    const unsubscribe = subscribeDataSync(
      ['reports', 'leads', 'tracking', 'ads', 'seo_articles', 'seo_reports', 'design', 'websites', 'auth', 'notifications'],
      (ev) => {
        const needsPersonal = ev.domains.some(
          (d) => d === 'leads' || d === 'notifications' || d === 'design',
        );
        if (syncDebounceTimer !== null) window.clearTimeout(syncDebounceTimer);
        syncDebounceTimer = window.setTimeout(
          () => {
            syncDebounceTimer = null;
            void fetchDashboard({ silent: true });
            if (needsPersonal) {
              void fetchPersonal({ skipCache: true });
              void fetchShiftBriefing({ skipCache: true });
            }
          },
          needsPersonal ? 120 : 900,
        );
      },
    );

    return () => {
      controller.abort();
      if (syncDebounceTimer !== null) window.clearTimeout(syncDebounceTimer);
      unsubscribe();
    };
  }, [hydrated, user, apiPath, scope.preset, scope.from, scope.to, fetchDashboard, fetchPersonal, fetchShiftBriefing]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const scroller = document.getElementById('main-workspace-content');
    if (!scroller) return;
    const saved = loadRouteState<{ scrollTop?: number }>('dashboard');
    if (saved?.scrollTop && saved.scrollTop > 0) {
      requestAnimationFrame(() => {
        scroller.scrollTop = saved.scrollTop ?? 0;
      });
    }
    return () => {
      saveRouteState('dashboard', { scrollTop: scroller.scrollTop });
    };
  }, []);

  useEffect(() => {
    const handleGlobalSearch = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      setSearchTerm(typeof detail === 'string' ? detail.trim().toLowerCase() : '');
    };
    window.addEventListener('tt-global-search', handleGlobalSearch as EventListener);
    return () =>
      window.removeEventListener('tt-global-search', handleGlobalSearch as EventListener);
  }, []);

  const scopeQueryForLinks = useMemo(() => {
    const qs = new URLSearchParams();
    qs.set('preset', scope.preset);
    if (scope.preset === 'CUSTOM' && scope.from && scope.to) {
      qs.set('from', scope.from);
      qs.set('to', scope.to);
    }
    return qs.toString();
  }, [scope.preset, scope.from, scope.to]);

  const periodComp = useMemo(() => {
    if (!report || !report.previousOverview) return null;
    return formatSafePeriodComparison(
      report.overview.totalLeadsL1,
      report.previousOverview.totalLeadsL1,
    );
  }, [report]);

  const websiteRows = useMemo(() => {
    const list = report?.websiteSummaries || [];
    if (!searchTerm) return list;
    return list.filter(
      (w) =>
        w.shortName.toLowerCase().includes(searchTerm) ||
        w.domain.toLowerCase().includes(searchTerm),
    );
  }, [report?.websiteSummaries, searchTerm]);

  const totalSystemPageViews = useMemo(() => {
    const rows = report?.websiteSummaries || [];
    let hasAny = false;
    let sum = 0;
    for (const r of rows) {
      if (r.pageViews !== null) {
        hasAny = true;
        sum += r.pageViews;
      }
    }
    return hasAny ? sum : null;
  }, [report?.websiteSummaries]);

  const totalSystemGscClicks = useMemo(() => {
    const rows = report?.websiteSummaries || [];
    let hasAny = false;
    let sum = 0;
    for (const r of rows) {
      if (r.gscClicks !== null) {
        hasAny = true;
        sum += r.gscClicks;
      }
    }
    return hasAny ? sum : null;
  }, [report?.websiteSummaries]);

  // Biểu đồ vùng (Interactive Area Chart)
  const chartPoints = report?.leadTrend || [];
  const areaChart = useMemo(() => {
    if (chartPoints.length === 0) return null;
    const W = 560;
    const H = 164;
    const padL = 28;
    const padR = 16;
    const padT = 22;
    const padB = 26;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const maxV = Math.max(4, ...chartPoints.map((p) => p.totalL1));
    const gridTicks = [0, Math.round(maxV / 2), maxV];

    const pts = chartPoints.map((p, i) => {
      const x =
        chartPoints.length === 1
          ? padL + innerW / 2
          : padL + (i / (chartPoints.length - 1)) * innerW;
      const y = padT + innerH - (p.totalL1 / maxV) * innerH;
      return { ...p, x, y, index: i };
    });

    const linePath = pts
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;

    return { W, H, padL, padR, padT, padB, innerH, maxV, gridTicks, pts, linePath, areaPath };
  }, [chartPoints]);

  const funnelStages = useMemo(() => {
    const ov = report?.overview;
    if (!ov) return [];
    const total = Math.max(1, ov.validLeadsL2);
    const newCount = Math.max(
      0,
      ov.validLeadsL2 - ov.quotingCount - ov.quoteSentCount - ov.wonCount - ov.lostCount,
    );
    return [
      { key: 'new_lead', label: 'Vừa nhận', count: newCount, pct: Math.round((newCount / total) * 100), color: 'bg-violet-500', dot: 'bg-violet-500' },
      { key: 'quoting', label: 'Đang báo giá', count: ov.quotingCount, pct: Math.round((ov.quotingCount / total) * 100), color: 'bg-blue-500', dot: 'bg-blue-500' },
      { key: 'quote_sent', label: 'Đã gửi BG', count: ov.quoteSentCount, pct: Math.round((ov.quoteSentCount / total) * 100), color: 'bg-amber-500', dot: 'bg-amber-500' },
      { key: 'won', label: 'Chốt đơn', count: ov.wonCount, pct: Math.round((ov.wonCount / total) * 100), color: 'bg-emerald-500', dot: 'bg-emerald-500' },
      { key: 'lost', label: 'Thất bại', count: ov.lostCount, pct: Math.round((ov.lostCount / total) * 100), color: 'bg-slate-300', dot: 'bg-slate-400' },
    ];
  }, [report?.overview]);

  const dq = report?.dataQualitySummary;
  const pulseGradId = useId();
  const canViewLeads = user ? hasUserPermission(user, 'LEAD_VIEW_OWN') : false;
  const canCreateLead = user ? hasUserPermission(user, 'LEAD_CREATE') : false;
  const canViewSeo = user
    ? hasUserPermission(user, 'AI_MARKETING_SEO') ||
      hasUserPermission(user, 'TRACKING_ADS_OPTIMIZE')
    : false;
  const canViewTracking = user
    ? hasUserPermission(user, 'TRACKING_ADS_OPTIMIZE') || user.roleCode === 'BOD'
    : false;
  const canViewDesign = user ? hasUserPermission(user, 'AI_DESIGN') : false;
  const canViewSettings = user ? hasUserPermission(user, 'SYSTEM_USER_ADMIN') : false;

  const greetingLabel = useMemo(() => {
    const h = getVnHour();
    if (h < 12) return 'Chào buổi sáng';
    if (h < 18) return 'Chào buổi chiều';
    return 'Chào buổi tối';
  }, []);

  const todayFormattedVi = useMemo(() => {
    const formatted = formatVnDate(new Date(), {
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    return formatted || personal?.vnDateToday || '';
  }, [personal?.vnDateToday]);

  const hoveredPoint =
    areaChart && hoveredDayIdx !== null && areaChart.pts[hoveredDayIdx]
      ? areaChart.pts[hoveredDayIdx]
      : null;

  return (
    <div className="max-w-[1600px] mx-auto space-y-3">
      {/* ===================================================================== */}
      {/* THANH CÔNG CỤ GỌN (Lọc ngày + Thao tác nhanh, bỏ khung chào thừa)     */}
      {/* ===================================================================== */}
      <section className="relative z-20 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <GoogleAdsDateRangePicker
            preset={scope.preset}
            from={scope.from}
            to={scope.to}
            allowAll={false}
            align="left"
            size="sm"
            showStepButtons={true}
            onApply={(next) => {
              updateScope({
                preset: mapToDashboardPreset(next.preset),
                from: next.from,
                to: next.to,
              });
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canCreateLead && (
            <Link
              href="/leads?create=1"
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-[#0F275C] hover:bg-[#1E3A8A] text-white text-xs font-semibold shadow-xs transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{UI_VOCABULARY.actions.createLead}</span>
            </Link>
          )}
          {canViewDesign && (
            <Link
              href="/design"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-white border border-slate-200/90 hover:bg-violet-50 text-slate-700 hover:text-violet-800 text-xs font-semibold transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-violet-600" />
              <span>Brief AI</span>
            </Link>
          )}
          <Link
            href={`/reports?tab=shared_files&${scopeQueryForLinks}`}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-white border border-slate-200/90 hover:bg-blue-50 text-slate-700 hover:text-[#1E3A8A] text-xs font-semibold transition"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#1E3A8A]" />
            <span className="hidden sm:inline">Kho dữ liệu</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              void fetchDashboard({ manual: true });
              void fetchPersonal({ skipCache: true });
              void fetchShiftBriefing({ skipCache: true });
            }}
            disabled={isRefreshing}
            aria-label="Làm mới dữ liệu"
            title="Làm mới dữ liệu"
            className="w-8 h-8 rounded-xl bg-white border border-slate-200/90 hover:bg-slate-100 text-slate-600 grid place-items-center transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#1E3A8A]' : ''}`} />
          </button>
        </div>
      </section>

      {fetchError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50/90 px-4 py-2.5 text-xs text-rose-800 flex items-center justify-between gap-3"
        >
          <span>{fetchError}</span>
          <button
            type="button"
            onClick={() => void fetchDashboard({ manual: true })}
            className="font-semibold underline shrink-0"
          >
            Thử tải lại
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* THANH NHẮC VIỆC ĐẦU CA GỌN 1 DÒNG → DẪN THẲNG SANG /sales?briefing=1  */}
      {/* ===================================================================== */}
      {shiftBriefing && (
        <section
          data-testid="dashboard-briefing-bar"
          aria-label="Việc đầu ca và thông báo ngoài giờ"
          className={`rounded-2xl border px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-2.5 ${
            shiftBriefing.totalPendingCount > 0
              ? 'bg-gradient-to-r from-amber-50/85 via-white to-indigo-50/40 border-amber-200/90'
              : 'bg-white border-slate-200/80'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span
              className={`w-8 h-8 rounded-xl grid place-items-center shrink-0 ${
                shiftBriefing.isWithinBusinessHours
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-indigo-100 text-indigo-700'
              }`}
            >
              {shiftBriefing.isWithinBusinessHours ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </span>

            <div className="flex flex-wrap items-center gap-2 min-w-0 text-xs">
              <span className="font-bold text-slate-900">
                {shiftBriefing.totalPendingCount > 0
                  ? `Bạn có ${shiftBriefing.totalPendingCount} việc đầu ca`
                  : 'Việc đầu ca đã xử lý xong'}
              </span>
              {shiftBriefing.unreceivedLeads.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-blue-100/85 text-[#1E3A8A] text-[11px] font-bold tabular-nums">
                  {shiftBriefing.unreceivedLeads.length} Lead chờ nhận
                </span>
              )}
              {shiftBriefing.pendingHandovers.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold tabular-nums">
                  {shiftBriefing.pendingHandovers.length} bàn giao
                </span>
              )}
              {(shiftBriefing.overdueQuotesCount ?? 0) > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[11px] font-bold tabular-nums">
                  {shiftBriefing.overdueQuotesCount} báo giá &gt;7 ngày
                </span>
              )}
              {shiftBriefing.offHoursCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold tabular-nums">
                  {shiftBriefing.offHoursCount} ngoài giờ
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <Clock className="w-3 h-3" />
                <span>
                  {shiftBriefing.isWithinBusinessHours ? 'Trong giờ hành chính' : 'Ngoài giờ'}
                </span>
              </span>
              {dq && (
                <span className="hidden lg:inline-flex items-center gap-2 text-[11px] text-slate-500 pl-2 border-l border-slate-200">
                  <Link
                    href={canViewLeads ? `/leads?missingProduct=1&${scopeQueryForLinks}` : '/reports'}
                    className="hover:text-[#1E3A8A]"
                  >
                    Thiếu SP: <strong className="text-slate-700">{dq.missingProductCount}</strong>
                  </Link>
                  <span>·</span>
                  <Link
                    href={canViewSettings ? '/settings?tab=sync' : `/reports?${scopeQueryForLinks}`}
                    className={dq.failingConnectionsCount > 0 ? 'text-rose-600 font-semibold' : 'text-emerald-700 font-semibold'}
                  >
                    {dq.failingConnectionsCount > 0 ? `${dq.failingConnectionsCount} lỗi kết nối` : 'Đồng bộ ổn định'}
                  </Link>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('tt-open-shift-briefing'));
                }
              }}
              className="h-8 px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tóm tắt ca</span>
            </button>
            <Link
              href={user?.roleCode === 'DESIGNER' ? '/design' : '/sales?briefing=1'}
              className="h-8 px-3 rounded-xl bg-[#0F275C] hover:bg-[#1E3A8A] text-white text-xs font-bold inline-flex items-center gap-1 shadow-xs transition"
            >
              <span>{user?.roleCode === 'DESIGNER' ? 'Mở Thiết kế →' : 'Mở Kinh doanh →'}</span>
            </Link>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* 4 THẺ KPI XU HƯỚNG (Bento Metric Cards chuẩn Executive)               */}
      {/* ===================================================================== */}
      <FunnelAnomalyGuardStrip />

      <section aria-label="4 chỉ số điều hành chính" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* KPI 1: Phễu Lead & Chốt đơn */}
        <Link
          href={canViewLeads ? `/leads?${scopeQueryForLinks}` : `/reports?${scopeQueryForLinks}`}
          className="group rounded-2xl bg-white border border-slate-200/75 hover:border-[#1E3A8A]/35 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_8px_24px_-8px_rgba(15,39,92,0.12)] transition-all flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Tổng Lead &amp; Chốt đơn
            </span>
            <span className="w-8 h-8 rounded-xl bg-blue-50 text-[#1E3A8A] grid place-items-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="text-[28px] leading-none font-extrabold text-slate-900 tabular-nums tracking-tight shrink-0">
                <AnimatedMetricNumber value={report?.overview?.totalLeadsL1 ?? null} />
              </span>
              <span className="text-xs text-slate-500 whitespace-nowrap">
                hợp lệ <strong className="text-slate-700">{report?.overview?.validLeadsL2 ?? 0}</strong>
              </span>
            </div>
            {periodComp && (
              <span
                title={periodComp.label}
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums whitespace-nowrap shrink-0 ${
                  periodComp.tone === 'positive'
                    ? 'bg-emerald-50 text-emerald-700'
                    : periodComp.tone === 'negative'
                      ? 'bg-rose-50 text-rose-700'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {periodComp.label
                  .replace(/\s*so với kỳ trước.*$/i, '')
                  .replace(/^Phát sinh mới\s+/i, '')
                  .replace(/\s*\(kỳ trước\s*=\s*0\)$/i, ' mới')}
              </span>
            )}
          </div>
          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              Tỷ lệ chốt <strong className="text-emerald-700">{report?.overview?.winRateText || '—'}</strong> ·{' '}
              <strong className="text-slate-800">{report?.overview?.wonCount ?? 0}</strong> đơn
            </span>
            <div className="inline-flex items-center gap-1.5">
              {canViewLeads && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setAuditLineageMetric('received_leads');
                  }}
                  title="Đối chứng gốc danh sách Lead KPI"
                  className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-[#0F275C] transition"
                >
                  Đối chứng
                </button>
              )}
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#1E3A8A] transition" />
            </div>
          </div>
        </Link>

        {/* KPI 2: Chi phí Ads & Kênh */}
        <Link
          href={canViewTracking ? `/tracking?${scopeQueryForLinks}` : `/reports?${scopeQueryForLinks}`}
          className="group rounded-2xl bg-white border border-slate-200/75 hover:border-[#1E3A8A]/35 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_8px_24px_-8px_rgba(15,39,92,0.12)] transition-all flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Chi phí Ads &amp; Kênh
            </span>
            <span className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 grid place-items-center shrink-0">
              <Megaphone className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl 2xl:text-[26px] leading-none font-extrabold text-slate-900 tabular-nums tracking-tight whitespace-nowrap">
              {report?.marketingSummary?.totalAdsSpend
                ? `${Math.round(Number(report.marketingSummary.totalAdsSpend.formattedDecimal || 0)).toLocaleString('vi-VN')}\u00A0₫`
                : 'Chưa kết nối'}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold shrink-0">
              {report?.byChannel?.filter((c) => c.count > 0).length || 0} kênh
            </span>
          </div>
          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="truncate">
              Lead Ads hợp lệ: <strong className="text-slate-800">{report?.marketingSummary?.effectiveLeadsFromAds ?? 0}</strong>
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-600 transition shrink-0" />
          </div>
        </Link>

        {/* KPI 3: Lưu lượng Web & Click SEO */}
        <Link
          href={canViewSeo ? `/ads?${scopeQueryForLinks}` : `/reports?${scopeQueryForLinks}`}
          className="group rounded-2xl bg-white border border-slate-200/75 hover:border-[#1E3A8A]/35 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_8px_24px_-8px_rgba(15,39,92,0.12)] transition-all flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Lưu lượng &amp; SEO
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 grid place-items-center shrink-0">
              <Globe className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span className="text-[28px] leading-none font-extrabold text-slate-900 tabular-nums tracking-tight">
                <AnimatedMetricNumber value={totalSystemPageViews} />
              </span>
              <span className="text-xs text-slate-500">lượt xem</span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold tabular-nums">
              {totalSystemGscClicks?.toLocaleString('vi-VN') ?? '—'} SEO
            </span>
          </div>
          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              Bài đăng <strong className="text-slate-800">{report?.marketingSummary?.publishedSeoArticles ?? 0}</strong> · Nháp{' '}
              <strong className="text-amber-700">{report?.marketingSummary?.draftSeoArticles ?? 0}</strong>
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 transition" />
          </div>
        </Link>

        {/* KPI 4: Thiết kế AI 3D & Báo giá chưa có thiết kế */}
        <Link
          href={canViewDesign ? '/design' : `/reports?${scopeQueryForLinks}`}
          className="group rounded-2xl bg-white border border-slate-200/75 hover:border-[#1E3A8A]/35 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_8px_24px_-8px_rgba(15,39,92,0.12)] transition-all flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Thiết kế AI 3D
            </span>
            <span className="w-8 h-8 rounded-xl bg-violet-50 text-violet-600 grid place-items-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span className="text-[28px] leading-none font-extrabold text-slate-900 tabular-nums tracking-tight">
                <AnimatedMetricNumber value={report?.designSummary?.totalRequests ?? 0} />
              </span>
              <span className="text-xs text-slate-500">yêu cầu</span>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-violet-50 text-violet-700 text-[11px] font-semibold">
              Chờ {report?.designSummary?.pendingCount ?? 0}
            </span>
          </div>
          <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
            <span className="truncate">
              Báo giá chưa có TK:{' '}
              <strong
                className={
                  (personal?.quotingWithoutDesignCount ?? 0) > 0
                    ? 'text-amber-700 tabular-nums'
                    : 'text-slate-800 tabular-nums'
                }
              >
                {personal?.quotingWithoutDesignCount ?? 0}
              </strong>
              {' · '}
              Xong{' '}
              <strong className="text-slate-800 tabular-nums">
                {(report?.designSummary?.completed3dCount ?? 0) + (report?.designSummary?.completedBannerCount ?? 0)}
              </strong>
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-violet-600 transition shrink-0" />
          </div>
        </Link>
      </section>

      {/* ===================================================================== */}
      {/* TẦNG 2: HIỆU SUẤT 4 WEBSITE (7/12) + TỔNG QUAN KHÁCH HÀNG (5/12)      */}
      {/* ===================================================================== */}
      <DashboardWebsitesAndActivitySection
        isLoading={isLoading}
        hasReport={Boolean(report)}
        websiteRows={websiteRows}
        scopeQueryForLinks={scopeQueryForLinks}
        canViewLeads={canViewLeads}
        canViewDesign={canViewDesign}
        rightCardTab={rightCardTab}
        onChangeRightCardTab={setRightCardTab}
        funnelStages={funnelStages}
        productInsights={report?.productInsights || []}
        overview={report?.overview ?? null}
        recentActivities={personal?.recentActivities || []}
        recentDesigns={personal?.myDesignItems || []}
      />

      {/* ===================================================================== */}
      {/* TẦNG 3: NHỊP KHÁCH HÀNG THEO NGÀY (12/12)                             */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch">
        <section
          aria-labelledby="analytics-trend-heading"
          className="xl:col-span-12 rounded-2xl bg-white border border-slate-200/75 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-3"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#1E3A8A]" />
                <h2 id="analytics-trend-heading" className="text-sm font-bold text-slate-900">
                  Nhịp Khách hàng mới theo ngày
                </h2>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                {hoveredPoint ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#0F275C] text-white font-semibold tabular-nums">
                    {hoveredPoint.label}: {hoveredPoint.totalL1} Khách
                  </span>
                ) : (
                  <span>
                    Đỉnh kỳ:{' '}
                    <strong className="text-slate-800 tabular-nums">
                      {Math.max(0, ...chartPoints.map((p) => p.totalL1))}
                    </strong>
                    /ngày
                  </span>
                )}
              </div>
            </div>

            {areaChart ? (
              <div className="relative">
                <svg
                  viewBox={`0 0 ${areaChart.W} ${areaChart.H}`}
                  className="w-full h-[165px] overflow-visible select-none"
                  role="img"
                  aria-label="Biểu đồ Khách mới theo ngày"
                  onMouseLeave={() => setHoveredDayIdx(null)}
                >
                  <defs>
                    <linearGradient id={pulseGradId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563EB" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>

                  {areaChart.gridTicks.map((tick) => {
                    const y = areaChart.padT + areaChart.innerH - (tick / areaChart.maxV) * areaChart.innerH;
                    return (
                      <g key={`grid-${tick}`}>
                        <line
                          x1={areaChart.padL}
                          y1={y}
                          x2={areaChart.W - areaChart.padR}
                          y2={y}
                          stroke="#F1F5F9"
                          strokeWidth="1"
                        />
                        <text
                          x={areaChart.padL - 6}
                          y={y + 3}
                          textAnchor="end"
                          className="fill-slate-400 text-[9px] tabular-nums"
                        >
                          {tick}
                        </text>
                      </g>
                    );
                  })}

                  <path d={areaChart.areaPath} fill={`url(#${pulseGradId})`} />
                  <path
                    d={areaChart.linePath}
                    fill="none"
                    stroke="#1E3A8A"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {hoveredPoint && (
                    <line
                      x1={hoveredPoint.x}
                      y1={areaChart.padT}
                      x2={hoveredPoint.x}
                      y2={areaChart.padT + areaChart.innerH}
                      stroke="#93C5FD"
                      strokeDasharray="3 3"
                      strokeWidth="1.2"
                    />
                  )}

                  {areaChart.pts.map((pt) => {
                    const isHovered = hoveredDayIdx === pt.index;
                    return (
                      <g
                        key={pt.date}
                        onMouseEnter={() => setHoveredDayIdx(pt.index)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={pt.x - 12}
                          y={areaChart.padT}
                          width="24"
                          height={areaChart.innerH}
                          fill="transparent"
                        />
                        {(pt.totalL1 > 0 || isHovered) && (
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r={isHovered ? 5 : 3.5}
                            fill={isHovered ? '#1E3A8A' : '#FFFFFF'}
                            stroke="#1E3A8A"
                            strokeWidth="2"
                          />
                        )}
                      </g>
                    );
                  })}
                </svg>

                <div className="flex items-center justify-between text-[11px] text-slate-400 pl-7 pr-4 -mt-3 tabular-nums">
                  <span>{chartPoints[0]?.label}</span>
                  <span>{chartPoints[Math.floor(chartPoints.length / 2)]?.label}</span>
                  <span>{chartPoints[chartPoints.length - 1]?.label}</span>
                </div>
              </div>
            ) : (
              <div className="h-[160px] grid place-items-center text-xs text-slate-400">
                Chưa có dữ liệu biểu đồ trong kỳ đang chọn.
              </div>
            )}
          </div>
        </section>
      </div>
      {auditLineageMetric && (
        <KpiAuditLineageDrawer
          open={Boolean(auditLineageMetric)}
          onClose={() => setAuditLineageMetric(null)}
          metric={auditLineageMetric}
        />
      )}
    </div>
  );
}

