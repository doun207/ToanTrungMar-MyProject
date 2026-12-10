'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  ClipboardCopy,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  M02TrafficInteractionDto,
  M03AdsSeoDashboardDto,
} from '@toantrung/contracts';
import { apiRequest, peekApiCacheEntry } from '@/core/http/client';
import { useSession } from '@/core/session/SessionContext';
import {
  downloadCustomReportPdf,
  openGoogleSheetsWithTsv,
} from '@/core/export/client-export-helpers';
import {
  BUILTIN_PRESETS,
  DEFAULT_SELECTED,
  REPORT_ITEMS,
  ROMAN_NUMERALS,
  SOURCE_GROUPS,
  STORAGE_KEY_PRESETS,
  STORAGE_KEY_SELECTED,
  fmtDec,
  fmtNum,
  fmtPct,
  fmtVnd,
  formatDateVi,
  type BossReportComputedContext,
  type ComposerExportHandlers,
  type CustomBossReportBuilderProps,
  type ReportSectionItemId,
  type SavedReportPreset,
  type SourceGroupId,
} from './custom-boss-report-config';
import {
  buildBossReportPdfPayload,
  buildExecutiveWordOrPdfHtml,
} from './custom-boss-report-word-export';
import { CustomBossReportPaperView } from './CustomBossReportPaperView';

export function CustomBossReportBuilder({
  data,
  scope,
  user,
  onRegisterExportHandlers,
}: CustomBossReportBuilderProps) {
  const { user: sessionUser } = useSession();
  const [selectedIds, setSelectedIds] = useState<ReportSectionItemId[]>(() => {
    if (typeof window === 'undefined') return DEFAULT_SELECTED;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_SELECTED);
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        const valid = parsed.filter((id): id is ReportSectionItemId =>
          REPORT_ITEMS.some((item) => item.id === id),
        );
        if (valid.length > 0) return valid;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SELECTED;
  });

  const [customPresets, setCustomPresets] = useState<SavedReportPreset[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY_PRESETS);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedReportPreset[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [presetNameInput, setPresetNameInput] = useState('');
  const [showPresetForm, setShowPresetForm] = useState(false);

  // Connected data state (GA4 + Google Ads + GSC/SEO)
  const [m02Data, setM02Data] = useState<M02TrafficInteractionDto | null>(null);
  const [m03Data, setM03Data] = useState<M03AdsSeoDashboardDto | null>(null);
  const [loadingSources, setLoadingSources] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);

  // Generated Full Report state
  const [selectorExpanded, setSelectorExpanded] = useState(false);
  const [reportGenerated, setReportGenerated] = useState(true);
  const [reportTitle, setReportTitle] = useState(
    'BÁO CÁO TỔNG HỢP HIỆU SUẤT MARKETING & KINH DOANH',
  );
  const [recipientLine, setRecipientLine] = useState('Ban Giám đốc Công ty TNHH Điện tử Viễn thông Toàn Trung');
  const [mktAdditionalNotes, setMktAdditionalNotes] = useState('');
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [exportedNotice, setExportedNotice] = useState<string | null>(null);
  const reportDocRef = useRef<HTMLDivElement | null>(null);

  const fetchConnectedSources = useCallback(async () => {
    setSourceError(null);
    const baseParams = new URLSearchParams({
      view: 'spec',
      websiteId: scope.websiteId || 'all',
      preset: scope.preset || '30D',
    });
    if (scope.preset === 'CUSTOM' && scope.from && scope.to) {
      baseParams.set('from', scope.from);
      baseParams.set('to', scope.to);
    }

    const m02Params = new URLSearchParams(baseParams);
    m02Params.set('page', '1');
    m02Params.set('pageSize', '25');
    m02Params.set('adsPage', '1');
    m02Params.set('adsPageSize', '30');
    m02Params.set('adsScope', scope.websiteId && scope.websiteId !== 'all' ? 'website' : 'all');

    const m03Params = new URLSearchParams(baseParams);
    m03Params.set('page', '1');
    m03Params.set('pageSize', '25');
    m03Params.set('contentPage', '1');
    m03Params.set('minImpr', '50');
    m03Params.set('maxCtr', '3');

    const m02Url = `/api/v1/tracking?${m02Params.toString()}`;
    const m03Url = `/api/v1/ads?${m03Params.toString()}`;
    const cachedM02 = peekApiCacheEntry<M02TrafficInteractionDto>(m02Url);
    const cachedM03 = peekApiCacheEntry<M03AdsSeoDashboardDto>(m03Url);
    if (cachedM02) setM02Data(cachedM02.data);
    if (cachedM03) setM03Data(cachedM03.data);
    if (cachedM02?.isFresh && cachedM03?.isFresh) {
      setLoadingSources(false);
      return;
    }
    if (!cachedM02 && !cachedM03) {
      setLoadingSources(true);
    }

    try {
      const [resM02, resM03] = await Promise.allSettled([
        apiRequest<M02TrafficInteractionDto>(m02Url),
        apiRequest<M03AdsSeoDashboardDto>(m03Url),
      ]);
      if (resM02.status === 'fulfilled') setM02Data(resM02.value);
      if (resM03.status === 'fulfilled') setM03Data(resM03.value);
      if (resM02.status === 'rejected' && resM03.status === 'rejected') {
        setSourceError('Không thể tải dữ liệu kết nối GA4 / Google Ads / Search Console lúc này.');
      }
    } catch {
      setSourceError('Lỗi kết nối khi đồng bộ số liệu GA4 / Google Ads / Search Console.');
    } finally {
      setLoadingSources(false);
    }
  }, [scope.websiteId, scope.preset, scope.from, scope.to]);

  useEffect(() => {
    void fetchConnectedSources();
  }, [fetchConnectedSources]);

  const persistSelected = (next: ReportSectionItemId[]) => {
    setSelectedIds(next);
    try {
      window.localStorage.setItem(STORAGE_KEY_SELECTED, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const toggleItem = (id: ReportSectionItemId) => {
    if (selectedIds.includes(id)) {
      persistSelected(selectedIds.filter((item) => item !== id));
    } else {
      persistSelected([...selectedIds, id]);
    }
  };

  const toggleGroupAll = (groupId: SourceGroupId) => {
    const groupItemIds = REPORT_ITEMS.filter((i) => i.group === groupId).map((i) => i.id);
    const allChecked = groupItemIds.every((id) => selectedIds.includes(id));
    if (allChecked) {
      persistSelected(selectedIds.filter((id) => !groupItemIds.includes(id)));
    } else {
      const next = [...selectedIds];
      for (const id of groupItemIds) {
        if (!next.includes(id)) next.push(id);
      }
      persistSelected(next);
    }
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= selectedIds.length) return;
    const next = [...selectedIds];
    [next[index], next[target]] = [next[target], next[index]];
    persistSelected(next);
  };

  const applyPreset = (preset: SavedReportPreset) => {
    persistSelected(preset.items);
  };

  const handleSavePreset = () => {
    const trimmed = presetNameInput.trim();
    if (!trimmed || selectedIds.length === 0) return;
    const nextPreset: SavedReportPreset = {
      id: `custom_${Date.now()}`,
      name: trimmed,
      items: [...selectedIds],
    };
    const nextList = [nextPreset, ...customPresets].slice(0, 12);
    setCustomPresets(nextList);
    try {
      window.localStorage.setItem(STORAGE_KEY_PRESETS, JSON.stringify(nextList));
    } catch {
      // ignore
    }
    setPresetNameInput('');
    setShowPresetForm(false);
  };

  const handleDeletePreset = (id: string) => {
    const nextList = customPresets.filter((p) => p.id !== id);
    setCustomPresets(nextList);
    try {
      window.localStorage.setItem(STORAGE_KEY_PRESETS, JSON.stringify(nextList));
    } catch {
      // ignore
    }
  };

  // Derived real metrics across all 4 sources
  const crmReceived = data.metrics.receivedLeadCount ?? data.metrics.totalLeadCount;
  const crmValid = data.metrics.validLeadCount;
  const crmQuoted = data.periodBreakdown?.totals.quotedLeadCount ?? data.metrics.waitingQuoteCount;
  const crmOverdue = data.metrics.overdueQuoteCount;
  const crmWon = data.metrics.wonLeadCount;
  const crmWinRate = data.metrics.winRatePct;
  const crmAdCost = data.metrics.adCost ?? data.metrics.attributedAdCost ?? null;
  const crmAdLeads = data.metrics.validAttributedAdLeadCount ?? data.metrics.validAdLeadCount ?? 0;
  const crmCpl = data.metrics.costPerValidAdLead;

  const activeProducts = useMemo(() => {
    const source =
      data.tables.byProductCatalog && data.tables.byProductCatalog.length > 0
        ? data.tables.byProductCatalog
        : data.tables.byProduct;
    return source
      .filter((row) => row.leadCount > 0)
      .sort((a, b) => b.leadCount - a.leadCount);
  }, [data.tables.byProductCatalog, data.tables.byProduct]);

  const ga4Metrics = m02Data?.metrics ?? null;
  const ga4Channels = useMemo(() => m02Data?.charts?.channelRows ?? [], [m02Data]);
  const ga4LandingPages = useMemo(
    () => (m02Data?.tables?.landingPageRows?.rows ?? []).slice(0, 15),
    [m02Data],
  );
  const ga4Interactions = useMemo(() => m02Data?.tables?.interactionRows ?? [], [m02Data]);
  const ga4Devices = useMemo(() => m02Data?.charts?.deviceRows ?? [], [m02Data]);
  const ga4Geo = useMemo(() => (m02Data?.charts?.geoRows ?? []).slice(0, 10), [m02Data]);

  const adsSection = m02Data?.ads ?? null;
  const adsMetrics = adsSection?.metrics ?? null;
  const adsCampaigns = useMemo(() => {
    if (adsSection?.campaigns?.rows && adsSection.campaigns.rows.length > 0) {
      return adsSection.campaigns.rows;
    }
    return (data.tables.byCampaign ?? []).map((c) => {
      const safeCost = c.adCost ?? 0;
      const validLeads = c.validAttributedAdLeadCount ?? 0;
      return {
        campaignId: c.campaignId,
        campaignName: c.campaignName,
        status: 'ENABLED',
        channelType: null,
        currency: 'VND',
        cost: safeCost,
        impressions: c.impressions,
        clicks: c.clicks,
        ctrPct: c.impressions > 0 ? Number(((c.clicks / c.impressions) * 100).toFixed(2)) : null,
        avgCpc: c.clicks > 0 ? Math.round(safeCost / c.clicks) : null,
        conversions: 0,
        costPerConversion: null,
        attributedLeadCount: c.receivedLeadCount ?? 0,
        validAttributedLeadCount: validLeads,
        wonAttributedLeadCount: c.wonLeadCount ?? 0,
        costPerValidLead: validLeads > 0 ? Math.round(safeCost / validLeads) : null,
        attributionStatus: 'RECONCILED' as const,
        attributionNote: '',
      };
    });
  }, [adsSection, data.tables.byCampaign]);

  const adsSearchTerms = useMemo(
    () => (adsSection?.breakdowns?.searchTerms ?? []).slice(0, 15),
    [adsSection],
  );
  const adsLandingPages = useMemo(
    () => (adsSection?.breakdowns?.landingPages ?? []).slice(0, 15),
    [adsSection],
  );

  const seoMetrics = m03Data?.seo?.metrics ?? null;
  const seoComparison = m03Data?.seo?.comparison ?? null;
  const seoQueries = useMemo(
    () => (m03Data?.seo?.tables?.queries?.rows ?? []).slice(0, 15),
    [m03Data],
  );
  const seoPages = useMemo(
    () => (m03Data?.seo?.tables?.pages?.rows ?? []).slice(0, 15),
    [m03Data],
  );
  const seoOpportunities = useMemo(
    () => (m03Data?.seo?.charts?.opportunityQueries ?? []).slice(0, 12),
    [m03Data],
  );

  // Live metric hint for each checkbox item
  const itemLiveHints = useMemo<Record<ReportSectionItemId, string>>(() => {
    const effAdsCost = adsMetrics?.cost ?? crmAdCost;
    return {
      ga4_kpi: ga4Metrics?.sessions != null ? `${fmtNum(ga4Metrics.sessions)} phiên` : 'Chờ GA4',
      ga4_channels: `${ga4Channels.length} kênh`,
      ga4_landing_pages: `${ga4LandingPages.length} trang`,
      ga4_interactions: `${ga4Interactions.length} sự kiện`,
      ga4_devices_geo: `${ga4Devices.length} thiết bị · ${ga4Geo.length} KV`,
      ads_kpi: effAdsCost != null ? fmtVnd(effAdsCost) : 'Chờ Ads',
      ads_campaigns: `${adsCampaigns.length} chiến dịch`,
      ads_search_terms: `${adsSearchTerms.length} truy vấn`,
      ads_landing_pages: `${adsLandingPages.length} URL`,
      seo_kpi: seoMetrics?.organicSearchClicks != null ? `${fmtNum(seoMetrics.organicSearchClicks)} clicks` : 'Chờ GSC',
      seo_queries: `${seoQueries.length} từ khóa`,
      seo_pages: `${seoPages.length} trang SEO`,
      seo_opportunities: `${seoOpportunities.length} cơ hội`,
      crm_kpi: `${fmtNum(crmReceived)} Lead · ${fmtNum(crmWon)} chốt`,
      crm_websites: `${data.tables.byWebsite.length} nguồn`,
      crm_channels: `${data.tables.byChannel.length} kênh`,
      crm_products: `${activeProducts.length} SP phát sinh`,
      crm_sales: `${data.tables.bySales.length} NVKD`,
      exec_insights: 'Tự động viết',
    };
  }, [
    ga4Metrics,
    ga4Channels.length,
    ga4LandingPages.length,
    ga4Interactions.length,
    ga4Devices.length,
    ga4Geo.length,
    adsMetrics,
    crmAdCost,
    adsCampaigns.length,
    adsSearchTerms.length,
    adsLandingPages.length,
    seoMetrics,
    seoQueries.length,
    seoPages.length,
    seoOpportunities.length,
    crmReceived,
    crmWon,
    data.tables.byWebsite.length,
    data.tables.byChannel.length,
    activeProducts.length,
    data.tables.bySales.length,
  ]);

  // Connection status indicators
  const ga4Connected = ga4Metrics != null && (ga4Metrics.sessions != null || ga4Metrics.users != null);
  const adsConnected = adsSection?.status === 'CONNECTED' || adsCampaigns.length > 0 || (crmAdCost ?? 0) > 0;
  const seoConnected =
    seoMetrics != null &&
    (seoMetrics.organicSearchClicks != null || seoMetrics.organicSearchImpressions != null);

  // Auto-generated Executive Summary sentences based ONLY on checked sources
  const executiveSummaryBullets = useMemo(() => {
    const bullets: string[] = [];
    const hasGa4 = selectedIds.some((id) => id.startsWith('ga4_'));
    const hasAds = selectedIds.some((id) => id.startsWith('ads_'));
    const hasSeo = selectedIds.some((id) => id.startsWith('seo_'));
    const hasCrm = selectedIds.some((id) => id.startsWith('crm_'));

    if (hasGa4) {
      if (ga4Connected && ga4Metrics) {
        bullets.push(
          `Lưu lượng Website (GA4): Hệ thống ghi nhận ${fmtNum(ga4Metrics.sessions)} phiên truy cập từ ${fmtNum(ga4Metrics.users)} người dùng (${fmtNum(ga4Metrics.newUsers)} người dùng mới), tổng ${fmtNum(ga4Metrics.pageViews)} lượt xem trang với tỷ lệ tương tác đạt ${fmtPct(ga4Metrics.engagementRatePct)}.`,
        );
      } else {
        bullets.push(
          'Lưu lượng Website (GA4): Chưa có số liệu đồng bộ trong kỳ báo cáo đang chọn (kiểm tra kết nối GA4 ở mục Chiến dịch).',
        );
      }
    }

    if (hasAds) {
      const cost = adsMetrics?.cost ?? crmAdCost;
      const clicks = adsMetrics?.clicks;
      const ctr = adsMetrics?.ctrPct;
      const cpl = adsMetrics?.costPerValidLead ?? crmCpl;
      if (adsConnected && (cost != null || clicks != null)) {
        bullets.push(
          `Hiệu suất Google Ads: Tổng chi phí quảng cáo đạt ${fmtVnd(cost)} với ${fmtNum(clicks)} lượt nhấp (CTR ${fmtPct(ctr)}), thu về ${fmtNum(adsMetrics?.validAttributedLeadCount ?? crmAdLeads)} Lead hợp lệ đối soát — chi phí trên mỗi Lead hợp lệ (CPL) đạt ${fmtVnd(cpl)}.`,
        );
      } else {
        bullets.push(
          'Hiệu suất Google Ads: Chưa ghi nhận chi phí quảng cáo phát sinh trong phạm vi thời gian đã chọn.',
        );
      }
    }

    if (hasSeo) {
      if (seoConnected && seoMetrics) {
        const deltaStr =
          seoComparison?.clickChangePct != null
            ? ` (${seoComparison.clickChangePct >= 0 ? '+' : ''}${seoComparison.clickChangePct.toFixed(1)}% so với kỳ trước)`
            : '';
        bullets.push(
          `Hiệu suất SEO tự nhiên (Search Console): Đạt ${fmtNum(seoMetrics.organicSearchClicks)} lượt nhấp tự nhiên${deltaStr} trên ${fmtNum(seoMetrics.organicSearchImpressions)} lượt hiển thị (CTR ${fmtPct(seoMetrics.organicSearchCtrPct)}, vị trí trung bình ${fmtDec(seoMetrics.averageSearchPosition, 1)}).`,
        );
      } else {
        bullets.push(
          'Hiệu suất SEO tự nhiên (Search Console): Chưa có dữ liệu tìm kiếm tự nhiên trong kỳ đang chọn.',
        );
      }
    }

    if (hasCrm) {
      bullets.push(
        `Kết quả Quản lí khách & Kinh doanh (CRM): Tiếp nhận ${fmtNum(crmReceived)} hồ sơ khách hàng, trong đó ${fmtNum(crmValid)} Lead hợp lệ, đã gửi báo giá ${fmtNum(crmQuoted)} hồ sơ và chốt thành công ${fmtNum(crmWon)} đơn hàng (tỷ lệ chốt ${fmtPct(crmWinRate)}).`,
      );
    }

    return bullets;
  }, [
    selectedIds,
    ga4Connected,
    ga4Metrics,
    adsConnected,
    adsMetrics,
    crmAdCost,
    crmCpl,
    crmAdLeads,
    seoConnected,
    seoMetrics,
    seoComparison,
    crmReceived,
    crmValid,
    crmQuoted,
    crmWon,
    crmWinRate,
  ]);

  // Auto-generated highlights, warnings & action plan
  const autoAnalysis = useMemo(() => {
    const highlights: string[] = [];
    const warnings: string[] = [];
    const actions: string[] = [];

    const topChannel = [...data.tables.byChannel].sort((a, b) => b.validCount - a.validCount)[0];
    if (topChannel && topChannel.validCount > 0) {
      highlights.push(
        `Kênh dẫn đầu về Lead hợp lệ là "${topChannel.channel}" với ${fmtNum(topChannel.validCount)} Lead (${fmtNum(topChannel.wonCount)} đơn chốt).`,
      );
    }
    const topProduct = activeProducts[0];
    if (topProduct) {
      highlights.push(
        `Nhóm sản phẩm được khách hàng quan tâm nhất kỳ này là "${topProduct.productName}" với ${fmtNum(topProduct.leadCount)} lượt hỏi giá.`,
      );
    }
    const topCampaign = [...adsCampaigns].sort((a, b) => b.clicks - a.clicks)[0];
    if (topCampaign && topCampaign.clicks > 0) {
      highlights.push(
        `Chiến dịch Google Ads thu hút nhiều lượt nhấp nhất là "${topCampaign.campaignName}" (${fmtNum(topCampaign.clicks)} clicks, chi phí ${fmtVnd(topCampaign.cost)}).`,
      );
    }
    const topSeoQuery = seoQueries[0];
    if (topSeoQuery && topSeoQuery.clicks > 0) {
      highlights.push(
        `Từ khóa SEO đóng góp traffic cao nhất là "${topSeoQuery.key}" với ${fmtNum(topSeoQuery.clicks)} lượt nhấp (vị trí TB ${fmtDec(topSeoQuery.averagePosition, 1)}).`,
      );
    }

    if (crmOverdue > 0) {
      warnings.push(
        `Hiện có ${fmtNum(crmOverdue)} hồ sơ khách hàng quá hạn >7 ngày chưa cập nhật báo giá — cần đội Kinh doanh rà soát và xử lý ngay để tránh rơi khách.`,
      );
      actions.push('Rà soát danh sách Lead quá hạn >7 ngày, phân công lại hoặc chốt trạng thái dứt điểm trong tuần.');
    }
    if ((data.dataQuality?.missingWebsiteCount ?? 0) > 0) {
      warnings.push(
        `Có ${fmtNum(data.dataQuality?.missingWebsiteCount)} hồ sơ khách hàng chưa gắn Website nguồn — team MKT cần gắn tên miền để đối soát chính xác hiệu quả 4 Website.`,
      );
      actions.push('Team MKT phân bổ đầy đủ nguồn Website cho các Lead phát sinh từ Zalo/Hotline/Nhập tay.');
    }
    if (seoOpportunities.length > 0) {
      warnings.push(
        `Phát hiện ${seoOpportunities.length} từ khóa SEO có lượng hiển thị cao nhưng CTR thấp (<3%) — đang bỏ lỡ lượng khách tìm kiếm miễn phí.`,
      );
      actions.push(
        `Tối ưu lại Tiêu đề SEO (Title) và Mô tả (Meta Description) cho nhóm từ khóa cơ hội dẫn đầu như "${seoOpportunities[0].query}".`,
      );
    }
    if (adsCampaigns.some((c) => c.cost > 0 && c.validAttributedLeadCount === 0)) {
      warnings.push(
        'Một số chiến dịch Google Ads có phát sinh chi phí nhưng chưa ghi nhận Lead hợp lệ đối soát — cần kiểm tra lại từ khóa phủ định và trang đích.',
      );
      actions.push('Kiểm tra báo cáo Cụm từ tìm kiếm (Search Terms) để loại trừ từ khóa rác và tối ưu ngân sách về chiến dịch có CPL tốt.');
    }
    if (actions.length === 0) {
      actions.push('Duy trì ngân sách vào các chiến dịch/kênh mang lại Lead hợp lệ tốt nhất và theo dõi sát tỷ lệ chốt tuần tới.');
    }

    return { highlights, warnings, actions };
  }, [
    data.tables.byChannel,
    data.dataQuality?.missingWebsiteCount,
    activeProducts,
    adsCampaigns,
    seoQueries,
    crmOverdue,
    seoOpportunities,
  ]);

  const filteredItemsByGroup = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SOURCE_GROUPS.map((group) => ({
      ...group,
      items: REPORT_ITEMS.filter(
        (item) =>
          item.group === group.id &&
          (!q ||
            item.label.toLowerCase().includes(q) ||
            item.shortDesc.toLowerCase().includes(q) ||
            group.badge.toLowerCase().includes(q)),
      ),
    })).filter((g) => g.items.length > 0);
  }, [searchQuery]);

  const handleGenerateReport = () => {
    if (selectedIds.length === 0) return;
    setReportGenerated(true);
    setSelectorExpanded(false);
    setTimeout(() => {
      reportDocRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const buildComputedContext = (): BossReportComputedContext => ({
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
    crmAdLeads,
    crmCpl,
    activeProducts,
    autoAnalysis,
    mktAdditionalNotes,
  });

  const handleDownloadWord = () => {
    const htmlDoc = buildExecutiveWordOrPdfHtml({
      mode: 'word',
      reportTitle,
      recipientLine,
      user,
      executiveSummaryBullets,
      selectedIds,
      ctx: buildComputedContext(),
    });
    const blob = new Blob(['\uFEFF' + htmlDoc], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Bao_cao_ToanTrung_${data.scope.startDate}_${data.scope.endDate}.doc`;
    a.click();
    URL.revokeObjectURL(url);
    setExportedNotice('Đã tải file Word (.doc) chuẩn điều hành.');
    setTimeout(() => setExportedNotice(null), 3500);
  };

  const handleDownloadPdf = async () => {
    setExportedNotice('Đang tạo tệp PDF chuẩn A4...');
    try {
      const payload = buildBossReportPdfPayload({
        reportTitle,
        recipientLine,
        user,
        executiveSummaryBullets,
        selectedIds,
        ctx: buildComputedContext(),
      });
      await downloadCustomReportPdf(payload, sessionUser?.csrfToken);
      setExportedNotice('Đã tải tệp PDF (.pdf) chuẩn khổ A4.');
    } catch (err) {
      setExportedNotice(err instanceof Error ? err.message : 'Không thể xuất tệp PDF lúc này.');
    }
    setTimeout(() => setExportedNotice(null), 4000);
  };

  const handleCopyFullArticle = async () => {
    const lines: string[] = [
      'CÔNG TY TNHH ĐIỆN TỬ VIỄN THÔNG TOÀN TRUNG',
      reportTitle.toUpperCase(),
      `Kính gửi: ${recipientLine}`,
      `Phạm vi: ${data.scope.websiteLabel} | Kỳ báo cáo: ${formatDateVi(data.scope.startDate)} - ${formatDateVi(data.scope.endDate)}`,
      `Người lập: ${user?.fullName || 'Team Marketing'} | Ngày lập: ${new Date().toLocaleDateString('vi-VN')}`,
      '',
      '=== TÓM TẮT ĐIỀU HÀNH ===',
      ...executiveSummaryBullets.map((b) => `- ${b}`),
      '',
    ];

    selectedIds.forEach((id, idx) => {
      const roman = ROMAN_NUMERALS[idx] ?? String(idx + 1);
      const item = REPORT_ITEMS.find((i) => i.id === id);
      if (!item) return;
      lines.push(`PHẦN ${roman}. ${item.label.toUpperCase()}`);
      if (id === 'ga4_kpi' && ga4Metrics) {
        lines.push(
          `  - Người dùng: ${fmtNum(ga4Metrics.users)} | Người dùng mới: ${fmtNum(ga4Metrics.newUsers)} | Phiên: ${fmtNum(ga4Metrics.sessions)} | Lượt xem: ${fmtNum(ga4Metrics.pageViews)} | Tỷ lệ tương tác: ${fmtPct(ga4Metrics.engagementRatePct)}`,
        );
      } else if (id === 'ads_kpi') {
        lines.push(
          `  - Chi phí Ads: ${fmtVnd(adsMetrics?.cost ?? crmAdCost)} | Clicks: ${fmtNum(adsMetrics?.clicks)} | Hiển thị: ${fmtNum(adsMetrics?.impressions)} | CTR: ${fmtPct(adsMetrics?.ctrPct)} | CPC: ${fmtVnd(adsMetrics?.avgCpc)} | CPL: ${fmtVnd(adsMetrics?.costPerValidLead ?? crmCpl)}`,
        );
      } else if (id === 'seo_kpi' && seoMetrics) {
        lines.push(
          `  - Clicks SEO: ${fmtNum(seoMetrics.organicSearchClicks)} | Hiển thị: ${fmtNum(seoMetrics.organicSearchImpressions)} | CTR: ${fmtPct(seoMetrics.organicSearchCtrPct)} | Vị trí TB: ${fmtDec(seoMetrics.averageSearchPosition, 1)} | Lead SEO: ${fmtNum(seoMetrics.organicValidLeadCount)}`,
        );
      } else if (id === 'crm_kpi') {
        lines.push(
          `  - Tiếp nhận: ${fmtNum(crmReceived)} | Hợp lệ: ${fmtNum(crmValid)} | Đã báo giá: ${fmtNum(crmQuoted)} | Quá hạn >7d: ${fmtNum(crmOverdue)} | Chốt: ${fmtNum(crmWon)} | Tỷ lệ chốt: ${fmtPct(crmWinRate)}`,
        );
      } else if (id === 'exec_insights') {
        autoAnalysis.highlights.forEach((h) => lines.push(`  [+] ${h}`));
        autoAnalysis.warnings.forEach((w) => lines.push(`  [!] ${w}`));
        autoAnalysis.actions.forEach((a) => lines.push(`  [->] ${a}`));
        if (mktAdditionalNotes.trim()) lines.push(`  Ghi chú MKT: ${mktAdditionalNotes.trim()}`);
      } else {
        lines.push(`  (Chi tiết bảng dữ liệu nằm trong bản in / file Word đính kèm — ${itemLiveHints[id]})`);
      }
      lines.push('');
    });

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2500);
    } catch {
      // ignore
    }
  };

  const buildSelectedTableBlocks = (): Array<{
    title: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  }> => {
    const blocks: Array<{
      title: string;
      headers: string[];
      rows: Array<Array<string | number>>;
    }> = [];
    for (const id of selectedIds) {
      if (id === 'ga4_channels') {
        blocks.push({
          title: 'KÊNH TRUY CẬP GA4',
          headers: ['Kênh', 'Phiên', 'Phiên tương tác', 'Tỷ lệ tương tác', 'Lead hợp lệ'],
          rows: ga4Channels.map((r) => [
            r.channelLabel,
            r.sessions,
            r.engagedSessions ?? '',
            fmtPct(r.engagementRatePct),
            r.validLeadCount,
          ]),
        });
      }
      if (id === 'ads_campaigns') {
        blocks.push({
          title: 'CHIẾN DỊCH GOOGLE ADS',
          headers: ['Chiến dịch', 'Chi phí', 'Clicks', 'Hiển thị', 'CTR', 'CPC', 'Chuyển đổi', 'Lead hợp lệ', 'CPL'],
          rows: adsCampaigns.map((c) => [
            c.campaignName,
            c.cost,
            c.clicks,
            c.impressions,
            fmtPct(c.ctrPct),
            c.avgCpc ?? '',
            c.conversions,
            c.validAttributedLeadCount,
            c.costPerValidLead ?? '',
          ]),
        });
      }
      if (id === 'seo_queries') {
        blocks.push({
          title: 'TOP TỪ KHÓA SEO (GSC)',
          headers: ['Từ khóa', 'Clicks', 'Hiển thị', 'CTR', 'Vị trí TB'],
          rows: seoQueries.map((q) => [
            q.key,
            q.clicks,
            q.impressions,
            fmtPct(q.ctrPct),
            fmtDec(q.averagePosition, 1),
          ]),
        });
      }
      if (id === 'crm_websites') {
        blocks.push({
          title: 'HIỆU SUẤT 4 WEBSITE NGUỒN',
          headers: ['Website', 'Tiếp nhận', 'Hợp lệ', 'Chi phí Ads', 'Lead Ads', 'Chốt'],
          rows: data.tables.byWebsite.map((w) => [
            w.website,
            w.leadCount,
            w.validCount,
            w.adCost ?? '',
            w.adLeadCount,
            w.wonCount,
          ]),
        });
      }
      if (id === 'crm_products') {
        blocks.push({
          title: 'SẢN PHẨM CÓ PHÁT SINH',
          headers: ['Sản phẩm', 'Lead', 'Hợp lệ', 'Đã báo giá', 'Chốt'],
          rows: activeProducts.map((p) => [
            p.productName,
            p.leadCount,
            p.validCount,
            p.quotedCount,
            p.wonCount,
          ]),
        });
      }
      if (id === 'crm_sales') {
        blocks.push({
          title: 'HIỆU SUẤT KINH DOANH',
          headers: ['NVKD', 'Lead', 'Hợp lệ', 'Đã báo giá', 'Quá hạn >7d', 'Chốt', 'Tỷ lệ chốt'],
          rows: data.tables.bySales.map((s) => [
            s.salesName,
            s.leadCount,
            s.validCount,
            s.quotedCount,
            s.overdueCount,
            s.wonCount,
            fmtPct(s.validCount > 0 ? (s.wonCount / s.validCount) * 100 : null),
          ]),
        });
      }
    }
    return blocks;
  };

  const handleOpenGoogleSheets = async () => {
    const cleanTsvCell = (val: string | number) =>
      String(val ?? '')
        .replace(/[\t\r\n]+/g, ' ')
        .trim();
    const tsvRows: string[] = [
      [reportTitle, data.scope.websiteLabel, `${data.scope.startDate} -> ${data.scope.endDate}`]
        .map(cleanTsvCell)
        .join('\t'),
      '',
    ];
    for (const block of buildSelectedTableBlocks()) {
      tsvRows.push(cleanTsvCell(block.title));
      tsvRows.push(block.headers.map(cleanTsvCell).join('\t'));
      for (const r of block.rows) {
        tsvRows.push(r.map(cleanTsvCell).join('\t'));
      }
      tsvRows.push('');
    }
    const copied = await openGoogleSheetsWithTsv(tsvRows.join('\r\n'));
    setExportedNotice(
      copied
        ? 'Đã mở Google Sheets mới & chép sẵn bảng số liệu — bấm Ctrl + V để dán ngay!'
        : 'Đã mở Google Sheets mới kèm dữ liệu tạm — bấm Ctrl + V để dán.',
    );
    setTimeout(() => setExportedNotice(null), 4500);
  };

  const exportHandlersRef = useRef<ComposerExportHandlers>({});
  exportHandlersRef.current = {
    exportWord: handleDownloadWord,
    exportGoogleSheet: handleOpenGoogleSheets,
    exportPdf: handleDownloadPdf,
  };

  useEffect(() => {
    if (!onRegisterExportHandlers) return;
    onRegisterExportHandlers({
      wordLabel: 'Xuất file Word (.doc)',
      wordExtension: 'DOC',
      exportWord: () => exportHandlersRef.current.exportWord?.(),
      exportGoogleSheet: () => exportHandlersRef.current.exportGoogleSheet?.(),
      exportPdf: () => exportHandlersRef.current.exportPdf?.(),
    });
    return () => {
      onRegisterExportHandlers(null);
    };
  }, [onRegisterExportHandlers]);

  return (
    <div className="space-y-4">
      {/* ======================= THANH ĐIỀU KHIỂN THỐNG NHẤT & BẢNG CHỌN (ẨN KHI IN) ======================= */}
      <div className="print:hidden space-y-3.5">
        <div className="rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#0F275C]/10 text-[#0F275C] grid place-items-center shrink-0">
                <Layers className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    Báo cáo điều hành Ban Giám đốc
                  </h2>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] font-semibold text-emerald-800">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>{selectedIds.length} phần dữ liệu thực tế</span>
                  </span>
                  {exportedNotice && (
                    <span className="text-[11px] font-semibold text-[#0F275C] bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
                      {exportedNotice}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Chỉnh sửa trực tiếp tiêu đề trên trang giấy bên dưới · Xuất Word / Google Sheets / PDF tại nút <strong className="text-slate-700">⋯</strong> góc trên.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setSelectorExpanded((prev) => !prev)}
                className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-semibold transition ${
                  selectorExpanded
                    ? 'border-[#0F275C] bg-[#0F275C] text-white'
                    : 'border-[#0F275C]/25 bg-[#0F275C]/5 hover:bg-[#0F275C]/10 text-[#0F275C]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{selectorExpanded ? 'Thu gọn bố cục' : `Tùy chỉnh bố cục (${selectedIds.length})`}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyFullArticle()}
                className="h-8 inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
              >
                {copiedNotice ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <ClipboardCopy className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>{copiedNotice ? 'Đã chép bài' : 'Chép văn bản'}</span>
              </button>
              <button
                type="button"
                onClick={() => void fetchConnectedSources()}
                disabled={loadingSources}
                aria-label="Đồng bộ lại nguồn dữ liệu"
                title="Đồng bộ lại GA4 / Google Ads / Search Console"
                className="h-8 w-8 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 grid place-items-center transition disabled:opacity-60"
              >
                {loadingSources ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F275C]" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {sourceError && (
            <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {sourceError}
            </div>
          )}
        </div>

        {/* Giao diện 2 cột thu gọn: chỉ mở rộng khi bấm "Tùy chỉnh bố cục" */}
        {selectorExpanded && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* Cột trái 7/12: Các ô tích chọn đọc từ GA4 / Ads / SEO / CRM */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs flex flex-col">
            <div className="px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                1. Tích chọn số liệu đưa vào báo cáo
              </span>
              <div className="relative w-full sm:w-60">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm GA4, Ads, SEO, Sản phẩm..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-[#0F275C] focus:ring-2 focus:ring-[#0F275C]/15"
                />
              </div>
            </div>

            <div className="p-3 space-y-2.5 max-h-[340px] overflow-y-auto">
              {filteredItemsByGroup.map((group) => {
                const groupItemIds = group.items.map((i) => i.id);
                const checkedCount = groupItemIds.filter((id) => selectedIds.includes(id)).length;
                const allChecked = checkedCount === groupItemIds.length && groupItemIds.length > 0;
                return (
                  <div key={group.id} className="rounded-xl border border-slate-200/80 overflow-hidden">
                    <div className="px-3 py-1.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${group.badgeClass}`}>
                          {group.badge}
                        </span>
                        <span className="text-xs font-bold text-slate-800 truncate">{group.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleGroupAll(group.id)}
                        className="text-[11px] font-semibold text-[#0F275C] hover:underline shrink-0"
                      >
                        {allChecked ? 'Bỏ chọn' : `Chọn hết (${groupItemIds.length})`}
                      </button>
                    </div>
                    <div className="p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {group.items.map((item) => {
                        const checked = selectedIds.includes(item.id);
                        return (
                          <label
                            key={item.id}
                            title={item.shortDesc}
                            className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer transition ${
                              checked
                                ? 'border-[#0F275C]/40 bg-[#0F275C]/[0.05]'
                                : 'border-slate-200/70 hover:border-slate-300 bg-white'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleItem(item.id)}
                                className="w-3.5 h-3.5 rounded border-slate-300 text-[#0F275C] focus:ring-[#0F275C] shrink-0"
                              />
                              <span className="text-xs font-semibold text-slate-800 truncate">
                                {item.label}
                              </span>
                            </div>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-600 tabular-nums shrink-0">
                              {itemLiveHints[item.id]}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Cột phải 5/12: Bố cục bài báo cáo đã chọn + Lưu mẫu + Nút Tạo Full Bài Báo Cáo */}
          <div className="lg:col-span-5 rounded-[14px] border border-slate-200 bg-white overflow-hidden shadow-2xs flex flex-col">
            <div className="px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                2. Bố cục bài báo cáo ({selectedIds.length} phần)
              </span>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => persistSelected([])}
                  className="text-[11px] font-semibold text-rose-600 hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  Xóa hết
                </button>
              )}
            </div>

            <div className="p-2.5 flex-1 space-y-1 max-h-[245px] overflow-y-auto">
              {selectedIds.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Hãy tích chọn ít nhất 1 mục số liệu ở cột bên trái để hệ thống lập bài báo cáo.
                </div>
              ) : (
                selectedIds.map((id, idx) => {
                  const def = REPORT_ITEMS.find((i) => i.id === id);
                  const grp = SOURCE_GROUPS.find((g) => g.id === def?.group);
                  if (!def || !grp) return null;
                  return (
                    <div
                      key={id}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50/50"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6 text-center text-[11px] font-bold text-[#0F275C] shrink-0">
                          {ROMAN_NUMERALS[idx] ?? idx + 1}.
                        </span>
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold shrink-0 ${grp.badgeClass}`}>
                          {grp.badge}
                        </span>
                        <span className="text-xs font-semibold text-slate-800 truncate">{def.label}</span>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 rounded hover:bg-slate-200/70 text-slate-500 disabled:opacity-30"
                          title="Đưa lên trên"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === selectedIds.length - 1}
                          className="p-1 rounded hover:bg-slate-200/70 text-slate-500 disabled:opacity-30"
                          title="Đưa xuống dưới"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleItem(id)}
                          className="p-1 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600"
                          title="Bỏ mục này"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-3.5 border-t border-slate-100 bg-slate-50/60 space-y-2.5">
              {showPresetForm ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={presetNameInput}
                    onChange={(e) => setPresetNameInput(e.target.value)}
                    placeholder="Tên mẫu (VD: Báo cáo Sếp thứ 2 hàng tuần)..."
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#0F275C]"
                  />
                  <button
                    type="button"
                    onClick={handleSavePreset}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900"
                  >
                    Lưu
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPresetForm(false)}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowPresetForm(true)}
                  disabled={selectedIds.length === 0}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-50"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-[#0F275C]" />
                  Lưu bộ chọn hiện tại làm mẫu dùng lại
                </button>
              )}

              <button
                type="button"
                onClick={handleGenerateReport}
                disabled={selectedIds.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F275C] hover:bg-[#16367d] text-white text-xs font-bold shadow-sm transition disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                Tạo bài báo cáo hoàn chỉnh ({selectedIds.length} phần)
              </button>
            </div>
          </div>
        </div>
        )}
      </div>

      {/* ======================= BÀI BÁO CÁO HOÀN CHỈNH NỘP SẾP ======================= */}
      {reportGenerated && selectedIds.length > 0 && (
        <div>
          {/* Khổ giấy A4 trình bày bài báo cáo hoàn chỉnh */}
          <CustomBossReportPaperView
            reportDocRef={reportDocRef}
            user={user}
            reportTitle={reportTitle}
            setReportTitle={setReportTitle}
            recipientLine={recipientLine}
            setRecipientLine={setRecipientLine}
            mktAdditionalNotes={mktAdditionalNotes}
            setMktAdditionalNotes={setMktAdditionalNotes}
            executiveSummaryBullets={executiveSummaryBullets}
            selectedIds={selectedIds}
            data={data}
            ga4Metrics={ga4Metrics}
            ga4Channels={ga4Channels}
            ga4LandingPages={ga4LandingPages}
            ga4Interactions={ga4Interactions}
            ga4Devices={ga4Devices}
            ga4Geo={ga4Geo}
            adsMetrics={adsMetrics}
            adsCampaigns={adsCampaigns}
            adsSearchTerms={adsSearchTerms}
            adsLandingPages={adsLandingPages}
            seoMetrics={seoMetrics}
            seoQueries={seoQueries}
            seoPages={seoPages}
            seoOpportunities={seoOpportunities}
            crmReceived={crmReceived}
            crmValid={crmValid}
            crmQuoted={crmQuoted}
            crmOverdue={crmOverdue}
            crmWon={crmWon}
            crmWinRate={crmWinRate}
            crmAdCost={crmAdCost}
            crmAdLeads={crmAdLeads}
            crmCpl={crmCpl}
            activeProducts={activeProducts}
            autoAnalysis={autoAnalysis}
          />
        </div>
      )}
    </div>
  );
}
