import { ConcurrencyConflictError, prisma } from '@toantrung/database';
import {
  AddLeadNoteSchema,
  ConfirmReceiveLeadSchema,
  containsMonetaryAmountText,
  CreatePrivateQuoteVersionSchema,
  MarkLeadSpamSchema,
  QuickAckLeadReminderSchema,
  ReassignLeadSchema,
  ReviewLeadSpamSchema,
  SendLeadReminderNudgeSchema,
  TransitionPipelineSchema,
  UpdateLeadDetailsSchema,
} from '@toantrung/contracts';
import { jsonError, jsonSuccess, enforceMutationRateLimit } from '../../../../../core/http';
import { bumpDomainRevisions } from '../../../../../core/cache/server-data-cache';
import {
  requirePermissionSession,
} from '../../../../../core/permissions';
import {
  assertLeadMutationScope,
  confirmReceiveLead,
  createPrivateQuoteVersion,
  getLeadDetailForUser,
  markLeadSpam,
  reassignLeadSales,
  reviewPendingSpamLead,
  transitionLeadPipeline,
  updateLeadInformation,
} from '../../../../../modules/01-leads/service';

export async function GET(
  req: Request,
  context: { params: { id: string } },
) {
  const auth = await requirePermissionSession(req, 'LEAD_VIEW_OWN', { requireCsrf: false });
  if (!auth.ok) return auth.response;

  const leadId = Number(context.params.id);
  if (!Number.isInteger(leadId) || leadId <= 0) {
    return jsonError('INVALID_LEAD_ID', 'Mã hồ sơ Lead không hợp lệ.', 400);
  }

  try {
    const result = await getLeadDetailForUser(auth.user, leadId);
    if (result.status === 'not_found') {
      return jsonError('NOT_FOUND', 'Không tìm thấy hồ sơ Lead.', 404);
    }
    if (result.status === 'forbidden') {
      return jsonError(
        'FORBIDDEN_LEAD_SCOPE',
        'Bạn không có quyền truy cập hồ sơ Lead ngoài phạm vi được phân công.',
        403,
      );
    }
    return jsonSuccess({ lead: result.lead });
  } catch (err) {
    return jsonError(
      'LEAD_DETAIL_FAILED',
      err instanceof Error ? err.message : 'Không thể tải chi tiết hồ sơ Lead.',
      500,
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: { id: string } },
) {
  const leadId = Number(context.params.id);
  if (!Number.isInteger(leadId) || leadId <= 0) {
    return jsonError('INVALID_LEAD_ID', 'Mã hồ sơ Lead không hợp lệ.', 400);
  }

  try {
    const raw = (await req.json()) as Record<string, unknown>;
    const action = String(raw.action || 'transition_pipeline');

    if (action === 'reassign_sales') {
      const auth = await requirePermissionSession(req, 'LEAD_REASSIGN');
      if (!auth.ok) return auth.response;
  const limited = enforceMutationRateLimit(req, 'leads_id__patch', auth.user.id);
  if (limited) return limited;

      const parsed = ReassignLeadSchema.safeParse(raw);
      if (!parsed.success) {
        return jsonError(
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'Thông tin chuyển giao không hợp lệ.',
          400,
        );
      }
      const res = await reassignLeadSales(auth.user, leadId, parsed.data);
      bumpDomainRevisions(['leads', 'reports', 'tracking', 'ads', 'notifications'], 'reassign_sales');
      return jsonSuccess({ id: res.lead.id, version: res.lead.version });
    }

    const auth = await requirePermissionSession(req, 'LEAD_UPDATE_PIPELINE');
    if (!auth.ok) return auth.response;

    if (action === 'confirm_receive') {
      const parsed = ConfirmReceiveLeadSchema.safeParse({ ...raw, action: 'confirm_receive' });
      if (!parsed.success) {
        return jsonError(
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'Phiên bản hồ sơ Lead không hợp lệ.',
          400,
        );
      }
      const res = await confirmReceiveLead(auth.user, leadId, parsed.data.expectedVersion);
      bumpDomainRevisions(['leads', 'reports', 'tracking', 'ads', 'notifications'], 'confirm_receive');
      return jsonSuccess({ id: res.lead.id, version: res.lead.version });
    }

    if (action === 'update_info') {
      const parsed = UpdateLeadDetailsSchema.safeParse(raw);
      if (!parsed.success) {
        return jsonError(
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'Dữ liệu cập nhật Lead không hợp lệ.',
          400,
        );
      }
      await updateLeadInformation(auth.user, leadId, parsed.data);
      bumpDomainRevisions(['leads', 'reports', 'tracking', 'ads'], 'update_lead_info');
      return jsonSuccess({ id: leadId });
    }

    if (action === 'mark_spam') {
      const parsed = MarkLeadSpamSchema.safeParse(raw);
      if (!parsed.success) {
        return jsonError(
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'Vui lòng chọn lý do đánh dấu Spam.',
          400,
        );
      }
      const res = await markLeadSpam(auth.user, leadId, parsed.data);
      bumpDomainRevisions(['leads', 'reports', 'tracking', 'ads'], 'mark_spam');
      return jsonSuccess({ id: res.lead.id, version: res.lead.version });
    }

    if (action === 'review_spam') {
      if (!['ADMIN', 'BOD', 'SALES_LEAD', 'MKT_LEAD'].includes(auth.user.roleCode)) {
        return jsonError(
          'FORBIDDEN_SPAM_REVIEW',
          'Chỉ Quản lý Kinh doanh, Trưởng phòng Marketing, Ban Giám đốc hoặc Quản trị viên mới có quyền duyệt thẩm tra Spam.',
          403,
        );
      }
      const parsed = ReviewLeadSpamSchema.safeParse({ ...raw, action: 'review_spam' });
      if (!parsed.success) {
        return jsonError(
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'Quyết định duyệt thẩm tra Spam không hợp lệ.',
          400,
        );
      }
      const decision = parsed.data.decision === 'restore_lead' ? 'RESTORE_VALID' : 'CONFIRM_SPAM';
      const updated = await reviewPendingSpamLead(
        auth.user,
        leadId,
        decision,
        parsed.data.note || undefined,
      );
      bumpDomainRevisions(['leads', 'reports', 'tracking', 'ads'], 'review_spam');
      return jsonSuccess({ id: updated.id, version: updated.version });
    }

    if (action === 'create_quote_version') {
      const parsed = CreatePrivateQuoteVersionSchema.safeParse(raw);
      if (!parsed.success) {
        return jsonError(
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'Dữ liệu hồ sơ báo giá nội bộ không hợp lệ.',
          400,
        );
      }
      const res = await createPrivateQuoteVersion(auth.user, leadId, parsed.data);
      bumpDomainRevisions(['leads', 'reports', 'tracking', 'ads'], 'create_quote_version');
      return jsonSuccess({
        id: res.lead.id,
        version: res.lead.version,
        pipelineStatus: res.lead.pipelineStatus,
      });
    }

    if (action === 'add_note') {
      const parsed = AddLeadNoteSchema.safeParse({ ...raw, action: 'add_note' });
      if (!parsed.success) {
        return jsonError(
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message || 'Nội dung ghi chú không hợp lệ.',
          400,
        );
      }
      const note = parsed.data.noteContent;
      if (containsMonetaryAmountText(note)) {
        return jsonError(
          'MONETARY_TEXT_FORBIDDEN',
          'Không nhập số tiền, đơn giá hay giá trị báo giá vào ghi chú hệ thống. Chỉ ghi thông tin kỹ thuật và tiến độ.',
          400,
        );
      }
      const existing = await prisma.lead.findUnique({ where: { id: leadId } });
      if (!existing) {
        return jsonError('NOT_FOUND', 'Không tìm thấy hồ sơ Lead.', 404);
      }
      assertLeadMutationScope(auth.user, existing);
      await prisma.leadActivity.create({
        data: {
          leadId,
          actionType: 'add_note',
          actionById: auth.user.id,
          actorType: 'user',
          newStatus: existing.pipelineStatus,
          note,
        },
      });
      bumpDomainRevisions(['leads', 'reports', 'notifications'], 'add_lead_note');
      return jsonSuccess({ id: leadId });
    }

    if (action === 'send_reminder_nudge') {
      const parsedNudge = SendLeadReminderNudgeSchema.safeParse({
        ...raw,
        action: 'send_reminder_nudge',
      });
      if (!parsedNudge.success) {
        return jsonError(
          'VALIDATION_ERROR',
          parsedNudge.error.issues[0]?.message || 'Nội dung nhắc việc không hợp lệ.',
          400,
        );
      }
      const existing = await prisma.lead.findUnique({ where: { id: leadId } });
      if (!existing) {
        return jsonError('NOT_FOUND', 'Không tìm thấy hồ sơ Lead.', 404);
      }
      assertLeadMutationScope(auth.user, existing);

      // Chống spam nhắc lại quá dày trong 30 phút cho cùng 1 hồ sơ từ cùng 1 người gửi
      const recentNudge = await prisma.leadActivity.findFirst({
        where: {
          leadId,
          actionType: 'add_note',
          actionById: auth.user.id,
          createdAt: { gte: new Date(Date.now() - 30 * 60 * 1000) },
          note: { contains: 'Nhắc việc' },
        },
        select: { id: true, createdAt: true },
      });
      if (recentNudge) {
        return jsonError(
          'NUDGE_COOLDOWN',
          'Bạn vừa gửi nhắc nhẹ hồ sơ này dưới 30 phút trước. Vui lòng chờ đồng nghiệp phản hồi.',
          429,
        );
      }

      const reminderLabel = parsedNudge.data.reminderLabel || 'Nhắc xử lý hồ sơ Lead';
      const customMessage = parsedNudge.data.message || '';
      if (containsMonetaryAmountText(reminderLabel) || containsMonetaryAmountText(customMessage)) {
        return jsonError(
          'MONETARY_TEXT_FORBIDDEN',
          'Không nhập số tiền, đơn giá hay giá trị báo giá vào ghi chú nhắc việc.',
          400,
        );
      }
      const noteText = customMessage
        ? `[Nhắc việc tự động · ${reminderLabel}] ${customMessage}`
        : `[Nhắc việc tự động · ${reminderLabel}] ${auth.user.fullName} đã gửi thông báo nhắc xử lý nhanh hồ sơ ${existing.leadCode}.`;

      await prisma.leadActivity.create({
        data: {
          leadId,
          actionType: 'add_note',
          actionById: auth.user.id,
          actorType: 'user',
          note: noteText,
        },
      });

      const targetUserId = existing.assignedSalesId || existing.createdByUserId || auth.user.id;
      if (targetUserId) {
        await prisma.notification.create({
          data: {
            userId: targetUserId,
            title: `Nhắc tiếp nhận Lead: ${existing.companyName || existing.contactName || existing.leadCode}`,
            summary: `${reminderLabel} (${existing.leadCode}) — Người gửi: ${auth.user.fullName}${customMessage ? ` · "${customMessage}"` : ''}`,
            category: 'Nhắc việc Lead',
            actionLabel: 'Mở xác nhận ngay',
            actionUrl: `/leads?highlight=${existing.id}`,
            requiredPermission: 'LEAD_VIEW_OWN',
          },
        });
      }

      bumpDomainRevisions(['leads', 'notifications'], 'send_reminder_nudge');
      return jsonSuccess({ id: leadId, notifiedUserId: targetUserId });
    }

    if (action === 'quick_ack_reminder') {
      const parsedAck = QuickAckLeadReminderSchema.safeParse({
        ...raw,
        action: 'quick_ack_reminder',
      });
      if (!parsedAck.success) {
        return jsonError(
          'VALIDATION_ERROR',
          parsedAck.error.issues[0]?.message || 'Dữ liệu xác nhận nhắc việc không hợp lệ.',
          400,
        );
      }
      const existing = await prisma.lead.findUnique({ where: { id: leadId } });
      if (!existing) {
        return jsonError('NOT_FOUND', 'Không tìm thấy hồ sơ Lead.', 404);
      }
      assertLeadMutationScope(auth.user, existing);
      const ackType = parsedAck.data.ackType;
      const noteContent =
        parsedAck.data.noteContent || 'Đã liên hệ chăm sóc & cập nhật tiến độ theo nhắc việc tự động.';
      if (containsMonetaryAmountText(noteContent)) {
        return jsonError(
          'MONETARY_TEXT_FORBIDDEN',
          'Không nhập số tiền, đơn giá hay giá trị báo giá vào ghi chú xử lý nhắc việc.',
          400,
        );
      }

      await prisma.$transaction(async (tx) => {
        if (ackType === 'quote_responded') {
          await tx.lead.update({
            where: { id: leadId },
            data: {
              quoteRespondedAt: new Date(),
              version: { increment: 1 },
            },
          });
        }
        await tx.leadActivity.create({
          data: {
            leadId,
            actionType: 'add_note',
            actionById: auth.user.id,
            actorType: 'user',
            note: `[Xử lý nhắc việc] ${noteContent}`,
          },
        });
      });

      bumpDomainRevisions(['leads', 'reports', 'notifications'], 'quick_ack_reminder');
      return jsonSuccess({ id: leadId });
    }

    const parsed = TransitionPipelineSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Dữ liệu chuyển trạng thái Pipeline không hợp lệ.',
        400,
      );
    }

    const res = await transitionLeadPipeline(auth.user, leadId, parsed.data);
    bumpDomainRevisions(['leads', 'reports', 'tracking', 'ads', 'notifications'], 'transition_pipeline');
    return jsonSuccess({
      id: res.lead.id,
      version: res.lead.version,
      pipelineStatus: res.lead.pipelineStatus,
    });
  } catch (err) {
    if (err instanceof ConcurrencyConflictError) {
      return jsonError('CONCURRENCY_CONFLICT', err.message, 409);
    }
    const msg = err instanceof Error ? err.message : 'Không thể cập nhật hồ sơ Lead.';
    if (/chỉ được phép thao tác|không có quyền|không được phép/i.test(msg)) {
      return jsonError('FORBIDDEN_PERMISSION', msg, 403);
    }
    return jsonError('LEAD_UPDATE_FAILED', msg, 400);
  }
}

