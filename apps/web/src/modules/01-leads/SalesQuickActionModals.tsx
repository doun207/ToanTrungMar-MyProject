'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { PIPELINE_STATUS_LABELS, type LeadItemDto } from '@toantrung/contracts';
import { ArrowRight, X } from 'lucide-react';
import { apiRequest } from '@/core/http/client';
import { formatCompactLeadCode } from './leads-helpers';
import { STATUS_BADGE_MAP, formatVnDateTime } from './sales-activity-helpers';

interface SalesQuickActionModalsProps {
  detailLeadId: number | null;
  onCloseDetail: () => void;
  isAnonymized: boolean;
}

export function SalesQuickActionModals({
  detailLeadId,
  onCloseDetail,
  isAnonymized,
}: SalesQuickActionModalsProps) {
  const [detailLead, setDetailLead] = useState<LeadItemDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    if (!detailLeadId) {
      setDetailLead(null);
      setDetailError(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    void apiRequest<{ lead: LeadItemDto }>(`/api/v1/leads/${detailLeadId}`, { skipCache: true })
      .then((res) => {
        if (!cancelled) setDetailLead(res.lead);
      })
      .catch((err) => {
        if (!cancelled) {
          setDetailError(err instanceof Error ? err.message : 'Không thể tải thông tin hồ sơ Lead.');
        }
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [detailLeadId]);

  useEffect(() => {
    if (!detailLeadId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseDetail();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailLeadId, onCloseDetail]);

  if (!detailLeadId) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chi tiết nhanh hồ sơ Lead"
      data-testid="quick-lead-detail-modal"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3"
      onClick={onCloseDetail}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 truncate">
              {detailLead
                ? `${formatCompactLeadCode(detailLead.leadCode)} · ${isAnonymized ? '***' : detailLead.companyName || detailLead.contactName || detailLead.projectName || detailLead.leadCode}`
                : `Chi tiết hồ sơ #${detailLeadId}`}
            </h3>
            <p className="text-[11px] text-slate-500">
              Xem nhanh tiến độ &amp; nhật ký làm việc của nhân viên Sales (chỉ xem)
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseDetail}
            aria-label="Đóng chi tiết Lead"
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs flex-1">
          {detailLoading ? (
            <div className="py-8 text-center text-slate-400">Đang tải chi tiết hồ sơ...</div>
          ) : detailError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-700">
              {detailError}
            </div>
          ) : detailLead ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl bg-slate-50/80 border border-slate-200/70 p-3">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Trạng thái</span>
                  <div className="mt-0.5">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                        STATUS_BADGE_MAP[detailLead.pipelineStatus] ||
                        'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {PIPELINE_STATUS_LABELS[detailLead.pipelineStatus] || detailLead.pipelineStatus}
                    </span>
                  </div>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Sales phụ trách</span>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {detailLead.assignedSalesName || 'Chưa phân bổ'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Liên hệ / Website</span>
                  <p className="text-slate-700 mt-0.5">
                    {isAnonymized ? '***' : `${detailLead.contactName || '—'} · ${detailLead.phone || '***'}`}
                  </p>
                  {detailLead.sourceWebsite && (
                    <p className="text-[11px] text-[#1E3A8A] font-semibold">{detailLead.sourceWebsite}</p>
                  )}
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Sản phẩm / Khu vực</span>
                  <p className="text-slate-700 mt-0.5">
                    {detailLead.products?.map((p) => p.productName).filter(Boolean).join(', ') ||
                      detailLead.customProductNote ||
                      'Chưa chọn SP'}
                  </p>
                  {!isAnonymized && (detailLead.province || detailLead.installationAddress) && (
                    <p className="text-[11px] text-slate-500">
                      {detailLead.province || detailLead.installationAddress}
                    </p>
                  )}
                </div>
              </div>

              {detailLead.lostReason && (
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-2.5 text-rose-900">
                  <strong>Lý do thất bại:</strong> {detailLead.lostReason}
                </div>
              )}

              {detailLead.activities && detailLead.activities.length > 0 && (
                <div>
                  <p className="font-bold text-slate-800 mb-1.5">Lịch sử thao tác gần đây</p>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 overflow-hidden">
                    {detailLead.activities.slice(0, 6).map((act) => (
                      <div key={act.id} className="px-3 py-2 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-800">{act.actorName}</span>
                          {(act.noteContent || act.reason) && (
                            <p className="text-slate-600 text-[11px] mt-0.5 break-words">
                              {act.noteContent || act.reason}
                            </p>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                          {formatVnDateTime(act.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs shrink-0">
          <button
            type="button"
            onClick={onCloseDetail}
            className="h-8 px-3 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50"
          >
            Đóng (Esc)
          </button>
          <Link
            href={`/leads?highlight=${detailLeadId}`}
            className="h-8 px-3.5 rounded-xl bg-[#0F275C] hover:bg-[#1E3A8A] text-white font-bold inline-flex items-center gap-1"
          >
            <span>Mở đầy đủ bên Quản lí khách</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
