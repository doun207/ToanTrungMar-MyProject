import { z } from 'zod';
import { enforceMutationRateLimit, jsonError, jsonSuccess } from '../../../../../core/http';
import { requireAuthenticatedSession } from '../../../../../core/permissions';
import {
  formatScheduleSummary,
  getDeliveryConfig,
  getOrProvisionVapidKeys,
  getUserPushSubscriptions,
  isWithinBusinessHours,
  removeUserPushSubscription,
  saveUserPushSubscription,
  sendWebPushToUser,
} from '../../../../../core/notifications/delivery.service';

const SubscribeSchema = z.object({
  endpoint: z.string().url().max(2000),
  keys: z.object({
    p256dh: z.string().min(10).max(500),
    auth: z.string().min(6).max(500),
  }),
  deviceLabel: z.string().max(80).optional(),
  sendTest: z.boolean().optional(),
});

export async function GET(req: Request) {
  const auth = await requireAuthenticatedSession(req, { requireCsrf: false });
  if (!auth.ok) return auth.response;

  try {
    const [vapid, subs, cfg] = await Promise.all([
      getOrProvisionVapidKeys(),
      getUserPushSubscriptions(auth.user.id),
      getDeliveryConfig(),
    ]);

    return jsonSuccess({
      vapidPublicKey: vapid.publicKey,
      subscribed: subs.length > 0,
      deviceCount: subs.length,
      devices: subs.map((s) => ({
        endpointTail: s.endpoint.slice(-24),
        deviceLabel: s.deviceLabel || 'Trình duyệt',
        createdAt: s.createdAt,
      })),
      enableWebPush: cfg.enableWebPush,
      isWithinBusinessHours: isWithinBusinessHours(new Date(), cfg),
      scheduleSummary: formatScheduleSummary(cfg),
    });
  } catch (err) {
    return jsonError(
      'PUSH_STATUS_FAILED',
      err instanceof Error ? err.message : 'Không thể kiểm tra trạng thái Web Push.',
      500,
    );
  }
}

export async function POST(req: Request) {
  const auth = await requireAuthenticatedSession(req);
  if (!auth.ok) return auth.response;

  const limited = enforceMutationRateLimit(req, 'notifications_push_subscribe', auth.user.id);
  if (limited) return limited;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return jsonError('INVALID_JSON', 'Dữ liệu đăng ký thông báo không hợp lệ.', 400);
  }

  const parsed = SubscribeSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message || 'Thiếu khóa Push Subscription từ trình duyệt.',
      400,
    );
  }

  const saved = await saveUserPushSubscription(auth.user.id, parsed.data);

  let testResult: { sent: number; failed: number } | null = null;
  if (parsed.data.sendTest !== false) {
    testResult = await sendWebPushToUser(auth.user.id, {
      title: 'Toàn Trung CRM · Đã bật thông báo ngoài web',
      body: 'Ngay cả khi đóng tab, trong giờ hành chính bạn vẫn sẽ nhận thông báo Lead & bàn giao tức thì.',
      url: '/leads?briefing=1',
      tag: 'toantrung-welcome-push',
    }).catch(() => ({ sent: 0, failed: 1 }));
  }

  return jsonSuccess({
    subscribed: saved.length > 0,
    deviceCount: saved.length,
    testResult,
  });
}

export async function DELETE(req: Request) {
  const auth = await requireAuthenticatedSession(req);
  if (!auth.ok) return auth.response;

  let endpoint: string | undefined;
  try {
    const raw = (await req.json().catch(() => ({}))) as { endpoint?: string };
    if (typeof raw?.endpoint === 'string' && raw.endpoint.trim()) {
      endpoint = raw.endpoint.trim();
    }
  } catch {
    endpoint = undefined;
  }

  const remaining = await removeUserPushSubscription(auth.user.id, endpoint);
  return jsonSuccess({
    subscribed: remaining.length > 0,
    deviceCount: remaining.length,
  });
}
