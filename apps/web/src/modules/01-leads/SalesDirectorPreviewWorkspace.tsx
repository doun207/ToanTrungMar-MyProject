'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ChevronRight,
  Clock,
  ExternalLink,
  FileWarning,
  Info,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import { apiRequest } from '@/core/http/client';
import { useSession } from '@/core/session/SessionContext';
import {
  ActiveColumnFiltersBar,
  ColumnFilterHeader,
  useTableColumnFilters,
} from '@/components/common/TableColumnFilter';

type SalesPresetKey = 'TODAY' | 'YESTERDAY' | '7D' | 'CUSTOM';
type ActionBucketKey = 'pendingReceive' | 'overdueFollowUp' | 'quoteOverdue7d' | null;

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
  relatedLeads: ActionItemDto[];
  recentActivities: Array<{
    id: number;
    leadId: number;
    leadCode: string;
    customerLabel: string;
    actionLabel: string;
    note: string | null;
    createdAt: string;
  }>;
}

interface MetricDefDto {
  key: string;
  label: string;
  sourceEvent: string;
  timeBasis: string;
  countingRule: string;
  visibility: string;
}

interface DirectorSalesResponse {
  generatedAt: string;
  scope: {
    preset: string;
    from: string | null;
    to: string | null;
    salesId: number | null;
    restrictToSelf: boolean;
    isAnonymized: boolean;
  };
  salesList: Array<{ id: number; fullName: string; roleCode: string }>;
  actionNeeded: {
    pendingReceive: { count: number; leadIds: number[]; items: ActionItemDto[] };
    overdueFollowUp: { count: number; leadIds: number[]; items: ActionItemDto[] };
    quoteOverdue7d: { count: number; leadIds: number[]; items: ActionItemDto[] };
  };
  bySalesSummary: SalesSummaryRowDto[];
  metricDefinitions: MetricDefDto[];
}

function getTodayYmd(): string {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function SalesDirectorPreviewWorkspace() {
  const { user } = useSession();
  const [preset, setPreset] = useState<SalesPresetKey>('7D');
  const [customFrom, setCustomFrom] = useState<string>(() => getTodayYmd());
  const [customTo, setCustomTo] = useState<string>(() => getTodayYmd());
  const [salesIdFilter, setSalesIdFilter] = useState<string>('all');

  const [data, setData] = useState<DirectorSalesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeBucket, setActiveBucket] = useState<ActionBucketKey>(null);
  const [bucketSalesFilterId, setBucketSalesFilterId] = useState<number | null>(null);
  const [selectedSalesId, setSelectedSalesId] = useState<number | null>(null);

  const fetchData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams();
      qs.set('preset', preset);
      if (preset === 'CUSTOM' && customFrom && customTo) {
        qs.set('from', customFrom);
        qs.set('to', customTo);
      }
      if (salesIdFilter !== 'all') {
        qs.set('salesId', salesIdFilter);
      }
      const res = await apiRequest<DirectorSalesResponse>(`/api/v1/sales/activity?${qs.toString()}`);
      setData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải dữ liệu điều hành Kinh doanh.');
    } finally {
      setLoading(false);
    }
  }, [user, preset, customFrom, customTo, salesIdFilter]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const activeBucketMeta = useMemo(() => {
    if (!data || !activeBucket) return null;
    const rawBucket = data.actionNeeded[activeBucket];
    const items = bucketSalesFilterId
      ? rawBucket.items.filter((i) => i.assignedSalesId === bucketSalesFilterId)
      : rawBucket.items;
    const titleMap: Record<Exclude<ActionBucketKey, null>, string> = {
      pendingReceive: 'Lead chờ tiếp nhận',
      overdueFollowUp: 'Việc theo dõi quá hạn',
      quoteOverdue7d: 'Báo giá quá 7 ngày chưa phản hồi',
    };
    const salesName = bucketSalesFilterId
      ? data.bySalesSummary.find((s) => s.salesId === bucketSalesFilterId)?.salesName || null
      : null;
    return {
      key: activeBucket,
      title: salesName ? `${titleMap[activeBucket]} — ${salesName}` : titleMap[activeBucket],
      items,
    };
  }, [data, activeBucket, bucketSalesFilterId]);

  const selectedSalesDetail = useMemo(() => {
    if (!data || !selectedSalesId) return null;
    return data.bySalesSummary.find((s) => s.salesId === selectedSalesId) || null;
  }, [data, selectedSalesId]);

  const salesColAccessors = useMemo<Record<string, (r: SalesSummaryRowDto) => string | number>>(
    () => ({
      salesName: (r) => r.salesName,
      assignedInPeriod: (r) => r.assignedInPeriod,
      receivedInPeriod: (r) => r.receivedInPeriod,
      quotesSentInPeriod: (r) => r.quotesSentInPeriod,
      currentOverdueCount: (r) => r.currentOverdueCount,
      lastActivity: (r) => r.lastBusinessActivityLabel || 'Chưa ghi nhận hoạt động trong CRM',
    }),
    [],
  );
  const salesColFilter = useTableColumnFilters(data?.bySalesSummary || [], salesColAccessors);

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Banner Xem trước */}
      <div className="px-4 py-2.5 rounded-xl border border-blue-200 bg-blue-50/70 text-xs text-[#1E3A8A] flex flex-wrap items-center justify-between gap-2">
        <div>
          <strong className="font-semibold">
            Bản xem trước nâng cấp V2 — Mục Kinh doanh cho Giám đốc
          </strong>
          <span className="ml-2 text-slate-600">
            Dùng dữ liệu thật từ DB QA (chưa ghi đè màn hình chính /sales).
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/leads/preview"
            className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-[#1E3A8A] font-semibold hover:bg-blue-100/60 transition"
          >
            Xem trước Module Lead →
          </Link>
          <Link
            href="/sales"
            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 font-medium hover:bg-slate-50 transition"
          >
            Về /sales hiện tại
          </Link>
        </div>
      </div>

      {/* 1. Đầu trang: Bộ lọc thời gian & Sales theo phạm vi quyền */}
      <div className="p-4 sm:p-5 rounded-xl border border-slate-200/80 bg-white space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900">
              Tổng quan Kinh doanh &amp; Theo dõi Đội ngũ
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Ưu tiên hồ sơ cần xử lý ngay và kết quả công việc ghi nhận được trong CRM.
              {data?.scope.from && data?.scope.to && (
                <span className="ml-1.5 font-mono text-slate-600">
                  (Kỳ lọc: {data.scope.from} → {data.scope.to})
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Bộ lọc thời gian */}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
              {(
                [
                  { id: 'TODAY', label: 'Hôm nay' },
                  { id: 'YESTERDAY', label: 'Hôm qua' },
                  { id: '7D', label: '7 ngày' },
                  { id: 'CUSTOM', label: 'Tùy chọn' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPreset(opt.id)}
                  className={`px-3 py-1.5 rounded-md transition ${
                    preset === opt.id
                      ? 'bg-[#1E3A8A] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Lọc Sales theo phạm vi quyền */}
            <label htmlFor="director-sales-filter" className="sr-only">
              Lọc theo nhân viên kinh doanh
            </label>
            <select
              id="director-sales-filter"
              value={data?.scope.restrictToSelf ? String(user?.id || 'all') : salesIdFilter}
              disabled={Boolean(data?.scope.restrictToSelf)}
              onChange={(e) => {
                setSalesIdFilter(e.target.value);
                setSelectedSalesId(e.target.value === 'all' ? null : Number(e.target.value));
              }}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#1E3A8A] disabled:bg-slate-100"
            >
              {!data?.scope.restrictToSelf && <option value="all">Toàn đội Kinh doanh</option>}
              {(data?.salesList || []).map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.fullName}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void fetchData()}
              disabled={loading}
              className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>
        </div>

        {preset === 'CUSTOM' && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-end gap-3 text-xs">
            <div>
              <label htmlFor="director-from-date" className="block text-slate-600 font-medium mb-1">
                Từ ngày
              </label>
              <input
                id="director-from-date"
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-800"
              />
            </div>
            <div>
              <label htmlFor="director-to-date" className="block text-slate-600 font-medium mb-1">
                Đến ngày
              </label>
              <input
                id="director-to-date"
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-slate-800"
              />
            </div>
          </div>
        )}
      </div>

      {errorMsg && (
        <div role="alert" className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm">
          {errorMsg}
        </div>
      )}

      {/* 2. Khối "Cần xử lý" (tại thời điểm xem — bấm vào số để mở đúng danh sách) */}
      <section aria-labelledby="section-action-needed" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-action-needed" className="text-sm font-bold text-slate-900">
            Cần xử lý ngay (tại thời điểm xem)
          </h2>
          <span className="text-xs text-slate-500">
            Bấm vào từng ô số để mở danh sách hồ sơ chi tiết bên dưới
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            data-testid="card-pending-receive"
            onClick={() => {
              setBucketSalesFilterId(null);
              setActiveBucket((prev) => (prev === 'pendingReceive' && !bucketSalesFilterId ? null : 'pendingReceive'));
            }}
            className={`text-left p-4 rounded-xl border transition ${
              activeBucket === 'pendingReceive'
                ? 'border-amber-400 bg-amber-50/70 ring-1 ring-amber-300'
                : 'border-slate-200/80 bg-white hover:border-amber-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">Lead chờ tiếp nhận</span>
              <Clock className="w-4 h-4 text-amber-600" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span
                className={`text-2xl font-bold tabular-nums ${
                  (data?.actionNeeded.pendingReceive.count || 0) > 0
                    ? 'text-amber-700'
                    : 'text-slate-900'
                }`}
              >
                {data ? data.actionNeeded.pendingReceive.count : '—'}
              </span>
              <span className="text-xs font-medium text-[#1E3A8A] inline-flex items-center gap-0.5">
                Xem danh sách <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>

          <button
            type="button"
            data-testid="card-overdue-followup"
            onClick={() => {
              setBucketSalesFilterId(null);
              setActiveBucket((prev) => (prev === 'overdueFollowUp' && !bucketSalesFilterId ? null : 'overdueFollowUp'));
            }}
            className={`text-left p-4 rounded-xl border transition ${
              activeBucket === 'overdueFollowUp'
                ? 'border-rose-400 bg-rose-50/70 ring-1 ring-rose-300'
                : 'border-slate-200/80 bg-white hover:border-rose-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">Việc theo dõi quá hạn</span>
              <AlertCircle className="w-4 h-4 text-rose-600" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span
                className={`text-2xl font-bold tabular-nums ${
                  (data?.actionNeeded.overdueFollowUp.count || 0) > 0
                    ? 'text-rose-700'
                    : 'text-slate-900'
                }`}
              >
                {data ? data.actionNeeded.overdueFollowUp.count : '—'}
              </span>
              <span className="text-xs font-medium text-[#1E3A8A] inline-flex items-center gap-0.5">
                Xem danh sách <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>

          <button
            type="button"
            data-testid="card-quote-overdue-7d"
            onClick={() => {
              setBucketSalesFilterId(null);
              setActiveBucket((prev) => (prev === 'quoteOverdue7d' && !bucketSalesFilterId ? null : 'quoteOverdue7d'));
            }}
            className={`text-left p-4 rounded-xl border transition ${
              activeBucket === 'quoteOverdue7d'
                ? 'border-rose-400 bg-rose-50/70 ring-1 ring-rose-300'
                : 'border-slate-200/80 bg-white hover:border-rose-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600">
                Báo giá quá 7 ngày chưa phản hồi
              </span>
              <FileWarning className="w-4 h-4 text-rose-600" />
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span
                className={`text-2xl font-bold tabular-nums ${
                  (data?.actionNeeded.quoteOverdue7d.count || 0) > 0
                    ? 'text-rose-700'
                    : 'text-slate-900'
                }`}
              >
                {data ? data.actionNeeded.quoteOverdue7d.count : '—'}
              </span>
              <span className="text-xs font-medium text-[#1E3A8A] inline-flex items-center gap-0.5">
                Xem danh sách <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </button>
        </div>

        {/* Danh sách chi tiết khớp với ô số vừa bấm */}
        {activeBucketMeta && (
          <div
            data-testid="action-needed-detail-list"
            className="rounded-xl border border-slate-200/90 bg-white overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {activeBucketMeta.title} ({activeBucketMeta.items.length} hồ sơ)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveBucket(null);
                  setBucketSalesFilterId(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/50"
                aria-label="Đóng danh sách chi tiết"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeBucketMeta.items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Không có hồ sơ nào trong nhóm này tại thời điểm xem.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {activeBucketMeta.items.map((item) => (
                  <li
                    key={item.leadId}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900">
                          {item.projectName || item.customerLabel}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {item.leadCode}
                        </span>
                        <span className="text-xs text-slate-500">· {item.pipelineStatusLabel}</span>
                      </div>
                      <p className="text-xs text-rose-700 font-medium">
                        {item.reasonLabel}{' '}
                        <span className="text-slate-500 font-normal">
                          · Phụ trách: <strong className="text-slate-800">{item.assignedSalesName}</strong>
                        </span>
                      </p>
                    </div>
                    <Link
                      href={`/leads/preview?leadId=${item.leadId}`}
                      className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#1E3A8A] inline-flex items-center gap-1 shrink-0 self-start sm:self-center"
                    >
                      <span>Mở hồ sơ</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* 3. Khối "Theo nhân viên": 1 dòng / 1 Sales */}
      <section aria-labelledby="section-by-sales" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="section-by-sales" className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-[#1E3A8A]" />
            <span>Theo nhân viên kinh doanh</span>
          </h2>
          <span className="text-xs text-slate-500">
            Bấm vào tên Sales để xem hồ sơ đang phụ trách &amp; hoạt động gần đây
          </span>
        </div>

        <ActiveColumnFiltersBar
          filters={salesColFilter.filters}
          labels={{
            salesName: 'Nhân viên',
            assignedInPeriod: 'Lead được giao',
            receivedInPeriod: 'Đã tiếp nhận',
            quotesSentInPeriod: 'Báo giá đã gửi',
            currentOverdueCount: 'Việc quá hạn',
            lastActivity: 'Hoạt động gần nhất',
          }}
          onClearOne={(k) => salesColFilter.setColumnFilter(k, null)}
          onClearAll={salesColFilter.clearAllFilters}
        />

        <div className="rounded-xl border border-slate-200/80 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <tr>
                  <th scope="col" className="py-2.5 px-4 min-w-[180px]">
                    <ColumnFilterHeader
                      colKey="salesName"
                      label="Nhân viên kinh doanh"
                      filters={salesColFilter.filters}
                      options={salesColFilter.getUniqueOptions('salesName')}
                      onChangeFilter={salesColFilter.setColumnFilter}
                    />
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-right whitespace-nowrap">
                    <ColumnFilterHeader
                      colKey="assignedInPeriod"
                      label="Lead được giao (trong kỳ)"
                      align="right"
                      filters={salesColFilter.filters}
                      options={salesColFilter.getUniqueOptions('assignedInPeriod')}
                      onChangeFilter={salesColFilter.setColumnFilter}
                    />
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-right whitespace-nowrap">
                    <ColumnFilterHeader
                      colKey="receivedInPeriod"
                      label="Đã tiếp nhận (trong kỳ)"
                      align="right"
                      filters={salesColFilter.filters}
                      options={salesColFilter.getUniqueOptions('receivedInPeriod')}
                      onChangeFilter={salesColFilter.setColumnFilter}
                    />
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-right whitespace-nowrap">
                    <ColumnFilterHeader
                      colKey="quotesSentInPeriod"
                      label="Báo giá đã gửi (trong kỳ)"
                      align="right"
                      filters={salesColFilter.filters}
                      options={salesColFilter.getUniqueOptions('quotesSentInPeriod')}
                      onChangeFilter={salesColFilter.setColumnFilter}
                    />
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-right whitespace-nowrap">
                    <ColumnFilterHeader
                      colKey="currentOverdueCount"
                      label="Việc quá hạn (hiện tại)"
                      align="right"
                      filters={salesColFilter.filters}
                      options={salesColFilter.getUniqueOptions('currentOverdueCount')}
                      onChangeFilter={salesColFilter.setColumnFilter}
                    />
                  </th>
                  <th scope="col" className="py-2.5 px-4 min-w-[230px]">
                    <ColumnFilterHeader
                      colKey="lastActivity"
                      label="Hoạt động nghiệp vụ gần nhất"
                      filters={salesColFilter.filters}
                      options={salesColFilter.getUniqueOptions('lastActivity')}
                      onChangeFilter={salesColFilter.setColumnFilter}
                    />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                {salesColFilter.filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-4 text-center text-xs text-slate-500">
                      Không có dữ liệu nhân viên trong phạm vi lọc.
                    </td>
                  </tr>
                ) : (
                  salesColFilter.filteredRows.map((row) => {
                    const isSelected = selectedSalesId === row.salesId;
                    return (
                      <tr
                        key={row.salesId}
                        className={`transition-colors ${
                          isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <th scope="row" className="py-3.5 px-4 text-left font-normal">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedSalesId((prev) => (prev === row.salesId ? null : row.salesId))
                            }
                            className="text-left group"
                          >
                            <span className="font-semibold text-[#1E3A8A] group-hover:underline">
                              {row.salesName}
                            </span>
                            <span className="block text-[11px] text-slate-500">
                              Đang mở {row.openLeadCount} hồ sơ
                            </span>
                          </button>
                        </th>

                        <td className="py-3.5 px-3 text-right font-semibold tabular-nums text-slate-900">
                          {row.assignedInPeriod}
                        </td>

                        <td className="py-3.5 px-3 text-right font-semibold tabular-nums text-slate-900">
                          {row.receivedInPeriod}
                        </td>

                        <td className="py-3.5 px-3 text-right font-semibold tabular-nums text-slate-900">
                          {row.quotesSentInPeriod}
                        </td>

                        <td className="py-3.5 px-3 text-right tabular-nums">
                          {row.currentOverdueCount > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveBucket('overdueFollowUp');
                                setBucketSalesFilterId(row.salesId);
                                setSelectedSalesId(row.salesId);
                              }}
                              className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 font-bold text-xs hover:bg-rose-100 transition"
                              title="Bấm để đối chiếu danh sách quá hạn của nhân viên này"
                            >
                              {row.currentOverdueCount}
                            </button>
                          ) : (
                            <span className="text-slate-400 font-medium">0</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-xs">
                          {row.lastBusinessActivityAt ? (
                            <div>
                              <span className="font-medium text-slate-900 block">
                                {row.lastBusinessActivityLabel}
                              </span>
                              <span className="text-[11px] text-slate-500 font-mono">
                                {new Date(row.lastBusinessActivityAt).toLocaleString('vi-VN', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  day: '2-digit',
                                  month: '2-digit',
                                  year: 'numeric',
                                })}
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-500 italic">
                              Chưa ghi nhận hoạt động trong CRM
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 4. Chi tiết khi bấm tên Sales */}
      {selectedSalesDetail && (
        <section
          data-testid="sales-detail-panel"
          className="rounded-xl border border-slate-200/90 bg-white overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Hồ sơ &amp; Hoạt động CRM — {selectedSalesDetail.salesName}
              </h3>
              <p className="text-xs text-slate-500">
                Đang phụ trách {selectedSalesDetail.relatedLeads.length} Lead mở ·{' '}
                {selectedSalesDetail.currentOverdueCount} việc quá hạn
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedSalesId(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              aria-label="Đóng chi tiết nhân viên"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
            {/* Cột trái: Các hồ sơ liên quan & việc tiếp theo */}
            <div className="p-4 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Hồ sơ đang phụ trách &amp; việc tiếp theo
              </h4>
              {selectedSalesDetail.relatedLeads.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">Không có hồ sơ mở nào được giao.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {selectedSalesDetail.relatedLeads.map((item) => (
                    <li key={item.leadId} className="py-2.5 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/leads/preview?leadId=${item.leadId}`}
                          className="text-xs font-semibold text-[#1E3A8A] hover:underline"
                        >
                          {item.projectName || item.customerLabel} ({item.leadCode})
                        </Link>
                        <span className="text-[11px] text-slate-500 shrink-0">
                          {item.pipelineStatusLabel}
                        </span>
                      </div>
                      <p
                        className={`text-xs ${
                          item.isOverdueFollowUp || item.isQuoteOverdue7d
                            ? 'text-rose-700 font-medium'
                            : 'text-slate-600'
                        }`}
                      >
                        Việc tiếp theo: {item.reasonLabel}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Cột phải: Hoạt động đã ghi nhận */}
            <div className="p-4 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Hoạt động đã ghi nhận trong CRM
              </h4>
              {selectedSalesDetail.recentActivities.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-3">
                  Chưa ghi nhận hoạt động trong CRM
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {selectedSalesDetail.recentActivities.map((act) => (
                    <li key={act.id} className="py-2.5 space-y-0.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {act.actionLabel} · {act.leadCode}
                        </span>
                        <time className="text-[11px] font-mono text-slate-400">
                          {new Date(act.createdAt).toLocaleString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                            day: '2-digit',
                            month: '2-digit',
                          })}
                        </time>
                      </div>
                      <p className="text-slate-600 truncate">{act.customerLabel}</p>
                      {act.note && <p className="text-slate-500 text-[11px]">{act.note}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 5. Minh bạch nguồn sự kiện, cách đếm & Phần đề xuất */}
      <details className="rounded-xl border border-slate-200/80 bg-white">
        <summary className="px-4 py-3 cursor-pointer text-xs font-semibold text-slate-700 hover:text-slate-900 flex items-center justify-between select-none">
          <span className="inline-flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-[#1E3A8A]" />
            <span>Nguồn sự kiện, mốc thời gian &amp; Định nghĩa chỉ số (đối chiếu BA)</span>
          </span>
          <span className="text-[11px] text-slate-400 font-normal">Bấm để mở rộng</span>
        </summary>
        <div className="p-4 pt-2 border-t border-slate-100 space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="border-b border-slate-200 text-slate-600 font-semibold">
                <tr>
                  <th className="py-2 pr-3">Chỉ số</th>
                  <th className="py-2 px-3">Sự kiện nguồn V2</th>
                  <th className="py-2 px-3">Mốc thời gian</th>
                  <th className="py-2 px-3">Cách đếm</th>
                  <th className="py-2 pl-3">Quyền xem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {(data?.metricDefinitions || []).map((m) => (
                  <tr key={m.key}>
                    <td className="py-2 pr-3 font-semibold text-slate-900">{m.label}</td>
                    <td className="py-2 px-3 font-mono text-[11px] text-slate-600">
                      {m.sourceEvent}
                    </td>
                    <td className="py-2 px-3">{m.timeBasis}</td>
                    <td className="py-2 px-3">{m.countingRule}</td>
                    <td className="py-2 pl-3">{m.visibility}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs text-slate-700 space-y-1">
            <strong className="text-slate-900 block">
              Phần đề xuất (dữ liệu hiện V2 chưa lưu cột riêng):
            </strong>
            <p>
              Hiện tại V2 chưa có trường ngày hẹn theo dõi riêng (<code className="font-mono">nextFollowUpAt</code>) và nhật ký cuộc gọi điện thoại/Zalo ngoài CRM. Chỉ số &ldquo;Việc theo dõi quá hạn&rdquo; hiện tính theo ngưỡng mặc định của V2 (chưa tiếp nhận &gt; 24h hoặc mở &gt; 7 ngày chưa đổi bước). Khi BA chốt bổ sung cột <code className="font-mono">nextFollowUpAt</code>, mục này sẽ đối chiếu đúng từng ngày hẹn của Sales.
            </p>
          </div>
        </div>
      </details>
    </div>
  );
}
