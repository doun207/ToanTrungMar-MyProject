'use client';

import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Ban,
  Calendar,
  Layers,
  Pencil,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import {
  PIPELINE_STATUSES,
  PIPELINE_STATUS_LABELS,
  REASSIGN_REASONS,
  SPAM_REASONS,
  type LeadActivityDto,
  type LeadItemDto,
  type PipelineStatus,
  type SalesAssigneeOptionDto,
} from '@toantrung/contracts';
import {
  STATUS_BADGE_STYLES,
  getB2bFollowUpHorizon,
  type FraudEvaluationResult,
} from './leads-helpers';

const PIPELINE_ACTION_LABELS: Record<string, string> = {
  create_lead: 'Tiếp nhận Lead mới',
  confirm_receive: 'Xác nhận tiếp nhận',
  status_change: 'Cập nhật trạng thái',
  reopen_lead: 'Mở lại hồ sơ',
  reassign_sales: 'Chuyển phụ trách',
  auto_reassign: 'Tự động chuyển phụ trách',
  update_info: 'Cập nhật thông tin',
  add_note: 'Ghi chú phối hợp',
  upload_attachment: 'Tải tệp đính kèm',
  quote_version: 'Gửi báo giá',
  design_completed: 'Hoàn thành thiết kế',
  mark_spam: 'Đánh dấu Spam',
  review_spam: 'Duyệt cờ Spam',
  restore_spam: 'Khôi phục Lead',
  price_check_alert: 'Cảnh báo nghi dò giá',
};

function computeNextActionSummary(lead: LeadItemDto): {
  actionText: string;
  dueText: string;
  isUrgent: boolean;
} {
  if (lead.spamStatus === 'CONFIRMED') {
    return {
      actionText: 'Đã loại trừ khỏi nguồn hợp lệ (Spam)',
      dueText: 'Không cần xử lý tiếp',
      isUrgent: false,
    };
  }
  if (lead.pipelineStatus === 'won') {
    return {
      actionText: 'Đã chốt hợp đồng',
      dueText: 'Hoàn tất chuyển tiếp triển khai',
      isUrgent: false,
    };
  }
  if (lead.pipelineStatus === 'lost') {
    return {
      actionText: 'Hồ sơ đã thất bại',
      dueText: lead.lostReason ? `Lý do: ${lead.lostReason}` : 'Đã đóng hồ sơ',
      isUrgent: false,
    };
  }
  if (!lead.receivedConfirmedAt) {
    return {
      actionText: 'Xác nhận tiếp nhận hồ sơ Lead',
      dueText: 'Ưu tiên xử lý ngay sau khi tiếp nhận',
      isUrgent: true,
    };
  }
  if (lead.pipelineStatus === 'quote_sent' && !lead.quoteRespondedAt && lead.quoteSentAt) {
    const sentAt = new Date(lead.quoteSentAt);
    const dueAt = new Date(sentAt.getTime() + 7 * 24 * 60 * 60 * 1000);
    const dueDateStr = dueAt.toLocaleDateString('vi-VN');
    if (lead.isQuoteOverdue7Days || Date.now() >= dueAt.getTime()) {
      return {
        actionText: 'Theo dõi phản hồi báo giá với khách hàng',
        dueText: `Đã quá hạn 7 ngày (mốc ${dueDateStr})`,
        isUrgent: true,
      };
    }
    return {
      actionText: 'Theo dõi phản hồi báo giá đã gửi',
      dueText: `Hạn kiểm tra: ${dueDateStr}`,
      isUrgent: false,
    };
  }
  const horizon = getB2bFollowUpHorizon(lead);
  if (horizon.key !== 'none') {
    return {
      actionText: 'Theo dõi khách hàng theo lịch hẹn',
      dueText: horizon.shortLabel,
      isUrgent: lead.slaStatus === 'WARN_STALE' || lead.slaStatus === 'ESCALATED',
    };
  }
  return {
    actionText:
      lead.pipelineStatus === 'new_lead'
        ? 'Liên hệ khảo sát nhu cầu & lên phương án'
        : 'Hoàn thiện phương án / gửi báo giá cho khách',
    dueText: 'Chưa đặt hạn riêng trong CRM',
    isUrgent: false,
  };
}

function formatActivityActor(act: LeadActivityDto): string {
  const raw = (act.actorName || '').trim();
  if (!raw) return 'Hệ thống';
  if (/^user:\d+$/i.test(raw)) return 'Nhân sự CRM';
  if (/^gmail_sync:/i.test(raw)) return 'Đồng bộ Gmail';
  if (/^website_webhook:/i.test(raw)) return 'Form Website';
  if (/^google_lead_form:/i.test(raw)) return 'Google Lead Form';
  return raw;
}

export interface LeadDetailPipelineTabProps {
  selectedLead: LeadItemDto;
  selectedFraud: FraudEvaluationResult;
  canEditSelectedLead: boolean;
  canReassign: boolean;
  previewMode?: boolean;
  onConfirmReceive?: (lead: LeadItemDto) => void | Promise<void>;
  submitting: boolean;
  targetStatus: PipelineStatus;
  setTargetStatus: React.Dispatch<React.SetStateAction<PipelineStatus>>;
  statusReason: string;
  setStatusReason: React.Dispatch<React.SetStateAction<string>>;
  statusNote: string;
  setStatusNote: React.Dispatch<React.SetStateAction<string>>;
  markQuoteResponded: boolean;
  setMarkQuoteResponded: React.Dispatch<React.SetStateAction<boolean>>;
  bypassPriceCheckConfirmed: boolean;
  setBypassPriceCheckConfirmed: React.Dispatch<React.SetStateAction<boolean>>;
  priceCheckReason: string;
  setPriceCheckReason: React.Dispatch<React.SetStateAction<string>>;
  spamReason: string;
  setSpamReason: React.Dispatch<React.SetStateAction<string>>;
  reassignCategory: (typeof REASSIGN_REASONS)[number];
  setReassignCategory: React.Dispatch<React.SetStateAction<(typeof REASSIGN_REASONS)[number]>>;
  reassignTargetId: number | '';
  setReassignTargetId: React.Dispatch<React.SetStateAction<number | ''>>;
  reassignDetail: string;
  setReassignDetail: React.Dispatch<React.SetStateAction<string>>;
  filteredSalesForReassign: SalesAssigneeOptionDto[];
  onTransitionPipeline: (e: React.FormEvent) => void | Promise<void>;
  onAddQuickStageNote?: (noteText: string) => void | Promise<void>;
  onCreatePriceAlert: (e: React.FormEvent) => void | Promise<void>;
  onMarkSpam: (e: React.FormEvent) => void | Promise<void>;
  onReviewSpam: (decision: 'confirm_spam' | 'restore_lead') => void | Promise<void>;
  onReassignSales: (e: React.FormEvent) => void | Promise<void>;
}

export function LeadDetailPipelineTab({
  selectedLead,
  selectedFraud,
  canEditSelectedLead,
  canReassign,
  previewMode = false,
  onConfirmReceive,
  submitting,
  targetStatus,
  setTargetStatus,
  statusReason,
  setStatusReason,
  statusNote,
  setStatusNote,
  markQuoteResponded,
  setMarkQuoteResponded,
  bypassPriceCheckConfirmed,
  setBypassPriceCheckConfirmed,
  priceCheckReason,
  setPriceCheckReason,
  spamReason,
  setSpamReason,
  reassignTargetId,
  setReassignTargetId,
  reassignDetail,
  setReassignDetail,
  filteredSalesForReassign,
  onTransitionPipeline,
  onCreatePriceAlert,
  onMarkSpam,
  onReviewSpam,
  onReassignSales,
}: LeadDetailPipelineTabProps) {
  const stageNoteLog = React.useMemo(() => {
    return (selectedLead.activities || [])
      .filter((act) => {
        if (
          act.actionType !== 'add_note' &&
          act.actionType !== 'status_change' &&
          act.actionType !== 'reopen_lead'
        ) {
          return false;
        }
        const txt = (act.noteContent || '').trim();
        if (!txt) return false;
        if (/^\[Đồng bộ tự động từ Gmail:/i.test(txt)) return false;
        if (/^Tiếp nhận Lead từ/i.test(txt)) return false;
        return true;
      })
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [selectedLead.activities]);

  const activeStageNotes = React.useMemo(() => {
    return stageNoteLog.filter((act) => {
      const stageKey = (act.toStatus || act.fromStatus || selectedLead.pipelineStatus) as PipelineStatus;
      return stageKey === targetStatus;
    });
  }, [stageNoteLog, targetStatus, selectedLead.pipelineStatus]);

  if (previewMode) {
    const nextAction = computeNextActionSummary(selectedLead);
    const sortedActivities = (selectedLead.activities || [])
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return (
      <div className="space-y-5 text-xs sm:text-sm">
        {/* Khối đầu tab: Trả lời ngay 3 câu hỏi — hành động đặt cạnh thông tin nó cập nhật */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 items-start">
          {/* Câu 1: Hồ sơ đang ở bước nào? + Hành động cập nhật trạng thái */}
          <div className="p-4 rounded-xl border border-slate-200/90 bg-white space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500 block">
                  1. Hồ sơ đang ở bước nào
                </span>
                <span
                  className={`mt-1 inline-block px-2.5 py-0.5 rounded-full border text-xs font-semibold ${
                    STATUS_BADGE_STYLES[selectedLead.pipelineStatus]
                  }`}
                >
                  {PIPELINE_STATUS_LABELS[selectedLead.pipelineStatus]}
                </span>
              </div>
              <span className="text-[11px] text-slate-400">v{selectedLead.version}</span>
            </div>

            {canEditSelectedLead && (
              <form
                onSubmit={(e) => void onTransitionPipeline(e)}
                className="space-y-2.5 pt-2.5 border-t border-slate-100"
              >
                <label
                  htmlFor="pipeline-preview-status-select"
                  className="block text-[12px] font-medium text-slate-700"
                >
                  Cập nhật bước xử lý
                </label>
                <select
                  id="pipeline-preview-status-select"
                  value={targetStatus}
                  disabled={submitting}
                  onChange={(e) => setTargetStatus(e.target.value as PipelineStatus)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                >
                  {PIPELINE_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {PIPELINE_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>

                {targetStatus === 'quote_sent' && (
                  <div className="space-y-1.5">
                    <label className="inline-flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={markQuoteResponded}
                        onChange={(e) => setMarkQuoteResponded(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>Khách đã phản hồi báo giá</span>
                    </label>

                    {selectedLead.isPriceCheckSuspect && (
                      <label className="inline-flex items-start gap-2 text-[11px] font-medium text-orange-900 bg-orange-50 p-2 rounded-lg border border-orange-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={bypassPriceCheckConfirmed}
                          onChange={(e) => setBypassPriceCheckConfirmed(e.target.checked)}
                          className="mt-0.5"
                        />
                        <span>Đã thẩm tra công trình trước khi gửi giá</span>
                      </label>
                    )}
                  </div>
                )}

                {(() => {
                  const isReopeningClosed =
                    (selectedLead.pipelineStatus === 'won' ||
                      selectedLead.pipelineStatus === 'lost') &&
                    targetStatus !== selectedLead.pipelineStatus;
                  const requiresPipelineReason = targetStatus === 'lost' || isReopeningClosed;
                  return requiresPipelineReason ? (
                    <input
                      type="text"
                      required
                      value={statusReason}
                      onChange={(e) => setStatusReason(e.target.value)}
                      placeholder={
                        targetStatus === 'lost'
                          ? 'Nhập lý do thất bại *'
                          : 'Nhập lý do mở lại hồ sơ *'
                      }
                      className={`w-full h-9 px-2.5 rounded-lg border bg-white text-xs text-slate-800 focus:outline-none ${
                        targetStatus === 'lost'
                          ? 'border-rose-300 focus:border-rose-600'
                          : 'border-amber-300 focus:border-amber-600'
                      }`}
                    />
                  ) : (
                    <input
                      type="text"
                      required
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="Nhập ghi chú..."
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  );
                })()}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-9 px-3 rounded-lg bg-[#1E3A8A] hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Đang lưu...' : 'Lưu bước xử lý'}</span>
                </button>
              </form>
            )}
          </div>

          {/* Câu 2: Ai phụ trách? + Tiếp nhận / Chuyển giao ngay bên cạnh */}
          <div className="p-4 rounded-xl border border-slate-200/90 bg-white space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500 block">
                  2. Ai phụ trách
                </span>
                <strong className="mt-1 block text-sm font-bold text-slate-900 truncate">
                  {selectedLead.assignedSalesName || 'Chưa phân công'}
                </strong>
                <span
                  className={`mt-0.5 block text-[11px] font-medium ${
                    selectedLead.receivedConfirmedAt ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {selectedLead.receivedConfirmedAt
                    ? `Đã tiếp nhận (${new Date(selectedLead.receivedConfirmedAt).toLocaleDateString('vi-VN')})`
                    : 'Chờ xác nhận tiếp nhận'}
                </span>
              </div>

              {canEditSelectedLead && !selectedLead.receivedConfirmedAt && onConfirmReceive && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void onConfirmReceive(selectedLead)}
                  className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0 transition"
                >
                  Tiếp nhận ngay
                </button>
              )}
            </div>

            {canReassign && (
              <form
                onSubmit={(e) => void onReassignSales(e)}
                className="space-y-2 pt-2.5 border-t border-slate-100"
              >
                <label
                  htmlFor="pipeline-preview-reassign-select"
                  className="block text-[12px] font-medium text-slate-700"
                >
                  Chuyển người phụ trách
                </label>
                <select
                  id="pipeline-preview-reassign-select"
                  required
                  value={reassignTargetId}
                  onChange={(e) =>
                    setReassignTargetId(e.target.value ? Number(e.target.value) : '')
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                >
                  <option value="">Chọn NVKD nhận...</option>
                  {filteredSalesForReassign.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.activeLeadCount} Lead)
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={reassignDetail}
                  onChange={(e) => setReassignDetail(e.target.value)}
                  placeholder="Lý do chuyển phụ trách *"
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                />
                <button
                  type="submit"
                  disabled={submitting || !reassignTargetId || !reassignDetail.trim()}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 transition"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Chuyển phụ trách</span>
                </button>
              </form>
            )}
          </div>

          {/* Câu 3: Việc gì cần làm tiếp theo & hạn xử lý */}
          <div
            className={`p-4 rounded-xl border space-y-2.5 ${
              nextAction.isUrgent
                ? 'border-amber-300 bg-amber-50/50'
                : 'border-slate-200/90 bg-white'
            }`}
          >
            <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500 block">
              3. Việc cần làm tiếp theo
            </span>
            <p className="text-sm font-bold text-slate-900 leading-snug">{nextAction.actionText}</p>
            <p
              className={`text-xs font-medium ${
                nextAction.isUrgent ? 'text-amber-800' : 'text-slate-600'
              }`}
            >
              {nextAction.dueText}
            </p>
            <div className="pt-2 border-t border-slate-200/70 text-[11px] text-slate-500 flex items-center justify-between gap-2">
              <span>Ngày liên hệ đầu:</span>
              <span className="font-mono font-medium text-slate-700">
                {new Date(selectedLead.contactedAt).toLocaleDateString('vi-VN')}
              </span>
            </div>
          </div>
        </div>

        {/* Với Lead đã thất bại: hiển thị lý do ở vị trí dễ tìm */}
        {(selectedLead.pipelineStatus === 'lost' || selectedLead.lostReason) && (
          <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wide text-rose-700 block">
                Lý do thất bại đã ghi nhận
              </span>
              <p className="mt-0.5 text-sm font-semibold text-rose-950">
                {selectedLead.lostReason || 'Chưa ghi nhận lý do thất bại'}
              </p>
            </div>
            {!canEditSelectedLead && (
              <span className="text-[11px] text-rose-700 font-medium shrink-0">
                Chỉ xem tiến độ
              </span>
            )}
          </div>
        )}

        {/* Bên dưới: Lịch sử theo thời gian, mới nhất trước */}
        <div className="rounded-xl border border-slate-200/90 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/60">
            <h3 className="font-bold text-slate-900 text-sm">
              Lịch sử xử lý &amp; phối hợp
            </h3>
            <span className="text-xs text-slate-500">
              {sortedActivities.length} hoạt động · Mới nhất trước
            </span>
          </div>

          {sortedActivities.length === 0 ? (
            <div className="p-5 text-center text-xs text-slate-500">
              Chưa ghi nhận hoạt động trong CRM
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {sortedActivities.map((act) => {
                const actionLabel = PIPELINE_ACTION_LABELS[act.actionType] || 'Hoạt động';
                const actorName = formatActivityActor(act);
                const statusChangeText =
                  act.fromStatus && act.toStatus && act.fromStatus !== act.toStatus
                    ? `${PIPELINE_STATUS_LABELS[act.fromStatus as PipelineStatus] || act.fromStatus} -> ${PIPELINE_STATUS_LABELS[act.toStatus as PipelineStatus] || act.toStatus}`
                    : act.toStatus && act.actionType === 'status_change'
                      ? PIPELINE_STATUS_LABELS[act.toStatus as PipelineStatus] || act.toStatus
                      : null;
                const transferText =
                  act.toSalesName && (act.actionType === 'reassign_sales' || act.actionType === 'auto_reassign')
                    ? `Chuyển tới ${act.toSalesName}${act.fromSalesName ? ` (từ ${act.fromSalesName})` : ''}`
                    : null;

                return (
                  <li key={act.id} className="px-4 py-3 space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <div className="text-xs sm:text-[13px] text-slate-900">
                        <strong className="font-semibold">{actorName}</strong>{' '}
                        <span className="text-slate-600">· {actionLabel}</span>
                        {statusChangeText && (
                          <span className="ml-2 font-medium text-[#1E3A8A]">
                            ({statusChangeText})
                          </span>
                        )}
                        {transferText && (
                          <span className="ml-2 font-medium text-sky-800">{transferText}</span>
                        )}
                      </div>
                      <time
                        dateTime={act.createdAt}
                        className="text-[11px] font-mono text-slate-500 shrink-0"
                      >
                        {new Date(act.createdAt).toLocaleString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}
                      </time>
                    </div>

                    {(act.reason || act.noteContent) && (
                      <p className="text-xs text-slate-600 leading-relaxed break-words">
                        {act.reason ? `Lý do: ${act.reason}` : ''}
                        {act.reason && act.noteContent ? ' · ' : ''}
                        {act.noteContent || ''}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Kiểm soát rủi ro (chỉ hiển thị cho người có quyền chỉnh sửa/quản lý, ẩn với người chỉ đọc) */}
        {(canEditSelectedLead || (selectedLead.spamStatus !== 'NONE' && canReassign)) && (
          <details className="rounded-xl border border-slate-200/90 bg-white">
            <summary className="px-4 py-3 cursor-pointer text-xs font-semibold text-slate-700 hover:text-slate-900 select-none flex items-center justify-between">
              <span>Kiểm soát rủi ro (Cảnh báo dò giá / Gắn cờ Spam)</span>
              <span className="text-[11px] text-slate-400 font-normal">Bấm để mở</span>
            </summary>
            <div className="p-4 pt-2 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
              {canEditSelectedLead && (
                <form onSubmit={(e) => void onCreatePriceAlert(e)} className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Cảnh báo nghi dò giá
                  </label>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      required
                      value={priceCheckReason}
                      onChange={(e) => setPriceCheckReason(e.target.value)}
                      placeholder="Nhập lý do..."
                      className="flex-1 h-9 px-3 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-orange-500"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="h-9 px-3 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold shrink-0"
                    >
                      Cảnh báo
                    </button>
                  </div>
                </form>
              )}

              {canEditSelectedLead && (
                <form onSubmit={(e) => void onMarkSpam(e)} className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Đánh dấu Spam
                  </label>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      required
                      value={spamReason}
                      onChange={(e) => setSpamReason(e.target.value)}
                      placeholder="Nhập lý do..."
                      className="flex-1 h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-rose-500"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="h-9 px-3 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold shrink-0"
                    >
                      Gắn Spam
                    </button>
                  </div>
                </form>
              )}

              {selectedLead.spamStatus !== 'NONE' && canReassign && (
                <div className="md:col-span-2 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>
                    Đang gắn cờ Spam: <strong>{selectedLead.spamReason || 'Chưa rõ lý do'}</strong>
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void onReviewSpam('confirm_spam')}
                      className="h-8 px-3 rounded-lg bg-amber-700 text-white text-xs font-semibold"
                    >
                      Duyệt loại khỏi Ads
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void onReviewSpam('restore_lead')}
                      className="h-8 px-3 rounded-lg bg-slate-100 text-slate-800 text-xs font-semibold"
                    >
                      Khôi phục Lead
                    </button>
                  </div>
                </div>
              )}
            </div>
          </details>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 text-xs sm:text-sm">
      {/* Thanh thông tin tóm tắt 3 cột gọn trên cùng (đã bỏ Mức độ ưu tiên theo phản hồi công ty) */}
      <div className="p-3.5 rounded-2xl border border-slate-200 bg-white grid grid-cols-1 sm:grid-cols-3 gap-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 shadow-2xs">
        <div className="flex items-center gap-2.5 pr-2">
          <span className="w-9 h-9 rounded-full bg-blue-50 border border-blue-100 text-[#1E3A8A] grid place-items-center shrink-0">
            <UserCheck className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 block">
              Nhân viên kinh doanh phụ trách
            </span>
            <strong className="text-slate-900 font-bold text-xs sm:text-sm truncate block">
              {selectedLead.assignedSalesName || 'Chưa phân công'}
            </strong>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:pl-3 pt-2 sm:pt-0">
          <span className="w-9 h-9 rounded-full bg-violet-50 border border-violet-100 text-violet-700 grid place-items-center shrink-0">
            <Layers className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 block mb-0.5">Trạng thái Lead</span>
            <span
              className={`inline-block px-2.5 py-0.5 rounded-full border text-xs ${
                STATUS_BADGE_STYLES[selectedLead.pipelineStatus]
              }`}
            >
              {PIPELINE_STATUS_LABELS[selectedLead.pipelineStatus]}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:pl-3 pt-2 sm:pt-0">
          <span className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 text-slate-700 grid place-items-center shrink-0">
            <Calendar className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <span className="text-[11px] text-slate-500 block">Ngày nhận</span>
            <strong className="text-slate-900 font-bold text-xs sm:text-sm block">
              {new Date(selectedLead.contactedAt).toLocaleDateString('vi-VN', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              })}{' '}
              {new Date(selectedLead.contactedAt).toLocaleTimeString('vi-VN', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </strong>
          </div>
        </div>
      </div>

      {/* Bố cục cân đối 2 cột: Cột trái (Tiến độ Pipeline + Chuyển giao NVKD) | Cột phải (Kiểm soát rủi ro) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* CỘT TRÁI (7/12): Tiến độ Pipeline + Chuyển giao NVKD */}
        <div className="lg:col-span-7 space-y-4">
          {/* 1. Tiến độ Pipeline với thanh 5 bước trực quan */}
          <form
            onSubmit={(e) => void onTransitionPipeline(e)}
            className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 space-y-4 shadow-2xs"
          >
            <div className="flex items-center justify-between">
              <p className="font-bold text-slate-900 flex items-center gap-2 text-sm sm:text-base">
                <RefreshCw className="w-4 h-4 text-[#1E3A8A]" />
                <span>Tiến độ Pipeline</span>
              </p>
              <span className="text-[11px] text-slate-400">
                Phiên bản v{selectedLead.version}
              </span>
            </div>

            {/* Sơ đồ 5 bước ngang có thể bấm chọn trực tiếp */}
            <div className="relative pt-2 pb-1 px-2">
              <div className="absolute left-8 right-8 top-6 h-0.5 bg-slate-200" />
              <div className="relative grid grid-cols-5 gap-1">
                {PIPELINE_STATUSES.map((st, idx) => {
                  const isSelected = targetStatus === st;
                  const isCurrent = selectedLead.pipelineStatus === st;
                  const isWon = st === 'won';
                  const isLost = st === 'lost';
                  return (
                    <button
                      key={st}
                      type="button"
                      disabled={submitting}
                      onClick={() => setTargetStatus(st)}
                      className="group flex flex-col items-center text-center focus:outline-none disabled:cursor-not-allowed"
                    >
                      <span
                        className={`w-8 h-8 rounded-full grid place-items-center text-xs font-bold border-2 transition shadow-2xs ${
                          isSelected
                            ? isLost
                              ? 'bg-rose-600 border-rose-600 text-white ring-4 ring-rose-100'
                              : isWon
                                ? 'bg-emerald-600 border-emerald-600 text-white ring-4 ring-emerald-100'
                                : 'bg-[#2563EB] border-[#2563EB] text-white ring-4 ring-blue-100'
                            : isCurrent
                              ? 'bg-blue-50 border-[#2563EB] text-[#1E3A8A]'
                              : isWon
                                ? 'bg-white border-emerald-400 text-emerald-600 group-hover:bg-emerald-50'
                                : isLost
                                  ? 'bg-white border-rose-400 text-rose-600 group-hover:bg-rose-50'
                                  : 'bg-white border-slate-300 text-slate-500 group-hover:border-blue-400'
                        }`}
                      >
                        {isWon ? '✓' : isLost ? '✕' : isSelected ? '●' : idx + 1}
                      </span>
                      <span
                        className={`mt-2 text-[11px] leading-tight px-1 ${
                          isSelected
                            ? 'font-bold text-[#1E3A8A]'
                            : isCurrent
                              ? 'font-semibold text-slate-800'
                              : 'font-medium text-slate-500'
                        }`}
                      >
                        {PIPELINE_STATUS_LABELS[st]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {targetStatus === 'quote_sent' && canEditSelectedLead && (
              <div className="space-y-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={markQuoteResponded}
                    onChange={(e) => setMarkQuoteResponded(e.target.checked)}
                  />
                  <span>
                    Đánh dấu khách hàng đã phản hồi báo giá (Tắt nhắc việc quá hạn)
                  </span>
                </label>

                {selectedLead.isPriceCheckSuspect && (
                  <div className="p-3 rounded-xl bg-orange-50 border border-orange-300 text-orange-950 space-y-1">
                    <p className="font-bold text-xs flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-orange-600 shrink-0" />
                      <span>
                        Chốt chặn Bảo mật Giá: Hồ sơ đang có cảnh báo Nghi khảo giá / dò giá
                      </span>
                    </p>
                    <label className="inline-flex items-start gap-2 cursor-pointer text-[11px] font-semibold">
                      <input
                        type="checkbox"
                        checked={bypassPriceCheckConfirmed}
                        onChange={(e) => setBypassPriceCheckConfirmed(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        Tôi xác nhận đã thẩm tra địa chỉ công trình thực tế hoặc đã được Quản lý duyệt gửi báo giá.
                      </span>
                    </label>
                  </div>
                )}
              </div>
            )}

            {/* Khi chọn Thất bại hoặc mở lại từ hồ sơ đã đóng (Chốt thành công / Thất bại) */}
            {(() => {
              const isReopeningClosed =
                (selectedLead.pipelineStatus === 'won' ||
                  selectedLead.pipelineStatus === 'lost') &&
                targetStatus !== selectedLead.pipelineStatus;
              const requiresPipelineReason = targetStatus === 'lost' || isReopeningClosed;
              const isReopenMode = isReopeningClosed && targetStatus !== 'lost';

              if (
                requiresPipelineReason ||
                (!canEditSelectedLead && selectedLead.pipelineStatus === 'lost')
              ) {
                return (
                  <div
                    className={`p-3 rounded-xl border space-y-2 animate-in fade-in duration-150 ${
                      isReopenMode
                        ? 'bg-amber-50/70 border-amber-200/90'
                        : 'bg-rose-50/60 border-rose-200/80'
                    }`}
                  >
                    <label
                      className={`block text-xs font-bold ${
                        isReopenMode ? 'text-amber-900' : 'text-rose-900'
                      }`}
                    >
                      {!canEditSelectedLead
                        ? 'Lý do thất bại (Chỉ đọc)'
                        : targetStatus === 'lost'
                          ? 'Lý do thất bại *'
                          : 'Lý do mở lại hồ sơ Lead *'}
                    </label>
                    {!canEditSelectedLead ? (
                      <p className="text-xs font-medium text-rose-950 bg-white/90 px-3 py-2 rounded-lg border border-rose-200">
                        {selectedLead.lostReason || 'Chưa ghi nhận lý do thất bại.'}
                      </p>
                    ) : (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <input
                          type="text"
                          required
                          value={statusReason}
                          onChange={(e) => setStatusReason(e.target.value)}
                          placeholder={
                            targetStatus === 'lost'
                              ? 'Nhập lý do thất bại...'
                              : 'Nhập lý do mở lại hồ sơ Lead...'
                          }
                          className={`flex-1 h-9 px-3 rounded-xl border bg-white text-xs text-slate-800 focus:outline-none ${
                            isReopenMode
                              ? 'border-amber-300 focus:border-amber-600'
                              : 'border-rose-300 focus:border-rose-600'
                          }`}
                        />
                        <button
                          type="submit"
                          disabled={submitting}
                          className={`h-9 px-4 rounded-xl text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 shadow-2xs transition ${
                            isReopenMode
                              ? 'bg-amber-600 hover:bg-amber-700'
                              : 'bg-rose-600 hover:bg-rose-700'
                          }`}
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>{submitting ? 'Đang cập nhật...' : 'Cập nhật Pipeline'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              }

              if (canEditSelectedLead) {
                return (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                    <div className="relative flex-1">
                      <Pencil className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        disabled={!canEditSelectedLead}
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                        placeholder="Nhập ghi chú..."
                        className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="h-9 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1E3A8A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 shadow-2xs transition"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{submitting ? 'Đang cập nhật...' : 'Cập nhật Pipeline'}</span>
                    </button>
                  </div>
                );
              }

              return null;
            })()}

            {/* Nhật ký ghi chú KD chỉ hiển thị đúng trạng thái đang chọn trên Pipeline */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-800">
                  Ghi chú giai đoạn &quot;{PIPELINE_STATUS_LABELS[targetStatus]}&quot; ({activeStageNotes.length})
                </p>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#1E3A8A] text-[10px] font-semibold">
                  Realtime · Tự động ghi giờ
                </span>
              </div>

              {activeStageNotes.length === 0 ? (
                <p className="py-2.5 px-3 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-[11px] text-slate-400">
                  Chưa có ghi chú ở giai đoạn &quot;{PIPELINE_STATUS_LABELS[targetStatus]}&quot;. Nhập ghi chú phía trên và bấm &quot;Cập nhật Pipeline&quot; để lưu.
                </p>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 [scrollbar-width:thin]">
                  {activeStageNotes.map((act) => {
                    const d = new Date(act.createdAt);
                    const ddmm = Number.isNaN(d.getTime())
                      ? '—'
                      : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
                    const hhmm = Number.isNaN(d.getTime())
                      ? ''
                      : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                    return (
                      <div
                        key={act.id}
                        className="px-3 py-2 rounded-xl bg-slate-50/70 border border-slate-200/80 text-xs flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 leading-relaxed">
                          <span className="font-bold text-[#1E3A8A] tabular-nums">{ddmm}</span>
                          {hhmm && (
                            <span className="text-[11px] text-slate-400 tabular-nums ml-1">
                              ({hhmm})
                            </span>
                          )}
                          <span className="text-slate-800 ml-2">{act.noteContent}</span>
                        </div>
                        <span className="text-[11px] text-slate-400 font-medium whitespace-nowrap shrink-0">
                          {formatActivityActor(act)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </form>

          {/* 2. Chuyển giao Nhân viên kinh doanh (cột trái dưới Pipeline) */}
          {canReassign && (
            <form
              onSubmit={(e) => void onReassignSales(e)}
              className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 space-y-3.5 shadow-2xs"
            >
              <p className="font-bold text-slate-900 flex items-center gap-2 text-sm sm:text-base">
                <ArrowRightLeft className="w-4 h-4 text-[#1E3A8A]" />
                <span>Chuyển giao Nhân viên kinh doanh</span>
              </p>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    NVKD nhận bàn giao <span className="text-rose-600">*</span>
                  </label>
                  <select
                    required
                    value={reassignTargetId}
                    onChange={(e) =>
                      setReassignTargetId(e.target.value ? Number(e.target.value) : '')
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  >
                    <option value="">-- Chọn nhân viên nhận bàn giao --</option>
                    {filteredSalesForReassign.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.activeLeadCount} Lead)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lý do chuyển giao Sales <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={reassignDetail}
                    onChange={(e) => setReassignDetail(e.target.value)}
                    placeholder="Nhập lý do..."
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting || !reassignTargetId || !reassignDetail.trim()}
                className="w-full h-10 px-4 rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 shadow-2xs transition"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Chuyển giao</span>
              </button>
            </form>
          )}
        </div>

        {/* CỘT PHẢI (5/12): Kiểm soát rủi ro (thiết kế sạch gọn, cân đối, không gây rối mắt) */}
        <div className="lg:col-span-5 space-y-4">
          {canEditSelectedLead && (
            <div className="rounded-2xl bg-white border border-slate-200/90 shadow-2xs overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
                <p className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                  <span className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200/80 text-amber-700 grid place-items-center shrink-0">
                    <ShieldAlert className="w-3.5 h-3.5" />
                  </span>
                  <span>Kiểm soát rủi ro</span>
                </p>
                {selectedLead.spamStatus !== 'NONE' && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold">
                    Đang gắn cờ Spam
                  </span>
                )}
              </div>

              <div className="p-4 space-y-4">
                {/* 1. Cảnh báo nghi dò giá */}
                <form onSubmit={(e) => void onCreatePriceAlert(e)} className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Cảnh báo đối thủ dò giá</span>
                  </label>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      required
                      value={priceCheckReason}
                      onChange={(e) => setPriceCheckReason(e.target.value)}
                      placeholder="Nhập lý do..."
                      className="flex-1 min-w-0 h-9 px-3 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="h-9 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0 transition disabled:opacity-50"
                    >
                      Cảnh báo
                    </button>
                  </div>
                </form>

                {/* 2. Đánh dấu Spam */}
                <form
                  onSubmit={(e) => void onMarkSpam(e)}
                  className="space-y-2 pt-3.5 border-t border-slate-100"
                >
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Ban className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span>Đánh dấu Spam / Loại khỏi báo cáo Ads</span>
                  </label>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      required
                      value={spamReason}
                      onChange={(e) => setSpamReason(e.target.value)}
                      placeholder="Nhập lý do..."
                      className="flex-1 min-w-0 h-9 px-3 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white text-xs font-medium text-slate-800 focus:outline-none focus:border-rose-500"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="h-9 px-3.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white text-xs font-semibold shrink-0 transition disabled:opacity-50"
                    >
                      Gắn Spam
                    </button>
                  </div>
                </form>

                {/* Duyệt Spam dành cho Quản lý / Admin nếu Lead đang có cờ Spam */}
                {selectedLead.spamStatus !== 'NONE' && canReassign && (
                  <div className="p-3 rounded-xl bg-rose-50/50 border border-rose-200 space-y-2">
                    <div className="text-xs text-rose-950">
                      <span className="font-bold block">
                        Lý do gắn cờ: {selectedLead.spamReason || 'Chưa rõ lý do'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void onReviewSpam('confirm_spam')}
                        className="flex-1 h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                      >
                        Duyệt loại khỏi Ads
                      </button>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void onReviewSpam('restore_lead')}
                        className="flex-1 h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                      >
                        Khôi phục Lead
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
