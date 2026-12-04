'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crown,
  ExternalLink,
  Eye,
  FileText,
  FolderPlus,
  History,
  Layers,
  MapPin,
  Phone,
  Plus,
  Search,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CreateManualLeadSchema,
  PIPELINE_STATUS_LABELS,
  composeLeadDistrictField,
  inferAreaTypeFromProvince,
  splitLeadDistrictField,
  type LeadItemDto,
  type ProductCatalogDto,
  type SalesAssigneeOptionDto,
} from '@toantrung/contracts';
import { apiRequest } from '@/core/http/client';
import { VietnamAddressFields } from './VietnamAddressFields';
import { formatCompactLeadCode } from './leads-helpers';

interface ProductCheckboxGridProps {
  products: ProductCatalogDto[];
  selectedIds: number[];
  onToggleProduct: (id: number) => void;
  customItems: string[];
  onAddCustomItem: (item: string) => void;
  onRemoveCustomItem: (item: string) => void;
  searchInputId?: string;
}

const CATEGORY_META: Record<
  ProductCatalogDto['category'],
  { title: string; badge: string; badgeClass: string }
> = {
  MAN_HINH_LED: {
    title: 'Màn hình LED Indoor & Outdoor',
    badge: 'LED Screen',
    badgeClass: 'bg-blue-50 text-[#1E3A8A] border-blue-200',
  },
  BANG_DIEN_TU: {
    title: 'Bảng điện tử & Hiển thị chuyên dụng',
    badge: 'Bảng điện tử',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  KHAC: {
    title: 'Khung giá đỡ, Cabin & Dịch vụ khác',
    badge: 'Dịch vụ / Khác',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

const STATUS_BADGE_MAP: Record<string, string> = {
  new_lead: 'bg-blue-100 text-blue-900 border border-blue-200',
  quoting: 'bg-amber-100 text-amber-900 border border-amber-200',
  quote_sent: 'bg-purple-100 text-purple-900 border border-purple-200',
  won: 'bg-emerald-100 text-emerald-900 border border-emerald-300',
  lost: 'bg-slate-100 text-slate-700 border border-slate-200',
};

const UNIFIED_LEAD_SOURCES: Array<{
  label: string;
  channel: 'hotline' | 'zalo' | 'email' | 'form_web';
  sourceWebsite?: string;
}> = [
  { label: 'SĐT / Hotline', channel: 'hotline' },
  { label: 'Zalo', channel: 'zalo' },
  { label: 'Website Toàn Trung (toantrung.com.vn)', channel: 'form_web', sourceWebsite: 'toantrung.com.vn' },
  { label: 'Website Bảng LED (bangled.vn)', channel: 'form_web', sourceWebsite: 'bangled.vn' },
  { label: 'Google Ads', channel: 'form_web' },
  { label: 'Fanpage Facebook', channel: 'zalo' },
  { label: 'Email Dự án', channel: 'email' },
  { label: 'Khách cũ / Giới thiệu', channel: 'hotline' },
  { label: 'Hồ sơ Đấu thầu', channel: 'email' },
];

const DEFAULT_GROUP_LABELS: Record<string, string> = {
  led_screen: 'Màn hình LED',
  electronic_board: 'Bảng điện tử & Hiển thị số',
  other: 'Dịch vụ / Nhu cầu khác',
};

function resolveProductGroupKey(p: ProductCatalogDto): string {
  if (p.categoryGroup && p.categoryGroup.trim()) return p.categoryGroup.trim();
  if (p.category === 'MAN_HINH_LED') return 'led_screen';
  if (p.category === 'BANG_DIEN_TU') return 'electronic_board';
  return 'other';
}

function cleanProductLabel(name: string): string {
  return name
    .replace(/^Khác\s*\(([^)]+)\)$/i, '$1 khác')
    .replace(/\s*\([^)]*\)/g, '')
    .trim();
}

/**
 * Isolated memoized 3-column product grid synchronized with Lead Detail Modal.
 */
const ProductCheckboxGrid = memo(function ProductCheckboxGrid({
  products,
  selectedIds,
  onToggleProduct,
  customItems,
  onAddCustomItem,
  onRemoveCustomItem,
  searchInputId,
}: ProductCheckboxGridProps) {
  const [activeGroupKey, setActiveGroupKey] = useState<string>('led_screen');
  const [productSearch, setProductSearch] = useState('');
  const [customDraft, setCustomDraft] = useState('');

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const handleCommitCustom = () => {
    const trimmed = customDraft.trim();
    if (!trimmed) return;
    onAddCustomItem(trimmed);
    setCustomDraft('');
  };

  const categoryDefs = useMemo(() => {
    const map = new Map<string, { groupKey: string; title: string; count: number; selectedCount: number }>();
    const coreOrder = ['led_screen', 'electronic_board', 'other'];
    for (const k of coreOrder) {
      map.set(k, {
        groupKey: k,
        title: DEFAULT_GROUP_LABELS[k] || k,
        count: 0,
        selectedCount: 0,
      });
    }
    for (const p of products) {
      const k = resolveProductGroupKey(p);
      const existing = map.get(k) || {
        groupKey: k,
        title: p.categoryGroupLabel || DEFAULT_GROUP_LABELS[k] || k,
        count: 0,
        selectedCount: 0,
      };
      if (p.categoryGroupLabel && p.categoryGroupLabel.trim()) {
        existing.title = p.categoryGroupLabel.trim();
      }
      existing.count += 1;
      if (selectedSet.has(p.id)) existing.selectedCount += 1;
      map.set(k, existing);
    }
    return Array.from(map.values()).filter((g) => g.count > 0 || coreOrder.includes(g.groupKey));
  }, [products, selectedSet]);

  const visibleProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (q) {
        return cleanProductLabel(p.productName).toLowerCase().includes(q);
      }
      return resolveProductGroupKey(p) === activeGroupKey;
    });
  }, [products, activeGroupKey, productSearch]);

  return (
    <div className="p-4 rounded-xl border border-slate-200/90 bg-white space-y-3">
      {/* Header: Sản phẩm quan tâm + Đã chọn N sản phẩm */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#1E3A8A]" />
          <span className="font-bold text-slate-900 text-sm">Sản phẩm quan tâm *</span>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#1E3A8A] text-xs font-bold">
          Đã chọn {selectedIds.length + customItems.length} sản phẩm
        </span>
      </div>

      {/* Thanh tìm sản phẩm + Các thẻ sản phẩm đã chọn */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative w-full sm:w-80 shrink-0">
          <input
            id={searchInputId}
            type="text"
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
            placeholder="Tìm sản phẩm (ví dụ: Màn hình LED, Bảng điện tử...)"
            className="w-full h-8 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
          />
          {productSearch && (
            <button
              type="button"
              onClick={() => setProductSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-bold"
            >
              ×
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {products
            .filter((p) => selectedSet.has(p.id))
            .map((sel) => (
              <span
                key={sel.id}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#1E3A8A] text-xs font-semibold"
              >
                <span>{cleanProductLabel(sel.productName)}</span>
                {selectedIds.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onToggleProduct(sel.id)}
                    className="hover:text-rose-600 ml-0.5 font-bold"
                    title="Bỏ chọn"
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          {customItems.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold"
            >
              <span>{item}</span>
              <button
                type="button"
                onClick={() => onRemoveCustomItem(item)}
                className="hover:text-rose-600 ml-0.5 font-bold"
                title="Xóa mục này"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* Bố cục 2 cột: Cột trái chọn nhóm (Bấm mục nào sổ mục đó ra bên phải) */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start pt-1">
        {/* Cột trái: Danh mục nhóm */}
        <div className="sm:col-span-4 flex flex-col gap-1">
          {categoryDefs.map((cat) => {
            const isActive = !productSearch.trim() && activeGroupKey === cat.groupKey;
            return (
              <button
                key={cat.groupKey}
                type="button"
                onClick={() => {
                  setProductSearch('');
                  setActiveGroupKey(cat.groupKey);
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

        {/* Cột phải: Chỉ hiển thị các sản phẩm của mục đang chọn (Hỗ trợ chọn nhiều sản phẩm cùng lúc) */}
        <div className="sm:col-span-8 p-3 rounded-xl border border-slate-200/90 bg-slate-50/40 space-y-2.5">
          <div className="text-[11px] text-slate-500">
            Có thể tick chọn nhiều sản phẩm trong cùng nhóm hoặc khác nhóm.
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {visibleProducts.length === 0 ? (
              <div className="col-span-full p-5 rounded-xl border border-dashed border-slate-300 bg-white text-center space-y-2.5">
                <p className="text-sm font-medium text-slate-600">
                  Không tìm thấy sản phẩm nào khớp với từ khóa &ldquo;{productSearch.trim()}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => setProductSearch('')}
                  className="h-8 px-3.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#1E3A8A] text-xs font-bold transition"
                >
                  Xóa từ khóa tìm kiếm
                </button>
              </div>
            ) : (
              visibleProducts.map((p) => {
                const checked = selectedSet.has(p.id);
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
                      onChange={() => onToggleProduct(p.id)}
                      className="w-4 h-4 accent-[#2563EB] rounded cursor-pointer shrink-0"
                    />
                    <span className="break-words">{cleanProductLabel(p.productName)}</span>
                  </label>
                );
              })
            )}
          </div>

          <div className="pt-2 border-t border-slate-200/80 flex gap-1.5">
            <input
              type="text"
              value={customDraft}
              onChange={(e) => setCustomDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                  handleCommitCustom();
                }
              }}
              placeholder="Bổ sung sản phẩm / quy cách chưa có trong danh mục..."
              className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-amber-300 bg-white text-xs text-slate-800 focus:border-[#1E3A8A] outline-none"
            />
            <button
              type="button"
              onClick={handleCommitCustom}
              className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Bổ sung</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});

interface ManualLeadModalProps {
  open: boolean;
  onClose: () => void;
  products: ProductCatalogDto[];
  salesOptions: SalesAssigneeOptionDto[];
  existingLeads?: LeadItemDto[];
  onOpenExistingLead?: (leadId: number) => void;
  currentUserId?: number;
  csrfToken?: string;
  previewMode?: boolean;
  onCreatedSuccess: (
    leadCode: string,
    assignedMsg: string,
    transferMeta?: {
      leadId: number;
      leadCode: string;
      targetSalesName: string;
      reason: string;
      label: string;
    },
  ) => Promise<void>;
}

function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('84') && digits.length >= 10) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function ManualLeadModal({
  open,
  onClose,
  products,
  salesOptions,
  existingLeads = [],
  onOpenExistingLead,
  currentUserId,
  csrfToken,
  previewMode = false,
  onCreatedSuccess,
}: ManualLeadModalProps) {
  // Uncontrolled form refs for zero-lag 60fps typing
  const formRef = useRef<HTMLFormElement | null>(null);
  const [selectedSource, setSelectedSource] = useState<string>('SĐT / Hotline');
  const [websiteSelect, setWebsiteSelect] = useState<string>('');
  const [customWebsiteInput, setCustomWebsiteInput] = useState<string>('');
  const [sourceConfidence, setSourceConfidence] = useState<
    'ga4_matched' | 'customer_reported' | 'unknown'
  >('customer_reported');
  const [ga4Suggestions, setGa4Suggestions] = useState<
    Array<{
      sourceWebsite: string;
      eventType: 'contact_click' | 'form_submit_success' | 'product_view';
      pageUrl: string | null;
      occurredAt: string;
      minutesAgo: number;
    }>
  >([]);
  const [province, setProvince] = useState<string>('TP. Hồ Chí Minh');
  const [district, setDistrict] = useState<string>('');
  const [ward, setWard] = useState<string>('');
  const [installationAddress, setInstallationAddress] = useState<string>('');
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([1]);
  const [customServiceItems, setCustomServiceItems] = useState<string[]>([]);
  const [tickReassign, setTickReassign] = useState(false);
  const [reassignSalesId, setReassignSalesId] = useState<number | ''>('');
  const [reassignCustomReason, setReassignCustomReason] = useState<string>('');
  const [tickSuspect, setTickSuspect] = useState(false);
  const [suspectReason, setSuspectReason] = useState<string>('');
  const [livePhone, setLivePhone] = useState('');
  const [liveCompany, setLiveCompany] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [estimatedBasis, setEstimatedBasis] = useState<string>('Nhận định của Marketing khi tiếp nhận');
  const [previewLeadId, setPreviewLeadId] = useState<number | null>(null);
  const [leadActionChoice, setLeadActionChoice] = useState<'create_new' | 'work_on_existing'>('create_new');
  const [targetExistingLeadId, setTargetExistingLeadId] = useState<number | null>(null);
  const [feedbackNote, setFeedbackNote] = useState<string | null>(null);

  const focusFieldById = useCallback((id: string) => {
    requestAnimationFrame(() => {
      const el = document.getElementById(id) as HTMLElement | null;
      if (el) {
        el.focus({ preventScroll: true });
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  }, []);

  const inheritCustomerInfo = useCallback((lead: LeadItemDto) => {
    if (!formRef.current) return;
    const form = formRef.current;
    const elements = form.elements as unknown as Record<string, HTMLInputElement | HTMLSelectElement>;
    if (lead.phone && elements.phone) {
      elements.phone.value = lead.phone;
      setLivePhone(lead.phone);
    }
    if (lead.contactName && elements.contactName) {
      elements.contactName.value = lead.contactName;
    }
    if (lead.companyName && elements.companyName) {
      elements.companyName.value = lead.companyName;
      setLiveCompany(lead.companyName);
    }
    if (lead.email && elements.email) {
      elements.email.value = lead.email;
    }
    if (lead.province) {
      setProvince(lead.province);
    } else if (lead.areaType === 'hcm') {
      setProvince('TP. Hồ Chí Minh');
    }
    if (lead.hcmDistrict) {
      const split = splitLeadDistrictField(lead.hcmDistrict);
      setWard(split.ward);
      setDistrict(split.district);
    }
    if (lead.installationAddress) {
      setInstallationAddress(lead.installationAddress);
    }
    if (lead.products && lead.products.length > 0) {
      setSelectedProductIds(lead.products.map((p) => p.id));
    }
  }, []);

  useEffect(() => {
    if (!open) {
      setLivePhone('');
      setLiveCompany('');
      setPreviewLeadId(null);
      setLeadActionChoice('create_new');
      setTargetExistingLeadId(null);
      setFeedbackNote(null);
      setProvince('TP. Hồ Chí Minh');
      setDistrict('');
      setWard('');
      setInstallationAddress('');
      setSelectedSource('SĐT / Hotline');
      setWebsiteSelect('');
      setCustomWebsiteInput('');
      setSourceConfidence('customer_reported');
      setTickReassign(false);
      setReassignSalesId('');
      setReassignCustomReason('');
      setTickSuspect(false);
      setSuspectReason('');
      setFieldErrors({});
      setValidationError(null);
      setEstimatedBasis('Nhận định của Marketing khi tiếp nhận');
      return;
    }

    let active = true;
    apiRequest<{
      suggestions?: Array<{
        sourceWebsite: string;
        eventType: 'contact_click' | 'form_submit_success' | 'product_view';
        pageUrl: string | null;
        occurredAt: string;
        minutesAgo: number;
      }>;
    }>('/api/v1/tracking/touchpoint')
      .then((res) => {
        if (!active) return;
        setGa4Suggestions(Array.isArray(res?.suggestions) ? res.suggestions : []);
      })
      .catch(() => {
        // Bỏ qua nếu chưa có dữ liệu GA4 touchpoint
      });

    return () => {
      active = false;
    };
  }, [open]);

  const liveMatches = useMemo(() => {
    const normP = normalizePhoneDigits(livePhone);
    const normC = liveCompany.trim().toLowerCase();
    if (normP.length < 8 && normC.length < 5) return [];
    return existingLeads.filter((l) => {
      if (l.spamStatus !== 'NONE') return false;
      const lp = normalizePhoneDigits(l.phone || '');
      const phoneHit = normP.length >= 8 && lp && !lp.includes('*') && lp === normP;
      const compHit =
        normC.length >= 5 &&
        Boolean(l.companyName) &&
        (l.companyName || '').trim().toLowerCase() === normC;
      return phoneHit || compHit;
    });
  }, [existingLeads, livePhone, liveCompany]);

  const handleToggleProduct = useCallback((id: number) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }, []);

  const handleAddCustomItem = useCallback((item: string) => {
    setCustomServiceItems((prev) => (prev.includes(item) ? prev : [...prev, item]));
    // Ensure KHAC product id is also included if user only added a custom item
    const khacProd = products.find((p) => p.category === 'KHAC');
    if (khacProd) {
      setSelectedProductIds((prev) => (prev.includes(khacProd.id) ? prev : [...prev, khacProd.id]));
    }
  }, [products]);

  const handleRemoveCustomItem = useCallback((item: string) => {
    setCustomServiceItems((prev) => prev.filter((x) => x !== item));
  }, []);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formRef.current || submitting) return;
    setValidationError(null);
    setFieldErrors({});

    const fd = new FormData(formRef.current);
    const phone = String(fd.get('phone') || '').replace(/\D/g, '').slice(0, 10);
    const errors: Record<string, string> = {};
    let firstInvalidId: string | null = null;
    const addError = (field: string, focusId: string, msg: string) => {
      errors[field] = msg;
      if (!firstInvalidId) firstInvalidId = focusId;
    };

    if (!/^0\d{9}$/.test(phone)) {
      addError(
        'phone',
        'manual-lead-phone',
        'Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng số 0 (VD: 0909123456).',
      );
    }
    if (selectedProductIds.length === 0) {
      addError(
        'products',
        'manual-lead-products-search',
        'Vui lòng chọn ít nhất một sản phẩm hoặc dịch vụ quan tâm.',
      );
    }
    if (tickSuspect && !suspectReason.trim()) {
      addError(
        'suspectReason',
        'manual-lead-suspect-reason',
        'Vui lòng nhập lý do nghi vấn khi tích chọn "Tích nghi vấn".',
      );
    }
    if (tickReassign && !reassignSalesId) {
      addError(
        'reassignSalesId',
        'manual-lead-reassign-sales',
        'Vui lòng chọn Nhân viên kinh doanh nhận bàn giao.',
      );
    }
    if (tickReassign && !reassignCustomReason.trim()) {
      addError(
        'reassignCustomReason',
        'manual-lead-reassign-reason',
        'Vui lòng nhập lý do chuyển giao Sales.',
      );
    }

    if (firstInvalidId) {
      setFieldErrors(errors);
      setValidationError(Object.values(errors)[0] || 'Vui lòng kiểm tra lại các trường bắt buộc.');
      focusFieldById(firstInvalidId);
      return;
    }

    const contactName = String(fd.get('contactName') || '').trim() || undefined;
    const companyName = String(fd.get('companyName') || '').trim() || undefined;
    const projectName = String(fd.get('projectName') || '').trim() || undefined;
    const email = String(fd.get('email') || '').trim() || undefined;
    const cleanAddress = installationAddress.trim() || undefined;
    const rawCustomProductNote = String(fd.get('customProductNote') || '').trim();
    const combinedCustomNote = [
      ...customServiceItems.map((i) => `[Dịch vụ khác: ${i}]`),
      ...(rawCustomProductNote ? [rawCustomProductNote] : []),
    ]
      .join(' · ')
      .trim() || undefined;

    const rawInitialNote = String(fd.get('initialNote') || '').trim();
    const initialNote = [
      ...(tickSuspect
        ? [`[NGHI VẤN: ${suspectReason.trim() || 'Cần kiểm tra dò giá / trùng'}]`]
        : []),
      ...(rawInitialNote ? [rawInitialNote] : []),
    ]
      .join(' ')
      .trim() || undefined;

    const contactedAtRaw = String(fd.get('contactedAt') || '').trim();
    const contactedAt = contactedAtRaw ? new Date(contactedAtRaw).toISOString() : undefined;

    const matchedSource =
      UNIFIED_LEAD_SOURCES.find((s) => s.label === selectedSource) ?? UNIFIED_LEAD_SOURCES[0];
    const resolvedWebsite =
      websiteSelect === '__custom__'
        ? customWebsiteInput.trim() || undefined
        : websiteSelect.trim() || matchedSource.sourceWebsite || undefined;
    const confidenceTag = previewMode
      ? matchedSource.channel === 'form_web'
        ? 'Xác minh từ form'
        : resolvedWebsite
          ? `Ước tính: ${estimatedBasis.trim() || 'Nhận định của Marketing khi tiếp nhận'}`
          : ''
      : sourceConfidence === 'ga4_matched'
        ? 'GA4 khớp hành vi'
        : sourceConfidence === 'customer_reported'
          ? 'Khách tự báo'
          : '';
    const resolvedSelfReportedSource = confidenceTag
      ? `${matchedSource.label} · ${confidenceTag}`
      : matchedSource.label;
    const effectiveReassignReason = reassignCustomReason.trim();

    const rawPayload = {
      contactChannel: matchedSource.channel,
      phone,
      contactName,
      companyName,
      projectName,
      email,
      sourceWebsite: resolvedWebsite,
      selfReportedSource: resolvedSelfReportedSource,
      contactedAt,
      areaType: inferAreaTypeFromProvince(province),
      hcmDistrict: composeLeadDistrictField(ward, district) || undefined,
      province: province.trim() || undefined,
      installationAddress: cleanAddress,
      productIds: selectedProductIds,
      customProductNote: combinedCustomNote,
      initialNote,
      existingLeadAction: leadActionChoice,
      targetExistingLeadId: targetExistingLeadId || (liveMatches[0]?.id ?? undefined),
      reassignToSalesId:
        tickReassign && reassignSalesId ? Number(reassignSalesId) : undefined,
      reassignReason:
        tickReassign && reassignSalesId ? effectiveReassignReason : undefined,
    };

    const parsed = CreateManualLeadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      setValidationError(
        parsed.error.issues[0]?.message || 'Vui lòng kiểm tra lại SĐT và danh mục sản phẩm.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiRequest<{ id: number; leadCode: string }>('/api/v1/leads', {
        method: 'POST',
        csrfToken,
        body: parsed.data,
      });
      const targetSalesObj =
        tickReassign && reassignSalesId
          ? salesOptions.find((s) => s.id === Number(reassignSalesId))
          : undefined;
      await onCreatedSuccess(
        created.leadCode,
        tickReassign && reassignSalesId
          ? 'Đã chuyển giao cho NVKD được chỉ định.'
          : 'Đã gán cho người tạo.',
        tickReassign && reassignSalesId
          ? {
              leadId: created.id,
              leadCode: created.leadCode,
              targetSalesName: targetSalesObj?.fullName || `NVKD #${reassignSalesId}`,
              reason: effectiveReassignReason,
              label: projectName || companyName || phone,
            }
          : undefined,
      );
      onClose();
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Không thể tạo hồ sơ Lead mới.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div
        className={`bg-white w-full ${
          previewMode ? 'sm:max-w-2xl' : 'sm:max-w-4xl lg:max-w-[1020px]'
        } max-h-[94vh] rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200/80 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200`}
      >
        {/* Fixed Header */}
        <div className="px-6 py-3.5 bg-white border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#1E3A8A] text-white grid place-items-center shrink-0 shadow-xs">
              <FolderPlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-slate-900 text-base sm:text-lg truncate">
                {previewMode ? 'Tạo Hồ sơ Lead (Bố cục 1 cột)' : 'Tạo Hồ sơ Lead'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Hệ thống tự động chuẩn hóa SĐT, phát hiện trùng và giữ nguyên dữ liệu khi kiểm tra thiếu trường
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="w-9 h-9 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 grid place-items-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Uncontrolled Form Body — Synchronized with Hồ sơ Lead */}
        <form
          id="manual-lead-intake-form"
          ref={formRef}
          noValidate={previewMode}
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 bg-slate-50/40 text-sm"
        >
          {validationError && (
            <div
              role="alert"
              aria-live="polite"
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 font-semibold text-xs sm:text-sm"
            >
              {validationError}
            </div>
          )}

          {feedbackNote && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 font-semibold flex items-center justify-between gap-2 animate-in fade-in">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="text-xs">{feedbackNote}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedbackNote(null)}
                className="text-emerald-700 hover:text-emerald-950 font-bold px-1"
              >
                ×
              </button>
            </div>
          )}

          {previewMode ? (
            <div className="max-w-xl mx-auto space-y-5">
              {/* Nhóm 1: Khách hàng & liên hệ */}
              <fieldset className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-white space-y-4">
                <legend className="px-1.5 text-sm font-bold text-slate-900">
                  1. Khách hàng &amp; liên hệ
                </legend>

                <div>
                  <label
                    htmlFor="manual-lead-phone"
                    className="block text-[13px] font-medium text-slate-700 mb-1.5"
                  >
                    Số điện thoại (10 số) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="manual-lead-phone"
                    name="phone"
                    type="tel"
                    required
                    maxLength={10}
                    inputMode="numeric"
                    defaultValue=""
                    aria-invalid={Boolean(fieldErrors.phone)}
                    aria-describedby={fieldErrors.phone ? 'manual-lead-phone-err' : undefined}
                    onChange={(e) => {
                      const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
                      e.target.value = digitsOnly;
                      setLivePhone(digitsOnly);
                      if (fieldErrors.phone && /^0\d{9}$/.test(digitsOnly)) {
                        setFieldErrors((prev) => {
                          const next = { ...prev };
                          delete next.phone;
                          return next;
                        });
                      }
                    }}
                    placeholder="0909123456 (10 số)"
                    className={`w-full h-10 px-3.5 rounded-lg border text-sm font-mono font-semibold text-[#1E3A8A] focus:outline-none ${
                      fieldErrors.phone
                        ? 'border-rose-400 bg-rose-50/40 focus:border-rose-600'
                        : 'border-slate-200 focus:border-[#1E3A8A]'
                    }`}
                  />
                  {fieldErrors.phone && (
                    <p id="manual-lead-phone-err" className="mt-1 text-xs text-rose-700 font-medium">
                      {fieldErrors.phone}
                    </p>
                  )}
                </div>

                {liveMatches.length > 0 && (
                  <div className="space-y-2.5 pt-1">
                    {liveMatches.slice(0, 3).map((m) => (
                      <div
                        key={m.id}
                        className="p-3.5 rounded-xl border border-amber-300 bg-amber-50/70 text-xs space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-amber-950">
                            Phát hiện trùng: {formatCompactLeadCode(m.leadCode)} ·{' '}
                            {m.companyName || m.contactName || m.phone}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPreviewLeadId(m.id)}
                            className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-[#1E3A8A] font-semibold"
                          >
                            Xem hồ sơ
                          </button>
                        </div>
                        <p className="text-slate-700">
                          Trạng thái: <strong>{PIPELINE_STATUS_LABELS[m.pipelineStatus]}</strong> · Phụ trách:{' '}
                          <strong>{m.assignedSalesName || 'Chưa phân bổ'}</strong>
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setLeadActionChoice('work_on_existing');
                              setTargetExistingLeadId(m.id);
                              inheritCustomerInfo(m);
                              setFeedbackNote(`Đã chọn làm việc tiếp trên hồ sơ ${m.leadCode}.`);
                            }}
                            className={`h-8 px-3 rounded-lg text-xs font-semibold ${
                              leadActionChoice === 'work_on_existing' && targetExistingLeadId === m.id
                                ? 'bg-[#1E3A8A] text-white'
                                : 'bg-white border border-slate-300 text-slate-700'
                            }`}
                          >
                            Cập nhật hồ sơ này
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLeadActionChoice('create_new');
                              setTargetExistingLeadId(m.id);
                              setFeedbackNote(`Đã chọn tạo Lead mới riêng.`);
                            }}
                            className={`h-8 px-3 rounded-lg text-xs font-semibold ${
                              leadActionChoice === 'create_new'
                                ? 'bg-[#1E3A8A] text-white'
                                : 'bg-white border border-slate-300 text-slate-700'
                            }`}
                          >
                            Tạo Lead mới riêng
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="manual-lead-contact-name"
                    className="block text-[13px] font-medium text-slate-700 mb-1.5"
                  >
                    Người liên hệ
                  </label>
                  <input
                    id="manual-lead-contact-name"
                    name="contactName"
                    type="text"
                    defaultValue=""
                    placeholder="Họ tên khách hàng..."
                    className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manual-lead-email"
                    className="block text-[13px] font-medium text-slate-700 mb-1.5"
                  >
                    Email
                  </label>
                  <input
                    id="manual-lead-email"
                    name="email"
                    type="email"
                    defaultValue=""
                    placeholder="email@congty.vn"
                    className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manual-lead-company"
                    className="block text-[13px] font-medium text-slate-700 mb-1.5"
                  >
                    Đơn vị / Công ty
                  </label>
                  <input
                    id="manual-lead-company"
                    name="companyName"
                    type="text"
                    defaultValue=""
                    onChange={(e) => setLiveCompany(e.target.value)}
                    placeholder="Tên doanh nghiệp / đơn vị..."
                    className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <VietnamAddressFields
                  singleColumn
                  idPrefix="manual-addr"
                  province={province}
                  onProvinceChange={setProvince}
                  district={district}
                  onDistrictChange={setDistrict}
                  ward={ward}
                  onWardChange={setWard}
                  installationAddress={installationAddress}
                  onInstallationAddressChange={setInstallationAddress}
                  installationAddressName="installationAddress"
                />
              </fieldset>

              {/* Nhóm 2: Nhu cầu & dự án */}
              <fieldset className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-white space-y-4">
                <legend className="px-1.5 text-sm font-bold text-slate-900">
                  2. Nhu cầu &amp; dự án
                </legend>

                <div>
                  <label
                    htmlFor="manual-lead-project"
                    className="block text-[13px] font-medium text-slate-700 mb-1.5"
                  >
                    Tên công trình / Dự án
                  </label>
                  <input
                    id="manual-lead-project"
                    name="projectName"
                    type="text"
                    defaultValue=""
                    placeholder="VD: Hội trường UBND Q.1, Showroom..."
                    className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div className={fieldErrors.products ? 'rounded-xl ring-1 ring-rose-400' : ''}>
                  <ProductCheckboxGrid
                    products={products}
                    selectedIds={selectedProductIds}
                    onToggleProduct={handleToggleProduct}
                    customItems={customServiceItems}
                    onAddCustomItem={handleAddCustomItem}
                    onRemoveCustomItem={handleRemoveCustomItem}
                    searchInputId="manual-lead-products-search"
                  />
                  {fieldErrors.products && (
                    <p className="mt-1.5 px-1 text-xs text-rose-700 font-medium">
                      {fieldErrors.products}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="manual-lead-custom-product-note"
                    className="block text-[13px] font-medium text-slate-700 mb-1.5"
                  >
                    Ghi chú kích thước / cấu hình kỹ thuật
                  </label>
                  <input
                    id="manual-lead-custom-product-note"
                    name="customProductNote"
                    type="text"
                    defaultValue=""
                    placeholder="VD: Kích thước 4m x 2.5m, lắp hội trường..."
                    className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </fieldset>

              {/* Nhóm 3: Nguồn & kênh liên hệ (Tách bạch 3 thông tin Website/Kênh/Ước tính) */}
              <fieldset className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-white space-y-4">
                <legend className="px-1.5 text-sm font-bold text-slate-900">
                  3. Nguồn &amp; kênh liên hệ
                </legend>

                <div>
                  <label
                    htmlFor="manual-lead-contact-channel"
                    className="block text-[13px] font-medium text-slate-700 mb-1.5"
                  >
                    Kênh liên hệ <span className="text-rose-600">*</span>
                  </label>
                  <select
                    id="manual-lead-contact-channel"
                    value={selectedSource}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedSource(val);
                      const matched = UNIFIED_LEAD_SOURCES.find((s) => s.label === val);
                      if (matched?.channel === 'form_web') {
                        setWebsiteSelect(matched.sourceWebsite || 'toantrung.com.vn');
                      } else {
                        setWebsiteSelect('');
                      }
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  >
                    <option value="SĐT / Hotline">Điện thoại / Hotline</option>
                    <option value="Zalo">Zalo</option>
                    <option value="Website Toàn Trung (toantrung.com.vn)">Form Website</option>
                    <option value="Email Dự án">Email (Hòm thư dự án)</option>
                    <option value="Fanpage Facebook">Fanpage Facebook</option>
                    <option value="Khách cũ / Giới thiệu">Khách cũ / Giới thiệu</option>
                    <option value="Hồ sơ Đấu thầu">Hồ sơ Đấu thầu</option>
                  </select>
                </div>

                {selectedSource === 'Website Toàn Trung (toantrung.com.vn)' ? (
                  <div className="space-y-2">
                    <label
                      htmlFor="manual-lead-verified-web"
                      className="block text-[13px] font-medium text-slate-700"
                    >
                      Website gửi form (đã xác minh từ form / URL)
                    </label>
                    <select
                      id="manual-lead-verified-web"
                      value={websiteSelect || 'toantrung.com.vn'}
                      onChange={(e) => setWebsiteSelect(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-emerald-300 bg-emerald-50/40 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                    >
                      <option value="toantrung.com.vn">toantrung.com.vn</option>
                      <option value="bangled.vn">bangled.vn</option>
                      <option value="manhinhled.net.vn">manhinhled.net.vn</option>
                      <option value="bangdientu.com.vn">bangdientu.com.vn</option>
                      <option value="__custom__">Website khác...</option>
                    </select>
                    {websiteSelect === '__custom__' && (
                      <input
                        id="manual-lead-verified-web-custom"
                        type="text"
                        value={customWebsiteInput}
                        onChange={(e) => setCustomWebsiteInput(e.target.value)}
                        placeholder="Nhập domain web gửi form (VD: manhinhledgiare.vn)..."
                        className="w-full h-10 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                      />
                    )}
                  </div>
                ) : (
                  <>
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                      <span className="block text-[12px] font-medium text-slate-600">
                        Website gửi form
                      </span>
                      <span className="block text-sm font-semibold text-slate-800">
                        Không áp dụng
                      </span>
                      <span className="block text-[11px] text-slate-500">
                        Khách liên hệ trực tiếp qua {selectedSource}. Hòm thư Gmail (nếu có) chỉ là kênh nhận thư, không phải website gửi form.
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor="manual-lead-estimated-web"
                          className="text-[13px] font-medium text-slate-700"
                        >
                          Website khách có thể đã xem
                        </label>
                        <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                          Ước tính
                        </span>
                      </div>

                      <select
                        id="manual-lead-estimated-web"
                        value={websiteSelect}
                        onChange={(e) => setWebsiteSelect(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                      >
                        <option value="">Chưa rõ khách xem website nào</option>
                        <option value="toantrung.com.vn">toantrung.com.vn</option>
                        <option value="bangled.vn">bangled.vn</option>
                        <option value="manhinhled.net.vn">manhinhled.net.vn</option>
                        <option value="bangdientu.com.vn">bangdientu.com.vn</option>
                        <option value="facebook.com">facebook.com / Fanpage</option>
                        <option value="__custom__">Website khác...</option>
                      </select>

                      {websiteSelect === '__custom__' && (
                        <input
                          id="manual-lead-estimated-web-custom"
                          type="text"
                          value={customWebsiteInput}
                          onChange={(e) => setCustomWebsiteInput(e.target.value)}
                          placeholder="Nhập domain web (VD: manhinhledgiare.vn)..."
                          className="w-full h-10 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                        />
                      )}

                      {Boolean(websiteSelect) && (
                        <div>
                          <label
                            htmlFor="manual-lead-estimated-basis"
                            className="block text-[13px] font-medium text-slate-700 mb-1.5"
                          >
                            Căn cứ nhận định (Ước tính)
                          </label>
                          <input
                            id="manual-lead-estimated-basis"
                            type="text"
                            value={estimatedBasis}
                            onChange={(e) => setEstimatedBasis(e.target.value)}
                            placeholder="VD: Khách hỏi mã SP trên bangled.vn..."
                            className="w-full h-10 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                          />
                        </div>
                      )}
                    </div>
                  </>
                )}
              </fieldset>

              {/* Nhóm 4: Người phụ trách & theo dõi */}
              <fieldset className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-white space-y-4">
                <legend className="px-1.5 text-sm font-bold text-slate-900">
                  4. Người phụ trách &amp; theo dõi
                </legend>

                <div>
                  <label
                    htmlFor="manual-lead-contacted-at"
                    className="block text-[13px] font-medium text-slate-700 mb-1.5"
                  >
                    Thời điểm khách liên hệ
                  </label>
                  <input
                    id="manual-lead-contacted-at"
                    name="contactedAt"
                    type="datetime-local"
                    defaultValue={new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
                      .toISOString()
                      .slice(0, 16)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div className="space-y-3 pt-1">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-[13px] font-medium text-slate-800">
                    <input
                      id="manual-lead-reassign-toggle"
                      type="checkbox"
                      checked={tickReassign}
                      onChange={(e) => setTickReassign(e.target.checked)}
                      className="w-4 h-4 accent-[#1E3A8A] rounded"
                    />
                    <span>Chuyển Lead cho NVKD khác (mặc định giao người tạo)</span>
                  </label>

                  {tickReassign && (
                    <div className="space-y-3.5 pl-3 border-l-2 border-blue-200">
                      <div>
                        <label
                          htmlFor="manual-lead-reassign-sales"
                          className="block text-[13px] font-medium text-slate-700 mb-1.5"
                        >
                          NVKD nhận bàn giao <span className="text-rose-600">*</span>
                        </label>
                        <select
                          id="manual-lead-reassign-sales"
                          value={reassignSalesId}
                          aria-invalid={Boolean(fieldErrors.reassignSalesId)}
                          onChange={(e) =>
                            setReassignSalesId(e.target.value ? Number(e.target.value) : '')
                          }
                          className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                        >
                          <option value="">Chọn NVKD nhận bàn giao</option>
                          {salesOptions
                            .filter((s) => s.id !== currentUserId)
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.fullName} — {s.activeLeadCount} Lead
                              </option>
                            ))}
                        </select>
                        {fieldErrors.reassignSalesId && (
                          <p className="mt-1 text-xs text-rose-700 font-medium">
                            {fieldErrors.reassignSalesId}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="manual-lead-reassign-reason"
                          className="block text-[13px] font-medium text-slate-700 mb-1.5"
                        >
                          Lý do chuyển giao <span className="text-rose-600">*</span>
                        </label>
                        <input
                          id="manual-lead-reassign-reason"
                          type="text"
                          value={reassignCustomReason}
                          aria-invalid={Boolean(fieldErrors.reassignCustomReason)}
                          onChange={(e) => setReassignCustomReason(e.target.value)}
                          placeholder="Nhập lý do chuyển giao Sales..."
                          className="w-full h-10 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                        />
                        {fieldErrors.reassignCustomReason && (
                          <p className="mt-1 text-xs text-rose-700 font-medium">
                            {fieldErrors.reassignCustomReason}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-3 pt-1">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none text-[13px] font-medium text-slate-800">
                    <input
                      id="manual-lead-suspect-toggle"
                      type="checkbox"
                      checked={tickSuspect}
                      onChange={(e) => setTickSuspect(e.target.checked)}
                      className="w-4 h-4 accent-amber-600 rounded"
                    />
                    <span>Đánh dấu nghi vấn dò giá / trùng</span>
                  </label>

                  {tickSuspect && (
                    <div className="pl-3 border-l-2 border-amber-300">
                      <label
                        htmlFor="manual-lead-suspect-reason"
                        className="block text-[13px] font-medium text-slate-700 mb-1.5"
                      >
                        Lý do nghi vấn <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="manual-lead-suspect-reason"
                        type="text"
                        value={suspectReason}
                        aria-invalid={Boolean(fieldErrors.suspectReason)}
                        onChange={(e) => setSuspectReason(e.target.value)}
                        placeholder="Nhập lý do nghi vấn..."
                        className="w-full h-10 px-3.5 rounded-lg border border-amber-300 bg-amber-50/40 text-sm text-slate-800 focus:outline-none focus:border-amber-600"
                      />
                      {fieldErrors.suspectReason && (
                        <p className="mt-1 text-xs text-rose-700 font-medium">
                          {fieldErrors.suspectReason}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="manual-lead-initial-note"
                    className="block text-[13px] font-medium text-slate-700 mb-1.5"
                  >
                    Ghi chú tư vấn ban đầu
                  </label>
                  <input
                    id="manual-lead-initial-note"
                    name="initialNote"
                    type="text"
                    defaultValue=""
                    placeholder="VD: Cần báo giá trong chiều nay..."
                    className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </fieldset>
            </div>
          ) : (
            <>

          {/* Top Bar: Chuyển Lead & Tích nghi vấn + Thời điểm liên hệ */}
          <div className="p-3.5 rounded-xl bg-white border border-slate-200/90 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Prominent Reassign Lead Toggle */}
                <label
                  className={`h-9 px-3.5 rounded-lg border inline-flex items-center gap-2 cursor-pointer select-none text-xs font-bold transition ${
                    tickReassign
                      ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={tickReassign}
                    onChange={(e) => setTickReassign(e.target.checked)}
                    className="w-3.5 h-3.5 accent-white rounded"
                  />
                  <UserCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Chuyển Lead cho NVKD khác</span>
                </label>

                {/* Single Suspect Flag Toggle */}
                <label
                  className={`h-9 px-3.5 rounded-lg border inline-flex items-center gap-2 cursor-pointer select-none text-xs font-bold transition ${
                    tickSuspect
                      ? 'bg-amber-500 text-white border-amber-500 shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-amber-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={tickSuspect}
                    onChange={(e) => setTickSuspect(e.target.checked)}
                    className="w-3.5 h-3.5 accent-white rounded"
                  />
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Tích nghi vấn</span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600">Thời điểm liên hệ:</span>
                <input
                  name="contactedAt"
                  type="datetime-local"
                  defaultValue={new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
                    .toISOString()
                    .slice(0, 16)}
                  className="h-9 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800"
                />
              </div>
            </div>

            {tickSuspect && (
              <div className="pt-2.5 border-t border-amber-100 animate-in fade-in duration-150">
                <label className="block text-xs font-bold text-amber-800 mb-1">
                  Lý do nghi vấn <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required={tickSuspect}
                  value={suspectReason}
                  onChange={(e) => setSuspectReason(e.target.value)}
                  placeholder="Nhập lý do nghi vấn (VD: Đối thủ hỏi dò giá, SĐT trùng công trình cũ...)"
                  className="w-full h-9 px-3 rounded-lg border border-amber-300 bg-amber-50/50 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-amber-600"
                />
              </div>
            )}

            {tickReassign && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-slate-100 animate-in fade-in duration-150">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    NVKD nhận bàn giao <span className="text-rose-600">*</span>
                  </label>
                  <select
                    required
                    value={reassignSalesId}
                    onChange={(e) =>
                      setReassignSalesId(e.target.value ? Number(e.target.value) : '')
                    }
                    className="w-full h-10 px-3 rounded-lg border border-blue-300 bg-white text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  >
                    <option value="">Chọn NVKD nhận bàn giao</option>
                    {salesOptions
                      .filter((s) => s.id !== currentUserId)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} — {s.activeLeadCount} Lead
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Lý do chuyển giao <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={reassignCustomReason}
                    onChange={(e) => setReassignCustomReason(e.target.value)}
                    placeholder="Nhập lý do chuyển giao Sales..."
                    className="w-full h-10 px-3 rounded-lg border border-blue-200 bg-blue-50/30 focus:bg-white text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Bố cục dọc 1 cột rộng rãi, cuộn chuột xuống tự nhiên, cỡ chữ & ô nhập lớn hơn */}
          <div className="space-y-4">
          {/* Block 1: Thông tin Khách hàng & Địa điểm Công trình */}
          <div className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-white space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <span className="font-bold text-slate-900 text-base">
                1. Thông tin Khách hàng &amp; Địa điểm Công trình
              </span>
            </div>

            {/* Phát cảnh báo lập tức khi nhập SĐT hoặc Công ty bị trùng (PDF 2.1: khối auto-height, nút nằm riêng bên dưới, không cắt chữ) */}
            {liveMatches.length > 0 && (
              <div className="space-y-3 animate-in fade-in duration-150">
                {liveMatches.slice(0, 3).map((m) => {
                  const isOpenLead =
                    m.pipelineStatus === 'new_lead' ||
                    m.pipelineStatus === 'quoting' ||
                    m.pipelineStatus === 'quote_sent';
                  const isWonLead = m.pipelineStatus === 'won';

                  // TRƯỜNG HỢP 1: KHÁCH CŨ ĐÃ MUA THÀNH CÔNG (VIP)
                  if (isWonLead) {
                    return (
                      <div
                        key={m.id}
                        className="h-auto p-4 rounded-xl border border-amber-300 bg-gradient-to-r from-amber-50/90 via-yellow-50/70 to-emerald-50 text-slate-900 shadow-2xs space-y-3"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-1 rounded-md font-extrabold text-[11px] bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 inline-flex items-center gap-1 shadow-2xs">
                            <Crown className="w-3.5 h-3.5 fill-slate-950 text-slate-950" />
                            <span>KHÁCH CŨ ĐÃ TỪNG MUA THÀNH CÔNG (VIP)</span>
                          </span>
                          <span className="font-mono font-bold text-[#1E3A8A]" title={m.leadCode}>
                            {formatCompactLeadCode(m.leadCode)}
                          </span>
                          <span className="font-bold break-words">
                            · {m.companyName || m.contactName || m.phone}
                          </span>
                        </div>

                        <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed break-words">
                          Khách hàng SĐT <strong className="font-mono">{m.phone}</strong> đã từng chốt hợp đồng thành công
                          {m.projectName ? ` cho dự án: "${m.projectName}"` : ''} · NVKD phụ trách:{' '}
                          <strong>{m.assignedSalesName || 'Kinh doanh'}</strong>. Hồ sơ cũ được bảo lưu 100%.
                        </p>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-amber-200/80">
                          <button
                            type="button"
                            onClick={() => setPreviewLeadId(m.id)}
                            className="h-9 px-3 rounded-lg bg-white hover:bg-slate-50 border border-amber-300 text-amber-900 text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition"
                          >
                            <Eye className="w-3.5 h-3.5 text-amber-700" />
                            <span title={m.leadCode}>Xem hồ sơ ({formatCompactLeadCode(m.leadCode)})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              inheritCustomerInfo(m);
                              setTargetExistingLeadId(m.id);
                              setLeadActionChoice('create_new');
                              setFeedbackNote(
                                `Đã kế thừa thông tin khách hàng từ hồ sơ đã chốt ${m.leadCode}. Bạn có thể chỉnh sửa thông tin dự án mới và lưu hồ sơ.`,
                              );
                            }}
                            className="h-9 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Kế thừa &amp; Tạo mới</span>
                          </button>
                          {onOpenExistingLead && (
                            <button
                              type="button"
                              onClick={() => onOpenExistingLead(m.id)}
                              className="h-9 px-3 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold inline-flex items-center gap-1.5 text-xs transition"
                              title="Mở trực tiếp hồ sơ đã chốt trên màn hình chính"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                              <span>Mở hồ sơ</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  }

                  // TRƯỜNG HỢP 2: KHÁCH CHƯA CHỐT (Đang mở hoặc Từng thất bại quay lại)
                  const badgeText = isOpenLead
                    ? 'CẢNH BÁO TRÙNG LEAD ĐANG MỞ'
                    : 'KHÁCH QUAY LẠI HỎI MUA (CHƯA CHỐT TRƯỚC ĐÂY)';
                  const boxStyle = isOpenLead
                    ? 'bg-rose-50 border-rose-300 text-rose-950'
                    : 'bg-blue-50 border-blue-300 text-slate-900';
                  const pillStyle = isOpenLead
                    ? 'bg-rose-600 text-white'
                    : 'bg-[#1E3A8A] text-white';

                  const isWorkingOnThis =
                    leadActionChoice === 'work_on_existing' &&
                    (targetExistingLeadId === m.id || (!targetExistingLeadId && m.id === liveMatches[0]?.id));

                  return (
                    <div
                      key={m.id}
                      className={`h-auto p-4 rounded-xl border space-y-3 text-xs ${boxStyle}`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${pillStyle}`}>
                            {badgeText}
                          </span>
                          <span className="font-mono font-bold text-[#1E3A8A]" title={m.leadCode}>
                            {formatCompactLeadCode(m.leadCode)}
                          </span>
                          <span className="font-bold break-words">
                            · {m.companyName || m.contactName || m.phone}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed break-words opacity-90">
                          SĐT: <strong className="font-mono">{m.phone}</strong> · Trạng thái:{' '}
                          <strong>{PIPELINE_STATUS_LABELS[m.pipelineStatus]}</strong>
                          {m.lostReason ? ` (${m.lostReason})` : ''} · Phụ trách:{' '}
                          <strong>{m.assignedSalesName || 'Chưa phân bổ'}</strong>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setPreviewLeadId(m.id)}
                          className="h-9 px-3 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#1E3A8A] font-bold inline-flex items-center gap-1.5 shadow-2xs transition"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#1E3A8A]" />
                          <span title={m.leadCode}>Xem hồ sơ ({formatCompactLeadCode(m.leadCode)})</span>
                        </button>
                        {onOpenExistingLead && (
                          <button
                            type="button"
                            onClick={() => onOpenExistingLead(m.id)}
                            className="h-9 px-3 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold inline-flex items-center gap-1.5 shadow-2xs transition"
                            title="Chuyển ngay sang làm việc trên Lead này tại màn hình chính"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                            <span>Mở làm việc ngay</span>
                          </button>
                        )}
                      </div>

                      {/* Lựa chọn xử lý: Trực tiếp làm việc trên Lead đó HOẶC Tạo Lead mới riêng */}
                      <div className="p-2.5 rounded-lg bg-white/85 border border-slate-200/80 space-y-2">
                        <span className="block font-medium text-slate-700">
                          Lựa chọn hành động cho hồ sơ chưa chốt này:
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setLeadActionChoice('work_on_existing');
                              setTargetExistingLeadId(m.id);
                              inheritCustomerInfo(m);
                              setFeedbackNote(
                                `Đã chọn: Làm việc trực tiếp trên hồ sơ ${m.leadCode}. Khi lưu, hệ thống sẽ mở lại / cập nhật hồ sơ này.`,
                              );
                            }}
                            className={`h-8 px-3 rounded-md text-xs font-bold transition inline-flex items-center gap-1.5 ${
                              isWorkingOnThis
                                ? 'bg-[#1E3A8A] text-white shadow-2xs'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                          >
                            <Check className={`w-3.5 h-3.5 ${isWorkingOnThis ? 'opacity-100' : 'opacity-0'}`} />
                            <span>Trực tiếp làm việc trên Lead này</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLeadActionChoice('create_new');
                              setTargetExistingLeadId(m.id);
                              setFeedbackNote(
                                `Đã chọn: Tạo Lead mới riêng cho khách hàng này (vẫn liên kết để xem hồ sơ cũ ${m.leadCode}).`,
                              );
                            }}
                            className={`h-8 px-3 rounded-md text-xs font-bold transition inline-flex items-center gap-1.5 ${
                              !isWorkingOnThis
                                ? 'bg-[#1E3A8A] text-white shadow-2xs'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            }`}
                          >
                            <Check className={`w-3.5 h-3.5 ${!isWorkingOnThis ? 'opacity-100' : 'opacity-0'}`} />
                            <span>Tạo Lead mới riêng</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Row 1: Số điện thoại, Người liên hệ, Email */}
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Số điện thoại (10 số) *
                </label>
                <input
                  name="phone"
                  type="tel"
                  required
                  maxLength={10}
                  inputMode="numeric"
                  pattern="0[0-9]{9}"
                  defaultValue=""
                  onChange={(e) => {
                    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
                    e.target.value = digitsOnly;
                    setLivePhone(digitsOnly);
                  }}
                  placeholder="0909123456 (10 số)"
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm font-mono font-semibold text-[#1E3A8A] focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Người liên hệ
                </label>
                <input
                  name="contactName"
                  type="text"
                  defaultValue=""
                  placeholder="Họ tên khách hàng..."
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Email
                </label>
                <input
                  name="email"
                  type="email"
                  defaultValue=""
                  placeholder="email@congty.vn"
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              {/* Row 2: Đơn vị / Công ty, Tên dự án, Nguồn dự án */}
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Đơn vị / Công ty
                </label>
                <input
                  name="companyName"
                  type="text"
                  defaultValue=""
                  onChange={(e) => setLiveCompany(e.target.value)}
                  placeholder="Tên doanh nghiệp / đơn vị..."
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Tên công trình / Dự án
                </label>
                <input
                  name="projectName"
                  type="text"
                  defaultValue=""
                  placeholder="VD: Hội trường UBND Q.1, Showroom..."
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div className="md:col-span-2 p-4 rounded-xl bg-blue-50/40 border border-blue-200/80 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[13px] font-bold text-[#1E3A8A] block">
                      Nguồn khách hàng &amp; Hành vi liên hệ (Đối chiếu GA4) *
                    </span>
                    <span className="text-[11px] text-slate-600">
                      Gắn nhanh kênh khách liên hệ và website khách đã bấm nút Gọi / Zalo / Form để báo cáo GA4 nhận diện chuẩn ~70–80%.
                    </span>
                  </div>

                  <div className="inline-flex rounded-lg border border-blue-200 bg-white p-0.5 text-[11px] font-semibold">
                    {(
                      [
                        { id: 'ga4_matched', label: 'GA4 khớp hành vi' },
                        { id: 'customer_reported', label: 'Khách tự báo' },
                        { id: 'unknown', label: 'Chưa rõ' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSourceConfidence(opt.id)}
                        className={`px-2.5 py-1 rounded-md transition ${
                          sourceConfidence === opt.id
                            ? 'bg-[#1E3A8A] text-white shadow-2xs'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Lớp 1: Hành vi / Kênh khách liên hệ */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    1. Kênh / Hành vi khách liên hệ *
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { value: 'SĐT / Hotline', short: 'Gọi Hotline' },
                      { value: 'Zalo', short: 'Nhắn Zalo' },
                      { value: 'Website Toàn Trung (toantrung.com.vn)', short: 'Điền Form Web' },
                      { value: 'Google Ads', short: 'Google Ads' },
                      { value: 'Fanpage Facebook', short: 'Fanpage Facebook' },
                      { value: 'Email Dự án', short: 'Email Dự án' },
                      { value: 'Khách cũ / Giới thiệu', short: 'Khách cũ / Giới thiệu' },
                      { value: 'Hồ sơ Đấu thầu', short: 'Hồ sơ Đấu thầu' },
                    ].map((src) => {
                      const active = selectedSource === src.value;
                      return (
                        <button
                          key={src.value}
                          type="button"
                          onClick={() => {
                            setSelectedSource(src.value);
                            const matched = UNIFIED_LEAD_SOURCES.find((s) => s.label === src.value);
                            if (matched?.sourceWebsite) {
                              setWebsiteSelect(matched.sourceWebsite);
                            } else if (src.value === 'Fanpage Facebook') {
                              setWebsiteSelect('facebook.com');
                            }
                          }}
                          className={`h-8 px-3 rounded-lg border text-xs font-semibold transition ${
                            active
                              ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white shadow-2xs'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50/50'
                          }`}
                        >
                          {src.short}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Lớp 2: Website / Nền tảng khách truy cập trước khi gọi / nhắn / gửi form */}
                <div className="space-y-2 pt-2 border-t border-blue-200/60">
                  <label className="block text-xs font-semibold text-slate-700">
                    2. Khách đi từ Website / Nền tảng nào? (Chọn nhanh từ GA4 hoặc chọn tay)
                  </label>

                  {ga4Suggestions.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-emerald-50/90 border border-emerald-200 space-y-1.5">
                      <span className="text-[11px] font-bold text-emerald-900 block">
                        ⚡ GA4 vừa ghi nhận lượt click gọi / Zalo / form gần đây:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {ga4Suggestions.map((sg) => {
                          const active =
                            websiteSelect.trim().toLowerCase() === sg.sourceWebsite.toLowerCase();
                          const actionText =
                            sg.eventType === 'form_submit_success'
                              ? 'Gửi form'
                              : 'Click liên hệ';
                          return (
                            <button
                              key={`${sg.sourceWebsite}-${sg.occurredAt}`}
                              type="button"
                              onClick={() => {
                                setWebsiteSelect(sg.sourceWebsite);
                                setSourceConfidence('ga4_matched');
                              }}
                              title={sg.pageUrl || sg.sourceWebsite}
                              className={`h-7 px-2.5 rounded-md border text-[11px] font-bold inline-flex items-center gap-1 transition ${
                                active
                                  ? 'bg-emerald-700 border-emerald-700 text-white'
                                  : 'bg-white border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                              }`}
                            >
                              <span>{sg.sourceWebsite}</span>
                              <span className="opacity-80 font-normal">
                                ({actionText} · {sg.minutesAgo}p trước)
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { value: 'toantrung.com.vn', label: 'toantrung.com.vn' },
                      { value: 'bangled.vn', label: 'bangled.vn' },
                      { value: 'manhinhled.net.vn', label: 'manhinhled.net.vn' },
                      { value: 'bangdientu.com.vn', label: 'bangdientu.com.vn' },
                      { value: 'facebook.com', label: 'Facebook / Fanpage' },
                      { value: '', label: 'Chưa rõ web' },
                      { value: '__custom__', label: '+ Web khác...' },
                    ].map((opt) => {
                      const active = websiteSelect === opt.value;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => {
                            setWebsiteSelect(opt.value);
                            if (opt.value && opt.value !== '__custom__') {
                              setSourceConfidence((prev) =>
                                prev === 'unknown' ? 'ga4_matched' : prev,
                              );
                            } else if (!opt.value) {
                              setSourceConfidence('unknown');
                            }
                          }}
                          className={`h-8 px-3 rounded-full border text-xs font-semibold transition ${
                            active
                              ? 'bg-[#0F275C] border-[#0F275C] text-white shadow-2xs'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50/40'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {websiteSelect === '__custom__' && (
                    <input
                      type="text"
                      value={customWebsiteInput}
                      onChange={(e) => setCustomWebsiteInput(e.target.value)}
                      placeholder="Nhập domain web khác (VD: manhinhledgiare.vn)..."
                      className="w-full h-10 px-3.5 rounded-lg border border-blue-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  )}
                </div>
              </div>

              {/* Row 3: Địa chỉ hành chính (Tỉnh/TP, Quận/Huyện, Phường/Xã, Thôn/Số nhà) - Hỗ trợ tên cũ & mới */}
              <VietnamAddressFields
                province={province}
                onProvinceChange={setProvince}
                district={district}
                onDistrictChange={setDistrict}
                ward={ward}
                onWardChange={setWard}
                installationAddress={installationAddress}
                onInstallationAddressChange={setInstallationAddress}
                installationAddressName="installationAddress"
              />
            </div>
          </div>

          {/* Block 2 (xếp dọc ngay bên dưới Block 1): Danh mục sản phẩm & Dịch vụ khác + Ghi chú */}
          <div className="space-y-4">
            <ProductCheckboxGrid
              products={products}
              selectedIds={selectedProductIds}
              onToggleProduct={handleToggleProduct}
              customItems={customServiceItems}
              onAddCustomItem={handleAddCustomItem}
              onRemoveCustomItem={handleRemoveCustomItem}
            />

            <div className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-white grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Ghi chú kích thước / cấu hình kỹ thuật
                </label>
                <input
                  name="customProductNote"
                  type="text"
                  defaultValue=""
                  placeholder="VD: Kích thước 4m x 2.5m, lắp hội trường..."
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-slate-700 mb-1.5">
                  Ghi chú tư vấn
                </label>
                <input
                  name="initialNote"
                  type="text"
                  defaultValue=""
                  placeholder="VD: Cần báo giá trong chiều nay..."
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>
          </div>
          </div>
            </>
          )}
        </form>

        {/* Fixed Footer Actions */}
        <div className="shrink-0 px-6 py-3.5 border-t border-slate-200/80 bg-white flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="text-slate-500 font-medium">
            {leadActionChoice === 'work_on_existing' && targetExistingLeadId && (
              <span className="text-blue-800 font-semibold inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5 text-blue-600" />
                <span>Chế độ: Cập nhật &amp; Làm việc trực tiếp trên Lead cũ</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-slate-200 font-semibold text-slate-600 hover:bg-slate-50"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              form="manual-lead-intake-form"
              disabled={submitting || (!previewMode && selectedProductIds.length === 0)}
              className="h-10 px-5 rounded-xl bg-[#1E3A8A] hover:bg-[#2563EB] text-white font-bold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50 transition"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Đang lưu & kiểm tra...'
                  : leadActionChoice === 'work_on_existing'
                    ? '🎯 Lưu & Làm việc trên Lead'
                    : 'Lưu Hồ sơ Lead'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Xem Nhanh Hồ Sơ Lead (Preview Drawer / Modal) để người dùng không mất form nhập liệu */}
      {previewLeadId && (() => {
        const previewLead = existingLeads.find((l) => l.id === previewLeadId);
        if (!previewLead) return null;
        const isWon = previewLead.pipelineStatus === 'won';

        return (
          <div className="fixed inset-0 z-60 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150">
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
                          STATUS_BADGE_MAP[previewLead.pipelineStatus] || 'bg-slate-100 text-slate-800'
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
                  onClick={() => setPreviewLeadId(null)}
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
                      <span className="text-slate-400 block text-[11px]">Đơn vị / Công ty:</span>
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
                  <span>Sales phụ trách: <strong className="text-slate-800">{previewLead.assignedSalesName || 'Chưa phân bổ'}</strong></span>
                  <span>Ngày liên hệ: <strong className="text-slate-800">{new Date(previewLead.contactedAt).toLocaleDateString('vi-VN')}</strong></span>
                </div>
              </div>

              {/* Footer Actions của Preview Modal */}
              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewLeadId(null)}
                  className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white text-slate-600 font-semibold hover:bg-slate-100 text-xs"
                >
                  Đóng xem nhanh
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {isWon ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          inheritCustomerInfo(previewLead);
                          setTargetExistingLeadId(previewLead.id);
                          setLeadActionChoice('create_new');
                          setFeedbackNote(
                            `Đã kế thừa thông tin từ hồ sơ đã chốt ${previewLead.leadCode}. Bạn hãy nhập tên dự án mới và lưu hồ sơ.`,
                          );
                          setPreviewLeadId(null);
                        }}
                        className="h-9 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold inline-flex items-center gap-1.5 text-xs shadow-2xs transition"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Kế thừa thông tin &amp; Tạo Lead mới</span>
                      </button>
                      {onOpenExistingLead && (
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewLeadId(null);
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
                        onClick={() => {
                          setLeadActionChoice('work_on_existing');
                          setTargetExistingLeadId(previewLead.id);
                          inheritCustomerInfo(previewLead);
                          setFeedbackNote(`Đã chọn làm việc trực tiếp trên hồ sơ ${previewLead.leadCode}.`);
                          setPreviewLeadId(null);
                        }}
                        className="h-9 px-3.5 rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white font-bold inline-flex items-center gap-1.5 text-xs shadow-2xs transition"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Làm việc trực tiếp trên Lead này</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLeadActionChoice('create_new');
                          setTargetExistingLeadId(previewLead.id);
                          setFeedbackNote(`Đã chọn tạo Lead mới riêng cho khách này.`);
                          setPreviewLeadId(null);
                        }}
                        className="h-9 px-3.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-semibold text-xs transition"
                      >
                        <span>➕ Tạo Lead mới riêng</span>
                      </button>
                      {onOpenExistingLead && (
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewLeadId(null);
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
      })()}
    </div>
  );
}

