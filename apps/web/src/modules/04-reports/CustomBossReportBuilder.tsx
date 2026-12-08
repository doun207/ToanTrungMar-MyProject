'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileSpreadsheet,
  FileText,
  Layers,
  Loader2,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  M02TrafficInteractionDto,
  M03AdsSeoDashboardDto,
  M04ResultsReportDto,
} from '@toantrung/contracts';
import { apiRequest, peekApiCacheEntry } from '@/core/http/client';

interface ReportScopeInput {
  websiteId: string;
  preset: string;
  from?: string;
  to?: string;
}

interface ReportAuthorInput {
  fullName?: string | null;
  roleCode?: string | null;
}

interface CustomBossReportBuilderProps {
  data: M04ResultsReportDto;
  scope: ReportScopeInput;
  user?: ReportAuthorInput | null;
}

type SourceGroupId = 'ga4' | 'ads' | 'seo' | 'crm' | 'exec';

type ReportSectionItemId =
  | 'ga4_kpi'
  | 'ga4_channels'
  | 'ga4_landing_pages'
  | 'ga4_interactions'
  | 'ga4_devices_geo'
  | 'ads_kpi'
  | 'ads_campaigns'
  | 'ads_search_terms'
  | 'ads_landing_pages'
  | 'seo_kpi'
  | 'seo_queries'
  | 'seo_pages'
  | 'seo_opportunities'
  | 'crm_kpi'
  | 'crm_websites'
  | 'crm_channels'
  | 'crm_products'
  | 'crm_sales'
  | 'exec_insights';

interface ReportItemDefinition {
  id: ReportSectionItemId;
  group: SourceGroupId;
  label: string;
  shortDesc: string;
}

interface SavedReportPreset {
  id: string;
  name: string;
  items: ReportSectionItemId[];
  isBuiltin?: boolean;
}

const STORAGE_KEY_SELECTED = 'tt_m04_connected_boss_report_selected_v2';
const STORAGE_KEY_PRESETS = 'tt_m04_connected_boss_report_presets_v2';

const SOURCE_GROUPS: Array<{
  id: SourceGroupId;
  title: string;
  badge: string;
  badgeClass: string;
}> = [
  {
    id: 'ga4',
    title: '1. Google Analytics 4 (GA4 — Lưu lượng & Hành vi)',
    badge: 'GA4',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    id: 'ads',
    title: '2. Google Ads (Chi phí & Hiệu suất Quảng cáo)',
    badge: 'Google Ads',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    id: 'seo',
    title: '3. Google Search Console (SEO & Từ khóa tự nhiên)',
    badge: 'GSC / SEO',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    id: 'crm',
    title: '4. CRM Quản lí khách (Phễu Lead, Sản phẩm & Kinh doanh)',
    badge: 'CRM',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  {
    id: 'exec',
    title: '5. Tổng kết & Đề xuất điều hành',
    badge: 'Phân tích',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
  },
];

const REPORT_ITEMS: ReportItemDefinition[] = [
  // GA4
  {
    id: 'ga4_kpi',
    group: 'ga4',
    label: 'Chỉ số tổng quan GA4',
    shortDesc: 'Người dùng, Người dùng mới, Phiên, Lượt xem, Tỷ lệ tương tác, Form',
  },
  {
    id: 'ga4_channels',
    group: 'ga4',
    label: 'Hiệu suất kênh truy cập (GA4)',
    shortDesc: 'Phiên, Tỷ lệ tương tác & đối soát Lead theo từng kênh GA4',
  },
  {
    id: 'ga4_landing_pages',
    group: 'ga4',
    label: 'Top Trang đích (GA4)',
    shortDesc: 'Các trang đích thu hút nhiều phiên, người dùng mới & Lead nhất',
  },
  {
    id: 'ga4_interactions',
    group: 'ga4',
    label: 'Hành vi chuyển đổi (SĐT / Zalo / Form)',
    shortDesc: 'Thống kê lượt bấm nút gọi, Zalo và gửi biểu mẫu từ GA4',
  },
  {
    id: 'ga4_devices_geo',
    group: 'ga4',
    label: 'Thiết bị & Khu vực truy cập (GA4)',
    shortDesc: 'Phân bổ phiên theo Mobile/Desktop và tỉnh/thành phố',
  },
  // Google Ads
  {
    id: 'ads_kpi',
    group: 'ads',
    label: 'Chỉ số tổng quan Google Ads',
    shortDesc: 'Chi phí, Clicks, Hiển thị, CTR, CPC, Chuyển đổi, CPL thực tế',
  },
  {
    id: 'ads_campaigns',
    group: 'ads',
    label: 'Chi tiết Chiến dịch Google Ads',
    shortDesc: 'Bảng từng chiến dịch: chi phí, click, chuyển đổi & Lead đối soát',
  },
  {
    id: 'ads_search_terms',
    group: 'ads',
    label: 'Top Cụm từ tìm kiếm Ads (Search Terms)',
    shortDesc: 'Truy vấn thực tế khách hàng đã gõ trước khi nhấp quảng cáo',
  },
  {
    id: 'ads_landing_pages',
    group: 'ads',
    label: 'Hiệu suất Trang đích Google Ads',
    shortDesc: 'So sánh URL đích quảng cáo theo chi phí, CTR, CPC và chuyển đổi',
  },
  // GSC / SEO
  {
    id: 'seo_kpi',
    group: 'seo',
    label: 'Chỉ số tổng quan SEO (Search Console)',
    shortDesc: 'Clicks tự nhiên, Hiển thị, CTR, Vị trí trung bình & Lead SEO',
  },
  {
    id: 'seo_queries',
    group: 'seo',
    label: 'Top Từ khóa tìm kiếm SEO (GSC)',
    shortDesc: 'Từ khóa kéo traffic tự nhiên cao nhất và biến động so với kỳ trước',
  },
  {
    id: 'seo_pages',
    group: 'seo',
    label: 'Top Trang đích SEO (GSC)',
    shortDesc: 'Các bài viết / trang sản phẩm có lượng click SEO dẫn đầu',
  },
  {
    id: 'seo_opportunities',
    group: 'seo',
    label: 'Từ khóa cơ hội cần tối ưu CTR',
    shortDesc: 'Từ khóa hiển thị cao nhưng CTR còn thấp — cơ hội tăng traffic nhanh',
  },
  // CRM
  {
    id: 'crm_kpi',
    group: 'crm',
    label: 'Phễu Lead & Kết quả bán hàng (CRM)',
    shortDesc: 'Lead tiếp nhận, Hợp lệ, Đã báo giá, Quá hạn >7 ngày, Chốt & Tỷ lệ chốt',
  },
  {
    id: 'crm_websites',
    group: 'crm',
    label: 'Hiệu suất 4 Website nguồn',
    shortDesc: 'So sánh Lead, Chi phí Ads, CPL & đơn chốt giữa 4 tên miền',
  },
  {
    id: 'crm_channels',
    group: 'crm',
    label: 'Hiệu suất Kênh Marketing (CRM)',
    shortDesc: 'Phân bổ Lead theo Zalo, Hotline, Form Website, Facebook, Email...',
  },
  {
    id: 'crm_products',
    group: 'crm',
    label: 'Nhu cầu Sản phẩm có phát sinh',
    shortDesc: 'Top mặt hàng Toàn Trung khách hỏi giá và chốt đơn trong kỳ',
  },
  {
    id: 'crm_sales',
    group: 'crm',
    label: 'Hiệu suất Đội ngũ Kinh doanh',
    shortDesc: 'Tổng Lead phụ trách, Đã báo giá, Quá hạn và Tỷ lệ chốt từng NVKD',
  },
  // Executive
  {
    id: 'exec_insights',
    group: 'exec',
    label: 'Đánh giá, Cảnh báo & Đề xuất kỳ tới',
    shortDesc: 'Tự động tổng hợp điểm sáng, rủi ro cần xử lý và kế hoạch hành động',
  },
];

const BUILTIN_PRESETS: SavedReportPreset[] = [
  {
    id: 'full_boss',
    name: 'Báo cáo Toàn diện nộp Sếp (GA4 + Ads + SEO + CRM)',
    items: [
      'ga4_kpi',
      'ads_kpi',
      'ads_campaigns',
      'seo_kpi',
      'seo_queries',
      'crm_kpi',
      'crm_websites',
      'crm_products',
      'crm_sales',
      'exec_insights',
    ],
    isBuiltin: true,
  },
  {
    id: 'ads_cpl',
    name: 'Báo cáo Google Ads & Đối soát CPL',
    items: ['ads_kpi', 'ads_campaigns', 'ads_search_terms', 'ads_landing_pages', 'crm_kpi', 'crm_websites', 'exec_insights'],
    isBuiltin: true,
  },
  {
    id: 'ga4_seo',
    name: 'Báo cáo Lưu lượng GA4 & SEO (GSC)',
    items: ['ga4_kpi', 'ga4_channels', 'ga4_landing_pages', 'ga4_interactions', 'seo_kpi', 'seo_queries', 'seo_pages', 'seo_opportunities', 'exec_insights'],
    isBuiltin: true,
  },
  {
    id: 'crm_sales',
    name: 'Báo cáo Phễu Khách hàng & Kinh doanh',
    items: ['crm_kpi', 'crm_websites', 'crm_channels', 'crm_products', 'crm_sales', 'exec_insights'],
    isBuiltin: true,
  },
];

const DEFAULT_SELECTED: ReportSectionItemId[] = BUILTIN_PRESETS[0].items;

const ROMAN_NUMERALS = [
  'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X',
  'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX',
];

function fmtNum(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return Math.round(v).toLocaleString('vi-VN');
}

function fmtDec(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return v.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function fmtPct(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${v.toFixed(1)}%`;
}

function fmtVnd(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${Math.round(v).toLocaleString('vi-VN')} đ`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatDateVi(iso: string | null | undefined): string {
  if (!iso) return '—';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return iso;
}

export function CustomBossReportBuilder({
  data,
  scope,
  user,
}: CustomBossReportBuilderProps) {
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

  // Export clean Word (.doc) preserving the full formatted report
  const handleDownloadWord = () => {
    const contentEl = reportDocRef.current;
    if (!contentEl) return;

    const todayStr = new Date().toLocaleDateString('vi-VN');
    const htmlDoc = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(reportTitle)}</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; font-size: 11pt; line-height: 1.5; margin: 24px; }
    h1 { font-size: 16pt; color: #0f275c; margin: 8px 0 4px; text-transform: uppercase; }
    h2 { font-size: 12.5pt; color: #0f275c; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 4px; margin-top: 18px; }
    p, li { font-size: 10.5pt; color: #1e293b; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0 14px; font-size: 9.5pt; }
    th { background: #f1f5f9; color: #0f172a; font-weight: 700; text-align: left; padding: 6px 8px; border: 1px solid #cbd5e1; }
    td { padding: 5px 8px; border: 1px solid #cbd5e1; }
    .meta { font-size: 9.5pt; color: #475569; margin-bottom: 10px; }
    .kpi-table td { background: #f8fafc; width: 25%; vertical-align: top; }
    .kpi-label { font-size: 8.5pt; color: #475569; text-transform: uppercase; }
    .kpi-val { font-size: 13pt; font-weight: 700; color: #0f275c; }
    .sign-table td { border: none; text-align: center; padding-top: 24px; width: 33%; }
  </style>
</head>
<body>
  <div style="border-bottom: 2px solid #0f275c; padding-bottom: 10px; margin-bottom: 14px;">
    <div style="font-weight: 700; color: #0f275c; font-size: 11pt;">CÔNG TY TNHH ĐIỆN TỬ VIỄN THÔNG TOÀN TRUNG</div>
    <div class="meta">Phòng Marketing &amp; Kinh doanh · Ngày lập: ${escapeHtml(todayStr)} · Người lập: ${escapeHtml(user?.fullName || 'Team Marketing')}</div>
    <h1>${escapeHtml(reportTitle)}</h1>
    <div class="meta">
      <strong>Kính gửi:</strong> ${escapeHtml(recipientLine)}<br/>
      <strong>Phạm vi:</strong> ${escapeHtml(data.scope.websiteLabel)} · <strong>Kỳ báo cáo:</strong> ${escapeHtml(formatDateVi(data.scope.startDate))} đến ${escapeHtml(formatDateVi(data.scope.endDate))}
    </div>
  </div>

  <h2>TÓM TẮT ĐIỀU HÀNH (EXECUTIVE SUMMARY)</h2>
  <ul>
    ${executiveSummaryBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}
  </ul>

  ${selectedIds
    .map((id, idx) => {
      const roman = ROMAN_NUMERALS[idx] ?? String(idx + 1);
      return buildWordSectionHtml(id, roman, {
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
    })
    .join('\n')}

  <table class="sign-table">
    <tr>
      <td><strong>Người lập báo cáo</strong><br/><span style="color:#64748b;font-size:9pt;">(Ký, ghi rõ họ tên)</span><br/><br/><br/>${escapeHtml(user?.fullName || 'Team Marketing')}</td>
      <td><strong>Trưởng bộ phận Marketing</strong><br/><span style="color:#64748b;font-size:9pt;">(Kiểm tra &amp; xác nhận)</span><br/><br/><br/></td>
      <td><strong>Ban Giám đốc</strong><br/><span style="color:#64748b;font-size:9pt;">(Phê duyệt)</span><br/><br/><br/></td>
    </tr>
  </table>
</body>
</html>`;

    const blob = new Blob(['\uFEFF' + htmlDoc], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Bao_cao_ToanTrung_${data.scope.startDate}_${data.scope.endDate}.doc`;
    a.click();
    URL.revokeObjectURL(url);
    setExportedNotice('Đã tải file Word (.doc) đầy đủ bài báo cáo.');
    setTimeout(() => setExportedNotice(null), 3500);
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

  const handleExportCsv = () => {
    const rows: string[] = [
      `${escapeCsvCell(reportTitle)},${escapeCsvCell(data.scope.websiteLabel)},${escapeCsvCell(`${data.scope.startDate} -> ${data.scope.endDate}`)}`,
      '',
    ];
    for (const id of selectedIds) {
      if (id === 'ga4_channels') {
        rows.push(escapeCsvCell('KÊNH TRUY CẬP GA4'));
        rows.push(['Kênh', 'Phiên', 'Phiên tương tác', 'Tỷ lệ tương tác', 'Lead hợp lệ'].map(escapeCsvCell).join(','));
        ga4Channels.forEach((r) =>
          rows.push([r.channelLabel, r.sessions, r.engagedSessions ?? '', fmtPct(r.engagementRatePct), r.validLeadCount].map(escapeCsvCell).join(',')),
        );
        rows.push('');
      }
      if (id === 'ads_campaigns') {
        rows.push(escapeCsvCell('CHIẾN DỊCH GOOGLE ADS'));
        rows.push(['Chiến dịch', 'Chi phí', 'Clicks', 'Hiển thị', 'CTR', 'CPC', 'Chuyển đổi', 'Lead hợp lệ', 'CPL'].map(escapeCsvCell).join(','));
        adsCampaigns.forEach((c) =>
          rows.push([c.campaignName, c.cost, c.clicks, c.impressions, fmtPct(c.ctrPct), c.avgCpc ?? '', c.conversions, c.validAttributedLeadCount, c.costPerValidLead ?? ''].map(escapeCsvCell).join(',')),
        );
        rows.push('');
      }
      if (id === 'seo_queries') {
        rows.push(escapeCsvCell('TOP TỪ KHÓA SEO (GSC)'));
        rows.push(['Từ khóa', 'Clicks', 'Hiển thị', 'CTR', 'Vị trí TB'].map(escapeCsvCell).join(','));
        seoQueries.forEach((q) =>
          rows.push([q.key, q.clicks, q.impressions, fmtPct(q.ctrPct), fmtDec(q.averagePosition, 1)].map(escapeCsvCell).join(',')),
        );
        rows.push('');
      }
      if (id === 'crm_websites') {
        rows.push(escapeCsvCell('HIỆU SUẤT 4 WEBSITE NGUỒN'));
        rows.push(['Website', 'Tiếp nhận', 'Hợp lệ', 'Chi phí Ads', 'Lead Ads', 'Chốt'].map(escapeCsvCell).join(','));
        data.tables.byWebsite.forEach((w) =>
          rows.push([w.website, w.leadCount, w.validCount, w.adCost ?? '', w.adLeadCount, w.wonCount].map(escapeCsvCell).join(',')),
        );
        rows.push('');
      }
      if (id === 'crm_products') {
        rows.push(escapeCsvCell('SẢN PHẨM CÓ PHÁT SINH'));
        rows.push(['Sản phẩm', 'Lead', 'Hợp lệ', 'Đã báo giá', 'Chốt'].map(escapeCsvCell).join(','));
        activeProducts.forEach((p) =>
          rows.push([p.productName, p.leadCount, p.validCount, p.quotedCount, p.wonCount].map(escapeCsvCell).join(',')),
        );
        rows.push('');
      }
      if (id === 'crm_sales') {
        rows.push(escapeCsvCell('HIỆU SUẤT KINH DOANH'));
        rows.push(['NVKD', 'Lead', 'Hợp lệ', 'Đã báo giá', 'Quá hạn >7d', 'Chốt', 'Tỷ lệ chốt'].map(escapeCsvCell).join(','));
        data.tables.bySales.forEach((s) =>
          rows.push([s.salesName, s.leadCount, s.validCount, s.quotedCount, s.overdueCount, s.wonCount, fmtPct(s.validCount > 0 ? (s.wonCount / s.validCount) * 100 : null)].map(escapeCsvCell).join(',')),
        );
        rows.push('');
      }
    }

    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Du_lieu_bao_cao_${data.scope.startDate}_${data.scope.endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setExportedNotice('Đã tải file CSV chứa toàn bộ bảng số liệu đã chọn.');
    setTimeout(() => setExportedNotice(null), 3500);
  };

  return (
    <div className="space-y-5">
      {/* ======================= PHẦN CHỌN DỮ LIỆU KẾT NỐI (ẨN KHI IN PDF) ======================= */}
      <div className="print:hidden space-y-4">
        {/* Thanh điều khiển gọn 1 dòng */}
        <div className="rounded-[14px] border border-slate-200 bg-white px-4 py-3 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0F275C]" />
                Tạo bài báo cáo nộp Ban Giám đốc
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tự động tổng hợp bài báo cáo hoàn chỉnh từ dữ liệu thực tế theo phạm vi Website &amp; kỳ đang chọn.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectorExpanded((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                  selectorExpanded
                    ? 'border-[#0F275C] bg-[#0F275C] text-white'
                    : 'border-[#0F275C]/30 bg-[#0F275C]/5 hover:bg-[#0F275C]/10 text-[#0F275C]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                {selectorExpanded
                  ? 'Thu gọn bảng chọn'
                  : `Tùy chỉnh số liệu (${selectedIds.length} mục)`}
              </button>
              <button
                type="button"
                onClick={() => void fetchConnectedSources()}
                disabled={loadingSources}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition disabled:opacity-60"
              >
                {loadingSources ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0F275C]" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                )}
                Đồng bộ lại
              </button>
            </div>
          </div>

          {sourceError && (
            <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {sourceError}
            </div>
          )}
        </div>

        {/* Giao diện 2 cột thu gọn kiểu Google Ads: chỉ mở rộng khi bấm "Tùy chỉnh số liệu" */}
        {selectorExpanded && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          {/* Cột trái 7/12: Các ô tích chọn đọc từ GA4 / Ads / SEO / CRM (gọn 1 dòng/mục) */}
          <div className="lg:col-span-7 rounded-[14px] border border-slate-200 bg-white overflow-hidden shadow-2xs flex flex-col">
            <div className="px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                1. Tích chọn các số liệu cần đưa vào báo cáo
              </span>
              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm GA4, Ads, SEO, Sản phẩm..."
                  className="w-full pl-8 pr-3 py-1 rounded-lg border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-[#0F275C]"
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
        <div className="space-y-3">
          {/* Thanh công cụ xuất file bài báo cáo (ẩn khi in) */}
          <div className="print:hidden rounded-[14px] border border-[#0F275C]/20 bg-[#0F275C]/[0.04] px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="text-xs font-bold text-[#0F275C]">
                Bài báo cáo đã được tổng hợp tự động từ {selectedIds.length} mục số liệu thực tế
              </span>
              {exportedNotice && (
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  {exportedNotice}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadWord}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F275C] hover:bg-[#16367d] text-white text-xs font-semibold shadow-2xs transition"
              >
                <FileText className="w-3.5 h-3.5" />
                Xuất file Word (.doc)
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                In / Lưu PDF
              </button>
              <button
                type="button"
                onClick={() => void handleCopyFullArticle()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition"
              >
                {copiedNotice ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <ClipboardCopy className="w-3.5 h-3.5 text-slate-600" />
                )}
                {copiedNotice ? 'Đã chép bài' : 'Chép bài báo cáo'}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Xuất CSV bảng số liệu
              </button>
            </div>
          </div>

          {/* Khổ giấy A4 trình bày bài báo cáo hoàn chỉnh */}
          <div
            ref={reportDocRef}
            className="rounded-[14px] border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6 print:border-0 print:shadow-none print:p-0"
          >
            {/* Quốc hiệu / Đầu trang doanh nghiệp */}
            <div className="border-b-2 border-[#0F275C] pb-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold tracking-wide text-[#0F275C] uppercase">
                    CÔNG TY TNHH ĐIỆN TỬ VIỄN THÔNG TOÀN TRUNG
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Phòng Marketing &amp; Kinh doanh · Hệ thống Quản trị Dữ liệu Tập trung
                  </div>
                </div>
                <div className="text-right text-[11px] text-slate-500">
                  <div>Ngày lập: <strong className="text-slate-800">{new Date().toLocaleDateString('vi-VN')}</strong></div>
                  <div>Người lập: <strong className="text-slate-800">{user?.fullName || 'Team Marketing'}</strong></div>
                </div>
              </div>

              <div>
                <input
                  type="text"
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  aria-label="Tiêu đề bài báo cáo"
                  className="w-full text-lg sm:text-xl font-extrabold text-[#0F275C] uppercase tracking-tight bg-transparent border-b border-transparent hover:border-slate-200 focus:border-[#0F275C] focus:outline-none py-0.5 print:border-0"
                />
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-700 shrink-0">Kính gửi:</span>
                    <input
                      type="text"
                      value={recipientLine}
                      onChange={(e) => setRecipientLine(e.target.value)}
                      className="w-full bg-transparent border-b border-transparent hover:border-slate-200 focus:border-[#0F275C] focus:outline-none text-slate-800 print:border-0"
                    />
                  </div>
                  <div className="sm:text-right">
                    <span className="font-semibold text-slate-700">Phạm vi:</span>{' '}
                    <span className="font-semibold text-[#0F275C]">{data.scope.websiteLabel}</span>
                    {' · '}
                    <span className="font-semibold text-slate-700">Kỳ:</span>{' '}
                    {formatDateVi(data.scope.startDate)} – {formatDateVi(data.scope.endDate)}
                  </div>
                </div>
              </div>
            </div>

            {/* Tóm tắt điều hành (Executive Summary) */}
            <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
              <h3 className="text-xs font-extrabold text-[#0F275C] uppercase tracking-wide">
                Tóm tắt điều hành (Executive Summary)
              </h3>
              <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-700 leading-relaxed">
                {executiveSummaryBullets.map((line, i) => (
                  <li key={i}>{line}</li>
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
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
                      <h3 className="text-sm font-extrabold text-[#0F275C] uppercase">
                        Phần {roman}. {def.label}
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
                              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                                <tr>
                                  <th className="px-3 py-2">Kênh GA4</th>
                                  <th className="px-3 py-2 text-right">Phiên</th>
                                  <th className="px-3 py-2 text-right">Phiên tương tác</th>
                                  <th className="px-3 py-2 text-right">Tỷ lệ tương tác</th>
                                  <th className="px-3 py-2 text-right">Lead hợp lệ</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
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
                              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                                <tr>
                                  <th className="px-3 py-2">Đường dẫn trang đích</th>
                                  <th className="px-3 py-2 text-right">Phiên</th>
                                  <th className="px-3 py-2 text-right">Người dùng mới</th>
                                  <th className="px-3 py-2 text-right">Tương tác</th>
                                  <th className="px-3 py-2 text-right">Lead CRM</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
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
                              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                                <tr>
                                  <th className="px-3 py-2">Hành vi chuyển đổi</th>
                                  <th className="px-3 py-2">Sự kiện GA4</th>
                                  <th className="px-3 py-2 text-right">Số lượt</th>
                                  <th className="px-3 py-2 text-right">Người dùng</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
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
                              <tbody className="divide-y divide-slate-100">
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
                              <tbody className="divide-y divide-slate-100">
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
                              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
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
                              <tbody className="divide-y divide-slate-100">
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
                              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                                <tr>
                                  <th className="px-3 py-2">Cụm từ tìm kiếm</th>
                                  <th className="px-3 py-2">Chiến dịch</th>
                                  <th className="px-3 py-2 text-right">Clicks</th>
                                  <th className="px-3 py-2 text-right">Hiển thị</th>
                                  <th className="px-3 py-2 text-right">Chi phí</th>
                                  <th className="px-3 py-2 text-right">Chuyển đổi</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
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
                              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                                <tr>
                                  <th className="px-3 py-2">URL Trang đích</th>
                                  <th className="px-3 py-2 text-right">Clicks</th>
                                  <th className="px-3 py-2 text-right">CTR</th>
                                  <th className="px-3 py-2 text-right">CPC</th>
                                  <th className="px-3 py-2 text-right">Chi phí</th>
                                  <th className="px-3 py-2 text-right">Chuyển đổi</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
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
                              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                                <tr>
                                  <th className="px-3 py-2">Từ khóa tìm kiếm</th>
                                  <th className="px-3 py-2 text-right">Clicks</th>
                                  <th className="px-3 py-2 text-right">Hiển thị</th>
                                  <th className="px-3 py-2 text-right">CTR</th>
                                  <th className="px-3 py-2 text-right">Vị trí TB</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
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
                              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                                <tr>
                                  <th className="px-3 py-2">URL Trang SEO</th>
                                  <th className="px-3 py-2 text-right">Clicks</th>
                                  <th className="px-3 py-2 text-right">Hiển thị</th>
                                  <th className="px-3 py-2 text-right">CTR</th>
                                  <th className="px-3 py-2 text-right">Vị trí TB</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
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
                              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                                <tr>
                                  <th className="px-3 py-2">Từ khóa cơ hội</th>
                                  <th className="px-3 py-2 text-right">Hiển thị</th>
                                  <th className="px-3 py-2 text-right">CTR hiện tại</th>
                                  <th className="px-3 py-2 text-right">Vị trí TB</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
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
                            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                              <tr>
                                <th className="px-3 py-2">Website nguồn</th>
                                <th className="px-3 py-2 text-right">Tiếp nhận</th>
                                <th className="px-3 py-2 text-right">Hợp lệ</th>
                                <th className="px-3 py-2 text-right">Chi phí Ads</th>
                                <th className="px-3 py-2 text-right">Lead Ads</th>
                                <th className="px-3 py-2 text-right">Chốt</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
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
                            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                              <tr>
                                <th className="px-3 py-2">Kênh tiếp nhận</th>
                                <th className="px-3 py-2 text-right">Tiếp nhận</th>
                                <th className="px-3 py-2 text-right">Hợp lệ</th>
                                <th className="px-3 py-2 text-right">Đã báo giá</th>
                                <th className="px-3 py-2 text-right">Chốt</th>
                                <th className="px-3 py-2 text-right">Tỷ lệ chốt</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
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
                              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                                <tr>
                                  <th className="px-3 py-2">Sản phẩm / Mặt hàng</th>
                                  <th className="px-3 py-2 text-right">Lead hỏi giá</th>
                                  <th className="px-3 py-2 text-right">Hợp lệ</th>
                                  <th className="px-3 py-2 text-right">Đã báo giá</th>
                                  <th className="px-3 py-2 text-right">Chốt</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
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
                            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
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
                            <tbody className="divide-y divide-slate-100">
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
            <div className="pt-6 mt-6 border-t border-slate-200 grid grid-cols-3 gap-4 text-center text-xs break-inside-avoid">
              <div>
                <div className="font-bold text-slate-800">Người lập báo cáo</div>
                <div className="text-[11px] text-slate-400 italic">(Ký, ghi rõ họ tên)</div>
                <div className="mt-12 font-semibold text-slate-700">{user?.fullName || 'Team Marketing'}</div>
              </div>
              <div>
                <div className="font-bold text-slate-800">Trưởng bộ phận Marketing</div>
                <div className="text-[11px] text-slate-400 italic">(Kiểm tra &amp; xác nhận)</div>
                <div className="mt-12 text-slate-400">........................................</div>
              </div>
              <div>
                <div className="font-bold text-slate-800">Ban Giám đốc</div>
                <div className="text-[11px] text-slate-400 italic">(Phê duyệt)</div>
                <div className="mt-12 text-slate-400">........................................</div>
              </div>
            </div>
          </div>
        </div>
      )}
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

function buildWordSectionHtml(
  id: ReportSectionItemId,
  roman: string,
  ctx: {
    data: M04ResultsReportDto;
    ga4Metrics: M02TrafficInteractionDto['metrics'] | null;
    ga4Channels: M02TrafficInteractionDto['charts']['channelRows'];
    ga4LandingPages: M02TrafficInteractionDto['tables']['landingPageRows']['rows'];
    ga4Interactions: M02TrafficInteractionDto['tables']['interactionRows'];
    ga4Devices: M02TrafficInteractionDto['charts']['deviceRows'];
    ga4Geo: M02TrafficInteractionDto['charts']['geoRows'];
    adsMetrics: NonNullable<M02TrafficInteractionDto['ads']>['metrics'] | null;
    adsCampaigns: NonNullable<M02TrafficInteractionDto['ads']>['campaigns']['rows'];
    adsSearchTerms: NonNullable<NonNullable<M02TrafficInteractionDto['ads']>['breakdowns']['searchTerms']>;
    adsLandingPages: NonNullable<NonNullable<M02TrafficInteractionDto['ads']>['breakdowns']['landingPages']>;
    seoMetrics: M03AdsSeoDashboardDto['seo']['metrics'] | null;
    seoQueries: M03AdsSeoDashboardDto['seo']['tables']['queries']['rows'];
    seoPages: M03AdsSeoDashboardDto['seo']['tables']['pages']['rows'];
    seoOpportunities: M03AdsSeoDashboardDto['seo']['charts']['opportunityQueries'];
    crmReceived: number;
    crmValid: number;
    crmQuoted: number;
    crmOverdue: number;
    crmWon: number;
    crmWinRate: number | null;
    crmAdCost: number | null;
    crmAdLeads: number;
    crmCpl: number | null;
    activeProducts: Array<{ productName: string; leadCount: number; validCount: number; quotedCount: number; wonCount: number }>;
    autoAnalysis: { highlights: string[]; warnings: string[]; actions: string[] };
    mktAdditionalNotes: string;
  },
): string {
  const def = REPORT_ITEMS.find((i) => i.id === id);
  const title = `<h2>PHẦN ${roman}. ${escapeHtml((def?.label || id).toUpperCase())}</h2>`;

  const renderTable = (headers: string[], rows: string[][]) => {
    if (rows.length === 0) return '<p><em>Chưa có dữ liệu trong kỳ báo cáo.</em></p>';
    return `<table><thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows
      .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
      .join('')}</tbody></table>`;
  };

  switch (id) {
    case 'ga4_kpi':
      return (
        title +
        renderTable(
          ['Người dùng', 'Người dùng mới', 'Phiên truy cập', 'Lượt xem trang', 'Tỷ lệ tương tác', 'Lead Form GA4'],
          [[
            fmtNum(ctx.ga4Metrics?.users),
            fmtNum(ctx.ga4Metrics?.newUsers),
            fmtNum(ctx.ga4Metrics?.sessions),
            fmtNum(ctx.ga4Metrics?.pageViews),
            fmtPct(ctx.ga4Metrics?.engagementRatePct),
            fmtNum(ctx.ga4Metrics?.validFormLeadCount),
          ]],
        )
      );
    case 'ga4_channels':
      return (
        title +
        renderTable(
          ['Kênh GA4', 'Phiên', 'Phiên tương tác', 'Tỷ lệ tương tác', 'Lead hợp lệ'],
          ctx.ga4Channels.slice(0, 12).map((r) => [
            r.channelLabel,
            fmtNum(r.sessions),
            fmtNum(r.engagedSessions),
            fmtPct(r.engagementRatePct),
            fmtNum(r.validLeadCount),
          ]),
        )
      );
    case 'ga4_landing_pages':
      return (
        title +
        renderTable(
          ['Trang đích', 'Phiên', 'Người dùng mới', 'Tỷ lệ tương tác', 'Lead CRM'],
          ctx.ga4LandingPages.map((r) => [
            r.landingPage,
            fmtNum(r.sessions),
            fmtNum(r.newUsers),
            fmtPct(r.engagementRatePct),
            fmtNum(r.validLeadCount),
          ]),
        )
      );
    case 'ga4_interactions':
      return (
        title +
        renderTable(
          ['Hành vi', 'Sự kiện GA4', 'Số lượt', 'Người dùng'],
          ctx.ga4Interactions.map((r) => [
            r.actionLabel,
            r.mappedEventName || '—',
            fmtNum(r.count),
            fmtNum(r.users),
          ]),
        )
      );
    case 'ga4_devices_geo':
      return (
        title +
        renderTable(
          ['Thiết bị', 'Phiên'],
          ctx.ga4Devices.map((d) => [d.deviceCategory, fmtNum(d.sessions)]),
        ) +
        renderTable(
          ['Khu vực', 'Phiên'],
          ctx.ga4Geo.map((g) => [g.locationLabel, fmtNum(g.sessions)]),
        )
      );
    case 'ads_kpi':
      return (
        title +
        renderTable(
          ['Chi phí Ads', 'Clicks', 'Hiển thị', 'CTR', 'CPC', 'Lead Ads', 'CPL'],
          [[
            fmtVnd(ctx.adsMetrics?.cost ?? ctx.crmAdCost),
            fmtNum(ctx.adsMetrics?.clicks),
            fmtNum(ctx.adsMetrics?.impressions),
            fmtPct(ctx.adsMetrics?.ctrPct),
            fmtVnd(ctx.adsMetrics?.avgCpc),
            fmtNum(ctx.adsMetrics?.validAttributedLeadCount ?? ctx.crmAdLeads),
            fmtVnd(ctx.adsMetrics?.costPerValidLead ?? ctx.crmCpl),
          ]],
        )
      );
    case 'ads_campaigns':
      return (
        title +
        renderTable(
          ['Chiến dịch', 'Chi phí', 'Clicks', 'CTR', 'CPC', 'Lead hợp lệ', 'CPL'],
          ctx.adsCampaigns.slice(0, 15).map((c) => [
            c.campaignName,
            fmtVnd(c.cost),
            fmtNum(c.clicks),
            fmtPct(c.ctrPct),
            fmtVnd(c.avgCpc),
            fmtNum(c.validAttributedLeadCount),
            fmtVnd(c.costPerValidLead),
          ]),
        )
      );
    case 'ads_search_terms':
      return (
        title +
        renderTable(
          ['Cụm từ tìm kiếm', 'Chiến dịch', 'Clicks', 'Hiển thị', 'Chi phí', 'Chuyển đổi'],
          ctx.adsSearchTerms.map((s) => [
            s.searchTerm,
            s.campaignName,
            fmtNum(s.clicks),
            fmtNum(s.impressions),
            fmtVnd(s.cost),
            fmtDec(s.conversions, 1),
          ]),
        )
      );
    case 'ads_landing_pages':
      return (
        title +
        renderTable(
          ['URL Trang đích', 'Clicks', 'CTR', 'CPC', 'Chi phí', 'Chuyển đổi'],
          ctx.adsLandingPages.map((lp) => [
            lp.url,
            fmtNum(lp.clicks),
            fmtPct(lp.ctrPct),
            fmtVnd(lp.avgCpc),
            fmtVnd(lp.cost),
            fmtDec(lp.conversions, 1),
          ]),
        )
      );
    case 'seo_kpi':
      return (
        title +
        renderTable(
          ['Clicks SEO', 'Hiển thị', 'CTR', 'Vị trí TB', 'Lead SEO'],
          [[
            fmtNum(ctx.seoMetrics?.organicSearchClicks),
            fmtNum(ctx.seoMetrics?.organicSearchImpressions),
            fmtPct(ctx.seoMetrics?.organicSearchCtrPct),
            fmtDec(ctx.seoMetrics?.averageSearchPosition, 1),
            fmtNum(ctx.seoMetrics?.organicValidLeadCount),
          ]],
        )
      );
    case 'seo_queries':
      return (
        title +
        renderTable(
          ['Từ khóa', 'Clicks', 'Hiển thị', 'CTR', 'Vị trí TB'],
          ctx.seoQueries.map((q) => [
            q.key,
            fmtNum(q.clicks),
            fmtNum(q.impressions),
            fmtPct(q.ctrPct),
            fmtDec(q.averagePosition, 1),
          ]),
        )
      );
    case 'seo_pages':
      return (
        title +
        renderTable(
          ['Trang SEO', 'Clicks', 'Hiển thị', 'CTR', 'Vị trí TB'],
          ctx.seoPages.map((p) => [
            p.key,
            fmtNum(p.clicks),
            fmtNum(p.impressions),
            fmtPct(p.ctrPct),
            fmtDec(p.averagePosition, 1),
          ]),
        )
      );
    case 'seo_opportunities':
      return (
        title +
        renderTable(
          ['Từ khóa cơ hội', 'Hiển thị', 'CTR', 'Vị trí TB'],
          ctx.seoOpportunities.map((o) => [
            o.query,
            fmtNum(o.impressions),
            fmtPct(o.ctrPct),
            fmtDec(o.averagePosition, 1),
          ]),
        )
      );
    case 'crm_kpi':
      return (
        title +
        renderTable(
          ['Tiếp nhận', 'Hợp lệ', 'Đã báo giá', 'Quá hạn >7 ngày', 'Chốt thành công', 'Tỷ lệ chốt'],
          [[
            fmtNum(ctx.crmReceived),
            fmtNum(ctx.crmValid),
            fmtNum(ctx.crmQuoted),
            fmtNum(ctx.crmOverdue),
            fmtNum(ctx.crmWon),
            fmtPct(ctx.crmWinRate),
          ]],
        )
      );
    case 'crm_websites':
      return (
        title +
        renderTable(
          ['Website', 'Tiếp nhận', 'Hợp lệ', 'Chi phí Ads', 'Lead Ads', 'Chốt'],
          ctx.data.tables.byWebsite.map((w) => [
            w.website,
            fmtNum(w.leadCount),
            fmtNum(w.validCount),
            fmtVnd(w.adCost),
            fmtNum(w.adLeadCount),
            fmtNum(w.wonCount),
          ]),
        )
      );
    case 'crm_channels':
      return (
        title +
        renderTable(
          ['Kênh', 'Tiếp nhận', 'Hợp lệ', 'Đã báo giá', 'Chốt'],
          ctx.data.tables.byChannel.map((c) => [
            c.channel,
            fmtNum(c.leadCount),
            fmtNum(c.validCount),
            fmtNum(c.quotedCount),
            fmtNum(c.wonCount),
          ]),
        )
      );
    case 'crm_products':
      return (
        title +
        renderTable(
          ['Sản phẩm', 'Lead', 'Hợp lệ', 'Đã báo giá', 'Chốt'],
          ctx.activeProducts.slice(0, 15).map((p) => [
            p.productName,
            fmtNum(p.leadCount),
            fmtNum(p.validCount),
            fmtNum(p.quotedCount),
            fmtNum(p.wonCount),
          ]),
        )
      );
    case 'crm_sales':
      return (
        title +
        renderTable(
          ['NVKD', 'Tiếp nhận', 'Hợp lệ', 'Đã báo giá', 'Quá hạn >7d', 'Chốt', 'Tỷ lệ chốt'],
          ctx.data.tables.bySales.map((s) => [
            s.salesName,
            fmtNum(s.leadCount),
            fmtNum(s.validCount),
            fmtNum(s.quotedCount),
            fmtNum(s.overdueCount),
            fmtNum(s.wonCount),
            fmtPct(s.validCount > 0 ? (s.wonCount / s.validCount) * 100 : null),
          ]),
        )
      );
    case 'exec_insights':
      return (
        title +
        `<p><strong>Điểm nổi bật:</strong></p><ul>${ctx.autoAnalysis.highlights
          .map((h) => `<li>${escapeHtml(h)}</li>`)
          .join('')}</ul>` +
        `<p><strong>Cảnh báo cần lưu ý:</strong></p><ul>${ctx.autoAnalysis.warnings
          .map((w) => `<li>${escapeHtml(w)}</li>`)
          .join('')}</ul>` +
        `<p><strong>Đề xuất hành động kỳ tới:</strong></p><ol>${ctx.autoAnalysis.actions
          .map((a) => `<li>${escapeHtml(a)}</li>`)
          .join('')}</ol>` +
        (ctx.mktAdditionalNotes.trim()
          ? `<p><strong>Ghi chú bổ sung của Team Marketing:</strong> ${escapeHtml(ctx.mktAdditionalNotes.trim())}</p>`
          : '')
      );
    default:
      return '';
  }
}
