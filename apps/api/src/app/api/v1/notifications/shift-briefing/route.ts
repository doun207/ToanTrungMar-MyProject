import { jsonError, jsonSuccess } from '../../../../../core/http';
import { requireAuthenticatedSession } from '../../../../../core/permissions';
import { getShiftBriefingForUser } from '../../../../../core/notifications/delivery.service';

export async function GET(req: Request) {
  const auth = await requireAuthenticatedSession(req, { requireCsrf: false });
  if (!auth.ok) return auth.response;

  try {
    const briefing = await getShiftBriefingForUser(auth.user.id, auth.user.roleCode);
    return jsonSuccess(briefing);
  } catch (err) {
    return jsonError(
      'SHIFT_BRIEFING_FAILED',
      err instanceof Error ? err.message : 'Không thể tải danh sách việc đầu ca.',
      500,
    );
  }
}
