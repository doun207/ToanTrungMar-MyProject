export type ActionGroupKey = 'all' | 'handover' | 'pipeline' | 'interaction' | 'risk';
export type ProductGroupKey = 'led_screen' | 'electronic_board' | 'other';

export interface SalesMemberOption {
  id: number;
  fullName: string;
  avatarUrl: string | null;
  roleCode: string;
  isOnline?: boolean;
  isReceivingLeads?: boolean;
  specialtyGroup?: string | null;
}

export interface SalesChartRow {
  salesUserId: number | null;
  salesFullName: string;
  newLead: number;
  quoting: number;
  quoteSent: number;
  won: number;
  lost: number;
  total: number;
}

export interface StatusDonutRow {
  key: string;
  label: string;
  count: number;
  color: string;
}

export interface ProductGroupRow {
  key: string;
  label: string;
  count: number;
}

export interface SalesLeadItem {
  id: number;
  leadCode: string;
  version?: number;
  customerLabel: string;
  phone?: string | null;
  areaLabel?: string | null;
  projectName: string | null;
  sourceWebsite: string | null;
  contactChannel: string;
  pipelineStatus: string;
  pipelineStatusLabel: string;
  lostReason?: string | null;
  reopenCount?: number;
  firstQuoteSentAt?: string | null;
  quoteRespondedAt?: string | null;
  needsManagerAttention?: boolean;
  autoReassignCount?: number;
  isSuspectedPriceCheck?: boolean;
  activityCount?: number;
  assignedSalesId: number | null;
  assignedSalesName: string;
  productLabel: string;
  productGroup: string;
  receivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  lastActivityType: string | null;
  lastActivityLabel: string | null;
  lastActivityNote: string | null;
  lastActivityAt: string | null;
}

export interface ActivityChangeItem {
  fieldKey: string;
  fieldLabel: string;
  from: string;
  to: string;
}

export interface SalesActivityItem {
  id: number;
  leadId: number;
  leadCode: string;
  customerLabel: string;
  sourceWebsite: string | null;
  pipelineStatus: string;
  actionType: string;
  actionGroup?: Exclude<ActionGroupKey, 'all'>;
  actionLabel: string;
  actorName: string;
  fromSalesName: string | null;
  toSalesName: string | null;
  transferReason: string | null;
  note: string | null;
  changes: ActivityChangeItem[];
  createdAt: string;
}

export interface ActionItemDto {
  leadId: number;
  leadCode: string;
  version?: number;
  customerLabel: string;
  projectName: string | null;
  sourceWebsite?: string | null;
  contactChannel?: string;
  productGroup?: ProductGroupKey;
  pipelineStatus: string;
  pipelineStatusLabel: string;
  assignedSalesId: number | null;
  assignedSalesName: string;
  reasonLabel: string;
  waitingHours: number;
  createdAt: string;
  lastActivityLabel: string | null;
  lastActivityAt: string | null;
  isPendingReceive: boolean;
  isOverdueFollowUp: boolean;
  isQuoteOverdue7d: boolean;
}

export interface WorkloadRadarItem {
  salesId: number;
  fullName: string;
  roleCode: string;
  isOnline: boolean;
  isReceivingLeads: boolean;
  specialtyGroup: string | null;
  openLeadCount: number;
  pendingReceiveCount: number;
  staleLeadCount: number;
  oldestPendingLeadId: number | null;
  loadLevel: 'light' | 'balanced' | 'heavy';
}

export interface ManagerAttentionLeadItem {
  leadId: number;
  leadCode: string;
  version: number;
  customerLabel: string;
  productGroup: ProductGroupKey;
  assignedSalesId: number | null;
  assignedSalesName: string;
  autoReassignCount: number;
  waitingHours: number;
}

export interface DailyWorkLogTimelineItem extends SalesActivityItem {
  actorId: number | null;
  newStatus: string | null;
  timeVn: string;
}

export interface TeamDailyBreakdownRow {
  salesId: number;
  salesName: string;
  roleCode: string;
  receivedCount: number;
  noteCount: number;
  quoteCount: number;
  statusChangeCount: number;
  handoverCount: number;
  totalActions: number;
  lastActionAt: string | null;
  lastActionLabel: string | null;
}

export interface DailyWorkLogDto {
  date: string;
  summary: {
    totalCount: number;
    receivedCount: number;
    noteCount: number;
    quoteCount: number;
    statusChangeCount: number;
    handoverCount: number;
    otherCount: number;
  };
  teamDailyBreakdown: TeamDailyBreakdownRow[];
  timeline: DailyWorkLogTimelineItem[];
}

export interface LostReasonItem {
  reason: string;
  count: number;
  pct: number;
  byProductGroup: {
    led_screen: number;
    electronic_board: number;
    other: number;
  };
  leadIds: number[];
}

export interface ActivePriceCheckAlertItem {
  id: number;
  leadId: number;
  leadCode: string;
  customerLabel: string;
  reason: string;
  hasScreenshot: boolean;
  screenshotUrl: string | null;
  createdByName: string;
  createdAt: string;
}

export interface ReopenedLeadItem {
  leadId: number;
  leadCode: string;
  customerLabel: string;
  assignedSalesName: string;
  pipelineStatusLabel: string;
  reopenCount: number;
  lastReopenNote: string | null;
}

export interface LossAndRiskDto {
  lostReasons: LostReasonItem[];
  activePriceCheckAlerts: ActivePriceCheckAlertItem[];
  reopenedLeads: ReopenedLeadItem[];
}

export interface SalesSummaryRowDto {
  salesId: number;
  salesName: string;
  roleCode: string;
  assignedInPeriod: number;
  receivedInPeriod: number;
  quotesSentInPeriod: number;
  currentOverdueCount: number;
  currentPendingReceiveCount: number;
  currentQuoteOverdue7dCount: number;
  openLeadCount: number;
  lastBusinessActivityAt: string | null;
  lastBusinessActivityLabel: string | null;
}

export interface SalesActivityPayload {
  generatedAt: string;
  scope: {
    preset: string;
    from: string | null;
    to: string | null;
    salesId: number | null;
    dailyDate?: string;
    actionGroup?: ActionGroupKey;
    restrictToSelf: boolean;
    isAnonymized: boolean;
    canDispatch?: boolean;
  };
  salesList: SalesMemberOption[];
  kpis: {
    totalLeads: number;
    pendingReceive: number;
    quotingCount: number;
    wonCount: number;
    lostCount: number;
    winRatePct: number;
    activityCount: number;
  };
  bySalesChart: SalesChartRow[];
  byStatusDonut: StatusDonutRow[];
  byProductGroup: ProductGroupRow[];
  leads: SalesLeadItem[];
  activities: SalesActivityItem[];
  actionNeeded?: {
    pendingReceive: { count: number; leadIds: number[]; items: ActionItemDto[] };
    overdueFollowUp: { count: number; leadIds: number[]; items: ActionItemDto[] };
    quoteOverdue7d: { count: number; leadIds: number[]; items: ActionItemDto[] };
  };
  bySalesSummary?: SalesSummaryRowDto[];
  workloadRadar?: WorkloadRadarItem[];
  managerAttentionLeads?: ManagerAttentionLeadItem[];
  dailyWorkLog?: DailyWorkLogDto;
  lossAndRisk?: LossAndRiskDto;
}

export type ActionBucketKey = 'pendingReceive' | 'overdueFollowUp' | 'quoteOverdue7d' | null;

export type BarMetricMode = 'grouped' | 'new_lead' | 'quoting' | 'won' | 'lost';

export interface DonutGeometrySlice extends StatusDonutRow {
  pct: number;
  dashArray: string;
  dashOffset: number;
}

export interface DonutGeometry {
  total: number;
  slices: DonutGeometrySlice[];
}

export interface ActionBucketInfo {
  title: string;
  tone: 'amber' | 'rose' | 'orange';
  items: ActionItemDto[];
}

export interface CleanedChatMessage extends SalesActivityItem {
  isSystemActor: boolean;
  cleanSummary: string | null;
  cleanBadgeLabel: string;
  dayKey: string;
  dayLabel: string;
  timeOnly: string;
  mergedCount: number;
}

export const SALES_VN_YMD_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export const SALES_VN_DATE_FMT = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
export const SALES_VN_TIME_FMT = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
});

let cachedSalesDayRef = { ts: 0, todayVn: '', yesterdayVn: '' };
export function getTodayYesterdayVn() {
  const now = Date.now();
  if (now - cachedSalesDayRef.ts > 60_000 || !cachedSalesDayRef.todayVn) {
    cachedSalesDayRef = {
      ts: now,
      todayVn: SALES_VN_YMD_FMT.format(new Date(now)),
      yesterdayVn: SALES_VN_YMD_FMT.format(new Date(now - 86400000)),
    };
  }
  return cachedSalesDayRef;
}

export function getVnDayInfo(iso: string): { dayKey: string; dayLabel: string; timeOnly: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { dayKey: 'unknown', dayLabel: 'Khác', timeOnly: '—' };
  }
  const vnParts = SALES_VN_YMD_FMT.format(d);
  const { todayVn, yesterdayVn } = getTodayYesterdayVn();

  let dayLabel = SALES_VN_DATE_FMT.format(d);
  if (vnParts === todayVn) dayLabel = `Hôm nay · ${dayLabel.slice(0, 5)}`;
  else if (vnParts === yesterdayVn) dayLabel = `Hôm qua · ${dayLabel.slice(0, 5)}`;

  const timeOnly = SALES_VN_TIME_FMT.format(d);

  return { dayKey: vnParts, dayLabel, timeOnly };
}

export function isSystemActivityActor(act: SalesActivityItem): boolean {
  const lowerActor = (act.actorName || '').toLowerCase();
  return (
    lowerActor.includes('hệ thống') ||
    lowerActor.includes('đồng bộ') ||
    lowerActor.includes('gmail') ||
    act.actionType === 'auto_reassign'
  );
}

export function cleanSalesChatNote(
  rawNote: string | null,
  sourceWebsite: string | null,
  transferReason: string | null,
): string | null {
  if (transferReason && transferReason.trim()) {
    return `Lý do chuyển giao: ${transferReason.trim()}`;
  }
  if (!rawNote) return null;
  let text = rawNote.trim();
  if (!text) return null;

  // Loại bỏ log kỹ thuật tiếp nhận trùng lặp
  if (/^Tiếp nhận Lead từ\s+gmail_sync:/i.test(text)) {
    return sourceWebsite
      ? `Tiếp nhận tự động từ form website ${sourceWebsite}`
      : 'Tiếp nhận tự động từ đồng bộ Gmail';
  }

  // Nếu là chuỗi log thô dài của bộ lọc Gmail -> trích xuất phần tóm tắt gọn cho con người đọc
  if (
    text.includes('[Đồng bộ tự động từ Gmail') ||
    text.includes('Phân loại tiếp nhận:') ||
    text.includes('STRUCTURED_WEBSITE_FORM')
  ) {
    const summaryMatch = text.match(/Nội dung tóm tắt:\s*([^\n]+?)(?:\s*--\s*Thông báo biểu mẫu|$)/i);
    if (summaryMatch && summaryMatch[1]) {
      const cleaned = summaryMatch[1]
        .replace(/^Gửi đến từ:\s*/i, '')
        .replace(/\s*-\s*Khách hàng:\s*/gi, ' · Khách: ')
        .replace(/\s*-\s*Số điện thoại:\s*/gi, ' · SĐT: ')
        .replace(/\s*-\s*Địa chỉ:\s*/gi, ' · Đ/c: ')
        .replace(/\s*-\s*Sản phẩm:\s*/gi, ' · SP: ')
        .trim();
      return cleaned.length > 220 ? `${cleaned.slice(0, 217)}...` : cleaned;
    }

    text = text
      .replace(/\[Đồng bộ tự động từ Gmail:[^\]]*\]\s*/gi, '')
      .replace(/Phân loại tiếp nhận:\s*[A-Z0-9_]+\s*(\([^)]*\))?\s*/gi, '')
      .replace(/\(phương thức kỹ thuật:[^)]*\)/gi, '')
      .replace(/Lý do:\s*/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  return text.length > 260 ? `${text.slice(0, 257)}...` : text;
}

export function buildCleanedChatStream(activities: SalesActivityItem[]): CleanedChatMessage[] {
  const deduped: CleanedChatMessage[] = [];

  for (const act of activities) {
    const isSystem = isSystemActivityActor(act);
    const cleanedNote = cleanSalesChatNote(act.note, act.sourceWebsite, act.transferReason);
    const dayInfo = getVnDayInfo(act.createdAt);

    // Gộp 2 log Gmail/CRM sinh cùng lúc (trong 120 giây) trên cùng 1 Lead thành 1 thẻ gọn
    const prev = deduped[deduped.length - 1];
    const prevTs = prev ? new Date(prev.createdAt).getTime() : 0;
    const currTs = new Date(act.createdAt).getTime();
    const isSameBurstSystemIntake =
      prev &&
      prev.leadId === act.leadId &&
      prev.isSystemActor &&
      isSystem &&
      Math.abs(prevTs - currTs) <= 120_000 &&
      ((prev.actionType === 'add_note' && act.actionType === 'create_lead') ||
        (prev.actionType === 'create_lead' && act.actionType === 'add_note'));

    if (isSameBurstSystemIntake && prev) {
      const mergedChanges = [...prev.changes];
      for (const chg of act.changes) {
        if (!mergedChanges.some((c) => c.fieldKey === chg.fieldKey && c.to === chg.to)) {
          mergedChanges.push(chg);
        }
      }
      // Ưu tiên giữ nội dung tóm tắt chi tiết từ form website thay vì câu "Tiếp nhận tự động từ form..."
      const preferredSummary =
        prev.cleanSummary && !prev.cleanSummary.startsWith('Tiếp nhận tự động')
          ? prev.cleanSummary
          : cleanedNote || prev.cleanSummary;
      prev.changes = mergedChanges;
      prev.cleanSummary = preferredSummary;
      prev.cleanBadgeLabel = act.sourceWebsite
        ? `Tiếp nhận từ ${act.sourceWebsite}`
        : 'Tiếp nhận Lead từ Web / Gmail';
      prev.actionType = 'create_lead';
      prev.mergedCount += 1;
      continue;
    }

    const cleanBadgeLabel =
      act.actionType === 'create_lead' && act.sourceWebsite
        ? `Tiếp nhận từ ${act.sourceWebsite}`
        : act.actionLabel;

    deduped.push({
      ...act,
      isSystemActor: isSystem,
      cleanSummary: cleanedNote,
      cleanBadgeLabel,
      dayKey: dayInfo.dayKey,
      dayLabel: dayInfo.dayLabel,
      timeOnly: dayInfo.timeOnly,
      mergedCount: 1,
    });
  }

  return deduped;
}

export function getInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const STATUS_BADGE_MAP: Record<string, string> = {
  new_lead: 'bg-sky-50 text-sky-700 border-sky-200',
  quoting: 'bg-amber-50 text-amber-700 border-amber-200',
  quote_sent: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  won: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  lost: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const ACTION_BADGE_MAP: Record<string, string> = {
  create_lead: 'bg-sky-50 text-sky-700 border-sky-200',
  confirm_receive: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  reassign_sales: 'bg-violet-50 text-violet-700 border-violet-200',
  auto_reassign: 'bg-amber-50 text-amber-700 border-amber-200',
  status_change: 'bg-blue-50 text-[#1E3A8A] border-blue-200',
  mark_spam: 'bg-rose-50 text-rose-700 border-rose-200',
  restore_spam: 'bg-teal-50 text-teal-700 border-teal-200',
  add_note: 'bg-slate-100 text-slate-700 border-slate-200',
  update_info: 'bg-slate-100 text-slate-700 border-slate-200',
  upload_attachment: 'bg-indigo-50 text-indigo-700 border-indigo-200',
};

export function formatVnDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

const AUTOMATED_INTAKE_PATTERN =
  /(Biểu mẫu có cấu trúc|Kiểm tra trùng khách:|Người gửi:|Tiêu đề:\s*Thông tin khách hàng|\[Đồng bộ tự động từ Gmail|Tiếp nhận Lead từ\s+gmail_sync|khớp SĐT với Lead cũ|STRUCTURED_WEBSITE_FORM|Không tự loại yêu cầu mới)/i;

export function isAutomatedIntakeNote(rawNote: string | null | undefined): boolean {
  if (!rawNote) return false;
  return AUTOMATED_INTAKE_PATTERN.test(rawNote.trim());
}

export function getHumanSalesCareNote(
  rawNote: string | null | undefined,
  lastActivityType?: string | null,
): string | null {
  if (!rawNote || lastActivityType === 'create_lead') return null;
  const cleaned = rawNote.replace(/\s+/g, ' ').trim();
  if (!cleaned || isAutomatedIntakeNote(cleaned)) return null;
  return cleaned.length > 140 ? `${cleaned.slice(0, 137)}...` : cleaned;
}

export const SPECIALTY_GROUP_LABELS: Record<string, string> = {
  led_screen: 'Màn hình LED',
  electronic_board: 'Bảng điện tử',
  other: 'Đa sản phẩm',
};

export const QUICK_CARE_NOTE_TEMPLATES = [
  'Đã gọi — khách hẹn tuần sau',
  'Đang chờ duyệt dự toán/mặt bằng',
  'Khách xin chỉnh lại phương án LED',
  'Đã gửi bổ sung thông số kỹ thuật',
] as const;

export const ACTION_GROUP_OPTIONS: Array<{ key: ActionGroupKey; label: string }> = [
  { key: 'all', label: 'Tất cả nhóm thao tác' },
  { key: 'handover', label: 'Bàn giao & Thu hồi' },
  { key: 'pipeline', label: 'Tiến độ & Mở lại' },
  { key: 'interaction', label: 'Tương tác & Báo giá' },
  { key: 'risk', label: 'Rủi ro (Spam · Dò giá)' },
];

export function getTodayVnYmd(): string {
  return SALES_VN_YMD_FMT.format(new Date());
}
