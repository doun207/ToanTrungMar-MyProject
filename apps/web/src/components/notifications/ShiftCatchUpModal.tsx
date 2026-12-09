'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowRightLeft,
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Moon,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { apiRequest } from '@/core/http/client';
import { formatCompactLeadCode } from '@/modules/01-leads/leads-helpers';
import { formatVnDateTime } from '@/core/format/date';
import {
  enableWebPush,
  getWebPushStatus,
  isWebPushSupported,
  type WebPushStatusDto,
} from './web-push-client';

export interface ShiftBriefingLeadItem {
  id: number;
  leadCode: string;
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
  unreceivedLeads: ShiftBriefingLeadItem[];
  pendingHandovers: ShiftBriefingLeadItem[];
  unreadNotifications: ShiftBriefingNotificationItem[];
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
  const [pushStatus, setPushStatus] = useState<WebPushStatusDto | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushNotice, setPushNotice] = useState<string | null>(null);

  const loadBriefing = useCallback(
    async (opts?: { autoPopup?: boolean }) => {
      setLoading(true);
      try {
        const [data, pStatus] = await Promise.all([
          apiRequest<ShiftBriefingDto>('/api/v1/notifications/shift-briefing', {
            skipCache: true,
          }),
          getWebPushStatus(),
        ]);
        setBriefing(data);
        setPushStatus(pStatus);
        onPendingCountChange?.(data.totalPendingCount, data.offHoursCount);

        if (opts?.autoPopup && data.totalPendingCount > 0 && typeof window !== 'undefined') {
          const urlParams = new URLSearchParams(window.location.search);
          const wantsBriefing = urlParams.get('briefing') === '1';
          const storageKey = `tt_shift_briefing_seen_${userId}_${data.shiftKey}`;
          const alreadySeen = window.localStorage.getItem(storageKey) === '1';
          if (wantsBriefing || (!alreadySeen && data.isWithinBusinessHours)) {
            setOpen(true);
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

  // Tải 1 lần ngay khi đăng nhập vào workspace
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadBriefing({ autoPopup: true });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [loadBriefing]);

  // Mở thủ công từ nút "Việc đầu ca" trên Topbar hoặc trang Thông báo
  useEffect(() => {
    if (forceOpenSignal > 0) {
      setOpen(true);
      void loadBriefing({ autoPopup: false });
    }
  }, [forceOpenSignal, loadBriefing]);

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bảng tóm tắt việc đầu ca & thông báo ngoài giờ"
      className="fixed inset-0 z-[80] bg-slate-900/55 flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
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
            <h2 className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                Bảng Tóm Tắt Đầu Ca — {briefing.totalPendingCount} việc chưa xử lý
              </span>
            </h2>
            <p className="text-xs text-blue-100/90">
              {briefing.offHoursCount > 0
                ? `Có ${briefing.offHoursCount} mục phát sinh ngoài giờ / khi nghỉ (giờ về Lead vẫn giữ đúng 100% thời gian thực tế).`
                : 'Toàn bộ Lead chờ nhận, bàn giao Sales & thông báo chưa đọc được gom đủ tại đây để bạn không bỏ sót.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Đóng bảng việc đầu ca"
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 grid place-items-center text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4 bg-slate-50/50 text-xs">
          {/* Web Push Banner (nếu thiết bị chưa bật thông báo tắt web) */}
          {pushStatus && !pushStatus.subscribed && isWebPushSupported() && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-2.5">
                <BellRing className="w-5 h-5 text-indigo-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-indigo-950 text-xs sm:text-sm">
                    Bật thông báo ngay cả khi KHÔNG mở web
                  </p>
                  <p className="text-[11px] text-indigo-800/90 mt-0.5">
                    Trong giờ hành chính, khi có Lead mới / chuyển giao là máy tính &amp; điện thoại nổ thông báo góc màn hình ngay.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={pushBusy}
                onClick={() => void handleEnablePush()}
                className="h-9 px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 shadow-xs"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{pushBusy ? 'Đang kích hoạt...' : 'Bật thông báo thiết bị này'}</span>
              </button>
            </div>
          )}

          {pushNotice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
              {pushNotice}
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-slate-400">Đang kiểm tra việc đầu ca...</div>
          ) : briefing.totalPendingCount === 0 ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
              <p className="text-sm font-bold text-emerald-950">
                Tuyệt vời! Bạn đã xử lý sạch toàn bộ Lead &amp; thông báo tồn.
              </p>
            </div>
          ) : (
            <>
              {/* 1. Lead chuyển giao chờ nhận */}
              {briefing.pendingHandovers.length > 0 && (
                <section className="rounded-xl border border-amber-200 bg-white overflow-hidden shadow-2xs">
                  <div className="px-4 py-2.5 bg-amber-50/90 border-b border-amber-200/80 flex items-center justify-between">
                    <span className="font-bold text-amber-950 inline-flex items-center gap-1.5">
                      <ArrowRightLeft className="w-4 h-4 text-amber-700" />
                      <span>
                        Lead được chuyển giao chờ bạn tiếp nhận ({briefing.pendingHandovers.length})
                      </span>
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {briefing.pendingHandovers.map((item) => (
                      <div
                        key={item.id}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-amber-50/30"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-[#0F275C]">
                              {formatCompactLeadCode(item.leadCode)}
                            </span>
                            <strong className="text-slate-900">{item.customerLabel}</strong>
                            <span className="text-slate-500 font-mono">{item.phone}</span>
                            {item.isOffHours && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold">
                                Ngoài giờ
                              </span>
                            )}
                          </div>
                          {item.handoverNote && (
                            <p className="text-[11px] text-amber-900 font-medium">
                              Lý do chuyển: {item.handoverNote}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>Giờ đổ Lead thực tế: {formatVnDateTime(item.createdAt)}</span>
                          </p>
                        </div>
                        <Link
                          href={`/leads?highlight=${item.id}`}
                          onClick={handleAcknowledgeShift}
                          className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center gap-1 shrink-0 self-start sm:self-center"
                        >
                          <span>Mở &amp; Nhận ngay</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 2. Lead mới đổ về chưa bấm Tiếp nhận */}
              {briefing.unreceivedLeads.length > 0 && (
                <section className="rounded-xl border border-blue-200 bg-white overflow-hidden shadow-2xs">
                  <div className="px-4 py-2.5 bg-blue-50/90 border-b border-blue-200/80 flex items-center justify-between">
                    <span className="font-bold text-[#0F275C]">
                      Lead mới đổ về chưa bấm Tiếp nhận ({briefing.unreceivedLeads.length})
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                    {briefing.unreceivedLeads.map((item) => (
                      <div
                        key={item.id}
                        className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-[#0F275C]">
                              {formatCompactLeadCode(item.leadCode)}
                            </span>
                            <strong className="text-slate-900">{item.customerLabel}</strong>
                            <span className="text-slate-500 font-mono">{item.phone}</span>
                            {item.sourceWebsite && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                {item.sourceWebsite}
                              </span>
                            )}
                            {item.isOffHours && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold">
                                Ngoài giờ
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>Giờ đổ Lead thực tế: {formatVnDateTime(item.createdAt)}</span>
                            {item.projectName ? ` · Dự án: ${item.projectName}` : ''}
                          </p>
                        </div>
                        <Link
                          href={`/leads?highlight=${item.id}`}
                          onClick={handleAcknowledgeShift}
                          className="h-8 px-3 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#0F275C] font-bold inline-flex items-center gap-1 shrink-0 self-start sm:self-center"
                        >
                          <span>Mở hồ sơ</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 3. Thông báo chạy ngầm chưa đọc */}
              {briefing.unreadNotifications.length > 0 && (
                <section className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      Thông báo hệ thống chưa đọc ({briefing.unreadNotifications.length})
                    </span>
                    <Link
                      href="/notifications"
                      onClick={handleAcknowledgeShift}
                      className="text-[11px] font-bold text-[#1E3A8A] hover:underline"
                    >
                      Mở Trung tâm Thông báo →
                    </Link>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
                    {briefing.unreadNotifications.slice(0, 10).map((n) => (
                      <Link
                        key={n.id}
                        href={n.actionUrl || '/notifications'}
                        onClick={handleAcknowledgeShift}
                        className="block px-4 py-2.5 hover:bg-slate-50"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <strong className="text-slate-900">{n.title}</strong>
                          <span className="text-[10px] text-slate-400 tabular-nums">
                            {formatVnDateTime(n.createdAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                          {n.summary}
                        </p>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="h-9 px-4 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50"
          >
            Để sau (vẫn giữ nút Việc đầu ca)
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
