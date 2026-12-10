import type {
  M02TrafficInteractionDto,
  M03AdsSeoDashboardDto,
  M04ResultsReportDto,
} from '@toantrung/contracts';

export interface ReportScopeInput {
  websiteId: string;
  preset: string;
  from?: string;
  to?: string;
}

export interface ReportAuthorInput {
  fullName?: string | null;
  roleCode?: string | null;
}

export interface ComposerExportHandlers {
  exportWord?: () => void | Promise<void>;
  wordLabel?: string;
  wordExtension?: 'DOC' | 'DOCX';
  exportCsv?: () => void;
  exportGoogleSheet?: () => void | Promise<void>;
  exportPdf?: () => void;
}

export interface CustomBossReportBuilderProps {
  data: M04ResultsReportDto;
  scope: ReportScopeInput;
  user?: ReportAuthorInput | null;
  onRegisterExportHandlers?: (handlers: ComposerExportHandlers | null) => void;
}

export type SourceGroupId = 'ga4' | 'ads' | 'seo' | 'crm' | 'exec';

export type ReportSectionItemId =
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

export interface ReportItemDefinition {
  id: ReportSectionItemId;
  group: SourceGroupId;
  label: string;
  shortDesc: string;
}

export interface SavedReportPreset {
  id: string;
  name: string;
  items: ReportSectionItemId[];
  isBuiltin?: boolean;
}

export interface BossReportComputedContext {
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
  activeProducts: Array<{
    productId: number;
    productName: string;
    leadCount: number;
    validCount: number;
    quotedCount: number;
    wonCount: number;
  }>;
  autoAnalysis: { highlights: string[]; warnings: string[]; actions: string[] };
  mktAdditionalNotes: string;
}

export const STORAGE_KEY_SELECTED = 'tt_m04_connected_boss_report_selected_v2';
export const STORAGE_KEY_PRESETS = 'tt_m04_connected_boss_report_presets_v2';

export const SOURCE_GROUPS: Array<{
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

export const REPORT_ITEMS: ReportItemDefinition[] = [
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

export const BUILTIN_PRESETS: SavedReportPreset[] = [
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

export const DEFAULT_SELECTED: ReportSectionItemId[] = BUILTIN_PRESETS[0].items;

export const ROMAN_NUMERALS = [
  'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X',
  'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX',
];

export function fmtNum(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return Math.round(v).toLocaleString('vi-VN');
}

export function fmtDec(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return v.toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function fmtPct(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${v.toFixed(1)}%`;
}

export function fmtVnd(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${Math.round(v).toLocaleString('vi-VN')} đ`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatDateVi(iso: string | null | undefined): string {
  if (!iso) return '—';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return iso;
}
