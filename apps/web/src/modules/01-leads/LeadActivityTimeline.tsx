'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  ArrowRightLeft,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  ExternalLink,
  FileCheck2,
  Globe,
  Inbox,
  Info,
  Lock,
  Paperclip,
  Palette,
  Pencil,
  RotateCcw,
  Search,
  StickyNote,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import {
  PIPELINE_STATUS_LABELS,
  type LeadActivityDto,
  type PipelineStatus,
} from '@toantrung/contracts';

interface ActivityMeta {
  label: string;
  shortTag: string;
  category: 'status' | 'note' | 'edit' | 'website' | 'other';
  icon: LucideIcon;
  dot: string;
  badge: string;
  card?: string;
}

const ACTIVITY_META: Record<string, ActivityMeta> = {
  create_lead: {
    label: 'Tiếp nhận Lead mới',
    shortTag: 'Tiếp nhận',
    category: 'status',
    icon: Inbox,
    dot: 'bg-blue-600 text-white',
    badge: 'bg-blue-50 text-[#1E3A8A] border-blue-200',
  },
  confirm_receive: {
    label: 'Xác nhận tiếp nhận',
    shortTag: 'Đã nhận',
    category: 'status',
    icon: UserCheck,
    dot: 'bg-emerald-600 text-white',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  status_change: {
    label: 'Chuyển trạng thái',
    shortTag: 'Trạng thái',
    category: 'status',
    icon: CheckCircle2,
    dot: 'bg-violet-600 text-white',
    badge: 'bg-violet-50 text-violet-800 border-violet-200',
  },
  reopen_lead: {
    label: 'Mở lại hồ sơ',
    shortTag: 'Mở lại',
    category: 'status',
    icon: RotateCcw,
    dot: 'bg-violet-600 text-white',
    badge: 'bg-violet-50 text-violet-800 border-violet-200',
  },
  reassign_sales: {
    label: 'Bàn giao Sales',
    shortTag: 'Bàn giao',
    category: 'status',
    icon: ArrowRightLeft,
    dot: 'bg-sky-600 text-white',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  update_website: {
    label: 'Gắn Website nguồn',
    shortTag: 'Website MKT',
    category: 'website',
    icon: Globe,
    dot: 'bg-indigo-600 text-white',
    badge: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    card: 'bg-indigo-50/35 border-indigo-200/80',
  },
  update_info: {
    label: 'Chỉnh sửa hồ sơ',
    shortTag: 'Chỉnh sửa',
    category: 'edit',
    icon: Pencil,
    dot: 'bg-slate-600 text-white',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  add_note: {
    label: 'Ghi chú tư vấn',
    shortTag: 'Ghi chú',
    category: 'note',
    icon: StickyNote,
    dot: 'bg-amber-500 text-white',
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  upload_attachment: {
    label: 'Tệp đính kèm',
    shortTag: 'Tệp tin',
    category: 'edit',
    icon: Paperclip,
    dot: 'bg-slate-600 text-white',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  quote_version: {
    label: 'Gửi báo giá',
    shortTag: 'Báo giá',
    category: 'status',
    icon: FileCheck2,
    dot: 'bg-amber-600 text-white',
    badge: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  design_completed: {
    label: 'Hoàn thành thiết kế',
    shortTag: 'Thiết kế',
    category: 'other',
    icon: Palette,
    dot: 'bg-indigo-600 text-white',
    badge: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  mark_spam: {
    label: 'Đánh dấu Spam',
    shortTag: 'Spam',
    category: 'other',
    icon: Ban,
    dot: 'bg-rose-600 text-white',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    card: 'bg-rose-50/50 border-rose-200',
  },
  review_spam: {
    label: 'Duyệt cờ Spam',
    shortTag: 'Spam',
    category: 'other',
    icon: Ban,
    dot: 'bg-rose-600 text-white',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    card: 'bg-rose-50/50 border-rose-200',
  },
  price_check_alert: {
    label: 'Cảnh báo nghi dò giá',
    shortTag: 'Cảnh báo',
    category: 'other',
    icon: AlertTriangle,
    dot: 'bg-orange-500 text-white',
    badge: 'bg-orange-50 text-orange-800 border-orange-200',
    card: 'bg-orange-50/50 border-orange-200',
  },
};

const FALLBACK_META: ActivityMeta = {
  label: 'Hoạt động',
  shortTag: 'Khác',
  category: 'other',
  icon: Info,
  dot: 'bg-slate-500 text-white',
  badge: 'bg-slate-100 text-slate-700 border-slate-200',
};

function formatHumanActorName(actorName: string | null | undefined): string {
  const raw = (actorName || '').trim();
  if (!raw) return 'Hệ thống';
  if (/^user:\d+$/i.test(raw)) return 'Nhân sự CRM';
  if (/^gmail_sync:/i.test(raw)) return 'Đồng bộ Gmail';
  if (/^website_webhook:/i.test(raw)) return 'Form Website';
  if (/^google_lead_form:/i.test(raw)) return 'Google Lead Form';
  return raw;
}

function cleanNote(text: string | null, actorName?: string | null): string | null {
  if (!text) return null;
  let cleaned = text
    .replace(/\s*\((UC|BR|E)\d+[^)]*\)/g, '')
    .replace(/Tiếp nhận Lead từ\s+user:\d+/gi, `Tiếp nhận Lead từ ${formatHumanActorName(actorName)}`)
    .trim();

  if (/^Tiếp nhận Lead từ gmail_sync:/i.test(cleaned)) {
    return 'Hệ thống tự động tiếp nhận khách hàng từ email gửi về.';
  }
  if (/^Tiếp nhận Lead từ website_webhook:/i.test(cleaned)) {
    const site = cleaned.replace(/^Tiếp nhận Lead từ website_webhook:/i, '').trim();
    return site
      ? `Hệ thống tự động tiếp nhận từ form website ${site}.`
      : 'Hệ thống tự động tiếp nhận từ form website.';
  }

  if (/^\[Đồng bộ tự động từ Gmail:/i.test(cleaned)) {
    const siteMatch = cleaned.match(/Website nguồn:\s*([^\s(]+)/i);
    const summaryMatch = cleaned.match(/Nội dung tóm tắt:\s*([\s\S]+)$/i);
    const summaryText = summaryMatch
      ? summaryMatch[1]
          .replace(/\s*--\s*Thông báo biểu mẫu liên hệ đã được gửi.*$/i, '')
          .trim()
      : '';
    if (summaryText) {
      return siteMatch
        ? `Khách gửi yêu cầu qua ${siteMatch[1]}: ${summaryText}`
        : `Khách gửi yêu cầu qua email: ${summaryText}`;
    }
    return siteMatch
      ? `Khách gửi yêu cầu tự động từ biểu mẫu website ${siteMatch[1]}.`
      : 'Khách gửi yêu cầu tự động qua hộp thư Gmail.';
  }

  for (const [code, label] of Object.entries(PIPELINE_STATUS_LABELS)) {
    cleaned = cleaned.replace(new RegExp(`\\b${code}\\b`, 'g'), label);
  }

  const sameStatusMatch = cleaned.match(/^Chuyển trạng thái Pipeline từ (.+) sang (.+)$/i);
  if (sameStatusMatch && sameStatusMatch[1].trim() === sameStatusMatch[2].trim()) {
    return `Cập nhật tiến độ tại bước "${sameStatusMatch[1].trim()}".`;
  }

  cleaned = cleaned
    .replace(/\b(VALID_FORM|STRUCTURED_WEBSITE_FORM|UNSTRUCTURED_EMAIL|MANUAL_REVIEW)\b/g, '')
    .replace(/\(phương thức kỹ thuật:[^)]+\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned || null;
}

function statusLabel(status: string | null): string | null {
  if (!status) return null;
  return PIPELINE_STATUS_LABELS[status as PipelineStatus] || status;
}

const TIMELINE_VN_YMD_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const TIMELINE_VN_DATE_FMT = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const TIMELINE_VN_TIME_FMT = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
});

let cachedTimelineDayRef = { ts: 0, todayKey: '', yesterdayKey: '' };
function getTimelineTodayYesterday() {
  const now = Date.now();
  if (now - cachedTimelineDayRef.ts > 60_000 || !cachedTimelineDayRef.todayKey) {
    cachedTimelineDayRef = {
      ts: now,
      todayKey: TIMELINE_VN_YMD_FMT.format(new Date(now)),
      yesterdayKey: TIMELINE_VN_YMD_FMT.format(new Date(now - 86400000)),
    };
  }
  return cachedTimelineDayRef;
}

function getVnDateGroupInfo(iso: string): { dayKey: string; dayLabel: string; timeOnly: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { dayKey: 'unknown', dayLabel: 'Khác', timeOnly: '—' };
  }
  const dayKey = TIMELINE_VN_YMD_FMT.format(d);
  const { todayKey, yesterdayKey } = getTimelineTodayYesterday();
  const dateDisplay = TIMELINE_VN_DATE_FMT.format(d);
  const timeOnly = TIMELINE_VN_TIME_FMT.format(d);
  let dayLabel = dateDisplay;
  if (dayKey === todayKey) dayLabel = `Hôm nay · ${dateDisplay}`;
  else if (dayKey === yesterdayKey) dayLabel = `Hôm qua · ${dateDisplay}`;
  return { dayKey, dayLabel, timeOnly };
}

const SYSTEM_ACTOR_LABELS = new Set([
  'Hệ thống',
  'Hệ thống tự động',
  'Đồng bộ Gmail',
  'Form Website',
  'Google Lead Form',
]);

type HistoryCategoryFilter = 'ALL' | 'status' | 'note' | 'edit' | 'website';

export function LeadActivityTimeline({
  activities,
  canSeeMktWebsiteHistory = false,
}: {
  activities: LeadActivityDto[];
  canSeeMktWebsiteHistory?: boolean;
}) {
  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<HistoryCategoryFilter>('ALL');
  const [actorFilter, setActorFilter] = useState<string>('ALL');
  const [expandedNotes, setExpandedNotes] = useState<Record<number, boolean>>({});

  // Lớp bảo vệ giao diện song song với phân quyền từ API: chỉ Team MKT thấy lịch sử gắn Website
  const visibleBaseActivities = useMemo(() => {
    if (canSeeMktWebsiteHistory) return activities;
    return activities
      .filter((a) => a.actionType !== 'update_website')
      .map((a) => ({
        ...a,
        changes: (a.changes || []).filter((c) => c.fieldKey !== 'sourceWebsite'),
      }));
  }, [activities, canSeeMktWebsiteHistory]);

  const humanActors = useMemo(() => {
    const set = new Set<string>();
    for (const a of visibleBaseActivities) {
      const humanName = formatHumanActorName(a.actorName);
      if (humanName && !SYSTEM_ACTOR_LABELS.has(humanName)) {
        set.add(humanName);
      }
      if (a.fromSalesName?.trim()) set.add(a.fromSalesName.trim());
      if (a.toSalesName?.trim()) set.add(a.toSalesName.trim());
    }
    return Array.from(set);
  }, [visibleBaseActivities]);

  const categoryCounts = useMemo(() => {
    let status = 0;
    let note = 0;
    let edit = 0;
    let website = 0;
    for (const act of visibleBaseActivities) {
      const meta = ACTIVITY_META[act.actionType] || FALLBACK_META;
      const isSystemNote =
        meta.category === 'note' && SYSTEM_ACTOR_LABELS.has(formatHumanActorName(act.actorName));
      const hasWebsiteChange =
        act.actionType === 'update_website' ||
        (act.changes || []).some((c) => c.fieldKey === 'sourceWebsite');
      if (hasWebsiteChange) website += 1;
      if (meta.category === 'status' || (meta.category === 'note' && !isSystemNote)) status += 1;
      if (meta.category === 'note' && !isSystemNote) note += 1;
      if (meta.category === 'edit') edit += 1;
    }
    return { all: visibleBaseActivities.length, status, note, edit, website };
  }, [visibleBaseActivities]);

  const filteredActivities = useMemo(() => {
    const q = searchText.trim().toLowerCase();

    return visibleBaseActivities
      .toSorted((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .filter((act) => {
        const meta = ACTIVITY_META[act.actionType] || FALLBACK_META;
        const isSystemNote =
          meta.category === 'note' && SYSTEM_ACTOR_LABELS.has(formatHumanActorName(act.actorName));
        const hasWebsiteChange =
          act.actionType === 'update_website' ||
          (act.changes || []).some((c) => c.fieldKey === 'sourceWebsite');

        if (categoryFilter === 'website' && !hasWebsiteChange) return false;
        if (categoryFilter === 'status' && meta.category !== 'status' && !(meta.category === 'note' && !isSystemNote)) {
          return false;
        }
        if (categoryFilter === 'note' && (meta.category !== 'note' || isSystemNote)) return false;
        if (categoryFilter === 'edit' && meta.category !== 'edit') return false;

        if (actorFilter !== 'ALL') {
          const actorName = formatHumanActorName(act.actorName);
          const matchesActor =
            actorName === actorFilter ||
            act.fromSalesName?.trim() === actorFilter ||
            act.toSalesName?.trim() === actorFilter;
          if (!matchesActor) return false;
        }

        if (q) {
          const fromLbl = statusLabel(act.fromStatus) || '';
          const toLbl = statusLabel(act.toStatus) || '';
          const changesText = (act.changes || [])
            .map((c) => `${c.fieldLabel} ${c.from} ${c.to}`)
            .join(' ');
          const haystack = [
            meta.label,
            act.actorName,
            act.noteContent || '',
            act.reason || '',
            fromLbl,
            toLbl,
            changesText,
            act.fromSalesName || '',
            act.toSalesName || '',
            act.archivedAttachment?.fileName || '',
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }

        return true;
      });
  }, [visibleBaseActivities, searchText, categoryFilter, actorFilter]);

  const groupedByDay = useMemo(() => {
    const groups: Array<{
      dayKey: string;
      dayLabel: string;
      items: Array<{ act: LeadActivityDto; timeOnly: string }>;
    }> = [];
    const map = new Map<string, (typeof groups)[number]>();
    for (const act of filteredActivities) {
      const { dayKey, dayLabel, timeOnly } = getVnDateGroupInfo(act.createdAt);
      let grp = map.get(dayKey);
      if (!grp) {
        grp = { dayKey, dayLabel, items: [] };
        map.set(dayKey, grp);
        groups.push(grp);
      }
      grp.items.push({ act, timeOnly });
    }
    return groups;
  }, [filteredActivities]);

  const filterTabs: Array<{ key: HistoryCategoryFilter; label: string; count: number; mktOnly?: boolean }> = [
    { key: 'ALL', label: 'Tất cả', count: categoryCounts.all },
    { key: 'status', label: 'Trạng thái, Bàn giao & Ghi chú', count: categoryCounts.status },
    { key: 'note', label: 'Ghi chú KD', count: categoryCounts.note },
    { key: 'edit', label: 'Chỉnh sửa', count: categoryCounts.edit },
    ...(canSeeMktWebsiteHistory
      ? [{ key: 'website' as const, label: 'Website MKT', count: categoryCounts.website, mktOnly: true }]
      : []),
  ];

  return (
    <div className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden shadow-2xs">
      {/* Header gọn + thanh lọc phân loại thao tác */}
      <div className="px-4 sm:px-5 py-3.5 bg-slate-50/70 border-b border-slate-200/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[#1E3A8A]/10 text-[#1E3A8A] grid place-items-center">
              <Clock className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 leading-tight">
                Nhật ký thao tác hồ sơ
              </h3>
              <p className="text-[11px] text-slate-500">
                Gom theo từng ngày · Nhìn nhanh ai làm gì lúc mấy giờ
              </p>
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm thao tác, ghi chú, nhân sự..."
              className="w-full h-8 pl-8 pr-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>
        </div>

        {/* Bộ lọc nhanh theo nhóm thao tác */}
        <div className="flex flex-wrap items-center gap-1.5">
          {filterTabs.map((tab) => {
            const active = categoryFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCategoryFilter(tab.key)}
                className={`h-7 px-2.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                  active
                    ? tab.mktOnly
                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-2xs'
                      : 'bg-[#1E3A8A] border-[#1E3A8A] text-white shadow-2xs'
                    : tab.mktOnly
                      ? 'bg-indigo-50/70 border-indigo-200 text-indigo-800 hover:bg-indigo-100/70'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.mktOnly && <Lock className="w-3 h-3 shrink-0" />}
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}

          {humanActors.length >= 2 && (
            <select
              aria-label="Lọc theo nhân sự"
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="ml-auto h-7 px-2.5 rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value="ALL">Mọi nhân sự ({humanActors.length})</option>
              {humanActors.map((actor) => (
                <option key={actor} value={actor}>
                  {actor}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Nội dung dòng thời gian gom theo ngày */}
      <div className="p-4 sm:p-5">
        {groupedByDay.length === 0 ? (
          <div className="py-10 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/40">
            <StickyNote className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-xs text-slate-500 mt-2">
              Không có thao tác lịch sử nào khớp với bộ lọc hiện tại.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {groupedByDay.map((group) => (
              <div key={group.dayKey} className="space-y-2.5">
                {/* Nhãn ngày gọn gàng */}
                <div className="flex items-center gap-2.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200/80 text-[11px] font-bold text-slate-700 tabular-nums">
                    {group.dayLabel}
                  </span>
                  <div className="h-px flex-1 bg-slate-100" />
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {group.items.length} thao tác
                  </span>
                </div>

                {/* Các mục thao tác trong ngày */}
                <ol className="relative space-y-2 before:absolute before:left-[15px] before:top-3 before:bottom-3 before:w-px before:bg-slate-200/90">
                  {group.items.map(({ act, timeOnly }) => {
                    const meta = ACTIVITY_META[act.actionType] || FALLBACK_META;
                    const Icon = meta.icon;
                    const fromLabel = statusLabel(act.fromStatus);
                    const toLabel = statusLabel(act.toStatus);
                    const showStatusChange = Boolean(
                      fromLabel && toLabel && act.fromStatus !== act.toStatus,
                    );
                    const showReassign = Boolean(act.fromSalesName || act.toSalesName);
                    const note = cleanNote(act.noteContent, act.actorName);
                    const reason = cleanNote(act.reason, act.actorName);
                    const fieldChanges = (act.changes || []).filter(
                      (c) => c.fieldKey !== 'pipelineStatus' || !showStatusChange,
                    );
                    const isLongNote = Boolean(note && note.length > 150);
                    const isNoteExpanded = Boolean(expandedNotes[act.id]);
                    const isMktWebsiteItem =
                      act.actionType === 'update_website' ||
                      fieldChanges.some((c) => c.fieldKey === 'sourceWebsite');

                    return (
                      <li key={act.id} className="relative flex items-start gap-3">
                        <span
                          className={`relative z-10 mt-0.5 w-8 h-8 rounded-full grid place-items-center shrink-0 ring-4 ring-white shadow-2xs ${meta.dot}`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>

                        <div
                          className={`flex-1 min-w-0 rounded-xl border px-3.5 py-2.5 transition ${
                            meta.card || 'bg-white border-slate-200/80 hover:border-slate-300'
                          }`}
                        >
                          {/* Hàng 1: Nhãn thao tác + Nhân sự + Giờ */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${meta.badge}`}
                              >
                                {meta.label}
                              </span>
                              <span className="text-xs font-semibold text-slate-900">
                                {formatHumanActorName(act.actorName)}
                              </span>
                              {isMktWebsiteItem && canSeeMktWebsiteHistory && (
                                <span
                                  title="Chỉ Team MKT mới thấy mục lịch sử gắn website này"
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-100/80 text-indigo-800 text-[10px] font-bold"
                                >
                                  <Lock className="w-2.5 h-2.5" />
                                  <span>Riêng MKT</span>
                                </span>
                              )}
                            </div>

                            <time
                              dateTime={act.createdAt}
                              className="text-[11px] font-semibold text-slate-400 tabular-nums shrink-0"
                            >
                              {timeOnly}
                            </time>
                          </div>

                          {/* Hàng 2: Thay đổi trạng thái / bàn giao dạng mũi tên trực quan */}
                          {(showStatusChange || showReassign) && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                              {showStatusChange && (
                                <>
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-medium">
                                    {fromLabel}
                                  </span>
                                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span className="px-2 py-0.5 rounded-md bg-violet-50 border border-violet-200 text-violet-900 font-bold">
                                    {toLabel}
                                  </span>
                                </>
                              )}
                              {showReassign && (
                                <>
                                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-medium">
                                    {act.fromSalesName || 'Chưa phân bổ'}
                                  </span>
                                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-900 font-bold">
                                    {act.toSalesName || 'Chưa phân bổ'}
                                  </span>
                                </>
                              )}
                            </div>
                          )}

                          {/* Hàng 3: Chi tiết trường thay đổi dạng chip gọn (không lồng khung nặng nề) */}
                          {fieldChanges.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {fieldChanges.map((chg, chgIdx) => (
                                <span
                                  key={`${act.id}-${chg.fieldKey}-${chgIdx}`}
                                  className="inline-flex flex-wrap items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px] text-slate-700"
                                >
                                  <span className="font-semibold text-slate-500">
                                    {chg.fieldLabel}:
                                  </span>
                                  {chg.from && chg.from !== '—' && chg.from !== 'Trống' && (
                                    <>
                                      <span className="text-slate-600 font-medium">{chg.from}</span>
                                      <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                                    </>
                                  )}
                                  <strong className="text-emerald-800 font-bold">{chg.to}</strong>
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Hàng 4: Lý do / Ghi chú (thu gọn nếu dài để không rối mắt) */}
                          {reason && (
                            <p className="mt-1.5 text-xs text-slate-700">
                              <span className="text-slate-500 font-semibold">Lý do:</span> {reason}
                            </p>
                          )}
                          {note && note !== reason && (
                            <div className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                              <p className={isLongNote && !isNoteExpanded ? 'line-clamp-2' : ''}>
                                {note}
                              </p>
                              {isLongNote && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedNotes((prev) => ({
                                      ...prev,
                                      [act.id]: !prev[act.id],
                                    }))
                                  }
                                  className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#1E3A8A] hover:underline"
                                >
                                  {isNoteExpanded ? (
                                    <>
                                      <ChevronUp className="w-3 h-3" />
                                      <span>Thu gọn</span>
                                    </>
                                  ) : (
                                    <>
                                      <ChevronDown className="w-3 h-3" />
                                      <span>Xem đầy đủ</span>
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          )}

                          {/* Hàng 5: Tệp đính kèm lưu trữ nếu có */}
                          {act.archivedAttachment && (
                            <div className="mt-2 p-2 rounded-lg bg-amber-50/75 border border-amber-200/90 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-6 h-6 rounded-md bg-amber-100 text-amber-800 grid place-items-center shrink-0">
                                  <Archive className="w-3.5 h-3.5" />
                                </span>
                                <span
                                  className="font-semibold text-slate-900 truncate"
                                  title={act.archivedAttachment.fileName}
                                >
                                  {act.archivedAttachment.fileName}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <a
                                  href={act.archivedAttachment.downloadUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="h-6 px-2 rounded-md bg-white hover:bg-amber-100/60 border border-amber-300 text-amber-950 font-semibold inline-flex items-center gap-1 text-[11px]"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Xem</span>
                                </a>
                                <a
                                  href={`${act.archivedAttachment.downloadUrl}&download=1`}
                                  className="h-6 px-2 rounded-md bg-[#1E3A8A] hover:bg-blue-900 text-white font-semibold inline-flex items-center gap-1 text-[11px]"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Tải</span>
                                </a>
                              </div>
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
