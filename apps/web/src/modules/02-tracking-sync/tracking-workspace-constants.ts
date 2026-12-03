export type MainBusinessTab = 'traffic' | 'ads';
export type TrafficTableSubTab = 'channels' | 'landing_pages' | 'actions';
export type TrackingSectionId =
  | 'overview'
  | 'landing_pages'
  | 'channels'
  | 'actions'
  | 'ads_campaigns'
  | 'ads_daily'
  | 'ads_landing_pages'
  | 'ads_search_terms'
  | 'ads_breakdowns';

export const VALID_TRACKING_SECTIONS: ReadonlySet<string> = new Set([
  'overview',
  'landing_pages',
  'channels',
  'actions',
  'ads_campaigns',
  'ads_daily',
  'ads_landing_pages',
  'ads_search_terms',
  'ads_breakdowns',
]);

export const SECTION_META: Record<TrackingSectionId, { title: string; subtitle: string }> = {
  overview: {
    title: 'Lưu lượng truy cập (GA4)',
    subtitle: 'Người dùng mới, phiên truy cập và kênh thu hút',
  },
  landing_pages: {
    title: 'Trang đích, Thiết bị & Khu vực',
    subtitle: 'Lưu lượng khách mới, thiết bị và khu vực truy cập theo trang đích',
  },
  channels: {
    title: 'Hiệu suất kênh',
    subtitle: 'Kênh tiếp thị, nguồn truy cập và Lead đối soát',
  },
  actions: {
    title: 'Sự kiện & Click',
    subtitle: 'Lượt sự kiện và tương tác chuyển đổi trong kỳ',
  },
  ads_campaigns: {
    title: 'Chiến dịch Google Ads',
    subtitle: 'Hiệu suất chiến dịch, link đích và chi phí trên mỗi Lead',
  },
  ads_daily: {
    title: 'Chi phí theo ngày',
    subtitle: 'Theo dõi chi phí, CTR, CPC theo từng ngày',
  },
  ads_landing_pages: {
    title: 'Trang đích quảng cáo',
    subtitle: 'Hiệu suất từng URL đích từ Google Ads',
  },
  ads_search_terms: {
    title: 'Cụm từ tìm kiếm',
    subtitle: 'Truy vấn thực tế khách tìm trước khi nhấp quảng cáo',
  },
  ads_breakdowns: {
    title: 'Từ khóa theo Chiến dịch',
    subtitle: 'Nhấn vào từng chiến dịch để sổ danh sách từ khóa thuộc chiến dịch đó',
  },
};

export const SELECTED_EVENTS_STORAGE_KEY = 'tt_m02_selected_events_v1';
export const DEFAULT_TRACKED_EVENTS = [
  'GA4_Form',
  'GA4_Phone_713',
  'GA4_Zalo_713',
  'GA4_Zalo_800',
  'click',
  'form_submit',
  'generate_lead',
];

export function buildM02ApiPath(
  scope: { websiteId: string; preset: string; from: string; to: string },
  page: number,
  adsPage: number,
  adsScope: 'all' | 'website',
  compare: boolean,
): string {
  const qs = new URLSearchParams({
    view: 'spec',
    websiteId: scope.websiteId || 'all',
    preset: scope.preset || '7D',
    page: String(page),
    pageSize: '60',
    adsPage: String(adsPage),
    adsPageSize: '100',
    adsScope,
  });
  if (compare) qs.set('compare', '1');
  if (scope.preset === 'CUSTOM' && scope.from && scope.to) {
    qs.set('from', scope.from);
    qs.set('to', scope.to);
  }
  return `/api/v1/tracking?${qs.toString()}`;
}

