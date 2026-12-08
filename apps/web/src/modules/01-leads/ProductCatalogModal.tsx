'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Layers, Pencil, Plus, RefreshCw, SlidersHorizontal, Tag, X } from 'lucide-react';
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
      setErrorMsg(err instanceof Error ? err.message : 'KhÃ´ng thá»ƒ táº£i danh má»¥c sáº£n pháº©m.');
    } finally {
      setLoading(false);
    }
  }, [activeGroupKey]);

  useEffect(() => {
    if (open) {
      void loadCatalog();
    }
  }, [open, loadCatalog]);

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
      setErrorMsg(err instanceof Error ? err.message : 'KhÃ´ng thá»ƒ lÆ°u cáº¥u hÃ¬nh danh má»¥c.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddProduct = async () => {
    const cleanName = newProductName.trim();
    if (!cleanName) {
      setErrorMsg('Vui lÃ²ng nháº­p tÃªn sáº£n pháº©m cáº§n thÃªm.');
      return;
    }
    if (creatingNewGroup && !newGroupLabel.trim()) {
      setErrorMsg('Vui lÃ²ng nháº­p tÃªn nhÃ³m sáº£n pháº©m má»›i.');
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
      setFeedbackMsg(`ÄÃ£ thÃªm "${res.product.productName}" vÃ o danh má»¥c.`);
      await loadCatalog();
      await onCatalogUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'KhÃ´ng thá»ƒ thÃªm sáº£n pháº©m.');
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
      setErrorMsg(err instanceof Error ? err.message : 'KhÃ´ng thá»ƒ Ä‘á»•i tráº¡ng thÃ¡i sáº£n pháº©m.');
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
      setFeedbackMsg(`ÄÃ£ cáº­p nháº­t tÃªn sáº£n pháº©m thÃ nh "${clean}".`);
      await loadCatalog();
      await onCatalogUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'KhÃ´ng thá»ƒ Ä‘á»•i tÃªn sáº£n pháº©m.');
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
      setErrorMsg(`Chá»§ng loáº¡i "${clean}" Ä‘Ã£ tá»“n táº¡i trong ${productName}.`);
      return;
    }
    const nextMap = {
      ...catalogMeta.variantsByProductCode,
      [code]: [...existing, clean],
    };
    setNewVariantDraft('');
    await persistCatalogMeta(
      { ...catalogMeta, variantsByProductCode: nextMap },
      `ÄÃ£ thÃªm chá»§ng loáº¡i "${clean}" cho ${productName}.`,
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
      `ÄÃ£ xÃ³a chá»§ng loáº¡i "${variantLabel}" khá»i ${productName}.`,
    );
  };

  const handleAddBrand = async () => {
    const clean = newBrandDraft.trim();
    if (!clean) return;
    if (catalogMeta.brands.some((b) => b.toLowerCase() === clean.toLowerCase())) {
      setErrorMsg(`HÃ£ng "${clean}" Ä‘Ã£ cÃ³ trong danh sÃ¡ch.`);
      return;
    }
    setNewBrandDraft('');
    await persistCatalogMeta(
      { ...catalogMeta, brands: [...catalogMeta.brands, clean] },
      `ÄÃ£ thÃªm hÃ£ng "${clean}" vÃ o danh sÃ¡ch HÃ£ng sáº£n xuáº¥t.`,
    );
  };

  const handleRemoveBrand = async (brand: string) => {
    const nextBrands = catalogMeta.brands.filter((b) => b !== brand);
    if (nextBrands.length === 0) {
      setErrorMsg('Cáº§n giá»¯ láº¡i Ã­t nháº¥t 1 hÃ£ng sáº£n xuáº¥t.');
      return;
    }
    await persistCatalogMeta(
      { ...catalogMeta, brands: nextBrands },
      `ÄÃ£ xÃ³a hÃ£ng "${brand}" khá»i danh sÃ¡ch.`,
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
                Quáº£n lÃ½ Danh má»¥c Sáº£n pháº©m, Chá»§ng loáº¡i &amp; HÃ£ng (Admin)
              </h3>
              <p className="text-[11px] text-slate-500">
                Chá»‰ Admin má»›i thÃªm/sá»­a sáº£n pháº©m, chá»§ng loáº¡i con cá»§a tá»«ng sáº£n pháº©m vÃ  danh sÃ¡ch HÃ£ng sáº£n xuáº¥t.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="ÄÃ³ng quáº£n lÃ½ danh má»¥c sáº£n pháº©m"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-slate-200/70 flex items-center justify-center text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab switcher: Sáº£n pháº©m & Chá»§ng loáº¡i | HÃ£ng sáº£n xuáº¥t */}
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
            <span>Sáº£n pháº©m &amp; Chá»§ng loáº¡i con</span>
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
            <span>HÃ£ng sáº£n xuáº¥t ({catalogMeta.brands.length})</span>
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
                      ? 'Táº¡o nhÃ³m sáº£n pháº©m má»›i kÃ¨m sáº£n pháº©m Ä‘áº§u tiÃªn'
                      : `ThÃªm sáº£n pháº©m má»›i vÃ o nhÃ³m: ${groups.find((g) => g.groupKey === activeGroupKey)?.label || activeGroupKey}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreatingNewGroup((prev) => !prev)}
                    className="text-xs font-bold text-[#1E3A8A] hover:underline"
                  >
                    {creatingNewGroup ? 'â† Quay láº¡i chá»n nhÃ³m cÃ³ sáºµn' : '+ Táº¡o nhÃ³m SP má»›i'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  {creatingNewGroup && (
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={newGroupLabel}
                        onChange={(e) => setNewGroupLabel(e.target.value)}
                        placeholder="TÃªn nhÃ³m má»›i (VD: Khung & Bá»™ xá»­ lÃ½)"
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
                      placeholder="TÃªn sáº£n pháº©m má»›i (VD: MÃ n hÃ¬nh LED SÃ¢n kháº¥u, Bá»™ xá»­ lÃ½...)"
                      className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      value={newProductUnit}
                      onChange={(e) => setNewProductUnit(e.target.value)}
                      placeholder="ÄVT (m2 / bá»™)"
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
                      <span>{creatingNewGroup ? 'Táº¡o' : 'ThÃªm SP'}</span>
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
                      <span>Äang táº£i danh má»¥c...</span>
                    </div>
                  ) : visibleProducts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      NhÃ³m nÃ y chÆ°a cÃ³ sáº£n pháº©m nÃ o. HÃ£y nháº­p tÃªn sáº£n pháº©m bÃªn trÃªn Ä‘á»ƒ thÃªm.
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
                                    <span>LÆ°u</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingProductId(null)}
                                    className="h-7 px-2 rounded border border-slate-300 text-slate-600"
                                  >
                                    Há»§y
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
                                      {variants.length} chá»§ng loáº¡i con
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setExpandedVariantCode(isVariantOpen ? null : code);
                                  setNewVariantDraft('');
                                }}
                                className={`h-7 px-2 rounded border font-semibold transition inline-flex items-center gap-1 ${
                                  isVariantOpen
                                    ? 'bg-[#0F275C] border-[#0F275C] text-white'
                                    : 'bg-blue-50/70 border-blue-200 text-[#0F275C] hover:bg-blue-100'
                                }`}
                                title="ThÃªm / sá»­a chá»§ng loáº¡i con cho sáº£n pháº©m nÃ y"
                              >
                                <SlidersHorizontal className="w-3 h-3" />
                                <span>Chá»§ng loáº¡i</span>
                              </button>
                              {editingProductId !== prod.id && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingProductId(prod.id);
                                    setEditingNameDraft(prod.productName);
                                  }}
                                  className="h-7 px-2 rounded border border-slate-200 hover:bg-slate-50 text-slate-600 inline-flex items-center gap-1"
                                  title="Äá»•i tÃªn sáº£n pháº©m"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Sá»­a</span>
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => void handleToggleActive(prod)}
                                className={`h-7 px-2.5 rounded font-semibold border transition ${
                                  prod.isActive
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                                    : 'bg-slate-100 border-slate-300 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {prod.isActive ? 'Äang dÃ¹ng' : 'Äang áº©n'}
                              </button>
                            </div>
                          </div>

                          {/* Khung quáº£n lÃ½ chá»§ng loáº¡i con cho Ä‘Ãºng sáº£n pháº©m nÃ y */}
                          {isVariantOpen && (
                            <div className="rounded-lg border border-blue-200/80 bg-blue-50/35 p-2.5 space-y-2">
                              <div className="text-[11px] font-bold text-[#0F275C]">
                                Chá»§ng loáº¡i con cá»§a &ldquo;{prod.productName}&rdquo;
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
                                        title={`XÃ³a ${v}`}
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-[11px] text-slate-500">
                                  Sáº£n pháº©m nÃ y hiá»‡n chÆ°a cÃ³ chá»§ng loáº¡i con (khÃ´ng hiá»‡n khung chá»n phá»¥ khi táº¡o Lead).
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
                                  placeholder="Nháº­p chá»§ng loáº¡i má»›i (VD: P1.5 Indoor, P6 Outdoor...)"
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
                                  <span>ThÃªm chá»§ng loáº¡i</span>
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
            /* Tab 2: Quáº£n lÃ½ HÃ£ng sáº£n xuáº¥t */
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 space-y-2.5">
                <span className="block text-xs font-bold text-emerald-950">
                  ThÃªm HÃ£ng sáº£n xuáº¥t má»›i (tá»± Ä‘á»™ng Ä‘á»“ng bá»™ vÃ o Táº¡o Lead, Há»“ sÆ¡ Lead &amp; Cá»™t HÃ£ng)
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
                    placeholder="Nháº­p tÃªn hÃ£ng má»›i (VD: Samsung, LG, Novastar, LianTronics...)"
                    className="flex-1 h-9 px-3 rounded-lg border border-emerald-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-emerald-700"
                  />
                  <button
                    type="button"
                    disabled={saving || !newBrandDraft.trim()}
                    onClick={() => void handleAddBrand()}
                    className="h-9 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>ThÃªm hÃ£ng</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                <span className="block text-xs font-bold text-slate-800">
                  Danh sÃ¡ch HÃ£ng sáº£n xuáº¥t Ä‘ang hoáº¡t Ä‘á»™ng ({catalogMeta.brands.length})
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
                        title={`XÃ³a hÃ£ng ${brand}`}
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
