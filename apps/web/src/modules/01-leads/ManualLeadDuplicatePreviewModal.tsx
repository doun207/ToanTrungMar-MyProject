'use client';

import React from 'react';
import { Check, Crown, Eye, Sparkles, X } from 'lucide-react';
import { PIPELINE_STATUS_LABELS, type LeadItemDto } from '@toantrung/contracts';
import { formatCompactLeadCode } from './leads-helpers';

export interface ManualLeadDuplicatePreviewModalProps {
  previewLead: LeadItemDto;
  statusBadgeMap: Record<string, string>;
  onClose: () => void;
  onInheritAndCreateNew: (lead: LeadItemDto) => void;
  onWorkOnExisting: (lead: LeadItemDto) => void;
  onChooseCreateNewForExisting: (leadId: number) => void;
  onOpenExistingLead?: (leadId: number) => void;
}

export function ManualLeadDuplicatePreviewModal({
  previewLead,
  statusBadgeMap,
  onClose,
  onInheritAndCreateNew,
  onWorkOnExisting,
  onChooseCreateNewForExisting,
  onOpenExistingLead,
}: ManualLeadDuplicatePreviewModalProps) {
  const isWon = previewLead.pipelineStatus === 'won';

  return (
    <div className="fixed inset-0 z-60 bg-slate-900/55 flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white w-full max-w-2xl max-h-[85vh] rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#1E3A8A] text-white grid place-items-center shadow-xs">
              <Eye className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-[#1E3A8A] text-sm" title={previewLead.leadCode}>
                  {formatCompactLeadCode(previewLead.leadCode)}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                    statusBadgeMap[previewLead.pipelineStatus] || 'bg-slate-100 text-slate-800'
                  }`}
                >
                  {PIPELINE_STATUS_LABELS[previewLead.pipelineStatus]}
                </span>
                {isWon && (
                  <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[11px] font-extrabold inline-flex items-center gap-1 shadow-2xs">
                    <Crown className="w-3 h-3 fill-slate-950 text-slate-950" />
                    <span>VIP ĐÃ MUA</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Xem nhanh hồ sơ để quyết định phương án làm việc mà không làm mất dữ liệu form đang tạo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 grid place-items-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3.5 text-xs text-slate-700 bg-slate-50/40">
          {isWon && (
            <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-50/90 via-yellow-50/70 to-emerald-50 border border-amber-300 text-slate-900 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-amber-900 text-sm">
                <Crown className="w-4 h-4 fill-amber-500 text-amber-600" />
                <span>Khách hàng thân thiết · Đã từng chốt thành công hợp đồng</span>
              </div>
              <p className="text-[11px] text-slate-700 leading-relaxed">
                Hồ sơ này đã chốt hợp đồng thành công. Khi bấm <strong>Kế thừa thông tin &amp; Tạo Lead mới</strong>, hệ thống sẽ bảo lưu 100% hồ sơ đã chốt và tự động điền sẵn các thông tin đơn vị, SĐT, địa chỉ vào form để bạn tiếp tục tạo hợp đồng cho dự án mới.
              </p>
            </div>
          )}

          {!isWon && (
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-slate-800 space-y-1">
              <div className="font-bold text-[#1E3A8A] text-sm">
                Hồ sơ đang ở trạng thái: {PIPELINE_STATUS_LABELS[previewLead.pipelineStatus]}
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Khách hàng đang có hồ sơ trong hệ thống. Bạn có thể chọn <strong>Làm việc trực tiếp trên Lead này</strong> để mở lại/chăm sóc tiếp, hoặc <strong>Tạo Lead mới riêng</strong> nếu đây là một dự án hoàn toàn độc lập.
              </p>
            </div>
          )}

          {/* Grid Chi tiết Khách hàng & Công trình */}
          <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3 shadow-2xs">
            <span className="font-bold text-slate-900 text-xs block border-b border-slate-100 pb-1.5">
              1. Chi tiết Khách hàng &amp; Địa điểm Công trình
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="text-slate-400 block text-[11px]">Công Ty:</span>
                <strong className="text-slate-900 font-semibold text-xs">
                  {previewLead.companyName || '—'}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Người liên hệ:</span>
                <strong className="text-slate-900 font-semibold text-xs">
                  {previewLead.contactName || '—'}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Số điện thoại:</span>
                <strong className="text-[#1E3A8A] font-mono font-bold text-xs">
                  {previewLead.phone}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Email:</span>
                <strong className="text-slate-900 font-semibold text-xs">
                  {previewLead.email || '—'}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Tên dự án trước:</span>
                <strong className="text-slate-900 font-semibold text-xs">
                  {previewLead.projectName || '—'}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[11px]">Địa chỉ công trình:</span>
                <strong className="text-slate-900 font-semibold text-xs">
                  {previewLead.installationAddress || previewLead.province || '—'}
                </strong>
              </div>
            </div>
          </div>

          {/* Sản phẩm & Ghi chú */}
          <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5 shadow-2xs">
            <span className="font-bold text-slate-900 text-xs block border-b border-slate-100 pb-1.5">
              2. Sản phẩm LED &amp; Ghi chú kỹ thuật
            </span>
            <div className="flex flex-wrap gap-1.5">
              {previewLead.products.length > 0 ? (
                previewLead.products.map((p) => (
                  <span
                    key={p.id}
                    className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-[#1E3A8A] font-semibold text-xs"
                  >
                    {p.productName}
                  </span>
                ))
              ) : (
                <span className="text-slate-400">Chưa chọn sản phẩm</span>
              )}
            </div>
            {previewLead.customProductNote && (
              <p className="text-slate-600 text-[11px] pt-1 border-t border-slate-100">
                Ghi chú cấu hình: <strong>{previewLead.customProductNote}</strong>
              </p>
            )}
            {previewLead.initialNote && (
              <p className="text-slate-600 text-[11px]">
                Ghi chú ban đầu: <strong>{previewLead.initialNote}</strong>
              </p>
            )}
            {previewLead.lostReason && (
              <p className="text-rose-700 text-[11px]">
                Lý do thất bại lần trước: <strong>{previewLead.lostReason}</strong>
              </p>
            )}
          </div>

          {/* Thông tin phụ trách */}
          <div className="flex items-center justify-between text-[11px] text-slate-500 px-2 py-1 bg-white rounded-lg border border-slate-200/80">
            <span>
              Sales phụ trách: <strong className="text-slate-800">{previewLead.assignedSalesName || 'Chưa phân bổ'}</strong>
            </span>
            <span>
              Ngày liên hệ: <strong className="text-slate-800">{new Date(previewLead.contactedAt).toLocaleDateString('vi-VN')}</strong>
            </span>
          </div>
        </div>

        {/* Footer Actions của Preview Modal */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-slate-600 font-semibold hover:bg-slate-100 text-xs"
          >
            Đóng xem nhanh
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {isWon ? (
              <>
                <button
                  type="button"
                  onClick={() => onInheritAndCreateNew(previewLead)}
                  className="h-9 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold inline-flex items-center gap-1.5 text-xs shadow-2xs transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Kế thừa thông tin &amp; Tạo Lead mới</span>
                </button>
                {onOpenExistingLead && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenExistingLead(previewLead.id);
                    }}
                    className="h-9 px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold text-xs transition"
                  >
                    Mở hồ sơ trên Workspace →
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onWorkOnExisting(previewLead)}
                  className="h-9 px-3.5 rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white font-bold inline-flex items-center gap-1.5 text-xs shadow-2xs transition"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Làm việc trực tiếp trên Lead này</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChooseCreateNewForExisting(previewLead.id)}
                  className="h-9 px-3.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-semibold text-xs transition"
                >
                  <span>➕ Tạo Lead mới riêng</span>
                </button>
                {onOpenExistingLead && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenExistingLead(previewLead.id);
                    }}
                    className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition"
                    title="Chuyển ngay sang làm việc trên Lead này tại màn hình chính"
                  >
                    Mở ngay →
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
