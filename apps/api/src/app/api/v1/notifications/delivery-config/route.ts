import { prisma } from '@toantrung/database';
import { bumpDomainRevisions } from '../../../../../core/cache/server-data-cache';
import { enforceMutationRateLimit, jsonError, jsonSuccess } from '../../../../../core/http';
import { requireAuthenticatedSession } from '../../../../../core/permissions';
import {
  flushOffHoursDigestIfDue,
  formatScheduleSummary,
  getDeliveryConfig,
  getPublicDeliveryConfig,
  isWithinBusinessHours,
  parseEmailList,
  resolveDeliverableEmailRecipients,
  saveLastOfflineTestReceipt,
  sendEmailAlert,
  sendTelegramAlert,
  sendWebPushToUser,
  updateDeliveryConfig,
  type OfflineTestReceiptDto,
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
    const pushPayload = {
      title: 'Toàn Trung CRM · Thử nghiệm Web Push',
      body: 'Kết nối Web Push hoạt động tốt! Khi đóng tab bạn vẫn nhận được thông báo này.',
      url: '/notifications',
      tag: 'toantrung-test-push',
    };
    const res = await sendWebPushToUser(auth.user.id, pushPayload);
    if (res.sent === 0) {
      return jsonError(
        'NO_PUSH_SUBSCRIPTION',
        'Thiết bị hiện tại chưa bật Web Push. Vui lòng bấm "Bật thông báo thiết bị này" trước khi thử nghiệm.',
        400,
      );
    }
    return jsonSuccess({
      ok: true,
      sent: res.sent,
      failed: res.failed,
      payload: pushPayload,
      message: `Đã gửi thử Web Push đến ${res.sent} thiết bị của bạn.`,
    });
  }

  if (action === 'test_email') {
    const cfg = await getDeliveryConfig();
    const overrideList = parseEmailList(typeof body.testEmail === 'string' ? body.testEmail : '');
    const configList = parseEmailList(cfg.email.fallbackRecipient);
    const fallbackList =
      overrideList.length > 0
        ? overrideList
        : configList.length > 0
          ? configList
          : [auth.user.email || cfg.email.smtpUser].filter(Boolean);

    const html = `<div style="font-family:Arial,sans-serif;padding:16px;border:1px solid #e2e8f0;border-radius:10px;">
        <h3 style="margin:0 0 8px;color:#0f275c;">✅ Kết nối Email Thông báo Toàn Trung CRM thành công!</h3>
        <p style="font-size:14px;color:#334155;">Hệ thống sẽ tự động gửi thông báo Lead mới, chuyển giao Sales và tổng hợp việc đầu ca qua địa chỉ này.</p>
      </div>`;

    const results = await Promise.all(
      fallbackList.map(async (targetEmail) => ({
        targetEmail,
        res: await sendEmailAlert(
          cfg,
          targetEmail,
          '[Toàn Trung CRM] Thử nghiệm gửi Email thông báo (Miễn phí qua SMTP)',
          html,
        ),
      })),
    );
    const succeeded = results.filter((r) => r.res.ok).map((r) => r.targetEmail);
    const failed = results.filter((r) => !r.res.ok);
    if (succeeded.length === 0) {
      return jsonError(
        'TEST_EMAIL_FAILED',
        failed[0]?.res.error || 'Gửi Email thử nghiệm thất bại.',
        400,
      );
    }
    const failNote =
      failed.length > 0
        ? ` (Lỗi ${failed.length} địa chỉ: ${failed.map((f) => `${f.targetEmail}: ${f.res.error || 'SMTP'}`).join('; ')})`
        : '';
    return jsonSuccess({
      ok: true,
      sentTo: succeeded,
      message: cfg.email.enabled
        ? `Đã gửi Email thử nghiệm thành công tới ${succeeded.join(', ')}.${failNote}`
        : `Đã gửi Email thử nghiệm thành công tới ${succeeded.join(', ')}.${failNote} Lưu ý: bạn chưa tick "Bật gửi Email thông báo" + Lưu cấu hình nên Lead mới sẽ chưa tự gửi Email.`,
    });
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

  if (action === 'test_offline_delayed') {
    const rawDelay = Number(body.delaySeconds);
    const delaySeconds = Number.isFinite(rawDelay)
      ? Math.min(60, Math.max(5, Math.round(rawDelay)))
      : 15;
    const cfg = await getDeliveryConfig();
    const overrideEmails = parseEmailList(typeof body.testEmail === 'string' ? body.testEmail : '');
    const resolvedEmails = resolveDeliverableEmailRecipients(
      [{ email: auth.user.email, fullName: auth.user.fullName }],
      cfg.email.fallbackRecipient,
    );
    const targetEmails =
      overrideEmails.length > 0
        ? overrideEmails
        : resolvedEmails.length > 0
          ? resolvedEmails
          : cfg.email.smtpUser
            ? [cfg.email.smtpUser]
            : [];
    const scheduledAt = new Date(Date.now() + delaySeconds * 1000).toISOString();
    const targetUserId = auth.user.id;
    const emailConfigured = Boolean(cfg.email.smtpUser.trim() && cfg.email.smtpPassEncrypted);

    const timer = setTimeout(() => {
      void (async () => {
        try {
          const liveCfg = await getDeliveryConfig();
          const vnTime = new Intl.DateTimeFormat('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }).format(new Date());

          const pushPromise = liveCfg.enableWebPush
            ? sendWebPushToUser(targetUserId, {
                title: 'Toàn Trung CRM · Kiểm thử khi đóng web',
                body: `Phát tự động lúc ${vnTime} sau ${delaySeconds}s — Web Push chạy ngầm hoạt động tốt!`,
                url: '/settings?tab=notifications_delivery',
                tag: `toantrung-offline-test-${Date.now()}`,
              })
            : Promise.resolve({ sent: 0, failed: 0, errors: [] as string[] });

          const emailPromise = (async (): Promise<OfflineTestReceiptDto['emails']> => {
            if (!liveCfg.email.smtpUser.trim() || !liveCfg.email.smtpPassEncrypted || targetEmails.length === 0) {
              return [];
            }
            const html = `<div style="font-family:Arial,sans-serif;max-width:560px;padding:20px;border:1px solid #cbd5e1;border-radius:12px;background:#ffffff;">
              <h2 style="margin:0 0 10px;color:#0f275c;font-size:18px;">✅ Kiểm thử thông báo khi ĐÓNG WEB thành công</h2>
              <p style="margin:0 0 10px;font-size:14px;color:#334155;line-height:1.6;">
                Máy chủ Toàn Trung CRM đã tự động kích hoạt và gửi thông báo chạy ngầm lúc <strong>${vnTime}</strong> (sau <strong>${delaySeconds} giây</strong> hẹn giờ) ngay cả khi bạn đã đóng tab trình duyệt.
              </p>
              <div style="padding:12px 14px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;font-size:13px;color:#475569;">
                <div>• Máy chủ phát tự động không cần tab web đang mở.</div>
                <div>• Đồng thời đã đẩy Web Push chạy ngầm và ghi nhận thông báo vào chuông hệ thống CRM.</div>
              </div>
            </div>`;
            const results: OfflineTestReceiptDto['emails'] = [];
            for (const email of targetEmails) {
              const r = await sendEmailAlert(
                liveCfg,
                email,
                '[Toàn Trung CRM] Kiểm thử thông báo khi đóng web thành công',
                html,
              );
              results.push({
                to: email,
                ok: r.ok,
                messageId: r.messageId,
                response: r.response,
                error: r.error,
              });
            }
            return results;
          })();

          const tgPromise = (async (): Promise<OfflineTestReceiptDto['telegram']> => {
            if (!liveCfg.telegram.enabled || !liveCfg.telegram.botTokenEncrypted || !liveCfg.telegram.defaultChatId) {
              return undefined;
            }
            const r = await sendTelegramAlert(
              liveCfg,
              `✅ <b>Toàn Trung CRM · Kiểm thử khi ĐÓNG WEB thành công</b>\nPhát lúc ${vnTime} sau ${delaySeconds}s đếm ngược.`,
            );
            return { enabled: true, ok: r.ok, error: r.error };
          })();

          const [pushRes, emailResults, tgResult] = await Promise.all([
            pushPromise,
            emailPromise,
            tgPromise,
          ]);

          const emailOkCount = emailResults.filter((r) => r.ok).length;
          const emailOkList = emailResults.filter((r) => r.ok);
          const emailErrText = emailResults
            .filter((r) => !r.ok)
            .map((r) => `${r.to}: ${r.error || 'Lỗi SMTP'}`)
            .join('; ');

          const emailSummary =
            emailResults.length === 0
              ? 'Email: Chưa cấu hình Gmail SMTP.'
              : emailOkCount > 0
                ? `Email: Gmail SMTP xác nhận đã gửi tới ${emailOkList.map((r) => r.to).join(', ')} (${(emailOkList[0]?.response || '250 OK').slice(0, 48)}).`
                : `Email THẤT BẠI (${emailErrText}).`;

          const pushSummary = !liveCfg.enableWebPush
            ? 'Web Push: đang tắt.'
            : pushRes.sent > 0
              ? `Web Push: đã đẩy ${pushRes.sent} thiết bị qua FCM.`
              : `Web Push: 0 thiết bị nhận${pushRes.errors?.length ? ` (${pushRes.errors[0]})` : ''}.`;

          const createdNotif = await prisma.notification.create({
            data: {
              userId: targetUserId,
              title: `Kiểm thử đóng web (${vnTime}): Email ${emailOkCount > 0 ? 'OK' : emailResults.length === 0 ? 'Chưa bật' : 'LỖI'} · Push ${pushRes.sent}`,
              summary: `${emailSummary} ${pushSummary}`.slice(0, 480),
              category: 'Thông báo chung',
              isRead: false,
              actionLabel: 'Kiểm tra biên nhận',
              actionUrl: '/settings?tab=notifications_delivery',
              requiredPermission: null,
            },
          });
          bumpDomainRevisions(['notifications'], 'test_offline_delayed');

          await saveLastOfflineTestReceipt({
            executedAt: new Date().toISOString(),
            vnTime,
            delaySeconds,
            notificationId: createdNotif.id,
            push: {
              enabled: liveCfg.enableWebPush,
              sent: pushRes.sent,
              failed: pushRes.failed,
              errors: pushRes.errors || [],
            },
            emails: emailResults,
            telegram: tgResult,
          });

          console.info(
            '[test_offline_delayed] completed:',
            JSON.stringify({
              vnTime,
              targetEmails,
              push: { sent: pushRes.sent, failed: pushRes.failed },
              emails: emailResults,
            }),
          );
        } catch (err) {
          console.error('[test_offline_delayed] Failed to dispatch offline test:', err);
        }
      })();
    }, delaySeconds * 1000);

    if (typeof timer.unref === 'function') {
      timer.unref();
    }

    return jsonSuccess({
      ok: true,
      delaySeconds,
      scheduledAt,
      targetEmails,
      webPushEnabled: cfg.enableWebPush,
      emailConfigured,
      message: `Đã đặt lịch kiểm thử sau ${delaySeconds} giây! Hãy đóng tab CRM ngay bây giờ để kiểm chứng.`,
    });
  }

  const saved = await updateDeliveryConfig(auth.user.id, body as Parameters<typeof updateDeliveryConfig>[1]);
  return jsonSuccess(saved);
}
