'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Calendar,
  Clock,
  Filter,
  Search,
  Users,
} from 'lucide-react';
import { formatCompactLeadCode } from './leads-helpers';
import {
  ACTION_BADGE_MAP,
  ACTION_GROUP_OPTIONS,
  buildCleanedChatStream,
  formatVnDateTime,
  getTodayVnYmd,
  type ActionGroupKey,
  type CleanedChatMessage,
  type SalesActivityPayload,
} from './sales-activity-helpers';

interface SalesDailyWorkLogSectionProps {
  data: SalesActivityPayload | null;
  salesId: string;
  onChangeSalesId: (nextSalesId: string) => void;
  dailyDate: string;
  onChangeDailyDate: (nextYmd: string) => void;
  actionGroup: ActionGroupKey;
  onChangeActionGroup: (nextGroup: ActionGroupKey) => void;
  searchInput: string;
  onChangeSearchInput: (nextVal: string) => void;
  onOpenLeadDetail: (leadId: number) => void;
}

export function SalesDailyWorkLogSection({
  data,
  salesId,
  onChangeSalesId,
  dailyDate,
  onChangeDailyDate,
  actionGroup,
  onChangeActionGroup,
  searchInput,
  onChangeSearchInput,
  onOpenLeadDetail,
}: SalesDailyWorkLogSectionProps) {
  const [logMode, setLogMode] = useState<'daily' | 'by_lead'>('daily');
  const [includeSystemLogs, setIncludeSystemLogs] = useState(false);

  const todayVn = useMemo(() => getTodayVnYmd(), []);
  const yesterdayVn = useMemo(() => {
    const dt = new Date(Date.now() - 86_400_000);
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dt);
  }, []);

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
      if (existing) existing.items.push(item);
      else {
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

  const daily = data?.dailyWorkLog;
  const restrictToSelf = Boolean(data?.scope.restrictToSelf);
  const teamBreakdown = daily?.teamDailyBreakdown || [];

  return (
    <section
      data-testid="sales-daily-worklog-section"
      aria-label="Nhật ký công việc trong ngày và theo hồ sơ Lead"
      className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden"
    >
      <div className="p-4 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl bg-slate-100/90 p-1 text-xs self-start">
          <button
            type="button"
            data-testid="log-mode-daily-btn"
            onClick={() => setLogMode('daily')}
            className={`px-3.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
              logMode === 'daily'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Nhật ký theo ngày ({daily?.summary.totalCount ?? 0})</span>
          </button>
          <button
            type="button"
            data-testid="log-mode-by-lead-btn"
            onClick={() => setLogMode('by_lead')}
            className={`px-3.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 transition ${
              logMode === 'by_lead'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Nhật ký theo hồ sơ Lead ({leadActivitiesGrouped.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!restrictToSelf && (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
              <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                aria-label="Chọn nhân sự kiểm tra nhật ký"
                data-testid="daily-sales-select"
                value={salesId}
                onChange={(e) => onChangeSalesId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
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

          {logMode === 'daily' ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeDailyDate(todayVn)}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition ${
                  dailyDate === todayVn
                    ? 'bg-[#0F275C] text-white border-[#0F275C]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => onChangeDailyDate(yesterdayVn)}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition ${
                  dailyDate === yesterdayVn
                    ? 'bg-[#0F275C] text-white border-[#0F275C]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                Hôm qua
              </button>
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1 text-xs">
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                <input
                  type="date"
                  aria-label="Chọn ngày xem nhật ký"
                  data-testid="daily-date-input"
                  value={dailyDate}
                  onChange={(e) => e.target.value && onChangeDailyDate(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                />
              </label>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => onChangeSearchInput(e.target.value)}
                  placeholder="Tìm Lead, khách hàng..."
                  className="w-48 rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:border-[#1E3A8A] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-1.5">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  aria-label="Lọc theo 5 nhóm ý nghĩa kinh doanh"
                  data-testid="action-group-select"
                  value={actionGroup}
                  onChange={(e) => onChangeActionGroup(e.target.value as ActionGroupKey)}
                  className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
                >
                  {ACTION_GROUP_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      </div>

      {logMode === 'daily' ? (
        <div className="p-4 space-y-4">
          {/* Thanh tóm tắt đầu dòng khớp 100% số dòng hoạt động trong ngày */}
          <div
            data-testid="daily-summary-bar"
            className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs"
          >
            <span className="font-bold text-slate-800 mr-1">
              Tổng hợp ngày {dailyDate} ({daily?.summary.totalCount ?? 0} lượt):
            </span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-semibold tabular-nums">
              Tiếp nhận ({daily?.summary.receivedCount ?? 0})
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-200/75 text-slate-800 font-semibold tabular-nums">
              Ghi chú tương tác ({daily?.summary.noteCount ?? 0})
            </span>
            <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 font-semibold tabular-nums">
              Cập nhật/Gửi báo giá ({daily?.summary.quoteCount ?? 0})
            </span>
            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#1E3A8A] font-semibold tabular-nums">
              Đổi trạng thái ({daily?.summary.statusChangeCount ?? 0})
            </span>
            <span className="px-2 py-0.5 rounded-full bg-violet-50 text-violet-800 font-semibold tabular-nums">
              Chuyển giao ({daily?.summary.handoverCount ?? 0})
            </span>
          </div>

          {/* Bảng kiểm tra hoạt động trong ngày theo từng NVKD dành cho Giám đốc / Trưởng phòng */}
          {!restrictToSelf && teamBreakdown.length > 0 && (
            <div className="rounded-xl border border-slate-200/80 overflow-hidden">
              <div className="px-3.5 py-2 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between gap-2 text-xs">
                <strong className="text-slate-800">
                  Bảng kiểm tra hoạt động từng nhân sự Sales ngày {dailyDate} (Giám đốc / Trưởng phòng)
                </strong>
                <span className="text-[11px] text-slate-500">
                  Bấm tên nhân sự để soi dòng thời gian chi tiết của người đó
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[10px] uppercase text-slate-500 bg-slate-50 border-b border-slate-100">
                    <tr>
                      <th className="py-2 pl-3.5 pr-2">Nhân sự Sales</th>
                      <th className="py-2 px-2 text-right">Tổng thao tác</th>
                      <th className="py-2 px-2 text-right">Tiếp nhận</th>
                      <th className="py-2 px-2 text-right">Ghi chú</th>
                      <th className="py-2 px-2 text-right">Báo giá</th>
                      <th className="py-2 px-2 text-right">Đổi trạng thái</th>
                      <th className="py-2 pl-2 pr-3.5">Thao tác gần nhất trong ngày</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {teamBreakdown.map((row) => {
                      const activeRow = salesId === String(row.salesId);
                      return (
                        <tr
                          key={`day-brk-${row.salesId}`}
                          onClick={() =>
                            onChangeSalesId(activeRow ? 'all' : String(row.salesId))
                          }
                          className={`cursor-pointer transition ${
                            activeRow ? 'bg-blue-50/75' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="py-2 pl-3.5 pr-2 font-bold text-slate-900 whitespace-nowrap">
                            {row.salesName}
                          </td>
                          <td className="py-2 px-2 text-right font-extrabold tabular-nums">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] ${
                                row.totalActions > 0
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {row.totalActions}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums text-slate-700">
                            {row.receivedCount}
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums text-slate-700">
                            {row.noteCount}
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums text-indigo-700 font-semibold">
                            {row.quoteCount}
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums text-slate-700">
                            {row.statusChangeCount}
                          </td>
                          <td className="py-2 pl-2 pr-3.5 text-slate-600 truncate max-w-[260px]">
                            {row.lastActionLabel || (
                              <span className="text-slate-400 italic">Chưa ghi nhận thao tác</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Dòng thời gian theo giờ */}
          {!daily || daily.timeline.length === 0 ? (
            <div
              data-testid="daily-empty-state"
              className="py-10 text-center text-xs text-slate-400 rounded-xl border border-dashed border-slate-200 bg-slate-50/50"
            >
              Chưa có hoạt động Sales nào được ghi nhận trong ngày {dailyDate}.
            </div>
          ) : (
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1 [scrollbar-width:thin]">
              {daily.timeline.map((item) => (
                <div
                  key={`tl-${item.id}`}
                  data-testid={`daily-timeline-row-${item.id}`}
                  className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 text-xs"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md tabular-nums shrink-0">
                      {item.timeVn}
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                            ACTION_BADGE_MAP[item.actionType] ||
                            'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {item.actionLabel}
                        </span>
                        <strong className="text-slate-900">{item.actorName}</strong>
                        <span className="text-slate-400">trên</span>
                        <button
                          type="button"
                          onClick={() => onOpenLeadDetail(item.leadId)}
                          className="font-mono font-bold text-[#1E3A8A] hover:underline inline-flex items-center gap-0.5"
                        >
                          <span>{formatCompactLeadCode(item.leadCode)}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        <span className="font-medium text-slate-700 truncate max-w-[220px]">
                          {item.customerLabel}
                        </span>
                      </div>
                      {item.changes.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {item.changes.map((chg, idx) => (
                            <span
                              key={`${item.id}-${chg.fieldKey}-${idx}`}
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
                      )}
                      {(item.transferReason || item.note) && (
                        <p className="text-xs text-slate-600 break-words">
                          {item.transferReason ? `Lý do: ${item.transferReason}` : item.note}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-slate-50/50">
          <div className="px-4 py-2.5 border-b border-slate-200/70 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-600">
              Nhật ký thao tác người thật <strong>theo từng hồ sơ Lead</strong> (lọc theo 5 nhóm ý nghĩa kinh doanh).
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

          <div className="p-4 max-h-[520px] overflow-y-auto space-y-3 [scrollbar-width:thin]">
            {!data || leadActivitiesGrouped.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 bg-white rounded-2xl border border-dashed border-slate-200">
                Chưa có thao tác Sales/Quản lý phù hợp bộ lọc hiện tại.
              </div>
            ) : (
              leadActivitiesGrouped.map((grp) => (
                <div
                  key={grp.leadId}
                  className="rounded-xl bg-white border border-slate-200/90 overflow-hidden shadow-2xs"
                >
                  <div className="px-3.5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenLeadDetail(grp.leadId)}
                        className="font-mono font-bold text-[#1E3A8A] hover:underline inline-flex items-center gap-1"
                      >
                        <span>{formatCompactLeadCode(grp.leadCode)}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <strong className="text-slate-900 truncate max-w-[260px]">
                        {grp.customerLabel}
                      </strong>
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
  );
}
