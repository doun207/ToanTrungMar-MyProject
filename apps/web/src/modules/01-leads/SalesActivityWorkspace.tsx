'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  FileWarning,
  Filter,
  PieChart,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '@/core/http/client';
import { subscribeDataSync } from '@/core/http/data-sync-bus';
import { useSession } from '@/core/session/SessionContext';
import { GoogleAdsDateRangePicker, type GoogleAdsDateApplyPayload } from '@/components/common/GoogleAdsDateRangePicker';
import { AnimatedMetricNumber } from '@/components/common/AnimatedMetricNumber';
import {
  ActiveColumnFiltersBar,
  ColumnFilterHeader,
  useTableColumnFilters,
} from '@/components/common/TableColumnFilter';
import { formatCompactLeadCode } from '@/modules/01-leads/leads-helpers';

interface SalesMemberOption {
  id: number;
  fullName: string;
  avatarUrl: string | null;
  roleCode: string;
}

interface SalesChartRow {
  salesUserId: number | null;
  salesFullName: string;
  newLead: number;
  quoting: number;
  quoteSent: number;
  won: number;
  lost: number;
  total: number;
}

interface StatusDonutRow {
  key: string;
  label: string;
  count: number;
  color: string;
}

interface ProductGroupRow {
  key: string;
  label: string;
  count: number;
}

interface SalesLeadItem {
  id: number;
  leadCode: string;
  customerLabel: string;
  projectName: string | null;
  sourceWebsite: string | null;
  contactChannel: string;
  pipelineStatus: string;
  pipelineStatusLabel: string;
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

interface ActivityChangeItem {
  fieldKey: string;
  fieldLabel: string;
  from: string;
  to: string;
}

interface SalesActivityItem {
  id: number;
  leadId: number;
  leadCode: string;
  customerLabel: string;
  sourceWebsite: string | null;
  pipelineStatus: string;
  actionType: string;
  actionLabel: string;
  actorName: string;
  fromSalesName: string | null;
  toSalesName: string | null;
  transferReason: string | null;
  note: string | null;
  changes: ActivityChangeItem[];
  createdAt: string;
}

interface ActionItemDto {
  leadId: number;
  leadCode: string;
  customerLabel: string;
  projectName: string | null;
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

interface SalesSummaryRowDto {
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

interface SalesActivityPayload {
  generatedAt: string;
  scope: {
    preset: string;
    from: string | null;
    to: string | null;
    salesId: number | null;
    restrictToSelf: boolean;
    isAnonymized: boolean;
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
}

type ActionBucketKey = 'pendingReceive' | 'overdueFollowUp' | 'quoteOverdue7d' | null;

interface CleanedChatMessage extends SalesActivityItem {
  isSystemActor: boolean;
  cleanSummary: string | null;
  cleanBadgeLabel: string;
  dayKey: string;
  dayLabel: string;
  timeOnly: string;
  mergedCount: number;
}

const SALES_VN_YMD_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const SALES_VN_DATE_FMT = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const SALES_VN_TIME_FMT = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
});

let cachedSalesDayRef = { ts: 0, todayVn: '', yesterdayVn: '' };
function getTodayYesterdayVn() {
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

function getVnDayInfo(iso: string): { dayKey: string; dayLabel: string; timeOnly: string } {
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

function isSystemActivityActor(act: SalesActivityItem): boolean {
  const lowerActor = (act.actorName || '').toLowerCase();
  return (
    lowerActor.includes('hệ thống') ||
    lowerActor.includes('đồng bộ') ||
    lowerActor.includes('gmail') ||
    act.actionType === 'auto_reassign'
  );
}

function cleanSalesChatNote(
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

function buildCleanedChatStream(activities: SalesActivityItem[]): CleanedChatMessage[] {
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

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const STATUS_BADGE_MAP: Record<string, string> = {
  new_lead: 'bg-sky-50 text-sky-700 border-sky-200',
  quoting: 'bg-amber-50 text-amber-700 border-amber-200',
  quote_sent: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  won: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  lost: 'bg-rose-50 text-rose-700 border-rose-200',
};

const ACTION_BADGE_MAP: Record<string, string> = {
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

function formatVnDateTime(iso: string | null): string {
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

export function SalesActivityWorkspace() {
  const { user } = useSession();
  const searchParams = useSearchParams();
  const initialSalesId = searchParams?.get('salesId') || 'all';

  const [salesId, setSalesId] = useState<string>(initialSalesId);
  const [barMetricMode, setBarMetricMode] = useState<
    'grouped' | 'new_lead' | 'quoting' | 'won' | 'lost'
  >('grouped');
  const [preset, setPreset] = useState<string>('30D');
  const [from, setFrom] = useState<string>('');
  const [to, setTo] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [actionTypeFilter, setActionTypeFilter] = useState<string>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'team_process' | 'leads' | 'activities'>('team_process');
  const [expandedSalesIds, setExpandedSalesIds] = useState<number[]>([]);
  const [includeSystemLogs, setIncludeSystemLogs] = useState<boolean>(false);
  const [activeBucket, setActiveBucket] = useState<ActionBucketKey>(null);
  const [hoveredDonutKey, setHoveredDonutKey] = useState<string | null>(null);

  const [data, setData] = useState<SalesActivityPayload | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const urlSalesId = searchParams?.get('salesId');
    if (urlSalesId && urlSalesId !== salesId) {
      setSalesId(urlSalesId);
    }
  }, [searchParams, salesId]);

  const fetchData = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({
        preset,
        salesId,
        status: statusFilter,
        actionType: actionTypeFilter,
      });
      if (preset === 'CUSTOM' && from && to) {
        qs.set('from', from);
        qs.set('to', to);
      }
      if (debouncedSearch) {
        qs.set('search', debouncedSearch);
      }
      const res = await apiRequest<SalesActivityPayload>(`/api/v1/sales/activity?${qs.toString()}`, {
        skipCache: true,
      });
      setData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải dữ liệu hoạt động kinh doanh.');
    } finally {
      setIsLoading(false);
    }
  }, [user, preset, from, to, salesId, statusFilter, actionTypeFilter, debouncedSearch]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  useEffect(() => {
    const unsub = subscribeDataSync(['leads', 'reports', 'notifications'], () => {
      void fetchData();
    });
    return () => unsub();
  }, [fetchData]);

  const handleApplyDate = (next: GoogleAdsDateApplyPayload) => {
    setPreset(next.preset);
    setFrom(next.from);
    setTo(next.to);
  };

  const maxSalesBarValue = useMemo(() => {
    if (!data || data.bySalesChart.length === 0) return 1;
    if (barMetricMode === 'new_lead') {
      return Math.max(1, ...data.bySalesChart.map((r) => r.newLead));
    }
    if (barMetricMode === 'quoting') {
      return Math.max(1, ...data.bySalesChart.map((r) => r.quoting + r.quoteSent));
    }
    if (barMetricMode === 'won') {
      return Math.max(1, ...data.bySalesChart.map((r) => r.won));
    }
    if (barMetricMode === 'lost') {
      return Math.max(1, ...data.bySalesChart.map((r) => r.lost));
    }
    return Math.max(
      1,
      ...data.bySalesChart.flatMap((r) => [r.newLead, r.quoting + r.quoteSent, r.won, r.lost]),
    );
  }, [data, barMetricMode]);

  const donutGeometry = useMemo(() => {
    const items = (data?.byStatusDonut || []).filter((s) => s.count > 0);
    const total = items.reduce((sum, s) => sum + s.count, 0);
    const r = 44;
    const circ = 2 * Math.PI * r;
    let offset = 0;
    const slices = items.map((item) => {
      const frac = total > 0 ? item.count / total : 0;
      const len = frac * circ;
      const slice = {
        ...item,
        pct: total > 0 ? Math.round(frac * 100) : 0,
        dashArray: `${Math.max(2, len - 1.5)} ${circ}`,
        dashOffset: -offset,
      };
      offset += len;
      return slice;
    });
    return { total, slices };
  }, [data?.byStatusDonut]);

  const selectedSalesName = useMemo(() => {
    if (!data) return 'Toàn đội ngũ';
    if (data.scope.restrictToSelf) return user?.fullName || 'Cá nhân';
    if (!data.scope.salesId) return 'Toàn đội ngũ';
    return (
      data.salesList.find((s) => s.id === data.scope.salesId)?.fullName ||
      `Sales #${data.scope.salesId}`
    );
  }, [data, user?.fullName]);

  const cleanedActivities = useMemo(
    () => buildCleanedChatStream(data?.activities || []),
    [data?.activities],
  );

  const visibleActivities = useMemo(() => {
    if (includeSystemLogs) return cleanedActivities;
    return cleanedActivities.filter((a) => !a.isSystemActor);
  }, [cleanedActivities, includeSystemLogs]);

  const leadActivitiesGrouped = useMemo(() => {
    const map = new Map<
      number,
      {
        leadId: number;
        leadCode: string;
        customerLabel: string;
        sourceWebsite: string | null;
        pipelineStatus: string;
        latestAt: string;
        items: CleanedChatMessage[];
      }
    >();
    for (const item of visibleActivities) {
      const existing = map.get(item.leadId);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(item.leadId, {
          leadId: item.leadId,
          leadCode: item.leadCode,
          customerLabel: item.customerLabel,
          sourceWebsite: item.sourceWebsite,
          pipelineStatus: item.pipelineStatus,
          latestAt: item.createdAt,
          items: [item],
        });
      }
    }
    return Array.from(map.values());
  }, [visibleActivities]);

  const salesProcessList = useMemo(() => {
    const summaries = data?.bySalesSummary || [];
    const chartMap = new Map<number, SalesChartRow>();
    for (const c of data?.bySalesChart || []) {
      if (c.salesUserId !== null) chartMap.set(c.salesUserId, c);
    }
    const leadsBySales = new Map<number, SalesLeadItem[]>();
    for (const l of data?.leads || []) {
      if (l.assignedSalesId === null) continue;
      const arr = leadsBySales.get(l.assignedSalesId) || [];
      arr.push(l);
      leadsBySales.set(l.assignedSalesId, arr);
    }

    return summaries.map((s) => {
      const chart = chartMap.get(s.salesId);
      const salesLeads = leadsBySales.get(s.salesId) || [];
      const newLeadCount = chart?.newLead ?? salesLeads.filter((l) => l.pipelineStatus === 'new_lead').length;
      const quotingCount = chart?.quoting ?? salesLeads.filter((l) => l.pipelineStatus === 'quoting').length;
      const quoteSentCount = chart?.quoteSent ?? salesLeads.filter((l) => l.pipelineStatus === 'quote_sent').length;
      const wonCount = chart?.won ?? salesLeads.filter((l) => l.pipelineStatus === 'won').length;
      const lostCount = chart?.lost ?? salesLeads.filter((l) => l.pipelineStatus === 'lost').length;
      const stageTotal = Math.max(1, newLeadCount + quotingCount + quoteSentCount + wonCount + lostCount);
      return {
        ...s,
        newLeadCount,
        quotingCount,
        quoteSentCount,
        wonCount,
        lostCount,
        stageTotal,
        leads: salesLeads,
      };
    });
  }, [data?.bySalesSummary, data?.bySalesChart, data?.leads]);

  const leadFilterAccessors = useMemo(
    () => ({
      leadCode: (l: SalesLeadItem) => formatCompactLeadCode(l.leadCode),
      customerLabel: (l: SalesLeadItem) => l.customerLabel,
      productLabel: (l: SalesLeadItem) => l.productLabel,
      assignedSalesName: (l: SalesLeadItem) => l.assignedSalesName,
      pipelineStatusLabel: (l: SalesLeadItem) => l.pipelineStatusLabel,
      lastActivityLabel: (l: SalesLeadItem) => l.lastActivityLabel || 'Chưa có',
    }),
    [],
  );
  const leadsColFilter = useTableColumnFilters(data?.leads || [], leadFilterAccessors);

  const salesSummaryFilterAccessors = useMemo(
    () => ({
      salesName: (r: SalesSummaryRowDto) => r.salesName,
      assignedInPeriod: (r: SalesSummaryRowDto) => r.assignedInPeriod,
      receivedInPeriod: (r: SalesSummaryRowDto) => r.receivedInPeriod,
      quotesSentInPeriod: (r: SalesSummaryRowDto) => r.quotesSentInPeriod,
      currentOverdueCount: (r: SalesSummaryRowDto) => r.currentOverdueCount,
      lastBusinessActivityLabel: (r: SalesSummaryRowDto) =>
        r.lastBusinessActivityLabel || 'Chưa ghi nhận',
    }),
    [],
  );
  const salesSummaryColFilter = useTableColumnFilters(
    data?.bySalesSummary || [],
    salesSummaryFilterAccessors,
  );

  const activeBucketInfo = useMemo(() => {
    if (!activeBucket || !data?.actionNeeded) return null;
    if (activeBucket === 'pendingReceive') {
      return {
        title: 'Lead chờ tiếp nhận',
        tone: 'amber' as const,
        items: data.actionNeeded.pendingReceive.items,
      };
    }
    if (activeBucket === 'overdueFollowUp') {
      return {
        title: 'Việc theo dõi quá hạn',
        tone: 'rose' as const,
        items: data.actionNeeded.overdueFollowUp.items,
      };
    }
    return {
      title: 'Báo giá quá 7 ngày chưa phản hồi',
      tone: 'orange' as const,
      items: data.actionNeeded.quoteOverdue7d.items,
    };
  }, [activeBucket, data?.actionNeeded]);

  const kpis = data?.kpis;

  return (
    <div className="space-y-3">
      {/* HEADER & FILTERS */}
      <section className="rounded-2xl bg-white border border-slate-200/75 p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#EEF2FF] text-[#1E3A8A] grid place-items-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">
                Hoạt động &amp; Tiến độ Kinh doanh
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#1E3A8A] text-xs font-semibold">
                {selectedSalesName}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Theo dõi hiệu suất từng nhân viên Sales, tiến độ xử lý Lead và nhật ký thay đổi từ đầu đến cuối.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!data?.scope.restrictToSelf && (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
              <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                aria-label="Chọn nhân viên Sales"
                value={salesId}
                onChange={(e) => setSalesId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none pr-1"
              >
                <option value="all">Tất cả Sales</option>
                {(data?.salesList || []).map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.fullName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <GoogleAdsDateRangePicker
            preset={preset}
            from={from}
            to={to}
            allowAll={true}
            size="sm"
            align="right"
            onApply={handleApplyDate}
          />

          <button
            type="button"
            onClick={() => void fetchData()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* 4 KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-white border border-slate-200/75 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Tổng Lead được giao
            </span>
            <span className="w-8 h-8 rounded-xl bg-blue-50 text-[#1E3A8A] grid place-items-center">
              <FileText className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[28px] leading-none font-extrabold text-slate-900 tabular-nums">
              <AnimatedMetricNumber value={kpis?.totalLeads ?? 0} />
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-semibold">
              Chờ nhận {kpis?.pendingReceive ?? 0}
            </span>
          </div>
          <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
            Hồ sơ hợp lệ trong kỳ lọc hiện tại
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/75 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Đang báo giá
            </span>
            <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 grid place-items-center">
              <Sparkles className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[28px] leading-none font-extrabold text-slate-900 tabular-nums">
              <AnimatedMetricNumber value={kpis?.quotingCount ?? 0} />
            </span>
            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
              Đang soạn &amp; Đã gửi
            </span>
          </div>
          <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
            Cơ hội đang theo dõi phản hồi khách
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/75 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Đã chốt thành công
            </span>
            <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 grid place-items-center">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[28px] leading-none font-extrabold text-emerald-700 tabular-nums">
              <AnimatedMetricNumber value={kpis?.wonCount ?? 0} />
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold tabular-nums">
              Tỷ lệ chốt {kpis?.winRatePct ?? 0}%
            </span>
          </div>
          <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
            Thất bại trong kỳ: <strong className="text-slate-700">{kpis?.lostCount ?? 0}</strong> hồ sơ
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/75 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Tương tác ghi nhận
            </span>
            <span className="w-8 h-8 rounded-xl bg-violet-50 text-violet-600 grid place-items-center">
              <Activity className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[28px] leading-none font-extrabold text-slate-900 tabular-nums">
              <AnimatedMetricNumber value={kpis?.activityCount ?? 0} />
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
              Lượt thao tác
            </span>
          </div>
          <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
            Ghi chú, chuyển trạng thái &amp; bàn giao
          </p>
        </div>
      </div>

      {/* CHARTS ROW */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch">
        {/* LEFT: Vertical Column Chart + Horizontal Detail Toggle by Sales */}
        <section className="xl:col-span-7 rounded-2xl bg-white border border-slate-200/75 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#1E3A8A]" />
              <h2 className="text-sm font-bold text-slate-900">
                Biểu đồ cột: Hiệu suất &amp; Tiến độ Lead theo Sales
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/90 p-1 text-[11px]">
              {(
                [
                  { key: 'grouped', label: 'Tất cả (tách cột)', dot: '' },
                  { key: 'new_lead', label: 'Mới', dot: 'bg-sky-500' },
                  { key: 'quoting', label: 'Báo giá', dot: 'bg-amber-400' },
                  { key: 'won', label: 'Đã chốt', dot: 'bg-emerald-500' },
                  { key: 'lost', label: 'Thất bại', dot: 'bg-rose-400' },
                ] as const
              ).map((opt) => {
                const active = barMetricMode === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setBarMetricMode(opt.key)}
                    className={`px-2 py-1 rounded-lg font-semibold inline-flex items-center gap-1 transition ${
                      active
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.dot && <i className={`w-2 h-2 rounded-xs ${opt.dot} inline-block`} />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {!data || data.bySalesChart.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Chưa có dữ liệu Sales trong khoảng thời gian đã chọn.
            </div>
          ) : (
            <div className="overflow-x-auto pb-1">
              <div className="min-w-[440px] h-[240px] pt-6 pb-2 px-2 flex items-end justify-around gap-3 border-b border-slate-200/90">
                {data.bySalesChart.map((row) => {
                  const isSelected =
                    row.salesUserId !== null && String(row.salesUserId) === salesId;
                  const quotingCombined = row.quoting + row.quoteSent;
                  const barMaxPx = 152;
                  const scaleBar = (val: number) =>
                    val > 0 ? Math.max(10, Math.round((val / maxSalesBarValue) * barMaxPx)) : 4;
                  const shortName = row.salesFullName
                    .trim()
                    .split(/\s+/)
                    .slice(-2)
                    .join(' ');

                  const metricSeries = [
                    { key: 'new_lead', label: 'Mới', value: row.newLead, color: 'bg-sky-500' },
                    { key: 'quoting', label: 'Báo giá', value: quotingCombined, color: 'bg-amber-400' },
                    { key: 'won', label: 'Đã chốt', value: row.won, color: 'bg-emerald-500' },
                    { key: 'lost', label: 'Thất bại', value: row.lost, color: 'bg-rose-400' },
                  ] as const;

                  const singleSeries = metricSeries.find((m) => m.key === barMetricMode);

                  return (
                    <button
                      key={row.salesUserId ?? 'unassigned'}
                      type="button"
                      title={`${row.salesFullName}: Tổng ${row.total} Lead (Mới ${row.newLead} · Báo giá ${quotingCombined} · Đã chốt ${row.won} · Thất bại ${row.lost})`}
                      onClick={() => {
                        if (!data.scope.restrictToSelf && row.salesUserId !== null) {
                          setSalesId((prev) =>
                            prev === String(row.salesUserId) ? 'all' : String(row.salesUserId),
                          );
                        }
                      }}
                      className={`group flex-1 max-w-[118px] flex flex-col items-center justify-end gap-1.5 px-1.5 py-1 rounded-xl transition ${
                        isSelected ? 'bg-blue-50/70 ring-1 ring-[#1E3A8A]/30' : 'hover:bg-slate-50'
                      }`}
                    >
                      {barMetricMode === 'grouped' ? (
                        <div className="h-[168px] flex items-end justify-center gap-1.5">
                          {metricSeries.map((seg) => (
                            <div
                              key={seg.key}
                              className="flex flex-col items-center justify-end gap-0.5"
                              title={`${seg.label}: ${seg.value}`}
                            >
                              <span className="text-[10px] font-bold text-slate-600 tabular-nums leading-none">
                                {seg.value}
                              </span>
                              <div
                                style={{ height: `${scaleBar(seg.value)}px` }}
                                className={`w-3.5 sm:w-4 rounded-t-md transition-transform group-hover:scale-y-[1.03] ${
                                  seg.value > 0 ? seg.color : 'bg-slate-200/80'
                                }`}
                              />
                            </div>
                          ))}
                        </div>
                      ) : (
                        singleSeries && (
                          <div className="h-[168px] flex flex-col items-center justify-end gap-1">
                            <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                              {singleSeries.value}
                            </span>
                            <div
                              style={{ height: `${scaleBar(singleSeries.value)}px` }}
                              className={`w-10 sm:w-11 rounded-t-lg transition-transform group-hover:scale-[1.03] ${
                                singleSeries.value > 0 ? singleSeries.color : 'bg-slate-200/80'
                              }`}
                            />
                          </div>
                        )
                      )}

                      <span
                        className={`text-[11px] font-semibold truncate max-w-[96px] text-center leading-tight mt-1 ${
                          isSelected ? 'text-[#1E3A8A] font-bold' : 'text-slate-700'
                        }`}
                      >
                        {shortName}
                      </span>
                      <span className="text-[10px] text-slate-500 font-semibold tabular-nums">
                        Tổng {row.total} · Chốt <strong className="text-emerald-700">{row.won}</strong>
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400 mt-2">
                Chọn từng trạng thái ở góc trên để xem biểu đồ riêng hoặc nhấn trực tiếp vào cột nhân viên để lọc bảng tiến độ bên dưới.
              </p>
            </div>
          )}
        </section>

        {/* RIGHT: Status Donut + Product Group */}
        <section className="xl:col-span-5 rounded-2xl bg-white border border-slate-200/75 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PieChart className="w-4 h-4 text-[#1E3A8A]" />
              <h2 className="text-sm font-bold text-slate-900">
                Phân bổ Trạng thái &amp; Nhóm SP
              </h2>
            </div>
            <TrendingUp className="w-4 h-4 text-slate-400" />
          </div>

          {donutGeometry.total === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Chưa có Lead để vẽ biểu đồ tỷ trọng.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-4 my-auto">
              <div className="relative w-36 h-36 shrink-0">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" role="img" aria-label="Biểu đồ phân bổ trạng thái Lead">
                  <circle cx="60" cy="60" r="44" fill="none" stroke="#F1F5F9" strokeWidth="14" />
                  {donutGeometry.slices.map((sl) => (
                    <circle
                      key={sl.key}
                      cx="60"
                      cy="60"
                      r="44"
                      fill="none"
                      stroke={sl.color}
                      strokeWidth={hoveredDonutKey === sl.key ? 17 : 14}
                      strokeDasharray={sl.dashArray}
                      strokeDashoffset={sl.dashOffset}
                      className="transition-all cursor-pointer"
                      onMouseEnter={() => setHoveredDonutKey(sl.key)}
                      onMouseLeave={() => setHoveredDonutKey(null)}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-2xl font-extrabold text-slate-900 tabular-nums leading-none">
                    {donutGeometry.total}
                  </span>
                  <span className="text-[10px] font-medium text-slate-400 mt-1">Hồ sơ</span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-1.5">
                {(data?.byStatusDonut || []).map((st) => {
                  const pct =
                    donutGeometry.total > 0
                      ? Math.round((st.count / donutGeometry.total) * 100)
                      : 0;
                  return (
                    <div
                      key={st.key}
                      onMouseEnter={() => setHoveredDonutKey(st.key)}
                      onMouseLeave={() => setHoveredDonutKey(null)}
                      className={`flex items-center justify-between gap-2 text-xs px-2 py-1 rounded-lg transition ${
                        hoveredDonutKey === st.key ? 'bg-slate-50' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: st.color }}
                        />
                        <span className="text-slate-700 font-medium truncate">{st.label}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <strong className="text-slate-900">{st.count}</strong>
                        <span className="text-[11px] text-slate-400 w-8 text-right">{pct}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
            {(data?.byProductGroup || []).map((pg) => (
              <span
                key={pg.key}
                className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 font-medium tabular-nums"
              >
                {pg.label}: <strong className="text-slate-900">{pg.count}</strong>
              </span>
            ))}
          </div>
        </section>
      </div>

      {/* CẦN XỬ LÝ NGAY (TẠI THỜI ĐIỂM XEM) */}
      {data?.actionNeeded && (
        <section className="rounded-2xl bg-white border border-slate-200/75 p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                Cần xử lý ngay (tại thời điểm xem)
              </h2>
            </div>
            <span className="text-[11px] text-slate-400">
              Bấm vào từng mục để mở nhanh danh sách hồ sơ cần đôn đốc
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() =>
                setActiveBucket((prev) => (prev === 'pendingReceive' ? null : 'pendingReceive'))
              }
              className={`text-left rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 transition ${
                activeBucket === 'pendingReceive'
                  ? 'border-amber-400 bg-amber-50/90 ring-2 ring-amber-200/70'
                  : 'border-amber-200/80 bg-amber-50/40 hover:bg-amber-50/80'
              }`}
            >
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-amber-800 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>Lead chờ tiếp nhận</span>
                </p>
                <p className="text-[11px] text-amber-700/80 mt-0.5 truncate">
                  Sales chưa xác nhận nhận hồ sơ
                </p>
              </div>
              <span className="text-xl font-extrabold text-amber-700 tabular-nums shrink-0">
                {data.actionNeeded.pendingReceive.count}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setActiveBucket((prev) => (prev === 'overdueFollowUp' ? null : 'overdueFollowUp'))
              }
              className={`text-left rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 transition ${
                activeBucket === 'overdueFollowUp'
                  ? 'border-rose-400 bg-rose-50/90 ring-2 ring-rose-200/70'
                  : 'border-rose-200/80 bg-rose-50/40 hover:bg-rose-50/80'
              }`}
            >
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-rose-800 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Việc theo dõi quá hạn</span>
                </p>
                <p className="text-[11px] text-rose-700/80 mt-0.5 truncate">
                  Chậm tiếp nhận &gt;24h hoặc kẹt &gt;7 ngày
                </p>
              </div>
              <span className="text-xl font-extrabold text-rose-700 tabular-nums shrink-0">
                {data.actionNeeded.overdueFollowUp.count}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setActiveBucket((prev) => (prev === 'quoteOverdue7d' ? null : 'quoteOverdue7d'))
              }
              className={`text-left rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 transition ${
                activeBucket === 'quoteOverdue7d'
                  ? 'border-orange-400 bg-orange-50/90 ring-2 ring-orange-200/70'
                  : 'border-orange-200/80 bg-orange-50/40 hover:bg-orange-50/80'
              }`}
            >
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-orange-800 flex items-center gap-1.5">
                  <FileWarning className="w-3.5 h-3.5 shrink-0" />
                  <span>Báo giá &gt;7 ngày chưa phản hồi</span>
                </p>
                <p className="text-[11px] text-orange-700/80 mt-0.5 truncate">
                  Cần gọi nhắc chốt phương án
                </p>
              </div>
              <span className="text-xl font-extrabold text-orange-700 tabular-nums shrink-0">
                {data.actionNeeded.quoteOverdue7d.count}
              </span>
            </button>
          </div>

          {activeBucketInfo && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">
                  {activeBucketInfo.title} ({activeBucketInfo.items.length})
                </span>
                <button
                  type="button"
                  onClick={() => setActiveBucket(null)}
                  className="p-1 rounded-lg hover:bg-slate-200/70 text-slate-500"
                  aria-label="Đóng danh sách cần xử lý"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {activeBucketInfo.items.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  Không có hồ sơ nào trong nhóm này tại thời điểm xem.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-56 overflow-y-auto [scrollbar-width:thin]">
                  {activeBucketInfo.items.map((item) => (
                    <div
                      key={`${activeBucket}-${item.leadId}`}
                      className="rounded-xl bg-white border border-slate-200/80 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-[#1E3A8A]">
                            {formatCompactLeadCode(item.leadCode)}
                          </span>
                          <span className="text-slate-400">·</span>
                          <strong className="text-slate-900 truncate">{item.customerLabel}</strong>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {item.assignedSalesName} · {item.reasonLabel}
                        </p>
                      </div>
                      <Link
                        href={`/leads?highlight=${item.leadId}`}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#1E3A8A] text-[11px] font-semibold"
                      >
                        <span>Mở</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* DETAIL TABS SECTION — TOÀN CẢNH QUY TRÌNH HOẠT ĐỘNG SALES */}
      <section className="rounded-2xl bg-white border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-xl bg-slate-100/90 p-1 text-xs self-start">
            <button
              type="button"
              onClick={() => setActiveTab('team_process')}
              className={`px-3.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
                activeTab === 'team_process'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Toàn cảnh quy trình Sales ({salesProcessList.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('leads')}
              className={`px-3.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
                activeTab === 'leads'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Tiến độ tất cả Lead ({data?.leads.length ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('activities')}
              className={`px-3.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
                activeTab === 'activities'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Nhật ký theo từng Lead ({leadActivitiesGrouped.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm mã Lead, khách hàng, ghi chú..."
                className="w-56 rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1E3A8A] focus:bg-white focus:outline-none"
              />
            </div>

            {activeTab === 'leads' ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  aria-label="Lọc trạng thái Lead"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
                >
                  <option value="all">Mọi trạng thái</option>
                  <option value="new_lead">Vừa nhận thông tin</option>
                  <option value="quoting">Đang soạn báo giá</option>
                  <option value="quote_sent">Đã gửi báo giá</option>
                  <option value="won">Chốt thành công</option>
                  <option value="lost">Thất bại</option>
                </select>
              </div>
            ) : activeTab === 'activities' ? (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  aria-label="Lọc loại hoạt động"
                  value={actionTypeFilter}
                  onChange={(e) => setActionTypeFilter(e.target.value)}
                  className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
                >
                  <option value="all">Mọi loại thao tác</option>
                  <option value="status_change">Chuyển trạng thái</option>
                  <option value="add_note">Ghi chú tương tác</option>
                  <option value="reassign_sales">Chuyển giao Sales</option>
                  <option value="confirm_receive">Xác nhận tiếp nhận</option>
                  <option value="update_info">Cập nhật hồ sơ</option>
                  <option value="create_lead">Tiếp nhận Lead mới</option>
                </select>
              </div>
            ) : null}
          </div>
        </div>

        {activeTab === 'team_process' ? (
          <div className="p-4 space-y-4 bg-slate-50/40">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="text-slate-600">
                Theo dõi trực tiếp <strong>hiệu suất &amp; quy trình xử lý 4 bước</strong> (Tiếp nhận → Báo giá → Gửi BG → Chốt) của từng nhân viên Sales.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedSalesIds((prev) =>
                      prev.length === salesProcessList.length
                        ? []
                        : salesProcessList.map((s) => s.salesId),
                    )
                  }
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold transition"
                >
                  {expandedSalesIds.length === salesProcessList.length && salesProcessList.length > 0
                    ? 'Thu gọn tất cả'
                    : 'Mở quy trình tất cả Sales'}
                </button>
              </div>
            </div>

            {/* Bảng lọc nhanh tổng hợp theo nhân viên */}
            <ActiveColumnFiltersBar
              filters={salesSummaryColFilter.filters}
              labels={{
                salesName: 'Nhân viên Sales',
                assignedInPeriod: 'Được giao',
                receivedInPeriod: 'Đã tiếp nhận',
                quotesSentInPeriod: 'Đã gửi báo giá',
                currentOverdueCount: 'Đang quá hạn',
                lastBusinessActivityLabel: 'Hoạt động gần nhất',
              }}
              onClearOne={(k) => salesSummaryColFilter.setColumnFilter(k, null)}
              onClearAll={salesSummaryColFilter.clearAllFilters}
            />

            {/* Bảng tổng hợp nhanh theo nhân viên có lọc cột Excel */}
            {salesSummaryColFilter.filteredRows.length > 0 && (
              <div className="rounded-xl bg-white border border-slate-200/80 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[11px] text-slate-500 uppercase tracking-wider border-b border-slate-100 bg-slate-50/80">
                    <tr>
                      <th className="py-2 pl-3.5 pr-2 font-semibold">
                        <ColumnFilterHeader
                          colKey="salesName"
                          label="Nhân viên Sales"
                          filters={salesSummaryColFilter.filters}
                          options={salesSummaryColFilter.getUniqueOptions('salesName')}
                          onChangeFilter={salesSummaryColFilter.setColumnFilter}
                        />
                      </th>
                      <th className="py-2 px-2 font-semibold text-right">
                        <ColumnFilterHeader
                          colKey="assignedInPeriod"
                          label="Giao (kỳ)"
                          align="right"
                          filters={salesSummaryColFilter.filters}
                          options={salesSummaryColFilter.getUniqueOptions('assignedInPeriod')}
                          onChangeFilter={salesSummaryColFilter.setColumnFilter}
                        />
                      </th>
                      <th className="py-2 px-2 font-semibold text-right">
                        <ColumnFilterHeader
                          colKey="receivedInPeriod"
                          label="Đã nhận"
                          align="right"
                          filters={salesSummaryColFilter.filters}
                          options={salesSummaryColFilter.getUniqueOptions('receivedInPeriod')}
                          onChangeFilter={salesSummaryColFilter.setColumnFilter}
                        />
                      </th>
                      <th className="py-2 px-2 font-semibold text-right">
                        <ColumnFilterHeader
                          colKey="quotesSentInPeriod"
                          label="Báo giá"
                          align="right"
                          filters={salesSummaryColFilter.filters}
                          options={salesSummaryColFilter.getUniqueOptions('quotesSentInPeriod')}
                          onChangeFilter={salesSummaryColFilter.setColumnFilter}
                        />
                      </th>
                      <th className="py-2 px-2 font-semibold text-right">
                        <ColumnFilterHeader
                          colKey="currentOverdueCount"
                          label="Quá hạn"
                          align="right"
                          filters={salesSummaryColFilter.filters}
                          options={salesSummaryColFilter.getUniqueOptions('currentOverdueCount')}
                          onChangeFilter={salesSummaryColFilter.setColumnFilter}
                        />
                      </th>
                      <th className="py-2 pl-2 pr-3.5 font-semibold">
                        <ColumnFilterHeader
                          colKey="lastBusinessActivityLabel"
                          label="Hoạt động gần nhất"
                          filters={salesSummaryColFilter.filters}
                          options={salesSummaryColFilter.getUniqueOptions('lastBusinessActivityLabel')}
                          onChangeFilter={salesSummaryColFilter.setColumnFilter}
                        />
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {salesSummaryColFilter.filteredRows.map((row) => (
                      <tr
                        key={`sum-${row.salesId}`}
                        onClick={() =>
                          setExpandedSalesIds((prev) =>
                            prev.includes(row.salesId) ? prev : [...prev, row.salesId],
                          )
                        }
                        className="hover:bg-blue-50/40 cursor-pointer transition"
                      >
                        <td className="py-2 pl-3.5 pr-2 font-semibold text-slate-900 whitespace-nowrap">
                          {row.salesName}
                        </td>
                        <td className="py-2 px-2 text-right font-bold tabular-nums">{row.assignedInPeriod}</td>
                        <td className="py-2 px-2 text-right font-bold text-emerald-700 tabular-nums">{row.receivedInPeriod}</td>
                        <td className="py-2 px-2 text-right font-bold text-indigo-700 tabular-nums">{row.quotesSentInPeriod}</td>
                        <td className="py-2 px-2 text-right tabular-nums">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              row.currentOverdueCount > 0
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {row.currentOverdueCount}
                          </span>
                        </td>
                        <td className="py-2 pl-2 pr-3.5 text-slate-600 truncate max-w-[240px]">
                          {row.lastBusinessActivityLabel || 'Chưa ghi nhận'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {salesProcessList.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
                Chưa có dữ liệu nhân viên Sales trong kỳ lọc hiện tại.
              </div>
            ) : (
              <div className="space-y-3">
                {salesProcessList
                  .filter((s) =>
                    salesSummaryColFilter.activeFilterCount === 0
                      ? true
                      : salesSummaryColFilter.filteredRows.some((r) => r.salesId === s.salesId),
                  )
                  .map((s, sIdx) => {
                  const isExpanded =
                    expandedSalesIds.includes(s.salesId) ||
                    (expandedSalesIds.length === 0 && sIdx === 0);

                  return (
                    <div
                      key={s.salesId}
                      className="rounded-2xl bg-white border border-slate-200/90 shadow-2xs overflow-hidden"
                    >
                      {/* Header thẻ từng nhân viên */}
                      <div className="p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-full bg-[#1E3A8A] text-white text-xs font-extrabold grid place-items-center shrink-0">
                            {getInitials(s.salesName)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-bold text-slate-900">{s.salesName}</h3>
                              <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#1E3A8A] text-[11px] font-semibold tabular-nums">
                                Tổng kỳ: {s.assignedInPeriod}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold tabular-nums">
                                Đang mở: {s.openLeadCount} Lead
                              </span>
                              {s.currentPendingReceiveCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold tabular-nums">
                                  Chờ nhận: {s.currentPendingReceiveCount}
                                </span>
                              )}
                              {s.currentOverdueCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold tabular-nums">
                                  Quá hạn: {s.currentOverdueCount}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-1">
                              {s.lastBusinessActivityLabel
                                ? `Thao tác gần nhất: ${s.lastBusinessActivityLabel} (${formatVnDateTime(s.lastBusinessActivityAt)})`
                                : 'Chưa ghi nhận thao tác cập nhật mới trong CRM'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSalesIds((prev) =>
                                isExpanded
                                  ? prev.filter((id) => id !== s.salesId)
                                  : [...prev.filter((id) => id !== s.salesId), s.salesId],
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-blue-50 text-xs font-semibold text-[#1E3A8A] transition shrink-0"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                            <span>Quy trình {s.leads.length} Lead</span>
                          </button>
                        </div>
                      </div>

                      {/* 5 ô trạng thái tách rời rõ ràng giống tab Quản lí khách */}
                      <div className="px-4 pb-3.5 grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        <div className="rounded-xl border border-sky-200/80 bg-sky-50/45 px-3 py-2 flex flex-col justify-between gap-1">
                          <span className="text-[11px] font-semibold text-sky-900">
                            Vừa nhận thông tin
                          </span>
                          <div className="flex items-baseline justify-between gap-2">
                            <strong className="text-lg font-extrabold text-sky-700 tabular-nums leading-none">
                              {s.newLeadCount}
                            </strong>
                            <span className="text-[10px] text-sky-700/80">Đã nhận: {s.receivedInPeriod}</span>
                          </div>
                        </div>
                        <div className="rounded-xl border border-amber-200/80 bg-amber-50/45 px-3 py-2 flex flex-col justify-between gap-1">
                          <span className="text-[11px] font-semibold text-amber-900">
                            Đang soạn báo giá
                          </span>
                          <strong className="text-lg font-extrabold text-amber-700 tabular-nums leading-none">
                            {s.quotingCount}
                          </strong>
                        </div>
                        <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/45 px-3 py-2 flex flex-col justify-between gap-1">
                          <span className="text-[11px] font-semibold text-indigo-900">
                            Đã gửi báo giá
                          </span>
                          <strong className="text-lg font-extrabold text-indigo-700 tabular-nums leading-none">
                            {s.quoteSentCount}
                          </strong>
                        </div>
                        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/45 px-3 py-2 flex flex-col justify-between gap-1">
                          <span className="text-[11px] font-semibold text-emerald-900">
                            Chốt thành công
                          </span>
                          <strong className="text-lg font-extrabold text-emerald-700 tabular-nums leading-none">
                            {s.wonCount}
                          </strong>
                        </div>
                        <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 px-3 py-2 flex flex-col justify-between gap-1 col-span-2 sm:col-span-1">
                          <span className="text-[11px] font-semibold text-rose-900">
                            Thất bại
                          </span>
                          <strong className="text-lg font-extrabold text-rose-700 tabular-nums leading-none">
                            {s.lostCount}
                          </strong>
                        </div>
                      </div>

                      {/* Danh sách quy trình từng Lead của nhân viên này */}
                      {isExpanded && (
                        <div className="border-t border-slate-100 bg-slate-50/50 divide-y divide-slate-100 max-h-[380px] overflow-y-auto [scrollbar-width:thin]">
                          {s.leads.length === 0 ? (
                            <p className="py-5 text-center text-xs text-slate-400">
                              Không có Lead phát sinh trong kỳ lọc hiện tại cho {s.salesName}.
                            </p>
                          ) : (
                            s.leads.map((lead) => {
                              const stepReceiveDone = Boolean(lead.receivedAt) || lead.pipelineStatus !== 'new_lead';
                              const stepQuotingDone = ['quoting', 'quote_sent', 'won'].includes(lead.pipelineStatus);
                              const stepSentDone = ['quote_sent', 'won'].includes(lead.pipelineStatus);
                              const isWon = lead.pipelineStatus === 'won';
                              const isLost = lead.pipelineStatus === 'lost';
                              const cleanedLastNote = cleanSalesChatNote(
                                lead.lastActivityNote,
                                lead.sourceWebsite,
                                null,
                              );

                              return (
                                <div
                                  key={lead.id}
                                  className="px-4 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-xs hover:bg-white transition"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-mono font-bold text-[#1E3A8A]">
                                        {formatCompactLeadCode(lead.leadCode)}
                                      </span>
                                      <strong className="text-slate-900 truncate max-w-[240px]">
                                        {lead.customerLabel}
                                      </strong>
                                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium truncate max-w-[160px]">
                                        {lead.productLabel}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                      {cleanedLastNote
                                        ? `${lead.lastActivityLabel || 'Ghi chú'}: ${cleanedLastNote}`
                                        : lead.lastActivityLabel || 'Chưa có cập nhật chi tiết từ Sales'}
                                    </p>
                                  </div>

                                  {/* Quy trình 4 bước trực quan */}
                                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                        stepReceiveDone
                                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                          : 'bg-amber-50 border-amber-200 text-amber-800'
                                      }`}
                                    >
                                      1. {stepReceiveDone ? 'Đã nhận' : 'Chờ nhận'}
                                    </span>
                                    <span className="text-slate-300">→</span>
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                        stepQuotingDone
                                          ? 'bg-blue-50 border-blue-200 text-[#1E3A8A]'
                                          : 'bg-white border-slate-200 text-slate-400'
                                      }`}
                                    >
                                      2. Báo giá
                                    </span>
                                    <span className="text-slate-300">→</span>
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                        stepSentDone
                                          ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                          : 'bg-white border-slate-200 text-slate-400'
                                      }`}
                                    >
                                      3. Gửi BG
                                    </span>
                                    <span className="text-slate-300">→</span>
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                        isWon
                                          ? 'bg-emerald-600 border-emerald-600 text-white'
                                          : isLost
                                            ? 'bg-rose-50 border-rose-300 text-rose-700'
                                            : 'bg-white border-slate-200 text-slate-400'
                                      }`}
                                    >
                                      4. {isWon ? 'Đã chốt' : isLost ? 'Thất bại' : 'Chốt'}
                                    </span>

                                    <Link
                                      href={`/leads?highlight=${lead.id}`}
                                      className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-[#1E3A8A] font-semibold text-[11px]"
                                    >
                                      <span>Mở</span>
                                      <ArrowRight className="w-3 h-3" />
                                    </Link>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === 'leads' ? (
          <div className="space-y-2 p-3">
            <ActiveColumnFiltersBar
              filters={leadsColFilter.filters}
              labels={{
                leadCode: 'Mã Lead',
                customerLabel: 'Khách hàng',
                productLabel: 'Sản phẩm',
                assignedSalesName: 'Sales phụ trách',
                pipelineStatusLabel: 'Trạng thái',
                lastActivityLabel: 'Tương tác gần nhất',
              }}
              onClearOne={(k) => leadsColFilter.setColumnFilter(k, null)}
              onClearAll={leadsColFilter.clearAllFilters}
            />
            <div className="overflow-x-auto max-h-[560px]">
              <table className="w-full text-left text-xs">
                <thead className="text-[11px] text-slate-500 uppercase tracking-wider border-b border-slate-100 bg-slate-50/80 sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 pl-4 pr-3 font-semibold">
                      <ColumnFilterHeader
                        colKey="leadCode"
                        label="Mã Lead"
                        filters={leadsColFilter.filters}
                        options={leadsColFilter.getUniqueOptions('leadCode')}
                        onChangeFilter={leadsColFilter.setColumnFilter}
                      />
                    </th>
                    <th className="py-2.5 px-3 font-semibold">
                      <ColumnFilterHeader
                        colKey="customerLabel"
                        label="Khách hàng / Dự án"
                        filters={leadsColFilter.filters}
                        options={leadsColFilter.getUniqueOptions('customerLabel')}
                        onChangeFilter={leadsColFilter.setColumnFilter}
                      />
                    </th>
                    <th className="py-2.5 px-3 font-semibold">
                      <ColumnFilterHeader
                        colKey="productLabel"
                        label="Sản phẩm"
                        filters={leadsColFilter.filters}
                        options={leadsColFilter.getUniqueOptions('productLabel')}
                        onChangeFilter={leadsColFilter.setColumnFilter}
                      />
                    </th>
                    <th className="py-2.5 px-3 font-semibold">
                      <ColumnFilterHeader
                        colKey="assignedSalesName"
                        label="Sales phụ trách"
                        filters={leadsColFilter.filters}
                        options={leadsColFilter.getUniqueOptions('assignedSalesName')}
                        onChangeFilter={leadsColFilter.setColumnFilter}
                      />
                    </th>
                    <th className="py-2.5 px-3 font-semibold">
                      <ColumnFilterHeader
                        colKey="pipelineStatusLabel"
                        label="Trạng thái & Bước"
                        filters={leadsColFilter.filters}
                        options={leadsColFilter.getUniqueOptions('pipelineStatusLabel')}
                        onChangeFilter={leadsColFilter.setColumnFilter}
                      />
                    </th>
                    <th className="py-2.5 px-3 font-semibold">
                      <ColumnFilterHeader
                        colKey="lastActivityLabel"
                        label="Tương tác gần nhất"
                        filters={leadsColFilter.filters}
                        options={leadsColFilter.getUniqueOptions('lastActivityLabel')}
                        onChangeFilter={leadsColFilter.setColumnFilter}
                      />
                    </th>
                    <th className="py-2.5 pl-3 pr-4 font-semibold text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!data || leadsColFilter.filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-xs text-slate-400">
                        Không có Lead phù hợp bộ lọc hiện tại.
                      </td>
                    </tr>
                  ) : (
                    leadsColFilter.filteredRows.map((lead) => {
                      const cleanNote = cleanSalesChatNote(
                        lead.lastActivityNote,
                        lead.sourceWebsite,
                        null,
                      );
                      return (
                        <tr key={lead.id} className="hover:bg-slate-50/75 transition">
                          <td className="py-2.5 pl-4 pr-3 whitespace-nowrap">
                            <span className="font-mono font-bold text-[#1E3A8A]" title={lead.leadCode}>
                              {formatCompactLeadCode(lead.leadCode)}
                            </span>
                            <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                              {formatVnDateTime(lead.createdAt)}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 max-w-[240px]">
                            <p className="font-semibold text-slate-900 truncate">{lead.customerLabel}</p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {lead.sourceWebsite || lead.contactChannel}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 max-w-[180px] truncate text-slate-700">
                            {lead.productLabel}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap font-medium text-slate-800">
                            {lead.assignedSalesName}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                                STATUS_BADGE_MAP[lead.pipelineStatus] ||
                                'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {lead.pipelineStatusLabel}
                            </span>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              {lead.receivedAt ? 'Đã tiếp nhận' : 'Chưa bấm tiếp nhận'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 max-w-[240px]">
                            {lead.lastActivityLabel ? (
                              <div>
                                <p className="text-slate-700 font-medium truncate">
                                  {lead.lastActivityLabel}
                                </p>
                                <p className="text-[10px] text-slate-400 truncate">
                                  {formatVnDateTime(lead.lastActivityAt)}
                                  {cleanNote ? ` · ${cleanNote}` : ''}
                                </p>
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">
                            <Link
                              href={`/leads?highlight=${lead.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#1E3A8A] text-[11px] font-semibold transition"
                            >
                              <span>Mở Lead</span>
                              <ArrowRight className="w-3 h-3" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-slate-50/50">
            <div className="px-4 py-2.5 border-b border-slate-200/70 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-600">
                Gom toàn bộ lịch sử thao tác <strong>theo từng hồ sơ Lead</strong> (mặc định chỉ hiện thao tác Sales/Quản lý cho gọn mắt).
              </span>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={includeSystemLogs}
                  onChange={(e) => setIncludeSystemLogs(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#1E3A8A] rounded"
                />
                <span>Hiện thêm log tự động từ Web/Gmail</span>
              </label>
            </div>

            <div className="p-4 max-h-[600px] overflow-y-auto space-y-3 [scrollbar-width:thin]">
              {!data || leadActivitiesGrouped.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400 bg-white rounded-2xl border border-dashed border-slate-200">
                  Chưa có thao tác Sales/Quản lý phù hợp bộ lọc hiện tại. Bật &quot;Hiện thêm log tự động từ Web/Gmail&quot; để xem đầy đủ.
                </div>
              ) : (
                leadActivitiesGrouped.map((grp) => (
                  <div
                    key={grp.leadId}
                    className="rounded-xl bg-white border border-slate-200/90 overflow-hidden shadow-2xs"
                  >
                    <div className="px-3.5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <Link
                          href={`/leads?highlight=${grp.leadId}`}
                          className="font-mono font-bold text-[#1E3A8A] hover:underline inline-flex items-center gap-1"
                        >
                          <span>{formatCompactLeadCode(grp.leadCode)}</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                        <strong className="text-slate-900 truncate max-w-[260px]">
                          {grp.customerLabel}
                        </strong>
                        {grp.sourceWebsite && (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1E3A8A] text-[10px] font-semibold">
                            {grp.sourceWebsite}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        Cập nhật cuối: {formatVnDateTime(grp.latestAt)} · {grp.items.length} bước
                      </span>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {grp.items.map((act) => (
                        <div
                          key={act.id}
                          className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                                  ACTION_BADGE_MAP[act.actionType] ||
                                  'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {act.cleanBadgeLabel}
                              </span>
                              <strong className="text-slate-800">{act.actorName}</strong>
                              {act.changes.map((chg, idx) => (
                                <span
                                  key={`${act.id}-${chg.fieldKey}-${idx}`}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-[11px] text-slate-700"
                                >
                                  <span className="text-slate-500">{chg.fieldLabel}:</span>
                                  {chg.from && chg.from !== '—' && (
                                    <>
                                      <span className="text-slate-600">{chg.from}</span>
                                      <span className="text-slate-400">→</span>
                                    </>
                                  )}
                                  <strong className="text-slate-900">{chg.to}</strong>
                                </span>
                              ))}
                            </div>
                            {act.cleanSummary && (
                              <p className="text-xs text-slate-600">{act.cleanSummary}</p>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums shrink-0">
                            {formatVnDateTime(act.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
