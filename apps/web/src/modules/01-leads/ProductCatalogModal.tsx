'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Layers,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { ProductCatalogDto, ProductGroupOptionDto } from '@toantrung/contracts';
import { apiRequest } from '@/core/http/client';
import {
  DEFAULT_CATALOG_META,
  broadcastCatalogMetaUpdate,
  type ProductCatalogMetaDto,
} from './LeadProductAccordionSelector';

interface ProductCatalogModalProps {
  open: boolean;
  onClose: () => void;
  csrfToken?: string;
  onCatalogUpdated: () => Promise<void> | void;
}

export function ProductCatalogModal({
  open,
  onClose,
  csrfToken,
  onCatalogUpdated,
}: ProductCatalogModalProps) {
  const [activeTab, setActiveTab] = useState<'products' | 'brands'>('products');
  const [products, setProducts] = useState<ProductCatalogDto[]>([]);
  const [groups, setGroups] = useState<ProductGroupOptionDto[]>([]);
  const [activeGroupKey, setActiveGroupKey] = useState<string>('led_screen');
  const [catalogMeta, setCatalogMeta] = useState<ProductCatalogMetaDto>(DEFAULT_CATALOG_META);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Add product form
  const [newProductName, setNewProductName] = useState('');
  const [newProductUnit, setNewProductUnit] = useState('m2');
  const [creatingNewGroup, setCreatingNewGroup] = useState(false);
  const [newGroupLabel, setNewGroupLabel] = useState('');

  // Inline edit name
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [editingNameDraft, setEditingNameDraft] = useState('');

  // Inline sub-variant editor per product
  const [expandedVariantCode, setExpandedVariantCode] = useState<string | null>(null);
  const [newVariantDraft, setNewVariantDraft] = useState('');

  // Row 3-dot action menu & inline delete confirmation
  const [openMenuProductId, setOpenMenuProductId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  // Brand editor
  const [newBrandDraft, setNewBrandDraft] = useState('');

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [data, metaData] = await Promise.all([
        apiRequest<{
          products: ProductCatalogDto[];
          groups: ProductGroupOptionDto[];
        }>('/api/v1/leads/products?includeInactive=1', { skipCache: true }),
        apiRequest<ProductCatalogMetaDto>('/api/v1/leads/products/meta', {
          skipCache: true,
        }).catch(() => DEFAULT_CATALOG_META),
      ]);
      setProducts(data.products || []);
      setGroups(data.groups || []);
      setCatalogMeta({
        variantsByProductCode:
          metaData?.variantsByProductCode || DEFAULT_CATALOG_META.variantsByProductCode,
        brands:
          Array.isArray(metaData?.brands) && metaData.brands.length > 0
            ? metaData.brands
            : DEFAULT_CATALOG_META.brands,
      });
      if (
        data.groups &&
        data.groups.length > 0 &&
        !data.groups.some((g) => g.groupKey === activeGroupKey)
      ) {
        setActiveGroupKey(data.groups[0].groupKey);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh mục sản phẩm.');
    } finally {
      setLoading(false);
    }
  }, [activeGroupKey]);

  useEffect(() => {
    if (open) {
      void loadCatalog();
    } else {
      setOpenMenuProductId(null);
      setConfirmDeleteId(null);
    }
  }, [open, loadCatalog]);

  useEffect(() => {
    if (openMenuProductId === null) return;
    const onMouseDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuProductId(null);
        setConfirmDeleteId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuProductId(null);
        setConfirmDeleteId(null);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuProductId]);

  const visibleProducts = useMemo(
    () => products.filter((p) => (p.categoryGroup || 'other') === activeGroupKey),
    [products, activeGroupKey],
  );

  const persistCatalogMeta = async (
    nextMeta: ProductCatalogMetaDto,
    successMessage: string,
  ) => {
    setSaving(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const saved = await apiRequest<ProductCatalogMetaDto>('/api/v1/leads/products/meta', {
        method: 'PATCH',
        csrfToken,
        body: nextMeta,
      });
      const normalized: ProductCatalogMetaDto = {
        variantsByProductCode:
          saved.variantsByProductCode || nextMeta.variantsByProductCode,
        brands: saved.brands || nextMeta.brands,
      };
      setCatalogMeta(normalized);
      broadcastCatalogMetaUpdate(normalized);
      setFeedbackMsg(successMessage);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu cấu hình danh mục.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddProduct = async () => {
    const cleanName = newProductName.trim();
    if (!cleanName) {
      setErrorMsg('Vui lòng nhập tên sản phẩm cần thêm.');
      return;
    }
    if (creatingNewGroup && !newGroupLabel.trim()) {
      setErrorMsg('Vui lòng nhập tên nhóm sản phẩm mới.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const targetGroup = creatingNewGroup ? newGroupLabel.trim() : activeGroupKey;
      const res = await apiRequest<{
        product: ProductCatalogDto;
        groups: ProductGroupOptionDto[];
      }>('/api/v1/leads/products', {
        method: 'POST',
        csrfToken,
        body: {
          productName: cleanName,
          categoryGroup: targetGroup,
          ...(creatingNewGroup ? { categoryGroupLabel: newGroupLabel.trim() } : {}),
          unit: newProductUnit.trim() || 'm2',
        },
      });
      setNewProductName('');
      if (creatingNewGroup) {
        setCreatingNewGroup(false);
        setNewGroupLabel('');
        if (res.product.categoryGroup) {
          setActiveGroupKey(res.product.categoryGroup);
        }
      }
      setFeedbackMsg(`Đã thêm "${res.product.productName}" vào danh mục.`);
      await loadCatalog();
      await onCatalogUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể thêm sản phẩm.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (prod: ProductCatalogDto) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiRequest('/api/v1/leads/products', {
        method: 'PATCH',
        csrfToken,
        body: {
          productId: prod.id,
          isActive: !prod.isActive,
        },
      });
      await loadCatalog();
      await onCatalogUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đổi trạng thái sản phẩm.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRename = async (productId: number) => {
    const clean = editingNameDraft.trim();
    if (!clean) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiRequest('/api/v1/leads/products', {
        method: 'PATCH',
        csrfToken,
        body: {
          productId,
          productName: clean,
        },
      });
      setEditingProductId(null);
      setEditingNameDraft('');
      setFeedbackMsg(`Đã cập nhật tên sản phẩm thành "${clean}".`);
      await loadCatalog();
      await onCatalogUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể đổi tên sản phẩm.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (prod: ProductCatalogDto) => {
    setSaving(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const res = await apiRequest<{
        deleted: boolean;
        archived: boolean;
        referencedLeadCount: number;
        productName: string;
      }>(`/api/v1/leads/products?productId=${prod.id}`, {
        method: 'DELETE',
        csrfToken,
      });
      setOpenMenuProductId(null);
      setConfirmDeleteId(null);
      if (res.deleted) {
        setFeedbackMsg(`Đã xóa sản phẩm "${res.productName}" khỏi danh mục.`);
      } else {
        setFeedbackMsg(
          `Sản phẩm "${res.productName}" đang được gắn trên ${res.referencedLeadCount} hồ sơ Lead nên đã được chuyển sang Tạm ẩn để bảo toàn dữ liệu.`,
        );
      }
      await loadCatalog();
      await onCatalogUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa sản phẩm.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddVariantForProduct = async (productCode: string, productName: string) => {
    const clean = newVariantDraft.trim();
    if (!clean) return;
    const code = productCode.toUpperCase();
    const existing = catalogMeta.variantsByProductCode[code] || [];
    if (existing.some((v) => v.toLowerCase() === clean.toLowerCase())) {
      setErrorMsg(`Chủng loại "${clean}" đã tồn tại trong ${productName}.`);
      return;
    }
    const nextMap = {
      ...catalogMeta.variantsByProductCode,
      [code]: [...existing, clean],
    };
    setNewVariantDraft('');
    await persistCatalogMeta(
      { ...catalogMeta, variantsByProductCode: nextMap },
      `Đã thêm chủng loại "${clean}" cho ${productName}.`,
    );
  };

  const handleRemoveVariantForProduct = async (
    productCode: string,
    productName: string,
    variantLabel: string,
  ) => {
    const code = productCode.toUpperCase();
    const nextList = (catalogMeta.variantsByProductCode[code] || []).filter(
      (v) => v !== variantLabel,
    );
    const nextMap = { ...catalogMeta.variantsByProductCode };
    if (nextList.length > 0) {
      nextMap[code] = nextList;
    } else {
      delete nextMap[code];
    }
    await persistCatalogMeta(
      { ...catalogMeta, variantsByProductCode: nextMap },
      `Đã xóa chủng loại "${variantLabel}" khỏi ${productName}.`,
    );
  };

  const handleAddBrand = async () => {
    const clean = newBrandDraft.trim();
    if (!clean) return;
    if (catalogMeta.brands.some((b) => b.toLowerCase() === clean.toLowerCase())) {
      setErrorMsg(`Hãng "${clean}" đã có trong danh sách.`);
      return;
    }
    setNewBrandDraft('');
    await persistCatalogMeta(
      { ...catalogMeta, brands: [...catalogMeta.brands, clean] },
      `Đã thêm hãng "${clean}" vào danh sách Hãng sản xuất.`,
    );
  };

  const handleRemoveBrand = async (brand: string) => {
    const nextBrands = catalogMeta.brands.filter((b) => b !== brand);
    if (nextBrands.length === 0) {
      setErrorMsg('Cần giữ lại ít nhất 1 hãng sản xuất.');
      return;
    }
    await persistCatalogMeta(
      { ...catalogMeta, brands: nextBrands },
      `Đã xóa hãng "${brand}" khỏi danh sách.`,
    );
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/55 p-4">
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="shrink-0 px-5 py-3.5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#1E3A8A]/10 text-[#1E3A8A] flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Quản lý Danh mục Sản phẩm, Chủng loại &amp; Hãng (Admin)
              </h3>
              <p className="text-[11px] text-slate-500">
                Chỉ Admin mới thêm/sửa sản phẩm, chủng loại con của từng sản phẩm và danh sách Hãng sản xuất.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng quản lý danh mục sản phẩm"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-slate-200/70 flex items-center justify-center text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab switcher: Sản phẩm & Chủng loại | Hãng sản xuất */}
        <div className="shrink-0 px-5 pt-2.5 border-b border-slate-200 bg-white flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('products');
              setErrorMsg(null);
              setFeedbackMsg(null);
            }}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition inline-flex items-center gap-1.5 ${
              activeTab === 'products'
                ? 'border-[#0F275C] text-[#0F275C]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Sản phẩm &amp; Chủng loại con</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('brands');
              setErrorMsg(null);
              setFeedbackMsg(null);
            }}
            className={`px-3.5 py-2 text-xs font-bold border-b-2 transition inline-flex items-center gap-1.5 ${
              activeTab === 'brands'
                ? 'border-emerald-700 text-emerald-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Hãng sản xuất ({catalogMeta.brands.length})</span>
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800">
              {errorMsg}
            </div>
          )}
          {feedbackMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800">
              {feedbackMsg}
            </div>
          )}

          {activeTab === 'products' ? (
            <>
              {/* Create product or group bar */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    {creatingNewGroup
                      ? 'Tạo nhóm sản phẩm mới kèm sản phẩm đầu tiên'
                      : `Thêm sản phẩm mới vào nhóm: ${groups.find((g) => g.groupKey === activeGroupKey)?.label || activeGroupKey}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreatingNewGroup((prev) => !prev)}
                    className="text-xs font-bold text-[#1E3A8A] hover:underline"
                  >
                    {creatingNewGroup ? '← Quay lại chọn nhóm có sẵn' : '+ Tạo nhóm SP mới'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  {creatingNewGroup && (
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={newGroupLabel}
                        onChange={(e) => setNewGroupLabel(e.target.value)}
                        placeholder="Tên nhóm mới (VD: Khung & Bộ xử lý)"
                        className="w-full h-9 px-3 rounded-lg border border-blue-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                      />
                    </div>
                  )}
                  <div className={creatingNewGroup ? 'sm:col-span-5' : 'sm:col-span-7'}>
                    <input
                      type="text"
                      value={newProductName}
                      onChange={(e) => setNewProductName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddProduct();
                        }
                      }}
                      placeholder="Tên sản phẩm mới (VD: Màn hình LED Sân khấu, Bộ xử lý...)"
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      value={newProductUnit}
                      onChange={(e) => setNewProductUnit(e.target.value)}
                      placeholder="ĐVT (m2 / bộ)"
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                  <div className={creatingNewGroup ? 'sm:col-span-1' : 'sm:col-span-3'}>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleAddProduct()}
                      className="w-full h-9 px-3 rounded-lg bg-[#0F275C] hover:bg-[#1E3A8A] text-white text-xs font-bold inline-flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{creatingNewGroup ? 'Tạo' : 'Thêm SP'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 2-col browser: groups left, products + inline sub-variant editor right */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                <div className="sm:col-span-4 flex flex-col gap-1">
                  {groups.map((grp) => {
                    const active = grp.groupKey === activeGroupKey;
                    return (
                      <button
                        key={grp.groupKey}
                        type="button"
                        onClick={() => {
                          setActiveGroupKey(grp.groupKey);
                          setCreatingNewGroup(false);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between transition ${
                          active
                            ? 'bg-blue-50 text-[#1E3A8A] font-bold border-l-4 border-l-[#2563EB]'
                            : 'text-slate-700 hover:bg-slate-50 font-medium'
                        }`}
                      >
                        <span className="truncate">{grp.label}</span>
                        <span className="text-[11px] text-slate-400">({grp.productCount})</span>
                      </button>
                    );
                  })}
                </div>

                <div className="sm:col-span-8 rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                  {loading ? (
                    <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Đang tải danh mục...</span>
                    </div>
                  ) : visibleProducts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      Nhóm này chưa có sản phẩm nào. Hãy nhập tên sản phẩm bên trên để thêm.
                    </div>
                  ) : (
                    visibleProducts.map((prod) => {
                      const code = (prod.productCode || '').toUpperCase();
                      const variants = catalogMeta.variantsByProductCode[code] || [];
                      const isVariantOpen = expandedVariantCode === code;

                      return (
                        <div
                          key={prod.id}
                          className={`px-3.5 py-2.5 space-y-2 text-xs ${
                            !prod.isActive ? 'bg-slate-50/80 opacity-65' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              {editingProductId === prod.id ? (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={editingNameDraft}
                                    onChange={(e) => setEditingNameDraft(e.target.value)}
                                    className="h-7 px-2 rounded border border-blue-400 text-xs text-slate-900 flex-1"
                                  />
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => void handleSaveRename(prod.id)}
                                    className="h-7 px-2 rounded bg-emerald-600 text-white font-bold inline-flex items-center gap-1"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>Lưu</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingProductId(null)}
                                    className="h-7 px-2 rounded border border-slate-300 text-slate-600"
                                  >
                                    Hủy
                                  </button>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold text-slate-900">
                                    {prod.productName}
                                  </span>
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-mono">
                                    {prod.unit || 'm2'}
                                  </span>
                                  {variants.length > 0 && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#0F275C] font-bold">
                                      {variants.length} chủng loại con
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="relative flex items-center gap-1.5 shrink-0">
                              {!prod.isActive && (
                                <span className="px-2 py-0.5 rounded-md bg-slate-200/80 text-slate-600 text-[10px] font-semibold">
                                  Đang ẩn
                                </span>
                              )}
                              <button
                                type="button"
                                aria-label={`Thao tác sản phẩm ${prod.productName}`}
                                aria-expanded={openMenuProductId === prod.id}
                                aria-haspopup="menu"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  setOpenMenuProductId((prev) => (prev === prod.id ? null : prod.id));
                                }}
                                className={`w-8 h-7 rounded-lg border inline-flex items-center justify-center transition ${
                                  openMenuProductId === prod.id
                                    ? 'bg-[#0F275C] border-[#0F275C] text-white'
                                    : 'bg-white border-slate-200 hover:bg-slate-100 text-slate-600'
                                }`}
                                title="Thao tác (Sửa, Chủng loại, Ẩn, Xóa)"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>

                              {openMenuProductId === prod.id && (
                                <div
                                  ref={menuContainerRef}
                                  role="menu"
                                  className="absolute right-0 top-full mt-1 w-48 rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 py-1 z-30 text-xs"
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setEditingProductId(prod.id);
                                      setEditingNameDraft(prod.productName);
                                      setOpenMenuProductId(null);
                                    }}
                                    className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 inline-flex items-center gap-2 font-medium"
                                  >
                                    <Pencil className="w-3.5 h-3.5 text-slate-500" />
                                    <span>Sửa tên sản phẩm</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setExpandedVariantCode(isVariantOpen ? null : code);
                                      setNewVariantDraft('');
                                      setOpenMenuProductId(null);
                                    }}
                                    className="w-full px-3 py-2 text-left text-slate-700 hover:bg-blue-50/70 inline-flex items-center gap-2 font-medium"
                                  >
                                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#0F275C]" />
                                    <span>{isVariantOpen ? 'Đóng chủng loại con' : 'Chủng loại con'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    disabled={saving}
                                    onClick={() => {
                                      setOpenMenuProductId(null);
                                      void handleToggleActive(prod);
                                    }}
                                    className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 inline-flex items-center gap-2 font-medium disabled:opacity-50"
                                  >
                                    {prod.isActive ? (
                                      <>
                                        <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                                        <span>Tạm ẩn sản phẩm</span>
                                      </>
                                    ) : (
                                      <>
                                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                                        <span>Kích hoạt lại</span>
                                      </>
                                    )}
                                  </button>
                                  <div className="my-1 border-t border-slate-100" role="separator" />
                                  {confirmDeleteId === prod.id ? (
                                    <div className="px-2.5 py-1.5 space-y-1.5 bg-rose-50/70">
                                      <p className="text-[11px] font-semibold text-rose-800">
                                        Xác nhận xóa &ldquo;{prod.productName}&rdquo;?
                                      </p>
                                      <div className="flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          disabled={saving}
                                          onClick={() => void handleDeleteProduct(prod)}
                                          className="flex-1 h-7 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold disabled:opacity-50"
                                        >
                                          Xóa ngay
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteId(null)}
                                          className="h-7 px-2 rounded-md border border-slate-200 bg-white text-slate-600 text-[11px]"
                                        >
                                          Hủy
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => setConfirmDeleteId(prod.id)}
                                      className="w-full px-3 py-2 text-left text-rose-600 hover:bg-rose-50 inline-flex items-center gap-2 font-semibold"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Xóa sản phẩm</span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Khung quản lý chủng loại con cho đúng sản phẩm này */}
                          {isVariantOpen && (
                            <div className="rounded-lg border border-blue-200/80 bg-blue-50/35 p-2.5 space-y-2">
                              <div className="text-[11px] font-bold text-[#0F275C]">
                                Chủng loại con của &ldquo;{prod.productName}&rdquo;
                              </div>
                              {variants.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {variants.map((v) => (
                                    <span
                                      key={v}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-blue-200 text-[#0F275C] text-[11px] font-semibold"
                                    >
                                      <span>{v}</span>
                                      <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() =>
                                          void handleRemoveVariantForProduct(
                                            code,
                                            prod.productName,
                                            v,
                                          )
                                        }
                                        className="text-slate-400 hover:text-rose-600"
                                        title={`Xóa ${v}`}
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-[11px] text-slate-500">
                                  Sản phẩm này hiện chưa có chủng loại con (không hiện khung chọn phụ khi tạo Lead).
                                </p>
                              )}
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={newVariantDraft}
                                  onChange={(e) => setNewVariantDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      void handleAddVariantForProduct(code, prod.productName);
                                    }
                                  }}
                                  placeholder="Nhập chủng loại mới (VD: P1.5 Indoor, P6 Outdoor...)"
                                  className="flex-1 h-8 px-2.5 rounded-lg border border-blue-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#0F275C]"
                                />
                                <button
                                  type="button"
                                  disabled={saving || !newVariantDraft.trim()}
                                  onClick={() =>
                                    void handleAddVariantForProduct(code, prod.productName)
                                  }
                                  className="h-8 px-3 rounded-lg bg-[#0F275C] hover:bg-[#1E3A8A] text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 shrink-0"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Thêm chủng loại</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          ) : (
            /* Tab 2: Quản lý Hãng sản xuất */
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 space-y-2.5">
                <span className="block text-xs font-bold text-emerald-950">
                  Thêm Hãng sản xuất mới (tự động đồng bộ vào Tạo Lead, Hồ sơ Lead &amp; Cột Hãng)
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newBrandDraft}
                    onChange={(e) => setNewBrandDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddBrand();
                      }
                    }}
                    placeholder="Nhập tên hãng mới (VD: Samsung, LG, Novastar, LianTronics...)"
                    className="flex-1 h-9 px-3 rounded-lg border border-emerald-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-emerald-700"
                  />
                  <button
                    type="button"
                    disabled={saving || !newBrandDraft.trim()}
                    onClick={() => void handleAddBrand()}
                    className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm hãng</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                <span className="block text-xs font-bold text-slate-800">
                  Danh sách Hãng sản xuất đang hoạt động ({catalogMeta.brands.length})
                </span>
                <div className="flex flex-wrap gap-2">
                  {catalogMeta.brands.map((brand) => (
                    <span
                      key={brand}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold"
                    >
                      <span>{brand}</span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleRemoveBrand(brand)}
                        className="text-emerald-600 hover:text-rose-600"
                        title={`Xóa hãng ${brand}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
