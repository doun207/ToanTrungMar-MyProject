import { enforceMutationRateLimit, jsonError, jsonSuccess } from '../../../../../core/http';
import { requireAuthenticatedSession } from '../../../../../core/permissions';
import {
  flushOffHoursDigestIfDue,
  formatScheduleSummary,
  getDeliveryConfig,
  getPublicDeliveryConfig,
  isWithinBusinessHours,
  sendEmailAlert,
  sendTelegramAlert,
  sendWebPushToUser,
  updateDeliveryConfig,
} from '../../../../../core/notifications/delivery.service';

export async function GET(req: Request) {
  const auth = await requireAuthenticatedSession(req, { requireCsrf: false });
  if (!auth.ok) return auth.response;

  try {
    if (auth.user.roleCode === 'ADMIN') {
      const full = await getPublicDeliveryConfig();
      return jsonSuccess(full);
    }

    const cfg = await getDeliveryConfig();
    return jsonSuccess({
      enabled: cfg.enabled,
      enableWebPush: cfg.enableWebPush,
      isWithinBusinessHours: isWithinBusinessHours(new Date(), cfg),
      scheduleSummary: formatScheduleSummary(cfg),
    });
  } catch (err) {
    return jsonError(
      'DELIVERY_CONFIG_GET_FAILED',
      err instanceof Error ? err.message : 'Không thể tải cấu hình thông báo.',
      500,
    );
  }
}

export async function PATCH(req: Request) {
  const auth = await requireAuthenticatedSession(req);
  if (!auth.ok) return auth.response;

  if (auth.user.roleCode !== 'ADMIN') {
    return jsonError(
      'FORBIDDEN',
      'Chỉ Quản trị viên (Admin) mới được phép thay đổi cấu hình Giờ hành chính & kênh thông báo.',
      403,
    );
  }

  const limited = enforceMutationRateLimit(req, 'notif_delivery_config_patch', auth.user.id);
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonError('INVALID_JSON', 'Dữ liệu JSON không hợp lệ.', 400);
  }

  const action = typeof body.action === 'string' ? body.action : '';

  if (action === 'test_push') {
    const res = await sendWebPushToUser(auth.user.id, {
      title: 'Toàn Trung CRM · Thử nghiệm Web Push',
      body: 'Kết nối Web Push hoạt động tốt! Khi đóng tab bạn vẫn nhận được thông báo này.',
      url: '/notifications',
      tag: 'toantrung-test-push',
    });
    if (res.sent === 0) {
      return jsonError(
        'NO_PUSH_SUBSCRIPTION',
        'Thiết bị hiện tại chưa bật Web Push. Vui lòng bấm "Bật thông báo thiết bị này" trước khi thử nghiệm.',
        400,
      );
    }
    return jsonSuccess({ ok: true, message: `Đã gửi thử Web Push đến ${res.sent} thiết bị của bạn.` });
  }

  if (action === 'test_email') {
    const cfg = await getDeliveryConfig();
    const targetEmail =
      (typeof body.testEmail === 'string' && body.testEmail.trim()) ||
      cfg.email.fallbackRecipient ||
      auth.user.email ||
      cfg.email.smtpUser;
    const res = await sendEmailAlert(
      cfg,
      targetEmail,
      '[Toàn Trung CRM] Thử nghiệm gửi Email thông báo (Miễn phí qua SMTP)',
      `<div style="font-family:Arial,sans-serif;padding:16px;border:1px solid #e2e8f0;border-radius:10px;">
        <h3 style="margin:0 0 8px;color:#0f275c;">✅ Kết nối Email Thông báo Toàn Trung CRM thành công!</h3>
        <p style="font-size:14px;color:#334155;">Hệ thống sẽ tự động gửi thông báo Lead mới, chuyển giao Sales và tổng hợp việc đầu ca qua địa chỉ này.</p>
      </div>`,
    );
    if (!res.ok) {
      return jsonError('TEST_EMAIL_FAILED', res.error || 'Gửi Email thử nghiệm thất bại.', 400);
    }
    return jsonSuccess({ ok: true, message: `Đã gửi Email thử nghiệm thành công tới ${targetEmail}.` });
  }

  if (action === 'test_telegram') {
    const cfg = await getDeliveryConfig();
    const chatIdOverride =
      typeof body.testChatId === 'string' && body.testChatId.trim()
        ? body.testChatId.trim()
        : undefined;
    const res = await sendTelegramAlert(
      cfg,
      '✅ <b>Toàn Trung CRM · Kết nối Telegram Bot thành công!</b>\nHệ thống sẽ báo Lead mới, chuyển giao Lead và tổng hợp việc tồn đầu ca ngay tại nhóm này.',
      chatIdOverride,
    );
    if (!res.ok) {
      return jsonError('TEST_TELEGRAM_FAILED', res.error || 'Gửi Telegram thử nghiệm thất bại.', 400);
    }
    return jsonSuccess({ ok: true, message: 'Đã gửi tin nhắn thử nghiệm thành công vào Telegram.' });
  }

  if (action === 'flush_digest') {
    const flushed = await flushOffHoursDigestIfDue(true);
    const updatedCfg = await getPublicDeliveryConfig();
    return jsonSuccess({
      ok: true,
      flushed,
      config: updatedCfg,
      message:
        flushed.flushedItems > 0
          ? `Đã phát bản tin đầu ca cho ${flushed.flushedUsers} nhân sự (${flushed.flushedItems} thông báo tồn).`
          : 'Hiện không có thông báo ngoài giờ nào đang chờ phát.',
    });
  }

  const saved = await updateDeliveryConfig(auth.user.id, body as Parameters<typeof updateDeliveryConfig>[1]);
  return jsonSuccess(saved);
}
