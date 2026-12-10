'use client';

import React from 'react';
import { Ban, Crown, FolderPlus } from 'lucide-react';
import {
  CONTACT_CHANNEL_LABELS,
  PIPELINE_STATUSES,
  PIPELINE_STATUS_LABELS,
  formatLeadLocationLabel,
  type LeadItemDto,
  type PriceCheckAlertDto,
} from '@toantrung/contracts';
import {
  KANBAN_COLUMN_THEMES,
  STATUS_ROW_ACCENTS,
  evaluateLeadFraudCriteria,
  type FraudEvaluationResult,
} from './leads-helpers';

export interface LeadKanbanBoardViewProps {
  leads: LeadItemDto[];
  displayedLeads: LeadItemDto[];
  priceCheckAlerts: PriceCheckAlertDto[];
  fraudByLeadId: Map<number, FraudEvaluationResult>;
  onSelectLeadDirect: (leadId: number) => void;
}

export const LeadKanbanBoardView = React.memo(function LeadKanbanBoardView({
  leads,
  displayedLeads,
  priceCheckAlerts,
  fraudByLeadId,
  onSelectLeadDirect,
}: LeadKanbanBoardViewProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 pb-3">
      {PIPELINE_STATUSES.map((statusKey) => {
        const colLeads = displayedLeads.filter((l) => l.pipelineStatus === statusKey);
        const theme = KANBAN_COLUMN_THEMES[statusKey];
        return (
          <div
            key={statusKey}
            className={`min-w-0 border rounded-2xl p-3 flex flex-col gap-2.5 min-h-[520px] ${theme.wrap}`}
          >
            <div
              className={`flex items-center justify-between px-3 py-2 rounded-xl ${theme.headerBg}`}
            >
              <span className="text-sm font-extrabold">
                {PIPELINE_STATUS_LABELS[statusKey]}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold shadow-2xs ${theme.badge}`}
              >
                {colLeads.length}
              </span>
            </div>

            <div className="space-y-2.5 flex-1 flex flex-col">
              {colLeads.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-400 border border-dashed border-slate-300/80 rounded-xl bg-white/60">
                  <FolderPlus className="w-8 h-8 text-slate-300 mb-1.5" />
                  <p className="text-sm font-semibold text-slate-500">Chưa có hồ sơ</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Không có Lead ở giai đoạn này
                  </p>
                </div>
              ) : (
                colLeads.map((lead) => {
                  const primaryProduct = lead.products[0];
                  const extraCount = Math.max(0, lead.products.length - 1);
                  const fraud =
                    fraudByLeadId.get(lead.id) ||
                    evaluateLeadFraudCriteria(lead, leads, priceCheckAlerts);
                  const isPriceShoppingReasonOnly =
                    fraud.hasPriceProbeBehavior &&
                    lead.spamStatus === 'PENDING_REVIEW' &&
                    (!lead.spamReason ||
                      lead.spamReason.toLowerCase().includes('khảo giá') ||
                      lead.spamReason.toLowerCase().includes('dò giá'));
                  const showSpamBadge = lead.spamStatus !== 'NONE' && !isPriceShoppingReasonOnly;

                  return (
                    <div
                      key={lead.id}
                      onClick={() => onSelectLeadDirect(lead.id)}
                      className={`cursor-pointer rounded-xl p-3.5 border shadow-2xs hover:shadow-md transition-all flex flex-col justify-between min-h-[172px] ${
                        showSpamBadge
                          ? 'bg-red-50/70 border-red-300 border-l-4 border-l-red-600 hover:border-red-500'
                          : `bg-white border-slate-200/90 ${STATUS_ROW_ACCENTS[lead.pipelineStatus]} hover:border-[#1E3A8A]`
                      }`}
                    >
                      {/* Card Region 1: Header (Code & Contact Channel) */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#1E3A8A]">
                            {lead.leadCode}
                          </span>
                          <span className="text-xs px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                            {CONTACT_CHANNEL_LABELS[lead.contactChannel]}
                          </span>
                        </div>

                        {/* Card Region 2: Primary Customer & Secondary Project */}
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 line-clamp-1">
                            {(lead.companyName || lead.contactName || lead.phone).replace(
                              /\s*\(nghi (dò|khảo) giá\)/i,
                              '',
                            )}
                          </h3>
                          <p className="text-xs text-slate-600 line-clamp-1 mt-0.5 min-h-[16px]">
                            {lead.projectName
                              ? `Dự án: ${lead.projectName}`
                              : formatLeadLocationLabel(lead)}
                          </p>
                        </div>

                        {/* Card Region 3: Product + Warnings */}
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          {fraud.isCustomerWonVIP && (
                            <span className="text-xs px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 font-extrabold inline-flex items-center gap-1 shadow-2xs">
                              <Crown className="w-3 h-3 fill-slate-950 text-slate-950" />
                              <span>VIP ĐÃ MUA</span>
                            </span>
                          )}
                          {primaryProduct && (
                            <span className="text-xs px-2 py-0.5 rounded-md bg-blue-50 text-[#1E3A8A] border border-blue-200/80 font-semibold truncate max-w-[190px]">
                              {primaryProduct.productName}
                            </span>
                          )}
                          {extraCount > 0 && (
                            <span className="text-xs px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold">
                              +{extraCount}
                            </span>
                          )}
                          {showSpamBadge && (
                            <span className="text-xs px-2 py-0.5 rounded-md bg-red-600 text-white font-semibold inline-flex items-center gap-1">
                              <Ban className="w-3 h-3" />
                              Spam
                            </span>
                          )}
                          {fraud.hasPriceProbeBehavior && (
                            <span className="text-xs px-2 py-0.5 rounded-md bg-orange-50 text-orange-800 border border-orange-200 font-semibold">
                              Nghi dò giá
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Card Region 4: Aligned Footer */}
                      <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="truncate font-semibold text-slate-700">
                          {lead.assignedSalesName || 'Chưa phân bổ'}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#1E3A8A]">
                          <span>Chi tiết</span>
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
});
