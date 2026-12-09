import { z } from 'zod';
import {
  BA_PERMISSIONS,
  WORKSPACE_TAB_KEYS,
  type BaPermissionKey,
  type WorkspaceTabKey,
} from '@toantrung/contracts';
import { enforceMutationRateLimit, getClientIp, jsonError, jsonSuccess } from '../../../../../core/http';
import { requireAdminSession } from '../../../../../core/permissions';
import { invalidateAuthRuntimeCaches } from '../../../../../core/auth/service';
import {
  getRbacPolicyConfig,
  updateRbacPolicyConfig,
} from '../../../../../core/auth/rbac-policy.service';

const UpdateRbacPolicySchema = z.object({
  isolateSalesLeads: z.boolean().optional(),
  userId: z.number().int().positive().optional(),
  override: z
    .object({
      allowedTabs: z.array(z.enum(WORKSPACE_TAB_KEYS)).nullable().optional(),
      allowPermissions: z.array(z.string()).optional(),
      denyPermissions: z.array(z.string()).optional(),
      canViewOtherSalesLeads: z.boolean().nullable().optional(),
    })
    .nullable()
    .optional(),
});

export async function GET(req: Request) {
  const auth = await requireAdminSession(req, { requireCsrf: false });
  if (!auth.ok) return auth.response;

  try {
    const policy = await getRbacPolicyConfig();
    return jsonSuccess({ policy });
  } catch (err) {
    return jsonError(
      'RBAC_POLICY_READ_ERROR',
      err instanceof Error ? err.message : 'Không thể đọc cấu hình phân quyền.',
      500,
    );
  }
}

export async function PATCH(req: Request) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) return auth.response;
  const limited = enforceMutationRateLimit(req, 'admin_rbac_policy_patch', auth.user.id, 40, 60_000);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('INVALID_JSON', 'Dữ liệu phân quyền không hợp lệ.', 400);
  }

  const parsed = UpdateRbacPolicySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Tham số cấu hình phân quyền không hợp lệ.',
      400,
    );
  }

  const validPermSet = new Set<string>(Object.keys(BA_PERMISSIONS));
  const rawOverride = parsed.data.override;
  const normalizedOverride =
    rawOverride === null
      ? null
      : rawOverride
        ? {
            ...(rawOverride.allowedTabs !== undefined
              ? {
                  allowedTabs: rawOverride.allowedTabs as WorkspaceTabKey[] | null,
                }
              : {}),
            ...(rawOverride.allowPermissions
              ? {
                  allowPermissions: rawOverride.allowPermissions.filter((p): p is BaPermissionKey =>
                    validPermSet.has(p),
                  ),
                }
              : {}),
            ...(rawOverride.denyPermissions
              ? {
                  denyPermissions: rawOverride.denyPermissions.filter((p): p is BaPermissionKey =>
                    validPermSet.has(p),
                  ),
                }
              : {}),
            ...(rawOverride.canViewOtherSalesLeads !== undefined
              ? { canViewOtherSalesLeads: rawOverride.canViewOtherSalesLeads }
              : {}),
          }
        : undefined;

  try {
    const policy = await updateRbacPolicyConfig(
      auth.user.id,
      {
        isolateSalesLeads: parsed.data.isolateSalesLeads,
        userId: parsed.data.userId,
        override: normalizedOverride,
      },
      getClientIp(req),
    );
    invalidateAuthRuntimeCaches(parsed.data.userId);
    return jsonSuccess({ policy });
  } catch (err) {
    return jsonError(
      'RBAC_POLICY_UPDATE_ERROR',
      err instanceof Error ? err.message : 'Không thể cập nhật cấu hình phân quyền.',
      400,
    );
  }
}
