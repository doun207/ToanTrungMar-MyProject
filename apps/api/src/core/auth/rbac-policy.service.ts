import { prisma } from '@toantrung/database';
import {
  BA_PERMISSIONS,
  ROLE_PERMISSION_MATRIX,
  WORKSPACE_TAB_KEYS,
  type BaPermissionKey,
  type RbacPolicyConfigDto,
  type RoleCode,
  type UserAccessOverrideDto,
  type WorkspaceTabKey,
} from '@toantrung/contracts';
import { recordAuditLog } from '../audit';
import { bumpDomainRevisions } from '../cache/server-data-cache';

const SETTING_KEY_RBAC_POLICY = 'rbac_policy_config_v1';
const CACHE_TTL_MS = 15_000;

const VALID_TAB_SET = new Set<string>(WORKSPACE_TAB_KEYS);
const VALID_PERM_SET = new Set<string>(Object.keys(BA_PERMISSIONS));

const TAB_REQUIRED_VIEW_PERMISSIONS: Record<WorkspaceTabKey, BaPermissionKey> = {
  dashboard: 'DASHBOARD_VIEW',
  leads: 'LEAD_VIEW_OWN',
  sales: 'LEAD_VIEW_OWN',
  tracking: 'TRACKING_ADS_OPTIMIZE',
  ads: 'AI_MARKETING_SEO',
  reports: 'DASHBOARD_VIEW',
  design: 'AI_DESIGN',
};

const globalRbacMemo = globalThis as unknown as {
  __toantrungRbacPolicyCache?: { expiresAt: number; data: RbacPolicyConfigDto } | null;
};

export function invalidateRbacPolicyCache(): void {
  globalRbacMemo.__toantrungRbacPolicyCache = null;
}

function sanitizeUserOverride(raw: unknown): UserAccessOverrideDto {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: UserAccessOverrideDto = {};

  if (obj.allowedTabs === null) {
    out.allowedTabs = null;
  } else if (Array.isArray(obj.allowedTabs)) {
    out.allowedTabs = Array.from(
      new Set(obj.allowedTabs.filter((t): t is WorkspaceTabKey => typeof t === 'string' && VALID_TAB_SET.has(t))),
    );
  }

  if (Array.isArray(obj.allowPermissions)) {
    out.allowPermissions = Array.from(
      new Set(
        obj.allowPermissions.filter(
          (p): p is BaPermissionKey =>
            typeof p === 'string' && VALID_PERM_SET.has(p) && p !== 'SYSTEM_USER_ADMIN',
        ),
      ),
    );
  }

  if (Array.isArray(obj.denyPermissions)) {
    out.denyPermissions = Array.from(
      new Set(
        obj.denyPermissions.filter(
          (p): p is BaPermissionKey =>
            typeof p === 'string' && VALID_PERM_SET.has(p) && p !== 'SYSTEM_USER_ADMIN',
        ),
      ),
    );
  }

  if (typeof obj.canViewOtherSalesLeads === 'boolean' || obj.canViewOtherSalesLeads === null) {
    out.canViewOtherSalesLeads = obj.canViewOtherSalesLeads;
  }

  return out;
}

function normalizePolicy(raw: unknown): RbacPolicyConfigDto {
  if (!raw || typeof raw !== 'object') {
    return { isolateSalesLeads: true, userOverrides: {} };
  }
  const obj = raw as Record<string, unknown>;
  const isolateSalesLeads =
    typeof obj.isolateSalesLeads === 'boolean' ? obj.isolateSalesLeads : true;

  const userOverrides: Record<string, UserAccessOverrideDto> = {};
  if (obj.userOverrides && typeof obj.userOverrides === 'object') {
    for (const [k, v] of Object.entries(obj.userOverrides as Record<string, unknown>)) {
      if (!/^\d+$/.test(k)) continue;
      const sanitized = sanitizeUserOverride(v);
      if (
        sanitized.allowedTabs !== undefined ||
        (sanitized.allowPermissions && sanitized.allowPermissions.length > 0) ||
        (sanitized.denyPermissions && sanitized.denyPermissions.length > 0) ||
        sanitized.canViewOtherSalesLeads !== undefined
      ) {
        userOverrides[k] = sanitized;
      }
    }
  }

  return { isolateSalesLeads, userOverrides };
}

export async function getRbacPolicyConfig(): Promise<RbacPolicyConfigDto> {
  const cached = globalRbacMemo.__toantrungRbacPolicyCache;
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: SETTING_KEY_RBAC_POLICY },
    });
    const parsed = row?.value ? (JSON.parse(row.value) as unknown) : null;
    const normalized = normalizePolicy(parsed);
    globalRbacMemo.__toantrungRbacPolicyCache = {
      expiresAt: Date.now() + CACHE_TTL_MS,
      data: normalized,
    };
    return normalized;
  } catch {
    return { isolateSalesLeads: true, userOverrides: {} };
  }
}

export function resolveEffectiveAccessForUser(
  userId: number,
  roleCode: RoleCode,
  policy: RbacPolicyConfigDto,
): {
  effectivePermissions: BaPermissionKey[];
  allowedTabs: WorkspaceTabKey[] | null;
  salesLeadIsolationActive: boolean;
} {
  if (roleCode === 'ADMIN') {
    return {
      effectivePermissions: [...ROLE_PERMISSION_MATRIX.ADMIN],
      allowedTabs: null,
      salesLeadIsolationActive: false,
    };
  }

  const perms = new Set<BaPermissionKey>(ROLE_PERMISSION_MATRIX[roleCode] || []);
  const override = policy.userOverrides[String(userId)];

  if (override) {
    if (Array.isArray(override.allowPermissions)) {
      for (const p of override.allowPermissions) {
        if (p !== 'SYSTEM_USER_ADMIN') perms.add(p);
      }
    }
    if (Array.isArray(override.denyPermissions)) {
      for (const p of override.denyPermissions) {
        perms.delete(p);
      }
    }
  }

  let allowedTabs: WorkspaceTabKey[] | null = null;
  if (override && Array.isArray(override.allowedTabs)) {
    allowedTabs = [...override.allowedTabs];
    const enabledSet = new Set<WorkspaceTabKey>(allowedTabs);

    // Đảm bảo bật tab nào thì có quyền xem dữ liệu của tab đó
    for (const tab of enabledSet) {
      perms.add(TAB_REQUIRED_VIEW_PERMISSIONS[tab]);
    }

    // Nếu cả Tổng quan và Báo cáo đều tắt -> thu hồi DASHBOARD_VIEW
    if (!enabledSet.has('dashboard') && !enabledSet.has('reports')) {
      perms.delete('DASHBOARD_VIEW');
    }
    // Nếu cả Quản lí khách và Kinh doanh đều tắt -> thu hồi LEAD_VIEW_OWN
    if (!enabledSet.has('leads') && !enabledSet.has('sales')) {
      perms.delete('LEAD_VIEW_OWN');
    }
    if (!enabledSet.has('tracking')) {
      perms.delete('TRACKING_ADS_OPTIMIZE');
    }
    if (!enabledSet.has('ads')) {
      perms.delete('AI_MARKETING_SEO');
    }
    if (!enabledSet.has('design')) {
      perms.delete('AI_DESIGN');
    }
  }

  // Logic cô lập dữ liệu khách hàng giữa các nhân viên Kinh doanh (SALES)
  if (override && typeof override.canViewOtherSalesLeads === 'boolean') {
    if (override.canViewOtherSalesLeads) {
      perms.add('LEAD_VIEW_ALL');
    } else {
      perms.delete('LEAD_VIEW_ALL');
    }
  } else if (roleCode === 'SALES') {
    if (policy.isolateSalesLeads) {
      perms.delete('LEAD_VIEW_ALL');
    } else {
      perms.add('LEAD_VIEW_ALL');
    }
  }

  const salesLeadIsolationActive = !perms.has('LEAD_VIEW_ALL');

  return {
    effectivePermissions: Array.from(perms),
    allowedTabs,
    salesLeadIsolationActive,
  };
}

export async function updateRbacPolicyConfig(
  actorUserId: number,
  patch: {
    isolateSalesLeads?: boolean;
    userId?: number;
    override?: UserAccessOverrideDto | null;
  },
  ipAddress?: string,
): Promise<RbacPolicyConfigDto> {
  const current = await getRbacPolicyConfig();
  const next: RbacPolicyConfigDto = {
    isolateSalesLeads:
      typeof patch.isolateSalesLeads === 'boolean'
        ? patch.isolateSalesLeads
        : current.isolateSalesLeads,
    userOverrides: { ...current.userOverrides },
  };

  if (typeof patch.userId === 'number' && Number.isInteger(patch.userId) && patch.userId > 0) {
    const targetUser = await prisma.user.findUnique({
      where: { id: patch.userId },
      include: { role: { select: { roleCode: true } } },
    });
    if (!targetUser || targetUser.deletedAt) {
      throw new Error('Không tìm thấy tài khoản nhân sự cần phân quyền.');
    }
    if (targetUser.role.roleCode === 'ADMIN') {
      throw new Error('Không thể giới hạn quyền của tài khoản Quản trị viên (ADMIN).');
    }

    const key = String(patch.userId);
    if (patch.override === null) {
      delete next.userOverrides[key];
    } else if (patch.override !== undefined) {
      const sanitized = sanitizeUserOverride(patch.override);
      const isEmpty =
        (sanitized.allowedTabs === undefined || sanitized.allowedTabs === null) &&
        (!sanitized.allowPermissions || sanitized.allowPermissions.length === 0) &&
        (!sanitized.denyPermissions || sanitized.denyPermissions.length === 0) &&
        (sanitized.canViewOtherSalesLeads === undefined || sanitized.canViewOtherSalesLeads === null);
      if (isEmpty) {
        delete next.userOverrides[key];
      } else {
        next.userOverrides[key] = sanitized;
      }
    }
  }

  const serialized = JSON.stringify(next);
  await prisma.systemSetting.upsert({
    where: { key: SETTING_KEY_RBAC_POLICY },
    update: { value: serialized },
    create: { key: SETTING_KEY_RBAC_POLICY, value: serialized },
  });

  invalidateRbacPolicyCache();

  await recordAuditLog({
    actorUserId,
    action: 'RBAC_POLICY_UPDATED',
    targetType: typeof patch.userId === 'number' ? 'user' : 'system_setting',
    targetId: typeof patch.userId === 'number' ? String(patch.userId) : SETTING_KEY_RBAC_POLICY,
    details: {
      isolateSalesLeads: next.isolateSalesLeads,
      targetUserId: patch.userId ?? null,
    },
    ipAddress,
  });

  bumpDomainRevisions(['auth', 'leads', 'reports'], 'rbac_policy_updated');
  return next;
}
