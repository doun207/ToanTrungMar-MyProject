'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  METRIC_DICTIONARY,
  UI_VOCABULARY,
  formatSafePeriodComparison,
  hasUserPermission,
  type M04ReportGranularity,
  type M04ResultsReportDto,
  type ReportsDashboardDto,
  type WebsiteConfigItemDto,
} from '@toantrung/contracts';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  FolderOpen,
  Globe,
  LayoutDashboard,
  Package,
  PenLine,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, peekApiCacheEntry } from '@/core/http/client';
import { subscribeDataSync } from '@/core/http/data-sync-bus';
import { loadRouteState, saveRouteState } from '@/core/http/route-state';
import { useSession } from '@/core/session/SessionContext';
import { useDashboardScope } from '@/core/dashboard/useDashboardScope';
import { WebsiteDashboardHeader } from '@/components/common/WebsiteDashboardHeader';
import { ExcelGoogleSheetMenuButton } from '@/components/common/ExcelGoogleSheetMenuButton';
import { AnimatedMetricNumber } from '@/components/common/AnimatedMetricNumber';
import { MktSpreadsheetCalcBar, useMktExcelSelection } from '@/components/common/MktSpreadsheetCalcBar';
import {
  VerticalSectionNav,
  type VerticalNavGroup,
  type VerticalNavItem,
} from '@/components/common/VerticalSectionNav';
import { ReportsPerformanceChart } from './ReportsPerformanceChart';
import { PeriodBreakdownTable } from './PeriodBreakdownTable';
import { ProductCatalogBreakdownPanel } from './ProductCatalogBreakdownPanel';
const ReportExcelImportModal = dynamic(
  () => import('./ReportExcelImportModal').then((m) => m.ReportExcelImportModal),
  { ssr: false },
);
import { ReportDesignBriefModal } from './ReportDesignBriefModal';
import { ReportsSalesPipelineSection } from './ReportsSalesPipelineSection';
import { ReportsReconcileSection } from './ReportsReconcileSection';
import { ReportsChannelPipelineCard, ReportsInsightsAndMethodology } from './ReportsOverviewExtras';
import { CustomBossReportBuilder } from './CustomBossReportBuilder';
import {
  FunnelAnomalyGuardStrip,
  KpiAuditLineageDrawer,
  type LineageMetricType,
} from '@/core/components/common/KpiAuditLineageDrawer';

const ReportDocComposer = dynamic(
  () => import('./ReportDocComposer').then((m) => m.ReportDocComposer),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-[14px] border border-slate-200 bg-white p-6 text-xs text-slate-500">
        Đang tải trình soạn thảo...
      </div>
    ),
  },
);

const MonthlyLeadExecutiveReport = dynamic(
  () => import('./MonthlyLeadExecutiveReport').then((m) => m.MonthlyLeadExecutiveReport),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-[14px] border border-slate-200 bg-white p-6 text-xs text-slate-500">
        Đang tải mẫu báo cáo khách hàng theo tháng...
      </div>
    ),
  },
);

const SharedTeamFilesPanel = dynamic(
  () => import('./SharedTeamFilesPanel').then((m) => m.SharedTeamFilesPanel),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-[14px] border border-slate-200 bg-white p-6 text-xs text-slate-500">
        Đang tải kho dữ liệu dùng chung...
      </div>
    ),
  },
);

type ReportsSectionKey =
  | 'overview'
  | 'reconcile'
  | 'sales_pipeline'
  | 'products'
  | 'shared_files'
  | 'composer';
type ReconcileTabKey = 'website' | 'channel' | 'campaign';
type SortDirection = 'asc' | 'desc';
type MetricKind = 'vnd' | 'count';

interface RatioMetricOption {
  key: string;
  label: string;
  kind: MetricKind;
}

const RECONCILE_TABS: Array<{ key: ReconcileTabKey; label: string }> = [
  { key: 'website', label: 'Website' },
  { key: 'channel', label: 'Kênh' },
  { key: 'campaign', label: 'Chiến dịch' },
];

const RATIO_METRICS_BY_TAB: Record<ReconcileTabKey, RatioMetricOption[]> = {
  website: [
    { key: 'adCost', label: 'Chi phí Ads', kind: 'vnd' },
    { key: 'leadCount', label: 'Tiếp nhận', kind: 'count' },
    { key: 'validCount', label: 'Hợp lệ', kind: 'count' },
    { key: 'adLeadCount', label: 'Lead từ Ads', kind: 'count' },
    { key: 'wonCount', label: 'Chốt', kind: 'count' },
  ],
  channel: [
    { key: 'leadCount', label: 'Tiếp nhận', kind: 'count' },
    { key: 'validCount', label: 'Hợp lệ', kind: 'count' },
    { key: 'quotedCount', label: 'Đã báo giá', kind: 'count' },
    { key: 'wonCount', label: 'Chốt', kind: 'count' },
  ],
  campaign: [
    { key: 'adCost', label: 'Chi phí', kind: 'vnd' },
    { key: 'clicks', label: 'Clicks', kind: 'count' },
    { key: 'impressions', label: 'Hiển thị', kind: 'count' },
    { key: 'receivedLeadCount', label: 'Lead tiếp nhận', kind: 'count' },
    { key: 'validAttributedAdLeadCount', label: 'Lead từ Ads', kind: 'count' },
    { key: 'wonLeadCount', label: 'Chốt', kind: 'count' },
  ],
};

const DEFAULT_RATIO_PAIR: Record<ReconcileTabKey, { num: string; den: string; asPercent: boolean }> = {
  website: { num: 'adCost', den: 'validCount', asPercent: false },
  channel: { num: 'wonCount', den: 'validCount', asPercent: true },
  campaign: { num: 'adCost', den: 'clicks', asPercent: false },
};

const VALID_SECTIONS: ReportsSectionKey[] = [
  'overview',
  'reconcile',
  'sales_pipeline',
  'products',
  'shared_files',
  'composer',
];

export function ReportsWorkspace() {
  const { user } = useSession();
  const [auditLineageMetric, setAuditLineageMetric] = useState<LineageMetricType | null>(null);
  const { scope, hydrated, updateScope } = useDashboardScope();
  const tabListId = useId();

  const canExport = Boolean(user && hasUserPermission(user, 'EXPORT_DATA'));
  const canCreateDesignDirect = Boolean(user && hasUserPermission(user, 'AI_DESIGN'));
  const canRequestDesignBrief = Boolean(
    user &&
      (hasUserPermission(user, 'AI_DESIGN') ||
        hasUserPermission(user, 'TRACKING_ADS_OPTIMIZE') ||
        hasUserPermission(user, 'AI_MARKETING_SEO')),
  );
  const canCreateSeoContent = Boolean(
    user &&
      (hasUserPermission(user, 'AI_MARKETING_SEO') ||
        hasUserPermission(user, 'AI_DESIGN')),
  );

  const [activeSection, setActiveSection] = useState<ReportsSectionKey>(() => {
    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      const s = qs.get('section') as ReportsSectionKey | null;
      if (s && VALID_SECTIONS.includes(s)) return s;
      if (qs.get('view') === 'doc_composer') return 'composer';
      const t = qs.get('tab');
      if (t === 'website' || t === 'channel' || t === 'campaign') return 'reconcile';
      const saved = loadRouteState<{ activeSection?: ReportsSectionKey }>('reports');
      if (saved?.activeSection && VALID_SECTIONS.includes(saved.activeSection)) {
        return saved.activeSection;
      }
    }
    return 'overview';
  });

  const [pendingPage, setPendingPage] = useState(
    () => loadRouteState<{ pendingPage?: number }>('reports')?.pendingPage || 1,
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [reconcileSearch, setReconcileSearch] = useState('');
  const quickCalc = useMktExcelSelection();

  const [activeTab, setActiveTab] = useState<ReconcileTabKey>(() => {
    if (typeof window !== 'undefined') {
      const t = new URLSearchParams(window.location.search).get('tab');
      if (t === 'website' || t === 'channel' || t === 'campaign') return t;
      const saved = loadRouteState<{ activeTab?: ReconcileTabKey }>('reports');
      if (saved?.activeTab === 'website' || saved?.activeTab === 'channel' || saved?.activeTab === 'campaign') return saved.activeTab;
    }
    return 'website';
  });
  const [sortCol, setSortCol] = useState<string>(
    () => loadRouteState<{ sortCol?: string }>('reports')?.sortCol || 'valid',
  );
  const [sortDir, setSortDir] = useState<SortDirection>(
    () => loadRouteState<{ sortDir?: SortDirection }>('reports')?.sortDir || 'desc',
  );
  const [salesSortCol, setSalesSortCol] = useState<string>('leadCount');
  const [salesSortDir, setSalesSortDir] = useState<SortDirection>('desc');

  const [showPrevPeriod, setShowPrevPeriod] = useState<boolean>(
    () => loadRouteState<{ showPrevPeriod?: boolean }>('reports')?.showPrevPeriod ?? true,
  );
  const [granularity, setGranularity] = useState<M04ReportGranularity>(
    () => loadRouteState<{ granularity?: M04ReportGranularity }>('reports')?.granularity || 'day',
  );
  const [importModalOpen, setImportModalOpen] = useState<boolean>(false);
  const [importBatchesCount, setImportBatchesCount] = useState<number>(0);
  const [rightCardMode, setRightCardMode] = useState<'channel' | 'pipeline'>('channel');
  const [composerTemplate, setComposerTemplate] = useState<
    'custom_builder' | 'monthly_lead' | 'executive_doc'
  >('custom_builder');

  // Công cụ chia nhanh chỉ số A ÷ B kiểu Excel trong Đối chiếu nguồn
  const [ratioCalcOpen, setRatioCalcOpen] = useState(false);
  const [ratioNumKey, setRatioNumKey] = useState<string>(() => DEFAULT_RATIO_PAIR.website.num);
  const [ratioDenKey, setRatioDenKey] = useState<string>(() => DEFAULT_RATIO_PAIR.website.den);
  const [ratioAsPercent, setRatioAsPercent] = useState<boolean>(() => DEFAULT_RATIO_PAIR.website.asPercent);

  // Modal tạo Brief thiết kế
  const [briefModalOpen, setBriefModalOpen] = useState(false);
  const [briefTitle, setBriefTitle] = useState('');
  const [briefObjective, setBriefObjective] = useState('');
  const [briefChannel, setBriefChannel] = useState('Google Ads Display / Facebook Banner');
  const [briefFormat, setBriefFormat] = useState('Banner 16:9 (1536×1024 px)');
  const [briefHeadline, setBriefHeadline] = useState('');
  const [briefCta, setBriefCta] = useState('Nhận báo giá ngay');
  const [briefSubmitting, setBriefSubmitting] = useState(false);
  const [briefResultMsg, setBriefResultMsg] = useState<string | null>(null);
  const [briefErrorMsg, setBriefErrorMsg] = useState<string | null>(null);

  const tabRefs = useRef<Record<ReconcileTabKey, HTMLButtonElement | null>>({
    website: null,
    channel: null,
    campaign: null,
  });
  const briefDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    if (!canExport && activeSection === 'composer') {
      setActiveSection('overview');
    }
  }, [canExport, activeSection]);

  useEffect(() => {
    const dialog = briefDialogRef.current;
    if (!dialog) return;
    if (briefModalOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [briefModalOpen]);

  useEffect(() => {
    const dialog = briefDialogRef.current;
    if (!dialog || typeof HTMLDialogElement === 'undefined') return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    };
    dialog.addEventListener('click', handleBackdropClick);
    return () => dialog.removeEventListener('click', handleBackdropClick);
  }, []);

  const queryUrl = useMemo(() => {
    const params = new URLSearchParams({
      view: 'spec',
      websiteId: scope.websiteId || 'all',
      preset: scope.preset || '7D',
      granularity,
      pendingPage: String(pendingPage),
      pageSize: '20',
    });
    if (scope.preset === 'CUSTOM' && scope.from && scope.to) {
      params.set('from', scope.from);
      params.set('to', scope.to);
    }
    return `/api/v1/reports?${params.toString()}`;
  }, [scope, pendingPage, granularity]);

  const activeQueryUrlRef = useRef<string>(queryUrl);
  activeQueryUrlRef.current = queryUrl;
  const reqSeqRef = useRef<number>(0);
  const prevScopeSigRef = useRef<string>(
    `${scope.websiteId}|${scope.preset}|${scope.from}|${scope.to}`,
  );
  const scrollRestoredRef = useRef<boolean>(false);

  const [dataState, setDataState] = useState<{
    path: string;
    data: M04ResultsReportDto;
  } | null>(() => {
    const cached = peekApiCacheEntry<M04ResultsReportDto>(queryUrl);
    return cached ? { path: queryUrl, data: cached.data } : null;
  });
  const data = dataState && dataState.path === queryUrl ? dataState.data : null;

  const [knownWebsites, setKnownWebsites] = useState<WebsiteConfigItemDto[]>(
    () => peekApiCacheEntry<M04ResultsReportDto>(queryUrl)?.data.coverage.availableWebsites || [],
  );

  const legacyQueryUrl = useMemo(() => {
    const params = new URLSearchParams({
      websiteId: scope.websiteId || 'all',
      preset: scope.preset || '7D',
    });
    if (scope.preset === 'CUSTOM' && scope.from && scope.to) {
      params.set('from', scope.from);
      params.set('to', scope.to);
    }
    return `/api/v1/reports?${params.toString()}`;
  }, [scope.websiteId, scope.preset, scope.from, scope.to]);

  const [legacyDataState, setLegacyDataState] = useState<{
    path: string;
    data: ReportsDashboardDto;
  } | null>(null);
  const legacyData =
    legacyDataState && legacyDataState.path === legacyQueryUrl ? legacyDataState.data : null;

  const [loading, setLoading] = useState<boolean>(
    () => !peekApiCacheEntry<M04ResultsReportDto>(queryUrl),
  );
  const [refreshing, setRefreshing] = useState(false);
  const [exportDocMenuOpen, setExportDocMenuOpen] = useState(false);
  const [checkedAtIso, setCheckedAtIso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const buildLeadsDrilldownHref = useCallback(
    (extra: Record<string, string | null | undefined>) => {
      const qs = new URLSearchParams();
      if (
        !Object.prototype.hasOwnProperty.call(extra, 'websiteId') &&
        scope.websiteId &&
        scope.websiteId !== 'all'
      ) {
        qs.set('websiteId', scope.websiteId);
      }
      if (scope.preset) qs.set('preset', scope.preset);
      if (scope.preset === 'CUSTOM' && scope.from && scope.to) {
        qs.set('from', scope.from);
        qs.set('to', scope.to);
      }
      for (const [k, v] of Object.entries(extra)) {
        if (v !== undefined && v !== null && v !== '') {
          qs.set(k, v);
        }
      }
      const s = qs.toString();
      return s ? `/leads?${s}` : '/leads';
    },
    [scope.websiteId, scope.preset, scope.from, scope.to],
  );

  useEffect(() => {
    const entry = peekApiCacheEntry<M04ResultsReportDto>(queryUrl);
    if (entry) {
      setDataState({ path: queryUrl, data: entry.data });
      if (entry.data.coverage.availableWebsites?.length) {
        setKnownWebsites(entry.data.coverage.availableWebsites);
      }
      setCheckedAtIso(new Date(entry.timestamp).toISOString());
      setLoading(false);
      setRefreshing(false);
    } else {
      setDataState(null);
      setLoading(true);
    }
  }, [queryUrl]);

  const loadReports = useCallback(
    async (opts?: { forceFresh?: boolean; silent?: boolean; signal?: AbortSignal } | boolean) => {
      const normalized =
        typeof opts === 'boolean' ? { forceFresh: opts } : opts || {};
      if (!hydrated) return;
      if (scope.preset === 'CUSTOM' && (!scope.from || !scope.to)) return;

      const requestPath = queryUrl;
      const seq = ++reqSeqRef.current;
      if (normalized.forceFresh && !normalized.silent) {
        setRefreshing(true);
      }
      if (!normalized.silent) setError(null);
      try {
        const res = await apiRequest<M04ResultsReportDto>(requestPath, {
          skipCache: Boolean(normalized.forceFresh || normalized.silent),
          signal: normalized.signal,
          onRevalidated: (fresh) => {
            if (activeQueryUrlRef.current !== requestPath) return;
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
          activeQueryUrlRef.current !== requestPath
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
          setError(err instanceof Error ? err.message : UI_VOCABULARY.fallbacks.loadError);
        }
      } finally {
        if (!normalized.signal?.aborted && seq === reqSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [hydrated, queryUrl, scope.preset, scope.from, scope.to],
  );

  useEffect(() => {
    if (!hydrated) return;
    if (scope.preset === 'CUSTOM' && (!scope.from || !scope.to)) return;

    const controller = new AbortController();
    const cached = peekApiCacheEntry<M04ResultsReportDto>(queryUrl);
    if (!cached || !cached.isFresh) {
      void loadReports({ forceFresh: false, silent: Boolean(cached), signal: controller.signal });
    }

    let syncTimer: number | null = null;
    const unsubscribe = subscribeDataSync(
      ['reports', 'leads', 'tracking', 'ads', 'seo_articles', 'seo_reports', 'design', 'websites', 'auth'],
      () => {
        if (syncTimer) window.clearTimeout(syncTimer);
        syncTimer = window.setTimeout(() => {
          void loadReports({ forceFresh: true, silent: true });
        }, 900);
      },
    );

    return () => {
      controller.abort();
      if (syncTimer) window.clearTimeout(syncTimer);
      unsubscribe();
    };
  }, [hydrated, queryUrl, scope.preset, scope.from, scope.to, loadReports]);

  useEffect(() => {
    const nextSig = `${scope.websiteId}|${scope.preset}|${scope.from}|${scope.to}`;
    if (prevScopeSigRef.current !== nextSig) {
      prevScopeSigRef.current = nextSig;
      setPendingPage(1);
    }
  }, [scope.websiteId, scope.preset, scope.from, scope.to]);

  useEffect(() => {
    saveRouteState('reports', {
      activeSection,
      activeTab,
      pendingPage,
      showPrevPeriod,
      sortCol,
      sortDir,
    });
  }, [activeSection, activeTab, pendingPage, showPrevPeriod, sortCol, sortDir]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const scroller = document.getElementById('main-workspace-content');
    if (!scroller) return;
    if (!scrollRestoredRef.current && data) {
      scrollRestoredRef.current = true;
      const saved = loadRouteState<{ scrollTop?: number }>('reports_scroll');
      if (saved?.scrollTop && saved.scrollTop > 0) {
        requestAnimationFrame(() => {
          scroller.scrollTop = saved.scrollTop ?? 0;
        });
      }
    }
    return () => {
      saveRouteState('reports_scroll', { scrollTop: scroller.scrollTop });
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

  useEffect(() => {
    if (activeSection !== 'composer') return;
    if (scope.preset === 'CUSTOM' && (!scope.from || !scope.to)) return;
    const reqUrl = legacyQueryUrl;
    const cached = peekApiCacheEntry<ReportsDashboardDto>(reqUrl);
    if (cached) {
      setLegacyDataState({ path: reqUrl, data: cached.data });
      if (cached.isFresh) return;
    } else {
      setLegacyDataState(null);
    }
    const controller = new AbortController();
    apiRequest<ReportsDashboardDto>(reqUrl, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) {
          setLegacyDataState({ path: reqUrl, data: res });
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [activeSection, legacyQueryUrl, scope.preset, scope.from, scope.to]);

  const handleSelectSection = (id: string) => {
    const next = VALID_SECTIONS.includes(id as ReportsSectionKey)
      ? (id as ReportsSectionKey)
      : 'overview';
    setActiveSection(next);
    if (typeof window !== 'undefined') {
      const u = new URL(window.location.href);
      u.searchParams.set('section', next);
      if (next !== 'composer') u.searchParams.delete('view');
      if (next !== 'reconcile') u.searchParams.delete('tab');
      window.history.replaceState(window.history.state, '', u.toString());
    }
  };

  const handleSelectReconcileTab = (tab: ReconcileTabKey) => {
    setActiveTab(tab);
    setSortCol('valid');
    setSortDir('desc');
    const defPair = DEFAULT_RATIO_PAIR[tab];
    setRatioNumKey(defPair.num);
    setRatioDenKey(defPair.den);
    setRatioAsPercent(defPair.asPercent);
  };

  const buildScopedExportParams = () => {
    const start = data?.scope.startDate || scope.from || '';
    const end = data?.scope.endDate || scope.to || '';
    const params = new URLSearchParams({
      websiteId: scope.websiteId || 'all',
      preset: start && end ? 'custom' : scope.preset || '30d',
      granularity,
    });
    if (start) params.set('fromDate', start);
    if (end) params.set('toDate', end);
    return params;
  };

  const handleExportExcel = () => {
    const params = buildScopedExportParams();
    params.set('format', 'xlsx');
    window.open(`/api/v1/reports/export?${params.toString()}`, '_blank');
  };

  const handleExportWord = () => {
    const params = buildScopedExportParams();
    window.open(`/api/v1/reports/docx?${params.toString()}`, '_blank');
  };

  const formatVnd = useCallback((val: number) => {
    return `${Math.round(val).toLocaleString('vi-VN')} ₫`;
  }, []);

  const adCostComp = useMemo(
    () =>
      formatSafePeriodComparison(
        data?.metrics.adCost ?? data?.metrics.attributedAdCost ?? null,
        data?.previousPeriod?.adCost ?? data?.metrics.previousAdCost ?? null,
      ),
    [data],
  );
  const receivedComp = useMemo(
    () =>
      formatSafePeriodComparison(
        data?.metrics.receivedLeadCount ?? data?.metrics.totalLeadCount ?? null,
        data?.previousPeriod?.receivedLeadCount ?? data?.metrics.previousReceivedLeadCount ?? null,
      ),
    [data],
  );
  const validComp = useMemo(
    () =>
      formatSafePeriodComparison(
        data?.metrics.validLeadCount ?? null,
        data?.previousPeriod?.validLeadCount ?? data?.metrics.previousValidLeadCount ?? null,
      ),
    [data],
  );
  const wonComp = useMemo(
    () =>
      formatSafePeriodComparison(
        data?.metrics.wonLeadCount ?? null,
        data?.previousPeriod?.wonLeadCount ?? data?.metrics.previousWonLeadCount ?? null,
      ),
    [data],
  );
  const cplComp = useMemo(
    () =>
      formatSafePeriodComparison(
        data?.metrics.costPerValidAdLead ?? null,
        data?.previousPeriod?.costPerValidAdLead ?? data?.metrics.previousCostPerValidAdLead ?? null,
      ),
    [data],
  );
  const winRateDeltaPt = useMemo(() => {
    const cur = data?.metrics.winRatePct;
    const prev = data?.previousPeriod?.winRatePct ?? data?.metrics.previousWinRatePct;
    if (cur === null || cur === undefined || prev === null || prev === undefined) {
      return 'Chưa đủ dữ liệu kỳ trước';
    }
    const diff = Number((cur - prev).toFixed(1));
    return `${diff >= 0 ? '+' : ''}${diff} điểm % so kỳ trước`;
  }, [data]);

  const handleSortClick = (col: string) => {
    if (sortCol === col) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortCol(col);
      setSortDir('desc');
    }
  };

  const handleSalesSortClick = (col: string) => {
    if (salesSortCol === col) {
      setSalesSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSalesSortCol(col);
      setSalesSortDir('desc');
    }
  };

  const renderSortIcon = (col: string, currentCol = sortCol, currentDir = sortDir) => {
    if (currentCol !== col) return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />;
    return currentDir === 'desc' ? (
      <ArrowDown className="w-3.5 h-3.5 text-[#1E3A8A]" />
    ) : (
      <ArrowUp className="w-3.5 h-3.5 text-[#1E3A8A]" />
    );
  };

  const getAriaSort = (
    col: string,
    currentCol = sortCol,
    currentDir = sortDir,
  ): 'ascending' | 'descending' | 'none' => {
    if (currentCol !== col) return 'none';
    return currentDir === 'asc' ? 'ascending' : 'descending';
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % RECONCILE_TABS.length;
    else if (e.key === 'ArrowLeft')
      nextIdx = (currentIdx - 1 + RECONCILE_TABS.length) % RECONCILE_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = RECONCILE_TABS.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      const target = RECONCILE_TABS[nextIdx];
      handleSelectReconcileTab(target.key);
      tabRefs.current[target.key]?.focus();
    }
  };

  const activeReconcileQuery = reconcileSearch.trim().toLowerCase() || searchTerm;

  const sortedWebsites = useMemo(() => {
    const list = (data?.tables.byWebsite || []).filter(
      (r) => !activeReconcileQuery || r.website.toLowerCase().includes(activeReconcileQuery),
    );
    const mult = sortDir === 'asc' ? 1 : -1;
    return list.toSorted((a, b) => {
      if (Boolean(a.isUnclassifiedWebsite) !== Boolean(b.isUnclassifiedWebsite)) {
        return a.isUnclassifiedWebsite ? 1 : -1;
      }
      if (sortCol === 'lead') return mult * (a.leadCount - b.leadCount);
      if (sortCol === 'adCost') return mult * ((a.adCost ?? -1) - (b.adCost ?? -1));
      if (sortCol === 'cpl') return mult * ((a.cpl ?? 9e12) - (b.cpl ?? 9e12));
      if (sortCol === 'won') return mult * (a.wonCount - b.wonCount);
      return mult * (a.validCount - b.validCount);
    });
  }, [data?.tables.byWebsite, activeReconcileQuery, sortCol, sortDir]);

  const sortedChannels = useMemo(() => {
    const list = (data?.tables.byChannel || []).filter(
      (r) => !activeReconcileQuery || r.channel.toLowerCase().includes(activeReconcileQuery),
    );
    const mult = sortDir === 'asc' ? 1 : -1;
    return list.toSorted((a, b) => {
      if (sortCol === 'lead') return mult * (a.leadCount - b.leadCount);
      if (sortCol === 'quoted') return mult * (a.quotedCount - b.quotedCount);
      if (sortCol === 'won') return mult * (a.wonCount - b.wonCount);
      return mult * (a.validCount - b.validCount);
    });
  }, [data?.tables.byChannel, activeReconcileQuery, sortCol, sortDir]);

  const sortedCampaigns = useMemo(() => {
    const list = (data?.tables.byCampaign || []).filter(
      (r) =>
        !activeReconcileQuery ||
        r.campaignName.toLowerCase().includes(activeReconcileQuery) ||
        (r.websiteDomain || '').toLowerCase().includes(activeReconcileQuery),
    );
    const mult = sortDir === 'asc' ? 1 : -1;
    return list.toSorted((a, b) => {
      if (sortCol === 'lead') return mult * (a.receivedLeadCount - b.receivedLeadCount);
      if (sortCol === 'adCost') return mult * ((a.adCost ?? -1) - (b.adCost ?? -1));
      if (sortCol === 'cpl')
        return mult * ((a.costPerValidAdLead ?? 9e12) - (b.costPerValidAdLead ?? 9e12));
      if (sortCol === 'won') return mult * (a.wonLeadCount - b.wonLeadCount);
      if (sortCol === 'clicks') return mult * (a.clicks - b.clicks);
      return mult * (a.validAttributedAdLeadCount - b.validAttributedAdLeadCount);
    });
  }, [data?.tables.byCampaign, activeReconcileQuery, sortCol, sortDir]);

  const sortedSales = useMemo(() => {
    const list = [...(data?.tables.bySales || [])];
    const mult = salesSortDir === 'asc' ? 1 : -1;
    return list.toSorted((a, b) => {
      if (Boolean(a.isReconciliationBucket) !== Boolean(b.isReconciliationBucket)) {
        return a.isReconciliationBucket ? 1 : -1;
      }
      if (salesSortCol === 'validCount') return mult * (a.validCount - b.validCount);
      if (salesSortCol === 'quotedCount') return mult * (a.quotedCount - b.quotedCount);
      if (salesSortCol === 'waitingCount') return mult * (a.waitingCount - b.waitingCount);
      if (salesSortCol === 'overdueCount') return mult * (a.overdueCount - b.overdueCount);
      if (salesSortCol === 'wonCount') return mult * (a.wonCount - b.wonCount);
      return mult * (a.leadCount - b.leadCount);
    });
  }, [data?.tables.bySales, salesSortCol, salesSortDir]);

  const channelChartRows = useMemo(() => {
    return (data?.tables.byChannel || []).toSorted((a, b) => b.validCount - a.validCount).slice(0, 6);
  }, [data?.tables.byChannel]);

  const maxChannelValid = useMemo(() => {
    return Math.max(1, ...channelChartRows.map((c) => c.validCount));
  }, [channelChartRows]);

  const classifiedProductRows = useMemo(() => {
    return (data?.tables.byProduct || []).filter((p) => !p.isUnclassifiedProduct);
  }, [data?.tables.byProduct]);

  const maxProductLead = useMemo(() => {
    return Math.max(1, ...classifiedProductRows.map((p) => p.leadCount));
  }, [classifiedProductRows]);

  // Helper tính cột A ÷ B
  const ratioOptions = RATIO_METRICS_BY_TAB[activeTab];
  const selectedNumOpt = ratioOptions.find((o) => o.key === ratioNumKey) || ratioOptions[0];
  const selectedDenOpt = ratioOptions.find((o) => o.key === ratioDenKey) || ratioOptions[1] || ratioOptions[0];

  const computeRowRatioLabel = useCallback(
    (rowRecord: Record<string, unknown>) => {
      const numRaw = rowRecord[selectedNumOpt.key];
      const denRaw = rowRecord[selectedDenOpt.key];
      if (numRaw === null || numRaw === undefined || denRaw === null || denRaw === undefined) {
        return '—';
      }
      const num = Number(numRaw);
      const den = Number(denRaw);
      if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return '—';
      const val = num / den;
      if (ratioAsPercent) {
        return `${(val * 100).toFixed(1)}%`;
      }
      if (selectedNumOpt.kind === 'vnd' && selectedDenOpt.kind === 'count') {
        return `${Math.round(val).toLocaleString('vi-VN')} ₫`;
      }
      return Math.abs(val) >= 100
        ? Math.round(val).toLocaleString('vi-VN')
        : val.toFixed(2);
    },
    [selectedNumOpt, selectedDenOpt, ratioAsPercent],
  );

  const designHrefFromScope = useMemo(() => {
    const qs = new URLSearchParams({
      fromBrief: '1',
      taskCode: 'banner_generate',
      sourceModule: 'reports',
      websiteId: scope.websiteId || 'all',
    });
    if (data?.scope.domain) qs.set('websiteDomain', data.scope.domain);
    if (data?.scope.startDate) qs.set('dateFrom', data.scope.startDate);
    if (data?.scope.endDate) qs.set('dateTo', data.scope.endDate);
    return `/design?${qs.toString()}`;
  }, [scope.websiteId, data?.scope.domain, data?.scope.startDate, data?.scope.endDate]);

  const openBriefModal = () => {
    setBriefTitle(
      `Banner ${data?.scope.websiteLabel || 'Toàn Trung'} (${data?.scope.startDate || ''} → ${data?.scope.endDate || ''})`,
    );
    setBriefObjective(
      data?.marketingInsights?.summaryFindings[0]?.evidenceText ||
        `Tối ưu truyền thông cho phạm vi ${data?.scope.websiteLabel || 'hệ thống'}.`,
    );
    setBriefHeadline('Màn hình LED Toàn Trung · Bảo hành 36 tháng');
    setBriefResultMsg(null);
    setBriefErrorMsg(null);
    setBriefModalOpen(true);
  };

  const handleSubmitMarketingBrief = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!briefTitle.trim()) return;
    setBriefSubmitting(true);
    setBriefErrorMsg(null);
    setBriefResultMsg(null);
    try {
      const matchedWebsite = (data?.coverage.availableWebsites || []).find(
        (w) => w.websiteId === scope.websiteId || w.domain === data?.scope.domain,
      );
      const res = await apiRequest<{ ok: boolean; projectId: number; message: string }>(
        '/api/v1/design',
        {
          method: 'POST',
          csrfToken: user?.csrfToken,
          body: {
            action: 'submit_marketing_brief',
            projectName: briefTitle.trim(),
            taskCode: 'banner_generate',
            designType: 'banner',
            sourceModule: 'reports',
            designBrief: {
              objective: briefObjective.trim() || undefined,
              websiteId:
                scope.websiteId !== 'all' ? scope.websiteId : matchedWebsite?.websiteId || null,
              websiteDomain: data?.scope.domain || matchedWebsite?.domain || null,
              targetChannel: briefChannel.trim() || undefined,
              outputFormat: briefFormat.trim() || undefined,
              outputWidthPx: 1536,
              outputHeightPx: 1024,
              headlineText: briefHeadline.trim() || undefined,
              ctaText: briefCta.trim() || undefined,
              baselineSnapshot: data
                ? {
                    capturedAt: new Date().toISOString(),
                    sourceModule: 'reports',
                    scopeLabel: `${data.scope.websiteLabel} (${data.scope.startDate} → ${data.scope.endDate})`,
                    dateFrom: data.scope.startDate,
                    dateTo: data.scope.endDate,
                    websiteId: data.scope.websiteId,
                    websiteDomain: data.scope.domain,
                    metrics: {
                      adCost: data.metrics.adCost ?? data.metrics.attributedAdCost ?? null,
                      receivedLeadCount:
                        data.metrics.receivedLeadCount ?? data.metrics.totalLeadCount,
                      validLeadCount: data.metrics.validLeadCount,
                      costPerValidAdLead: data.metrics.costPerValidAdLead,
                      wonLeadCount: data.metrics.wonLeadCount,
                      winRatePct: data.metrics.winRatePct,
                    },
                  }
                : null,
            },
          },
        },
      );
      setBriefResultMsg(res.message || `Đã tạo yêu cầu thiết kế #${res.projectId}.`);
    } catch (err) {
      setBriefErrorMsg(err instanceof Error ? err.message : 'Không thể gửi yêu cầu thiết kế.');
    } finally {
      setBriefSubmitting(false);
    }
  };

  const totalPendingPages = useMemo(() => {
    if (!data) return 1;
    return Math.max(
      1,
      Math.ceil(data.tables.pendingActionLeads.totalRows / data.tables.pendingActionLeads.pageSize),
    );
  }, [data]);

  const activeAdCost = data?.metrics.adCost ?? data?.metrics.attributedAdCost ?? null;
  const activeReceivedCount =
    data?.metrics.receivedLeadCount ?? data?.metrics.totalLeadCount ?? 0;
  const activeValidAdLeadCount =
    data?.metrics.validAttributedAdLeadCount ?? data?.metrics.validAdLeadCount ?? 0;
  const blendedCpl =
    data && data.metrics.costPerValidAdLead === null && activeAdCost !== null && activeAdCost > 0 && data.metrics.validLeadCount > 0
      ? Math.round(activeAdCost / data.metrics.validLeadCount)
      : null;
  const trackingAdsHref = `/tracking?section=ads_campaigns&websiteId=${encodeURIComponent(scope.websiteId || 'all')}`;

  const totalProductCatalogCount = useMemo(() => {
    const rows = data?.tables.byProductCatalog || [];
    return rows.filter((r) => !r.isUnclassifiedProduct).length;
  }, [data]);

  const navTopItems: VerticalNavItem[] = useMemo(() => [], []);

  const navGroups: VerticalNavGroup[] = useMemo(() => {
    const analyticsGroup: VerticalNavGroup = {
      id: 'analytics',
      label: 'Phân tích hiệu quả',
      defaultOpen: true,
      items: [
        {
          id: 'overview',
          label: 'Chỉ số & Xu hướng',
          icon: LayoutDashboard,
        },
        {
          id: 'reconcile',
          label: 'Đối chiếu nguồn',
          icon: Globe,
        },
        {
          id: 'sales_pipeline',
          label: 'Kinh doanh & Báo giá',
          icon: Users,
          badge: data && data.metrics.overdueQuoteCount > 0 ? data.metrics.overdueQuoteCount : null,
          badgeTone: 'warning',
        },
        {
          id: 'products',
          label:
            totalProductCatalogCount > 0
              ? `${totalProductCatalogCount} Mặt hàng Toàn Trung`
              : 'Mặt hàng Toàn Trung',
          icon: Package,
          badge: classifiedProductRows.length > 0 ? classifiedProductRows.length : null,
        },
      ],
    };

    const docItems: VerticalNavItem[] = [
      {
        id: 'shared_files',
        label: 'Kho dữ liệu chung',
        icon: FolderOpen,
      },
      ...(canExport
        ? [
            {
              id: 'composer',
              label: 'Soạn & Phát hành',
              icon: PenLine,
            },
          ]
        : []),
    ];

    return [
      analyticsGroup,
      {
        id: 'documents',
        label: 'Văn bản & Kho chung',
        defaultOpen: true,
        items: docItems,
      },
    ];
  }, [data, classifiedProductRows.length, canExport]);

  const handleQuickFilterWebsite = (siteDomain: string) => {
    const match = (data?.coverage.availableWebsites || knownWebsites).find(
      (w) => w.domain.toLowerCase() === siteDomain.toLowerCase(),
    );
    if (match) {
      updateScope({ websiteId: match.websiteId });
    }
  };

  return (
    <div className="space-y-3 pb-3">
      <WebsiteDashboardHeader
        title="Báo cáo"
        scope={scope}
        availableWebsites={data?.coverage.availableWebsites || knownWebsites}
        websiteSelectorStyle="dropdown"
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
          error || data?.freshness.state === 'ERROR'
            ? 'error'
            : refreshing || loading
              ? 'updating'
              : 'ok'
        }
        onChangeScope={updateScope}
        showCompareToggle={activeSection !== 'composer'}
        compareEnabled={showPrevPeriod}
        onToggleCompare={setShowPrevPeriod}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void loadReports(true)}
              className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{UI_VOCABULARY.actions.refresh}</span>
            </button>
            {canExport && (
              <>
                <ExcelGoogleSheetMenuButton
                  items={[
                    {
                      id: 'import-report-excel',
                      label: 'Nhập Excel / Google Sheet (.xlsx / .csv)',
                      kind: 'import',
                      badge: importBatchesCount > 0 ? importBatchesCount : undefined,
                      onClick: () => setImportModalOpen(true),
                    },
                    {
                      id: 'export-report-excel',
                      label: `${UI_VOCABULARY.actions.exportExcel} (.xlsx)`,
                      kind: 'export_xlsx',
                      onClick: handleExportExcel,
                    },
                  ]}
                />
                <div className="relative">
                  <button
                    type="button"
                    aria-expanded={exportDocMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => setExportDocMenuOpen((v) => !v)}
                    className="h-8 px-3 rounded-[10px] bg-[#0F275C] hover:bg-[#1E3A8A] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition shadow-2xs whitespace-nowrap"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Xuất Word / PDF</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 opacity-80 transition-transform ${
                        exportDocMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {exportDocMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-30"
                        onClick={() => setExportDocMenuOpen(false)}
                      />
                      <div
                        role="menu"
                        className="absolute right-0 top-full mt-2 z-40 w-72 sm:w-80 rounded-2xl border border-slate-200/90 bg-white shadow-xl shadow-slate-900/10 overflow-hidden text-xs"
                      >
                        <div className="bg-slate-50/90 border-b border-slate-100 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center justify-between">
                          <span>Xuất báo cáo văn bản</span>
                          <span className="text-[10px] font-semibold normal-case text-slate-400">
                            2 định dạng
                          </span>
                        </div>
                        <div className="p-1.5 space-y-0.5">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setExportDocMenuOpen(false);
                              handleExportWord();
                            }}
                            className="w-full px-2.5 py-2 rounded-xl text-left hover:bg-blue-50/80 flex items-center gap-3 transition-colors"
                          >
                            <span className="w-8 h-8 rounded-lg border border-blue-100 bg-blue-50 grid place-items-center shrink-0">
                              <FileText className="w-4 h-4 text-[#1E3A8A]" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[13px] font-semibold text-slate-800 truncate leading-tight">
                                Xuất file Word
                              </span>
                              <span className="block text-[11px] text-slate-500 truncate mt-0.5">
                                Tải tài liệu chỉnh sửa được trên MS Word
                              </span>
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md border border-blue-200/80 bg-blue-50 text-[#1E3A8A] text-[10px] font-bold tracking-wide leading-none shrink-0">
                              DOCX
                            </span>
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setExportDocMenuOpen(false);
                              window.print();
                            }}
                            className="w-full px-2.5 py-2 rounded-xl text-left hover:bg-indigo-50/80 flex items-center gap-3 transition-colors"
                          >
                            <span className="w-8 h-8 rounded-lg border border-indigo-100 bg-indigo-50 grid place-items-center shrink-0">
                              <Download className="w-4 h-4 text-indigo-700" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[13px] font-semibold text-slate-800 truncate leading-tight">
                                In / Lưu PDF báo cáo
                              </span>
                              <span className="block text-[11px] text-slate-500 truncate mt-0.5">
                                Xem trước trang in chuẩn A4 hoặc lưu PDF
                              </span>
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md border border-indigo-200/80 bg-indigo-50 text-indigo-700 text-[10px] font-bold tracking-wide leading-none shrink-0">
                              PDF
                            </span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        }
      />

      {error && (
        <div className="rounded-[12px] border border-red-200 bg-red-50 p-3 text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-4 items-start">
        <VerticalSectionNav
          ariaLabel="Phân mục báo cáo"
          activeId={activeSection}
          onSelect={handleSelectSection}
          topItems={navTopItems}
          groups={navGroups}
        />

        <div className="flex-1 min-w-0 w-full space-y-4">
          {activeSection === 'shared_files' ? (
            <SharedTeamFilesPanel />
          ) : activeSection === 'composer' && canExport ? (
            <div className="space-y-4">
              {/* Chọn dạng báo cáo trong mục Soạn & Phát hành */}
              <div className="rounded-[12px] bg-white border border-slate-200/90 p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Soạn &amp; Phát hành Báo cáo
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Chọn mẫu báo cáo phù hợp để xuất Excel / Word / PDF nộp Ban Giám Đốc
                  </p>
                </div>
                <div
                  role="tablist"
                  aria-label="Chọn dạng báo cáo"
                  className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 border border-slate-200/80 gap-1 text-xs"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={composerTemplate === 'custom_builder'}
                    onClick={() => setComposerTemplate('custom_builder')}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                      composerTemplate === 'custom_builder'
                        ? 'bg-[#0F275C] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                    }`}
                  >
                    Tạo báo cáo từ dữ liệu kết nối (GA4 · Ads · SEO · CRM)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={composerTemplate === 'monthly_lead'}
                    onClick={() => setComposerTemplate('monthly_lead')}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                      composerTemplate === 'monthly_lead'
                        ? 'bg-[#0F275C] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                    }`}
                  >
                    Báo cáo Tổng hợp Khách hàng theo Tháng (Mẫu 1)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={composerTemplate === 'executive_doc'}
                    onClick={() => setComposerTemplate('executive_doc')}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                      composerTemplate === 'executive_doc'
                        ? 'bg-[#0F275C] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                    }`}
                  >
                    Soạn thảo Word thủ công
                  </button>
                </div>
              </div>

              {composerTemplate === 'monthly_lead' ? (
                <div className="rounded-[14px] border border-slate-200 bg-white overflow-hidden shadow-2xs">
                  <MonthlyLeadExecutiveReport websiteId={scope.websiteId} />
                </div>
              ) : composerTemplate === 'custom_builder' ? (
                data ? (
                  <CustomBossReportBuilder data={data} scope={scope} user={user} />
                ) : (
                  <div className="rounded-[14px] border border-slate-200 bg-white p-6 text-xs text-slate-500">
                    Đang tải dữ liệu báo cáo...
                  </div>
                )
              ) : legacyData ? (
                <ReportDocComposer
                  user={user}
                  data={legacyData}
                  scope={{
                    websiteId: scope.websiteId || 'all',
                    preset: scope.preset || '7D',
                    from: scope.from,
                    to: scope.to,
                  }}
                  m04Data={data}
                />
              ) : (
                <div className="rounded-[14px] border border-slate-200 bg-white p-6 text-xs text-slate-500">
                  Đang tải trình soạn thảo...
                </div>
              )}
            </div>
          ) : loading && !data ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 rounded-[14px] border border-slate-200 bg-white animate-pulse"
                />
              ))}
            </div>
          ) : data ? (
            <>
              {/* ======================= PHÂN MỤC 1: TỔNG QUAN ======================= */}
              {activeSection === 'overview' && (
                <>
                  {((activeReceivedCount > 0 && activeReceivedCount < 30) ||
                    (data.dataQuality?.missingWebsiteCount ?? 0) > 0 ||
                    (data.dataQuality?.missingProductCount ?? 0) > 0) && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/75 px-3.5 py-2.5 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        {activeReceivedCount > 0 && activeReceivedCount < 30 && (
                          <span>
                            Mẫu dữ liệu nhỏ ({activeReceivedCount} Lead), tỷ lệ mang tính tham khảo.
                          </span>
                        )}
                        {((data.dataQuality?.missingProductCount ?? 0) > 0 ||
                          (data.dataQuality?.missingWebsiteCount ?? 0) > 0) && (
                          <span>
                            Dữ liệu cần bổ sung:{' '}
                            <strong>{data.dataQuality?.missingProductCount ?? 0}</strong> chưa gắn sản
                            phẩm · <strong>{data.dataQuality?.missingWebsiteCount ?? 0}</strong> chưa
                            rõ website.
                          </span>
                        )}
                      </div>
                      {((data.dataQuality?.missingProductCount ?? 0) > 0 ||
                        (data.dataQuality?.missingWebsiteCount ?? 0) > 0) && (
                        <Link
                          href={buildLeadsDrilldownHref({})}
                          className="font-semibold text-amber-900 hover:underline shrink-0"
                        >
                          Rà soát trên Lead →
                        </Link>
                      )}
                    </div>
                  )}

                  <FunnelAnomalyGuardStrip />

                  <div className="flex items-center justify-end">
                    <select
                      aria-label="Đối chứng danh sách hồ sơ gốc KPI"
                      value=""
                      onChange={(e) => {
                        const v = e.target.value as LineageMetricType | '';
                        if (v) setAuditLineageMetric(v);
                      }}
                      className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:border-slate-300 text-[11px] font-semibold text-slate-600 cursor-pointer focus:outline-none focus:border-[#1E3A8A]"
                    >
                      <option value="">Đối chứng hồ sơ gốc KPI...</option>
                      <option value="received_leads">Lead tiếp nhận (L1)</option>
                      <option value="valid_leads">Lead hợp lệ (L2)</option>
                      <option value="ad_attributed_leads">Lead Ads (CPL)</option>
                      <option value="won_leads">Đơn đã chốt</option>
                      <option value="spam_leads">Spam loại trừ</option>
                    </select>
                  </div>

                  {/* 6 KPI (3 × 2) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    <Link
                      href={trackingAdsHref}
                      className="group rounded-[14px] border border-slate-200 bg-white p-4 shadow-xs hover:border-blue-300 transition block"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                        <span>Chi phí quảng cáo</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-700" />
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-[#0F172A] tabular-nums">
                        {activeAdCost !== null ? formatVnd(activeAdCost) : 'Chưa tách riêng'}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 truncate">
                        {showPrevPeriod
                          ? adCostComp.label
                          : data.metrics.adReconciliationNote || 'Chi phí Ads cùng phạm vi'}
                      </div>
                    </Link>

                    <Link
                      href={buildLeadsDrilldownHref({})}
                      className="group rounded-[14px] border border-slate-200 bg-white p-4 shadow-xs hover:border-blue-300 transition block"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                        <span>Lead tiếp nhận</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-700" />
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-[#0F172A] tabular-nums">
                        <AnimatedMetricNumber value={activeReceivedCount} />
                      </div>
                      <div className="mt-1 text-xs text-slate-500 tabular-nums">
                        {showPrevPeriod
                          ? receivedComp.label
                          : `${data.scope.startDate} → ${data.scope.endDate}`}
                      </div>
                    </Link>

                    <Link
                      href={buildLeadsDrilldownHref({ quality: 'L2' })}
                      className="group rounded-[14px] border border-slate-200 bg-white p-4 shadow-xs hover:border-blue-300 transition block"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                        <span>Lead hợp lệ</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-700" />
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-indigo-700 tabular-nums">
                        <AnimatedMetricNumber value={data.metrics.validLeadCount} />
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {showPrevPeriod
                          ? validComp.label
                          : `${data.metrics.l3Count} Lead chất lượng`}
                      </div>
                    </Link>

                    <Link
                      href={trackingAdsHref}
                      className="group rounded-[14px] border border-slate-200 bg-white p-4 shadow-xs hover:border-blue-300 transition block"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                        <span>{blendedCpl !== null ? 'CPL tạm tính (Ads / Tổng Lead)' : 'CPL quảng cáo hợp lệ'}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-700" />
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-blue-700 tabular-nums">
                        {data.metrics.costPerValidAdLead !== null
                          ? formatVnd(data.metrics.costPerValidAdLead)
                          : blendedCpl !== null
                            ? formatVnd(blendedCpl)
                            : 'Chưa đủ dữ liệu'}
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {showPrevPeriod && data.metrics.costPerValidAdLead !== null
                          ? `${cplComp.label} · ${activeValidAdLeadCount} Lead Ads`
                          : blendedCpl !== null
                            ? `Trên ${data.metrics.validLeadCount} Lead hợp lệ · ${activeValidAdLeadCount} Lead gắn UTM/Ads`
                            : `Trên ${activeValidAdLeadCount} Lead từ quảng cáo`}
                      </div>
                    </Link>

                    <Link
                      href={buildLeadsDrilldownHref({ status: 'won' })}
                      className="group rounded-[14px] border border-slate-200 bg-white p-4 shadow-xs hover:border-emerald-300 transition block"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                        <span>Chốt thành công</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-700" />
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
                        <AnimatedMetricNumber value={data.metrics.wonLeadCount} />
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {showPrevPeriod
                          ? wonComp.label
                          : `${data.metrics.waitingQuoteCount} đang chờ phản hồi báo giá`}
                      </div>
                    </Link>

                    <Link
                      href={buildLeadsDrilldownHref({ status: 'won' })}
                      className="group rounded-[14px] border border-slate-200 bg-white p-4 shadow-xs hover:border-emerald-300 transition block"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                        <span>Tỷ lệ chốt</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-700" />
                      </div>
                      <div className="mt-1.5 text-2xl font-bold text-[#0F172A] tabular-nums">
                        {data.metrics.winRatePct !== null ? `${data.metrics.winRatePct}%` : '—'}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 tabular-nums">
                        {showPrevPeriod
                          ? winRateDeltaPt
                          : `${data.metrics.winRateNumerator}/${data.metrics.winRateDenominator} Lead hợp lệ`}
                      </div>
                    </Link>
                  </div>

                  {/* Hàng biểu đồ: 8/12 SVG xu hướng + 4/12 Kênh / Pipeline */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-8">
                      <ReportsPerformanceChart
                        series={data.timeSeries || []}
                        previousSeries={data.previousTimeSeries || []}
                        compareEnabled={showPrevPeriod}
                        startDate={data.scope.startDate}
                        endDate={data.scope.endDate}
                        loading={loading}
                      />
                    </div>

                    <ReportsChannelPipelineCard
                      rightCardMode={rightCardMode}
                      setRightCardMode={setRightCardMode}
                      channelChartRows={channelChartRows}
                      maxChannelValid={maxChannelValid}
                      data={data}
                    />
                  </div>

                  {data.periodBreakdown && (
                    <PeriodBreakdownTable periodBreakdown={data.periodBreakdown} />
                  )}

                  <ReportsInsightsAndMethodology
                    data={data}
                    canCreateSeoContent={canCreateSeoContent}
                    canRequestDesignBrief={canRequestDesignBrief}
                    canCreateDesignDirect={canCreateDesignDirect}
                    designHrefFromScope={designHrefFromScope}
                    openBriefModal={openBriefModal}
                  />
                </>
              )}

              {/* ======================= PHÂN MỤC 2: ĐỐI CHIẾU NGUỒN ======================= */}
              {activeSection === 'reconcile' && (
                <ReportsReconcileSection
                  data={data}
                  reconcileSearch={reconcileSearch}
                  setReconcileSearch={setReconcileSearch}
                  ratioCalcOpen={ratioCalcOpen}
                  setRatioCalcOpen={setRatioCalcOpen}
                  tabListId={tabListId}
                  activeTab={activeTab}
                  tabRefs={tabRefs}
                  handleSelectReconcileTab={handleSelectReconcileTab}
                  handleTabKeyDown={handleTabKeyDown}
                  selectedNumOpt={selectedNumOpt}
                  selectedDenOpt={selectedDenOpt}
                  setRatioNumKey={setRatioNumKey}
                  setRatioDenKey={setRatioDenKey}
                  ratioOptions={ratioOptions}
                  ratioAsPercent={ratioAsPercent}
                  setRatioAsPercent={setRatioAsPercent}
                  getAriaSort={getAriaSort}
                  handleSortClick={handleSortClick}
                  renderSortIcon={renderSortIcon}
                  sortedWebsites={sortedWebsites}
                  sortedChannels={sortedChannels}
                  sortedCampaigns={sortedCampaigns}
                  handleQuickFilterWebsite={handleQuickFilterWebsite}
                  formatVnd={formatVnd}
                  computeRowRatioLabel={computeRowRatioLabel}
                />
              )}

              {/* ======================= PHÂN MỤC 3: KINH DOANH & BÁO GIÁ ======================= */}
              {activeSection === 'sales_pipeline' && (
                <ReportsSalesPipelineSection
                  data={data}
                  sortedSales={sortedSales}
                  salesSortCol={salesSortCol}
                  salesSortDir={salesSortDir}
                  getAriaSort={getAriaSort}
                  handleSalesSortClick={handleSalesSortClick}
                  renderSortIcon={renderSortIcon}
                  buildLeadsDrilldownHref={buildLeadsDrilldownHref}
                  pendingPage={pendingPage}
                  totalPendingPages={totalPendingPages}
                  onPrevPendingPage={() => setPendingPage((p) => Math.max(1, p - 1))}
                  onNextPendingPage={() =>
                    setPendingPage((p) => Math.min(totalPendingPages, p + 1))
                  }
                />
              )}

              {/* ======================= PHÂN MỤC 4: NHU CẦU 25 MẶT HÀNG TOÀN TRUNG ======================= */}
              {activeSection === 'products' && (
                <ProductCatalogBreakdownPanel
                  catalogRows={
                    data.tables.byProductCatalog && data.tables.byProductCatalog.length > 0
                      ? data.tables.byProductCatalog
                      : data.tables.byProduct.map((p) => ({
                          productId: p.productId,
                          productCode: p.productCode || (p.isUnclassifiedProduct ? 'CHUA_GAN_MA' : `SP_${p.productId}`),
                          productName: p.productName,
                          categoryGroup: p.categoryGroup || (p.isUnclassifiedProduct ? 'unclassified' : 'other'),
                          categoryLabel: p.categoryLabel || (p.isUnclassifiedProduct ? 'Chưa gắn mã sản phẩm' : 'Khác'),
                          unit: p.unit || 'bộ',
                          isUnclassifiedProduct: Boolean(p.isUnclassifiedProduct),
                          leadCount: p.leadCount,
                          validCount: p.validCount,
                          newLeadCount: p.newLeadCount ?? 0,
                          quotingCount: p.quotingCount ?? 0,
                          quotedCount: p.quotedCount,
                          quoteSentCount: p.quoteSentCount ?? 0,
                          overdueCount: p.overdueCount ?? 0,
                          wonCount: p.wonCount,
                          lostCount: p.lostCount ?? 0,
                          winRatePct:
                            p.winRatePct ??
                            (p.validCount > 0 ? Number(((p.wonCount / p.validCount) * 100).toFixed(1)) : null),
                          shareOfClassifiedPct: p.shareOfClassifiedPct ?? null,
                          requestedDimensions: p.requestedDimensions ?? [],
                        }))
                  }
                  categorySummaries={data.tables.productCategorySummaries || []}
                  ledPitchBreakdown={data.tables.ledPitchBreakdown || []}
                  unclassifiedHints={data.tables.unclassifiedProductHints || []}
                  multiProductNote={data.charts.multiProductNote}
                  leadsDrilldownHref={buildLeadsDrilldownHref({})}
                />
              )}
            </>
          ) : null}
        </div>
      </div>

      {/* Modal gửi Brief thiết kế */}
      <ReportDesignBriefModal
        dialogRef={briefDialogRef}
        websiteLabel={data?.scope.websiteLabel}
        startDate={data?.scope.startDate}
        endDate={data?.scope.endDate}
        briefTitle={briefTitle}
        onChangeBriefTitle={setBriefTitle}
        briefObjective={briefObjective}
        onChangeBriefObjective={setBriefObjective}
        briefChannel={briefChannel}
        onChangeBriefChannel={setBriefChannel}
        briefFormat={briefFormat}
        onChangeBriefFormat={setBriefFormat}
        briefHeadline={briefHeadline}
        onChangeBriefHeadline={setBriefHeadline}
        briefCta={briefCta}
        onChangeBriefCta={setBriefCta}
        briefErrorMsg={briefErrorMsg}
        briefResultMsg={briefResultMsg}
        briefSubmitting={briefSubmitting}
        onSubmit={handleSubmitMarketingBrief}
        onClose={() => setBriefModalOpen(false)}
      />

      {auditLineageMetric && (
        <KpiAuditLineageDrawer
          open={Boolean(auditLineageMetric)}
          onClose={() => setAuditLineageMetric(null)}
          metric={auditLineageMetric}
          websiteId={scope.websiteId || 'all'}
          fromDate={data?.scope.startDate}
          toDate={data?.scope.endDate}
        />
      )}

      {canExport && importModalOpen && (
        <ReportExcelImportModal
          open={importModalOpen}
          onClose={() => setImportModalOpen(false)}
          csrfToken={user?.csrfToken}
          websiteId={scope.websiteId || 'all'}
          preset={scope.preset || '30D'}
          fromDate={data?.scope.startDate || scope.from}
          toDate={data?.scope.endDate || scope.to}
          granularity={granularity}
          onBatchesChanged={setImportBatchesCount}
        />
      )}
    </div>
  );
}


