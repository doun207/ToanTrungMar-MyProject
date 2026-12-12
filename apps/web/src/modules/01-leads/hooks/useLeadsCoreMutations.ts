'use client';

import type React from 'react';
import {
  PIPELINE_STATUS_LABELS,
  composeLeadDistrictField,
  inferAreaTypeFromProvince,
  type LeadItemDto,
  type PipelineStatus,
  type SalesAssigneeOptionDto,
  type SessionUserDto,
} from '@toantrung/contracts';
import { apiRequest } from '@/core/http/client';
import {
  B2B_HORIZON_OPTIONS,
  getB2bFollowUpHorizon,
  type B2bFollowUpHorizonKey,
} from '../leads-helpers';

export interface LastTransferShareState {
  leadId: number;
  leadCode: string;
  targetSalesName: string;
  reason: string;
  label: string;
  copied?: boolean;
}

export interface UseLeadsCoreMutationsParams {
  user: SessionUserDto | null;
  selectedLead: LeadItemDto | null;
  canEditSelectedLead: boolean;
  salesOptions: SalesAssigneeOptionDto[];
  isDetailDirtyRef: React.MutableRefObject<boolean>;
  editPhone: string;
  editContactName: string;
  editCompanyName: string;
  editProjectName: string;
  editEmail: string;
  editSourceWebsite: string;
  setEditSourceWebsite: React.Dispatch<React.SetStateAction<string>>;
  editSelfSource: string;
  editDistrict: string;
  editWard: string;
  editProvince: string;
  editAddress: string;
  editProductIds: number[];
  editCustomServiceItems: string[];
  editTickSuspect: boolean;
  editCustomProductNote: string;
  editB2bHorizon: B2bFollowUpHorizonKey;
  editUpdateNote: string;
  setEditUpdateNote: React.Dispatch<React.SetStateAction<string>>;
  targetStatus: PipelineStatus;
  statusReason: string;
  setStatusReason: React.Dispatch<React.SetStateAction<string>>;
  statusNote: string;
  setStatusNote: React.Dispatch<React.SetStateAction<string>>;
  markQuoteResponded: boolean;
  bypassPriceCheckConfirmed: boolean;
  reassignTargetId: number | '';
  reassignDetail: string;
  setReassignDetail: React.Dispatch<React.SetStateAction<string>>;
  spamReason: string;
  setSpamReason: React.Dispatch<React.SetStateAction<string>>;
  priceCheckReason: string;
  setPriceCheckReason: React.Dispatch<React.SetStateAction<string>>;
  priceCheckFile: File | null;
  setPriceCheckFile: React.Dispatch<React.SetStateAction<File | null>>;
  setCompetitorPromptLead: React.Dispatch<React.SetStateAction<LeadItemDto | null>>;
  setLastTransferShare: React.Dispatch<React.SetStateAction<LastTransferShareState | null>>;
  setSubmitting: React.Dispatch<React.SetStateAction<boolean>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  setFeedbackTone: React.Dispatch<React.SetStateAction<'success' | 'warning'>>;
  setFeedbackMsg: React.Dispatch<React.SetStateAction<string | null>>;
  fetchLeads: (forceFresh?: boolean) => Promise<void>;
}

export function useLeadsCoreMutations(params: UseLeadsCoreMutationsParams) {
  const {
    user,
    selectedLead,
    canEditSelectedLead,
    salesOptions,
    isDetailDirtyRef,
    editPhone,
    editContactName,
    editCompanyName,
    editProjectName,
    editEmail,
    editSourceWebsite,
    setEditSourceWebsite,
    editSelfSource,
    editDistrict,
    editWard,
    editProvince,
    editAddress,
    editProductIds,
    editCustomServiceItems,
    editTickSuspect,
    editCustomProductNote,
    editB2bHorizon,
    editUpdateNote,
    setEditUpdateNote,
    targetStatus,
    statusReason,
    setStatusReason,
    statusNote,
    setStatusNote,
    markQuoteResponded,
    bypassPriceCheckConfirmed,
    reassignTargetId,
    reassignDetail,
    setReassignDetail,
    spamReason,
    setSpamReason,
    priceCheckReason,
    setPriceCheckReason,
    priceCheckFile,
    setPriceCheckFile,
    setCompetitorPromptLead,
    setLastTransferShare,
    setSubmitting,
    setErrorMsg,
    setFeedbackTone,
    setFeedbackMsg,
    fetchLeads,
  } = params;

  const clearBanners = () => {
    setErrorMsg(null);
    setFeedbackMsg(null);
  };

  const showError = (msg: string) => {
    setFeedbackMsg(null);
    setErrorMsg(msg);
  };

  const showSuccess = (msg: string) => {
    setErrorMsg(null);
    setFeedbackTone('success');
    setFeedbackMsg(msg);
  };

  const handleConfirmReceive = async (lead: LeadItemDto) => {
    if (!user) return;
    setSubmitting(true);
    clearBanners();
    try {
      await apiRequest(`/api/v1/leads/${lead.id}`, {
        method: 'PATCH',
        csrfToken: user.csrfToken,
        body: {
          action: 'confirm_receive',
          expectedVersion: lead.version,
        },
      });
      showSuccess(
        `Đã xác nhận tiếp nhận Lead ${lead.leadCode} (giữ trạng thái Vừa nhận thông tin theo UC01).`,
      );
      await fetchLeads(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Lỗi xác nhận tiếp nhận.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickSaveSourceWebsite = async (websiteValue: string) => {
    if (!user || !selectedLead) return;
    if (!['MKT_STAFF', 'MKT_LEAD', 'ADS', 'ADMIN'].includes(user.roleCode)) return;
    setSubmitting(true);
    clearBanners();
    try {
      const normalized = websiteValue.trim();
      await apiRequest(`/api/v1/leads/${selectedLead.id}`, {
        method: 'PATCH',
        csrfToken: user.csrfToken,
        body: {
          action: 'update_info',
          expectedVersion: selectedLead.version,
          sourceWebsite: normalized || null,
          note: normalized
            ? `Team MKT gắn website nguồn: ${normalized}`
            : 'Team MKT gỡ website nguồn.',
        },
      });
      setEditSourceWebsite(normalized);
      isDetailDirtyRef.current = false;
      setEditUpdateNote('');
      showSuccess(
        normalized
          ? `Đã lưu website nguồn "${normalized}" cho hồ sơ ${selectedLead.leadCode} và ghi nhận vào Lịch sử.`
          : `Đã gỡ website nguồn khỏi hồ sơ ${selectedLead.leadCode}.`,
      );
      await fetchLeads(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Lỗi cập nhật website nguồn.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateLeadInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedLead || !canEditSelectedLead) return;
    setSubmitting(true);
    clearBanners();
    try {
      const prevHorizon = getB2bFollowUpHorizon(selectedLead);
      const rawPrevCustom = selectedLead.customProductNote || '';
      const prevServices = Array.from(
        rawPrevCustom.matchAll(/\[Dịch vụ khác:\s*([^\]]+)\]/g),
      ).map((m) => m[1].trim());
      let prevCleanTechNote = rawPrevCustom
        .replace(/\[HẸN LIÊN HỆ:\s*[^\]]+\]/g, '')
        .replace(/\[Dịch vụ khác:\s*[^\]]+\]\s*·?\s*/g, '')
        .trim();
      for (const opt of B2B_HORIZON_OPTIONS) {
        prevCleanTechNote = prevCleanTechNote.replace(opt.tag, '').trim();
        for (const legacyTag of opt.legacyTags) {
          prevCleanTechNote = prevCleanTechNote.replace(legacyTag, '').trim();
        }
      }
      prevCleanTechNote = prevCleanTechNote.replace(/^[\s·\-–—]+/, '').trim();

      const customNoteUnchanged =
        editCustomProductNote.trim() === prevCleanTechNote &&
        editB2bHorizon === prevHorizon.key &&
        JSON.stringify(editCustomServiceItems) === JSON.stringify(prevServices);

      const composedCustomNote = customNoteUnchanged
        ? rawPrevCustom
        : [
            ...editCustomServiceItems.map((i) => `[Dịch vụ khác: ${i}]`),
            editCustomProductNote.trim(),
          ]
            .filter(Boolean)
            .join(' · ')
            .trim();

      const suspectTag = editTickSuspect
        ? '[NGHI VẤN: Đánh dấu kiểm tra dò giá / trùng]'
        : '';

      await apiRequest(`/api/v1/leads/${selectedLead.id}`, {
        method: 'PATCH',
        csrfToken: user.csrfToken,
        body: {
          action: 'update_info',
          expectedVersion: selectedLead.version,
          phone: editPhone.trim(),
          contactName: editContactName.trim() || null,
          companyName: editCompanyName.trim() || null,
          projectName: editProjectName.trim() || null,
          email: editEmail.trim() || null,
          sourceWebsite: editSourceWebsite.trim() || null,
          selfReportedSource: editSelfSource.trim() || null,
          areaType: inferAreaTypeFromProvince(editProvince),
          hcmDistrict: composeLeadDistrictField(editWard, editDistrict),
          province: editProvince.trim() || null,
          installationAddress: editAddress.trim() || null,
          productIds:
            editProductIds.length > 0 ? editProductIds : selectedLead.products.map((p) => p.id),
          customProductNote: composedCustomNote || null,
          note:
            [
              suspectTag,
              editUpdateNote.trim() || 'Cập nhật thông tin hồ sơ Lead.',
            ]
              .filter(Boolean)
              .join(' '),
        },
      });
      isDetailDirtyRef.current = false;
      setEditUpdateNote('');
      showSuccess(
        `Đã lưu cập nhật trực tiếp thông tin hồ sơ ${selectedLead.leadCode} thành công.`,
      );
      await fetchLeads(true);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Lỗi cập nhật thông tin Lead.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransitionPipeline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedLead) return;
    const isReopeningClosed =
      (selectedLead.pipelineStatus === 'won' || selectedLead.pipelineStatus === 'lost') &&
      targetStatus !== selectedLead.pipelineStatus;
    const requiresPipelineReason = targetStatus === 'lost' || isReopeningClosed;
    const trimmedReason = statusReason.trim();
    const trimmedNote = statusNote.trim();
    if (requiresPipelineReason && !trimmedReason) {
      showError(
        targetStatus === 'lost'
          ? 'Vui lòng nhập lý do thất bại trước khi cập nhật Pipeline.'
          : 'Vui lòng nhập lý do mở lại hồ sơ trước khi cập nhật Pipeline.',
      );
      return;
    }
    if (!requiresPipelineReason && !trimmedNote) {
      showError('Vui lòng nhập ghi chú tiến độ trước khi cập nhật Pipeline.');
      return;
    }
    setSubmitting(true);
    clearBanners();
    try {
      await apiRequest(`/api/v1/leads/${selectedLead.id}`, {
        method: 'PATCH',
        csrfToken: user.csrfToken,
        body: {
          action: 'transition_pipeline',
          expectedVersion: selectedLead.version,
          toStatus: targetStatus,
          reason: trimmedReason || null,
          noteContent: trimmedNote || null,
          markQuoteResponded,
          bypassPriceCheckConfirmed,
        },
      });
      isDetailDirtyRef.current = false;
      setStatusNote('');
      setStatusReason('');
      if (targetStatus === selectedLead.pipelineStatus) {
        showSuccess(
          `Đã cập nhật ghi chú tiến độ (${PIPELINE_STATUS_LABELS[targetStatus]}) cho ${selectedLead.leadCode}.`,
        );
      } else {
        showSuccess(
          `Đã cập nhật trạng thái Pipeline của ${selectedLead.leadCode} sang "${PIPELINE_STATUS_LABELS[targetStatus]}".`,
        );
      }
      if (targetStatus === 'lost' && trimmedReason.toLowerCase().includes('đối thủ khảo giá')) {
        setCompetitorPromptLead(selectedLead);
      }
      await fetchLeads();
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Lỗi cập nhật trạng thái Pipeline.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReassignSales = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedLead || !reassignTargetId) return;
    if (!reassignDetail.trim()) {
      showError('Vui lòng nhập lý do chuyển giao Sales.');
      return;
    }
    setSubmitting(true);
    clearBanners();
    try {
      const reasonText = reassignDetail.trim();
      await apiRequest(`/api/v1/leads/${selectedLead.id}`, {
        method: 'PATCH',
        csrfToken: user.csrfToken,
        body: {
          action: 'reassign_sales',
          expectedVersion: selectedLead.version,
          toSalesId: Number(reassignTargetId),
          reasonCategory: 'Lý do khác',
          reasonDetail: reasonText,
        },
      });
      const targetSalesObj = salesOptions.find((s) => s.id === Number(reassignTargetId));
      isDetailDirtyRef.current = false;
      setEditUpdateNote('');
      showSuccess(
        `Đã chuyển giao Lead ${selectedLead.leadCode} cho ${targetSalesObj?.fullName || 'NVKD mới'} và gửi thông báo CRM.`,
      );
      setLastTransferShare({
        leadId: selectedLead.id,
        leadCode: selectedLead.leadCode,
        targetSalesName: targetSalesObj?.fullName || `NVKD #${reassignTargetId}`,
        reason: reasonText,
        label: selectedLead.projectName || selectedLead.companyName || selectedLead.leadCode,
        copied: false,
      });
      setReassignDetail('');
      await fetchLeads();
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Lỗi chuyển giao Lead.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkSpam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedLead) return;
    const trimmedSpamReason = spamReason.trim();
    if (!trimmedSpamReason) {
      showError('Vui lòng nhập lý do đánh dấu Spam trước khi xác nhận.');
      return;
    }
    setSubmitting(true);
    clearBanners();
    try {
      await apiRequest(`/api/v1/leads/${selectedLead.id}`, {
        method: 'PATCH',
        csrfToken: user.csrfToken,
        body: {
          action: 'mark_spam',
          expectedVersion: selectedLead.version,
          spamReason: trimmedSpamReason,
        },
      });
      setSpamReason('');
      showSuccess(`Đã đánh dấu Spam cho ${selectedLead.leadCode} (${trimmedSpamReason}).`);
      await fetchLeads();
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Lỗi đánh dấu Spam.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePriceAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedLead) return;
    setSubmitting(true);
    clearBanners();
    try {
      const formData = new FormData();
      formData.append('leadId', String(selectedLead.id));
      formData.append('reasonEvidence', priceCheckReason);
      if (priceCheckFile) {
        formData.append('screenshot', priceCheckFile);
      }
      await apiRequest('/api/v1/leads/price-check-alerts', {
        method: 'POST',
        csrfToken: user.csrfToken,
        isFormData: true,
        body: formData,
      });
      setPriceCheckReason('');
      setPriceCheckFile(null);
      setCompetitorPromptLead(null);
      showSuccess(
        `Đã đăng cảnh báo nghi đối thủ dò giá cho ${selectedLead.leadCode} và thông báo tới Sales/Marketing/Ads.`,
      );
      await fetchLeads();
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Lỗi đăng cảnh báo dò giá.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDismissPriceAlertById = async (alertId: number, reason: string) => {
    if (!user || !reason.trim()) return;
    setSubmitting(true);
    clearBanners();
    try {
      await apiRequest('/api/v1/leads/price-check-alerts', {
        method: 'PATCH',
        csrfToken: user.csrfToken,
        body: { alertId, dismissReason: reason.trim() },
      });
      showSuccess('Đã gỡ cảnh báo dò giá và tự động bỏ cờ "Nghi dò giá" trên các Lead liên quan.');
      await fetchLeads();
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Không thể gỡ cảnh báo dò giá.');
    } finally {
      setSubmitting(false);
    }
  };

  return {
    handleConfirmReceive,
    handleQuickSaveSourceWebsite,
    handleUpdateLeadInfo,
    handleTransitionPipeline,
    handleReassignSales,
    handleMarkSpam,
    handleCreatePriceAlert,
    handleDismissPriceAlertById,
  };
}
