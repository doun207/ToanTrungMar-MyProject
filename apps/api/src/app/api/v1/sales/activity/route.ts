import { jsonError, jsonSuccess } from '../../../../../core/http';
import { requirePermissionSession } from '../../../../../core/permissions';
import {
  ForbiddenSalesAccessError,
  getSalesActivityDashboard,
} from '../../../../../modules/01-leads/sales-activity.service';

export async function GET(req: Request) {
  const auth = await requirePermissionSession(req, 'LEAD_VIEW_OWN', {
    requireCsrf: false,
  });
  if (!auth.ok) return auth.response;

  try {
    const data = await getSalesActivityDashboard(auth.user, new URL(req.url));
    return jsonSuccess(data);
  } catch (err) {
    if (err instanceof ForbiddenSalesAccessError) {
      return jsonError('FORBIDDEN_SALES_ACCESS', err.message, 403);
    }
    return jsonError(
      'SALES_ACTIVITY_FAILED',
      err instanceof Error ? err.message : 'Không thể tải hoạt động & tiến độ kinh doanh.',
      500,
    );
  }
}
