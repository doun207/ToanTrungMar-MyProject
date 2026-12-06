'use client';

import React, { useState } from 'react';
import { Check, CheckCircle2, Globe, Layers, Lock, Pencil, Search } from 'lucide-react';
import {
  CONTACT_CHANNEL_LABELS,
  PIPELINE_STATUS_LABELS,
  formatLeadLocationLabel,
  type LeadItemDto,
  type ProductCatalogDto,
  type SessionUserDto,
} from '@toantrung/contracts';
import { VietnamAddressFields } from './VietnamAddressFields';
import { LeadReturningHistoryCard } from './LeadReturningHistoryCard';
import { isVerifiedFormSubmission, resolveLeadSourceBreakdown } from './lead-source-attribution';
import type { FraudEvaluationResult } from './leads-helpers';

export interface LeadDetailInfoTabProps {
  user: SessionUserDto | null;
  selectedLead: LeadItemDto;
  leads: LeadItemDto[];
  products: ProductCatalogDto[];
  selectedFraud: FraudEvaluationResult;
  selectedHorizon: {
    key: string;
    shortLabel: string;
    badgeClass: string;
  };
  canEditSelectedLead: boolean;
  previewMode?: boolean;
  submitting: boolean;
  editPhone: string;
  setEditPhone: React.Dispatch<React.SetStateAction<string>>;
  editContactName: string;
  setEditContactName: React.Dispatch<React.SetStateAction<string>>;
  editEmail: string;
  setEditEmail: React.Dispatch<React.SetStateAction<string>>;
  editSourceWebsite: string;
  setEditSourceWebsite: React.Dispatch<React.SetStateAction<string>>;
  editCompanyName: string;
  setEditCompanyName: React.Dispatch<React.SetStateAction<string>>;
  editProjectName: string;
  setEditProjectName: React.Dispatch<React.SetStateAction<string>>;
  editSelfSource: string;
  setEditSelfSource: React.Dispatch<React.SetStateAction<string>>;
  editProvince: string;
  setEditProvince: React.Dispatch<React.SetStateAction<string>>;
  editDistrict: string;
  setEditDistrict: React.Dispatch<React.SetStateAction<string>>;
  editWard: string;
  setEditWard: React.Dispatch<React.SetStateAction<string>>;
  editAddress: string;
  setEditAddress: React.Dispatch<React.SetStateAction<string>>;
  editProductIds: number[];
  setEditProductIds: React.Dispatch<React.SetStateAction<number[]>>;
  editCustomServiceItems: string[];
  setEditCustomServiceItems: React.Dispatch<React.SetStateAction<string[]>>;
  editCustomServiceDraft: string;
  setEditCustomServiceDraft: React.Dispatch<React.SetStateAction<string>>;
  editProductSearch: string;
  setEditProductSearch: React.Dispatch<React.SetStateAction<string>>;
  editActiveProductGroup: string;
  setEditActiveProductGroup: React.Dispatch<React.SetStateAction<string>>;
  editCustomProductNote: string;
  setEditCustomProductNote: React.Dispatch<React.SetStateAction<string>>;
  editUpdateNote: string;
  setEditUpdateNote: React.Dispatch<React.SetStateAction<string>>;
  onUpdateLeadInfo: (e: React.FormEvent) => void | Promise<void>;
  onQuickSaveSourceWebsite?: (websiteValue: string) => void | Promise<void>;
  onOpenProductCatalogModal: () => void;
  onCloseModal: () => void;
  onSelectLead: (leadId: number) => void;
  onFeedback: (msg: string) => void;
}

export function LeadDetailInfoTab({
  user,
  selectedLead,
  leads,
  products,
  selectedFraud,
  selectedHorizon,
  canEditSelectedLead,
  previewMode = false,
  submitting,
  editPhone,
  setEditPhone,
  editContactName,
  setEditContactName,
  editEmail,
  setEditEmail,
  editSourceWebsite,
  setEditSourceWebsite,
  editCompanyName,
  setEditCompanyName,
  editProjectName,
  setEditProjectName,
  editSelfSource,
  setEditSelfSource,
  editProvince,
  setEditProvince,
  editDistrict,
  setEditDistrict,
  editWard,
  setEditWard,
  editAddress,
  setEditAddress,
  editProductIds,
  setEditProductIds,
  editCustomServiceItems,
  setEditCustomServiceItems,
  editCustomServiceDraft,
  setEditCustomServiceDraft,
  editProductSearch,
  setEditProductSearch,
  editActiveProductGroup,
  setEditActiveProductGroup,
  editCustomProductNote,
  setEditCustomProductNote,
  editUpdateNote,
  setEditUpdateNote,
  onUpdateLeadInfo,
  onQuickSaveSourceWebsite,
  onOpenProductCatalogModal,
  onCloseModal,
  onSelectLead,
  onFeedback,
}: LeadDetailInfoTabProps) {
  const [previewFieldErrors, setPreviewFieldErrors] = useState<Record<string, string>>({});
  const [previewFormError, setPreviewFormError] = useState<string | null>(null);

  const sourceBreakdown = resolveLeadSourceBreakdown({
    contactChannel: selectedLead.contactChannel,
    sourceWebsite: editSourceWebsite || selectedLead.sourceWebsite,
    selfReportedSource: editSelfSource || selectedLead.selfReportedSource,
    createdByActorType: selectedLead.createdByActorType,
    tracking: selectedLead.tracking,
  });
  const verifiedFormLocked = isVerifiedFormSubmission(selectedLead);
  const canEditSourceWebsite = ['MKT_STAFF', 'MKT_LEAD', 'ADS', 'ADMIN'].includes(
    user?.roleCode || '',
  );

  const handlePreviewSubmit = (e: React.FormEvent) => {
    setPreviewFormError(null);
    const errors: Record<string, string> = {};
    let firstInvalidId: string | null = null;

    const digits = editPhone.replace(/\D/g, '');
    if (!/^0\d{9}$/.test(digits)) {
      errors.phone = 'Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0.';
      firstInvalidId = 'edit-lead-phone';
    }
    if (editProductIds.length === 0 && editCustomServiceItems.length === 0) {
      errors.products = 'Vui lòng chọn ít nhất một sản phẩm hoặc dịch vụ quan tâm.';
      if (!firstInvalidId) firstInvalidId = 'edit-lead-product-search';
    }

    if (firstInvalidId) {
      e.preventDefault();
      setPreviewFieldErrors(errors);
      setPreviewFormError(Object.values(errors)[0] || 'Vui lòng kiểm tra lại thông tin bắt buộc.');
      requestAnimationFrame(() => {
        const el = document.getElementById(firstInvalidId!);
        if (el) {
          el.focus({ preventScroll: true });
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
      return;
    }

    setPreviewFieldErrors({});
    void onUpdateLeadInfo(e);
  };

  const handleInheritFromLead = (hist: LeadItemDto, includeProjectAndProducts: boolean) => {
    if (hist.companyName) setEditCompanyName(hist.companyName);
    if (hist.contactName) setEditContactName(hist.contactName);
    if (includeProjectAndProducts && hist.projectName) setEditProjectName(hist.projectName);
    if (hist.email) setEditEmail(hist.email);
    if (hist.installationAddress) setEditAddress(hist.installationAddress);
    if (includeProjectAndProducts && hist.products.length > 0) {
      setEditProductIds(hist.products.map((p) => p.id));
    }
    onFeedback(
      includeProjectAndProducts
        ? `Đã kế thừa thông tin khách hàng từ hồ sơ cũ ${hist.leadCode}.`
        : `Đã kế thừa thông tin công ty & địa chỉ từ hồ sơ khách cũ ${hist.leadCode}.`,
    );
  };

  const latestWebsiteActivity = (selectedLead.activities || []).find(
    (act) =>
      act.actionType === 'update_website' ||
      (act.changes || []).some((chg) => chg.fieldKey === 'sourceWebsite'),
  );
  const currentSavedWebsite = (selectedLead.sourceWebsite || '').trim();
  const isWebsiteDirty = editSourceWebsite.trim() !== currentSavedWebsite;

  return (
    <div className="space-y-3.5 text-sm">
      {/* KHỐI RIÊNG TEAM MKT — Đưa lên đầu form để thao tác gắn Website nguồn nhanh trong 1 chạm */}
      {canEditSourceWebsite && (
        <section
          aria-label="Phân loại Website nguồn dành riêng Team MKT"
          className="rounded-2xl border border-indigo-200/90 bg-gradient-to-br from-indigo-50/70 via-white to-blue-50/40 p-4 shadow-2xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white grid place-items-center shrink-0 shadow-2xs">
                <Globe className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    Từ Website nào đổ về
                  </h3>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-100/90 text-indigo-800 text-[11px] font-bold">
                    <Lock className="w-3 h-3" />
                    <span>Chỉ Team MKT thấy &amp; lưu lịch sử</span>
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Chọn nhanh website đổ về để thống kê cuối tháng · Sales không nhìn thấy mục này
                </p>
              </div>
            </div>

            {currentSavedWebsite ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Đang gắn: {currentSavedWebsite}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                <span>Chưa gắn website</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              'toantrung.com.vn',
              'bangled.vn',
              'manhinhled.net.vn',
              'bangdientu.com.vn',
            ].map((domain) => {
              const active = editSourceWebsite.trim().toLowerCase() === domain;
              return (
                <button
                  key={domain}
                  type="button"
                  onClick={() => setEditSourceWebsite(active ? '' : domain)}
                  className={`h-8 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                    active
                      ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white shadow-2xs'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-indigo-50 hover:border-indigo-300'
                  }`}
                >
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                  <span>{domain}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              list="lead-detail-website-presets-top"
              value={editSourceWebsite}
              onChange={(e) => setEditSourceWebsite(e.target.value)}
              placeholder="Hoặc gõ tên miền website khác (VD: manhinhledquangcao.vn)..."
              className="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-800 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-indigo-600"
            />
            <datalist id="lead-detail-website-presets-top">
              <option value="toantrung.com.vn" />
              <option value="bangled.vn" />
              <option value="manhinhled.net.vn" />
              <option value="bangdientu.com.vn" />
            </datalist>
            {onQuickSaveSourceWebsite && (
              <button
                type="button"
                disabled={submitting || !isWebsiteDirty}
                onClick={() => void onQuickSaveSourceWebsite(editSourceWebsite)}
                className={`h-9 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition shrink-0 ${
                  isWebsiteDirty
                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{submitting ? 'Đang lưu...' : isWebsiteDirty ? 'Lưu Website nguồn' : 'Đã lưu'}</span>
              </button>
            )}
          </div>

          {latestWebsiteActivity && (
            <div className="pt-2 border-t border-indigo-100/90 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                Lịch sử gần nhất: <strong className="text-slate-700">{latestWebsiteActivity.actorName}</strong>
                {latestWebsiteActivity.noteContent ? ` · ${latestWebsiteActivity.noteContent}` : ''}
              </span>
              <span className="tabular-nums text-slate-400">
                {new Date(latestWebsiteActivity.createdAt).toLocaleString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                })}
              </span>
            </div>
          )}
        </section>
      )}

      {/* 0. Khung Lịch Sử Khách Liên Hệ Lại */}
      <LeadReturningHistoryCard
        selectedLead={selectedLead}
        leads={leads}
        selectedFraud={selectedFraud}
        canEditSelectedLead={canEditSelectedLead}
        onInheritFromLead={handleInheritFromLead}
        onSelectLead={onSelectLead}
      />

      {previewMode ? (
        canEditSelectedLead ? (
          <form
            noValidate
            onSubmit={handlePreviewSubmit}
            className="max-w-2xl mx-auto space-y-5"
          >
            {previewFormError && (
              <div
                role="alert"
                aria-live="polite"
                className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold text-xs sm:text-sm"
              >
                {previewFormError}
              </div>
            )}

            {/* Nhóm 1: Khách hàng & liên hệ */}
            <fieldset className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-white space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <legend className="font-bold text-slate-900 text-sm">
                  1. Khách hàng &amp; liên hệ
                </legend>
                <span className="text-xs text-slate-400">Phiên bản v{selectedLead.version}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
                <div>
                  <label
                    htmlFor="edit-lead-phone"
                    className="block text-[13px] font-medium text-slate-700 mb-1.5"
                  >
                    Số điện thoại (10 số) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="edit-lead-phone"
                    type="tel"
                    required
                    maxLength={10}
                    inputMode="numeric"
                    value={editPhone}
                    aria-invalid={Boolean(previewFieldErrors.phone)}
                    aria-describedby={previewFieldErrors.phone ? 'edit-lead-phone-err' : undefined}
                    onChange={(e) => {
                      const nextVal = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setEditPhone(nextVal);
                      if (previewFieldErrors.phone && /^0\d{9}$/.test(nextVal)) {
                        setPreviewFieldErrors((prev) => {
                          const copy = { ...prev };
                          delete copy.phone;
                          return copy;
                        });
                      }
                    }}
                    className={`w-full h-9 px-0 border-0 border-b rounded-none bg-transparent text-sm font-mono font-semibold text-[#1E3A8A] focus:outline-none ${
                      previewFieldErrors.phone
                        ? 'border-rose-500 bg-rose-50/30 focus:border-rose-600'
                        : 'border-slate-200 focus:border-[#1E3A8A]'
                    }`}
                  />
                  {previewFieldErrors.phone && (
                    <p id="edit-lead-phone-err" className="mt-1 text-xs text-rose-700 font-medium">
                      {previewFieldErrors.phone}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="edit-lead-contact-name"
                    className="block text-[13px] font-medium text-slate-700 mb-1"
                  >
                    Người liên hệ
                  </label>
                  <input
                    id="edit-lead-contact-name"
                    type="text"
                    value={editContactName}
                    onChange={(e) => setEditContactName(e.target.value)}
                    placeholder="Họ tên khách hàng..."
                    className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-lead-email"
                    className="block text-[13px] font-medium text-slate-700 mb-1"
                  >
                    Email
                  </label>
                  <input
                    id="edit-lead-email"
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="email@congty.vn"
                    className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-lead-company"
                    className="block text-[13px] font-medium text-slate-700 mb-1"
                  >
                    Đơn vị / Công ty
                  </label>
                  <input
                    id="edit-lead-company"
                    type="text"
                    value={editCompanyName}
                    onChange={(e) => setEditCompanyName(e.target.value)}
                    placeholder="Tên doanh nghiệp / đơn vị..."
                    className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <VietnamAddressFields
                  underlineStyle
                  idPrefix="edit-addr"
                  province={editProvince}
                  onProvinceChange={setEditProvince}
                  district={editDistrict}
                  onDistrictChange={setEditDistrict}
                  ward={editWard}
                  onWardChange={setEditWard}
                  installationAddress={editAddress}
                  onInstallationAddressChange={setEditAddress}
                />
              </div>
            </fieldset>

            {/* Nhóm 2: Nhu cầu & dự án */}
            <fieldset className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-white space-y-4">
              <legend className="font-bold text-slate-900 text-sm px-1">
                2. Nhu cầu &amp; dự án
              </legend>

              <div>
                <label
                  htmlFor="edit-lead-project"
                  className="block text-[13px] font-medium text-slate-700 mb-1"
                >
                  Tên công trình / Dự án
                </label>
                <input
                  id="edit-lead-project"
                  type="text"
                  value={editProjectName}
                  onChange={(e) => setEditProjectName(e.target.value)}
                  placeholder="VD: Hội trường UBND Q.1, Showroom..."
                  className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="edit-lead-product-search"
                    className="text-[13px] font-medium text-slate-700"
                  >
                    Sản phẩm quan tâm <span className="text-rose-600">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    {user?.roleCode === 'ADMIN' && (
                      <button
                        type="button"
                        onClick={onOpenProductCatalogModal}
                        className="px-2.5 py-1 rounded-md border border-blue-200 bg-white hover:bg-blue-50 text-[#1E3A8A] text-xs font-semibold transition"
                      >
                        + Quản lý danh mục
                      </button>
                    )}
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#1E3A8A] text-xs font-semibold">
                      Đã chọn {editProductIds.length + editCustomServiceItems.length}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {products
                    .filter((p) => editProductIds.includes(p.id))
                    .map((sel) => (
                      <span
                        key={sel.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#1E3A8A] text-xs font-medium"
                      >
                        <span>
                          {sel.productName
                            .replace(/^Khác\s*\(([^)]+)\)$/i, '$1 khác')
                            .replace(/\s*\([^)]*\)/g, '')
                            .trim()}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditProductIds((prev) => prev.filter((id) => id !== sel.id))
                          }
                          className="hover:text-rose-600 ml-0.5 font-bold"
                          title="Bỏ chọn sản phẩm này"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  {editCustomServiceItems.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium"
                    >
                      <span>{item}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditCustomServiceItems((prev) => prev.filter((x) => x !== item))
                        }
                        className="hover:text-rose-600 ml-0.5 font-bold"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-0 top-1/2 -translate-y-1/2" />
                  <input
                    id="edit-lead-product-search"
                    type="text"
                    value={editProductSearch}
                    onChange={(e) => setEditProductSearch(e.target.value)}
                    placeholder="Tìm nhanh sản phẩm để tick chọn..."
                    className="w-full h-9 pl-6 pr-2 border-0 border-b border-slate-200 rounded-none bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                {previewFieldErrors.products && (
                  <p className="text-xs text-rose-700 font-medium">{previewFieldErrors.products}</p>
                )}

                <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200/80 bg-slate-50/40 p-2.5 space-y-1.5">
                  {products
                    .filter((p) => {
                      const q = editProductSearch.trim().toLowerCase();
                      return q ? p.productName.toLowerCase().includes(q) : true;
                    })
                    .slice(0, 30)
                    .map((p) => {
                      const checked = editProductIds.includes(p.id);
                      const cleanName = p.productName
                        .replace(/^Khác\s*\(([^)]+)\)$/i, '$1 khác')
                        .replace(/\s*\([^)]*\)/g, '')
                        .trim();
                      return (
                        <label
                          key={p.id}
                          className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg border text-xs cursor-pointer ${
                            checked
                              ? 'bg-blue-50/80 border-blue-300 text-[#1E3A8A] font-semibold'
                              : 'bg-white border-slate-200/80 text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setEditProductIds((prev) =>
                                prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                              );
                            }}
                            className="w-4 h-4 accent-[#1E3A8A] rounded shrink-0"
                          />
                          <span>{cleanName}</span>
                        </label>
                      );
                    })}
                </div>

                <div className="flex gap-2">
                  <input
                    id="edit-lead-custom-service"
                    type="text"
                    value={editCustomServiceDraft}
                    onChange={(e) => setEditCustomServiceDraft(e.target.value)}
                    placeholder="Bổ sung sản phẩm / quy cách chưa có..."
                    className="flex-1 h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1E3A8A] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = editCustomServiceDraft.trim();
                      if (!trimmed) return;
                      setEditCustomServiceItems((prev) =>
                        prev.includes(trimmed) ? prev : [...prev, trimmed],
                      );
                      setEditCustomServiceDraft('');
                    }}
                    className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shrink-0"
                  >
                    + Bổ sung
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-lead-custom-note"
                  className="block text-[13px] font-medium text-slate-700 mb-1.5"
                >
                  Ghi chú kích thước / cấu hình kỹ thuật
                </label>
                <input
                  id="edit-lead-custom-note"
                  type="text"
                  value={editCustomProductNote}
                  onChange={(e) => setEditCustomProductNote(e.target.value)}
                  placeholder="VD: Kích thước 4m x 2.5m, lắp hội trường..."
                  className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </fieldset>

            {/* Nhóm 3: Nguồn khách hàng (Website chỉ hiển thị cho Team MKT / Admin) */}
            <fieldset className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-white space-y-4">
              <legend className="font-bold text-slate-900 text-sm px-1">
                3. Nguồn khách hàng
              </legend>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="block text-[12px] font-medium text-slate-500">Kênh liên hệ ban đầu</span>
                <span className="block text-sm font-semibold text-slate-900">
                  {sourceBreakdown.contactChannelLabel}
                </span>
                {sourceBreakdown.intakeReceiverNote && (
                  <span className="block text-[11px] text-slate-500">
                    {sourceBreakdown.intakeReceiverNote}
                  </span>
                )}
              </div>

              {canEditSourceWebsite && verifiedFormLocked ? (
                <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-1">
                  <span className="block text-[12px] font-medium text-emerald-800">
                    Website gửi form (đã xác minh từ hệ thống)
                  </span>
                  <span className="block text-sm font-semibold text-emerald-950">
                    {sourceBreakdown.verifiedFormDisplay}
                  </span>
                  <span className="block text-[11px] text-emerald-700">
                    Nguồn xác minh từ form / URL tiếp nhận được bảo vệ, không ghi đè.
                  </span>
                </div>
              ) : (
                <div className="space-y-3">
                  {canEditSourceWebsite && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="edit-lead-estimated-website"
                          className="text-[13px] font-medium text-slate-700"
                        >
                          Từ website nào đổ về (Team MKT bổ sung)
                        </label>
                        {!editSourceWebsite && (
                          <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                            Chờ MKT bổ sung
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { v: '', l: 'Chưa gắn web' },
                          { v: 'toantrung.com.vn', l: 'toantrung.com.vn' },
                          { v: 'bangled.vn', l: 'bangled.vn' },
                          { v: 'manhinhled.net.vn', l: 'manhinhled.net.vn' },
                          { v: 'bangdientu.com.vn', l: 'bangdientu.com.vn' },
                          { v: 'facebook.com', l: 'facebook.com' },
                        ].map((opt) => {
                          const active = editSourceWebsite === opt.v;
                          return (
                            <button
                              key={opt.l}
                              type="button"
                              onClick={() => setEditSourceWebsite(opt.v)}
                              className={`h-8 px-3 rounded-lg border text-xs font-semibold transition ${
                                active
                                  ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                                  : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300'
                              }`}
                            >
                              {opt.l}
                            </button>
                          );
                        })}
                      </div>
                      <select
                        id="edit-lead-estimated-website"
                        value={editSourceWebsite}
                        onChange={(e) => setEditSourceWebsite(e.target.value)}
                        className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                      >
                        <option value="">Chưa gắn website (để Team MKT bổ sung)</option>
                        <option value="toantrung.com.vn">toantrung.com.vn</option>
                        <option value="bangled.vn">bangled.vn</option>
                        <option value="manhinhled.net.vn">manhinhled.net.vn</option>
                        <option value="bangdientu.com.vn">bangdientu.com.vn</option>
                        <option value="facebook.com">facebook.com</option>
                      </select>
                    </>
                  )}

                  <div>
                    <label
                      htmlFor="edit-lead-self-source"
                      className="block text-[13px] font-medium text-slate-700 mb-1"
                    >
                      Nguồn ghi nhận / Ghi chú nguồn
                    </label>
                    <input
                      id="edit-lead-self-source"
                      type="text"
                      value={editSelfSource}
                      onChange={(e) => setEditSelfSource(e.target.value)}
                      placeholder="VD: Khách gọi hotline, giới thiệu..."
                      className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                </div>
              )}
            </fieldset>

            {/* Nhóm 4: Người phụ trách & theo dõi */}
            <fieldset className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-white space-y-4">
              <legend className="font-bold text-slate-900 text-sm px-1">
                4. Người phụ trách &amp; theo dõi
              </legend>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-slate-500 block">NVKD phụ trách</span>
                  <strong className="text-slate-900 text-sm">
                    {selectedLead.assignedSalesName || 'Chưa phân công'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Trạng thái hiện tại</span>
                  <strong className="text-slate-900 text-sm">
                    {PIPELINE_STATUS_LABELS[selectedLead.pipelineStatus]}
                  </strong>
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-lead-update-note"
                  className="block text-[13px] font-medium text-slate-700 mb-1.5"
                >
                  Ghi chú tư vấn / cập nhật
                </label>
                <input
                  id="edit-lead-update-note"
                  type="text"
                  value={editUpdateNote}
                  onChange={(e) => setEditUpdateNote(e.target.value)}
                  placeholder="VD: Đã gửi phương án sơ bộ qua Zalo..."
                  className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </fieldset>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onCloseModal}
                className="h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold transition"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="h-10 px-5 rounded-xl bg-[#1E3A8A] hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{submitting ? 'Đang lưu...' : 'Lưu cập nhật'}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="max-w-2xl mx-auto space-y-4">
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
              <h3 className="font-bold text-slate-900 text-sm border-b border-slate-100 pb-2">
                1. Khách hàng &amp; liên hệ
              </h3>
              <dl className="space-y-2 text-xs text-slate-700">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Số điện thoại:</dt>
                  <dd className="font-mono font-bold text-[#1E3A8A]">{selectedLead.phone}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Người liên hệ:</dt>
                  <dd className="font-semibold text-slate-900">
                    {selectedLead.contactName || 'Chưa cập nhật'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Đơn vị / Công ty:</dt>
                  <dd className="font-semibold text-slate-900">
                    {selectedLead.companyName || 'Chưa cập nhật'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Địa chỉ lắp đặt:</dt>
                  <dd className="font-semibold text-right">{formatLeadLocationLabel(selectedLead)}</dd>
                </div>
              </dl>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
              <h3 className="font-bold text-slate-900 text-sm border-b border-slate-100 pb-2">
                2. Nhu cầu &amp; dự án
              </h3>
              <p className="text-xs font-semibold text-[#1E3A8A]">
                {selectedLead.projectName || 'Chưa có tên dự án cụ thể'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {selectedLead.products.map((p) => (
                  <span
                    key={p.id}
                    className="px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200/80 text-[#1E3A8A] font-medium text-xs"
                  >
                    {p.productName}
                  </span>
                ))}
              </div>
              {selectedLead.customProductNote && (
                <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-200/80">
                  {selectedLead.customProductNote}
                </p>
              )}
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
              <h3 className="font-bold text-slate-900 text-sm border-b border-slate-100 pb-2">
                3. Nguồn &amp; kênh liên hệ
              </h3>
              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Kênh liên hệ:</dt>
                  <dd className="font-semibold text-slate-900">
                    {sourceBreakdown.contactChannelLabel}
                    {sourceBreakdown.intakeReceiverNote && (
                      <span className="block text-[11px] font-normal text-slate-500 text-right">
                        {sourceBreakdown.intakeReceiverNote}
                      </span>
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Website gửi form:</dt>
                  <dd className="font-semibold text-slate-900">{sourceBreakdown.verifiedFormDisplay}</dd>
                </div>
                {sourceBreakdown.estimatedViewedWebsite && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Website khách có thể đã xem:</dt>
                    <dd className="text-right">
                      <span className="font-semibold text-slate-900">
                        {sourceBreakdown.estimatedViewedWebsite}
                      </span>{' '}
                      <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                        Ước tính
                      </span>
                      {sourceBreakdown.estimatedBasis && (
                        <span className="block text-[11px] text-slate-500 mt-0.5">
                          Căn cứ: {sourceBreakdown.estimatedBasis}
                        </span>
                      )}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5 text-xs">
              <h3 className="font-bold text-slate-900 text-sm border-b border-slate-100 pb-2">
                4. Người phụ trách &amp; tiến độ
              </h3>
              <div className="flex justify-between">
                <span className="text-slate-500">Trạng thái:</span>
                <span className="font-semibold text-slate-900">
                  {PIPELINE_STATUS_LABELS[selectedLead.pipelineStatus]}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">NVKD phụ trách:</span>
                <span className="font-semibold text-slate-900">
                  {selectedLead.assignedSalesName || 'Chưa phân công'}
                </span>
              </div>
              {(selectedLead.pipelineStatus === 'lost' || selectedLead.lostReason) && (
                <div className="p-2.5 rounded-lg bg-rose-50/80 border border-rose-200 text-rose-900">
                  <span className="block text-[11px] font-bold uppercase text-rose-700">
                    Lý do thất bại
                  </span>
                  <span className="mt-0.5 block font-medium">
                    {selectedLead.lostReason || 'Chưa ghi nhận lý do thất bại'}
                  </span>
                </div>
              )}
            </div>
          </div>
        )
      ) : canEditSelectedLead ? (
        <form onSubmit={(e) => void onUpdateLeadInfo(e)} className="space-y-4">
          <div className="space-y-4">
          {/* 1. KHỐI TRÊN: Thông tin Khách hàng & Công trình */}
          <div className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-white space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <span className="font-bold text-slate-900 text-base">
                1. Thông tin Khách hàng &amp; Địa điểm Công trình
              </span>
              <span className="text-xs text-slate-400">
                Phiên bản v{selectedLead.version}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">
                  Số điện thoại (10 số) *
                </label>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  inputMode="numeric"
                  pattern="0[0-9]{9}"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm font-mono font-semibold text-[#1E3A8A] focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">
                  Người liên hệ
                </label>
                <input
                  type="text"
                  value={editContactName}
                  onChange={(e) => setEditContactName(e.target.value)}
                  placeholder="Họ tên khách hàng..."
                  className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  placeholder="email@congty.vn"
                  className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">
                  Đơn vị / Công ty
                </label>
                <input
                  type="text"
                  value={editCompanyName}
                  onChange={(e) => setEditCompanyName(e.target.value)}
                  placeholder="Tên doanh nghiệp / đơn vị..."
                  className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">
                  Tên công trình / Dự án cụ thể
                </label>
                <input
                  type="text"
                  value={editProjectName}
                  onChange={(e) => setEditProjectName(e.target.value)}
                  placeholder="VD: Hội trường UBND Q.1, Showroom Toyota Thủ Đức..."
                  className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                />
                <span className="block text-[11px] text-slate-400 mt-1">
                  Tên công trình dùng kiểm tra trùng dự án; chủng loại SP tick chọn ở khối bên dưới.
                </span>
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1">
                  Nguồn dự án *
                </label>
                <select
                  value={
                    !editSelfSource ||
                    editSelfSource === 'Nhập tay' ||
                    editSelfSource === 'Chưa xác định'
                      ? selectedLead.contactChannel === 'zalo'
                        ? 'Zalo'
                        : selectedLead.contactChannel === 'form_web'
                          ? 'Website Toàn Trung'
                          : 'SĐT / Hotline'
                      : editSelfSource
                  }
                  onChange={(e) => setEditSelfSource(e.target.value)}
                  className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                >
                  <option value="SĐT / Hotline">SĐT / Hotline</option>
                  <option value="Zalo">Zalo</option>
                  <option value="Website Toàn Trung">Website Toàn Trung</option>
                  <option value="Fanpage Facebook">Fanpage Facebook</option>
                  <option value="Email Dự án">Email Dự án</option>
                  <option value="Khách cũ / Giới thiệu">Khách cũ / Giới thiệu</option>
                  <option value="Hồ sơ Đấu thầu">Hồ sơ Đấu thầu</option>
                </select>
              </div>

              <VietnamAddressFields
                underlineStyle
                province={editProvince}
                onProvinceChange={setEditProvince}
                district={editDistrict}
                onDistrictChange={setEditDistrict}
                ward={editWard}
                onWardChange={setEditWard}
                installationAddress={editAddress}
                onInstallationAddressChange={setEditAddress}
              />
            </div>
          </div>

          {/* 2. KHỐI DƯỚI: Khối Sản phẩm quan tâm & Ghi chú (xếp dọc thoáng, không cắt chữ) */}
          <div className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-white space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#1E3A8A]" />
                <span className="font-bold text-slate-900 text-base">
                  2. Sản phẩm quan tâm *
                </span>
              </div>
              <div className="flex items-center gap-2">
                {user?.roleCode === 'ADMIN' && (
                  <button
                    type="button"
                    onClick={onOpenProductCatalogModal}
                    className="px-2.5 py-1 rounded-md border border-blue-200 bg-white hover:bg-blue-50 text-[#1E3A8A] text-xs font-bold transition"
                  >
                    + Quản lý danh mục
                  </button>
                )}
                <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#1E3A8A] text-xs font-bold">
                  Đã chọn {editProductIds.length + editCustomServiceItems.length} sản phẩm
                </span>
              </div>
            </div>

            {/* Thanh tìm kiếm sản phẩm + Các thẻ sản phẩm đã chọn */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="relative w-full sm:w-80 shrink-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={editProductSearch}
                  onChange={(e) => setEditProductSearch(e.target.value)}
                  placeholder="Tìm sản phẩm (ví dụ: Màn hình LED, Bảng điện tử...)"
                  className="w-full h-8 pl-8 pr-7 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                />
                {editProductSearch && (
                  <button
                    type="button"
                    onClick={() => setEditProductSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-bold"
                  >
                    ×
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {products
                  .filter((p) => editProductIds.includes(p.id))
                  .map((sel) => (
                    <span
                      key={sel.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#1E3A8A] text-xs font-semibold"
                    >
                      <span>
                        {sel.productName
                          .replace(/^Khác\s*\(([^)]+)\)$/i, '$1 khác')
                          .replace(/\s*\([^)]*\)/g, '')
                          .trim()}
                      </span>
                      {editProductIds.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditProductIds((prev) => prev.filter((id) => id !== sel.id))
                          }
                          className="hover:text-rose-600 ml-0.5 font-bold"
                          title="Bỏ chọn sản phẩm này"
                        >
                          ×
                        </button>
                      )}
                    </span>
                  ))}
                {editCustomServiceItems.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditCustomServiceItems((prev) => prev.filter((x) => x !== item))
                      }
                      className="hover:text-rose-600 ml-0.5 font-bold"
                      title="Xóa mục này"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Bố cục 2 cột: Cột trái chọn nhóm -> Cột phải sổ sản phẩm của nhóm */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start pt-1">
              {(() => {
                const getGroupKey = (p: ProductCatalogDto): string => {
                  if (p.categoryGroup && p.categoryGroup.trim()) return p.categoryGroup.trim();
                  if (p.category === 'MAN_HINH_LED') return 'led_screen';
                  if (p.category === 'BANG_DIEN_TU') return 'electronic_board';
                  return 'other';
                };
                const defaultLabels: Record<string, string> = {
                  led_screen: 'Màn hình LED',
                  electronic_board: 'Bảng điện tử & Hiển thị số',
                  other: 'Dịch vụ / Nhu cầu khác',
                };
                const groupMap = new Map<
                  string,
                  { groupKey: string; title: string; count: number; selectedCount: number }
                >();
                const coreOrder = ['led_screen', 'electronic_board', 'other'];
                for (const k of coreOrder) {
                  groupMap.set(k, {
                    groupKey: k,
                    title: defaultLabels[k] || k,
                    count: 0,
                    selectedCount: 0,
                  });
                }
                for (const p of products) {
                  const k = getGroupKey(p);
                  const entry = groupMap.get(k) || {
                    groupKey: k,
                    title: p.categoryGroupLabel || defaultLabels[k] || k,
                    count: 0,
                    selectedCount: 0,
                  };
                  if (p.categoryGroupLabel && p.categoryGroupLabel.trim()) {
                    entry.title = p.categoryGroupLabel.trim();
                  }
                  entry.count += 1;
                  if (editProductIds.includes(p.id)) entry.selectedCount += 1;
                  groupMap.set(k, entry);
                }
                const groupList = Array.from(groupMap.values()).filter(
                  (g) => g.count > 0 || coreOrder.includes(g.groupKey),
                );

                const filteredProducts = products.filter((p) => {
                  const q = editProductSearch.trim().toLowerCase();
                  if (q) {
                    return p.productName.toLowerCase().includes(q);
                  }
                  return getGroupKey(p) === editActiveProductGroup;
                });

                const addCustomService = () => {
                  const trimmed = editCustomServiceDraft.trim();
                  if (!trimmed) return;
                  setEditCustomServiceItems((prev) =>
                    prev.includes(trimmed) ? prev : [...prev, trimmed],
                  );
                  const khacProd = products.find((p) => p.category === 'KHAC');
                  if (khacProd) {
                    setEditProductIds((prev) =>
                      prev.includes(khacProd.id) ? prev : [...prev, khacProd.id],
                    );
                  }
                  setEditCustomServiceDraft('');
                };

                return (
                  <>
                    <div className="sm:col-span-4 flex flex-col gap-1">
                      {groupList.map((cat) => {
                        const isActive =
                          !editProductSearch.trim() && editActiveProductGroup === cat.groupKey;
                        return (
                          <button
                            key={cat.groupKey}
                            type="button"
                            onClick={() => {
                              setEditProductSearch('');
                              setEditActiveProductGroup(cat.groupKey);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-lg text-xs transition flex items-center justify-between gap-1.5 ${
                              isActive
                                ? 'bg-blue-50/90 text-[#1E3A8A] font-bold border-l-4 border-l-[#2563EB]'
                                : 'text-slate-700 hover:bg-slate-50 font-medium'
                            }`}
                          >
                            <span className="truncate">{cat.title}</span>
                            <span className="inline-flex items-center gap-1 shrink-0">
                              {cat.selectedCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded-full bg-[#2563EB] text-white text-[10px] font-bold leading-none">
                                  {cat.selectedCount}
                                </span>
                              )}
                              <span className="text-[11px] text-slate-400">({cat.count})</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="sm:col-span-8 p-3 rounded-xl border border-slate-200/90 bg-slate-50/40 space-y-2.5">
                      <div className="text-[11px] text-slate-500">
                        Tick chọn nhiều sản phẩm cùng lúc (trong cùng nhóm hoặc khác nhóm).
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {filteredProducts.length === 0 ? (
                          <div className="col-span-full p-5 rounded-xl border border-dashed border-slate-300 bg-white text-center space-y-2.5">
                            <p className="text-sm font-medium text-slate-600">
                              Không tìm thấy sản phẩm nào khớp với từ khóa &ldquo;{editProductSearch.trim()}&rdquo;.
                            </p>
                            <button
                              type="button"
                              onClick={() => setEditProductSearch('')}
                              className="h-8 px-3.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#1E3A8A] text-xs font-bold transition"
                            >
                              Xóa từ khóa tìm kiếm
                            </button>
                          </div>
                        ) : (
                          filteredProducts.map((p) => {
                            const checked = editProductIds.includes(p.id);
                            const cleanName = p.productName
                              .replace(/^Khác\s*\(([^)]+)\)$/i, '$1 khác')
                              .replace(/\s*\([^)]*\)/g, '')
                              .trim();
                            return (
                              <label
                                key={p.id}
                                className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-[13px] leading-snug cursor-pointer select-none transition ${
                                  checked
                                    ? 'bg-blue-50/80 border-blue-300 text-[#1E3A8A] font-semibold'
                                    : 'bg-white border-slate-200/80 text-slate-700 hover:border-slate-300'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    setEditProductIds((prev) =>
                                      prev.includes(p.id)
                                        ? prev.length > 1 || editCustomServiceItems.length > 0
                                          ? prev.filter((id) => id !== p.id)
                                          : prev
                                        : [...prev, p.id],
                                    );
                                  }}
                                  className="w-4 h-4 accent-[#2563EB] rounded cursor-pointer shrink-0"
                                />
                                <span className="break-words">{cleanName}</span>
                              </label>
                            );
                          })
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-200/80 flex gap-2">
                        <input
                          type="text"
                          value={editCustomServiceDraft}
                          onChange={(e) => setEditCustomServiceDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                              addCustomService();
                            }
                          }}
                          placeholder="Bổ sung sản phẩm / quy cách chưa có trong danh mục..."
                          className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-amber-300 bg-white text-sm text-slate-800 focus:border-[#1E3A8A] outline-none"
                        />
                        <button
                          type="button"
                          onClick={addCustomService}
                          className="h-9 px-3.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 transition"
                        >
                          <span>+ Bổ sung</span>
                        </button>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Ghi chú kích thước / cấu hình kỹ thuật
                </label>
                <input
                  type="text"
                  value={editCustomProductNote}
                  onChange={(e) => setEditCustomProductNote(e.target.value)}
                  placeholder="VD: Kích thước 4m x 2.5m, lắp hội trường..."
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Ghi chú tư vấn
                </label>
                <input
                  type="text"
                  value={editUpdateNote}
                  onChange={(e) => setEditUpdateNote(e.target.value)}
                  placeholder="VD: Đã gửi phương án sơ bộ qua Zalo..."
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>
          </div>
          </div>

          {/* Thanh Lưu cố định gọn gàng */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCloseModal}
              className="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold transition"
            >
              Đóng
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-5 rounded-xl bg-[#1E3A8A] hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>{submitting ? 'Đang lưu...' : 'Lưu cập nhật'}</span>
            </button>
          </div>
        </form>
      ) : (
        /* Chế độ Chỉ xem gọn gàng (UC01 3.2) */
        <div className="space-y-3.5">
          <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-2.5">
            <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
              <span className="font-bold text-[#1E3A8A] text-sm">
                1. Thông tin Nguồn, Chiến dịch, Thiết bị &amp; Địa chỉ
              </span>
              <span className="px-2 py-0.5 rounded bg-white border border-emerald-200 text-[11px] font-semibold text-emerald-800">
                Website: {selectedLead.sourceWebsite || 'Chưa xác định website'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-slate-700">
              <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                <span className="text-slate-500 block">Website tạo Lead:</span>
                <strong className="text-emerald-800">
                  {selectedLead.sourceWebsite || 'Chưa xác định website'}
                </strong>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                <span className="text-slate-500 block">Kênh liên hệ &amp; Cách tiếp nhận:</span>
                <strong className="text-slate-900">
                  {CONTACT_CHANNEL_LABELS[selectedLead.contactChannel]} ·{' '}
                  {selectedLead.tracking?.intakeProvider === 'gmail_sync'
                    ? `Gmail Auto-Sync${selectedLead.tracking.intakeAccountKey ? ` (${selectedLead.tracking.intakeAccountKey})` : ''}`
                    : selectedLead.tracking?.intakeProvider === 'website_webhook'
                      ? 'Website Webhook'
                      : selectedLead.tracking?.intakeProvider === 'google_lead_form'
                        ? 'Google Lead Form'
                        : 'Nhập tay'}
                </strong>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                <span className="text-slate-500 block">Nguồn Marketing / Chiến dịch:</span>
                <strong className="text-[#1E3A8A]">
                  {selectedLead.tracking?.marketingSource || 'Chưa xác định'}
                  {selectedLead.tracking?.campaignName || selectedLead.tracking?.utmCampaign
                    ? ` · ${selectedLead.tracking?.campaignName || selectedLead.tracking?.utmCampaign}`
                    : ''}
                </strong>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-slate-200/80 sm:col-span-2">
                <span className="text-slate-500 block">Trang gửi yêu cầu (URL) &amp; GCLID:</span>
                <strong className="font-mono text-slate-800 break-all">
                  {selectedLead.tracking?.landingPageUrl || 'Chưa ghi nhận URL trang gửi'}
                  {selectedLead.tracking?.gclid ? ` · GCLID: ${selectedLead.tracking.gclid}` : ''}
                </strong>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                <span className="text-slate-500 block">Thời gian khách liên hệ:</span>
                <strong className="font-mono text-slate-900">
                  {new Date(selectedLead.contactedAt).toLocaleString('vi-VN')}
                </strong>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-slate-200/80 sm:col-span-3">
                <span className="text-slate-500 block">Thiết bị &amp; Khu vực địa lý:</span>
                <strong className="text-slate-900">
                  {selectedLead.tracking?.deviceType || 'Mọi thiết bị'} ·{' '}
                  {formatLeadLocationLabel(selectedLead)}
                </strong>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="font-bold text-slate-900 text-sm">Hồ sơ khách hàng</span>
                <span className="font-mono text-slate-400 text-xs">
                  {new Date(selectedLead.contactedAt).toLocaleDateString('vi-VN')}
                </span>
              </div>
              <div className="space-y-1.5 text-xs text-slate-700">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Số điện thoại:</span>
                  <span className="font-mono font-bold text-[#1E3A8A]">{selectedLead.phone}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Người liên hệ:</span>
                  <span className="font-semibold text-slate-900">
                    {selectedLead.contactName || 'Chưa cập nhật'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Đơn vị / Công ty:</span>
                  <span className="font-semibold text-slate-900">
                    {selectedLead.companyName || 'Chưa cập nhật'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Tên dự án:</span>
                  <span className="font-semibold text-[#1E3A8A]">
                    {selectedLead.projectName || 'Chưa có'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-500 shrink-0">Địa chỉ lắp đặt:</span>
                  <span className="font-semibold text-right">
                    {formatLeadLocationLabel(selectedLead)}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="font-bold text-slate-900 text-sm">Sản phẩm &amp; Theo dõi</span>
                {selectedHorizon.key !== 'none' && (
                  <span
                    className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${selectedHorizon.badgeClass}`}
                  >
                    {selectedHorizon.shortLabel}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {selectedLead.products.map((p) => (
                  <span
                    key={p.id}
                    className="px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200/80 text-[#1E3A8A] font-medium text-xs"
                  >
                    {p.productName}
                  </span>
                ))}
              </div>
              {selectedLead.customProductNote && (
                <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-200/80">
                  {selectedLead.customProductNote}
                </p>
              )}

              {/* Tiến độ Pipeline & Lý do thất bại riêng biệt trong chi tiết chỉ đọc (UC02-9a) */}
              <div className="pt-2 border-t border-slate-100 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">Tiến độ Pipeline:</span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-semibold text-slate-800">
                    {PIPELINE_STATUS_LABELS[selectedLead.pipelineStatus]}
                  </span>
                </div>
                {selectedLead.quoteSentAt && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Hoàn thành gửi BG (realtime):</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {new Date(selectedLead.quoteSentAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                )}
                {(selectedLead.pipelineStatus === 'won' || selectedLead.pipelineStatus === 'lost') &&
                  (selectedLead.closedAt || selectedLead.statusChangedAt) && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">
                        {selectedLead.pipelineStatus === 'won'
                          ? 'Thời điểm Chốt (realtime):'
                          : 'Thời điểm Thất bại (realtime):'}
                      </span>
                      <span className="font-mono font-semibold text-slate-800">
                        {new Date(
                          selectedLead.closedAt || selectedLead.statusChangedAt!,
                        ).toLocaleString('vi-VN')}
                      </span>
                    </div>
                  )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500">NVKD phụ trách:</span>
                  <span className="font-semibold text-slate-900">
                    {selectedLead.assignedSalesName || 'Chưa phân công'}
                  </span>
                </div>
                {(selectedLead.pipelineStatus === 'lost' || selectedLead.lostReason) && (
                  <div className="p-2.5 rounded-lg bg-rose-50/80 border border-rose-200 text-rose-900">
                    <span className="block text-[11px] font-bold uppercase tracking-wide text-rose-700">
                      Lý do thất bại
                    </span>
                    <span className="mt-0.5 block font-medium">
                      {selectedLead.lostReason || 'Chưa ghi nhận lý do thất bại'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
