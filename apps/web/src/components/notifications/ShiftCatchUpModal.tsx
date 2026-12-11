'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Bell,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Globe,
  Moon,
  Sparkles,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { apiRequest } from '@/core/http/client';
import {
  enableWebPush,
  getWebPushStatus,
  isWebPushSupported,
  type WebPushStatusDto,
} from './web-push-client';

export interface ShiftBriefingLeadItem {
  id: number;
  leadCode: string;
  version?: number;
  customerLabel: string;
  phone: string;
  projectName: string | null;
  sourceWebsite: string | null;
  createdAt: string;
  isOffHours: boolean;
  isHandover: boolean;
  handoverNote: string | null;
}

export interface ShiftBriefingNotificationItem {
  id: number;
  title: string;
  summary: string;
  category: string;
  actionUrl: string | null;
  createdAt: string;
  isOffHours: boolean;
}

export interface ShiftBriefingDto {
  shiftKey: string;
  isWithinBusinessHours: boolean;
  scheduleSummary: string;
  totalPendingCount: number;
  offHoursCount: number;
  overdueQuotesCount?: number;
  missingWebsiteCount?: number;
  pendingDesignCount?: number;
  unreceivedLeads: ShiftBriefingLeadItem[];
  pendingHandovers: ShiftBriefingLeadItem[];
  unreadNotifications: ShiftBriefingNotificationItem[];
}

interface SystemAnomalySummary {
  id: string;
  title: string;
  evidenceText?: string;
  recommendedAction?: string;
  actionHref: string;
}

interface ShiftCatchUpModalProps {
  userId: number;
  csrfToken?: string;
  forceOpenSignal?: number;
  onPendingCountChange?: (count: number, offHoursCount: number) => void;
}

export function ShiftCatchUpModal({
  userId,
  csrfToken,
  forceOpenSignal = 0,
  onPendingCountChange,
}: ShiftCatchUpModalProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [briefing, setBriefing] = useState<ShiftBriefingDto | null>(null);
  const [anomalies, setAnomalies] = useState<SystemAnomalySummary[]>([]);
  const [showAnomalyDetails, setShowAnomalyDetails] = useState(false);
  const [pushStatus, setPushStatus] = useState<WebPushStatusDto | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNotice, setPushNotice] = useState<string | null>(null);

  const loadBriefing = useCallback(
    async (opts?: { autoPopup?: boolean }) => {
      setLoading(true);
      try {
        const [data, pStatus, anomalyRes] = await Promise.all([
          apiRequest<ShiftBriefingDto>('/api/v1/notifications/shift-briefing', {
            skipCache: true,
          }),
          getWebPushStatus(),
          apiRequest<{ anomalies: SystemAnomalySummary[] }>(
            '/api/v1/reports/audit-lineage?mode=anomalies',
          ).catch(() => ({ anomalies: [] as SystemAnomalySummary[] })),
        ]);
        setBriefing(data);
        setAnomalies(anomalyRes?.anomalies || []);
        setPushStatus(pStatus);
        onPendingCountChange?.(data.totalPendingCount, data.offHoursCount);

        if (opts?.autoPopup && data.totalPendingCount > 0 && typeof window !== 'undefined') {
          const isSalesWorkspace = window.location.pathname.startsWith('/sales');
          if (!isSalesWorkspace) {
            const urlParams = new URLSearchParams(window.location.search);
            const wantsBriefing = urlParams.get('briefing') === '1';
            const storageKey = `tt_shift_briefing_seen_${userId}_${data.shiftKey}`;
            const alreadySeen = window.localStorage.getItem(storageKey) === '1';
            if (wantsBriefing || (!alreadySeen && data.isWithinBusinessHours)) {
              setOpen(true);
            }
          }
        }
      } catch {
        // silent fail so navigation never blocks
      } finally {
        setLoading(false);
      }
    },
    [userId, onPendingCountChange],
  );

  // Tải 1 lần ngay khi đăng nhập + tự kiểm tra lại mỗi 60s để tự bật đầu ca (08:00 / 13:30)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadBriefing({ autoPopup: true });
    }, 650);
    const interval = window.setInterval(() => {
      void loadBriefing({ autoPopup: true });
    }, 60_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [loadBriefing]);

  // Mở thủ công từ nút "Nhắc việc tự động" / "Việc đầu ca"
  useEffect(() => {
    if (forceOpenSignal > 0) {
      setOpen(true);
      void loadBriefing({ autoPopup: false });
    }
  }, [forceOpenSignal, loadBriefing]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleAcknowledgeShift = () => {
    if (briefing && typeof window !== 'undefined') {
      const storageKey = `tt_shift_briefing_seen_${userId}_${briefing.shiftKey}`;
      window.localStorage.setItem(storageKey, '1');
    }
    setOpen(false);
  };

  const handleEnablePush = async () => {
    setPushBusy(true);
    setPushNotice(null);
    try {
      const res = await enableWebPush(csrfToken, true);
      setPushNotice(res.message);
      const nextStatus = await getWebPushStatus();
      setPushStatus(nextStatus);
    } catch (err) {
      setPushNotice(err instanceof Error ? err.message : 'Không thể bật thông báo ngoài web.');
    } finally {
      setPushBusy(false);
    }
  };

  if (!open || !briefing) return null;

  const overdueQuotes = briefing.overdueQuotesCount ?? 0;
  const missingWeb = briefing.missingWebsiteCount ?? 0;
  const pendingDesign = briefing.pendingDesignCount ?? 0;
  const unreceivedOffHours = briefing.unreceivedLeads.filter((i) => i.isOffHours).length;

  const headlineItems: Array<{
    id: string;
    title: string;
    count: number;
    badgeText?: string;
    href: string;
    tone: 'amber' | 'blue' | 'rose' | 'violet' | 'slate';
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    ...(briefing.pendingHandovers.length > 0
      ? [
          {
            id: 'handovers',
            title: 'Lead được bàn giao chờ bạn tiếp nhận',
            count: briefing.pendingHandovers.length,
            href: '/sales?briefing=1&tab=handover',
            tone: 'amber' as const,
            icon: ArrowRightLeft,
          },
        ]
      : []),
    ...(briefing.unreceivedLeads.length > 0
      ? [
          {
            id: 'unreceived',
            title: 'Lead mới đổ về chưa bấm Tiếp nhận',
            count: briefing.unreceivedLeads.length,
            badgeText: unreceivedOffHours > 0 ? `${unreceivedOffHours} ngoài giờ` : undefined,
            href: '/sales?briefing=1&tab=unreceived',
            tone: 'blue' as const,
            icon: UserCheck,
          },
        ]
      : []),
    ...(overdueQuotes > 0
      ? [
          {
            id: 'overdue_quotes',
            title: 'Báo giá quá 7 ngày chưa phản hồi',
            count: overdueQuotes,
            href: '/sales?briefing=1&tab=quote_overdue',
            tone: 'rose' as const,
            icon: Clock,
          },
        ]
      : []),
    ...(missingWeb > 0
      ? [
          {
            id: 'missing_website',
            title: 'Hồ sơ khách hàng thiếu Website nguồn',
            count: missingWeb,
            href: '/leads?missingWebsite=1',
            tone: 'slate' as const,
            icon: Globe,
          },
        ]
      : []),
    ...(pendingDesign > 0
      ? [
          {
            id: 'pending_design',
            title: 'Yêu cầu Thiết kế AI đang chờ xử lý',
            count: pendingDesign,
            href: '/design',
            tone: 'violet' as const,
            icon: Sparkles,
          },
        ]
      : []),
  ];

  const toneClasses: Record<string, { iconBox: string; badge: string }> = {
    amber: { iconBox: 'bg-amber-50 text-amber-700', badge: 'bg-amber-100 text-amber-900' },
    blue: { iconBox: 'bg-blue-50 text-[#1E3A8A]', badge: 'bg-blue-100 text-[#1E3A8A]' },
    rose: { iconBox: 'bg-rose-50 text-rose-700', badge: 'bg-rose-100 text-rose-800' },
    violet: { iconBox: 'bg-violet-50 text-violet-700', badge: 'bg-violet-100 text-violet-800' },
    slate: { iconBox: 'bg-slate-100 text-slate-700', badge: 'bg-slate-200 text-slate-800' },
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Nhắc việc tự động đầu ca"
      onClick={() => setOpen(false)}
      className="fixed inset-0 z-[80] bg-slate-900/55 flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-4 bg-gradient-to-r from-[#0F275C] to-[#1E3A8A] text-white flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-white text-[11px] font-bold">
                {briefing.isWithinBusinessHours ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-300" />
                    <span>Trong giờ hành chính</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-sky-200" />
                    <span>Ngoài giờ hành chính</span>
                  </>
                )}
              </span>
              <span className="text-[11px] text-blue-100 font-medium">
                {briefing.scheduleSummary}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold tracking-tight flex flex-wrap items-center gap-2">
              <BellRing className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Nhắc việc tự động · Đầu ca</span>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-blue-100 text-[11px] font-bold tabular-nums">
                {headlineItems.length + (anomalies.length > 0 ? 1 : 0)} đầu mục
              </span>
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Đóng nhắc việc tự động"
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 grid place-items-center text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-50/50 text-xs">
          {/* Web Push Banner (gọn 1 dòng) */}
          {pushStatus && !pushStatus.subscribed && isWebPushSupported() && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
              <span className="font-semibold text-indigo-950 truncate">
                Bật thông báo góc màn hình ngay cả khi đóng web
              </span>
              <button
                type="button"
                disabled={pushBusy}
                onClick={() => void handleEnablePush()}
                className="h-7 px-3 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
              >
                <Bell className="w-3 h-3" />
                <span>{pushBusy ? 'Đang bật...' : 'Bật ngay'}</span>
              </button>
            </div>
          )}

          {pushNotice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900">
              {pushNotice}
            </div>
          )}

          {loading ? (
            <div className="py-8 text-center text-slate-400">Đang tổng hợp nhắc việc đầu ca...</div>
          ) : headlineItems.length === 0 && anomalies.length === 0 ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="text-sm font-bold text-emerald-950">
                Tuyệt vời! Bạn đã xử lý sạch toàn bộ đầu việc cần làm.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden shadow-2xs">
              {headlineItems.map((row) => {
                const Icon = row.icon;
                const tone = toneClasses[row.tone];
                return (
                  <Link
                    key={row.id}
                    href={row.href}
                    onClick={handleAcknowledgeShift}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/90 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-8 h-8 rounded-lg grid place-items-center shrink-0 ${tone.iconBox}`}>
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-900">• {row.title}</span>
                        {row.badgeText && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold">
                            {row.badgeText}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-2.5 py-0.5 rounded-full font-extrabold tabular-nums ${tone.badge}`}>
                        {row.count}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  </Link>
                );
              })}

              {anomalies.length > 0 && (
                <div className="px-4 py-3 space-y-2.5">
                  <button
                    type="button"
                    data-testid="shift-anomalies-toggle"
                    aria-expanded={showAnomalyDetails}
                    onClick={() => setShowAnomalyDetails((v) => !v)}
                    className="w-full flex items-center justify-between gap-3 text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 grid place-items-center shrink-0">
                        <AlertTriangle className="w-4 h-4" />
                      </span>
                      <span className="font-bold text-slate-900">
                        • Cảnh báo hệ thống cần kiểm tra
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-extrabold tabular-nums">
                        {anomalies.length}
                      </span>
                      {showAnomalyDetails ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {showAnomalyDetails && (
                    <ul className="pl-11 space-y-2 pt-0.5">
                      {anomalies.map((a) => (
                        <li key={a.id} className="flex items-start justify-between gap-3 text-[11px]">
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-slate-800 font-medium leading-snug break-words">
                              – {a.title}
                            </p>
                            {a.evidenceText && (
                              <p
                                data-full-text={a.evidenceText}
                                className="text-[10.5px] text-slate-500 leading-snug break-words pl-2.5"
                              >
                                {a.evidenceText}
                              </p>
                            )}
                          </div>
                          <Link
                            href={a.actionHref}
                            onClick={handleAcknowledgeShift}
                            className="font-semibold text-[#1E3A8A] hover:underline shrink-0 pt-0.5"
                          >
                            Kiểm tra →
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="h-9 px-4 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50"
          >
            Để sau
          </button>
          <button
            type="button"
            onClick={handleAcknowledgeShift}
            className="h-9 px-5 rounded-xl bg-[#0F275C] hover:bg-[#1E3A8A] text-white font-bold inline-flex items-center gap-1.5 shadow-xs"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Đã nắm · Vào làm việc</span>
          </button>
        </div>
      </div>
    </div>
  );
}
