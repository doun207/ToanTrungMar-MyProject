'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Download,
  ExternalLink,
  FileText,
  Layers,
  LayoutDashboard,
  Link2,
  Megaphone,
  MousePointerClick,
  Plus,
  RefreshCw,
  Search,
  Share2,
  X,
} from 'lucide-react';
import {
  UI_VOCABULARY,
  formatSafePeriodComparison,
  hasBaPermission,
  type M02CampaignRowDto,
  type M02TrafficInteractionDto,
  type WebsiteConfigItemDto,
} from '@toantrung/contracts';
import { apiRequest, peekApiCacheEntry } from '@/core/http/client';
import { subscribeDataSync } from '@/core/http/data-sync-bus';
import { loadRouteState, saveRouteState } from '@/core/http/route-state';
import { useSession } from '@/core/session/SessionContext';
import { useDashboardScope } from '@/core/dashboard/useDashboardScope';
import { WebsiteDashboardHeader } from '@/components/common/WebsiteDashboardHeader';
import { AnimatedMetricNumber } from '@/components/common/AnimatedMetricNumber';
import { VerticalSectionNav } from '@/components/common/VerticalSectionNav';
import { MktSpreadsheetCalcBar, useMktExcelSelection } from '@/components/common/MktSpreadsheetCalcBar';
import { AdsExcelTableSection } from './AdsExcelTableSection';
import { AdsBreakdownsSection } from './AdsBreakdownsSection';
import { TrackingAdsAndGeoSections, TrackingChannelsSection } from './TrackingAdsAndGeoSections';
const CampaignDetailModal = dynamic(
  () => import('./CampaignDetailModal').then((m) => m.CampaignDetailModal),
  { ssr: false },
);
import {
  FunnelAnomalyGuardStrip,
  KpiAuditLineageDrawer,
  type LineageMetricType,
} from '@/core/components/common/KpiAuditLineageDrawer';

const MarketingTrafficChart = dynamic(
  () => import('./MarketingTrafficChart').then((m) => m.MarketingTrafficChart),
  {
    ssr: false,
    loading: () => (
      <div className="h-[296px] rounded-xl bg-slate-50 border border-slate-100 animate-pulse" />
    ),
  },
);

const MarketingChannelMixCard = dynamic(
  () => import('./MarketingTrafficChart').then((m) => m.MarketingChannelMixCard),
  {
    ssr: false,
    loading: () => (
      <div className="h-[260px] rounded-xl bg-slate-50 border border-slate-100 animate-pulse" />
    ),
  },
);

const GoogleAdsDualMetricChart = dynamic(
  () => import('./GoogleAdsDualMetricChart').then((m) => m.GoogleAdsDualMetricChart),
  {
    ssr: false,
    loading: () => (
      <div className="h-[280px] rounded-xl bg-slate-50 border border-slate-100 animate-pulse" />
    ),
  },
);

import {
  SECTION_META,
  VALID_TRACKING_SECTIONS,
  buildM02ApiPath,
  type MainBusinessTab,
  type TrackingSectionId,
  type TrafficTableSubTab,
} from './tracking-workspace-constants';

export function TrackingWorkspace() {
  const { user } = useSession();
  const [auditLineageMetric, setAuditLineageMetric] = useState<LineageMetricType | null>(null);
  const canDirectDesign = Boolean(user && hasBaPermission(user.roleCode, 'AI_DESIGN'));
  const { scope, hydrated, updateScope } = useDashboardScope();
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [activeSection, setActiveSection] = useState<TrackingSectionId>(() => {
    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      const sec = qs.get('section');
      if (sec === 'devices_geo') return 'landing_pages';
      if (sec && VALID_TRACKING_SECTIONS.has(sec)) return sec as TrackingSectionId;
      const t = qs.get('tab');
      if (t === 'ads') return 'ads_campaigns';
      if (t === 'traffic') return 'overview';
      const saved = loadRouteState<{
        activeSection?: string;
        businessTab?: MainBusinessTab;
        trafficSubTab?: TrafficTableSubTab;
      }>('tracking');
      if (saved?.activeSection === 'devices_geo') return 'landing_pages';
      if (saved?.activeSection && VALID_TRACKING_SECTIONS.has(saved.activeSection)) {
        return saved.activeSection as TrackingSectionId;
      }
      if (saved?.businessTab === 'ads') return 'ads_campaigns';
      if (saved?.trafficSubTab && VALID_TRACKING_SECTIONS.has(saved.trafficSubTab)) {
        return saved.trafficSubTab;
      }
    }
    return 'overview';
  });
  const [adsScopeMode, setAdsScopeMode] = useState<'all' | 'website'>(() => {
    const saved = loadRouteState<{ adsScopeMode?: 'all' | 'website' }>('tracking');
    return saved?.adsScopeMode || 'website';
  });
  const [lpCategoryFilter, setLpCategoryFilter] = useState<string>('all');
  const [hideNoiseLp, setHideNoiseLp] = useState<boolean>(true);
  const [lpPathQuery, setLpPathQuery] = useState<string>('');
  const [lpMinNewUsers, setLpMinNewUsers] = useState<'all' | 'gt0'>('all');
  const [lpMinSessions, setLpMinSessions] = useState<'all' | 'gt0'>('all');
  const [lpMinForms, setLpMinForms] = useState<'all' | 'gt0'>('all');
  const [lpMinLeads, setLpMinLeads] = useState<'all' | 'gt0'>('all');
  const [lpSortBy, setLpSortBy] = useState<'default' | 'newUsers_desc' | 'sessions_desc' | 'forms_desc' | 'leads_desc'>('default');
  const ga4ExcelCalc = useMktExcelSelection();

  const [page, setPage] = useState(() => loadRouteState<{ page?: number }>('tracking')?.page || 1);
  const [adsPage, setAdsPage] = useState(() => loadRouteState<{ adsPage?: number }>('tracking')?.adsPage || 1);
  const [searchTerm, setSearchTerm] = useState('');
  const [drawerCampaign, setDrawerCampaign] = useState<M02CampaignRowDto | null>(null);
  const [briefSubmittingId, setBriefSubmittingId] = useState<string | null>(null);
  const [briefNotice, setBriefNotice] = useState<string | null>(null);
  const reqSeqRef = useRef<number>(0);
  const prevScopeSigRef = useRef<string>(`${scope.websiteId}|${scope.preset}|${scope.from}|${scope.to}`);
  const scrollRestoredRef = useRef<boolean>(false);

  const handleCreateCampaignBrief = async (c: M02CampaignRowDto) => {
    setBriefSubmittingId(c.campaignId);
    setBriefNotice(null);
    try {
      const domain =
        data?.scope.domain ||
        (scope.websiteId && scope.websiteId !== 'all' ? scope.websiteId : 'toantrung.com.vn');
      const res = await apiRequest<{ ok: boolean; projectId: number; message: string }>('/api/v1/design', {
        method: 'POST',
        csrfToken: user?.csrfToken,
        body: {
          action: 'submit_marketing_brief',
          projectName: `Banner chiến dịch ${c.campaignName}`,
          taskCode: 'banner_generate',
          designType: 'banner',
          sourceModule: 'tracking',
          designBrief: {
            objective: `Tối ưu hiệu quả quảng cáo & CPL cho chiến dịch ${c.campaignName}`,
            websiteId: scope.websiteId !== 'all' ? scope.websiteId : domain,
            websiteDomain: domain,
            campaignId: c.campaignId,
            campaignName: c.campaignName,
            targetChannel: 'Google Ads Display / Search Landing',
            outputFormat: 'Banner 16:9 (1536×1024 px)',
            outputWidthPx: 1536,
            outputHeightPx: 1024,
            headlineText: `${c.campaignName} · Giải pháp LED Toàn Trung`,
            ctaText: 'Nhận báo giá ngay',
            baselineSnapshot: data
              ? {
                capturedAt: new Date().toISOString(),
                sourceModule: 'tracking',
                scopeLabel: `${c.campaignName} (${data.scope.startDate} → ${data.scope.endDate})`,
                dateFrom: data.scope.startDate,
                dateTo: data.scope.endDate,
                websiteId: scope.websiteId || 'all',
                websiteDomain: domain,
                campaignId: c.campaignId,
                campaignName: c.campaignName,
                metrics: {
                  adCost: c.cost,
                  receivedLeadCount: c.attributedLeadCount,
                  validLeadCount: c.validAttributedLeadCount,
                  costPerValidAdLead: c.costPerValidLead,
                  wonLeadCount: c.wonAttributedLeadCount,
                },
              }
              : null,
          },
        },
      });
      setBriefNotice(
        res.message || `Đã gửi Brief thiết kế #${res.projectId} cho chiến dịch "${c.campaignName}" sang Studio.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể gửi Brief thiết kế.');
    } finally {
      setBriefSubmittingId(null);
    }
  };

  const apiPath = useMemo(
    () => buildM02ApiPath(scope, page, adsPage, adsScopeMode, compareEnabled),
    [scope, page, adsPage, adsScopeMode, compareEnabled],
  );

  useEffect(() => {
    const onPlatformSwitch = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      if (key === 'ga4') setActiveSection('overview');
      if (key === 'ads') setActiveSection('ads_campaigns');
    };
    window.addEventListener('tt-google-platform-click', onPlatformSwitch as EventListener);
    return () =>
      window.removeEventListener('tt-google-platform-click', onPlatformSwitch as EventListener);
  }, []);
  const activePathRef = useRef<string>(apiPath);
  activePathRef.current = apiPath;

  const [dataState, setDataState] = useState<{
    path: string;
    data: M02TrafficInteractionDto;
  } | null>(() => {
    const cached = peekApiCacheEntry<M02TrafficInteractionDto>(apiPath);
    return cached ? { path: apiPath, data: cached.data } : null;
  });
  const data = dataState && dataState.path === apiPath ? dataState.data : null;

  const [knownWebsites, setKnownWebsites] = useState<WebsiteConfigItemDto[]>(
    () => peekApiCacheEntry<M02TrafficInteractionDto>(apiPath)?.data.coverage.availableWebsites || [],
  );
  const [loading, setLoading] = useState<boolean>(
    () => !peekApiCacheEntry<M02TrafficInteractionDto>(apiPath),
  );
  const [refreshing, setRefreshing] = useState(false);
  const [checkedAtIso, setCheckedAtIso] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const nextSig = `${scope.websiteId}|${scope.preset}|${scope.from}|${scope.to}`;
    if (prevScopeSigRef.current !== nextSig) {
      prevScopeSigRef.current = nextSig;
      setPage(1);
      setAdsPage(1);
      setDrawerCampaign(null);
      if (scope.websiteId && scope.websiteId !== 'all') {
        setAdsScopeMode('website');
      }
    }
  }, [scope.websiteId, scope.preset, scope.from, scope.to]);

  useEffect(() => {
    const cached = peekApiCacheEntry<M02TrafficInteractionDto>(apiPath);
    if (cached) {
      setDataState({ path: apiPath, data: cached.data });
      if (cached.data.coverage.availableWebsites?.length) {
        setKnownWebsites(cached.data.coverage.availableWebsites);
      }
      setCheckedAtIso(new Date(cached.timestamp).toISOString());
      setLoading(false);
      setRefreshing(false);
    } else {
      // Tuyệt đối không hiển thị dữ liệu phạm vi cũ dưới nhãn website/ngày mới
      setDataState(null);
      setLoading(true);
    }
  }, [apiPath]);

  const loadData = useCallback(
    async (opts?: { manual?: boolean; silent?: boolean; signal?: AbortSignal }) => {
      const requestPath = apiPath;
      const fetchPath = opts?.manual
        ? `${requestPath}${requestPath.includes('?') ? '&' : '?'}refresh=1`
        : requestPath;
      const seq = ++reqSeqRef.current;
      if (opts?.manual) setRefreshing(true);
      if (!opts?.silent) setErrorMsg(null);
      try {
        const res = await apiRequest<M02TrafficInteractionDto>(fetchPath, {
          signal: opts?.signal,
          skipCache: Boolean(opts?.manual || opts?.silent),
          onRevalidated: (fresh) => {
            if (activePathRef.current !== requestPath) return;
            setDataState({ path: requestPath, data: fresh });
            if (fresh.coverage.availableWebsites?.length) {
              setKnownWebsites(fresh.coverage.availableWebsites);
            }
            setCheckedAtIso(new Date().toISOString());
          },
        });
        if (opts?.signal?.aborted || seq !== reqSeqRef.current || activePathRef.current !== requestPath) {
          return;
        }
        setDataState({ path: requestPath, data: res });
        if (res.coverage.availableWebsites?.length) {
          setKnownWebsites(res.coverage.availableWebsites);
        }
        setCheckedAtIso(new Date().toISOString());
      } catch (err) {
        if (opts?.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        if (seq === reqSeqRef.current && !opts?.silent) {
          setErrorMsg(err instanceof Error ? err.message : UI_VOCABULARY.fallbacks.loadError);
        }
      } finally {
        if (!opts?.signal?.aborted && seq === reqSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [apiPath],
  );

  useEffect(() => {
    if (!hydrated) return;
    if (scope.preset === 'CUSTOM' && (!scope.from || !scope.to)) return;

    const controller = new AbortController();
    const cached = peekApiCacheEntry<M02TrafficInteractionDto>(apiPath);
    if (!cached || !cached.isFresh) {
      void loadData({ silent: Boolean(cached), signal: controller.signal });
    }

    const unsubscribe = subscribeDataSync(
      ['tracking', 'ads', 'leads', 'websites'],
      () => {
        void loadData({ silent: true });
      },
    );

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadData({ silent: true });
      }
    }, 5 * 60 * 1000);

    return () => {
      controller.abort();
      unsubscribe();
      window.clearInterval(pollTimer);
    };
  }, [hydrated, apiPath, scope.preset, scope.from, scope.to, loadData]);

  useEffect(() => {
    const isAds =
      activeSection === 'ads_campaigns' ||
      activeSection === 'ads_daily' ||
      activeSection === 'ads_landing_pages' ||
      activeSection === 'ads_search_terms' ||
      activeSection === 'ads_breakdowns';
    saveRouteState('tracking', {
      activeSection,
      businessTab: isAds ? 'ads' : 'traffic',
      trafficSubTab:
        activeSection === 'landing_pages' ||
          activeSection === 'channels' ||
          activeSection === 'actions'
          ? activeSection
          : 'landing_pages',
      adsScopeMode,
      page,
      adsPage,
    });
  }, [activeSection, adsScopeMode, page, adsPage]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const scroller = document.getElementById('main-workspace-content');
    if (!scroller) return;
    if (!scrollRestoredRef.current && data) {
      scrollRestoredRef.current = true;
      const saved = loadRouteState<{ scrollTop?: number }>('tracking_scroll');
      if (saved?.scrollTop && saved.scrollTop > 0) {
        requestAnimationFrame(() => {
          scroller.scrollTop = saved.scrollTop ?? 0;
        });
      }
    }
    return () => {
      saveRouteState('tracking_scroll', { scrollTop: scroller.scrollTop });
    };
  }, [data]);

  useEffect(() => {
    const onSearch = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      setSearchTerm(typeof detail === 'string' ? detail.trim().toLowerCase() : '');
    };
    window.addEventListener('tt-global-search', onSearch as EventListener);
    return () => window.removeEventListener('tt-global-search', onSearch as EventListener);
  }, []);

  const m = data?.metrics;
  const ads = data?.ads;
  const adsConnected = ads?.status === 'CONNECTED';
  const adsFallbackText = adsConnected
    ? UI_VOCABULARY.fallbacks.insufficientData
    : UI_VOCABULARY.fallbacks.unconnected;

  const sessionComp = useMemo(() => {
    if (!m) return null;
    return formatSafePeriodComparison(m.sessions, m.previousSessions);
  }, [m]);

  const trafficPoints = data?.charts.trafficSeries || [];
  const channelRows = data?.charts.channelRows || [];
  const lpTable = data?.tables.landingPageRows;
  const lpTotalPages = lpTable ? Math.max(1, Math.ceil(lpTable.totalRows / lpTable.pageSize)) : 1;

  const adsSeries = ads?.series || [];

  const campTable = ads?.campaigns;

  const visibleLandingPageCount = useMemo(
    () =>
      (lpTable?.rows || []).filter(
        (r) => !hideNoiseLp || r.categoryKey !== 'technical_noise',
      ).length,
    [lpTable?.rows, hideNoiseLp],
  );

  const currentSectionMeta = SECTION_META[activeSection];
  const isAdsSection =
    activeSection === 'ads_campaigns' ||
    activeSection === 'ads_daily' ||
    activeSection === 'ads_landing_pages' ||
    activeSection === 'ads_search_terms' ||
    activeSection === 'ads_breakdowns';

  return (
    <div className="space-y-4 text-sm">
      <WebsiteDashboardHeader
        title={UI_VOCABULARY.menu.campaigns}
        scope={scope}
        availableWebsites={data?.coverage.availableWebsites || knownWebsites}
        websiteSelectorStyle="dropdown"
        showCompareToggle={true}
        compareEnabled={compareEnabled}
        onToggleCompare={setCompareEnabled}
        comparisonLabel={sessionComp && sessionComp.pctChange !== null ? sessionComp.label : null}
        freshnessMessage={
          loading && !data
            ? UI_VOCABULARY.freshness.updating
            : refreshing
              ? UI_VOCABULARY.freshness.updating
              : errorMsg
                ? UI_VOCABULARY.fallbacks.loadError
                : data?.freshness.statusMessage
        }
        freshnessDetail={{
          checkedAt: checkedAtIso,
          lastSyncedAt: data?.freshness.lastSyncedAt || data?.freshness.lastSuccessAt || null,
          latestSourceDataAt:
            data?.freshness.latestSourceDataAt ||
            data?.freshness.dataThrough ||
            data?.scope.endDate ||
            null,
        }}
        freshnessTone={
          errorMsg
            ? 'error'
            : refreshing
              ? 'updating'
              : data?.freshness.state === 'PRELIMINARY'
                ? 'warning'
                : 'ok'
        }
        onChangeScope={updateScope}
        actions={
          <>
            <a
              href={`/api/v1/tracking/export?websiteId=${encodeURIComponent(scope.websiteId)}&preset=${encodeURIComponent(scope.preset)}${scope.preset === 'CUSTOM' && scope.from && scope.to
                ? `&from=${encodeURIComponent(scope.from)}&to=${encodeURIComponent(scope.to)}`
                : ''
                }`}
              className="min-h-8 px-3 rounded-[10px] bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Download aria-hidden="true" className="w-3.5 h-3.5" />
              <span>{UI_VOCABULARY.actions.exportExcel}</span>
            </a>
            {user && hasBaPermission(user.roleCode, 'LEAD_VIEW_OWN') && (
              <button
                type="button"
                onClick={() => setAuditLineageMetric('ad_attributed_leads')}
                title="Đối chiếu danh sách Lead quảng cáo (L3)"
                className="min-h-8 px-2.5 rounded-[10px] border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
              >
                <span>Đối chứng L3</span>
              </button>
            )}
            <Link
              href="/settings"
              title="Cấu hình thêm hoặc gắn website / GA4 property mới"
              className="min-h-8 px-2.5 rounded-[10px] border border-blue-200 bg-blue-50/70 hover:bg-blue-100 text-[#1E3A8A] text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <Plus aria-hidden="true" className="w-3.5 h-3.5" />
              <span>Thêm website</span>
            </Link>
            <button
              type="button"
              onClick={() => void loadData({ manual: true })}
              disabled={refreshing}
              className="min-h-8 px-3.5 rounded-[10px] bg-[#0F275C] hover:bg-[#1E3A8A] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <RefreshCw aria-hidden="true" className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{UI_VOCABULARY.actions.refresh}</span>
            </button>
          </>
        }
      />

      {briefNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center justify-between gap-2">
          <span>{briefNotice}</span>
          <button
            type="button"
            onClick={() => setBriefNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 font-semibold"
          >
            Đóng
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 flex items-center justify-between"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void loadData({ manual: true })}
            className="font-semibold underline"
          >
            Thử lại
          </button>
        </div>
      )}

      <FunnelAnomalyGuardStrip />

      {/* Bố cục menu dọc bên trái chuẩn Google Ads + vùng nội dung rộng bên phải */}
      <div className="flex flex-col lg:flex-row items-start gap-4">
        <VerticalSectionNav
          ariaLabel="Điều hướng phân mục Chiến dịch & Truy cập"
          activeId={activeSection}
          onSelect={(id) => {
            if (VALID_TRACKING_SECTIONS.has(id)) {
              setActiveSection(id as TrackingSectionId);
            }
          }}
          topItems={[]}
          groups={[
            {
              id: 'ga4_traffic',
              label: 'Thông tin truy cập (GA4)',
              defaultOpen: true,
              items: [
                {
                  id: 'overview',
                  label: 'Lưu lượng GA4',
                  icon: LayoutDashboard,
                },
                {
                  id: 'landing_pages',
                  label: 'Trang đích',
                  icon: FileText,
                  badge: lpTable ? (lpTable.totalRows > 0 ? lpTable.totalRows : visibleLandingPageCount) : null,
                },
                {
                  id: 'channels',
                  label: 'Hiệu suất kênh',
                  icon: Share2,
                  badge: channelRows.length > 0 ? channelRows.length : null,
                },
                {
                  id: 'actions',
                  label: 'Sự kiện & Click',
                  icon: MousePointerClick,
                  badge: data?.allGa4Events?.length ? data.allGa4Events.length : null,
                },
              ],
            },
            {
              id: 'google_ads',
              label: 'Quảng cáo (Google Ads)',
              defaultOpen: true,
              items: [
                {
                  id: 'ads_campaigns',
                  label: 'Tất cả chiến dịch',
                  icon: Megaphone,
                  badge: adsConnected
                    ? campTable?.rows?.length ?? 0
                    : UI_VOCABULARY.fallbacks.unconnected,
                  badgeTone: adsConnected ? 'default' : 'warning',
                },
                {
                  id: 'ads_daily',
                  label: 'Chi phí theo ngày',
                  icon: CalendarDays,
                },
                {
                  id: 'ads_landing_pages',
                  label: 'Trang đích Ads',
                  icon: Link2,
                  badge: ads?.breakdowns.landingPages?.length
                    ? ads.breakdowns.landingPages.length
                    : null,
                },
                {
                  id: 'ads_search_terms',
                  label: 'Cụm từ tìm kiếm',
                  icon: Search,
                  badge: ads?.breakdowns.searchTerms?.length
                    ? ads.breakdowns.searchTerms.length
                    : null,
                },
                {
                  id: 'ads_breakdowns',
                  label: 'Từ khóa theo Chiến dịch',
                  icon: Layers,
                  badge: ads?.breakdowns.keywords?.length || null,
                },
              ],
            },
          ]}
        />

        <div className="flex-1 min-w-0 w-full space-y-4">
          {/* Thanh tiêu đề phân mục hiện tại */}
          <div className="bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
            <div className="min-w-0 flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 leading-tight truncate">
                {currentSectionMeta.title}
              </h2>
              {data?.coverage.note && (
                <span
                  title={data.coverage.note}
                  className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold cursor-help shrink-0"
                >
                  i
                </span>
              )}
            </div>
          </div>

          {/* =============================================================== */}
          {/* SECTION 1: TỔNG QUAN TRUY CẬP                                   */}
          {/* =============================================================== */}
          {activeSection === 'overview' && (
            <div className="space-y-3.5">
              {/* 6 KPI Truy cập (~108px) */}
              {loading && !data ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[1, 2, 3, 4, 5, 6].map((k) => (
                    <div
                      key={k}
                      className="min-h-[108px] rounded-[12px] bg-white border border-slate-200/90 p-4 shadow-2xs space-y-2.5 animate-pulse"
                    >
                      <div className="h-3 w-28 rounded bg-slate-200" />
                      <div className="h-7 w-24 rounded bg-slate-200" />
                      <div className="h-3 w-44 rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* Card 1: Ưu tiên User mới từ GA4 để tránh lẫn nhân viên vào đi vào lại */}
                  <div className="min-h-[108px] bg-white border border-emerald-200/90 rounded-[12px] p-4 shadow-2xs flex flex-col justify-between">
                    <span className="text-xs font-semibold text-emerald-800">
                      Người dùng mới (Khách mới)
                    </span>
                    <div className="text-2xl font-bold text-slate-900 mt-1">
                      <AnimatedMetricNumber
                        value={m?.newUsers}
                        emptyText={UI_VOCABULARY.fallbacks.insufficientData}
                      />
                    </div>
                    <span className="text-xs text-slate-500 mt-1">
                      {m?.users !== null && m?.users !== undefined && m?.newUsers !== null && m?.newUsers !== undefined && m.users > 0
                        ? `Tổng user: ${m.users.toLocaleString('vi-VN')} · Tỷ lệ khách mới: ${((m.newUsers / m.users) * 100).toFixed(1)}%`
                        : 'Tách biệt khách truy cập mới khỏi lượt vào lặp của nhân viên'}
                    </span>
                  </div>

                  <div className="min-h-[108px] bg-white border border-slate-200/90 rounded-[12px] p-4 shadow-2xs flex flex-col justify-between">
                    <span className="text-xs font-medium text-slate-600">Phiên truy cập</span>
                    <div className="text-2xl font-bold text-slate-900 mt-1">
                      <AnimatedMetricNumber value={m?.sessions} />
                    </div>
                    <span className="text-xs text-slate-500 mt-1">
                      Phiên có tương tác:{' '}
                      <strong className="text-slate-700 tabular-nums">
                        {m?.engagedSessions !== null && m?.engagedSessions !== undefined
                          ? m.engagedSessions.toLocaleString('vi-VN')
                          : UI_VOCABULARY.fallbacks.insufficientData}
                      </strong>
                    </span>
                  </div>

                  <div className="min-h-[108px] bg-white border border-slate-200/90 rounded-[12px] p-4 shadow-2xs flex flex-col justify-between">
                    <span className="text-xs font-medium text-slate-600">Tỷ lệ tương tác trang đích</span>
                    <div className="text-2xl font-bold text-slate-900 mt-1">
                      <AnimatedMetricNumber
                        value={m?.engagementRatePct}
                        format={(v) => `${v.toFixed(1)}%`}
                      />
                    </div>
                    <span className="text-xs text-slate-500 mt-1">Phiên có tương tác / tổng phiên</span>
                  </div>

                  <div className="min-h-[108px] bg-white border border-slate-200/90 rounded-[12px] p-4 shadow-2xs flex flex-col justify-between">
                    <span className="text-xs font-medium text-slate-600">
                      Thời gian tương tác trung bình
                    </span>
                    <div className="text-2xl font-bold text-slate-900 mt-1">
                      <AnimatedMetricNumber
                        value={m?.averageEngagementSeconds}
                        format={(v) => `${v.toFixed(0)} giây`}
                        emptyText={
                          scope.websiteId === 'all'
                            ? 'Chọn 1 website'
                            : UI_VOCABULARY.fallbacks.insufficientData
                        }
                      />
                    </div>
                    <span className="text-xs text-slate-500 mt-1">
                      Thời lượng tương tác trung bình trên mỗi người dùng
                    </span>
                  </div>

                  <div className="min-h-[108px] bg-white border border-slate-200/90 rounded-[12px] p-4 shadow-2xs flex flex-col justify-between">
                    <span className="text-xs font-medium text-slate-600">Yêu cầu biểu mẫu &amp; Lead Web</span>
                    <div className="text-2xl font-bold text-[#0F275C] mt-1">
                      <AnimatedMetricNumber
                        value={
                          m?.formEventCount !== null && m?.formEventCount !== undefined
                            ? m.formEventCount
                            : m?.validFormLeadCount
                        }
                      />
                    </div>
                    <span className="text-xs text-slate-500 mt-1">
                      {m?.formEventCount !== null && m?.formEventCount !== undefined
                        ? `Sự kiện form GA4 · Đối soát CRM: ${m.validFormLeadCount} Lead hợp lệ`
                        : `CRM ghi nhận ${m?.validFormLeadCount ?? 0} Lead form hợp lệ`}
                    </span>
                  </div>

                  <div className="min-h-[108px] bg-slate-50/70 border border-slate-200/80 rounded-[12px] p-4 flex flex-col justify-between">
                    <span className="text-xs font-medium text-slate-500">
                      Lượt xem trang
                    </span>
                    <div className="text-xl font-bold text-slate-700 mt-1">
                      <AnimatedMetricNumber value={m?.pageViews} />
                    </div>
                    <span className="text-[11px] text-slate-500 mt-1">
                      Chỉ số tham khảo phụ
                    </span>
                  </div>
                </div>
              )}

              {/* Biểu đồ Marketing Spline 8/12 + Cơ cấu Kênh thu hút 4/12 */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <section
                  aria-labelledby="m02-traffic-chart-heading"
                  className="lg:col-span-8 bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs flex flex-col gap-3"
                >
                  <div>
                    <h3 id="m02-traffic-chart-heading" className="text-sm sm:text-base font-bold text-slate-900">
                      Lưu lượng truy cập theo ngày
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Phiên truy cập, lượt xem và người dùng mới theo ngày
                    </p>
                  </div>

                  <MarketingTrafficChart
                    points={trafficPoints}
                    previousPoints={data?.charts.previousTrafficSeries}
                    compareEnabled={compareEnabled}
                    loading={loading && !data}
                  />
                </section>

                <section
                  aria-labelledby="m02-top-channels-heading"
                  className="lg:col-span-4 bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs flex flex-col"
                >
                  <div>
                    <h3 id="m02-top-channels-heading" className="text-sm sm:text-base font-bold text-slate-900">
                      Cơ cấu Kênh Marketing &amp; Thu hút Lead
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 mb-3">
                      Tỷ trọng đóng góp phiên, tỷ lệ tương tác và số Lead hợp lệ theo từng nguồn
                    </p>
                    <MarketingChannelMixCard channels={channelRows} />
                  </div>
                </section>
              </div>

              {/* 2 Thẻ chuyển nhanh sang Trang đích & Tất cả chiến dịch Ads */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveSection('landing_pages')}
                  className="text-left rounded-2xl bg-white border border-slate-200/90 hover:border-[#1A73E8]/50 p-4 shadow-2xs transition flex items-center justify-between gap-3 group"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900 group-hover:text-[#1A73E8]">
                      Xem bảng Trang đích theo User mới
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Phân loại nhóm trang sản phẩm, dự án, tin tức và lọc bỏ trang nội bộ
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#1A73E8] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('ads_campaigns')}
                  className="text-left rounded-2xl bg-white border border-slate-200/90 hover:border-[#1A73E8]/50 p-4 shadow-2xs transition flex items-center justify-between gap-3 group"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900 group-hover:text-[#1A73E8]">
                      Mở Tất cả chiến dịch Google Ads &amp; Chia ô Excel
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Gom toàn bộ chiến dịch đang chạy kèm Link đích, chi phí ngày và đối soát CRM
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#1A73E8] shrink-0" />
                </button>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* SECTION 2: TRANG ĐÍCH (USER MỚI & PHÂN LOẠI)                    */}
          {/* =============================================================== */}
          {activeSection === 'landing_pages' && (
            <div className="space-y-3">
              <section className="bg-white border border-slate-200/90 rounded-[12px] shadow-2xs overflow-hidden">
                {/* Bộ lọc phân loại trang đích + Ẩn trang kỹ thuật/nhân viên */}
                <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setLpCategoryFilter('all')}
                      className={`px-2.5 py-1 rounded-lg font-semibold transition ${lpCategoryFilter === 'all'
                          ? 'bg-[#1A73E8] text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                    >
                      Tất cả ({visibleLandingPageCount})
                    </button>
                    {(data?.tables.landingPageCategories || [])
                      .filter((cat) => !hideNoiseLp || cat.categoryKey !== 'technical_noise')
                      .map((cat) => (
                        <button
                          key={cat.categoryKey}
                          type="button"
                          onClick={() => setLpCategoryFilter(cat.categoryKey)}
                          className={`px-2.5 py-1 rounded-lg font-semibold transition inline-flex items-center gap-1.5 ${lpCategoryFilter === cat.categoryKey
                              ? 'bg-[#1A73E8] text-white'
                              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                        >
                          <span>{cat.categoryLabel}</span>
                          <span
                            className={`tabular-nums text-[10px] px-1 rounded ${lpCategoryFilter === cat.categoryKey ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                              }`}
                          >
                            {cat.newUsers !== null ? cat.newUsers : cat.sessions}
                          </span>
                        </button>
                      ))}
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-slate-600 font-medium cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={hideNoiseLp}
                      onChange={(e) => setHideNoiseLp(e.target.checked)}
                      className="rounded border-slate-300 text-[#1E3A8A]"
                    />
                    <span>Ẩn trang kỹ thuật / (not set)</span>
                  </label>
                </div>

                <div className="px-4 py-2.5 bg-white border-b border-slate-200 grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-slate-50/80 border border-slate-200/70 px-3 py-2 flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-700 shrink-0">Thiết bị truy cập:</span>
                    {(data?.charts.deviceRows || []).length === 0 ? (
                      <span className="text-slate-400">Chưa có dữ liệu thiết bị</span>
                    ) : (
                      (() => {
                        const totalDev = (data?.charts.deviceRows || []).reduce((acc, r) => acc + r.sessions, 0) || 1;
                        return (data?.charts.deviceRows || []).slice(0, 4).map((d) => {
                          const pct = Math.round((d.sessions / totalDev) * 100);
                          return (
                            <span
                              key={d.deviceCategory}
                              className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-medium capitalize tabular-nums"
                            >
                              {d.deviceCategory || 'Khác'}: <strong className="text-[#1E3A8A]">{pct}%</strong> ({d.sessions.toLocaleString('vi-VN')})
                            </span>
                          );
                        });
                      })()
                    )}
                  </div>
                  <div className="rounded-lg bg-slate-50/80 border border-slate-200/70 px-3 py-2 flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-700 shrink-0">Khu vực hàng đầu:</span>
                    {(data?.charts.geoRows || []).length === 0 ? (
                      <span className="text-slate-400">Chưa có dữ liệu khu vực</span>
                    ) : (
                      (data?.charts.geoRows || []).slice(0, 5).map((g) => (
                        <span
                          key={g.locationLabel}
                          className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700 font-medium tabular-nums"
                        >
                          {g.locationLabel}: <strong className="text-emerald-700">{g.sessions.toLocaleString('vi-VN')}</strong>
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <MktSpreadsheetCalcBar
                  title="Bảng Trang đích GA4"
                  excelMode={ga4ExcelCalc.excelMode}
                  onToggleExcelMode={ga4ExcelCalc.toggleExcelMode}
                  stats={ga4ExcelCalc.stats}
                  onClear={ga4ExcelCalc.clearSelection}
                />

                <div tabIndex={0} role="region" aria-label="Bảng trang đích theo user mới" className="overflow-x-auto max-h-[68vh]">
                  <table className="w-full text-left border-separate border-spacing-0 text-xs [&_td]:border-r [&_td]:border-b [&_td]:border-slate-200/80 [&_th]:border-r [&_th]:border-b [&_th]:border-slate-200">
                    <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 sticky top-0 z-10">
                      <tr className="bg-slate-200/75 text-[10px] font-mono font-bold text-slate-500 select-none">
                        {['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'].map((l) => (
                          <th key={`lp-col-${l}`} scope="col" className="py-1 px-2 text-center">{l}</th>
                        ))}
                      </tr>
                      <tr>
                        <th scope="col" className="py-2.5 px-4 font-semibold">Trang đích (Landing Page)</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold">Phân loại</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold">Thiết bị · Khu vực</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">User mới</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Tỷ lệ khách mới</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Phiên truy cập</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Tỷ lệ tương tác</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Sự kiện biểu mẫu</th>
                        <th scope="col" className="py-2.5 px-4 font-semibold text-right">Lead CRM hợp lệ</th>
                      </tr>
                      <tr className="bg-slate-50/95 text-[11px] font-normal">
                        <th className="py-1.5 px-2">
                          <input
                            type="text"
                            value={lpPathQuery}
                            onChange={(e) => setLpPathQuery(e.target.value)}
                            placeholder="Lọc URL..."
                            className="w-full h-6 px-2 rounded border border-slate-200 bg-white text-[11px] text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                          />
                        </th>
                        <th className="py-1.5 px-2">
                          <select
                            aria-label="Lọc cột phân loại trang đích"
                            value={lpCategoryFilter}
                            onChange={(e) => setLpCategoryFilter(e.target.value)}
                            className="w-full h-6 px-1.5 rounded border border-slate-200 bg-white text-[11px] text-slate-700"
                          >
                            <option value="all">Tất cả</option>
                            {(data?.tables.landingPageCategories || [])
                              .filter((cat) => !hideNoiseLp || cat.categoryKey !== 'technical_noise')
                              .map((cat) => (
                                <option key={cat.categoryKey} value={cat.categoryKey}>
                                  {cat.categoryLabel}
                                </option>
                              ))}
                          </select>
                        </th>
                        <th className="py-1.5 px-2 text-center text-[10px] text-slate-400">
                          Tổng hợp phạm vi
                        </th>
                        <th className="py-1.5 px-2">
                          <select
                            aria-label="Lọc User mới"
                            value={lpMinNewUsers}
                            onChange={(e) => setLpMinNewUsers(e.target.value as 'all' | 'gt0')}
                            className="w-full h-6 px-1 rounded border border-slate-200 bg-white text-[11px] text-slate-700"
                          >
                            <option value="all">Tất cả</option>
                            <option value="gt0">&gt; 0</option>
                          </select>
                        </th>
                        <th className="py-1.5 px-2" />
                        <th className="py-1.5 px-2">
                          <select
                            aria-label="Lọc Phiên truy cập"
                            value={lpMinSessions}
                            onChange={(e) => setLpMinSessions(e.target.value as 'all' | 'gt0')}
                            className="w-full h-6 px-1 rounded border border-slate-200 bg-white text-[11px] text-slate-700"
                          >
                            <option value="all">Tất cả</option>
                            <option value="gt0">&gt; 0</option>
                          </select>
                        </th>
                        <th className="py-1.5 px-2">
                          <select
                            aria-label="Sắp xếp bảng"
                            value={lpSortBy}
                            onChange={(e) =>
                              setLpSortBy(
                                e.target.value as
                                  | 'default'
                                  | 'newUsers_desc'
                                  | 'sessions_desc'
                                  | 'forms_desc'
                                  | 'leads_desc',
                              )
                            }
                            className="w-full h-6 px-1 rounded border border-slate-200 bg-white text-[11px] text-slate-700"
                          >
                            <option value="default">Mặc định</option>
                            <option value="newUsers_desc">User mới ↓</option>
                            <option value="sessions_desc">Phiên ↓</option>
                            <option value="forms_desc">Form ↓</option>
                            <option value="leads_desc">Lead ↓</option>
                          </select>
                        </th>
                        <th className="py-1.5 px-2">
                          <select
                            aria-label="Lọc Sự kiện biểu mẫu"
                            value={lpMinForms}
                            onChange={(e) => setLpMinForms(e.target.value as 'all' | 'gt0')}
                            className="w-full h-6 px-1 rounded border border-slate-200 bg-white text-[11px] text-slate-700"
                          >
                            <option value="all">Tất cả</option>
                            <option value="gt0">&gt; 0</option>
                          </select>
                        </th>
                        <th className="py-1.5 px-2">
                          <select
                            aria-label="Lọc Lead CRM"
                            value={lpMinLeads}
                            onChange={(e) => setLpMinLeads(e.target.value as 'all' | 'gt0')}
                            className="w-full h-6 px-1 rounded border border-slate-200 bg-white text-[11px] text-slate-700"
                          >
                            <option value="all">Tất cả</option>
                            <option value="gt0">&gt; 0</option>
                          </select>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(() => {
                        const topDevice = data?.charts.deviceRows?.[0]?.deviceCategory || '—';
                        const topGeo = data?.charts.geoRows?.[0]?.locationLabel || '—';
                        const devGeoInline =
                          topDevice !== '—' || topGeo !== '—'
                            ? `${topDevice} · ${topGeo}`
                            : '—';
                        const filteredLp = (lpTable?.rows || [])
                          .filter((row) => {
                            if (hideNoiseLp && row.categoryKey === 'technical_noise') return false;
                            if (lpCategoryFilter !== 'all' && row.categoryKey !== lpCategoryFilter) return false;
                            if (searchTerm && !row.landingPage.toLowerCase().includes(searchTerm)) return false;
                            if (lpPathQuery.trim() && !row.landingPage.toLowerCase().includes(lpPathQuery.trim().toLowerCase())) return false;
                            if (lpMinNewUsers === 'gt0' && (row.newUsers || 0) <= 0) return false;
                            if (lpMinSessions === 'gt0' && (row.sessions || 0) <= 0) return false;
                            if (lpMinForms === 'gt0' && (row.successfulFormCount || 0) <= 0) return false;
                            if (lpMinLeads === 'gt0' && (row.validLeadCount || 0) <= 0) return false;
                            return true;
                          })
                          .sort((a, b) => {
                            if (lpSortBy === 'newUsers_desc') return (b.newUsers || 0) - (a.newUsers || 0);
                            if (lpSortBy === 'sessions_desc') return (b.sessions || 0) - (a.sessions || 0);
                            if (lpSortBy === 'forms_desc') return (b.successfulFormCount || 0) - (a.successfulFormCount || 0);
                            if (lpSortBy === 'leads_desc') return (b.validLeadCount || 0) - (a.validLeadCount || 0);
                            return 0;
                          });
                        if (filteredLp.length === 0) {
                          return (
                            <tr>
                              <td colSpan={9} className="py-8 text-center text-slate-500">
                                Chưa có dữ liệu trang đích phù hợp trong kỳ đang chọn.
                              </td>
                            </tr>
                          );
                        }
                        return filteredLp.map((row) => (
                          <tr key={row.landingPage} className="odd:bg-white even:bg-slate-50/40 hover:bg-blue-50/30">
                            <th
                              scope="row"
                              className="py-2.5 px-4 font-mono font-medium text-slate-800 max-w-[340px] break-words"
                            >
                              {row.landingPage}
                            </th>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium">
                                {row.categoryLabel || 'Trang khác'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-slate-600 whitespace-nowrap capitalize">
                              {devGeoInline}
                            </td>
                            <td
                              onClick={() => ga4ExcelCalc.toggleCell(`lp:${row.landingPage}:nu`, 'User mới', row.newUsers)}
                              className={`py-2.5 px-3 text-right font-bold text-emerald-700 tabular-nums ${ga4ExcelCalc.cellClass(`lp:${row.landingPage}:nu`)}`}
                            >
                              {row.newUsers !== null && row.newUsers !== undefined
                                ? row.newUsers.toLocaleString('vi-VN')
                                : '—'}
                            </td>
                            <td
                              onClick={() => ga4ExcelCalc.toggleCell(`lp:${row.landingPage}:nur`, 'Tỷ lệ khách mới', row.newUserRatePct)}
                              className={`py-2.5 px-3 text-right text-slate-600 tabular-nums ${ga4ExcelCalc.cellClass(`lp:${row.landingPage}:nur`)}`}
                            >
                              {row.newUserRatePct !== null && row.newUserRatePct !== undefined
                                ? `${row.newUserRatePct}%`
                                : '—'}
                            </td>
                            <td
                              onClick={() => ga4ExcelCalc.toggleCell(`lp:${row.landingPage}:sess`, 'Phiên', row.sessions)}
                              className={`py-2.5 px-3 text-right font-semibold tabular-nums ${ga4ExcelCalc.cellClass(`lp:${row.landingPage}:sess`)}`}
                            >
                              {row.sessions.toLocaleString('vi-VN')}
                            </td>
                            <td
                              onClick={() => ga4ExcelCalc.toggleCell(`lp:${row.landingPage}:eng`, 'Tỷ lệ tương tác', row.engagementRatePct)}
                              className={`py-2.5 px-3 text-right text-slate-600 tabular-nums ${ga4ExcelCalc.cellClass(`lp:${row.landingPage}:eng`)}`}
                            >
                              {row.engagementRatePct !== null ? `${row.engagementRatePct}%` : '—'}
                            </td>
                            <td
                              onClick={() => ga4ExcelCalc.toggleCell(`lp:${row.landingPage}:form`, 'Sự kiện form', row.successfulFormCount)}
                              className={`py-2.5 px-3 text-right text-slate-600 tabular-nums ${ga4ExcelCalc.cellClass(`lp:${row.landingPage}:form`)}`}
                            >
                              {row.successfulFormCount !== null
                                ? row.successfulFormCount.toLocaleString('vi-VN')
                                : '—'}
                            </td>
                            <td
                              onClick={() => ga4ExcelCalc.toggleCell(`lp:${row.landingPage}:lead`, 'Lead CRM', row.validLeadCount)}
                              className={`py-2.5 px-4 text-right font-bold text-[#0F275C] tabular-nums ${ga4ExcelCalc.cellClass(`lp:${row.landingPage}:lead`)}`}
                            >
                              {row.validLeadCount}
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                    {(() => {
                      const filteredLp = (lpTable?.rows || []).filter((row) => {
                        if (hideNoiseLp && row.categoryKey === 'technical_noise') return false;
                        if (lpCategoryFilter !== 'all' && row.categoryKey !== lpCategoryFilter) return false;
                        if (searchTerm && !row.landingPage.toLowerCase().includes(searchTerm)) return false;
                        if (lpPathQuery.trim() && !row.landingPage.toLowerCase().includes(lpPathQuery.trim().toLowerCase())) return false;
                        if (lpMinNewUsers === 'gt0' && (row.newUsers || 0) <= 0) return false;
                        if (lpMinSessions === 'gt0' && (row.sessions || 0) <= 0) return false;
                        if (lpMinForms === 'gt0' && (row.successfulFormCount || 0) <= 0) return false;
                        if (lpMinLeads === 'gt0' && (row.validLeadCount || 0) <= 0) return false;
                        return true;
                      });
                      if (filteredLp.length === 0) return null;
                      const sumNu = filteredLp.reduce((s, r) => s + (r.newUsers || 0), 0);
                      const sumSess = filteredLp.reduce((s, r) => s + (r.sessions || 0), 0);
                      const sumForm = filteredLp.reduce((s, r) => s + (r.successfulFormCount || 0), 0);
                      const sumLead = filteredLp.reduce((s, r) => s + (r.validLeadCount || 0), 0);
                      return (
                        <tfoot className="bg-blue-50/90 border-t-2 border-[#1E3A8A]/40 font-bold text-[#0F275C] sticky bottom-0">
                          <tr>
                            <td className="py-2.5 px-4">Σ TỔNG ({filteredLp.length} trang đích)</td>
                            <td className="py-2.5 px-3 text-slate-400 font-normal">—</td>
                            <td className="py-2.5 px-3 text-slate-400 font-normal">—</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{sumNu.toLocaleString('vi-VN')}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">—</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{sumSess.toLocaleString('vi-VN')}</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">—</td>
                            <td className="py-2.5 px-3 text-right tabular-nums">{sumForm.toLocaleString('vi-VN')}</td>
                            <td className="py-2.5 px-4 text-right tabular-nums">{sumLead.toLocaleString('vi-VN')}</td>
                          </tr>
                        </tfoot>
                      );
                    })()}
                  </table>
                </div>

                {lpTotalPages > 1 && (
                  <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                    <span>
                      Trang <strong className="tabular-nums">{page}</strong> /{' '}
                      <strong className="tabular-nums">{lpTotalPages}</strong> ({lpTable?.totalRows || 0}{' '}
                      trang)
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="min-h-8 px-3 rounded-lg border border-slate-200 bg-white disabled:opacity-40 font-semibold"
                      >
                        Trang trước
                      </button>
                      <button
                        type="button"
                        disabled={page >= lpTotalPages}
                        onClick={() => setPage((p) => Math.min(lpTotalPages, p + 1))}
                        className="min-h-8 px-3 rounded-lg border border-slate-200 bg-white disabled:opacity-40 font-semibold"
                      >
                        Trang sau
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* =============================================================== */}
          {/* SECTION 3: HIỆU SUẤT KÊNH                                       */}
          {/* =============================================================== */}
          {activeSection === 'channels' && (
            <TrackingChannelsSection
              channelRows={channelRows}
              sourceMediumRows={data?.charts.sourceMediumRows || []}
              ga4ExcelCalc={ga4ExcelCalc}
              searchTerm={searchTerm}
            />
          )}

          {/* =============================================================== */}
          {/* SECTION 4: SỰ KIỆN & CLICK TRONG KỲ                             */}
          {/* =============================================================== */}
          {activeSection === 'actions' && (
            <div className="space-y-4">
              <section className="bg-white border border-slate-200/90 rounded-[12px] shadow-2xs overflow-hidden space-y-4">
                <div tabIndex={0} role="region" aria-label="Bảng hành động tương tác" className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                      <tr>
                        <th scope="col" className="py-2.5 px-4 font-semibold">Hành động</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold">Tên sự kiện</th>
                        <th scope="col" className="py-2.5 px-3 font-semibold text-right">Số lượt</th>
                        <th scope="col" className="py-2.5 px-4 font-semibold">Mô tả</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data?.tables.interactionRows || []).map((row) => (
                        <tr key={row.actionKey} className="hover:bg-slate-50/70">
                          <th scope="row" className="py-3 px-4 font-semibold text-slate-900">
                            {row.actionLabel}
                          </th>
                          <td className="py-3 px-3 font-mono text-slate-600">
                            {row.mappedEventName || 'Chưa cài đặt'}
                          </td>
                          <td className="py-3 px-3 text-right font-semibold tabular-nums">
                            {row.count !== null ? (
                              row.count.toLocaleString('vi-VN')
                            ) : (
                              <span className="text-amber-700 font-medium">Chưa đo</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600">{row.meaning}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="border-t border-slate-200 pt-3 px-4 pb-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <strong className="text-slate-900">
                        Chi tiết Sự kiện &amp; Lượt nhấp trong kỳ
                      </strong>
                      <p className="text-[11px] text-slate-500">
                        Thống kê toàn bộ sự kiện ghi nhận theo phạm vi ngày đã chọn
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3 font-semibold">Tên sự kiện</th>
                          <th className="py-2 px-3 font-semibold text-right">Trong kỳ</th>
                          <th className="py-2 px-3 font-semibold text-right">Người dùng</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(data?.allGa4Events || [])
                          .filter((ev) => !searchTerm || ev.eventName.toLowerCase().includes(searchTerm))
                          .map((ev) => (
                            <tr key={ev.eventName} className="hover:bg-slate-50/70">
                              <td className="py-2 px-3 font-mono font-semibold text-slate-800">
                                {ev.eventName}
                              </td>
                              <td className="py-2 px-3 text-right font-semibold tabular-nums">
                                {ev.eventCount.toLocaleString('vi-VN')}
                              </td>
                              <td className="py-2 px-3 text-right text-slate-600 tabular-nums">
                                {ev.totalUsers !== null && ev.totalUsers !== undefined
                                  ? ev.totalUsers.toLocaleString('vi-VN')
                                  : '—'}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* =============================================================== */}
          {/* SECTION 4B: THIẾT BỊ & KHU VỰC                                  */}
          {/* =============================================================== */}
          <TrackingAdsAndGeoSections
            activeSection={activeSection}
            setActiveSection={(sec) => setActiveSection(sec)}
            data={data}
            ads={ads}
            adsSeries={adsSeries}
            campTable={campTable}
            adsConnected={adsConnected}
            adsFallbackText={adsFallbackText}
            adsLoading={loading && !data}
            adsMetricPrimary="cost"
            setAdsMetricPrimary={() => {}}
            adsMetricSecondary="clicks"
            setAdsMetricSecondary={() => {}}
            compareEnabled={compareEnabled}
            scope={scope}
            updateScope={updateScope}
            adsScopeMode={adsScopeMode}
            setAdsScopeMode={setAdsScopeMode}
            setAdsPage={setAdsPage}
            searchTerm={searchTerm}
            canDirectDesign={canDirectDesign}
            briefSubmittingId={briefSubmittingId}
            handleCreateCampaignBrief={handleCreateCampaignBrief}
            setDrawerCampaign={setDrawerCampaign}
            refreshing={refreshing}
            loadData={loadData}
            setAuditLineageMetric={setAuditLineageMetric}
            loading={loading}
          />

          {/* =============================================================== */}
          {/* SECTION 7: NHÓM QUẢNG CÁO & TỪ KHÓA (BREAKDOWNS)                */}
          {/* =============================================================== */}
          {activeSection === 'ads_breakdowns' && (
            <AdsBreakdownsSection
              ads={ads}
              searchTerm={searchTerm}
              refreshing={refreshing}
              onReloadManual={() => void loadData({ manual: true })}
            />
          )}
        </div>
      </div>

      {/* Hộp thoại giữa màn hình chi tiết chiến dịch (giống Tạo Lead) */}
      <CampaignDetailModal
        campaign={drawerCampaign}
        ads={ads}
        onClose={() => setDrawerCampaign(null)}
      />
      <KpiAuditLineageDrawer
        open={Boolean(auditLineageMetric)}
        onClose={() => setAuditLineageMetric(null)}
        metric={auditLineageMetric}
        websiteId={scope.websiteId || 'all'}
      />
    </div>
  );
}


