import { prisma } from '@toantrung/database';
import {
  enforceMutationRateLimit,
  jsonError,
  jsonSuccess,
} from '../../../../../core/http';
import { requirePermissionSession } from '../../../../../core/permissions';

const SETTING_KEY = 'lead_classification_options_v2';

export const DEFAULT_LEAD_CLASSIFICATION_OPTIONS: string[] = [
  'Khách mới',
  'Khách cũ',
  'Giới thiệu',
  'SĐT / Hotline',
  'Zalo',
  'Website Toàn Trung',
  'Fanpage Facebook',
  'Email Dự án',
  'Hồ sơ Đấu thầu',
];

function sanitizeOptions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return DEFAULT_LEAD_CLASSIFICATION_OPTIONS;
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().replace(/,/g, ' - ').slice(0, 60);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(trimmed);
    if (clean.length >= 40) break;
  }
  return clean.length > 0 ? clean : DEFAULT_LEAD_CLASSIFICATION_OPTIONS;
}

export async function GET(request: Request) {
  const auth = await requirePermissionSession(request, 'LEAD_VIEW_OWN');
  if (!auth.ok) return auth.response;

  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: SETTING_KEY },
      select: { value: true, updatedAt: true },
    });
    let options = DEFAULT_LEAD_CLASSIFICATION_OPTIONS;
    if (row?.value) {
      try {
        options = sanitizeOptions(JSON.parse(row.value));
      } catch {
        options = DEFAULT_LEAD_CLASSIFICATION_OPTIONS;
      }
    }
    return jsonSuccess({
      options,
      canManage: auth.user.roleCode === 'ADMIN',
      updatedAt: row?.updatedAt?.toISOString() ?? null,
    });
  } catch (err) {
    return jsonError(
      'CLASSIFICATIONS_FETCH_FAILED',
      err instanceof Error ? err.message : 'Không thể tải danh sách phân loại khách hàng.',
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
      'Chỉ tài khoản Quản trị (Admin) mới được phép thêm/sửa danh mục phân loại khách hàng.',
      403,
    );
  }
  const limited = enforceMutationRateLimit(
    request,
    'leads_classifications_put',
    auth.user.id,
  );
  if (limited) return limited;

  try {
    const body = (await request.json()) as { options?: unknown };
    const options = sanitizeOptions(body?.options);

    const saved = await prisma.systemSetting.upsert({
      where: { key: SETTING_KEY },
      create: {
        key: SETTING_KEY,
        value: JSON.stringify(options),
        updatedById: auth.user.id,
      },
      update: {
        value: JSON.stringify(options),
        updatedById: auth.user.id,
      },
    });

    return jsonSuccess({
      options,
      canManage: true,
      updatedAt: saved.updatedAt.toISOString(),
    });
  } catch (err) {
    return jsonError(
      'CLASSIFICATIONS_SAVE_FAILED',
      err instanceof Error ? err.message : 'Không thể lưu danh mục phân loại khách hàng.',
      400,
    );
  }
}
