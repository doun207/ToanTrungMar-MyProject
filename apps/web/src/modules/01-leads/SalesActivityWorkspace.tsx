'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  FileText,
  Filter,
  PieChart,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '@/core/http/client';
import { subscribeDataSync } from '@/core/http/data-sync-bus';
import { useSession } from '@/core/session/SessionContext';
import { GoogleAdsDateRangePicker, type GoogleAdsDateApplyPayload } from '@/components/common/GoogleAdsDateRangePicker';
import { AnimatedMetricNumber } from '@/components/common/AnimatedMetricNumber';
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
  const [preset, setPreset] = useState<string>('30D');
  const [from, setFrom] = useState<string>('');
  const [to, setTo] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [actionTypeFilter, setActionTypeFilter] = useState<string>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'leads' | 'activities'>('activities');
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

  const maxSalesBarTotal = useMemo(() => {
    if (!data || data.bySalesChart.length === 0) return 1;
    return Math.max(1, ...data.bySalesChart.map((r) => r.total));
  }, [data]);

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
        {/* LEFT: Bar chart by Sales */}
        <section className="xl:col-span-7 rounded-2xl bg-white border border-slate-200/75 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#1E3A8A]" />
              <h2 className="text-sm font-bold text-slate-900">
                Tiến độ xử lý Lead theo Sales
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <i className="w-2.5 h-2.5 rounded-xs bg-sky-500 inline-block" /> Mới
              </span>
              <span className="inline-flex items-center gap-1">
                <i className="w-2.5 h-2.5 rounded-xs bg-amber-400 inline-block" /> Báo giá
              </span>
              <span className="inline-flex items-center gap-1">
                <i className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" /> Đã chốt
              </span>
              <span className="inline-flex items-center gap-1">
                <i className="w-2.5 h-2.5 rounded-xs bg-rose-400 inline-block" /> Thất bại
              </span>
            </div>
          </div>

          {!data || data.bySalesChart.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Chưa có dữ liệu Sales trong khoảng thời gian đã chọn.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-1 [scrollbar-width:thin]">
              {data.bySalesChart.map((row) => {
                const isSelected =
                  row.salesUserId !== null && String(row.salesUserId) === salesId;
                const widthPct = (val: number) => `${Math.round((val / maxSalesBarTotal) * 100)}%`;
                const quotingCombined = row.quoting + row.quoteSent;
                return (
                  <button
                    key={row.salesUserId ?? 'unassigned'}
                    type="button"
                    onClick={() => {
                      if (!data.scope.restrictToSelf && row.salesUserId !== null) {
                        setSalesId((prev) =>
                          prev === String(row.salesUserId) ? 'all' : String(row.salesUserId),
                        );
                      }
                    }}
                    className={`w-full text-left p-2.5 rounded-xl border transition ${
                      isSelected
                        ? 'border-[#1E3A8A]/40 bg-blue-50/50'
                        : 'border-slate-100 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                      <span className="font-bold text-slate-900 truncate">
                        {row.salesFullName}
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                        Mới {row.newLead} · BG {quotingCombined} ·{' '}
                        <strong className="text-emerald-700">Chốt {row.won}</strong> ·{' '}
                        <strong className="text-slate-900">{row.total} Lead</strong>
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                      {row.newLead > 0 && (
                        <div
                          style={{ width: widthPct(row.newLead) }}
                          className="h-full bg-sky-500"
                          title={`Vừa nhận: ${row.newLead}`}
                        />
                      )}
                      {quotingCombined > 0 && (
                        <div
                          style={{ width: widthPct(quotingCombined) }}
                          className="h-full bg-amber-400"
                          title={`Đang / Đã gửi báo giá: ${quotingCombined}`}
                        />
                      )}
                      {row.won > 0 && (
                        <div
                          style={{ width: widthPct(row.won) }}
                          className="h-full bg-emerald-500"
                          title={`Chốt thành công: ${row.won}`}
                        />
                      )}
                      {row.lost > 0 && (
                        <div
                          style={{ width: widthPct(row.lost) }}
                          className="h-full bg-rose-400"
                          title={`Thất bại: ${row.lost}`}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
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

      {/* DETAIL TABS SECTION */}
      <section className="rounded-2xl bg-white border border-slate-200/75 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-slate-100/90 p-1 text-xs self-start">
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
              <span>Lịch sử hoạt động &amp; tương tác ({data?.activities.length ?? 0})</span>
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
              <span>Tiến độ Lead phụ trách ({data?.leads.length ?? 0})</span>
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
            ) : (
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
            )}
          </div>
        </div>

        {activeTab === 'activities' ? (
          <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto [scrollbar-width:thin]">
            {!data || data.activities.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Không có lịch sử hoạt động phù hợp bộ lọc hiện tại.
              </div>
            ) : (
              data.activities.map((act) => (
                <div
                  key={act.id}
                  className="px-4 py-3 hover:bg-slate-50/70 transition flex flex-col sm:flex-row sm:items-start justify-between gap-2.5"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                          ACTION_BADGE_MAP[act.actionType] || 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {act.actionLabel}
                      </span>
                      <strong className="text-slate-900">{act.actorName}</strong>
                      <span className="text-slate-400">·</span>
                      <Link
                        href={`/leads?highlight=${act.leadId}`}
                        className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#1E3A8A] hover:underline"
                      >
                        <span>{formatCompactLeadCode(act.leadCode)}</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                      {act.customerLabel && (
                        <span className="text-slate-600 font-medium truncate">
                          {act.customerLabel}
                        </span>
                      )}
                    </div>

                    {act.changes.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {act.changes.map((chg, idx) => (
                          <span
                            key={`${act.id}-${chg.fieldKey}-${idx}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100/90 text-[11px] text-slate-700"
                          >
                            <span className="text-slate-500">{chg.fieldLabel}:</span>
                            <span className="line-through text-slate-400">{chg.from}</span>
                            <span className="text-slate-400">→</span>
                            <strong className="text-slate-900">{chg.to}</strong>
                          </span>
                        ))}
                      </div>
                    )}

                    {(act.note || act.transferReason) && (
                      <p className="text-xs text-slate-600 bg-slate-50/80 border border-slate-100 rounded-lg px-2.5 py-1.5">
                        {act.transferReason ? `Lý do: ${act.transferReason}` : act.note}
                      </p>
                    )}
                  </div>

                  <div className="text-[11px] text-slate-400 whitespace-nowrap inline-flex items-center gap-1 shrink-0 tabular-nums pt-0.5">
                    <Clock className="w-3 h-3" />
                    <span>{formatVnDateTime(act.createdAt)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[560px]">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] text-slate-400 uppercase tracking-wider border-b border-slate-100 bg-slate-50/50 sticky top-0">
                <tr>
                  <th className="py-2.5 pl-4 pr-3 font-semibold">Mã Lead</th>
                  <th className="py-2.5 px-3 font-semibold">Khách hàng / Dự án</th>
                  <th className="py-2.5 px-3 font-semibold">Sản phẩm</th>
                  <th className="py-2.5 px-3 font-semibold">Sales phụ trách</th>
                  <th className="py-2.5 px-3 font-semibold">Trạng thái</th>
                  <th className="py-2.5 px-3 font-semibold">Tương tác gần nhất</th>
                  <th className="py-2.5 pl-3 pr-4 font-semibold text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {!data || data.leads.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-xs text-slate-400">
                      Không có Lead phù hợp bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  data.leads.map((lead) => (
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
                      </td>
                      <td className="py-2.5 px-3 max-w-[240px]">
                        {lead.lastActivityLabel ? (
                          <div>
                            <p className="text-slate-700 font-medium truncate">
                              {lead.lastActivityLabel}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                              {formatVnDateTime(lead.lastActivityAt)}
                              {lead.lastActivityNote ? ` · ${lead.lastActivityNote}` : ''}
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
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
