'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  ExternalLink,
  FileText,
  Globe,
  LayoutDashboard,
  MonitorSmartphone,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import {
  UI_VOCABULARY,
  formatSafePeriodComparison,
  type M03AdsSeoDashboardDto,
  type WebsiteConfigItemDto,
} from '@toantrung/contracts';
import { apiRequest, peekApiCacheEntry } from '@/core/http/client';
import { subscribeDataSync } from '@/core/http/data-sync-bus';
import { loadRouteState, saveRouteState } from '@/core/http/route-state';
import { useSession } from '@/core/session/SessionContext';
import { useDashboardScope } from '@/core/dashboard/useDashboardScope';
import { WebsiteDashboardHeader } from '@/components/common/WebsiteDashboardHeader';
import {
  ActiveColumnFiltersBar,
  ColumnFilterHeader,
  useTableColumnFilters,
} from '@/components/common/TableColumnFilter';
import { ExcelGoogleSheetMenuButton } from '@/components/common/ExcelGoogleSheetMenuButton';
import { AnimatedMetricNumber } from '@/components/common/AnimatedMetricNumber';
import { VerticalSectionNav } from '@/components/common/VerticalSectionNav';
import { MktSpreadsheetCalcBar, useMktExcelSelection } from '@/components/common/MktSpreadsheetCalcBar';
import { useVirtualRows } from '@/core/components/common/VirtualizedExcelGrid';
const WpSiteAuditSection = dynamic(
  () => import('./WpSiteAuditSection').then((m) => m.WpSiteAuditSection),
  {
    ssr: false,
    loading: () => <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />,
  },
);
import {
  SeoDevicesCountriesSection,
  SeoPagesTabSection,
} from './SeoContentAndDevicesTabs';

const GscPerformanceChart = dynamic(
  () => import('./GscPerformanceChart').then((m) => m.GscPerformanceChart),
  {
    ssr: false,
    loading: () => <div className="h-[340px] rounded-2xl bg-slate-50 animate-pulse" />,
  },
);

const SeoAiReportPanel = dynamic(
  () => import('./SeoAiReportPanel').then((m) => m.SeoAiReportPanel),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-2xl bg-white p-8 border border-slate-200 shadow-lg text-xs text-slate-500">
        Äang má»Ÿ trÃ¬nh phÃ¢n tÃ­ch SEO AI...
      </div>
    ),
  },
);

type SeoWorkspaceTab =
  | 'overview'
  | 'queries'
  | 'pages'
  | 'devices_countries'
  | 'wp_audit';

const VALID_SEO_TABS: ReadonlySet<string> = new Set([
  'overview',
  'queries',
  'pages',
  'devices_countries',
  'wp_audit',
]);

const SEO_SECTION_META: Record<SeoWorkspaceTab, { title: string; subtitle: string }> = {
  overview: {
    title: 'Hiá»‡u suáº¥t tÃ¬m kiáº¿m (GSC)',
    subtitle: 'Hiá»‡u suáº¥t Google Search Console vÃ  Ä‘á»‘i soÃ¡t Lead SEO',
  },
  queries: {
    title: 'Tá»« khÃ³a tÃ¬m kiáº¿m',
    subtitle: 'LÆ°á»£t nháº¥p, hiá»ƒn thá»‹, CTR vÃ  thá»© háº¡ng tá»« khÃ³a',
  },
  pages: {
    title: 'Trang Ä‘Ã­ch SEO',
    subtitle: 'Hiá»‡u suáº¥t tá»«ng trang vÃ  tÃ¬nh tráº¡ng láº­p chá»‰ má»¥c Google',
  },
  devices_countries: {
    title: 'Thiáº¿t bá»‹ & Quá»‘c gia',
    subtitle: 'PhÃ¢n bá»• tÃ¬m kiáº¿m theo thiáº¿t bá»‹ vÃ  khu vá»±c',
  },
  wp_audit: {
    title: 'Master Data Web',
    subtitle: 'Tá»± Ä‘á»™ng Ä‘á»“ng bá»™ BÃ i viáº¿t/Trang/Sáº£n pháº©m + Rank Math + H1 + Meta ghÃ©p 1-1 vá»›i GSC',
  },
};

function buildM03ApiPath(
  scope: { websiteId: string; preset: string; from: string; to: string },
  page: number,
  contentPage: number,
  minImpr: number,
  maxCtr: number,
  compare: boolean,
): string {
  const qs = new URLSearchParams({
    view: 'spec',
    websiteId: scope.websiteId || 'all',
    preset: scope.preset || '7D',
    page: String(page),
    pageSize: '60',
    contentPage: String(contentPage),
    minImpr: String(minImpr),
    maxCtr: String(maxCtr),
  });
  if (compare) qs.set('compare', '1');
  if (scope.preset === 'CUSTOM' && scope.from && scope.to) {
    qs.set('from', scope.from);
    qs.set('to', scope.to);
  }
  return `/api/v1/ads?${qs.toString()}`;
}

export function SeoKeywordsWorkspace() {
  const { user } = useSession();
  const { scope, hydrated, updateScope } = useDashboardScope();
  const canEditContent = user?.roleCode !== 'ADS';

  const [activeTab, setActiveTab] = useState<SeoWorkspaceTab>(() => {
    if (typeof window !== 'undefined') {
      const t = new URLSearchParams(window.location.search).get('tab');
      if (t && VALID_SEO_TABS.has(t)) return t as SeoWorkspaceTab;
      const saved = loadRouteState<{ activeTab?: string }>('ads');
      if (saved?.activeTab && VALID_SEO_TABS.has(saved.activeTab)) {
        return saved.activeTab as SeoWorkspaceTab;
      }
    }
    return 'overview';
  });
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [crossFilterPage, setCrossFilterPage] = useState<string | null>(null);
  const [crossFilterQuery, setCrossFilterQuery] = useState<string | null>(null);
  const [outsideTop10Only, setOutsideTop10Only] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('filter') === 'outside_top10';
  });
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [showUrlInspect, setShowUrlInspect] = useState(false);
  const [wpSheetImportSignal, setWpSheetImportSignal] = useState(0);

  const [queriesPage, setQueriesPage] = useState(
    () => loadRouteState<{ queriesPage?: number }>('ads')?.queriesPage || 1,
  );
  const [pagesPage, setPagesPage] = useState(
    () => loadRouteState<{ pagesPage?: number }>('ads')?.pagesPage || 1,
  );
  const [contentPage, setContentPage] = useState(
    () => loadRouteState<{ contentPage?: number }>('ads')?.contentPage || 1,
  );
  const [searchTerm, setSearchTerm] = useState('');
  const seoExcelCalc = useMktExcelSelection();

  // NgÆ°á»¡ng gá»£i Ã½ cÆ¡ há»™i cáº¥u hÃ¬nh Ä‘Æ°á»£c (khÃ´ng hardcode cá»‘ Ä‘á»‹nh)
  const [draftMinImpr, setDraftMinImpr] = useState('30');
  const [draftMaxCtr, setDraftMaxCtr] = useState('3');
  const [appliedMinImpr, setAppliedMinImpr] = useState(30);
  const [appliedMaxCtr, setAppliedMaxCtr] = useState(3);

  useEffect(() => {
    const onPlatformSwitch = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      if (key === 'gsc') setActiveTab('overview');
    };
    window.addEventListener('tt-google-platform-click', onPlatformSwitch as EventListener);
    return () =>
      window.removeEventListener('tt-google-platform-click', onPlatformSwitch as EventListener);
  }, []);

  const activeGscPage = activeTab === 'pages' ? pagesPage : queriesPage;
  const apiPath = useMemo(
    () =>
      buildM03ApiPath(
        scope,
        activeGscPage,
        contentPage,
        appliedMinImpr,
        appliedMaxCtr,
        compareEnabled,
      ),
    [scope, activeGscPage, contentPage, appliedMinImpr, appliedMaxCtr, compareEnabled],
  );
  const activePathRef = useRef<string>(apiPath);
  activePathRef.current = apiPath;
  const reqSeqRef = useRef<number>(0);
  const prevScopeSigRef = useRef<string>(`${scope.websiteId}|${scope.preset}|${scope.from}|${scope.to}`);
  const scrollRestoredRef = useRef<boolean>(false);

  const [dataState, setDataState] = useState<{
    path: string;
    data: M03AdsSeoDashboardDto;
  } | null>(() => {
    const cached = peekApiCacheEntry<M03AdsSeoDashboardDto>(apiPath);
    return cached ? { path: apiPath, data: cached.data } : null;
  });
  const data = dataState && dataState.path === apiPath ? dataState.data : null;

  const [knownWebsites, setKnownWebsites] = useState<WebsiteConfigItemDto[]>(
    () => peekApiCacheEntry<M03AdsSeoDashboardDto>(apiPath)?.data.coverage.availableWebsites || [],
  );
  const [loading, setLoading] = useState<boolean>(
    () => !peekApiCacheEntry<M03AdsSeoDashboardDto>(apiPath),
  );
  const [refreshing, setRefreshing] = useState(false);
  const [checkedAtIso, setCheckedAtIso] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const nextSig = `${scope.websiteId}|${scope.preset}|${scope.from}|${scope.to}`;
    if (prevScopeSigRef.current !== nextSig) {
      prevScopeSigRef.current = nextSig;
      setQueriesPage(1);
      setPagesPage(1);
      setContentPage(1);
    }
  }, [scope.websiteId, scope.preset, scope.from, scope.to]);

  useEffect(() => {
    const entry = peekApiCacheEntry<M03AdsSeoDashboardDto>(apiPath);
    if (entry) {
      setDataState({ path: apiPath, data: entry.data });
      if (entry.data.coverage.availableWebsites?.length) {
        setKnownWebsites(entry.data.coverage.availableWebsites);
      }
      setCheckedAtIso(new Date(entry.timestamp).toISOString());
      setLoading(false);
      setRefreshing(false);
    } else {
      // XÃ³a tráº¡ng thÃ¡i cÅ© ngay láº­p tá»©c khi sang website/khoáº£ng ngÃ y chÆ°a cache
      setDataState(null);
      setLoading(true);
    }
  }, [apiPath]);

  const fetchDashboard = useCallback(
    async (opts?: { forceFresh?: boolean; silent?: boolean; signal?: AbortSignal } | boolean) => {
      const normalized =
        typeof opts === 'boolean' ? { forceFresh: opts } : opts || {};
      if (!hydrated) return;
      if (scope.preset === 'CUSTOM' && (!scope.from || !scope.to)) return;

      const requestPath = apiPath;
      const seq = ++reqSeqRef.current;
      if (normalized.forceFresh && !normalized.silent) {
        setRefreshing(true);
      }
      if (!normalized.silent) setErrorMsg(null);
      try {
        const res = await apiRequest<M03AdsSeoDashboardDto>(requestPath, {
          skipCache: Boolean(normalized.forceFresh || normalized.silent),
          signal: normalized.signal,
          onRevalidated: (fresh) => {
            if (activePathRef.current !== requestPath) return;
            setDataState({ path: requestPath, data: fresh });
            if (fresh.coverage.availableWebsites?.length) {
              setKnownWebsites(fresh.coverage.availableWebsites);
            }
            setCheckedAtIso(new Date().toISOString());
          },
        });
        if (
          normalized.signal?.aborted ||
          seq !== reqSeqRef.current ||
          activePathRef.current !== requestPath
        ) {
          return;
        }
        setDataState({ path: requestPath, data: res });
        if (res.coverage.availableWebsites?.length) {
          setKnownWebsites(res.coverage.availableWebsites);
        }
        setCheckedAtIso(new Date().toISOString());
      } catch (err) {
        if (
          normalized.signal?.aborted ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
        if (seq === reqSeqRef.current && !normalized.silent) {
          setErrorMsg(err instanceof Error ? err.message : UI_VOCABULARY.fallbacks.loadError);
        }
      } finally {
        if (!normalized.signal?.aborted && seq === reqSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [apiPath, hydrated, scope.preset, scope.from, scope.to],
  );

  useEffect(() => {
    if (!hydrated) return;
    if (scope.preset === 'CUSTOM' && (!scope.from || !scope.to)) return;

    const controller = new AbortController();
    const cached = peekApiCacheEntry<M03AdsSeoDashboardDto>(apiPath);
    if (!cached || !cached.isFresh) {
      void fetchDashboard({ forceFresh: false, silent: Boolean(cached), signal: controller.signal });
    }

    let syncTimer: number | null = null;
    const unsubscribe = subscribeDataSync(
      ['ads', 'seo_articles', 'seo_reports', 'tracking', 'leads', 'websites'],
      () => {
        if (syncTimer) window.clearTimeout(syncTimer);
        syncTimer = window.setTimeout(() => {
          void fetchDashboard({ forceFresh: true, silent: true });
        }, 800);
      },
    );

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchDashboard({ forceFresh: true, silent: true });
      }
    }, 5 * 60 * 1000);

    return () => {
      controller.abort();
      if (syncTimer) window.clearTimeout(syncTimer);
      unsubscribe();
      window.clearInterval(pollTimer);
    };
  }, [hydrated, apiPath, scope.preset, scope.from, scope.to, fetchDashboard]);

  useEffect(() => {
    saveRouteState('ads', { activeTab, queriesPage, pagesPage, contentPage });
  }, [activeTab, queriesPage, pagesPage, contentPage]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const scroller = document.getElementById('main-workspace-content');
    if (!scroller) return;
    if (!scrollRestoredRef.current && data) {
      scrollRestoredRef.current = true;
      const saved = loadRouteState<{ scrollTop?: number }>('ads_scroll');
      if (saved?.scrollTop && saved.scrollTop > 0) {
        requestAnimationFrame(() => {
          scroller.scrollTop = saved.scrollTop ?? 0;
        });
      }
    }
    return () => {
      saveRouteState('ads_scroll', { scrollTop: scroller.scrollTop });
    };
  }, [data]);

  const seo = data?.seo;

  const queryPageLinks = seo?.tables.queryPageLinks || [];

  const crossMatchedQueriesSet = useMemo(() => {
    if (!crossFilterPage) return null;
    const target = crossFilterPage.toLowerCase();
    return new Set(
      queryPageLinks
        .filter((ln) => ln.page.toLowerCase() === target)
        .map((ln) => ln.query.toLowerCase()),
    );
  }, [crossFilterPage, queryPageLinks]);

  const crossMatchedPagesSet = useMemo(() => {
    if (!crossFilterQuery) return null;
    const target = crossFilterQuery.toLowerCase();
    return new Set(
      queryPageLinks
        .filter((ln) => ln.query.toLowerCase() === target)
        .map((ln) => ln.page.toLowerCase()),
    );
  }, [crossFilterQuery, queryPageLinks]);

  const queryRowsFilteredBase = useMemo(() => {
    let list = seo?.tables.queries.rows || [];
    if (crossMatchedQueriesSet) {
      list = list.filter((r) => crossMatchedQueriesSet.has(r.key.toLowerCase()));
    }
    if (outsideTop10Only) {
      list = list.filter((r) => r.averagePosition !== null && r.averagePosition > 10);
    }
    if (!searchTerm.trim()) return list;
    const kw = searchTerm.trim().toLowerCase();
    return list.filter((r) => r.key.toLowerCase().includes(kw));
  }, [seo?.tables.queries.rows, crossMatchedQueriesSet, outsideTop10Only, searchTerm]);

  const queryColFilter = useTableColumnFilters(queryRowsFilteredBase, {
    key: (r) => r.key,
    clicks: (r) => r.clicks,
    averagePosition: (r) => (r.averagePosition !== null ? `#${Math.round(r.averagePosition)}` : 'â€”'),
  });
  const queryRowsFiltered = queryColFilter.filteredRows;

  const queryVirtualGrid = useVirtualRows({
    totalCount: queryRowsFiltered.length,
    rowHeight: 42,
    overscan: 14,
    enabledThreshold: 60,
  });
  const visibleQueryRows = queryVirtualGrid.isVirtualized
    ? queryRowsFiltered.slice(queryVirtualGrid.startIndex, queryVirtualGrid.endIndex)
    : queryRowsFiltered;

  const pageRowsFiltered = useMemo(() => {
    let list = seo?.tables.pages.rows || [];
    if (crossMatchedPagesSet) {
      list = list.filter((r) => crossMatchedPagesSet.has(r.key.toLowerCase()));
    }
    if (!searchTerm.trim()) return list;
    const kw = searchTerm.trim().toLowerCase();
    return list.filter((r) => r.key.toLowerCase().includes(kw));
  }, [seo?.tables.pages.rows, crossMatchedPagesSet, searchTerm]);

  const activeTotalRows =
    activeTab === 'queries'
      ? seo?.tables.queries.totalRows || 0
      : activeTab === 'pages'
        ? seo?.tables.pages.totalRows || 0
        : 0;
  const currentPageNum =
    activeTab === 'pages'
      ? pagesPage
      : queriesPage;
  const totalPages = Math.max(1, Math.ceil(activeTotalRows / 20));

  return (
    <div className="space-y-3 pb-3">
      <WebsiteDashboardHeader
        title="Tá»« khÃ³a & SEO"
        scope={scope}
        availableWebsites={data?.coverage.availableWebsites || knownWebsites}
        websiteSelectorStyle="dropdown"
        showCompareToggle={true}
        compareEnabled={compareEnabled}
        onToggleCompare={setCompareEnabled}
        freshnessMessage={
          loading && !data
            ? UI_VOCABULARY.freshness.updating
            : refreshing
              ? UI_VOCABULARY.freshness.updating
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
          errorMsg || data?.freshness.state === 'ERROR'
            ? 'error'
            : refreshing || loading
              ? 'updating'
              : 'ok'
        }
        onChangeScope={updateScope}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void fetchDashboard(true)}
              className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {UI_VOCABULARY.actions.refresh}
            </button>
            <ExcelGoogleSheetMenuButton
              items={[
                {
                  id: 'export-wp-audit-xlsx',
                  label: 'Xuáº¥t Kiá»ƒm toÃ¡n Web 2 Tab (.xlsx)',
                  kind: 'export_xlsx',
                  href: `/api/v1/ads/wp-audit?export=xlsx&websiteId=${encodeURIComponent(scope.websiteId || 'all')}&preset=${encodeURIComponent(scope.preset || '7D')}${scope.preset === 'CUSTOM' && scope.from && scope.to ? `&from=${encodeURIComponent(scope.from)}&to=${encodeURIComponent(scope.to)}` : ''}`,
                },
                ...(canEditContent
                  ? [
                      {
                        id: 'sync-wp-gsheet',
                        label: 'Náº¡p Google Sheet (2 Tab)',
                        kind: 'sync_gsheet' as const,
                        onClick: () => {
                          setActiveTab('wp_audit');
                          setWpSheetImportSignal((n) => n + 1);
                        },
                      },
                    ]
                  : []),
                {
                  id: 'export-ads-seo-xlsx',
                  label: `${UI_VOCABULARY.actions.exportExcel} Tá»« khÃ³a & Ads (.xlsx)`,
                  kind: 'export_xlsx',
                  href: '/api/v1/ads/export',
                },
              ]}
            />
            <button
              type="button"
              onClick={() => setShowAiPanel((prev) => !prev)}
              className="h-8 px-3.5 rounded-lg bg-[#0B1D48] text-white hover:bg-[#172D6E] text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {showAiPanel ? 'ÄÃ³ng bÃ¡o cÃ¡o SEO' : 'Táº¡o bÃ¡o cÃ¡o SEO'}
            </button>
          </div>
        }
      />

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-800 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {showAiPanel && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="BÃ¡o cÃ¡o PhÃ¢n tÃ­ch SEO báº±ng AI"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={() => setShowAiPanel(false)}
        >
          <div
            className="w-full max-w-5xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <SeoAiReportPanel
              csrfToken={user?.csrfToken}
              initialWebsite={scope.websiteId}
              initialPeriodDays={scope.preset === '7D' ? 7 : 30}
              availableWebsites={data?.coverage.availableWebsites || knownWebsites}
              canEditContent={canEditContent}
              onClose={() => setShowAiPanel(false)}
              onSelectKeyword={(kw) => {
                setSearchTerm(kw);
                setActiveTab('queries');
                setShowAiPanel(false);
              }}
              onContentCreated={() => {
                void fetchDashboard(true);
              }}
            />
          </div>
        </div>
      )}

      {/* Bá»‘ cá»¥c menu dá»c bÃªn trÃ¡i chuáº©n Google Ads + vÃ¹ng ná»™i dung rá»™ng bÃªn pháº£i */}
      <div className="flex flex-col lg:flex-row items-start gap-4">
        <VerticalSectionNav
          ariaLabel="Äiá»u hÆ°á»›ng phÃ¢n má»¥c Tá»« khÃ³a & SEO"
          activeId={activeTab}
          onSelect={(id) => {
            if (VALID_SEO_TABS.has(id)) {
              setActiveTab(id as SeoWorkspaceTab);
            }
          }}
          topItems={[]}
          groups={[
            {
              id: 'seo_gsc',
              label: 'TÃ¬m kiáº¿m tá»± nhiÃªn (GSC)',
              defaultOpen: true,
              items: [
                {
                  id: 'overview',
                  label: 'Hiá»‡u suáº¥t tÃ¬m kiáº¿m',
                  icon: LayoutDashboard,
                },
                {
                  id: 'queries',
                  label: 'Tá»« khÃ³a tÃ¬m kiáº¿m',
                  icon: Search,
                  badge: seo?.tables.queries.totalRows ?? null,
                },
                {
                  id: 'pages',
                  label: 'Trang Ä‘Ã­ch SEO',
                  icon: FileText,
                  badge: seo?.tables.pages.totalRows ?? null,
                },
                {
                  id: 'devices_countries',
                  label: 'Thiáº¿t bá»‹ & Quá»‘c gia',
                  icon: MonitorSmartphone,
                  badge: seo?.tables.deviceCountry?.length ?? null,
                },
                {
                  id: 'wp_audit',
                  label: 'Master Data Web',
                  icon: Globe,
                },
              ],
            },
          ]}
        />

        <div className="flex-1 min-w-0 w-full space-y-2.5">
          {/* Thanh tiÃªu Ä‘á» phÃ¢n má»¥c hiá»‡n táº¡i + tÃ¬m kiáº¿m nhanh + nÃºt thao tÃ¡c má»¥c */}
          <div className="bg-white border border-slate-200/90 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
            <div className="min-w-0 flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 leading-tight truncate">
                {SEO_SECTION_META[activeTab].title}
              </h2>
              {SEO_SECTION_META[activeTab].subtitle && (
                <span
                  title={SEO_SECTION_META[activeTab].subtitle}
                  className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-slate-100 text-slate-500 text-[10px] font-bold cursor-help shrink-0"
                >
                  i
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(activeTab === 'queries' || activeTab === 'pages') && (
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="TÃ¬m tá»« khÃ³a hoáº·c URL..."
                    className="h-8 pl-8 pr-3 rounded-lg border border-slate-200 text-xs text-slate-800 w-56 focus:outline-2 focus:outline-[#1E3A8A]"
                  />
                </div>
              )}
              {activeTab === 'pages' && (
                <button
                  type="button"
                  onClick={() => setShowUrlInspect((prev) => !prev)}
                  className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                >
                  <Globe className="w-3.5 h-3.5 text-slate-500" />
                  <span>
                    {showUrlInspect
                      ? 'áº¨n tráº¡ng thÃ¡i láº­p chá»‰ má»¥c'
                      : `Tráº¡ng thÃ¡i trang trÃªn Google (${data?.siteStatus.rows.length || 0})`}
                  </span>
                </button>
              )}
            </div>
          </div>

          {activeTab === 'overview' && (
            <div className="space-y-4">
              <GscPerformanceChart
                clicks={seo?.metrics.organicSearchClicks ?? null}
                impressions={seo?.metrics.organicSearchImpressions ?? null}
                ctrPct={seo?.metrics.organicSearchCtrPct ?? null}
                avgPosition={seo?.metrics.averageSearchPosition ?? null}
                previousClicks={seo?.comparison.previousClicks ?? null}
                previousImpressions={seo?.comparison.previousImpressions ?? null}
                series={seo?.charts.seoDailySeries || []}
                previousSeries={seo?.charts.previousSeoDailySeries}
                compareEnabled={compareEnabled}
                loading={loading && !data}
              />

              {/* PhiÃªn tá»± nhiÃªn + Lead SEO (5 cá»™t) + Biáº¿n Ä‘á»™ng trang Ä‘Ã­ch (7 cá»™t) */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                  <div className="rounded-[12px] bg-white border border-slate-200 p-4 shadow-2xs flex flex-col justify-between">
                    <div className="text-xs font-medium text-slate-600">
                      PhiÃªn tÃ¬m kiáº¿m tá»± nhiÃªn
                    </div>
                    <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                      <AnimatedMetricNumber value={seo?.metrics.organicSessions ?? null} />
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {seo?.metrics.organicEngagementRatePct !== null &&
                      seo?.metrics.organicEngagementRatePct !== undefined
                        ? `Tá»· lá»‡ tÆ°Æ¡ng tÃ¡c: ${seo.metrics.organicEngagementRatePct}%`
                        : 'Truy cáº­p tá»± nhiÃªn tá»« Google'}
                    </div>
                  </div>

                  <div className="rounded-[12px] bg-white border border-slate-200 p-4 shadow-2xs flex flex-col justify-between">
                    <div className="text-xs font-medium text-slate-600">
                      Lead tá»« tÃ¬m kiáº¿m tá»± nhiÃªn
                    </div>
                    <div className="text-2xl font-bold text-[#0B1D48] tabular-nums mt-1">
                      <AnimatedMetricNumber value={seo?.metrics.organicValidLeadCount ?? 0} />
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {seo?.metrics.organicLeadVerificationState === 'VERIFIED'
                        ? 'Äá»‘i soÃ¡t theo phiÃªn truy cáº­p'
                        : (seo?.metrics.organicValidLeadCount ?? 0) === 0
                          ? 'ChÆ°a Ä‘á»§ dá»¯ liá»‡u Ä‘á»‘i soÃ¡t (Lead chÆ°a gáº¯n nguá»“n tÃ¬m kiáº¿m tá»± nhiÃªn tá»« form web)'
                          : 'Lead cÃ³ nguá»“n tÃ¬m kiáº¿m tá»± nhiÃªn'}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7 bg-white border border-slate-200 rounded-[12px] p-4 shadow-2xs flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-slate-900">Biáº¿n Ä‘á»™ng trang Ä‘Ã­ch so ká»³ trÆ°á»›c</h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('pages')}
                        className="text-xs font-semibold text-[#1E3A8A] hover:underline"
                      >
                        Xem báº£ng Trang
                      </button>
                    </div>

                    <div className="mt-3 space-y-2.5 max-h-[210px] overflow-y-auto pr-1">
                      {(seo?.charts.pagesDeltaSummary?.risingPages.length || 0) === 0 &&
                      (seo?.charts.pagesDeltaSummary?.decliningPages.length || 0) === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-400">
                          ChÆ°a Ä‘á»§ dá»¯ liá»‡u so sÃ¡nh ká»³ trÆ°á»›c cho pháº¡m vi Ä‘ang chá»n (Search Console cáº§n Ä‘á»§ dá»¯ liá»‡u cáº£ 2 ká»³ Ä‘á»‘i chiáº¿u).
                        </div>
                      ) : (
                        <>
                          {(seo?.charts.pagesDeltaSummary?.risingPages || []).slice(0, 3).map((row) => (
                            <div
                              key={`up-${row.key}`}
                              className="rounded-lg border border-emerald-100 bg-emerald-50/40 px-2.5 py-2 text-xs"
                            >
                              <div className="font-mono text-[11px] text-slate-800 truncate" title={row.key}>
                                {row.key}
                              </div>
                              <div className="mt-0.5 flex items-center justify-between text-[11px]">
                                <span className="text-slate-600">{row.clicks} click ká»³ nÃ y</span>
                                <span className="font-semibold text-emerald-700 inline-flex items-center gap-0.5">
                                  <ArrowUpRight className="w-3 h-3" />+{row.clickChange ?? 0} click
                                </span>
                              </div>
                            </div>
                          ))}
                          {(seo?.charts.pagesDeltaSummary?.decliningPages || []).slice(0, 3).map((row) => (
                            <div
                              key={`down-${row.key}`}
                              className="rounded-lg border border-amber-100 bg-amber-50/50 px-2.5 py-2 text-xs"
                            >
                              <div className="font-mono text-[11px] text-slate-800 truncate" title={row.key}>
                                {row.key}
                              </div>
                              <div className="mt-0.5 flex items-center justify-between text-[11px]">
                                <span className="text-slate-600">{row.clicks} click ká»³ nÃ y</span>
                                <span className="font-semibold text-amber-800 inline-flex items-center gap-0.5">
                                  <ArrowDownRight className="w-3 h-3" />
                                  {row.clickChange ?? 0} click
                                </span>
                              </div>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="pt-2.5 mt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Quáº£ng cÃ¡o tráº£ phÃ­</span>
                    <Link href="/tracking?section=ads_campaigns" className="font-semibold text-[#1E3A8A] hover:underline inline-flex items-center gap-1">
                      Má»Ÿ Google Ads
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              </section>

      {/* Tá»« khÃ³a cÆ¡ há»™i */}
      <section
        aria-labelledby="seo-quick-win-heading"
        className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs space-y-3.5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="seo-quick-win-heading" className="text-sm sm:text-base font-bold text-slate-900">
                Tá»« khÃ³a cÆ¡ há»™i
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold tabular-nums">
                {seo?.charts.opportunityQueries.length || 0} tá»« khÃ³a
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Hiá»ƒn thá»‹ nhiá»u nhÆ°ng tá»· lá»‡ nháº¥p cÃ²n tháº¥p â€” nÃªn tá»‘i Æ°u láº¡i tiÃªu Ä‘á» hoáº·c ná»™i dung.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* GÃ³i gá»n ngÆ°á»¡ng ká»¹ thuáº­t vÃ o tháº» má»Ÿ rá»™ng Ä‘á»ƒ khÃ´ng gÃ¢y rá»‘i máº¯t */}
            <details className="relative">
              <summary className="cursor-pointer list-none h-8 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 select-none">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#1E3A8A]" />
                <span>Lá»c Ä‘iá»u kiá»‡n (â‰¥{appliedMinImpr} lÆ°á»£t tháº¥y Â· â‰¤{appliedMaxCtr}%)</span>
              </summary>
              <div className="mt-2 lg:absolute lg:right-0 lg:z-20 lg:w-72 rounded-xl border border-slate-200 bg-white p-3.5 shadow-xl space-y-2.5 text-xs">
                <div className="font-bold text-slate-800">TÃ¹y chá»‰nh Ä‘iá»u kiá»‡n gá»£i Ã½</div>
                <label className="flex items-center justify-between gap-2 text-slate-600">
                  <span>Sá»‘ lÆ°á»£t xuáº¥t hiá»‡n tá»‘i thiá»ƒu:</span>
                  <input
                    type="number"
                    min={1}
                    value={draftMinImpr}
                    onChange={(e) => setDraftMinImpr(e.target.value)}
                    className="w-20 h-7 px-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-900"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-slate-600">
                  <span>Tá»· lá»‡ khÃ¡ch nháº¥p tá»‘i Ä‘a (%):</span>
                  <input
                    type="number"
                    min={0.1}
                    step={0.5}
                    value={draftMaxCtr}
                    onChange={(e) => setDraftMaxCtr(e.target.value)}
                    className="w-20 h-7 px-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-900"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedMinImpr(Math.max(1, Number(draftMinImpr) || 30));
                    setAppliedMaxCtr(Math.max(0.1, Number(draftMaxCtr) || 3));
                  }}
                  className="w-full h-8 rounded-lg bg-[#0F275C] hover:bg-[#1E3A8A] text-white text-xs font-semibold"
                >
                  Ãp dá»¥ng bá»™ lá»c
                </button>
              </div>
            </details>

            <button
              type="button"
              onClick={() => setShowUrlInspect((prev) => !prev)}
              className="h-8 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {showUrlInspect
                  ? 'áº¨n tráº¡ng thÃ¡i láº­p chá»‰ má»¥c'
                  : `Tráº¡ng thÃ¡i trang trÃªn Google (${data?.siteStatus.rows.length || 0})`}
              </span>
            </button>
          </div>
        </div>

        {(seo?.charts.opportunityQueries.length || 0) === 0 ? (
          <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3 text-xs text-slate-500">
            ChÆ°a cÃ³ tá»« khÃ³a nÃ o rÆ¡i vÃ o vÃ¹ng tá»· lá»‡ nháº¥p tháº¥p theo Ä‘iá»u kiá»‡n lá»c hiá»‡n táº¡i.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {seo!.charts.opportunityQueries.slice(0, 6).map((q) => {
              const pos = q.averagePosition;
              const rankBadge =
                pos !== null && pos <= 3
                  ? { label: `Top ${pos} Google`, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
                  : pos !== null && pos <= 10
                    ? { label: `Trang 1 (Háº¡ng #${pos})`, cls: 'bg-blue-50 text-[#1E3A8A] border-blue-200' }
                    : pos !== null
                      ? { label: `Háº¡ng #${pos}`, cls: 'bg-slate-100 text-slate-700 border-slate-200' }
                      : { label: 'Äang Ä‘o háº¡ng', cls: 'bg-slate-100 text-slate-600 border-slate-200' };

              return (
                <div
                  key={q.query}
                  className="rounded-xl border border-slate-200/90 bg-slate-50/40 hover:bg-white hover:border-[#1E3A8A]/40 p-3 flex flex-col justify-between gap-2.5 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[11px] text-slate-400 block">Tá»« khÃ³a khÃ¡ch tÃ¬m kiáº¿m</span>
                      <strong className="text-xs sm:text-sm font-bold text-slate-900 block truncate" title={q.query}>
                        {q.query}
                      </strong>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold shrink-0 tabular-nums ${rankBadge.cls}`}>
                      {rankBadge.label}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2 text-xs">
                    <div className="text-slate-600 tabular-nums">
                      <strong className="text-slate-900">{q.impressions.toLocaleString('vi-VN')}</strong> lÆ°á»£t tháº¥y Â· Tá»· lá»‡ nháº¥p:{' '}
                      <strong className="text-amber-700">{q.ctrPct ?? 0}%</strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'overview' && showUrlInspect && (
          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="text-[11px] text-slate-500">
              LÆ°u Ã½ ká»¹ thuáº­t: {data?.siteStatus.statusMessage || 'Dá»¯ liá»‡u URL Inspection kiá»ƒm tra tá»«ng URL cá»¥ thá»ƒ, khÃ´ng Ä‘áº¡i diá»‡n toÃ n bá»™ lá»—i thu tháº­p toÃ n trang.'}
            </div>
            {(data?.siteStatus.rows.length || 0) === 0 ? (
              <div className="text-xs text-slate-500 py-2">ChÆ°a cÃ³ báº£n ghi kiá»ƒm tra URL Ä‘Æ¡n láº» trong pháº¡m vi nÃ y.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 text-left">
                      <th className="py-2 pr-3 font-semibold">URL kiá»ƒm tra</th>
                      <th className="py-2 px-3 font-semibold">Káº¿t luáº­n láº­p chá»‰ má»¥c</th>
                      <th className="py-2 px-3 font-semibold">Tráº¡ng thÃ¡i thu tháº­p</th>
                      <th className="py-2 pl-3 font-semibold">Láº§n Google thu tháº­p gáº§n nháº¥t</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data!.siteStatus.rows.slice(0, 10).map((u) => (
                      <tr key={u.url}>
                        <td className="py-2 pr-3 font-mono text-[11px] text-slate-800 max-w-[360px] truncate" title={u.url}>
                          {u.url}
                        </td>
                        <td className="py-2 px-3 font-medium text-slate-700">{u.verdict}</td>
                        <td className="py-2 px-3 text-slate-600">{u.coverageState}</td>
                        <td className="py-2 pl-3 text-slate-500">
                          {u.lastCrawlTime ? new Date(u.lastCrawlTime).toLocaleString('vi-VN') : 'â€”'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
          </div>
          )}

      {activeTab === 'pages' && showUrlInspect && (
        <section className="bg-white border border-slate-200 rounded-[12px] p-4 shadow-2xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900">
              Tráº¡ng thÃ¡i trang trÃªn Google ({data?.siteStatus.rows.length || 0})
            </h3>
            <span className="text-[11px] text-slate-500">
              {data?.siteStatus.statusMessage || 'Dá»¯ liá»‡u URL Inspection kiá»ƒm tra tá»«ng URL cá»¥ thá»ƒ.'}
            </span>
          </div>
          {(data?.siteStatus.rows.length || 0) === 0 ? (
            <div className="text-xs text-slate-500 py-2">ChÆ°a cÃ³ báº£n ghi kiá»ƒm tra URL Ä‘Æ¡n láº» trong pháº¡m vi nÃ y.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-left">
                    <th className="py-2 pr-3 font-semibold">URL kiá»ƒm tra</th>
                    <th className="py-2 px-3 font-semibold">Káº¿t luáº­n láº­p chá»‰ má»¥c</th>
                    <th className="py-2 px-3 font-semibold">Tráº¡ng thÃ¡i thu tháº­p</th>
                    <th className="py-2 pl-3 font-semibold">Láº§n Google thu tháº­p gáº§n nháº¥t</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data!.siteStatus.rows.slice(0, 10).map((u) => (
                    <tr key={u.url}>
                      <td className="py-2 pr-3 font-mono text-[11px] text-slate-800 max-w-[360px] truncate" title={u.url}>
                        {u.url}
                      </td>
                      <td className="py-2 px-3 font-medium text-slate-700">{u.verdict}</td>
                      <td className="py-2 px-3 text-slate-600">{u.coverageState}</td>
                      <td className="py-2 pl-3 text-slate-500">
                        {u.lastCrawlTime ? new Date(u.lastCrawlTime).toLocaleString('vi-VN') : 'â€”'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Báº£ng dá»¯ liá»‡u chÃ­nh theo má»¥c Ä‘Ã£ chá»n trÃªn thanh dá»c */}
      {activeTab === 'wp_audit' && (
        <WpSiteAuditSection
          scope={scope}
          csrfToken={user?.csrfToken}
          canEdit={canEditContent}
          openSheetImportSignal={wpSheetImportSignal}
          onCreatedContentPlan={() => {
            void fetchDashboard(true);
          }}
        />
      )}

      {activeTab !== 'overview' && activeTab !== 'wp_audit' && (
      <section
        className="bg-white border border-slate-200 rounded-[12px] shadow-2xs overflow-hidden"
        style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 380px' }}
      >
        {activeTab === 'queries' && (
          <div className="space-y-0">
            {outsideTop10Only && (
              <div className="px-4 py-2 bg-amber-50/90 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
                <span className="font-semibold">
                  Äang lá»c tá»« khÃ³a ngoÃ i Top 10 Google (Vá»‹ trÃ­ trung bÃ¬nh &gt; #10) Â· {queryRowsFiltered.length} tá»« khÃ³a
                </span>
                <button
                  type="button"
                  onClick={() => setOutsideTop10Only(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-amber-300 hover:bg-amber-100 text-[11px] font-semibold text-amber-900 shrink-0"
                >
                  <X className="w-3 h-3" />
                  <span>Hiá»ƒn thá»‹ táº¥t cáº£</span>
                </button>
              </div>
            )}
            {crossFilterPage && (
              <div className="px-4 py-2.5 bg-blue-50/80 border-b border-blue-200 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-900">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold shrink-0">Äang lá»c tá»« khÃ³a thuá»™c URL:</span>
                  <span className="font-mono text-[11px] bg-white px-2 py-0.5 rounded border border-blue-200 truncate max-w-[460px]" title={crossFilterPage}>
                    {crossFilterPage}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCrossFilterPage(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-blue-200 hover:bg-blue-100 text-[11px] font-semibold text-blue-900 shrink-0"
                >
                  <X className="w-3 h-3" />
                  <span>XÃ³a lá»c</span>
                </button>
              </div>
            )}
            <MktSpreadsheetCalcBar
              title="Báº£ng Tá»« khÃ³a tÃ¬m kiáº¿m"
              excelMode={seoExcelCalc.excelMode}
              onToggleExcelMode={seoExcelCalc.toggleExcelMode}
              stats={seoExcelCalc.stats}
              onClear={seoExcelCalc.clearSelection}
            />
            <div
              ref={queryVirtualGrid.containerRef}
              onScroll={queryVirtualGrid.handleScroll}
              tabIndex={0}
              role="region"
              aria-label="Báº£ng tá»« khÃ³a tÃ¬m kiáº¿m kiá»ƒu Excel"
              className="overflow-x-auto overflow-y-auto max-h-[68vh]"
            >
              <table className="w-full text-xs border-separate border-spacing-0 [&_td]:border-r [&_td]:border-b [&_td]:border-slate-200/80 [&_th]:border-r [&_th]:border-b [&_th]:border-slate-200">
                <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10">
                  <tr className="bg-slate-200/75 text-[10px] font-mono font-bold text-slate-500 select-none">
                    {['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((l) => (
                      <th key={`kw-col-${l}`} scope="col" className="py-1 px-2 text-center">{l}</th>
                    ))}
                  </tr>
                  <tr className="border-b border-slate-200">
                    <th scope="col" className="py-2 px-4 text-left font-semibold">
                      <ColumnFilterHeader
                        colKey="key"
                        label="Tá»« khÃ³a tÃ¬m kiáº¿m"
                        filters={queryColFilter.filters}
                        options={queryColFilter.getUniqueOptions('key')}
                        onChangeFilter={queryColFilter.setColumnFilter}
                      />
                    </th>
                    <th scope="col" className="py-2 px-3 text-right font-semibold">
                      <ColumnFilterHeader
                        colKey="clicks"
                        label="Click tÃ¬m kiáº¿m"
                        align="right"
                        filters={queryColFilter.filters}
                        options={queryColFilter.getUniqueOptions('clicks')}
                        onChangeFilter={queryColFilter.setColumnFilter}
                      />
                    </th>
                    <th scope="col" className="py-2.5 px-3 text-right font-semibold">Hiá»ƒn thá»‹ tÃ¬m kiáº¿m</th>
                    <th scope="col" className="py-2.5 px-3 text-right font-semibold">CTR</th>
                    <th scope="col" className="py-2 px-3 text-right font-semibold">
                      <ColumnFilterHeader
                        colKey="averagePosition"
                        label="Vá»‹ trÃ­ trung bÃ¬nh"
                        align="right"
                        filters={queryColFilter.filters}
                        options={queryColFilter.getUniqueOptions('averagePosition')}
                        onChangeFilter={queryColFilter.setColumnFilter}
                      />
                    </th>
                    <th scope="col" className="py-2.5 px-3 text-right font-semibold">So ká»³ trÆ°á»›c</th>
                    <th scope="col" className="py-2.5 px-4 text-right font-semibold">Thao tÃ¡c</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {queryRowsFiltered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        ChÆ°a Ä‘á»§ dá»¯ liá»‡u tá»« khÃ³a SEO trong pháº¡m vi Ä‘ang chá»n (Search Console trá»… chuáº©n 1â€“2 ngÃ y hoáº·c website Ä‘ang chá»n chÆ°a Ä‘Æ°á»£c cáº¥p quyá»n GSC).
                      </td>
                    </tr>
                  ) : (
                    <>
                      {queryVirtualGrid.topSpacerHeight > 0 && (
                        <tr aria-hidden="true">
                          <td
                            colSpan={7}
                            style={{ height: queryVirtualGrid.topSpacerHeight, padding: 0, border: 0 }}
                          />
                        </tr>
                      )}
                      {visibleQueryRows.map((r) => {
                        const cmp = formatSafePeriodComparison(r.clicks, r.previousClicks);
                      return (
                        <tr key={r.key} className="odd:bg-white even:bg-slate-50/40 hover:bg-blue-50/30">
                          <td className="py-2.5 px-4 font-medium text-slate-900 max-w-[320px] truncate" title={r.key}>
                            {r.key}
                          </td>
                          <td
                            onClick={() => seoExcelCalc.toggleCell(`q:${r.key}:clicks`, 'Click', r.clicks)}
                            className={`py-2.5 px-3 text-right font-semibold text-slate-900 tabular-nums ${seoExcelCalc.cellClass(`q:${r.key}:clicks`)}`}
                          >
                            {r.clicks.toLocaleString('vi-VN')}
                          </td>
                          <td
                            onClick={() => seoExcelCalc.toggleCell(`q:${r.key}:impr`, 'Hiá»ƒn thá»‹', r.impressions)}
                            className={`py-2.5 px-3 text-right text-slate-600 tabular-nums ${seoExcelCalc.cellClass(`q:${r.key}:impr`)}`}
                          >
                            {r.impressions.toLocaleString('vi-VN')}
                          </td>
                          <td
                            onClick={() => seoExcelCalc.toggleCell(`q:${r.key}:ctr`, 'CTR', r.ctrPct)}
                            className={`py-2.5 px-3 text-right text-slate-600 tabular-nums ${seoExcelCalc.cellClass(`q:${r.key}:ctr`)}`}
                          >
                            {r.ctrPct !== null ? `${r.ctrPct}%` : 'â€”'}
                          </td>
                          <td
                            onClick={() => seoExcelCalc.toggleCell(`q:${r.key}:pos`, 'Vá»‹ trÃ­ TB', r.averagePosition)}
                            className={`py-2.5 px-3 text-right text-slate-600 tabular-nums ${seoExcelCalc.cellClass(`q:${r.key}:pos`)}`}
                          >
                            {r.averagePosition !== null ? r.averagePosition : 'â€”'}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[11px] text-slate-600 tabular-nums">
                            {cmp.label}
                          </td>
                          <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap">
                            {queryPageLinks.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCrossFilterQuery(r.key);
                                  setCrossFilterPage(null);
                                  setActiveTab('pages');
                                }}
                                className="text-[11px] font-semibold text-emerald-700 hover:underline"
                                title="Xem trang Ä‘Ã­ch cá»§a tá»« khÃ³a nÃ y"
                              >
                                Xem trang â†’
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                      {queryVirtualGrid.bottomSpacerHeight > 0 && (
                        <tr aria-hidden="true">
                          <td
                            colSpan={7}
                            style={{ height: queryVirtualGrid.bottomSpacerHeight, padding: 0, border: 0 }}
                          />
                        </tr>
                      )}
                    </>
                  )}
                </tbody>
                {queryRowsFiltered.length > 0 && (() => {
                  const totalClicks = queryRowsFiltered.reduce((s, r) => s + r.clicks, 0);
                  const totalImpr = queryRowsFiltered.reduce((s, r) => s + r.impressions, 0);
                  const aggCtr = totalImpr > 0 ? ((totalClicks / totalImpr) * 100).toFixed(2) : null;
                  const posRows = queryRowsFiltered.filter((r) => r.averagePosition !== null);
                  const avgPos =
                    posRows.length > 0
                      ? (posRows.reduce((s, r) => s + (r.averagePosition || 0), 0) / posRows.length).toFixed(1)
                      : null;
                  return (
                    <tfoot className="bg-blue-50/90 border-t-2 border-[#1E3A8A]/40 font-bold text-[#0F275C] sticky bottom-0">
                      <tr>
                        <td className="py-2.5 px-4">Î£ Tá»”NG ({queryRowsFiltered.length} tá»« khÃ³a)</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{totalClicks.toLocaleString('vi-VN')}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{totalImpr.toLocaleString('vi-VN')}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{aggCtr !== null ? `${aggCtr}%` : 'â€”'}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{avgPos ?? 'â€”'}</td>
                        <td className="py-2.5 px-3 text-right text-slate-400 font-normal">â€”</td>
                        <td className="py-2.5 px-4" />
                      </tr>
                    </tfoot>
                  );
                })()}
              </table>
            </div>
          </div>
        )}

        {activeTab === 'pages' && (
          <SeoPagesTabSection
            crossFilterQuery={crossFilterQuery}
            onClearCrossFilterQuery={() => setCrossFilterQuery(null)}
            queryPageLinksCount={queryPageLinks.length}
            pageRowsFiltered={pageRowsFiltered}
            seoExcelCalc={seoExcelCalc}
            websiteDomain={
              data?.scope.domain ||
              (scope.websiteId && scope.websiteId !== 'all' ? scope.websiteId : 'toantrung.com.vn')
            }
            onJumpToPageQueries={(pageKey) => {
              setCrossFilterPage(pageKey);
              setCrossFilterQuery(null);
              setActiveTab('queries');
            }}
          />
        )}

        {activeTab === 'devices_countries' && (
          <SeoDevicesCountriesSection rows={seo?.tables.deviceCountry || []} />
        )}

        {(activeTab === 'queries' || activeTab === 'pages') &&
          totalPages > 1 && (
          <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>
              Trang {currentPageNum} / {totalPages} ({activeTotalRows.toLocaleString('vi-VN')} dÃ²ng)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPageNum <= 1}
                onClick={() =>
                  activeTab === 'pages'
                    ? setPagesPage((p) => Math.max(1, p - 1))
                    : setQueriesPage((p) => Math.max(1, p - 1))
                }
                className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
              >
                TrÆ°á»›c
              </button>
              <button
                type="button"
                disabled={currentPageNum >= totalPages}
                onClick={() =>
                  activeTab === 'pages'
                    ? setPagesPage((p) => Math.min(totalPages, p + 1))
                    : setQueriesPage((p) => Math.min(totalPages, p + 1))
                }
                className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </section>
      )}
        </div>
      </div>
    </div>
  );
}
