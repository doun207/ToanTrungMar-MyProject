'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  ArrowRight,
  Image as ImageIcon,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import { formatCompactLeadCode } from './leads-helpers';
import {
  formatVnDateTime,
  type LossAndRiskDto,
  type ProductGroupKey,
  type SalesLeadItem,
} from './sales-activity-helpers';

interface SalesLossAndRiskSectionProps {
  lossAndRisk?: LossAndRiskDto;
  allLeads: SalesLeadItem[];
  totalLostCount: number;
  isAnonymized: boolean;
  restrictToSelf: boolean;
  onOpenLeadDetail: (leadId: number) => void;
}

export function SalesLossAndRiskSection({
  lossAndRisk,
  allLeads,
  totalLostCount,
  isAnonymized,
  restrictToSelf,
  onOpenLeadDetail,
}: SalesLossAndRiskSectionProps) {
  const [productFilter, setProductFilter] = useState<'all' | ProductGroupKey>('all');
  const [selectedReason, setSelectedReason] = useState<string | null>(null);

  const filteredReasons = useMemo(() => {
    const raw = lossAndRisk?.lostReasons || [];
    const mapped = raw
      .map((r) => {
        const count =
          productFilter === 'all' ? r.count : r.byProductGroup[productFilter];
        return { ...r, filteredCount: count };
      })
      .filter((r) => r.filteredCount > 0);
    const total = mapped.reduce((s, r) => s + r.filteredCount, 0);
    return mapped.map((r) => ({
      ...r,
      filteredPct: total > 0 ? Math.round((r.filteredCount / total) * 1000) / 10 : 0,
    }));
  }, [lossAndRisk?.lostReasons, productFilter]);

  const matchingLostLeads = useMemo(() => {
    if (!selectedReason) return [];
    const entry = filteredReasons.find((r) => r.reason === selectedReason);
    if (!entry) return [];
    const idSet = new Set(entry.leadIds);
    return allLeads.filter(
      (l) =>
        idSet.has(l.id) &&
        (productFilter === 'all' || l.productGroup === productFilter),
    );
  }, [selectedReason, filteredReasons, allLeads, productFilter]);

  const activeAlerts = lossAndRisk?.activePriceCheckAlerts || [];
  const reopenedLeads = lossAndRisk?.reopenedLeads || [];

  return (
    <section
      data-testid="sales-loss-and-risk-section"
      aria-label="Phân tích lý do thất bại và Radar dò giá"
      className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch"
    >
      {/* TRÁI (6/12): PHÂN TÍCH VÌ SAO MẤT KHÁCH */}
      <div className="xl:col-span-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4 flex flex-col justify-between gap-3">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 grid place-items-center shrink-0">
                <AlertOctagon className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Phân tích Lý do Thất bại ({totalLostCount})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Bấm vào 1 lý do để xem danh sách hồ sơ thất bại tương ứng.
                </p>
              </div>
            </div>

            <div className="inline-flex flex-wrap rounded-xl bg-slate-100/90 p-0.5 text-[11px]">
              {(
                [
                  { key: 'all', label: 'Tất cả SP' },
                  { key: 'led_screen', label: 'Màn hình LED' },
                  { key: 'electronic_board', label: 'Bảng điện tử' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setProductFilter(opt.key);
                    setSelectedReason(null);
                  }}
                  className={`px-2 py-1 rounded-lg font-semibold transition ${
                    productFilter === opt.key
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {filteredReasons.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 rounded-xl border border-dashed border-slate-200">
              Không có hồ sơ thất bại nào trong nhóm sản phẩm &amp; kỳ đã chọn.
            </div>
          ) : (
            <div className="space-y-2">
              {filteredReasons.map((r) => {
                const active = selectedReason === r.reason;
                return (
                  <button
                    key={r.reason}
                    type="button"
                    data-testid={`lost-reason-bar-${r.reason}`}
                    onClick={() => setSelectedReason((prev) => (prev === r.reason ? null : r.reason))}
                    className={`w-full text-left rounded-xl border p-2.5 transition ${
                      active
                        ? 'border-rose-400 bg-rose-50/70'
                        : 'border-slate-200/75 bg-slate-50/40 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="font-semibold text-slate-800 truncate">{r.reason}</span>
                      <span className="font-bold text-rose-700 tabular-nums shrink-0">
                        {r.filteredCount} ({r.filteredPct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-rose-500"
                        style={{ width: `${Math.min(100, Math.max(4, r.filteredPct))}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {selectedReason && matchingLostLeads.length > 0 && (
            <div
              data-testid="lost-reason-drilldown"
              className="rounded-xl border border-rose-200 bg-rose-50/40 p-2.5 space-y-1.5"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-rose-900">
                <span>Hồ sơ lý do &ldquo;{selectedReason}&rdquo; ({matchingLostLeads.length})</span>
                <button
                  type="button"
                  onClick={() => setSelectedReason(null)}
                  className="text-rose-700 hover:underline"
                >
                  Đóng
                </button>
              </div>
              <div className="max-h-36 overflow-y-auto divide-y divide-rose-100 text-xs">
                {matchingLostLeads.map((l) => (
                  <div key={`lost-l-${l.id}`} className="py-1.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 truncate">
                      <span className="font-mono font-bold text-[#1E3A8A] mr-1.5">
                        {formatCompactLeadCode(l.leadCode)}
                      </span>
                      <span className="font-medium text-slate-800">{l.customerLabel}</span>
                      <span className="text-slate-500 ml-1.5">· {l.assignedSalesName}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenLeadDetail(l.id)}
                      className="text-[11px] font-semibold text-[#1E3A8A] hover:underline shrink-0 inline-flex items-center gap-0.5"
                    >
                      <span>Xem</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* PHẢI (6/12): RADAR DÒ GIÁ ACTIVE & HỒ SƠ MỞ LẠI */}
      <div className="xl:col-span-6 rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-4 flex flex-col gap-4">
        {/* Cảnh báo Dò giá active */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 grid place-items-center shrink-0">
                <ShieldAlert className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Radar Dò giá đang kích hoạt ({activeAlerts.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  {restrictToSelf
                    ? 'Chỉ hiển thị cảnh báo thuộc phạm vi được phép.'
                    : 'Chỉ liệt kê cảnh báo còn hiệu lực (active), ảnh minh chứng bảo mật theo quyền.'}
                </p>
              </div>
            </div>
          </div>

          {activeAlerts.length === 0 ? (
            <div className="py-5 text-center text-xs text-slate-400 rounded-xl border border-dashed border-slate-200">
              Không có cảnh báo đối thủ dò giá đang active.
            </div>
          ) : (
            <div className="max-h-48 overflow-y-auto space-y-2 pr-0.5">
              {activeAlerts.map((a) => (
                <div
                  key={`pca-${a.id}`}
                  data-testid={`price-check-alert-row-${a.id}`}
                  className="rounded-xl border border-amber-200/80 bg-amber-50/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenLeadDetail(a.leadId)}
                        className="font-mono font-bold text-[#1E3A8A] hover:underline"
                      >
                        {formatCompactLeadCode(a.leadCode)}
                      </button>
                      <strong className="text-slate-900 truncate">{a.customerLabel}</strong>
                    </div>
                    <p className="text-[11px] text-slate-700 truncate">
                      {a.reason} · Báo bởi {a.createdByName} ({formatVnDateTime(a.createdAt)})
                    </p>
                  </div>
                  {a.hasScreenshot && !isAnonymized && a.screenshotUrl ? (
                    <a
                      href={a.screenshotUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="h-7 px-2.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-amber-900 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <ImageIcon className="w-3 h-3" />
                      <span>Ảnh minh chứng</span>
                    </a>
                  ) : a.hasScreenshot && isAnonymized ? (
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-semibold">
                      Ẩn minh chứng PII
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Hồ sơ Mở lại (reopenCount > 0) */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-blue-50 text-[#1E3A8A] grid place-items-center shrink-0">
              <RotateCcw className="w-3.5 h-3.5" />
            </span>
            <h3 className="text-xs font-bold text-slate-900">
              Hồ sơ Mở lại trong kỳ ({reopenedLeads.length})
            </h3>
          </div>

          {reopenedLeads.length === 0 ? (
            <p className="text-xs text-slate-400 italic">
              Chưa có hồ sơ thất bại nào được mở lại trong kỳ này.
            </p>
          ) : (
            <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200/80 text-xs">
              {reopenedLeads.map((r) => (
                <div
                  key={`reopen-${r.leadId}`}
                  data-testid={`reopened-lead-row-${r.leadId}`}
                  className="px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenLeadDetail(r.leadId)}
                        className="font-mono font-bold text-[#1E3A8A] hover:underline"
                      >
                        {formatCompactLeadCode(r.leadCode)}
                      </button>
                      <strong className="text-slate-900 truncate">{r.customerLabel}</strong>
                      <span className="px-1.5 py-0.2 rounded-full bg-blue-50 text-[#1E3A8A] text-[10px] font-bold">
                        Mở lại {r.reopenCount} lần
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {r.assignedSalesName} · {r.pipelineStatusLabel}
                      {r.lastReopenNote ? ` · ${r.lastReopenNote}` : ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
