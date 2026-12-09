'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  KeyRound,
  RefreshCw,
  Search,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type {
  M03GscQueryPageDiffRowDto,
  M03WpAuditOverviewDto,
  M03WpAuditRowDto,
  M03WpSiteConfigDto,
} from '@toantrung/contracts';
import { apiRequest, peekApiCacheEntry } from '@/core/http/client';
import { MktSpreadsheetCalcBar, useMktExcelSelection } from '@/components/common/MktSpreadsheetCalcBar';
import {
  ActiveColumnFiltersBar,
  ColumnFilterHeader,
  useTableColumnFilters,
} from '@/components/common/TableColumnFilter';

interface WpSiteAuditSectionProps {
  scope: {
    websiteId: string;
    preset: string;
    from: string;
    to: string;
  };
  csrfToken?: string;
  canEdit: boolean;
  openSheetImportSignal?: number;
  onCreatedContentPlan?: () => void;
}

type AuditIssueFilter =
  | 'ALL'
  | 'MISSING_META'
  | 'LONG_META'
  | 'LONG_TITLE'
  | 'MISSING_FOCUS_KW'
  | 'HAS_GSC_TRAFFIC'
  | 'HEALTHY';

type SheetTabId = 'master' | 'sas';
type SasDiffFilter = 'ALL' | 'GAINED_CLICKS' | 'LOST_CLICKS' | 'RANK_UP' | 'RANK_DOWN';

const PAGE_SIZE = 50;

export function WpSiteAuditSection({
  scope,
  csrfToken,
  canEdit,
  openSheetImportSignal = 0,
  onCreatedContentPlan,
}: WpSiteAuditSectionProps) {
  const [data, setData] = useState<M03WpAuditOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncingDomain, setSyncingDomain] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [crawlProgress, setCrawlProgress] = useState<{
    domain: string;
    processed: number;
    total: number;
    percent: number;
    message: string;
  } | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Filters & Sheet Tabs (Website đi theo bộ lọc web chung phía trên)
  const [activeSheetTab, setActiveSheetTab] = useState<SheetTabId>('master');
  const [query, setQuery] = useState('');
  const [postTypeFilter, setPostTypeFilter] = useState<string>('ALL');
  const [issueFilter, setIssueFilter] = useState<AuditIssueFilter>('ALL');
  const [sasDiffFilter, setSasDiffFilter] = useState<SasDiffFilter>('ALL');
  const [page, setPage] = useState(1);
  const [sasPage, setSasPage] = useState(1);
  const siteFilter = scope.websiteId && scope.websiteId !== 'all' ? scope.websiteId : 'ALL';

  // Google Sheet 17-col inline import bar
  const [showSheetBar, setShowSheetBar] = useState(false);
  const [sheetUrlInput, setSheetUrlInput] = useState('');
  const [syncingSheet, setSyncingSheet] = useState(false);

  // Config & Snippets modal
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [setupTab, setSetupTab] = useState<'config' | 'php' | 'apps_script'>('config');
  const [draftConfigs, setDraftConfigs] = useState<
    Record<string, { endpointUrl: string; secretToken: string; gsheetUrl: string }>
  >({});
  const [savingDomain, setSavingDomain] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pushingUrl, setPushingUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!showSetupModal) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setShowSetupModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showSetupModal]);

  const calc = useMktExcelSelection();

  const fetchOverview = useCallback(async () => {
    const qs = new URLSearchParams({
      websiteId: 'all',
      preset: scope.preset || '7D',
    });
    if (scope.preset === 'CUSTOM' && scope.from && scope.to) {
      qs.set('from', scope.from);
      qs.set('to', scope.to);
    }
    const url = `/api/v1/ads/wp-audit?${qs.toString()}`;
    const cached = peekApiCacheEntry<M03WpAuditOverviewDto>(url);
    if (cached) {
      setData(cached.data);
      setLoading(false);
      if (cached.isFresh) return;
    } else {
      setLoading(true);
    }
    setErrorBanner(null);
    try {
      const res = await apiRequest<M03WpAuditOverviewDto>(url);
      setData(res);
      const nextDrafts: Record<string, { endpointUrl: string; secretToken: string; gsheetUrl: string }> = {};
      for (const s of res.sites) {
        nextDrafts[s.domain] = {
          endpointUrl: s.endpointUrl,
          secretToken: '',
          gsheetUrl: s.gsheetUrl || '',
        };
      }
      setDraftConfigs(nextDrafts);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Không thể tải dữ liệu kiểm toán SEO.');
    } finally {
      setLoading(false);
    }
  }, [scope.preset, scope.from, scope.to]);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    if (openSheetImportSignal > 0) {
      setShowSheetBar(true);
    }
  }, [openSheetImportSignal]);

  useEffect(() => {
    setPage(1);
  }, [query, siteFilter, postTypeFilter, issueFilter]);

  useEffect(() => {
    setSasPage(1);
  }, [query, siteFilter, sasDiffFilter]);

  const filteredSasRows = useMemo<M03GscQueryPageDiffRowDto[]>(() => {
    const base = data?.queryPageComparison?.rows || [];
    const q = query.trim().toLowerCase();
    return base.filter((row) => {
      if (siteFilter !== 'ALL' && row.website !== siteFilter) return false;
      if (sasDiffFilter === 'GAINED_CLICKS' && row.clicksDiff <= 0) return false;
      if (sasDiffFilter === 'LOST_CLICKS' && row.clicksDiff >= 0) return false;
      if (
        sasDiffFilter === 'RANK_UP' &&
        (row.avgPositionDiff === null || row.avgPositionDiff >= 0)
      ) {
        return false;
      }
      if (
        sasDiffFilter === 'RANK_DOWN' &&
        (row.avgPositionDiff === null || row.avgPositionDiff <= 0)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        row.query.toLowerCase().includes(q) ||
        row.page.toLowerCase().includes(q) ||
        row.website.toLowerCase().includes(q)
      );
    });
  }, [data?.queryPageComparison?.rows, query, siteFilter, sasDiffFilter]);

  const sasTotalPages = Math.max(1, Math.ceil(filteredSasRows.length / PAGE_SIZE));
  const safeSasPage = Math.min(sasPage, sasTotalPages);
  const sasPageRows = useMemo(
    () => filteredSasRows.slice((safeSasPage - 1) * PAGE_SIZE, safeSasPage * PAGE_SIZE),
    [filteredSasRows, safeSasPage],
  );

  const runChunkedCrawlForSite = async (domain: string): Promise<{ total: number; message: string }> => {
    const prep = await apiRequest<{
      domain: string;
      totalDiscovered: number;
      alreadyCompleted: boolean;
      batchSize: number;
      message: string;
    }>('/api/v1/ads/wp-audit', {
      method: 'POST',
      csrfToken,
      body: { action: 'prepare_crawl', domain },
    });

    if (prep.alreadyCompleted || prep.totalDiscovered === 0) {
      return { total: prep.totalDiscovered, message: prep.message };
    }

    let offset = 0;
    let lastMsg = prep.message;
    setCrawlProgress({
      domain,
      processed: 0,
      total: prep.totalDiscovered,
      percent: 0,
      message: prep.message,
    });

    while (offset < prep.totalDiscovered) {
      const batch = await apiRequest<{
        processed: number;
        totalDiscovered: number;
        done: boolean;
        percent: number;
        message: string;
      }>('/api/v1/ads/wp-audit', {
        method: 'POST',
        csrfToken,
        body: {
          action: 'crawl_batch',
          domain,
          offset,
          limit: prep.batchSize || 60,
        },
      });
      lastMsg = batch.message;
      offset = batch.processed;
      setCrawlProgress({
        domain,
        processed: batch.processed,
        total: batch.totalDiscovered,
        percent: batch.percent,
        message: batch.message,
      });
      if (batch.done) break;
    }

    return { total: prep.totalDiscovered, message: lastMsg };
  };

  const handleSyncAll = async () => {
    if (!canEdit || syncingAll) return;
    setSyncingAll(true);
    setStatusBanner(null);
    setErrorBanner(null);
    try {
      const targetSites = (data?.sites || []).map((s) => s.domain);

      let totalUrls = 0;
      const errors: string[] = [];
      for (const dom of targetSites) {
        try {
          const r = await runChunkedCrawlForSite(dom);
          totalUrls += r.total;
        } catch (err) {
          errors.push(`${dom}: ${err instanceof Error ? err.message : 'Lỗi quét'}`);
        }
      }
      setStatusBanner(
        `Đã quét xong ${targetSites.length - errors.length}/${targetSites.length} website (tổng ${totalUrls.toLocaleString('vi-VN')} URL).${
          errors.length > 0 ? ` Lưu ý: ${errors.join(' · ')}` : ''
        }`,
      );
      await fetchOverview();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Đồng bộ website thất bại.');
    } finally {
      setCrawlProgress(null);
      setSyncingAll(false);
    }
  };

  const handleSyncSingleSite = async (domain: string) => {
    if (!canEdit || syncingDomain) return;
    setSyncingDomain(domain);
    setStatusBanner(null);
    setErrorBanner(null);
    try {
      const res = await runChunkedCrawlForSite(domain);
      setStatusBanner(`${domain}: ${res.message}`);
      await fetchOverview();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : `Lỗi đồng bộ ${domain}`);
    } finally {
      setCrawlProgress(null);
      setSyncingDomain(null);
    }
  };

  const handleSyncGoogleSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || syncingSheet || !sheetUrlInput.trim()) return;
    setSyncingSheet(true);
    setStatusBanner(null);
    setErrorBanner(null);
    try {
      const res = await apiRequest<{ totalImported: number; message: string }>(
        '/api/v1/ads/wp-audit',
        {
          method: 'POST',
          csrfToken,
          body: {
            action: 'sync_gsheet',
            domain: scope.websiteId !== 'all' ? scope.websiteId : 'toantrung.com.vn',
            gsheetUrl: sheetUrlInput.trim(),
          },
        },
      );
      setStatusBanner(res.message);
      setShowSheetBar(false);
      await fetchOverview();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Không thể đọc Google Sheet.');
    } finally {
      setSyncingSheet(false);
    }
  };

  const handleSaveSiteConfig = async (site: M03WpSiteConfigDto) => {
    if (!canEdit || savingDomain) return;
    const draft = draftConfigs[site.domain];
    if (!draft) return;
    setSavingDomain(site.domain);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      await apiRequest('/api/v1/ads/wp-audit', {
        method: 'POST',
        csrfToken,
        body: {
          action: 'save_config',
          domain: site.domain,
          endpointUrl: draft.endpointUrl,
          secretToken: draft.secretToken || undefined,
          gsheetUrl: draft.gsheetUrl || null,
        },
      });
      setStatusBanner(`Đã lưu cấu hình kết nối WordPress cho ${site.domain}.`);
      await fetchOverview();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Lưu cấu hình thất bại.');
    } finally {
      setSavingDomain(null);
    }
  };

  const handlePushToContentPlan = async (row: M03WpAuditRowDto) => {
    if (!canEdit || pushingUrl) return;
    setPushingUrl(row.permalink);
    setStatusBanner(null);
    setErrorBanner(null);
    try {
      const res = await apiRequest<{ articleId: number; title: string; keyword: string }>(
        '/api/v1/ads/wp-audit',
        {
          method: 'POST',
          csrfToken,
          body: {
            action: 'push_to_content_plan',
            website: row.website,
            title: row.title,
            permalink: row.permalink,
            focusKeyword: row.focusKeyword,
            seoTitle: row.seoTitle,
            seoDescription: row.seoDescription,
          },
        },
      );
      setStatusBanner(`Đã đưa "${res.title}" (từ khóa: ${res.keyword}) vào tab Kế hoạch nội dung.`);
      onCreatedContentPlan?.();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Không thể đưa vào kế hoạch nội dung.');
    } finally {
      setPushingUrl(null);
    }
  };

  const copyCode = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore
    }
  };

  const downloadSnippetFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const baseFilteredRows = useMemo(() => {
    const rows = data?.rows || [];
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (siteFilter !== 'ALL' && r.website !== siteFilter) return false;
      if (postTypeFilter !== 'ALL' && !r.postType.toLowerCase().includes(postTypeFilter)) {
        return false;
      }
      if (issueFilter === 'MISSING_META' && r.seoMetaStatus !== 'MISSING') return false;
      if (issueFilter === 'LONG_META' && r.seoMetaStatus !== 'TOO_LONG') return false;
      if (issueFilter === 'LONG_TITLE' && r.seoTitleStatus !== 'TOO_LONG') return false;
      if (issueFilter === 'MISSING_FOCUS_KW' && Boolean(r.focusKeyword)) return false;
      if (issueFilter === 'HAS_GSC_TRAFFIC' && (r.gscClicks ?? 0) <= 0) return false;
      if (
        issueFilter === 'HEALTHY' &&
        (r.seoTitleStatus !== 'OK' || r.seoMetaStatus !== 'OK')
      ) {
        return false;
      }
      if (q) {
        const hay = [
          r.title,
          r.permalink,
          r.focusKeyword || '',
          r.seoTitle || '',
          r.h1 || '',
          r.seoDescription || '',
          r.categoriesSummary || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.rows, query, siteFilter, postTypeFilter, issueFilter]);

  const masterColAccessors = useMemo(
    () => ({
      sourceMode: (r: M03WpAuditRowDto) =>
        r.sourceMode === 'WP_SNIPPET'
          ? 'WPCode Snippet'
          : r.sourceMode === 'GSHEET_17COL'
            ? 'Google Sheet'
            : r.sourceMode === 'SITEMAP_HTML'
              ? 'Sitemap + HTML'
              : 'WP REST + Sitemap',
      postType: (r: M03WpAuditRowDto) => r.postTypeRaw || r.postType,
      title: (r: M03WpAuditRowDto) => r.title,
      permalink: (r: M03WpAuditRowDto) => r.permalink,
      publishedDate: (r: M03WpAuditRowDto) => r.publishedDate || '—',
      categoriesSummary: (r: M03WpAuditRowDto) => r.categoriesSummary || '—',
      productCategories: (r: M03WpAuditRowDto) => r.productCategories || '—',
      quoteCategories: (r: M03WpAuditRowDto) => r.quoteCategories || '—',
      focusKeyword: (r: M03WpAuditRowDto) => r.focusKeyword || '—',
      seoTitle: (r: M03WpAuditRowDto) => r.seoTitle || '—',
      h1: (r: M03WpAuditRowDto) => r.h1 || '—',
      seoDescription: (r: M03WpAuditRowDto) => r.seoDescription || '—',
      seoTitleStatus: (r: M03WpAuditRowDto) => r.seoTitleStatus,
      seoMetaStatus: (r: M03WpAuditRowDto) => r.seoMetaStatus,
      gscClicks: (r: M03WpAuditRowDto) => r.gscClicks ?? 0,
      gscAvgPosition: (r: M03WpAuditRowDto) =>
        r.gscAvgPosition !== null && r.gscAvgPosition !== undefined
          ? r.gscAvgPosition.toFixed(1)
          : '—',
    }),
    [],
  );

  const masterColFilter = useTableColumnFilters(baseFilteredRows, masterColAccessors);
  const filteredRows = masterColFilter.filteredRows;

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(totalPages, Math.max(1, page));
  const pageRows = useMemo(
    () => filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredRows, safePage],
  );

  const summary = useMemo(() => {
    const scoped = (data?.rows || []).filter(
      (r) => siteFilter === 'ALL' || r.website === siteFilter,
    );
    return {
      totalUrls: scoped.length,
      missingMetaCount: scoped.filter((r) => r.seoMetaStatus === 'MISSING').length,
      longMetaCount: scoped.filter((r) => r.seoMetaStatus === 'TOO_LONG').length,
      longTitleCount: scoped.filter((r) => r.seoTitleStatus === 'TOO_LONG').length,
      missingFocusKwCount: scoped.filter((r) => !r.focusKeyword).length,
      healthyCount: scoped.filter((r) => r.seoTitleStatus === 'OK' && r.seoMetaStatus === 'OK')
        .length,
      withGscTrafficCount: scoped.filter((r) => (r.gscClicks ?? 0) > 0).length,
    };
  }, [data?.rows, siteFilter]);

  return (
    <div className="space-y-2.5">
      {statusBanner && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{statusBanner}</span>
          </div>
          <button type="button" onClick={() => setStatusBanner(null)} className="text-emerald-700 hover:text-emerald-950">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorBanner && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button type="button" onClick={() => setErrorBanner(null)} className="text-rose-700 hover:text-rose-950">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI tổng quan kiểm toán SEO Website */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => setIssueFilter('ALL')}
          className={`text-left rounded-xl border p-3 transition ${
            issueFilter === 'ALL'
              ? 'border-[#1E3A8A] bg-blue-50/40 shadow-2xs'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div className="text-[11px] font-semibold text-slate-500">Tổng URL đã đồng bộ</div>
          <div className="mt-0.5 text-xl font-extrabold text-slate-900 tabular-nums">
            {(summary?.totalUrls ?? 0).toLocaleString('vi-VN')}
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-700 font-medium">
            {summary?.healthyCount ?? 0} bài chuẩn Title &amp; Meta
          </div>
        </button>

        <button
          type="button"
          onClick={() => setIssueFilter((cur) => (cur === 'MISSING_META' ? 'ALL' : 'MISSING_META'))}
          className={`text-left rounded-xl border p-3 transition ${
            issueFilter === 'MISSING_META'
              ? 'border-rose-500 bg-rose-50/60 shadow-2xs'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div className="text-[11px] font-semibold text-slate-500">Thiếu Meta Description</div>
          <div className="mt-0.5 text-xl font-extrabold text-rose-700 tabular-nums">
            {(summary?.missingMetaCount ?? 0).toLocaleString('vi-VN')}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Bấm để lọc danh sách cần bổ sung</div>
        </button>

        <button
          type="button"
          onClick={() => setIssueFilter((cur) => (cur === 'LONG_TITLE' ? 'ALL' : 'LONG_TITLE'))}
          className={`text-left rounded-xl border p-3 transition ${
            issueFilter === 'LONG_TITLE'
              ? 'border-amber-500 bg-amber-50/60 shadow-2xs'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div className="text-[11px] font-semibold text-slate-500">SEO Title dài (&gt;60 ký tự)</div>
          <div className="mt-0.5 text-xl font-extrabold text-amber-700 tabular-nums">
            {(summary?.longTitleCount ?? 0).toLocaleString('vi-VN')}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Meta dài (&gt;160): {summary?.longMetaCount ?? 0} URL
          </div>
        </button>

        <button
          type="button"
          onClick={() => setIssueFilter((cur) => (cur === 'HAS_GSC_TRAFFIC' ? 'ALL' : 'HAS_GSC_TRAFFIC'))}
          className={`text-left rounded-xl border p-3 transition ${
            issueFilter === 'HAS_GSC_TRAFFIC'
              ? 'border-emerald-600 bg-emerald-50/50 shadow-2xs'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div className="text-[11px] font-semibold text-slate-500">URL có Click Google (GSC)</div>
          <div className="mt-0.5 text-xl font-extrabold text-[#1E3A8A] tabular-nums">
            {(summary?.withGscTrafficCount ?? 0).toLocaleString('vi-VN')}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Thiếu Focus Keyword: {summary?.missingFocusKwCount ?? 0}
          </div>
        </button>
      </div>

      {crawlProgress && (
        <div className="p-2.5 rounded-xl bg-blue-50/80 border border-blue-200 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#1E3A8A]">
            <span>{crawlProgress.message}</span>
            <span className="tabular-nums">{crawlProgress.percent}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-blue-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#1E3A8A] transition-all duration-300"
              style={{ width: `${crawlProgress.percent}%` }}
            />
          </div>
        </div>
      )}

      {showSheetBar && canEdit && (
        <form
          onSubmit={(e) => void handleSyncGoogleSheet(e)}
          className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-wrap items-center gap-2"
        >
          <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
          <input
            type="url"
            required
            value={sheetUrlInput}
            onChange={(e) => setSheetUrlInput(e.target.value)}
            placeholder="Dán link Google Sheets chuẩn 2 Tab (VD: https://docs.google.com/spreadsheets/d/...)"
            className="flex-1 min-w-[260px] h-8 px-3 rounded-lg border border-emerald-300 bg-white text-xs"
          />
          <button
            type="submit"
            disabled={syncingSheet}
            className="h-8 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-50"
          >
            {syncingSheet ? 'Đang nhập...' : 'Đọc & Đồng bộ'}
          </button>
          <button
            type="button"
            onClick={() => setShowSheetBar(false)}
            className="p-1 text-slate-400 hover:text-slate-700"
            aria-label="Đóng thanh nhập Google Sheet"
          >
            <X className="w-4 h-4" />
          </button>
        </form>
      )}

      {/* Bảng 2 Tab giống Google Sheet: Tab 1 (Master Data 17 cột) + Tab 2 (SAS So sánh GSC 2 kỳ 14 cột) */}
      <section className="bg-white border border-slate-200 rounded-xl shadow-2xs overflow-hidden">
        {/* Sheet Tabs Bar */}
        <div className="px-4 pt-2.5 border-b border-slate-200 bg-slate-100/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveSheetTab('master')}
              className={`px-3 py-2 text-xs font-semibold rounded-t-lg border-t border-x transition inline-flex items-center gap-1.5 ${
                activeSheetTab === 'master'
                  ? 'bg-white text-[#1E3A8A] border-slate-200 -mb-px border-b-white'
                  : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Tab 1 · Master Data (17 cột SEO)</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 tabular-nums">
                {filteredRows.length.toLocaleString('vi-VN')}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSheetTab('sas')}
              className={`px-3 py-2 text-xs font-semibold rounded-t-lg border-t border-x transition inline-flex items-center gap-1.5 ${
                activeSheetTab === 'sas'
                  ? 'bg-white text-[#1E3A8A] border-slate-200 -mb-px border-b-white'
                  : 'bg-transparent text-slate-600 border-transparent hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Tab 2 · SAS So sánh GSC 2 kỳ (14 cột)</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 tabular-nums">
                {filteredSasRows.length.toLocaleString('vi-VN')}
              </span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pb-1.5">
            {data?.queryPageComparison && (
              <span className="text-[11px] font-medium text-slate-500">
                {data.queryPageComparison.source === 'GSC_LIVE'
                  ? `GSC Live: ${data.queryPageComparison.currentLabel} vs ${data.queryPageComparison.previousLabel}`
                  : data.queryPageComparison.source === 'GSHEET_SAS'
                    ? `Sheet SAS: ${data.queryPageComparison.currentLabel} vs ${data.queryPageComparison.previousLabel}`
                    : 'Chưa có dữ liệu so sánh 2 kỳ GSC'}
              </span>
            )}
          </div>
        </div>

        {/* Thanh tìm kiếm & lọc gọn (không lặp bộ lọc Website vì đã chọn ở trên) */}
        <div className="px-3 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  activeSheetTab === 'master'
                    ? 'Tìm Title, Permalink, từ khóa...'
                    : 'Tìm Query hoặc Page URL...'
                }
                className="h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 w-60 focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
            {activeSheetTab === 'master' ? (
              <>
                <select
                  aria-label="Lọc Post Type"
                  value={postTypeFilter}
                  onChange={(e) => setPostTypeFilter(e.target.value)}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
                >
                  <option value="ALL">Mọi Post Type</option>
                  <option value="bài viết">Bài viết</option>
                  <option value="sản phẩm">Sản phẩm</option>
                  <option value="trang">Trang</option>
                </select>
                <select
                  aria-label="Lọc tình trạng SEO"
                  value={issueFilter}
                  onChange={(e) => setIssueFilter(e.target.value as AuditIssueFilter)}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
                >
                  <option value="ALL">Mọi tình trạng SEO</option>
                  <option value="MISSING_META">Thiếu Meta (0 ký tự)</option>
                  <option value="LONG_META">Meta dài (&gt;160 ký tự)</option>
                  <option value="LONG_TITLE">Title dài (&gt;60 ký tự)</option>
                  <option value="MISSING_FOCUS_KW">Chưa có Focus Keyword</option>
                  <option value="HAS_GSC_TRAFFIC">Đang có Click từ Google</option>
                  <option value="HEALTHY">Chuẩn SEO Title &amp; Meta</option>
                </select>
              </>
            ) : (
              <select
                aria-label="Lọc biến động GSC"
                value={sasDiffFilter}
                onChange={(e) => setSasDiffFilter(e.target.value as SasDiffFilter)}
                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
              >
                <option value="ALL">Tất cả biến động 2 kỳ</option>
                <option value="GAINED_CLICKS">Tăng Click (&gt; 0)</option>
                <option value="LOST_CLICKS">Giảm Click (&lt; 0)</option>
                <option value="RANK_UP">Tăng thứ hạng (Diff &lt; 0)</option>
                <option value="RANK_DOWN">Tụt thứ hạng (Diff &gt; 0)</option>
              </select>
            )}
            {(query || postTypeFilter !== 'ALL' || issueFilter !== 'ALL' || sasDiffFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setPostTypeFilter('ALL');
                  setIssueFilter('ALL');
                  setSasDiffFilter('ALL');
                }}
                className="text-xs font-semibold text-[#1E3A8A] hover:underline px-1.5"
              >
                Xoá lọc
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
              {activeSheetTab === 'master'
                ? `Hiển thị ${pageRows.length}/${filteredRows.length} URL`
                : `Hiển thị ${sasPageRows.length}/${filteredSasRows.length} dòng`}
            </span>
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSetupTab('php');
                    setShowSetupModal(true);
                  }}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
                  title="Cấu hình kết nối WPCode / Token (khi cần mở khóa Focus Keyword sản phẩm)"
                >
                  <Code2 className="w-3.5 h-3.5 text-[#1E3A8A]" />
                  <span>WPCode</span>
                </button>
                <button
                  type="button"
                  disabled={syncingAll || Boolean(syncingDomain)}
                  onClick={() =>
                    siteFilter !== 'ALL'
                      ? void handleSyncSingleSite(siteFilter)
                      : void handleSyncAll()
                  }
                  className="h-8 px-3 rounded-lg bg-[#0B1D48] hover:bg-[#172D6E] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${syncingAll || syncingDomain ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {syncingAll || syncingDomain
                      ? 'Đang quét...'
                      : siteFilter !== 'ALL'
                        ? `Quét ${siteFilter}`
                        : 'Quét 3 Website'}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        <MktSpreadsheetCalcBar
          title={
            activeSheetTab === 'master'
              ? 'Master Data 17 cột SEO Website'
              : 'SAS So sánh Query × Page GSC 2 kỳ'
          }
          excelMode={calc.excelMode}
          onToggleExcelMode={calc.toggleExcelMode}
          stats={calc.stats}
          onClear={calc.clearSelection}
        />

        {activeSheetTab === 'master' ? (
          <>
            <div className="px-3 py-1.5">
              <ActiveColumnFiltersBar
                filters={masterColFilter.filters}
                labels={{
                  sourceMode: 'Nguồn dữ liệu',
                  postType: 'Post Type',
                  title: 'Title',
                  permalink: 'Permalink',
                  publishedDate: 'Date',
                  categoriesSummary: 'Danh mục tổng hợp',
                  productCategories: 'Danh mục sản phẩm',
                  quoteCategories: 'Danh mục báo giá',
                  focusKeyword: 'Focus Keyword',
                  seoTitle: 'SEO Title',
                  h1: 'H1',
                  seoDescription: 'Meta Description',
                  seoTitleStatus: 'Trạng thái SEO Title',
                  seoMetaStatus: 'Trạng thái SEO Meta',
                  gscClicks: 'Click GSC',
                  gscAvgPosition: 'Vị trí TB',
                }}
                onClearOne={(k) => masterColFilter.setColumnFilter(k, null)}
                onClearAll={masterColFilter.clearAllFilters}
              />
            </div>
            <div className="overflow-x-auto max-h-[68vh]">
              <table className="w-full text-xs border-separate border-spacing-0 [&_td]:border-r [&_td]:border-b [&_td]:border-slate-200/80 [&_th]:border-r [&_th]:border-b [&_th]:border-slate-200">
                <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10">
                  <tr>
                    <th className="py-2 px-2.5 text-center font-semibold whitespace-nowrap">STT</th>
                    <th className="py-2 px-2.5 text-left font-semibold whitespace-nowrap">
                      <ColumnFilterHeader colKey="sourceMode" label="Nguồn dữ liệu" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('sourceMode')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-left font-semibold whitespace-nowrap">
                      <ColumnFilterHeader colKey="postType" label="Post Type" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('postType')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-left font-semibold min-w-[200px]">
                      <ColumnFilterHeader colKey="title" label="Title" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('title')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-left font-semibold min-w-[190px]">
                      <ColumnFilterHeader colKey="permalink" label="Permalink" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('permalink')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-left font-semibold whitespace-nowrap">
                      <ColumnFilterHeader colKey="publishedDate" label="Date" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('publishedDate')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-left font-semibold min-w-[130px]">
                      <ColumnFilterHeader colKey="categoriesSummary" label="Danh mục tổng hợp" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('categoriesSummary')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-left font-semibold min-w-[130px]">
                      <ColumnFilterHeader colKey="productCategories" label="Danh mục sản phẩm" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('productCategories')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-left font-semibold min-w-[130px]">
                      <ColumnFilterHeader colKey="quoteCategories" label="Danh mục báo giá" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('quoteCategories')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-left font-semibold min-w-[190px]">
                      <ColumnFilterHeader colKey="focusKeyword" label="rank_math_focus_keyword" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('focusKeyword')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-left font-semibold min-w-[200px]">
                      <ColumnFilterHeader colKey="seoTitle" label="rank_math_title" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('seoTitle')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-left font-semibold min-w-[170px]">
                      <ColumnFilterHeader colKey="h1" label="H1" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('h1')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-left font-semibold min-w-[220px]">
                      <ColumnFilterHeader colKey="seoDescription" label="rank_math_description" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('seoDescription')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">Độ dài SEO Title</th>
                    <th className="py-2 px-2.5 text-left font-semibold whitespace-nowrap">
                      <ColumnFilterHeader colKey="seoTitleStatus" label="Trạng thái SEO Title" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('seoTitleStatus')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">Độ dài SEO Meta</th>
                    <th className="py-2 px-2.5 text-left font-semibold whitespace-nowrap">
                      <ColumnFilterHeader colKey="seoMetaStatus" label="Trạng thái SEO Meta" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('seoMetaStatus')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">
                      <ColumnFilterHeader colKey="gscClicks" label="Click GSC" align="right" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('gscClicks')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">
                      <ColumnFilterHeader colKey="gscAvgPosition" label="Vị trí TB" align="right" filters={masterColFilter.filters} options={masterColFilter.getUniqueOptions('gscAvgPosition')} onChangeFilter={masterColFilter.setColumnFilter} />
                    </th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={20} className="py-10 text-center text-slate-500">
                        Đang tải dữ liệu kiểm toán SEO Website...
                      </td>
                    </tr>
                  ) : pageRows.length === 0 ? (
                    <tr>
                      <td colSpan={20} className="py-10 text-center text-slate-500">
                        {(data?.rows.length ?? 0) === 0
                          ? 'Chưa có dữ liệu kiểm toán website. Nhấn "Quét 3 Website ngay" hoặc "Nạp Google Sheet (2 Tab)" ở phía trên.'
                          : 'Không có URL nào khớp bộ lọc hiện tại.'}
                      </td>
                    </tr>
                  ) : (
                    pageRows.map((r, idx) => {
                      const rowNum = (safePage - 1) * PAGE_SIZE + idx + 1;
                      const sourceModeLabel =
                        r.sourceMode === 'WP_SNIPPET'
                          ? 'WPCode Snippet'
                          : r.sourceMode === 'GSHEET_17COL'
                            ? 'Google Sheet'
                            : r.sourceMode === 'SITEMAP_HTML'
                              ? 'Sitemap + HTML'
                              : 'WP REST + Sitemap';
                      const focusBadgeClass =
                        r.focusKeywordSource === 'RANK_MATH'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : r.focusKeywordSource === 'RANK_MATH_SCHEMA'
                            ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                            : 'bg-teal-50 border-teal-200 text-teal-900';
                      const focusSourceNote =
                        r.focusKeywordSource === 'RANK_MATH'
                          ? 'Rank Math'
                          : r.focusKeywordSource === 'RANK_MATH_SCHEMA'
                            ? 'Rank Math (Schema JSON-LD)'
                            : r.focusKeywordSource === 'HTML_META_KEYWORDS'
                              ? 'Meta Keywords'
                              : null;

                      return (
                        <tr
                          key={`${r.website}::${r.permalink}`}
                          className="odd:bg-white even:bg-slate-50/40 hover:bg-blue-50/30 align-top"
                        >
                          <td className="py-2 px-2.5 text-center text-slate-500 font-mono tabular-nums whitespace-nowrap">
                            {rowNum}
                          </td>
                          <td className="py-2 px-2.5 whitespace-nowrap">
                            <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                              {sourceModeLabel}
                            </span>
                          </td>
                          <td className="py-2 px-2.5 whitespace-nowrap" title={r.postType}>
                            <span className="font-mono text-[11px] text-slate-700">
                              {r.postTypeRaw || r.postType}
                            </span>
                          </td>
                          <td className="py-2 px-2.5 max-w-[240px]">
                            <div className="font-semibold text-slate-900 line-clamp-2" title={r.title}>
                              {r.title}
                            </div>
                          </td>
                          <td className="py-2 px-2.5 max-w-[240px]">
                            <a
                              href={r.permalink}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-mono text-[11px] text-[#1E3A8A] hover:underline max-w-full"
                              title={r.permalink}
                            >
                              <span className="truncate">
                                {siteFilter === 'ALL' ? r.permalink.replace(/^https?:\/\//i, '') : r.pathKey}
                              </span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          </td>
                          <td className="py-2 px-2.5 text-slate-600 tabular-nums whitespace-nowrap">
                            {r.publishedDate || '—'}
                          </td>
                          <td className="py-2 px-2.5 max-w-[160px] text-slate-700">
                            <span className="line-clamp-2" title={r.categoriesSummary || ''}>
                              {r.categoriesSummary || '—'}
                            </span>
                          </td>
                          <td className="py-2 px-2.5 max-w-[160px] text-slate-700">
                            <span className="line-clamp-2" title={r.productCategories || ''}>
                              {r.productCategories || '—'}
                            </span>
                          </td>
                          <td className="py-2 px-2.5 max-w-[160px] text-slate-700">
                            <span className="line-clamp-2" title={r.quoteCategories || ''}>
                              {r.quoteCategories || '—'}
                            </span>
                          </td>
                          <td className="py-2 px-2.5 max-w-[230px] space-y-1">
                            {r.focusKeyword ? (
                              <div>
                                <span
                                  className={`inline-block px-2 py-0.5 rounded border font-medium text-[11px] ${focusBadgeClass}`}
                                  title={r.focusKeyword}
                                >
                                  {r.focusKeyword}
                                </span>
                                {focusSourceNote && (
                                  <div className="text-[10px] text-slate-500 mt-0.5">{focusSourceNote}</div>
                                )}
                              </div>
                            ) : (
                              <span className="inline-block px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-semibold text-amber-800">
                                Rank Math bị ẩn (chờ cấp quyền Web)
                              </span>
                            )}
                            {r.gscTopQuery && (
                              <div
                                className="text-[11px] text-slate-600 truncate"
                                title={`Từ khóa Top GSC: ${r.gscTopQuery}`}
                              >
                                GSC: <strong className="text-slate-800">{r.gscTopQuery}</strong>
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-2.5 max-w-[230px]">
                            <div className="text-slate-800 line-clamp-2" title={r.seoTitle || r.title}>
                              {r.seoTitle || r.title}
                            </div>
                          </td>
                          <td className="py-2 px-2.5 max-w-[200px]">
                            <div className="text-slate-700 line-clamp-2" title={r.h1 || ''}>
                              {r.h1 || '—'}
                            </div>
                          </td>
                          <td className="py-2 px-2.5 max-w-[260px]">
                            {r.seoDescription ? (
                              <div className="text-slate-600 line-clamp-2" title={r.seoDescription}>
                                {r.seoDescription}
                              </div>
                            ) : (
                              <div className="text-rose-600 font-semibold text-[11px]">
                                Chưa có Meta Description
                              </div>
                            )}
                          </td>
                          <td
                            onClick={() =>
                              calc.toggleCell(`wpa:${r.permalink}:titleLen`, 'Độ dài SEO Title', r.seoTitleLength)
                            }
                            className={`py-2 px-2.5 text-right font-semibold text-slate-800 tabular-nums whitespace-nowrap ${calc.cellClass(
                              `wpa:${r.permalink}:titleLen`,
                            )}`}
                          >
                            {r.seoTitleLength}
                          </td>
                          <td className="py-2 px-2.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                r.seoTitleStatus === 'OK'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : r.seoTitleStatus === 'TOO_LONG'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {r.seoTitleStatus === 'OK'
                                ? 'Chuẩn (<=60)'
                                : r.seoTitleStatus === 'TOO_LONG'
                                  ? `Quá dài (>60)`
                                  : 'Thiếu Title'}
                            </span>
                          </td>
                          <td
                            onClick={() =>
                              calc.toggleCell(`wpa:${r.permalink}:metaLen`, 'Độ dài SEO Meta', r.seoMetaLength)
                            }
                            className={`py-2 px-2.5 text-right font-semibold text-slate-800 tabular-nums whitespace-nowrap ${calc.cellClass(
                              `wpa:${r.permalink}:metaLen`,
                            )}`}
                          >
                            {r.seoMetaLength}
                          </td>
                          <td className="py-2 px-2.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                r.seoMetaStatus === 'OK'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : r.seoMetaStatus === 'TOO_LONG'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                              }`}
                            >
                              {r.seoMetaStatus === 'OK'
                                ? 'Chuẩn (<=160)'
                                : r.seoMetaStatus === 'TOO_LONG'
                                  ? 'Quá dài (>160)'
                                  : 'Thiếu Meta (0)'}
                            </span>
                          </td>
                          <td
                            onClick={() => calc.toggleCell(`wpa:${r.permalink}:clicks`, 'Click GSC', r.gscClicks)}
                            className={`py-2 px-2.5 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap ${calc.cellClass(
                              `wpa:${r.permalink}:clicks`,
                            )}`}
                          >
                            {r.gscClicks !== null ? r.gscClicks.toLocaleString('vi-VN') : '—'}
                          </td>
                          <td
                            onClick={() =>
                              calc.toggleCell(`wpa:${r.permalink}:pos`, 'Vị trí TB', r.gscAvgPosition)
                            }
                            className={`py-2 px-2.5 text-right text-slate-600 tabular-nums whitespace-nowrap ${calc.cellClass(
                              `wpa:${r.permalink}:pos`,
                            )}`}
                          >
                            {r.gscAvgPosition !== null ? r.gscAvgPosition : '—'}
                          </td>
                          <td className="py-2 px-2.5 text-right whitespace-nowrap">
                            {canEdit && (
                              <button
                                type="button"
                                disabled={pushingUrl === r.permalink}
                                onClick={() => void handlePushToContentPlan(r)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-[#0B1D48] hover:text-white border border-blue-200 text-[11px] font-semibold text-[#1E3A8A] transition disabled:opacity-50"
                              >
                                <Sparkles className="w-3 h-3" />
                                <span>{pushingUrl === r.permalink ? 'Đang tạo...' : 'Tối ưu SEO'}</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Trang {safePage} / {totalPages} ({filteredRows.length.toLocaleString('vi-VN')} URL)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                  >
                    Sau
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="overflow-x-auto max-h-[65vh]">
              <table className="w-full text-xs border-separate border-spacing-0 [&_td]:border-r [&_td]:border-b [&_td]:border-slate-200/80 [&_th]:border-r [&_th]:border-b [&_th]:border-slate-200">
                <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10">
                  <tr>
                    <th className="py-2 px-2.5 text-center font-semibold whitespace-nowrap">STT</th>
                    <th className="py-2 px-2.5 text-left font-semibold min-w-[210px]">Query</th>
                    <th className="py-2 px-2.5 text-left font-semibold min-w-[230px]">Page</th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">
                      Clicks ({data?.queryPageComparison?.currentLabel || 'Hiện tại'})
                    </th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">
                      Clicks ({data?.queryPageComparison?.previousLabel || 'Kỳ trước'})
                    </th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">Clicks Difference</th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">Impressions (Hiện tại)</th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">Impressions (Kỳ trước)</th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">Impressions Difference</th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">CTR (Hiện tại)</th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">CTR (Kỳ trước)</th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">CTR Difference</th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">Avg Position (Hiện tại)</th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">Avg Position (Kỳ trước)</th>
                    <th className="py-2 px-2.5 text-right font-semibold whitespace-nowrap">Avg Position Difference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={15} className="py-10 text-center text-slate-500">
                        Đang tải bảng so sánh GSC 2 kỳ...
                      </td>
                    </tr>
                  ) : sasPageRows.length === 0 ? (
                    <tr>
                      <td colSpan={15} className="py-10 text-center text-slate-500">
                        Chưa có dữ liệu so sánh Query × Page giữa 2 kỳ GSC (hãy kết nối GSC live trong M03 hoặc nạp Google Sheet có Tab SAS).
                      </td>
                    </tr>
                  ) : (
                    sasPageRows.map((r, idx) => {
                      const rowNum = (safeSasPage - 1) * PAGE_SIZE + idx + 1;
                      const rowKey = `sas:${r.website}::${r.query}::${r.page}`;
                      return (
                        <tr
                          key={rowKey}
                          className="odd:bg-white even:bg-slate-50/40 hover:bg-blue-50/30 align-top"
                        >
                          <td className="py-2 px-2.5 text-center text-slate-500 font-mono tabular-nums whitespace-nowrap">
                            {rowNum}
                          </td>
                          <td className="py-2 px-2.5 font-semibold text-slate-900 max-w-[240px]">
                            <span className="line-clamp-2" title={r.query}>
                              {r.query}
                            </span>
                          </td>
                          <td className="py-2 px-2.5 max-w-[260px]">
                            {r.page.startsWith('http') ? (
                              <a
                                href={r.page}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-mono text-[11px] text-[#1E3A8A] hover:underline max-w-full"
                                title={r.page}
                              >
                                <span className="truncate">{r.page}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <span className="font-mono text-[11px] text-slate-600 truncate block">
                                {r.page}
                              </span>
                            )}
                          </td>
                          <td
                            onClick={() => calc.toggleCell(`${rowKey}:cc`, 'Clicks hiện tại', r.clicksCurrent)}
                            className={`py-2 px-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${calc.cellClass(
                              `${rowKey}:cc`,
                            )}`}
                          >
                            {r.clicksCurrent.toLocaleString('vi-VN')}
                          </td>
                          <td
                            onClick={() => calc.toggleCell(`${rowKey}:cp`, 'Clicks kỳ trước', r.clicksPrevious)}
                            className={`py-2 px-2.5 text-right text-slate-600 tabular-nums whitespace-nowrap ${calc.cellClass(
                              `${rowKey}:cp`,
                            )}`}
                          >
                            {r.clicksPrevious.toLocaleString('vi-VN')}
                          </td>
                          <td
                            onClick={() => calc.toggleCell(`${rowKey}:cd`, 'Chênh lệch Clicks', r.clicksDiff)}
                            className={`py-2 px-2.5 text-right font-bold tabular-nums whitespace-nowrap ${
                              r.clicksDiff > 0
                                ? 'text-emerald-700'
                                : r.clicksDiff < 0
                                  ? 'text-rose-600'
                                  : 'text-slate-500'
                            } ${calc.cellClass(`${rowKey}:cd`)}`}
                          >
                            {r.clicksDiff > 0 ? `+${r.clicksDiff.toLocaleString('vi-VN')}` : r.clicksDiff.toLocaleString('vi-VN')}
                          </td>
                          <td
                            onClick={() => calc.toggleCell(`${rowKey}:ic`, 'Hiển thị hiện tại', r.impressionsCurrent)}
                            className={`py-2 px-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${calc.cellClass(
                              `${rowKey}:ic`,
                            )}`}
                          >
                            {r.impressionsCurrent.toLocaleString('vi-VN')}
                          </td>
                          <td
                            onClick={() => calc.toggleCell(`${rowKey}:ip`, 'Hiển thị kỳ trước', r.impressionsPrevious)}
                            className={`py-2 px-2.5 text-right text-slate-600 tabular-nums whitespace-nowrap ${calc.cellClass(
                              `${rowKey}:ip`,
                            )}`}
                          >
                            {r.impressionsPrevious.toLocaleString('vi-VN')}
                          </td>
                          <td
                            onClick={() => calc.toggleCell(`${rowKey}:id`, 'Chênh lệch Hiển thị', r.impressionsDiff)}
                            className={`py-2 px-2.5 text-right font-bold tabular-nums whitespace-nowrap ${
                              r.impressionsDiff > 0
                                ? 'text-emerald-700'
                                : r.impressionsDiff < 0
                                  ? 'text-rose-600'
                                  : 'text-slate-500'
                            } ${calc.cellClass(`${rowKey}:id`)}`}
                          >
                            {r.impressionsDiff > 0
                              ? `+${r.impressionsDiff.toLocaleString('vi-VN')}`
                              : r.impressionsDiff.toLocaleString('vi-VN')}
                          </td>
                          <td
                            onClick={() => calc.toggleCell(`${rowKey}:rc`, 'CTR hiện tại (%)', r.ctrCurrentPct)}
                            className={`py-2 px-2.5 text-right tabular-nums whitespace-nowrap ${calc.cellClass(
                              `${rowKey}:rc`,
                            )}`}
                          >
                            {r.ctrCurrentPct !== null ? `${r.ctrCurrentPct.toFixed(2)}%` : '—'}
                          </td>
                          <td
                            onClick={() => calc.toggleCell(`${rowKey}:rp`, 'CTR kỳ trước (%)', r.ctrPreviousPct)}
                            className={`py-2 px-2.5 text-right text-slate-600 tabular-nums whitespace-nowrap ${calc.cellClass(
                              `${rowKey}:rp`,
                            )}`}
                          >
                            {r.ctrPreviousPct !== null ? `${r.ctrPreviousPct.toFixed(2)}%` : '—'}
                          </td>
                          <td
                            onClick={() => calc.toggleCell(`${rowKey}:rd`, 'Chênh lệch CTR (%)', r.ctrDiffPct)}
                            className={`py-2 px-2.5 text-right font-bold tabular-nums whitespace-nowrap ${
                              (r.ctrDiffPct ?? 0) > 0
                                ? 'text-emerald-700'
                                : (r.ctrDiffPct ?? 0) < 0
                                  ? 'text-rose-600'
                                  : 'text-slate-500'
                            } ${calc.cellClass(`${rowKey}:rd`)}`}
                          >
                            {r.ctrDiffPct !== null
                              ? `${r.ctrDiffPct > 0 ? '+' : ''}${r.ctrDiffPct.toFixed(2)}%`
                              : '—'}
                          </td>
                          <td
                            onClick={() => calc.toggleCell(`${rowKey}:pc`, 'Vị trí hiện tại', r.avgPositionCurrent)}
                            className={`py-2 px-2.5 text-right tabular-nums whitespace-nowrap ${calc.cellClass(
                              `${rowKey}:pc`,
                            )}`}
                          >
                            {r.avgPositionCurrent !== null ? r.avgPositionCurrent.toFixed(1) : '—'}
                          </td>
                          <td
                            onClick={() => calc.toggleCell(`${rowKey}:pp`, 'Vị trí kỳ trước', r.avgPositionPrevious)}
                            className={`py-2 px-2.5 text-right text-slate-600 tabular-nums whitespace-nowrap ${calc.cellClass(
                              `${rowKey}:pp`,
                            )}`}
                          >
                            {r.avgPositionPrevious !== null ? r.avgPositionPrevious.toFixed(1) : '—'}
                          </td>
                          <td
                            onClick={() => calc.toggleCell(`${rowKey}:pd`, 'Chênh lệch Vị trí', r.avgPositionDiff)}
                            className={`py-2 px-2.5 text-right font-bold tabular-nums whitespace-nowrap ${
                              (r.avgPositionDiff ?? 0) < 0
                                ? 'text-emerald-700'
                                : (r.avgPositionDiff ?? 0) > 0
                                  ? 'text-rose-600'
                                  : 'text-slate-500'
                            } ${calc.cellClass(`${rowKey}:pd`)}`}
                          >
                            {r.avgPositionDiff !== null
                              ? `${r.avgPositionDiff > 0 ? '+' : ''}${r.avgPositionDiff.toFixed(1)}`
                              : '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {sasTotalPages > 1 && (
              <div className="px-4 py-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Trang {safeSasPage} / {sasTotalPages} ({filteredSasRows.length.toLocaleString('vi-VN')} dòng)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeSasPage <= 1}
                    onClick={() => setSasPage((p) => Math.max(1, p - 1))}
                    className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={safeSasPage >= sasTotalPages}
                    onClick={() => setSasPage((p) => Math.min(sasTotalPages, p + 1))}
                    className="px-2.5 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                  >
                    Sau
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Modal Cấu hình & Lấy Code WPCode PHP + Google Apps Script */}
      {showSetupModal && data && (
        <dialog
          open
          ref={(el) => {
            if (el && typeof el.showModal === 'function' && !el.open) {
              try {
                el.showModal();
              } catch {
                // ignore
              }
            }
          }}
          onCancel={(e) => {
            e.preventDefault();
            setShowSetupModal(false);
          }}
          aria-label="Cấu hình Cách 2: WPCode PHP và Google Apps Script"
          className="fixed inset-0 z-50 m-0 h-full w-full max-h-none max-w-none bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div className="bg-white w-full max-w-4xl max-h-[90vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden text-xs">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                <Wrench className="w-4 h-4 text-[#1E3A8A]" />
                <span>Cài đặt Cách 2: Tự động kéo WordPress (17 cột) &amp; Google Apps Script</span>
              </div>
              <button
                type="button"
                onClick={() => setShowSetupModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 pt-3 border-b border-slate-200 flex flex-wrap gap-2 bg-white">
              {[
                { id: 'php', label: '1. Code PHP (dán vào WPCode)' },
                { id: 'config', label: '2. Nhập Token & Endpoint 4 Web' },
                { id: 'apps_script', label: '3. Code Google Apps Script (ra Sheet)' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSetupTab(t.id as typeof setupTab)}
                  className={`px-3.5 py-2 font-semibold border-b-2 transition ${
                    setupTab === t.id
                      ? 'border-[#1E3A8A] text-[#1E3A8A]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {setupTab === 'php' && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-slate-800 space-y-1">
                    <p className="font-bold text-[#1E3A8A]">Hướng dẫn cài 1 phút (miễn phí 100%, không cần WP All Export Pro):</p>
                    <p>1. Vào WordPress <code>wp-admin → Plugins → Add New</code>, cài plugin miễn phí <strong>WPCode</strong> (hoặc <strong>Code Snippets</strong>).</p>
                    <p>2. Tạo Snippet mới chọn loại <strong>PHP Snippet</strong>, dán toàn bộ đoạn code dưới đây và đổi <code>TOANTRUNG_AUDIT_TOKEN</code> thành mật khẩu bí mật của bạn.</p>
                    <p>3. Bật <strong>Active</strong> → Quay lại tab <strong>&ldquo;2. Nhập Token &amp; Endpoint 4 Web&rdquo;</strong> để dán token là CRM kéo đủ 17 cột (cả <code>rank_math_focus_keyword</code> + <code>H1</code>).</p>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => void copyCode('php', data.snippets.wordpressPhp)}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold inline-flex items-center gap-1.5"
                    >
                      {copiedKey === 'php' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'php' ? 'Đã copy code PHP!' : 'Copy toàn bộ code PHP'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadSnippetFile('toantrung-seo-audit-wpcode.php', data.snippets.wordpressPhp)}
                      className="h-8 px-3 rounded-lg bg-[#0B1D48] text-white font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Tải file .php</span>
                    </button>
                  </div>
                  <pre className="p-3.5 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto leading-relaxed">
                    {data.snippets.wordpressPhp}
                  </pre>
                </div>
              )}

              {setupTab === 'config' && (
                <div className="space-y-3">
                  <p className="text-slate-600">
                    Token được mã hóa AES-256-GCM trước khi lưu vào hệ thống. Nếu chưa cài snippet PHP, bạn vẫn có thể bấm <strong>Đồng bộ Website ngay</strong> để quét qua WP REST công khai.
                  </p>
                  {data.sites.map((site) => {
                    const draft = draftConfigs[site.domain] || {
                      endpointUrl: site.endpointUrl,
                      secretToken: '',
                      gsheetUrl: site.gsheetUrl || '',
                    };
                    return (
                      <div key={site.domain} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 text-sm">{site.domain}</span>
                          <span className="text-[11px] text-slate-500">
                            {site.hasSecretToken ? 'Đã lưu Token (để trống nếu giữ nguyên)' : 'Chưa lưu Token'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
                          <div className="md:col-span-5">
                            <label className="block font-semibold text-slate-700 mb-1">Endpoint WPCode (HTTPS)</label>
                            <input
                              type="url"
                              value={draft.endpointUrl}
                              onChange={(e) =>
                                setDraftConfigs((prev) => ({
                                  ...prev,
                                  [site.domain]: { ...draft, endpointUrl: e.target.value },
                                }))
                              }
                              className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white font-mono text-[11px]"
                            />
                          </div>
                          <div className="md:col-span-4">
                            <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                              <KeyRound className="w-3 h-3" />
                              <span>Token bí mật (X-ToanTrung-Token)</span>
                            </label>
                            <input
                              type="password"
                              name="wpcode-token-no-autofill"
                              autoComplete="new-password"
                              value={draft.secretToken}
                              onChange={(e) =>
                                setDraftConfigs((prev) => ({
                                  ...prev,
                                  [site.domain]: { ...draft, secretToken: e.target.value },
                                }))
                              }
                              placeholder={site.hasSecretToken ? '•••••••• (đã mã hóa)' : 'Nhập đúng TOANTRUNG_AUDIT_TOKEN'}
                              className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                          <div className="md:col-span-3 flex items-center gap-2">
                            <button
                              type="button"
                              disabled={savingDomain === site.domain}
                              onClick={() => void handleSaveSiteConfig(site)}
                              className="h-8 px-3 rounded-lg bg-[#0B1D48] text-white font-semibold hover:bg-[#172D6E] w-full disabled:opacity-50"
                            >
                              {savingDomain === site.domain ? 'Đang lưu...' : 'Lưu cấu hình'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {setupTab === 'apps_script' && (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-slate-800 space-y-1">
                    <p className="font-bold text-emerald-900">Tự động kéo cả 4 website ra Google Sheet 17 cột (theo lịch hằng tuần):</p>
                    <p>1. Mở Google Sheets → <strong>Tiện ích mở rộng (Extensions) → Apps Script</strong>.</p>
                    <p>2. Dán đoạn code bên dưới, điền đúng <code>token</code> cho 4 site và bấm <strong>Chạy (Run)</strong> hàm <code>syncAllToanTrungSeoAudit</code>.</p>
                    <p>3. Có thể bấm biểu tượng đồng hồ (<strong>Triggers</strong>) bên trái Apps Script để hẹn tự chạy mỗi sáng thứ Hai hàng tuần.</p>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => void copyCode('gs', data.snippets.googleAppsScript)}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 font-semibold inline-flex items-center gap-1.5"
                    >
                      {copiedKey === 'gs' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedKey === 'gs' ? 'Đã copy Apps Script!' : 'Copy Google Apps Script'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadSnippetFile('ToanTrungSeoAudit.gs', data.snippets.googleAppsScript)}
                      className="h-8 px-3 rounded-lg bg-emerald-700 text-white font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Tải file .gs</span>
                    </button>
                  </div>
                  <pre className="p-3.5 rounded-xl bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto leading-relaxed">
                    {data.snippets.googleAppsScript}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
