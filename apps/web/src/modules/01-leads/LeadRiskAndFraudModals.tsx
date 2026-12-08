'use client';

import React, { useState } from 'react';
import { Search, ShieldAlert, X } from 'lucide-react';
import {
  PIPELINE_STATUS_LABELS,
  type LeadItemDto,
  type PriceCheckAlertDto,
  type SessionUserDto,
} from '@toantrung/contracts';
import { apiRequest } from '@/core/http/client';
import { evaluateLeadFraudCriteria, type FraudEvaluationResult } from './leads-helpers';

export function LeadRiskAndFraudModals({
  user,
  leads,
  priceCheckAlerts,
  fraudByLeadId,
  investigativeLead,
  onCloseInvestigative,
  canEditInvestigativeLead,
  onOpenLeadDetail,
  competitorPromptLead,
  onCloseCompetitorPrompt,
  priceCheckReason,
  onChangePriceCheckReason,
  onChangePriceCheckFile,
  onSubmitPriceAlert,
  showPriceAlertDirectory,
  onClosePriceAlertDirectory,
  onDismissPriceAlertSubmit,
  submitting,
  setSubmitting,
  onRefreshLeads,
  onFeedback,
  onError,
}: {
  user: SessionUserDto | null;
  leads: LeadItemDto[];
  priceCheckAlerts: PriceCheckAlertDto[];
  fraudByLeadId: Map<number, FraudEvaluationResult>;
  investigativeLead: LeadItemDto | null;
  onCloseInvestigative: () => void;
  canEditInvestigativeLead: boolean;
  onOpenLeadDetail: (leadId: number) => void;
  competitorPromptLead: LeadItemDto | null;
  onCloseCompetitorPrompt: () => void;
  priceCheckReason: string;
  onChangePriceCheckReason: (val: string) => void;
  onChangePriceCheckFile: (file: File | null) => void;
  onSubmitPriceAlert: (e: React.FormEvent) => Promise<void> | void;
  showPriceAlertDirectory: boolean;
  onClosePriceAlertDirectory: () => void;
  onDismissPriceAlertSubmit: (alertId: number, reason: string) => Promise<void>;
  submitting: boolean;
  setSubmitting: (v: boolean) => void;
  onRefreshLeads: () => Promise<void>;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [alertStatusFilter, setAlertStatusFilter] = useState<'ACTIVE' | 'DISMISSED' | 'ALL'>('ACTIVE');
  const [alertSearchQuery, setAlertSearchQuery] = useState('');
  const [dismissingAlert, setDismissingAlert] = useState<PriceCheckAlertDto | null>(null);
  const [dismissAlertReason, setDismissAlertReason] = useState('');

  return (
    <>
      {investigativeLead && (() => {
        const evalResult =
          fraudByLeadId.get(investigativeLead.id) ||
          evaluateLeadFraudCriteria(investigativeLead, leads, priceCheckAlerts);
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl border border-slate-200 text-sm animate-in fade-in zoom-in-95 duration-150">
              <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <span className="font-mono text-xs font-bold text-[#1E3A8A]">
                    {investigativeLead.leadCode}
                  </span>
                  <h3 className="font-display font-bold text-slate-900 text-base mt-0.5">
                    Chi tiáº¿t Cáº£nh bÃ¡o &amp; Báº±ng chá»©ng Äá»‘i chiáº¿u
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={onCloseInvestigative}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto">
                {evalResult.duplicateScenario === 'SCENARIO_1_ACTIVE_DUP' && (
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 space-y-2">
                    <strong className="font-bold block text-sm">
                      Cáº£nh bÃ¡o trÃ¹ng Lead â€” TrÃ¹ng khÃ¡ch khi há»“ sÆ¡ cÅ© Ä‘ang má»Ÿ
                    </strong>
                    <p className="text-xs leading-relaxed">
                      KhÃ¡ch hÃ ng gá»­i thÃ´ng tin qua nhiá»u kÃªnh cÃ¹ng lÃºc. Há»“ sÆ¡ gá»‘c Ä‘ang má»Ÿ:{' '}
                      <strong className="font-mono text-[#1E3A8A]">
                        {evalResult.matchedCustomerLead?.leadCode ||
                          investigativeLead.duplicateOfLeadCode ||
                          'Lead cÅ©'}
                      </strong>{' '}
                      (Phá»¥ trÃ¡ch:{' '}
                      <strong>
                        {evalResult.matchedCustomerLead?.assignedSalesName ||
                          investigativeLead.assignedSalesName ||
                          'NVKD'}
                      </strong>
                      , Tráº¡ng thÃ¡i:{' '}
                      <strong>
                        {evalResult.matchedCustomerLead
                          ? PIPELINE_STATUS_LABELS[evalResult.matchedCustomerLead.pipelineStatus]
                          : 'Äang má»Ÿ'}
                      </strong>
                      ).
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {evalResult.matchedCustomerLead && (
                        <button
                          type="button"
                          onClick={() => {
                            const targetId = evalResult.matchedCustomerLead!.id;
                            onCloseInvestigative();
                            onOpenLeadDetail(targetId);
                          }}
                          className="h-8 px-3 rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition"
                        >
                          <span>
                            Má»Ÿ xem há»“ sÆ¡ Ä‘ang má»Ÿ ({evalResult.matchedCustomerLead.leadCode}) â†’
                          </span>
                        </button>
                      )}
                      {canEditInvestigativeLead && investigativeLead.pipelineStatus !== 'lost' && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => {
                            void (async () => {
                              if (!user) return;
                              setSubmitting(true);
                              try {
                                await apiRequest(`/api/v1/leads/${investigativeLead.id}`, {
                                  method: 'PATCH',
                                  csrfToken: user.csrfToken,
                                  body: {
                                    action: 'transition_pipeline',
                                    expectedVersion: investigativeLead.version,
                                    toStatus: 'lost',
                                    reason: 'TrÃ¹ng Lead',
                                    noteContent: `ÄÃ³ng nhanh do trÃ¹ng vá»›i há»“ sÆ¡ Ä‘ang má»Ÿ ${
                                      evalResult.matchedCustomerLead?.leadCode ||
                                      investigativeLead.duplicateOfLeadCode ||
                                      'Lead Ä‘ang má»Ÿ'
                                    }`,
                                    markQuoteResponded: false,
                                    bypassPriceCheckConfirmed: false,
                                  },
                                });
                                onFeedback(
                                  `ÄÃ£ Ä‘Ã³ng há»“ sÆ¡ ${investigativeLead.leadCode} vá»›i lÃ½ do "TrÃ¹ng Lead".`,
                                );
                                onCloseInvestigative();
                                await onRefreshLeads();
                              } catch (err) {
                                onError(err instanceof Error ? err.message : 'Lá»—i Ä‘Ã³ng Lead trÃ¹ng.');
                              } finally {
                                setSubmitting(false);
                              }
                            })();
                          }}
                          className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition"
                        >
                          <span>ÄÃ³ng nhanh Lead nÃ y (Tháº¥t báº¡i Â· LÃ½ do: TrÃ¹ng Lead)</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {evalResult.duplicateScenario === 'SCENARIO_2_WON_RETURNING' && (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-slate-900 space-y-2">
                    <strong className="font-bold block text-sm text-emerald-900">
                      [KHÃCH CÅ¨ QUAY Láº I] â€” KhÃ¡ch Ä‘Ã£ mua hÃ ng thÃ nh cÃ´ng trÆ°á»›c Ä‘Ã¢y
                    </strong>
                    <p className="text-xs leading-relaxed text-slate-700">
                      KhÃ¡ch hÃ ng Ä‘Ã£ tá»«ng chá»‘t há»£p Ä‘á»“ng thÃ nh cÃ´ng vÃ  nay quay láº¡i mua dá»± Ã¡n má»›i. Há»“ sÆ¡ Ä‘Ã£ mua trÆ°á»›c Ä‘Ã¢y:{' '}
                      <strong className="font-mono text-emerald-900">
                        {evalResult.matchedCustomerLead?.leadCode ||
                          investigativeLead.duplicateOfLeadCode ||
                          'Há»“ sÆ¡ cÅ©'}
                      </strong>{' '}
                      Â· NVKD tá»«ng phá»¥ trÃ¡ch:{' '}
                      <strong>{evalResult.matchedCustomerLead?.assignedSalesName || 'NVKD cÅ©'}</strong> Â· Tráº¡ng thÃ¡i cÅ©:{' '}
                      <strong className="text-emerald-700">Chá»‘t thÃ nh cÃ´ng</strong>.
                    </p>
                    {evalResult.matchedCustomerLead && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetId = evalResult.matchedCustomerLead!.id;
                          onCloseInvestigative();
                          onOpenLeadDetail(targetId);
                        }}
                        className="h-8 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition"
                      >
                        <span>
                          Má»Ÿ xem há»“ sÆ¡ Ä‘Ã£ mua ({evalResult.matchedCustomerLead.leadCode}) â†’
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {evalResult.duplicateScenario === 'SCENARIO_2_LOST_RETURNING' && (
                  <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-slate-900 space-y-2">
                    <strong className="font-bold block text-sm text-[#1E3A8A]">
                      [KHÃCH QUAY Láº I] â€” KhÃ¡ch tá»«ng há»i trÆ°á»›c Ä‘Ã¢y nhÆ°ng chÆ°a chá»‘t (Tháº¥t báº¡i)
                    </strong>
                    <p className="text-xs leading-relaxed text-slate-700">
                      KhÃ¡ch hÃ ng tá»«ng liÃªn há»‡ trÆ°á»›c Ä‘Ã¢y nhÆ°ng chÆ°a chá»‘t Ä‘Æ°á»£c há»£p Ä‘á»“ng, nay quay láº¡i há»i láº¡i. Há»“ sÆ¡ cÅ©:{' '}
                      <strong className="font-mono text-[#1E3A8A]">
                        {evalResult.matchedCustomerLead?.leadCode ||
                          investigativeLead.duplicateOfLeadCode ||
                          'Há»“ sÆ¡ cÅ©'}
                      </strong>{' '}
                      Â· NVKD tá»«ng phá»¥ trÃ¡ch:{' '}
                      <strong>{evalResult.matchedCustomerLead?.assignedSalesName || 'NVKD cÅ©'}</strong> Â· Káº¿t quáº£ láº§n trÆ°á»›c:{' '}
                      <strong className="text-rose-700">
                        {evalResult.matchedCustomerLead
                          ? `Tháº¥t báº¡i${
                              evalResult.matchedCustomerLead.lostReason
                                ? ` (${evalResult.matchedCustomerLead.lostReason})`
                                : ''
                            }`
                          : 'Tháº¥t báº¡i'}
                      </strong>
                      .
                    </p>
                    {evalResult.matchedCustomerLead && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetId = evalResult.matchedCustomerLead!.id;
                          onCloseInvestigative();
                          onOpenLeadDetail(targetId);
                        }}
                        className="h-8 px-3 rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition"
                      >
                        <span>Má»Ÿ xem há»“ sÆ¡ cÅ© ({evalResult.matchedCustomerLead.leadCode}) â†’</span>
                      </button>
                    )}
                  </div>
                )}

                {evalResult.duplicateScenario === 'SCENARIO_3_MULTI_CONTRACTOR' && (
                  <div className="p-4 rounded-xl bg-purple-50 border border-purple-200 text-purple-950 space-y-2">
                    <strong className="font-bold block text-sm">
                      Dá»± Ã¡n nhiá»u bÃªn há»i giÃ¡ â€” CÃ¹ng dá»± Ã¡n, khÃ¡c nhÃ  tháº§u
                    </strong>
                    <p className="text-xs leading-relaxed">
                      CÃ³ <strong>{evalResult.projectContractors.length + 1} nhÃ  tháº§u</strong> Ä‘ang cÃ¹ng há»i bÃ¡o giÃ¡ cho dá»± Ã¡n/Ä‘á»‹a chá»‰ láº¯p Ä‘áº·t nÃ y.{' '}
                      <strong>Quy táº¯c xá»­ lÃ½:</strong> KhÃ´ng gá»™p Lead, khÃ´ng chuyá»ƒn vá» 1 ngÆ°á»i; giá»¯ nguyÃªn cÃ¡c NVKD Ä‘á»™c láº­p vÃ  bÃ¡o Quáº£n lÃ½ Ä‘á»ƒ Ä‘á»“ng bá»™ giÃ¡ sÃ n.
                    </p>
                    <div className="space-y-1 pt-1">
                      {evalResult.projectContractors.map((c) => (
                        <div
                          key={c.leadId}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-purple-200 flex items-center justify-between text-xs"
                        >
                          <span className="font-semibold text-slate-800 truncate">
                            {c.leadCode} Â· {c.companyName}
                          </span>
                          <span className="text-purple-800 font-bold shrink-0">
                            Sales: {c.assignedSalesName} ({PIPELINE_STATUS_LABELS[c.pipelineStatus]})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {evalResult.hasPriceProbeBehavior && (
                  <div className="p-4 rounded-xl bg-orange-50 border border-orange-200 text-orange-950 space-y-1.5">
                    <strong className="font-bold block text-sm">
                      Nghi váº¥n kháº£o giÃ¡ / dÃ² giÃ¡ (KhÃ´ng tá»± Ä‘á»™ng quy káº¿t lÃ  Spam)
                    </strong>
                    <p className="text-xs leading-relaxed">
                      {evalResult.priceProbeReason ||
                        'Há»“ sÆ¡ cÃ³ dáº¥u hiá»‡u há»i Ä‘Æ¡n giÃ¡ váº­t tÆ° rá»i hoáº·c trÃ¹ng thÃ´ng tin trong danh sÃ¡ch cáº£nh bÃ¡o dÃ² giÃ¡ ná»™i bá»™.'}
                    </p>
                  </div>
                )}

                {evalResult.hasDuplicatePhone && (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-1">
                    <strong className="font-bold block text-sm">
                      PhÃ¡t hiá»‡n trÃ¹ng sá»‘ Ä‘iá»‡n thoáº¡i ({evalResult.phoneSubmitCount30d} láº§n trong 30 ngÃ y)
                    </strong>
                    <p className="text-xs leading-relaxed">
                      Sá»‘ Ä‘iá»‡n thoáº¡i <strong>{investigativeLead.phone}</strong> Ä‘Ã£ gá»­i yÃªu cáº§u{' '}
                      <strong>{evalResult.phoneSubmitCount30d} láº§n</strong>
                      {investigativeLead.duplicateOfLeadCode
                        ? ` (TrÃ¹ng vá»›i há»“ sÆ¡ ${investigativeLead.duplicateOfLeadCode})`
                        : ''}
                      .
                    </p>
                  </div>
                )}

                {evalResult.duplicateProjectName && (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-1">
                    <strong className="font-bold block text-sm">
                      PhÃ¡t hiá»‡n trÃ¹ng tÃªn dá»± Ã¡n: {evalResult.duplicateProjectName}
                    </strong>
                    <p className="text-xs leading-relaxed">
                      TÃªn cÃ´ng trÃ¬nh / dá»± Ã¡n trÃ¹ng khá»›p vá»›i há»“ sÆ¡{' '}
                      <strong className="font-mono text-[#1E3A8A]">
                        {evalResult.duplicateProjectPartnerCode || 'khÃ¡c'}
                      </strong>{' '}
                      nhÆ°ng sá»­ dá»¥ng thÃ´ng tin liÃªn há»‡ khÃ¡c nhau.
                    </p>
                  </div>
                )}

                {investigativeLead.hasMissingSubjectContent && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 space-y-1">
                    <strong className="font-bold block text-xs">
                      Biá»ƒu máº«u thiáº¿u ná»™i dung tiÃªu Ä‘á» (chá»©a biáº¿n máº«u chÆ°a Ä‘iá»n)
                    </strong>
                    <p className="text-xs leading-relaxed">
                      Há»‡ thá»‘ng Ä‘Ã£ áº©n biáº¿n máº«u khá»i báº£ng danh sÃ¡ch chÃ­nh vÃ  giá»¯ nguyÃªn giÃ¡ trá»‹ gá»‘c trong nháº­t kÃ½ Ä‘á»ƒ kiá»ƒm tra:{' '}
                      <code className="px-1.5 py-0.5 rounded bg-white border border-amber-200 font-mono text-[11px]">
                        {investigativeLead.rawProjectName || 'â€”'}
                      </code>
                    </p>
                  </div>
                )}

                {user && ['ADMIN', 'BOD', 'SALES_LEAD', 'MKT_LEAD'].includes(user.roleCode) && (
                  <details className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                    <summary className="font-semibold cursor-pointer select-none">
                      Chi tiáº¿t nguá»“n ká»¹ thuáº­t (dÃ nh cho quáº£n lÃ½ &amp; kiá»ƒm tra)
                    </summary>
                    <div className="mt-2 space-y-1 text-[11px] text-slate-600">
                      <div>
                        Website nguá»“n:{' '}
                        <strong>{investigativeLead.sourceWebsite || 'ChÆ°a xÃ¡c Ä‘á»‹nh'}</strong>
                      </div>
                      <div>
                        PhÆ°Æ¡ng thá»©c trÃ­ch xuáº¥t ká»¹ thuáº­t:{' '}
                        <code className="font-mono">
                          {investigativeLead.technicalSourceMethod || 'unknown'}
                        </code>
                      </div>
                      <div>
                        KÃªnh marketing chuáº©n hÃ³a:{' '}
                        <strong>
                          {investigativeLead.tracking?.marketingSource || 'ChÆ°a xÃ¡c Ä‘á»‹nh'}
                        </strong>
                      </div>
                      {investigativeLead.tracking?.landingPageUrl && (
                        <div className="break-all">
                          Landing URL: {investigativeLead.tracking.landingPageUrl}
                        </div>
                      )}
                    </div>
                  </details>
                )}

                {evalResult.hasBlacklistedOrSpam && investigativeLead.spamStatus !== 'NONE' && (
                  <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 space-y-1">
                    <strong className="font-bold block text-sm">
                      Cá» Spam (
                      {investigativeLead.spamStatus === 'CONFIRMED'
                        ? 'ÄÃ£ xÃ¡c nháº­n loáº¡i trá»«'
                        : 'Äang chá» duyá»‡t'}
                      )
                    </strong>
                    <p className="text-xs leading-relaxed">
                      LÃ½ do ghi nháº­n:{' '}
                      <strong>
                        {investigativeLead.spamReason ||
                          evalResult.spamOrBurnerReason ||
                          'ChÆ°a cáº­p nháº­t'}
                      </strong>
                    </p>
                  </div>
                )}
              </div>

              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onCloseInvestigative}
                  className="h-9 px-4 rounded-xl border border-slate-200 bg-white font-semibold text-slate-600"
                >
                  ÄÃ³ng
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetId = investigativeLead.id;
                    onCloseInvestigative();
                    onOpenLeadDetail(targetId);
                  }}
                  className="h-9 px-4 rounded-xl bg-[#1E3A8A] hover:bg-[#2563EB] text-white font-bold"
                >
                  Sá»­a thÃ´ng tin Lead
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {competitorPromptLead && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl shadow-2xl border border-orange-200 text-sm animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 bg-orange-50 border-b border-orange-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-orange-600 shrink-0" />
                <h3 className="font-display font-bold text-orange-950 text-base">
                  ÄÄƒng cáº£nh bÃ¡o dÃ² giÃ¡ ná»™i bá»™?
                </h3>
              </div>
              <button
                type="button"
                onClick={onCloseCompetitorPrompt}
                className="p-1 rounded-lg text-orange-700 hover:bg-orange-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void onSubmitPriceAlert(e)} className="p-5 space-y-3.5">
              <p className="text-xs text-slate-600 leading-relaxed">
                Báº¡n vá»«a Ä‘Ã³ng há»“ sÆ¡{' '}
                <strong className="font-mono text-[#1E3A8A]">{competitorPromptLead.leadCode}</strong>{' '}
                ({competitorPromptLead.companyName || competitorPromptLead.phone}) vá»›i lÃ½ do{' '}
                <strong>&quot;Äá»‘i thá»§ kháº£o giÃ¡&quot;</strong>. Báº¡n cÃ³ muá»‘n Ä‘Äƒng cáº£nh bÃ¡o lÃªn danh sÃ¡ch ná»™i bá»™ Ä‘á»ƒ toÃ n cÃ´ng ty cáº£nh giÃ¡c khÃ´ng?
              </p>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  CÄƒn cá»© nghi ngá» dÃ² giÃ¡ *
                </label>
                <input
                  type="text"
                  required
                  value={priceCheckReason}
                  onChange={(e) => onChangePriceCheckReason(e.target.value)}
                  placeholder="VD: Há»i giÃ¡ rá»i nhiá»u kÃ­ch thÆ°á»›c P2/P3 nhÆ°ng tá»« chá»‘i cho Ä‘á»‹a chá»‰ kháº£o sÃ¡t..."
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-orange-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  áº¢nh chá»¥p cuá»™c trÃ² chuyá»‡n (KhÃ´ng báº¯t buá»™c)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => onChangePriceCheckFile(e.target.files?.[0] || null)}
                  className="text-xs w-full"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onCloseCompetitorPrompt}
                  className="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold"
                >
                  Bá» qua
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shadow-2xs"
                >
                  {submitting ? 'Äang Ä‘Äƒng...' : 'ÄÄƒng cáº£nh bÃ¡o dÃ² giÃ¡'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPriceAlertDirectory && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white w-full max-w-4xl max-h-[88vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden text-sm animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-orange-600 text-white grid place-items-center shrink-0">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-slate-900 text-base sm:text-lg">
                    Danh sÃ¡ch cáº£nh bÃ¡o dÃ² giÃ¡ ná»™i bá»™
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tra cá»©u SÄT, cÃ´ng ty nghi Ä‘á»‘i thá»§ kháº£o giÃ¡ Ä‘á»ƒ trÃ¡nh bá»‹ khai thÃ¡c thÃ´ng tin giÃ¡ B2B ToÃ n Trung
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClosePriceAlertDirectory();
                  setDismissingAlert(null);
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    {
                      id: 'ACTIVE',
                      label: `Äang hiá»ƒn thá»‹ (${priceCheckAlerts.filter((a) => a.status === 'ACTIVE').length})`,
                    },
                    {
                      id: 'DISMISSED',
                      label: `ÄÃ£ gá»¡ (${priceCheckAlerts.filter((a) => a.status === 'DISMISSED').length})`,
                    },
                    { id: 'ALL', label: `Táº¥t cáº£ (${priceCheckAlerts.length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAlertStatusFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      alertStatusFilter === tab.id
                        ? 'bg-orange-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={alertSearchQuery}
                  onChange={(e) => setAlertSearchQuery(e.target.value)}
                  placeholder="TÃ¬m theo SÄT, TÃªn cÃ´ng ty, MÃ£ Lead..."
                  className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-orange-600"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50">
              {priceCheckAlerts
                .filter((a) => {
                  if (alertStatusFilter !== 'ALL' && a.status !== alertStatusFilter) return false;
                  if (!alertSearchQuery.trim()) return true;
                  const q = alertSearchQuery.trim().toLowerCase();
                  return (
                    a.phone.toLowerCase().includes(q) ||
                    (a.companyName || '').toLowerCase().includes(q) ||
                    a.leadCode.toLowerCase().includes(q) ||
                    a.reasonEvidence.toLowerCase().includes(q)
                  );
                })
                .map((alert) => {
                  const canDismissThisAlert =
                    alert.status === 'ACTIVE' &&
                    user &&
                    (alert.reportedById === user.id || user.roleCode === 'ADMIN');
                  return (
                    <div
                      key={alert.id}
                      className={`p-4 rounded-xl border bg-white shadow-2xs space-y-2.5 ${
                        alert.status === 'ACTIVE' ? 'border-orange-200' : 'border-slate-200 opacity-75'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                alert.status === 'ACTIVE'
                                  ? 'bg-orange-100 text-orange-900 border border-orange-300'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              {alert.status === 'ACTIVE' ? 'Äang hiá»ƒn thá»‹' : 'ÄÃ£ gá»¡'}
                            </span>
                            <span className="font-mono font-bold text-[#1E3A8A] text-sm">
                              SÄT: {alert.phone}
                            </span>
                            {alert.companyName && (
                              <span className="font-bold text-slate-900 text-sm">
                                Â· {alert.companyName}
                              </span>
                            )}
                            <span className="text-xs font-mono text-slate-500">
                              ({alert.leadCode})
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            NgÆ°á»i Ä‘Äƒng: <strong className="text-slate-700">{alert.reportedByName}</strong> Â· Thá»i Ä‘iá»ƒm:{' '}
                            {new Date(alert.createdAt).toLocaleString('vi-VN')}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          {alert.chatScreenshotDownloadUrl && (
                            <a
                              href={alert.chatScreenshotDownloadUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="h-8 px-3 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[#1E3A8A] text-xs font-bold inline-flex items-center gap-1"
                            >
                              <span>Xem áº£nh chá»¥p Ä‘oáº¡n chat</span>
                            </a>
                          )}
                          {canDismissThisAlert && (
                            <button
                              type="button"
                              onClick={() => {
                                setDismissingAlert(alert);
                                setDismissAlertReason('');
                              }}
                              className="h-8 px-3 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-rose-700 border border-slate-200 text-slate-700 text-xs font-bold transition"
                            >
                              Gá»¡ cáº£nh bÃ¡o (5.3)
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="p-3 rounded-lg bg-orange-50/60 border border-orange-100 text-xs text-slate-800 whitespace-pre-line">
                        <strong>CÄƒn cá»© &amp; Nháº­t kÃ½ cáº£nh bÃ¡o:</strong> {alert.reasonEvidence}
                      </div>

                      {dismissingAlert?.id === alert.id && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (!dismissAlertReason.trim()) return;
                            void onDismissPriceAlertSubmit(alert.id, dismissAlertReason.trim()).then(
                              () => {
                                setDismissingAlert(null);
                                setDismissAlertReason('');
                              },
                            );
                          }}
                          className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                        >
                          <input
                            type="text"
                            required
                            value={dismissAlertReason}
                            onChange={(e) => setDismissAlertReason(e.target.value)}
                            placeholder="Nháº­p lÃ½ do gá»¡ báº¯t buá»™c (VD: Nháº§m khÃ¡ch tháº­t, Ä‘Ã£ xÃ¡c minh Ä‘á»‹a chá»‰ cÃ´ng trÃ¬nh)..."
                            className="flex-1 h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setDismissingAlert(null)}
                              className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600"
                            >
                              Há»§y
                            </button>
                            <button
                              type="submit"
                              disabled={submitting}
                              className="h-9 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                            >
                              XÃ¡c nháº­n gá»¡ cáº£nh bÃ¡o
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
export default LeadRiskAndFraudModals;
