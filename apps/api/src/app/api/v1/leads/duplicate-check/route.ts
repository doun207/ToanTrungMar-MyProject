import { DuplicateCheckLeadSchema } from '@toantrung/contracts';
import { enforceMutationRateLimit, jsonError, jsonSuccess } from '../../../../../core/http';
import { requirePermissionSession } from '../../../../../core/permissions';
import {
  inspectDuplicateAndPriceCheck,
  shouldAnonymizeLeadForRole,
} from '../../../../../modules/01-leads/service';

export async function POST(req: Request) {
  const auth = await requirePermissionSession(req, 'LEAD_VIEW_OWN');
  if (!auth.ok) return auth.response;
  const limited = enforceMutationRateLimit(req, 'leads_duplicate_check_post', auth.user.id, 120, 60_000);
  if (limited) return limited;

  try {
    const raw = await req.json();
    const parsed = DuplicateCheckLeadSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Dữ liệu kiểm tra trùng không hợp lệ.',
        400,
      );
    }

    const result = await inspectDuplicateAndPriceCheck(parsed.data);
    const isAnonymized = shouldAnonymizeLeadForRole(auth.user.roleCode);

    return jsonSuccess({
      normalizedPhone: result.normalizedPhone,
      lookupKey: result.lookupKey,
      isDuplicateAlert: result.isDuplicateAlert,
      duplicateStatus: result.duplicateStatus,
      duplicateType: !result.isDuplicateAlert
        ? 'NONE'
        : result.duplicateStatus === 'duplicate_red'
          ? 'ACTIVE_RED'
          : 'PRIOR_LEAD',
      matchReasons: result.matchReasons,
      isSuspectedPriceCheck: result.isSuspectedPriceCheck,
      matchedLead: result.matchedOldLead
        ? {
            id: result.matchedOldLead.id,
            leadCode: result.matchedOldLead.leadCode,
            pipelineStatus: result.matchedOldLead.pipelineStatus,
            lostReason: result.matchedOldLead.lostReason,
            assignedSalesId: result.matchedOldLead.assignedSalesId,
            companyName: isAnonymized ? 'Đơn vị ẩn danh (UC01)' : result.matchedOldLead.companyName,
            projectName: isAnonymized ? 'Dự án ẩn danh (UC01)' : result.matchedOldLead.projectName,
            createdAt: result.matchedOldLead.createdAt.toISOString(),
          }
        : null,
    });
  } catch (err) {
    return jsonError(
      'DUPLICATE_CHECK_FAILED',
      err instanceof Error ? err.message : 'Không thể kiểm tra trùng hồ sơ Lead.',
      400,
    );
  }
}
