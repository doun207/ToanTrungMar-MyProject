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
  Globe,
  GripHorizontal,
  History,
  Layers,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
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
  type RoleCode,
  type SalesAssigneeOptionDto,
} from '@toantrung/contracts';
import { apiRequest } from '@/core/http/client';
import { VietnamAddressFields } from './VietnamAddressFields';
import { LeadClassificationDropdown } from './LeadClassificationDropdown';
import { LeadProductAccordionSelector } from './LeadProductAccordionSelector';
import { formatCompactLeadCode } from './leads-helpers';

interface ProductCheckboxGridProps {
  products: ProductCatalogDto[];
  selectedIds: number[];
  onToggleProduct: (id: number) => void;
  customItems: string[];
  onAddCustomItem: (item: string) => void;
  onRemoveCustomItem: (item: string) => void;
  searchInputId?: string;
  compactVertical?: boolean;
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
    { label: 'Fanpage Facebook', channel: 'zalo' },
    { label: 'Email Dự án', channel: 'email' },
    { label: 'Khách cũ / Giới thiệu', channel: 'hotline' },
    { label: 'Hồ sơ Đấu thầu', channel: 'email' },
  ];

const LED_PITCH_OPTIONS = [
  'P1.25',
  'P1.53',
  'P1.86',
  'P2',
  'P2.5',
  'P3',
  'P3.91',
  'P4',
  'P5',
  'P6',
  'P8',
  'P10',
] as const;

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
  compactVertical = false,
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
      <div
        className={
          compactVertical
            ? 'flex flex-col gap-2.5'
            : 'flex flex-col sm:flex-row sm:items-center justify-between gap-2.5'
        }
      >
        <div className={compactVertical ? 'relative w-full' : 'relative w-full sm:w-80 shrink-0'}>
          <input
            id={searchInputId}
            type="text"
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
            placeholder="Tìm sản phẩm (ví dụ: Màn hình LED, Bảng điện tử...)"
            className={
              compactVertical
                ? 'w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-[#1E3A8A]'
                : 'w-full h-8 px-3 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]'
            }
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

      {/* Bố cục chọn nhóm + sản phẩm */}
      <div
        className={
          compactVertical
            ? 'flex flex-col gap-3 pt-1'
            : 'grid grid-cols-1 sm:grid-cols-12 gap-3 items-start pt-1'
        }
      >
        {/* Danh mục nhóm */}
        <div className={compactVertical ? 'flex flex-col gap-1' : 'sm:col-span-4 flex flex-col gap-1'}>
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
                className={`w-full text-left px-3 py-2 rounded-lg text-xs transition flex items-center justify-between gap-1.5 ${isActive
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

        {/* Sản phẩm của mục đang chọn */}
        <div
          className={
            compactVertical
              ? 'p-3 rounded-xl border border-slate-200/80 bg-slate-50/40 space-y-2.5'
              : 'sm:col-span-8 p-3 rounded-xl border border-slate-200/90 bg-slate-50/40 space-y-2.5'
          }
        >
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
                    className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-[13px] leading-snug cursor-pointer select-none transition ${checked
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

          {(activeGroupKey === 'led_screen' || /p\d|led/i.test(productSearch)) && (
            <div className="pt-2.5 border-t border-slate-200/80 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-semibold text-slate-600">
                <span>Dòng Pitch LED (tick chọn nhanh P1.25 – P10)</span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {LED_PITCH_OPTIONS.map((pitch) => {
                  const itemLabel = `LED ${pitch}`;
                  const checked = customItems.includes(itemLabel);
                  return (
                    <label
                      key={pitch}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-xs cursor-pointer select-none transition ${checked
                        ? 'bg-blue-50/90 border-[#1E3A8A] text-[#1E3A8A] font-bold'
                        : 'bg-white border-slate-200/90 text-slate-700 hover:border-blue-300'
                        }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          checked ? onRemoveCustomItem(itemLabel) : onAddCustomItem(itemLabel)
                        }
                        className="w-3.5 h-3.5 accent-[#2563EB] rounded shrink-0"
                      />
                      <span>{pitch}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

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
  currentUserRole?: RoleCode;
  csrfToken?: string;
  previewMode?: boolean;
  onOpenProductCatalogModal?: () => void;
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
  currentUserRole,
  csrfToken,
  previewMode = false,
  onOpenProductCatalogModal,
  onCreatedSuccess,
}: ManualLeadModalProps) {
  const canEditSourceWebsite = ['MKT_STAFF', 'MKT_LEAD', 'ADS', 'ADMIN'].includes(
    currentUserRole || '',
  );
  // Đánh dấu nhận prop previewMode để giữ tương thích caller (luôn hiển thị form dọc 1 cột đồng nhất)
  void previewMode;
  // Uncontrolled form refs for zero-lag 60fps typing
  const formRef = useRef<HTMLFormElement | null>(null);
  const [selectedSource, setSelectedSource] = useState<string>('SĐT / Hotline');
  const [sourceWebsite, setSourceWebsite] = useState<string>('');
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
  const [estimatedBasis, setEstimatedBasis] = useState<string>('');
  const [previewLeadId, setPreviewLeadId] = useState<number | null>(null);
  const [leadActionChoice, setLeadActionChoice] = useState<'create_new' | 'work_on_existing'>('create_new');
  const [targetExistingLeadId, setTargetExistingLeadId] = useState<number | null>(null);
  const [feedbackNote, setFeedbackNote] = useState<string | null>(null);
  const [modalSize, setModalSize] = useState<{ width: number | null; height: number | null }>({
    width: null,
    height: null,
  });
  const [modalOffset, setModalOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const modalBoxRef = useRef<HTMLDivElement | null>(null);

  const startHeaderDrag = useCallback(
    (e: React.PointerEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = modalOffset.x;
      const origY = modalOffset.y;
      const onMove = (ev: PointerEvent) => {
        setModalOffset({ x: origX + (ev.clientX - startX), y: origY + (ev.clientY - startY) });
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [modalOffset],
  );

  const handleToggleModalExpand = useCallback(() => {
    setModalSize((prev) =>
      prev.width && prev.width >= 780
        ? { width: null, height: null }
        : { width: 820, height: 820 },
    );
    setModalOffset({ x: 0, y: 0 });
  }, []);

  const startCornerResize = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    const rect = modalBoxRef.current?.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = rect?.width || 620;
    const startH = rect?.height || 700;
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      setModalSize({
        width: Math.max(440, Math.min(window.innerWidth - 32, Math.round(startW + dx))),
        height: Math.max(460, Math.min(window.innerHeight - 28, Math.round(startH + dy))),
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (!moved) {
        handleToggleModalExpand();
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, [handleToggleModalExpand]);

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
      setSourceWebsite('');
      setTickReassign(false);
      setReassignSalesId('');
      setReassignCustomReason('');
      setTickSuspect(false);
      setSuspectReason('');
      setFieldErrors({});
      setValidationError(null);
      setEstimatedBasis('');
    }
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
    // Chỉ tự gắn nhóm Khác khi người dùng chưa tick sản phẩm nào trong danh mục
    const khacProd = products.find((p) => p.category === 'KHAC');
    if (khacProd) {
      setSelectedProductIds((prev) => (prev.length === 0 ? [khacProd.id] : prev));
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
    let contactedAt: string | undefined;
    if (contactedAtRaw) {
      // Hỗ trợ nhập tay DD/MM/YYYY HH:mm, DD/MM/YYYY, hoặc YYYY-MM-DD HH:mm
      const vnMatch = contactedAtRaw.match(
        /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?(?:\s+(\d{1,2}):(\d{2}))?$/,
      );
      if (vnMatch) {
        const day = Number(vnMatch[1]);
        const month = Number(vnMatch[2]);
        const nowYear = new Date().getFullYear();
        const rawYear = vnMatch[3] ? Number(vnMatch[3]) : nowYear;
        const year = rawYear < 100 ? 2000 + rawYear : rawYear;
        const hour = vnMatch[4] !== undefined ? Number(vnMatch[4]) : 0;
        const minute = vnMatch[5] !== undefined ? Number(vnMatch[5]) : 0;
        const parsed = new Date(year, month - 1, day, hour, minute);
        if (!Number.isNaN(parsed.getTime())) {
          contactedAt = parsed.toISOString();
        }
      } else {
        const parsed = new Date(contactedAtRaw);
        if (!Number.isNaN(parsed.getTime())) {
          contactedAt = parsed.toISOString();
        }
      }
    }

    const matchedSource =
      UNIFIED_LEAD_SOURCES.find((s) => s.label === selectedSource) ?? UNIFIED_LEAD_SOURCES[0];
    const resolvedWebsite = !canEditSourceWebsite
      ? undefined
      : sourceWebsite.trim() || undefined;
    const resolvedSelfReportedSource = estimatedBasis.trim()
      ? `${matchedSource.label} · ${estimatedBasis.trim()}`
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
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-end sm:items-center justify-center sm:p-4">
      <div
        ref={modalBoxRef}
        style={{
          ...(modalSize.width ? { width: `${modalSize.width}px`, maxWidth: 'calc(100vw - 24px)' } : {}),
          ...(modalSize.height ? { height: `${modalSize.height}px`, maxHeight: 'calc(100vh - 24px)' } : {}),
          transform: `translate(${modalOffset.x}px, ${modalOffset.y}px)`,
        }}
        className={`bg-white w-full ${modalSize.width ? '' : 'max-w-5xl xl:max-w-[1160px]'
          } max-h-[94vh] rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200/80 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200`}
      >
        {/* Fixed Header */}
        <div className="px-5 py-3.5 bg-white border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#1E3A8A] text-white grid place-items-center shrink-0 shadow-xs">
              <FolderPlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-slate-900 text-base truncate">
                Tạo Hồ sơ Lead
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onPointerDown={startHeaderDrag}
              title="Giữ và kéo để di chuyển cửa sổ"
              aria-label="Kéo di chuyển cửa sổ"
              className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 grid place-items-center cursor-grab active:cursor-grabbing"
            >
              <GripHorizontal className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 grid place-items-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Uncontrolled Form Body — Bố cục 2 cột nằm ngang thoáng gọn */}
        <form
          id="manual-lead-intake-form"
          ref={formRef}
          noValidate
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

          <div className="space-y-4">
            {/* KHỐI RIÊNG TEAM MKT — Đưa lên đầu form giống 100% Hồ sơ Lead đã tạo */}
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

                  {sourceWebsite.trim() ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Đang gắn: {sourceWebsite.trim()}</span>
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
                    const active = sourceWebsite.trim().toLowerCase() === domain;
                    return (
                      <button
                        key={domain}
                        type="button"
                        onClick={() => setSourceWebsite(active ? '' : domain)}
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

                <div>
                  <input
                    id="manual-lead-website-input"
                    type="text"
                    list="manual-lead-website-presets"
                    value={sourceWebsite}
                    onChange={(e) => setSourceWebsite(e.target.value)}
                    placeholder="Hoặc gõ tên miền website khác (VD: manhinhledquangcao.vn)..."
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-800 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:border-indigo-600"
                  />
                  <datalist id="manual-lead-website-presets">
                    <option value="toantrung.com.vn" />
                    <option value="bangled.vn" />
                    <option value="manhinhled.net.vn" />
                    <option value="bangdientu.com.vn" />
                    <option value="facebook.com" />
                  </datalist>
                </div>
              </section>
            )}

            {/* Tùy chọn bàn giao & đánh dấu nghi vấn — đặt ngay dưới khối MKT, trên Mục 1 */}
            <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200/80 bg-white space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2.5">
                <div className="space-y-2.5">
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
                    <div className="space-y-3 pl-3 border-l-2 border-blue-200 bg-slate-50/70 p-2.5 rounded-r-lg">
                      <div>
                        <label
                          htmlFor="manual-lead-reassign-sales"
                          className="block text-[12px] font-medium text-slate-700 mb-1"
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
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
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
                          className="block text-[12px] font-medium text-slate-700 mb-1"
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
                          className="w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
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

                <div className="space-y-2.5">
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
                    <div className="pl-3 border-l-2 border-amber-300 bg-amber-50/40 p-2.5 rounded-r-lg">
                      <label
                        htmlFor="manual-lead-suspect-reason"
                        className="block text-[12px] font-medium text-slate-700 mb-1"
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
                        className="w-full h-9 px-3 rounded-lg border border-amber-300 bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-amber-600"
                      />
                      {fieldErrors.suspectReason && (
                        <p className="mt-1 text-xs text-rose-700 font-medium">
                          {fieldErrors.suspectReason}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 1. KHỐI TRÊN: Thông tin Khách hàng & Địa điểm Công trình — đồng bộ 1-1 với Hồ sơ Lead đã tạo */}
            <div className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-white space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <span className="font-bold text-slate-900 text-base">
                  1. Thông tin Khách hàng &amp; Địa điểm Công trình
                </span>
                <span className="text-xs text-slate-400">Hồ sơ mới</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3.5">
                <div>
                  <label
                    htmlFor="manual-lead-phone"
                    className="block text-[13px] font-medium text-slate-700 mb-1"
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
                    pattern="0[0-9]{9}"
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
                    className={`w-full h-9 px-0 border-0 border-b rounded-none bg-transparent text-sm font-mono font-semibold text-[#1E3A8A] focus:outline-none ${fieldErrors.phone
                      ? 'border-rose-500 bg-rose-50/30 focus:border-rose-600'
                      : 'border-slate-200 focus:border-[#1E3A8A]'
                      }`}
                  />
                  {fieldErrors.phone && (
                    <p id="manual-lead-phone-err" className="mt-1 text-xs text-rose-700 font-medium">
                      {fieldErrors.phone}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="manual-lead-contact-name"
                    className="block text-[13px] font-medium text-slate-700 mb-1"
                  >
                    Người liên hệ
                  </label>
                  <input
                    id="manual-lead-contact-name"
                    name="contactName"
                    type="text"
                    defaultValue=""
                    placeholder="Họ tên khách hàng..."
                    className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                {liveMatches.length > 0 && (
                  <div className="col-span-full space-y-2.5 pt-1">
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
                            className={`h-8 px-3 rounded-lg text-xs font-semibold ${leadActionChoice === 'work_on_existing' && targetExistingLeadId === m.id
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
                            className={`h-8 px-3 rounded-lg text-xs font-semibold ${leadActionChoice === 'create_new'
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
                    htmlFor="manual-lead-email"
                    className="block text-[13px] font-medium text-slate-700 mb-1"
                  >
                    Email
                  </label>
                  <input
                    id="manual-lead-email"
                    name="email"
                    type="email"
                    defaultValue=""
                    placeholder="email@congty.vn"
                    className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manual-lead-company"
                    className="block text-[13px] font-medium text-slate-700 mb-1"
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
                    className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manual-lead-project-name"
                    className="block text-[13px] font-medium text-slate-700 mb-1"
                  >
                    Tên công trình / Dự án cụ thể
                  </label>
                  <input
                    id="manual-lead-project-name"
                    name="projectName"
                    type="text"
                    defaultValue=""
                    placeholder="VD: Hội trường UBND Q.1, Showroom Toyota Thủ Đức..."
                    className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm font-medium text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                  />
                  <span className="block text-[11px] text-slate-400 mt-1">
                    Tên công trình dùng kiểm tra trùng dự án; chủng loại SP tick chọn ở khối bên dưới.
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="manual-lead-contact-channel"
                    className="block text-[13px] font-medium text-slate-700 mb-1"
                  >
                    Phân loại KH &amp; Nguồn dự án <span className="text-rose-600">*</span>
                  </label>
                  <LeadClassificationDropdown
                    id="manual-lead-contact-channel"
                    value={selectedSource}
                    onChange={(val) => {
                      setSelectedSource(val);
                      if (canEditSourceWebsite && val.includes('Website Toàn Trung')) {
                        setSourceWebsite((prev) => prev || 'toantrung.com.vn');
                      }
                    }}
                  />
                </div>

                <VietnamAddressFields
                  underlineStyle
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

                <div>
                  <label
                    htmlFor="manual-lead-contacted-at"
                    className="block text-[13px] font-medium text-slate-700 mb-1"
                  >
                    Thời điểm khách liên hệ{' '}
                    <span className="text-[11px] font-normal text-slate-400">
                      (nhập tay · chỉ hiện trong hồ sơ)
                    </span>
                  </label>
                  <input
                    id="manual-lead-contacted-at"
                    name="contactedAt"
                    type="text"
                    defaultValue={(() => {
                      const d = new Date();
                      const dd = String(d.getDate()).padStart(2, '0');
                      const mm = String(d.getMonth() + 1).padStart(2, '0');
                      const yyyy = d.getFullYear();
                      const hh = String(d.getHours()).padStart(2, '0');
                      const min = String(d.getMinutes()).padStart(2, '0');
                      return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
                    })()}
                    placeholder="VD: 08/12/2026 09:30"
                    className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manual-lead-source-note"
                    className="block text-[13px] font-medium text-slate-700 mb-1"
                  >
                    Ghi chú thêm về nguồn (tùy chọn)
                  </label>
                  <input
                    id="manual-lead-source-note"
                    type="text"
                    value={estimatedBasis}
                    onChange={(e) => setEstimatedBasis(e.target.value)}
                    placeholder="VD: Khách tìm trên Google / anh Minh giới thiệu..."
                    className="w-full h-9 px-0 border-0 border-b border-slate-200 rounded-none bg-transparent text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </div>
            </div>

            {/* 2. KHỐI DƯỚI: Sản phẩm quan tâm & Ghi chú — đồng bộ 1-1 với Hồ sơ Lead đã tạo */}
            <div className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-white space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#1E3A8A]" />
                  <span className="font-bold text-slate-900 text-base">
                    2. Sản phẩm quan tâm *
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {currentUserRole === 'ADMIN' && onOpenProductCatalogModal && (
                    <button
                      type="button"
                      onClick={onOpenProductCatalogModal}
                      className="px-2.5 py-1 rounded-md border border-blue-200 bg-white hover:bg-blue-50 text-[#1E3A8A] text-xs font-bold transition"
                    >
                      + Quản lý danh mục
                    </button>
                  )}
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#1E3A8A] text-xs font-bold">
                    Đã chọn {selectedProductIds.length + customServiceItems.length} sản phẩm
                  </span>
                </div>
              </div>

              <div className={fieldErrors.products ? 'rounded-xl ring-1 ring-rose-400 p-1' : ''}>
                <LeadProductAccordionSelector
                  hideHeader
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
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
                    className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="manual-lead-initial-note"
                    className="block text-[13px] font-medium text-slate-700 mb-1.5"
                  >
                    Ghi chú tư vấn
                  </label>
                  <input
                    id="manual-lead-initial-note"
                    name="initialNote"
                    type="text"
                    defaultValue=""
                    placeholder="VD: Cần báo giá trong chiều nay..."
                    className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-slate-800 text-sm focus:outline-none focus:border-[#1E3A8A]"
                  />
                </div>
              </div>
            </div>

          </div>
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
              disabled={submitting}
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
            <button
              type="button"
              onPointerDown={startCornerResize}
              title="Kéo để chỉnh kích thước hoặc bấm để phóng to / thu gọn cửa sổ"
              aria-label="Phóng to hoặc kéo giãn cửa sổ"
              className="hidden sm:grid w-9 h-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 text-slate-500 hover:text-[#1E3A8A] place-items-center cursor-nwse-resize transition"
            >
              {modalSize.width && modalSize.width >= 780 ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div >

      {/* Xem Nhanh Hồ Sơ Lead (Preview Drawer / Modal) để người dùng không mất form nhập liệu */}
      {
        previewLeadId && (() => {
          const previewLead = existingLeads.find((l) => l.id === previewLeadId);
          if (!previewLead) return null;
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
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${STATUS_BADGE_MAP[previewLead.pipelineStatus] || 'bg-slate-100 text-slate-800'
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
        })()
      }
    </div >
  );
}

