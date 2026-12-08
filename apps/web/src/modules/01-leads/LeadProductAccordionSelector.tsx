'use client';

import React, { memo, useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Layers, Plus, Search, X } from 'lucide-react';
import type { ProductCatalogDto } from '@toantrung/contracts';
import { apiRequest } from '@/core/http/client';

export interface ProductCatalogMetaDto {
  variantsByProductCode: Record<string, string[]>;
  brands: string[];
}

export const DEFAULT_CATALOG_META: ProductCatalogMetaDto = {
  variantsByProductCode: {
    LED_INDOOR: [
      'P0.9 Indoor',
      'P1.25 Indoor',
      'P1.5 Indoor',
      'P1.8 Indoor',
      'P2 Indoor',
      'P2.5 Indoor',
      'P3 Indoor',
    ],
    LED_OUTDOOR: [
      'P2.5 Outdoor',
      'P3 Outdoor',
      'P4 Outdoor',
      'P5 Outdoor',
      'P10 Outdoor',
    ],
  },
  brands: [
    'Qiangli',
    'GKGD',
    'Absen',
    'Unilumin',
    'Leyard',
    'Lampro',
    'Hikvision',
    'Dahua',
    'Nationstar',
    'Kinglight',
  ],
};

export const PRODUCT_CATALOG_META_UPDATED_EVENT = 'tt-product-catalog-meta-updated';

const LED_BRAND_PREFIX = 'Hãng LED: ';

let cachedCatalogMeta: ProductCatalogMetaDto | null = null;
let inflightCatalogMetaPromise: Promise<ProductCatalogMetaDto> | null = null;

export function broadcastCatalogMetaUpdate(next: ProductCatalogMetaDto) {
  cachedCatalogMeta = next;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PRODUCT_CATALOG_META_UPDATED_EVENT, { detail: next }));
  }
}

async function fetchCatalogMeta(forceFresh = false): Promise<ProductCatalogMetaDto> {
  if (!forceFresh && cachedCatalogMeta) return cachedCatalogMeta;
  if (!forceFresh && inflightCatalogMetaPromise) return inflightCatalogMetaPromise;
  inflightCatalogMetaPromise = apiRequest<ProductCatalogMetaDto>('/api/v1/leads/products/meta', {
    skipCache: forceFresh,
  })
    .then((res) => {
      const normalized: ProductCatalogMetaDto = {
        variantsByProductCode:
          res?.variantsByProductCode && typeof res.variantsByProductCode === 'object'
            ? res.variantsByProductCode
            : DEFAULT_CATALOG_META.variantsByProductCode,
        brands:
          Array.isArray(res?.brands) && res.brands.length > 0
            ? res.brands
            : DEFAULT_CATALOG_META.brands,
      };
      cachedCatalogMeta = normalized;
      return normalized;
    })
    .catch(() => cachedCatalogMeta || DEFAULT_CATALOG_META)
    .finally(() => {
      inflightCatalogMetaPromise = null;
    });
  return inflightCatalogMetaPromise;
}

const GROUP_LABELS: Record<string, { title: string; hint: string }> = {
  led_screen: {
    title: 'Màn hình LED',
    hint: 'Indoor, Outdoor, Cong, GOB, COB, trong suốt, LCD, cổng chào...',
  },
  electronic_board: {
    title: 'Bảng điện tử',
    hint: 'Bảng năng suất, an toàn, marathon, modbus, đồng hồ, giá vàng, 7 đoạn...',
  },
  other: {
    title: 'Nhu cầu khác',
    hint: 'Linh kiện vật tư, Hỏi thuê, Sửa chữa bảo hành, Di dời, nhập tay nhu cầu khác...',
  },
};

function getProductGroupKey(p: ProductCatalogDto): string {
  if (p.categoryGroup && p.categoryGroup.trim()) return p.categoryGroup.trim();
  if (p.category === 'MAN_HINH_LED') return 'led_screen';
  if (p.category === 'BANG_DIEN_TU') return 'electronic_board';
  return 'other';
}

function getProductVariants(
  p: ProductCatalogDto,
  variantsByCode: Record<string, string[]>,
): string[] {
  const code = (p.productCode || '').trim().toUpperCase();
  if (code && Array.isArray(variantsByCode[code]) && variantsByCode[code].length > 0) {
    return variantsByCode[code];
  }
  return [];
}

export interface LeadProductAccordionSelectorProps {
  products: ProductCatalogDto[];
  selectedIds: number[];
  onToggleProduct: (id: number) => void;
  customItems: string[];
  onAddCustomItem: (item: string) => void;
  onRemoveCustomItem: (item: string) => void;
  searchInputId?: string;
  headerRightSlot?: React.ReactNode;
  hideHeader?: boolean;
  disabled?: boolean;
}

export const LeadProductAccordionSelector = memo(function LeadProductAccordionSelector({
  products,
  selectedIds,
  onToggleProduct,
  customItems,
  onAddCustomItem,
  onRemoveCustomItem,
  searchInputId,
  headerRightSlot,
  hideHeader = false,
  disabled = false,
}: LeadProductAccordionSelectorProps) {
  const [search, setSearch] = useState('');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    led_screen: false,
    electronic_board: false,
    other: false,
  });
  const [customDraft, setCustomDraft] = useState('');
  const [brandOpen, setBrandOpen] = useState(false);
  const [catalogMeta, setCatalogMeta] = useState<ProductCatalogMetaDto>(
    cachedCatalogMeta || DEFAULT_CATALOG_META,
  );

  useEffect(() => {
    let active = true;
    void fetchCatalogMeta().then((data) => {
      if (active) setCatalogMeta(data);
    });
    const onUpdated = (ev: Event) => {
      const customEv = ev as CustomEvent<ProductCatalogMetaDto>;
      if (customEv.detail) {
        setCatalogMeta(customEv.detail);
      } else {
        void fetchCatalogMeta(true).then((data) => {
          if (active) setCatalogMeta(data);
        });
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener(PRODUCT_CATALOG_META_UPDATED_EVENT, onUpdated);
    }
    return () => {
      active = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener(PRODUCT_CATALOG_META_UPDATED_EVENT, onUpdated);
      }
    };
  }, []);

  const grouped = useMemo(() => {
    const coreOrder = ['led_screen', 'electronic_board', 'other'];
    const map = new Map<
      string,
      { key: string; title: string; hint: string; items: ProductCatalogDto[]; selectedCount: number }
    >();

    for (const k of coreOrder) {
      map.set(k, {
        key: k,
        title: GROUP_LABELS[k]?.title || k,
        hint: GROUP_LABELS[k]?.hint || '',
        items: [],
        selectedCount: 0,
      });
    }

    const q = search.trim().toLowerCase();
    for (const p of products) {
      const k = getProductGroupKey(p);
      const existing = map.get(k) || {
        key: k,
        title: p.categoryGroupLabel || GROUP_LABELS[k]?.title || k,
        hint: GROUP_LABELS[k]?.hint || '',
        items: [],
        selectedCount: 0,
      };
      if (selectedIds.includes(p.id)) {
        existing.selectedCount += 1;
      }
      if (
        !q ||
        p.productName.toLowerCase().includes(q) ||
        (p.productCode || '').toLowerCase().includes(q)
      ) {
        existing.items.push(p);
      }
      map.set(k, existing);
    }

    return Array.from(map.values()).filter((g) =>
      q ? g.items.length > 0 : g.items.length > 0 || coreOrder.includes(g.key),
    );
  }, [products, selectedIds, search]);

  const selectedProducts = useMemo(
    () => products.filter((p) => selectedIds.includes(p.id)),
    [products, selectedIds],
  );

  const handleProductToggle = (p: ProductCatalogDto) => {
    const isCurrentlySelected = selectedIds.includes(p.id);
    if (isCurrentlySelected) {
      const variants = getProductVariants(p, catalogMeta.variantsByProductCode);
      if (variants.length > 0) {
        const variantSet = new Set(variants);
        customItems
          .filter((item) => variantSet.has(item))
          .forEach((item) => onRemoveCustomItem(item));
      }
    }
    onToggleProduct(p.id);
  };

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleAddCustom = () => {
    const trimmed = customDraft.trim();
    if (!trimmed) return;
    onAddCustomItem(trimmed);
    setCustomDraft('');
  };

  const isSearching = search.trim().length > 0;
  const totalSelected = selectedIds.length + customItems.length;

  const selectedBrands = useMemo(
    () =>
      customItems
        .filter((item) => item.startsWith(LED_BRAND_PREFIX))
        .map((item) => item.slice(LED_BRAND_PREFIX.length).trim())
        .filter(Boolean),
    [customItems],
  );

  return (
    <div className="space-y-3">
      {!hideHeader && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[13px] font-bold text-slate-900">
            <Layers className="w-4 h-4 text-[#0F275C]" />
            <span>
              Sản phẩm quan tâm <span className="text-rose-600">*</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {headerRightSlot}
            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#0F275C] text-[11px] font-bold tabular-nums">
              Đã chọn {totalSelected} mục
            </span>
          </div>
        </div>
      )}

      {/* Các thẻ sản phẩm, Chủng loại con & Hãng sản xuất đang được chọn */}
      {(selectedProducts.length > 0 || customItems.length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {selectedProducts.map((sel) => {
            const variants = getProductVariants(sel, catalogMeta.variantsByProductCode);
            const hasSpecificVariant =
              variants.length > 0 && customItems.some((item) => variants.includes(item));
            // Nếu đã chọn chủng loại con (VD: P1.5 Indoor / P4 Outdoor) thì hiển thị thẳng tên chủng loại con
            if (hasSpecificVariant) return null;
            return (
              <span
                key={sel.id}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#0F275C] text-xs font-semibold"
              >
                <span>{sel.productName}</span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => handleProductToggle(sel)}
                    className="hover:text-rose-600 ml-0.5"
                    title="Bỏ chọn sản phẩm này"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            );
          })}
          {customItems.map((item) => {
            const isBrand = item.startsWith(LED_BRAND_PREFIX);
            return (
              <span
                key={item}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                  isBrand
                    ? 'bg-emerald-50 border border-emerald-300 text-emerald-900'
                    : 'bg-[#0F275C] text-white'
                }`}
              >
                <span>{item}</span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => onRemoveCustomItem(item)}
                    className={isBrand ? 'hover:text-rose-600 ml-0.5' : 'hover:text-amber-300 ml-0.5'}
                    title="Bỏ mục này"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      )}

      {/* Ô tìm nhanh sản phẩm */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          id={searchInputId}
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm nhanh sản phẩm (VD: LED Outdoor, Bảng năng suất, Sửa chữa...)"
          className="w-full h-9 pl-8 pr-8 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-[#0F275C]"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Các nhóm Accordion bấm vào mới sổ danh sách sản phẩm */}
      <div className="space-y-2">
        {grouped.map((group) => {
          const isOpen = isSearching || Boolean(openGroups[group.key]);
          const selectedWithVariants = group.items
            .filter((p) => selectedIds.includes(p.id))
            .map((p) => ({
              product: p,
              variants: getProductVariants(p, catalogMeta.variantsByProductCode),
            }))
            .filter((x) => x.variants.length > 0);

          return (
            <div
              key={group.key}
              className={`rounded-xl border overflow-hidden transition ${
                isOpen
                  ? 'border-[#0F275C]/30 bg-white shadow-2xs'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleGroup(group.key)}
                className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition ${
                  isOpen
                    ? 'bg-blue-50/60 border-b border-blue-100'
                    : 'bg-white hover:bg-slate-50/80'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-[#0F275C] shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className="text-xs font-bold text-[#0F172A] shrink-0">{group.title}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600 tabular-nums shrink-0">
                    {group.items.length} sản phẩm
                  </span>
                  {group.selectedCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#0F275C] text-white text-[10px] font-bold tabular-nums shrink-0">
                      {group.selectedCount} đã chọn
                    </span>
                  )}
                </div>
                {!isOpen && (
                  <span className="hidden sm:inline text-[11px] text-slate-400 truncate max-w-[260px]">
                    {group.hint}
                  </span>
                )}
              </button>

              {isOpen && (
                <div className="p-3 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                    {group.items.map((p) => {
                      const checked = selectedIds.includes(p.id);
                      const hasVariants =
                        getProductVariants(p, catalogMeta.variantsByProductCode).length > 0;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => handleProductToggle(p)}
                          className={`px-2.5 py-2 rounded-lg border text-left text-xs flex items-center justify-between gap-2 transition disabled:opacity-60 ${
                            checked
                              ? 'border-[#0F275C] bg-blue-50/70 text-[#0F275C] font-semibold'
                              : 'border-slate-200/80 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 font-medium'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4 h-4 rounded border grid place-items-center shrink-0 ${
                                checked
                                  ? 'bg-[#0F275C] border-[#0F275C] text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </span>
                            <span className="leading-snug">{p.productName}</span>
                          </span>
                          {hasVariants && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100/80 text-[#0F275C] font-semibold shrink-0">
                              Chủng loại
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Chủng loại con (cấu hình động từ Admin — mặc định chỉ Màn hình LED Indoor & Outdoor) */}
                  {selectedWithVariants.length > 0 && (
                    <div className="pt-2.5 border-t border-slate-200/80">
                      <div className="rounded-xl border border-blue-100 bg-blue-50/30 p-2.5 space-y-2">
                        <div className="text-[11px] font-bold text-[#0F275C]">
                          Chủng loại con theo sản phẩm đã chọn
                        </div>
                        {selectedWithVariants.map(({ product, variants }) => (
                          <div key={product.id} className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold text-slate-700 min-w-[125px]">
                              {product.productName}:
                            </span>
                            {variants.map((label) => {
                              const active = customItems.includes(label);
                              return (
                                <button
                                  key={label}
                                  type="button"
                                  disabled={disabled}
                                  onClick={() =>
                                    active ? onRemoveCustomItem(label) : onAddCustomItem(label)
                                  }
                                  className={`px-2.5 py-0.5 rounded-md border text-[11px] font-semibold transition ${
                                    active
                                      ? 'border-[#0F275C] bg-[#0F275C] text-white shadow-2xs'
                                      : 'border-slate-200 bg-white text-slate-700 hover:border-[#0F275C]/50'
                                  }`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Ô bổ sung nhu cầu / sản phẩm nhập tay đặt gọn bên trong mục "Nhu cầu khác" */}
                  {group.key === 'other' && !disabled && (
                    <div className="pt-2.5 border-t border-slate-100 space-y-1.5">
                      <span className="block text-[11px] font-semibold text-slate-500">
                        Bổ sung nhu cầu / sản phẩm nhập tay (ngoài danh mục sẵn có):
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={customDraft}
                          onChange={(e) => setCustomDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddCustom();
                            }
                          }}
                          placeholder="Nhập tên nhu cầu / quy cách đặc thù..."
                          className="flex-1 h-8 px-3 rounded-lg border border-slate-200 bg-slate-50/50 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-[#0F275C]"
                        />
                        <button
                          type="button"
                          onClick={handleAddCustom}
                          disabled={!customDraft.trim()}
                          className="h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Thêm
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Mục Hãng sản xuất dạng bấm sổ ra gọn gàng (danh sách do Admin quản lý) */}
      <div
        className={`rounded-xl border overflow-hidden transition ${
          brandOpen
            ? 'border-emerald-300 bg-white shadow-2xs'
            : 'border-slate-200 bg-white hover:border-slate-300'
        }`}
      >
        <button
          type="button"
          onClick={() => setBrandOpen((prev) => !prev)}
          className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition ${
            brandOpen
              ? 'bg-emerald-50/70 border-b border-emerald-100'
              : 'bg-white hover:bg-slate-50/80'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {brandOpen ? (
              <ChevronDown className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            )}
            <span className="text-xs font-bold text-[#0F172A] shrink-0">Hãng sản xuất</span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600 tabular-nums shrink-0">
              {catalogMeta.brands.length} hãng
            </span>
            {selectedBrands.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-700 text-white text-[10px] font-bold truncate max-w-[200px]">
                {selectedBrands.join(', ')}
              </span>
            )}
          </div>
          {!brandOpen && (
            <span className="hidden sm:inline text-[11px] text-slate-400 truncate max-w-[260px]">
              {catalogMeta.brands.slice(0, 6).join(', ')}...
            </span>
          )}
        </button>

        {brandOpen && (
          <div className="p-3 bg-emerald-50/20">
            <div className="flex flex-wrap items-center gap-1.5">
              {catalogMeta.brands.map((brand) => {
                const label = `${LED_BRAND_PREFIX}${brand}`;
                const active = customItems.includes(label);
                return (
                  <button
                    key={brand}
                    type="button"
                    disabled={disabled}
                    onClick={() => (active ? onRemoveCustomItem(label) : onAddCustomItem(label))}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                      active
                        ? 'border-emerald-700 bg-emerald-700 text-white shadow-2xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-400'
                    }`}
                  >
                    {brand}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
});
