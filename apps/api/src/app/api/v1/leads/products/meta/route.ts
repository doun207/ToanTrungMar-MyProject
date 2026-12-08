import { prisma } from '@toantrung/database';
import {
  enforceMutationRateLimit,
  jsonError,
  jsonSuccess,
} from '../../../../../../core/http';
import { requirePermissionSession } from '../../../../../../core/permissions';
import { bumpDomainRevisions } from '../../../../../../core/cache/server-data-cache';

const SETTING_KEY = 'lead_product_catalog_meta_v1';

export interface ProductCatalogMetaPayload {
  variantsByProductCode: Record<string, string[]>;
  brands: string[];
}

export const DEFAULT_PRODUCT_CATALOG_META: ProductCatalogMetaPayload = {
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

function sanitizeStringList(raw: unknown, maxItems: number, maxLen = 60): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, maxLen);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length >= maxItems) break;
  }
  return out;
}

function sanitizeMeta(raw: unknown): ProductCatalogMetaPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return DEFAULT_PRODUCT_CATALOG_META;
  }
  const obj = raw as Record<string, unknown>;
  const rawVariants = obj.variantsByProductCode;
  const variantsByProductCode: Record<string, string[]> = {};
  if (rawVariants && typeof rawVariants === 'object' && !Array.isArray(rawVariants)) {
    for (const [k, v] of Object.entries(rawVariants as Record<string, unknown>)) {
      const code = k.trim().toUpperCase().slice(0, 60);
      if (!code) continue;
      const list = sanitizeStringList(v, 30, 60);
      if (list.length > 0) {
        variantsByProductCode[code] = list;
      }
    }
  } else {
    Object.assign(variantsByProductCode, DEFAULT_PRODUCT_CATALOG_META.variantsByProductCode);
  }

  const brands = Array.isArray(obj.brands)
    ? sanitizeStringList(obj.brands, 40, 50)
    : DEFAULT_PRODUCT_CATALOG_META.brands;

  return {
    variantsByProductCode,
    brands: brands.length > 0 ? brands : DEFAULT_PRODUCT_CATALOG_META.brands,
  };
}

export async function GET(request: Request) {
  const auth = await requirePermissionSession(request, 'LEAD_VIEW_OWN');
  if (!auth.ok) return auth.response;

  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: SETTING_KEY },
      select: { value: true, updatedAt: true },
    });

    let meta = DEFAULT_PRODUCT_CATALOG_META;
    if (row?.value) {
      try {
        meta = sanitizeMeta(JSON.parse(row.value));
      } catch {
        meta = DEFAULT_PRODUCT_CATALOG_META;
      }
    }

    return jsonSuccess({
      ...meta,
      canManage: auth.user.roleCode === 'ADMIN',
      updatedAt: row?.updatedAt?.toISOString() ?? null,
    });
  } catch (err) {
    return jsonError(
      'PRODUCT_CATALOG_META_FETCH_FAILED',
      err instanceof Error ? err.message : 'Không thể tải cấu hình chủng loại & hãng sản xuất.',
      500,
    );
  }
}

export async function PATCH(request: Request) {
  const auth = await requirePermissionSession(request, 'SYSTEM_USER_ADMIN');
  if (!auth.ok) return auth.response;
  if (auth.user.roleCode !== 'ADMIN') {
    return jsonError(
      'FORBIDDEN',
      'Chỉ tài khoản Quản trị (Admin) mới được chỉnh sửa chủng loại sản phẩm & hãng sản xuất.',
      403,
    );
  }
  const limited = enforceMutationRateLimit(request, 'leads_products_meta_patch', auth.user.id);
  if (limited) return limited;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const existingRow = await prisma.systemSetting.findUnique({
      where: { key: SETTING_KEY },
      select: { value: true },
    });
    let current = DEFAULT_PRODUCT_CATALOG_META;
    if (existingRow?.value) {
      try {
        current = sanitizeMeta(JSON.parse(existingRow.value));
      } catch {
        current = DEFAULT_PRODUCT_CATALOG_META;
      }
    }

    const merged = sanitizeMeta({
      variantsByProductCode:
        body.variantsByProductCode !== undefined
          ? body.variantsByProductCode
          : current.variantsByProductCode,
      brands: body.brands !== undefined ? body.brands : current.brands,
    });

    const saved = await prisma.systemSetting.upsert({
      where: { key: SETTING_KEY },
      create: {
        key: SETTING_KEY,
        value: JSON.stringify(merged),
        updatedById: auth.user.id,
      },
      update: {
        value: JSON.stringify(merged),
        updatedById: auth.user.id,
      },
    });

    bumpDomainRevisions(['leads', 'reports', 'tracking'], 'product_catalog_meta_updated');

    return jsonSuccess({
      ...merged,
      canManage: true,
      updatedAt: saved.updatedAt.toISOString(),
    });
  } catch (err) {
    return jsonError(
      'PRODUCT_CATALOG_META_SAVE_FAILED',
      err instanceof Error ? err.message : 'Không thể lưu cấu hình chủng loại & hãng sản xuất.',
      400,
    );
  }
}
