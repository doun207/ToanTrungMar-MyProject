'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  FileText,
  PieChart,
  TrendingUp,
  X,
} from 'lucide-react';
import { AnimatedMetricNumber } from '@/components/common/AnimatedMetricNumber';
import { formatCompactLeadCode } from '@/modules/01-leads/leads-helpers';
import type {
  ActionBucketInfo,
  ActionBucketKey,
  BarMetricMode,
  SalesActivityPayload,
} from './sales-activity-helpers';

export interface SalesActivityChartsAndActionBarProps {
  data: SalesActivityPayload | null;
  salesId: string;
  setSalesId: React.Dispatch<React.SetStateAction<string>>;
  barMetricMode: BarMetricMode;
  setBarMetricMode: React.Dispatch<React.SetStateAction<BarMetricMode>>;
  maxSalesBarValue: number;
  activeBucket: ActionBucketKey;
  setActiveBucket: React.Dispatch<React.SetStateAction<ActionBucketKey>>;
  activeBucketInfo: ActionBucketInfo | null;
}

export function SalesActivityChartsAndActionBar({
  data,
  salesId,
  setSalesId,
  barMetricMode,
  setBarMetricMode,
  maxSalesBarValue,
  activeBucket,
  setActiveBucket,
  activeBucketInfo,
}: SalesActivityChartsAndActionBarProps) {
  const [hoveredDonutKey, setHoveredDonutKey] = useState<string | null>(null);
  const kpis = data?.kpis;
  const pendingReceiveCount = data?.actionNeeded?.pendingReceive.count ?? kpis?.pendingReceive ?? 0;
  const overdueFollowUpCount = data?.actionNeeded?.overdueFollowUp.count ?? 0;
  const quoteOverdueCount = data?.actionNeeded?.quoteOverdue7d.count ?? 0;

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

  return (
    <div className="space-y-3">
      {/* TẦNG 1: 4 THẺ SỨC KHỎE ĐỘI SALES (1 HÀNG GỌN — BẤM THẺ 2/3 ĐỂ SOI NGAY) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-white border border-slate-200/75 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Tổng hồ sơ được giao
            </span>
            <span className="w-8 h-8 rounded-xl bg-blue-50 text-[#1E3A8A] grid place-items-center">
              <FileText className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[28px] leading-none font-extrabold text-slate-900 tabular-nums">
              <AnimatedMetricNumber value={kpis?.totalLeads ?? 0} />
            </span>
            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
              Đang báo giá: {kpis?.quotingCount ?? 0}
            </span>
          </div>
          <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
            Hồ sơ hợp lệ trong kỳ lọc hiện tại
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setActiveBucket((prev) => (prev === 'pendingReceive' ? null : 'pendingReceive'))
          }
          className={`text-left rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-2 transition ${
            activeBucket === 'pendingReceive'
              ? 'border-amber-400 bg-amber-50/70 ring-2 ring-amber-200/80'
              : pendingReceiveCount > 0
                ? 'border-amber-200/90 bg-white hover:bg-amber-50/40'
                : 'border-slate-200/75 bg-white hover:bg-slate-50/60'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Chờ tiếp nhận
            </span>
            <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 grid place-items-center">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span
              className={`text-[28px] leading-none font-extrabold tabular-nums ${
                pendingReceiveCount > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              <AnimatedMetricNumber value={pendingReceiveCount} />
            </span>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-semibold">
              {activeBucket === 'pendingReceive' ? 'Đang mở ▴' : 'Bấm xem DS ▾'}
            </span>
          </div>
          <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
            Sales chưa xác nhận nhận hồ sơ
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setActiveBucket((prev) =>
              prev === 'overdueFollowUp' || prev === 'quoteOverdue7d' ? null : 'overdueFollowUp',
            )
          }
          className={`text-left rounded-2xl border p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-2 transition ${
            activeBucket === 'overdueFollowUp' || activeBucket === 'quoteOverdue7d'
              ? 'border-rose-400 bg-rose-50/70 ring-2 ring-rose-200/80'
              : overdueFollowUpCount + quoteOverdueCount > 0
                ? 'border-rose-200/90 bg-white hover:bg-rose-50/40'
                : 'border-slate-200/75 bg-white hover:bg-slate-50/60'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Quá hạn cần đôn đốc
            </span>
            <span className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 grid place-items-center">
              <AlertCircle className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span
              className={`text-[28px] leading-none font-extrabold tabular-nums ${
                overdueFollowUpCount > 0 ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              <AnimatedMetricNumber value={overdueFollowUpCount} />
            </span>
            <span className="px-2 py-0.5 rounded-full bg-orange-50 text-orange-800 text-[11px] font-semibold tabular-nums">
              Báo giá &gt;7d: {quoteOverdueCount}
            </span>
          </div>
          <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
            Chậm nhận &gt;24h / kẹt &gt;7 ngày · Bấm xem ▾
          </p>
        </button>

        <div className="rounded-2xl bg-white border border-slate-200/75 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Đã chốt &amp; Tỷ lệ chốt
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
            Thất bại: <strong className="text-slate-700">{kpis?.lostCount ?? 0}</strong> · Lượt thao tác:{' '}
            <strong className="text-slate-700">{kpis?.activityCount ?? 0}</strong>
          </p>
        </div>
      </div>

      {/* DANH SÁCH MỞ RỘNG KHI BẤM VÀO THẺ CHỜ NHẬN HOẶC THẺ QUÁ HẠN */}
      {activeBucketInfo && (
        <section className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-2xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-900">
                {activeBucketInfo.title} ({activeBucketInfo.items.length})
              </span>
              {(activeBucket === 'overdueFollowUp' || activeBucket === 'quoteOverdue7d') && (
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setActiveBucket('overdueFollowUp')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition ${
                      activeBucket === 'overdueFollowUp'
                        ? 'bg-white text-rose-700 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Chậm xử lý ({overdueFollowUpCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveBucket('quoteOverdue7d')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition ${
                      activeBucket === 'quoteOverdue7d'
                        ? 'bg-white text-orange-700 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Báo giá &gt;7 ngày ({quoteOverdueCount})
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveBucket(null)}
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-500"
              aria-label="Đóng danh sách cần xử lý"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeBucketInfo.items.length === 0 ? (
            <p className="text-xs text-slate-500 py-1.5">
              Không có hồ sơ nào trong nhóm này tại thời điểm xem.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 max-h-56 overflow-y-auto [scrollbar-width:thin]">
              {activeBucketInfo.items.map((item) => (
                <div
                  key={`${activeBucket}-${item.leadId}`}
                  className="rounded-xl bg-slate-50/70 border border-slate-200/80 px-3 py-2 flex items-center justify-between gap-2 text-xs"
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
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-blue-50 text-slate-700 hover:text-[#1E3A8A] text-[11px] font-semibold"
                  >
                    <span>Mở</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* CHARTS ROW — ĐÚNG NGUYÊN BẢN FEEDBACK 2 (Biểu đồ cột Sales + Donut Trạng thái & Nhóm SP) */}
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
                <svg
                  viewBox="0 0 120 120"
                  className="w-full h-full -rotate-90"
                  role="img"
                  aria-label="Biểu đồ phân bổ trạng thái Lead"
                >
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
    </div>
  );
}
