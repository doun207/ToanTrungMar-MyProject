'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  FileWarning,
  Moon,
  PauseCircle,
  UserCheck,
} from 'lucide-react';
import type { ShiftBriefingDto } from '@/components/notifications/ShiftCatchUpModal';
import type { PersonalDashboardPayload } from '@/app/(workspace)/dashboard/dashboard-helpers';
import { formatCompactLeadCode } from './leads-helpers';
import type { ActionItemDto, SalesActivityPayload } from './sales-activity-helpers';

export type ActionQueueTabKey = 'unreceived' | 'handover' | 'quote_overdue' | 'stagnant';

interface SalesActionQueueSectionProps {
  data: SalesActivityPayload | null;
  briefing: ShiftBriefingDto | null;
  personal: PersonalDashboardPayload | null;
  initialTabFromUrl?: string | null;
  hasBriefingParam?: boolean;
  onOpenLeadDetail: (leadId: number) => void;
}

export function SalesActionQueueSection({
  data,
  briefing,
  personal,
  initialTabFromUrl,
  hasBriefingParam,
  onOpenLeadDetail,
}: SalesActionQueueSectionProps) {
  // Tab 1: Lead mới / Ngoài giờ chờ nhận
  const unreceivedQueue = useMemo(() => {
    const byId = new Map<
      number,
      {
        leadId: number;
        leadCode: string;
        customerLabel: string;
        sourceWebsite: string | null;
        waitingHours: number;
        isOffHours: boolean;
        assignedSalesName: string;
        reasonLabel: string;
      }
    >();
    for (const b of briefing?.unreceivedLeads || []) {
      byId.set(b.id, {
        leadId: b.id,
        leadCode: b.leadCode,
        customerLabel: b.customerLabel,
        sourceWebsite: b.sourceWebsite,
        waitingHours: Math.max(0, Math.floor((Date.now() - new Date(b.createdAt).getTime()) / 3600_000)),
        isOffHours: b.isOffHours,
        assignedSalesName: 'Chờ Sales xác nhận',
        reasonLabel: 'Chưa xác nhận tiếp nhận',
      });
    }
    for (const item of data?.actionNeeded?.pendingReceive.items || []) {
      const existing = byId.get(item.leadId);
      byId.set(item.leadId, {
        leadId: item.leadId,
        leadCode: item.leadCode,
        customerLabel: item.customerLabel,
        sourceWebsite: item.sourceWebsite ?? existing?.sourceWebsite ?? null,
        waitingHours: item.waitingHours,
        isOffHours: existing?.isOffHours ?? false,
        assignedSalesName: item.assignedSalesName,
        reasonLabel: item.reasonLabel,
      });
    }
    return Array.from(byId.values());
  }, [briefing?.unreceivedLeads, data?.actionNeeded?.pendingReceive.items]);

  // Tab 2: Bàn giao 2 chiều
  const incomingHandovers = personal?.incomingHandovers || [];
  const outgoingHandovers = personal?.outgoingHandovers || [];
  const briefingHandovers = briefing?.pendingHandovers || [];
  const totalHandoverCount = Math.max(incomingHandovers.length, briefingHandovers.length) + outgoingHandovers.length;

  // Tab 3: Báo giá cần bám sát (>7 ngày chưa phản hồi)
  const quoteOverdueList: ActionItemDto[] = useMemo(
    () => data?.actionNeeded?.quoteOverdue7d.items || [],
    [data?.actionNeeded?.quoteOverdue7d.items],
  );

  // Tab 4: Dự án "im ắng" cần giữ nhịp (>7 ngày chưa có ghi chú mới, không tính những hồ sơ chưa nhận)
  const stagnantList: ActionItemDto[] = useMemo(
    () =>
      (data?.actionNeeded?.overdueFollowUp.items || []).filter(
        (i) => !i.isPendingReceive && !i.isQuoteOverdue7d,
      ),
    [data?.actionNeeded?.overdueFollowUp.items],
  );

  const [activeTab, setActiveTab] = useState<ActionQueueTabKey>('unreceived');
  const [hasAutoPicked, setHasAutoPicked] = useState(false);

  useEffect(() => {
    if (
      initialTabFromUrl === 'unreceived' ||
      initialTabFromUrl === 'handover' ||
      initialTabFromUrl === 'quote_overdue' ||
      initialTabFromUrl === 'stagnant'
    ) {
      setActiveTab(initialTabFromUrl);
      setHasAutoPicked(true);
      return;
    }
    if (!hasAutoPicked && (hasBriefingParam || data || briefing)) {
      if (unreceivedQueue.length > 0) setActiveTab('unreceived');
      else if (totalHandoverCount > 0) setActiveTab('handover');
      else if (quoteOverdueList.length > 0) setActiveTab('quote_overdue');
      else if (stagnantList.length > 0) setActiveTab('stagnant');
      setHasAutoPicked(true);
    }
  }, [
    initialTabFromUrl,
    hasBriefingParam,
    hasAutoPicked,
    data,
    briefing,
    unreceivedQueue.length,
    totalHandoverCount,
    quoteOverdueList.length,
    stagnantList.length,
  ]);

  const totalActionItems =
    unreceivedQueue.length + totalHandoverCount + quoteOverdueList.length + stagnantList.length;

  return (
    <section
      data-testid="sales-action-queue-section"
      aria-label="Cảnh báo Tồn đọng và Tuân thủ Quy trình SLA"
      className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 bg-gradient-to-r from-slate-50/80 via-white to-amber-50/30">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 grid place-items-center shrink-0">
            <UserCheck className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                Cảnh báo Tồn đọng &amp; Tuân thủ Quy trình SLA
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                  totalActionItems > 0
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {totalActionItems} hồ sơ cần kiểm tra
              </span>
              {briefing && (briefing.offHoursCount || 0) > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold tabular-nums">
                  <Moon className="w-3 h-3" />
                  <span>{briefing.offHoursCount} ngoài giờ</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Theo dõi hồ sơ chậm tiếp nhận, bàn giao chưa xác nhận, báo giá quá 7 ngày và dự án im ắng (chỉ xem).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100/90 p-1 text-xs">
          {(
            [
              {
                key: 'unreceived',
                label: 'Lead chờ nhận',
                count: unreceivedQueue.length,
                tone: 'amber',
              },
              {
                key: 'handover',
                label: 'Bàn giao 2 chiều',
                count: totalHandoverCount,
                tone: 'blue',
              },
              {
                key: 'quote_overdue',
                label: 'Báo giá >7 ngày',
                count: quoteOverdueList.length,
                tone: 'rose',
              },
              {
                key: 'stagnant',
                label: 'Dự án im ắng',
                count: stagnantList.length,
                tone: 'orange',
              },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                data-testid={`action-tab-${tab.key}`}
                onClick={() => setActiveTab(tab.key)}
                className={`px-2.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
                    tab.count > 0
                      ? tab.tone === 'amber'
                        ? 'bg-amber-100 text-amber-900'
                        : tab.tone === 'blue'
                          ? 'bg-blue-100 text-[#1E3A8A]'
                          : tab.tone === 'rose'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-orange-100 text-orange-800'
                      : 'bg-slate-200/80 text-slate-500'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-3 sm:p-4">
        {/* TAB 1: LEAD MỚI / NGOÀI GIỜ CHỜ NHẬN */}
        {activeTab === 'unreceived' && (
          <>
            {unreceivedQueue.length === 0 ? (
              <div className="rounded-xl bg-emerald-50/50 border border-emerald-100 px-4 py-4 flex items-center gap-2.5 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Tất cả Lead mới đã được Sales bấm xác nhận tiếp nhận.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[290px] overflow-y-auto pr-0.5">
                {unreceivedQueue.map((item) => (
                  <div
                    key={`unrec-${item.leadId}`}
                    data-testid={`unreceived-lead-card-${item.leadId}`}
                    className="rounded-xl border border-amber-200/80 bg-amber-50/30 p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenLeadDetail(item.leadId)}
                          className="font-mono font-bold text-[#1E3A8A] hover:underline"
                        >
                          {formatCompactLeadCode(item.leadCode)}
                        </button>
                        <strong className="text-slate-900 truncate">{item.customerLabel}</strong>
                        {item.isOffHours && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-bold">
                            Ngoài giờ
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {item.assignedSalesName} · Chờ {item.waitingHours}h
                        {item.sourceWebsite ? ` · ${item.sourceWebsite}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-1 rounded-lg bg-amber-100/80 text-amber-900 text-[11px] font-semibold tabular-nums">
                        Chờ nhận {item.waitingHours}h
                      </span>
                      <button
                        type="button"
                        data-testid={`inspect-lead-btn-${item.leadId}`}
                        onClick={() => onOpenLeadDetail(item.leadId)}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1"
                      >
                        <span>Xem hồ sơ</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* TAB 2: BÀN GIAO 2 CHIỀU */}
        {activeTab === 'handover' && (
          <div className="space-y-3">
            {incomingHandovers.length === 0 &&
            briefingHandovers.length === 0 &&
            outgoingHandovers.length === 0 ? (
              <div className="rounded-xl bg-emerald-50/50 border border-emerald-100 px-4 py-4 flex items-center gap-2.5 text-xs text-emerald-900">
                <ArrowRightLeft className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Không có hồ sơ bàn giao nào đang chờ xác nhận 2 chiều.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Chờ bên nhận xác nhận ({Math.max(incomingHandovers.length, briefingHandovers.length)})
                  </p>
                  {incomingHandovers.length === 0 && briefingHandovers.length === 0 ? (
                    <p className="text-xs text-slate-400 italic py-2">Không có hồ sơ chờ nhận.</p>
                  ) : (
                    (incomingHandovers.length > 0
                      ? incomingHandovers.map((h) => ({
                          leadId: h.leadId,
                          leadCode: h.leadCode,
                          customerLabel: h.customerLabel,
                          fromName: h.fromSalesName || 'Điều phối CRM',
                          reason: h.transferReason || '',
                          waitingMinutes: h.waitingMinutes,
                        }))
                      : briefingHandovers.map((b) => ({
                          leadId: b.id,
                          leadCode: b.leadCode,
                          customerLabel: b.customerLabel,
                          fromName: 'Bàn giao ngoài giờ',
                          reason: b.handoverNote || '',
                          waitingMinutes: Math.max(
                            0,
                            Math.floor((Date.now() - new Date(b.createdAt).getTime()) / 60_000),
                          ),
                        }))
                    ).map((h) => (
                      <div
                        key={`in-ho-${h.leadId}`}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenLeadDetail(h.leadId)}
                              className="font-mono font-bold text-[#1E3A8A] hover:underline"
                            >
                              {formatCompactLeadCode(h.leadCode)}
                            </button>
                            <strong className="text-slate-900 truncate">{h.customerLabel}</strong>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            Từ <strong>{h.fromName}</strong>
                            {h.reason ? ` · ${h.reason}` : ''}
                            {` · Chờ ${Math.max(1, Math.round(h.waitingMinutes / 60))}h`}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-2 py-1 rounded-lg bg-blue-50 text-[#1E3A8A] text-[11px] font-semibold">
                            Chờ xác nhận nhận
                          </span>
                          <button
                            type="button"
                            data-testid={`inspect-lead-btn-${h.leadId}`}
                            onClick={() => onOpenLeadDetail(h.leadId)}
                            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1"
                          >
                            <span>Xem hồ sơ</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Đang chờ đồng nghiệp tiếp nhận ({outgoingHandovers.length})
                  </p>
                  {outgoingHandovers.length === 0 ? (
                    <p className="text-xs text-slate-400 italic py-2">
                      Toàn bộ hồ sơ chuyển đi đều đã được tiếp nhận.
                    </p>
                  ) : (
                    outgoingHandovers.map((h) => (
                      <div
                        key={`out-ho-${h.leadId}`}
                        className="rounded-xl border border-slate-200/80 bg-white p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenLeadDetail(h.leadId)}
                              className="font-mono font-bold text-[#1E3A8A] hover:underline"
                            >
                              {formatCompactLeadCode(h.leadCode)}
                            </button>
                            <strong className="text-slate-900 truncate">{h.customerLabel}</strong>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            Chờ <strong>{h.toSalesName || 'NVKD nhận'}</strong>
                            {h.transferReason ? ` · ${h.transferReason}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          data-testid={`inspect-lead-btn-${h.leadId}`}
                          onClick={() => onOpenLeadDetail(h.leadId)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1"
                        >
                          <span>Xem hồ sơ</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: BÁO GIÁ CẦN BÁM SÁT (>7 NGÀY CHƯA PHẢN HỒI) */}
        {activeTab === 'quote_overdue' && (
          <>
            {quoteOverdueList.length === 0 ? (
              <div className="rounded-xl bg-emerald-50/50 border border-emerald-100 px-4 py-4 flex items-center gap-2.5 text-xs text-emerald-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Không có báo giá nào quá 7 ngày chưa ghi nhận phản hồi.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[290px] overflow-y-auto pr-0.5">
                {quoteOverdueList.map((item) => (
                  <div
                    key={`q7-${item.leadId}`}
                    data-testid={`quote-overdue-card-${item.leadId}`}
                    className="rounded-xl border border-rose-200/80 bg-rose-50/35 p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <FileWarning className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <button
                          type="button"
                          onClick={() => onOpenLeadDetail(item.leadId)}
                          className="font-mono font-bold text-[#1E3A8A] hover:underline"
                        >
                          {formatCompactLeadCode(item.leadCode)}
                        </button>
                        <strong className="text-slate-900 truncate">{item.customerLabel}</strong>
                      </div>
                      <p className="text-[11px] text-rose-800 truncate">
                        {item.assignedSalesName} · {item.reasonLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid={`inspect-lead-btn-${item.leadId}`}
                      onClick={() => onOpenLeadDetail(item.leadId)}
                      className="h-8 px-2.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-800 font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <span>Xem hồ sơ</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* TAB 4: DỰ ÁN "IM ẮNG" CẦN GIỮ NHỊP */}
        {activeTab === 'stagnant' && (
          <>
            {stagnantList.length === 0 ? (
              <div className="rounded-xl bg-emerald-50/50 border border-emerald-100 px-4 py-4 flex items-center gap-2.5 text-xs text-emerald-900">
                <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Mọi dự án đang mở đều có ghi chú chăm sóc định kỳ trong 7 ngày qua.</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[290px] overflow-y-auto pr-0.5">
                {stagnantList.map((item) => (
                  <div
                    key={`stag-${item.leadId}`}
                    data-testid={`stagnant-lead-card-${item.leadId}`}
                    className="rounded-xl border border-orange-200/80 bg-orange-50/35 p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <PauseCircle className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                        <button
                          type="button"
                          onClick={() => onOpenLeadDetail(item.leadId)}
                          className="font-mono font-bold text-[#1E3A8A] hover:underline"
                        >
                          {formatCompactLeadCode(item.leadCode)}
                        </button>
                        <strong className="text-slate-900 truncate">{item.customerLabel}</strong>
                      </div>
                      <p className="text-[11px] text-orange-900 truncate">
                        {item.assignedSalesName} · {item.reasonLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid={`inspect-lead-btn-${item.leadId}`}
                      onClick={() => onOpenLeadDetail(item.leadId)}
                      className="h-8 px-2.5 rounded-lg border border-orange-200 bg-white hover:bg-orange-50 text-orange-900 font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <span>Xem hồ sơ</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
