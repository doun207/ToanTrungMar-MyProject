import {
  prisma,
  ConcurrencyConflictError,
  ingestLeadWithTrackingIdempotent,
  transitionLeadWithVersion,
} from '@toantrung/database';
import { bumpDomainRevisions } from '../../core/cache/server-data-cache';
import {
  dispatchExternalNotification,
  resolveRecipientsWithAdmin,
} from '../../core/notifications/delivery.service';
import {
  containsMonetaryAmountText,
  inferAreaTypeFromProvince,
  type CreateManualLeadDto,
  type SessionUserDto,
  type TransitionPipelineDto,
  type UpdateLeadDetailsDto,
} from '@toantrung/contracts';
import {
  assertLeadMutationScope,
  generateNextLeadCode,
  normalizeVietnamPhone,
} from './lead-catalog-and-helpers';
import {
  canManageMktSourceWebsite,
  normalizeSourceWebsiteInput,
} from './lead-activity-formatters';

export const MONETARY_NOTE_FORBIDDEN_MSG =
  'Không nhập số tiền, đơn giá hay giá trị báo giá vào ghi chú hệ thống. Chỉ ghi thông tin kỹ thuật và tiến độ.';

const MANUAL_LEAD_DEDUP_WINDOW_MS = 10_000;
const MANUAL_LEAD_IDEM_KEY_WINDOW_MS = 60_000;

export interface DuplicateCheckInspectParams {
  phone: string;
  email?: string | null;
  companyName?: string | null;
  projectName?: string | null;
  excludeLeadId?: number;
}

export interface DuplicateCheckInspectResult {
  normalizedPhone: string;
  lookupKey: string | null;
  isDuplicateAlert: boolean;
  duplicateStatus: string;
  matchedOldLead: { id: number } | null;
  matchReasons: Array<'phone' | 'email' | 'company' | 'project'>;
  isSuspectedPriceCheck: boolean;
}

export interface LeadLifecycleDeps {
  inspectDuplicateAndPriceCheck: (
    params: DuplicateCheckInspectParams,
  ) => Promise<DuplicateCheckInspectResult>;
  selectAutoAssignedSales?: (
    preferredOldSalesId?: number | null,
  ) => Promise<{ assignedSalesId: number | null; needsManagerAttention: boolean }>;
}

interface ManualLeadDedupEntry {
  expiresAt: number;
  promise: Promise<{ id: number; leadCode: string; [key: string]: unknown }>;
}

const globalForManualLeadDedup = globalThis as unknown as {
  __toantrungManualLeadDedupMap?: Map<string, ManualLeadDedupEntry>;
};

function getManualLeadDedupMap(): Map<string, ManualLeadDedupEntry> {
  if (!globalForManualLeadDedup.__toantrungManualLeadDedupMap) {
    globalForManualLeadDedup.__toantrungManualLeadDedupMap = new Map();
  }
  const map = globalForManualLeadDedup.__toantrungManualLeadDedupMap;
  if (map.size > 500) {
    const now = Date.now();
    for (const [k, v] of map.entries()) {
      if (v.expiresAt <= now) map.delete(k);
    }
  }
  return map;
}

export async function createManualLeadWithDeps(
  actor: SessionUserDto,
  input: CreateManualLeadDto,
  deps: LeadLifecycleDeps,
  options?: { idempotencyKey?: string | null },
) {
  if (containsMonetaryAmountText(input.initialNote)) {
    throw new Error(MONETARY_NOTE_FORBIDDEN_MSG);
  }

  const { normalizedPhone, isUnstandardized } = normalizeVietnamPhone(input.phone);
  const rawIdemKey = options?.idempotencyKey?.trim();
  const dedupKey = rawIdemKey
    ? `idem:${actor.id}:${rawIdemKey}`
    : normalizedPhone && normalizedPhone !== 'Chưa có SĐT'
      ? `phone:${actor.id}:${normalizedPhone}`
      : null;
  const dedupTtlMs = rawIdemKey ? MANUAL_LEAD_IDEM_KEY_WINDOW_MS : MANUAL_LEAD_DEDUP_WINDOW_MS;

  if (dedupKey) {
    const dedupMap = getManualLeadDedupMap();
    const existingEntry = dedupMap.get(dedupKey);
    if (existingEntry && existingEntry.expiresAt > Date.now()) {
      return existingEntry.promise as ReturnType<typeof createManualLeadInternal>;
    }
    const pendingPromise = createManualLeadInternal(
      actor,
      input,
      normalizedPhone,
      isUnstandardized,
      deps,
    );
    dedupMap.set(dedupKey, {
      expiresAt: Date.now() + dedupTtlMs,
      promise: pendingPromise as Promise<{ id: number; leadCode: string; [key: string]: unknown }>,
    });
    pendingPromise.catch(() => {
      const current = dedupMap.get(dedupKey);
      if (current?.promise === pendingPromise) {
        dedupMap.delete(dedupKey);
      }
    });
    return pendingPromise;
  }

  return createManualLeadInternal(actor, input, normalizedPhone, isUnstandardized, deps);
}

async function createManualLeadInternal(
  actor: SessionUserDto,
  input: CreateManualLeadDto,
  normalizedPhone: string,
  isUnstandardized: boolean,
  deps: LeadLifecycleDeps,
) {
  const dupCheck = await deps.inspectDuplicateAndPriceCheck({
    phone: normalizedPhone,
    email: input.email,
    companyName: input.companyName,
    projectName: input.projectName,
  });

  const leadCode = await generateNextLeadCode();
  const targetSalesId = input.reassignToSalesId || actor.id;

  if (input.reassignToSalesId && input.reassignToSalesId !== actor.id && !input.reassignReason) {
    throw new Error('Khi tick chọn "Chuyển kinh doanh khác", bắt buộc chọn Lý do chuyển (UC02 5.2).');
  }

  const resolvedSourceLabel =
    input.selfReportedSource?.trim() ||
    (input.contactChannel === 'zalo'
      ? 'Zalo'
      : input.contactChannel === 'form_web'
        ? 'Website Toàn Trung'
        : input.contactChannel === 'email'
          ? 'Email Dự án'
          : 'SĐT / Hotline');

  const ingested = await ingestLeadWithTrackingIdempotent(prisma, {
    intakeSourceProvider: 'manual',
    intakeSourceAccountKey: 'internal',
    externalSubmissionId: null,
    leadCode,
    contactChannel: input.contactChannel,
    phone: normalizedPhone,
    email: input.email || null,
    contactName: input.contactName || null,
    companyName: input.companyName || null,
    projectName: input.projectName || null,
    areaType: (() => {
      const prov = input.province?.trim();
      if (prov) {
        return inferAreaTypeFromProvince(prov) === 'hcm' ? 'tphcm' : 'other_province';
      }
      return input.areaType === 'hcm' ? 'tphcm' : input.areaType === 'other_province' ? 'other_province' : null;
    })(),
    province: input.province?.trim() || (input.areaType === 'hcm' ? 'TP. Hồ Chí Minh' : null),
    district: input.hcmDistrict || null,
    installationAddress: input.installationAddress || null,
    selfReportedSource: resolvedSourceLabel,
    createdByUserId: actor.id,
    assignedSalesId: targetSalesId,
    marketingSource: resolvedSourceLabel,
    sourceResolutionMethod: 'manual',
    existingLeadAction: input.existingLeadAction || 'create_new',
    targetExistingLeadId: input.targetExistingLeadId ?? null,
  });

  await prisma.$transaction(async (tx) => {
    const manualContactTime = input.contactedAt ? new Date(input.contactedAt) : new Date();
    const normalizedWebsite = normalizeSourceWebsiteInput(input.sourceWebsite);
    const isReassignedToOther = Boolean(
      input.reassignToSalesId && input.reassignToSalesId !== actor.id,
    );
    const isManualAutoReceived =
      !isReassignedToOther && (input.contactChannel === 'hotline' || input.contactChannel === 'zalo');
    await tx.lead.update({
      where: { id: ingested.lead.id },
      data: {
        isPhoneUnstandardized: isUnstandardized,
        ...(normalizedWebsite ? { sourceWebsite: normalizedWebsite } : {}),
        normalizedLookupKey: dupCheck.lookupKey || ingested.lead.normalizedLookupKey,
        ...(ingested.deduplicated
          ? {}
          : {
              isDuplicateAlert: dupCheck.isDuplicateAlert,
              duplicateStatus: dupCheck.duplicateStatus,
              matchedOldLeadId:
                dupCheck.matchedOldLead && dupCheck.matchedOldLead.id !== ingested.lead.id
                  ? dupCheck.matchedOldLead.id
                  : null,
            }),
        isSuspectedPriceCheck:
          dupCheck.isSuspectedPriceCheck ||
          Boolean(input.initialNote && input.initialNote.includes('[NGHI VẤN')),
        contactedAt: manualContactTime,
        // UC01 2.3 & Module 1.2 Bước 5: Lead thủ công (Hotline/Zalo) có Mốc tiếp nhận = Thời điểm khách liên hệ và được coi là đã tiếp nhận ngay
        ...(isManualAutoReceived
          ? {
            receivedAt: manualContactTime,
            receivedByUserId: actor.id,
          }
          : {}),
      },
    });

    if (dupCheck.matchedOldLead && !ingested.deduplicated) {
      await tx.marketingTracking.update({
        where: { leadId: ingested.lead.id },
        data: { isRepeatLead: true },
      });
    }

    if (input.productIds && input.productIds.length > 0) {
      const existingProducts = await tx.leadProduct.findMany({
        where: { leadId: ingested.lead.id },
        select: { productId: true },
      });
      const existingSet = new Set(existingProducts.map((p) => p.productId));
      for (const productId of input.productIds) {
        if (existingSet.has(productId)) continue;
        await tx.leadProduct.create({
          data: {
            leadId: ingested.lead.id,
            productId,
            customProductName: input.customProductNote || null,
            requestedDimension: input.customProductNote || null,
          },
        });
      }
    }

    if (input.initialNote && input.initialNote.trim()) {
      await tx.leadActivity.create({
        data: {
          leadId: ingested.lead.id,
          actionType: 'add_note',
          actionById: actor.id,
          actorType: 'user',
          note: input.initialNote.trim(),
        },
      });
    }

    if (input.reassignToSalesId && input.reassignToSalesId !== actor.id) {
      await tx.leadActivity.create({
        data: {
          leadId: ingested.lead.id,
          actionType: 'reassign_sales',
          fromSalesId: actor.id,
          toSalesId: input.reassignToSalesId,
          transferReason: input.reassignReason || 'Chuyển ngay khi tạo mới',
          actionById: actor.id,
          actorType: 'user',
          note: `Chuyển kinh doanh khi tạo Lead: ${input.reassignReason}`,
        },
      });
    }
  });

  if (input.reassignToSalesId && (input.reassignToSalesId !== actor.id || actor.roleCode === 'ADMIN')) {
    const { userIds: transferRecipients } = await resolveRecipientsWithAdmin([
      input.reassignToSalesId,
    ]);
    const transferTitle = `Nhận bàn giao Lead ${ingested.lead.leadCode}`;
    const transferSummary = `${actor.fullName} vừa tạo và chuyển giao Lead ${input.companyName || normalizedPhone} (${input.reassignReason || 'Chuyển ngay khi tạo mới'}).`;
    await prisma.notification
      .createMany({
        data: transferRecipients.map((uid) => ({
          userId: uid,
          title: transferTitle,
          summary: transferSummary,
          category: 'Lead',
          isRead: false,
          actionLabel: 'Mở hồ sơ Lead',
          actionUrl: `/leads?leadId=${ingested.lead.id}`,
          requiredPermission: 'LEAD_VIEW_OWN',
        })),
      })
      .catch(() => null);
    void dispatchExternalNotification({
      userIds: transferRecipients,
      title: transferTitle,
      summary: transferSummary,
      category: 'Lead',
      actionUrl: `/leads?leadId=${ingested.lead.id}`,
      eventType: 'lead_transfer',
    });
    bumpDomainRevisions(['leads', 'reports', 'tracking', 'ads', 'notifications'], 'lead_created_and_reassigned');
  } else {
    // Thông báo Trưởng phòng Sales (nếu Lead do bộ phận khác tạo) + luôn gửi Admin nắm thông tin/test
    let baseMgrIds: number[] = [];
    if (!['SALES', 'SALES_LEAD'].includes(actor.roleCode)) {
      const managers = await prisma.user.findMany({
        where: { isActive: true, role: { roleCode: 'SALES_LEAD' }, id: { not: actor.id } },
        select: { id: true },
        take: 5,
      });
      baseMgrIds = managers.map((m) => m.id);
    }
    const { userIds: mgrIds } = await resolveRecipientsWithAdmin(baseMgrIds);
    if (mgrIds.length > 0) {
      const newLeadTitle = `Lead mới từ ${actor.fullName}: ${ingested.lead.leadCode}`;
      const newLeadSummary = `${input.companyName || input.contactName || normalizedPhone}${input.projectName ? ` · ${input.projectName}` : ''}`;
      await prisma.notification
        .createMany({
          data: mgrIds.map((uid) => ({
            userId: uid,
            title: newLeadTitle,
            summary: newLeadSummary,
            category: 'Lead',
            isRead: false,
            actionLabel: 'Xem hồ sơ Lead',
            actionUrl: `/leads?leadId=${ingested.lead.id}`,
            requiredPermission: 'LEAD_VIEW_OWN',
          })),
        })
        .catch(() => null);
      void dispatchExternalNotification({
        userIds: mgrIds,
        title: newLeadTitle,
        summary: newLeadSummary,
        category: 'Lead',
        actionUrl: `/leads?leadId=${ingested.lead.id}`,
        eventType: 'lead_new',
      });
    }
    bumpDomainRevisions(['leads', 'reports', 'tracking', 'ads', 'notifications'], 'lead_created');
  }

  return ingested.lead;
}

export async function confirmReceiveLead(
  actor: SessionUserDto,
  leadId: number,
  expectedVersion: number,
) {
  const existing = await prisma.lead.findUnique({
    where: { id: leadId },
    include: {
      leadProducts: {
        include: { product: { select: { id: true, productName: true } } },
        orderBy: { productId: 'asc' },
      },
    },
  });
  if (!existing) throw new Error('Không tìm thấy hồ sơ Lead.');
  assertLeadMutationScope(actor, existing);

  return transitionLeadWithVersion(prisma, {
    leadId,
    expectedVersion,
    patch: {
      receivedByUserId: actor.id,
      receivedAt: new Date(),
    },
    activity: {
      actionType: 'confirm_receive',
      actionById: actor.id,
      actorType: 'user',
      note: `${actor.fullName} đã xác nhận tiếp nhận hồ sơ Lead.`,
    },
  });
}

export async function updateLeadInformationWithDeps(
  actor: SessionUserDto,
  leadId: number,
  input: UpdateLeadDetailsDto,
  deps: LeadLifecycleDeps,
) {
  if (containsMonetaryAmountText(input.note)) {
    throw new Error(MONETARY_NOTE_FORBIDDEN_MSG);
  }
  const existing = await prisma.lead.findUnique({
    where: { id: leadId },
    include: {
      leadProducts: {
        include: { product: { select: { id: true, productName: true } } },
        orderBy: { productId: 'asc' },
      },
    },
  });
  if (!existing) throw new Error('Không tìm thấy hồ sơ Lead.');
  assertLeadMutationScope(actor, existing);

  const oldProductsText =
    existing.leadProducts
      .map((lp) => lp.product?.productName)
      .filter((name): name is string => Boolean(name && name.trim()))
      .join(', ') || null;
  const oldCustomProductNote =
    existing.leadProducts
      .map((lp) => lp.customProductName || lp.requestedDimension)
      .find((note): note is string => Boolean(note && note.trim())) || null;

  const phoneToUse = input.phone ? input.phone : existing.phone;
  const { normalizedPhone, isUnstandardized } = normalizeVietnamPhone(phoneToUse);
  const companyToUse = input.companyName !== undefined ? input.companyName : existing.companyName;
  const projectToUse = input.projectName !== undefined ? input.projectName : existing.projectName;
  const contactToUse = input.contactName !== undefined ? input.contactName : existing.contactName;
  const emailToUse = input.email !== undefined ? input.email : existing.email;
  const canEditWebsite = canManageMktSourceWebsite(actor.roleCode);
  const sourceWebsiteToUse =
    canEditWebsite && input.sourceWebsite !== undefined
      ? normalizeSourceWebsiteInput(input.sourceWebsite)
      : existing.sourceWebsite;
  const selfSourceToUse =
    input.selfReportedSource !== undefined ? input.selfReportedSource : existing.selfReportedSource;
  const provinceToUse =
    input.province !== undefined
      ? input.province?.trim() || null
      : input.areaType === 'hcm'
        ? 'TP. Hồ Chí Minh'
        : existing.province;
  const districtToUse = input.hcmDistrict !== undefined ? input.hcmDistrict : existing.district;
  const addressToUse =
    input.installationAddress !== undefined ? input.installationAddress : existing.installationAddress;

  const dupCheck = await deps.inspectDuplicateAndPriceCheck({
    phone: normalizedPhone,
    email: emailToUse,
    companyName: companyToUse,
    projectName: projectToUse,
    excludeLeadId: leadId,
  });

  return prisma.$transaction(async (tx) => {
    const updated = await tx.lead.updateMany({
      where: { id: leadId, version: input.expectedVersion },
      data: {
        phone: normalizedPhone,
        isPhoneUnstandardized: isUnstandardized,
        contactName: contactToUse,
        companyName: companyToUse,
        projectName: projectToUse,
        normalizedLookupKey: dupCheck.lookupKey,
        email: emailToUse || null,
        sourceWebsite: sourceWebsiteToUse,
        selfReportedSource: selfSourceToUse,
        areaType:
          input.province !== undefined
            ? input.province?.trim()
              ? inferAreaTypeFromProvince(input.province) === 'hcm'
                ? 'tphcm'
                : 'other_province'
              : null
            : input.areaType === 'hcm'
              ? 'tphcm'
              : input.areaType === 'other_province'
                ? 'other_province'
                : existing.areaType,
        province: provinceToUse,
        district: districtToUse,
        installationAddress: addressToUse,
        isDuplicateAlert: dupCheck.isDuplicateAlert,
        duplicateStatus: dupCheck.duplicateStatus,
        matchedOldLeadId: dupCheck.matchedOldLead?.id ?? null,
        isSuspectedPriceCheck:
          Boolean(input.note?.includes('[NGHI VẤN')) ||
          existing.isSuspectedPriceCheck ||
          dupCheck.isSuspectedPriceCheck,
        version: { increment: 1 },
      },
    });

    if (updated.count === 0) {
      throw new ConcurrencyConflictError('Lead', leadId, input.expectedVersion);
    }

    let newProductsText = oldProductsText;
    if (input.productIds) {
      await tx.leadProduct.deleteMany({ where: { leadId } });
      let effectiveProductIds = [...input.productIds];
      // Đảm bảo ghi chú kích thước / cấu hình kỹ thuật luôn được lưu vào DB ngay cả khi hồ sơ chưa chọn SP nào
      if (effectiveProductIds.length === 0 && input.customProductNote?.trim()) {
        const fallbackProd =
          (await tx.product.findFirst({
            where: { productCode: 'OTHER_SPECIAL', isActive: true },
            select: { id: true },
          })) ||
          (await tx.product.findFirst({
            where: { isActive: true },
            orderBy: { id: 'asc' },
            select: { id: true },
          }));
        if (fallbackProd) {
          effectiveProductIds = [fallbackProd.id];
        }
      }

      if (effectiveProductIds.length > 0) {
        const selectedCatalog = await tx.product.findMany({
          where: { id: { in: effectiveProductIds } },
          select: { id: true, productName: true },
          orderBy: { id: 'asc' },
        });
        newProductsText =
          selectedCatalog
            .map((p) => p.productName)
            .filter(Boolean)
            .join(', ') || null;
        await Promise.all(
          effectiveProductIds.map((productId) =>
            tx.leadProduct.create({
              data: {
                leadId,
                productId,
                customProductName: input.customProductNote || null,
                requestedDimension: input.customProductNote || null,
              },
            }),
          ),
        );
      } else {
        newProductsText = null;
      }
    }

    const newCustomProductNote =
      input.customProductNote !== undefined
        ? input.customProductNote?.trim() || null
        : oldCustomProductNote;

    const websiteChanged =
      (existing.sourceWebsite || null) !== (sourceWebsiteToUse || null);
    const otherFieldsChanged =
      (existing.companyName || null) !== (companyToUse || null) ||
      (existing.contactName || null) !== (contactToUse || null) ||
      (existing.projectName || null) !== (projectToUse || null) ||
      existing.phone !== normalizedPhone ||
      (existing.email || null) !== (emailToUse || null) ||
      (existing.selfReportedSource || null) !== (selfSourceToUse || null) ||
      (existing.province || null) !== (provinceToUse || null) ||
      (existing.district || null) !== (districtToUse || null) ||
      (existing.installationAddress || null) !== (addressToUse || null) ||
      (oldProductsText || null) !== (newProductsText || null) ||
      (oldCustomProductNote || null) !== (newCustomProductNote || null);

    const isWebsiteOnlyUpdate = canEditWebsite && websiteChanged && !otherFieldsChanged;

    await tx.leadActivity.create({
      data: {
        leadId,
        actionType: isWebsiteOnlyUpdate ? 'update_website' : 'update_info',
        actionById: actor.id,
        actorType: 'user',
        oldValueJson: JSON.stringify(
          isWebsiteOnlyUpdate
            ? { sourceWebsite: existing.sourceWebsite }
            : {
                companyName: existing.companyName,
                contactName: existing.contactName,
                projectName: existing.projectName,
                phone: existing.phone,
                email: existing.email,
                sourceWebsite: existing.sourceWebsite,
                selfReportedSource: existing.selfReportedSource,
                province: existing.province,
                district: existing.district,
                installationAddress: existing.installationAddress,
                products: oldProductsText,
                customProductNote: oldCustomProductNote,
              },
        ),
        newValueJson: JSON.stringify(
          isWebsiteOnlyUpdate
            ? { sourceWebsite: sourceWebsiteToUse }
            : {
                companyName: companyToUse,
                contactName: contactToUse,
                projectName: projectToUse,
                phone: normalizedPhone,
                email: emailToUse || null,
                sourceWebsite: sourceWebsiteToUse,
                selfReportedSource: selfSourceToUse,
                province: provinceToUse,
                district: districtToUse,
                installationAddress: addressToUse,
                products: newProductsText,
                customProductNote: newCustomProductNote,
              },
        ),
        note: isWebsiteOnlyUpdate
          ? input.note ||
            (sourceWebsiteToUse
              ? `Team MKT gắn website nguồn: ${sourceWebsiteToUse}`
              : 'Team MKT gỡ website nguồn.')
          : input.note || 'Cập nhật thông tin hồ sơ Lead & kiểm tra trùng lại.',
      },
    });
  });
}

export async function transitionLeadPipeline(
  actor: SessionUserDto,
  leadId: number,
  input: TransitionPipelineDto,
) {
  if (containsMonetaryAmountText(input.noteContent)) {
    throw new Error(MONETARY_NOTE_FORBIDDEN_MSG);
  }
  const existing = await prisma.lead.findUnique({
    where: { id: leadId },
  });
  if (!existing) throw new Error('Không tìm thấy hồ sơ Lead.');
  assertLeadMutationScope(actor, existing);

  if (input.toStatus === 'lost' && (!input.reason || !input.reason.trim())) {
    throw new Error('Bắt buộc chọn hoặc nhập lý do khi chuyển trạng thái sang "Thất bại" (UC02 5.1).');
  }

  // Chốt chặn chống lộ giá cho đối thủ khảo giá (Anti-Price-Check Gate)
  if (
    existing.isSuspectedPriceCheck &&
    input.toStatus === 'quote_sent' &&
    !input.bypassPriceCheckConfirmed
  ) {
    throw new Error(
      'Hồ sơ này đang gắn cờ "Nghi đối thủ dò giá (E5)". Theo quy định bảo mật giá B2B Toàn Trung, bắt buộc xác nhận đã thẩm tra thực tế địa chỉ công trình / được Quản lý duyệt trước khi chuyển sang "Đã gửi báo giá".',
    );
  }

  const isClosed = existing.pipelineStatus === 'won' || existing.pipelineStatus === 'lost';
  const isReopening = isClosed && input.toStatus !== existing.pipelineStatus;
  if (isReopening) {
    if (!input.reason || !input.reason.trim()) {
      throw new Error('Bắt buộc nhập lý do khi mở lại Lead đã đóng (UC02 2a).');
    }
    if (existing.reopenCount >= 1 && actor.roleCode !== 'ADMIN' && actor.roleCode !== 'SALES_LEAD') {
      throw new Error('Hồ sơ này đã từng được mở lại 1 lần; vui lòng tạo Lead mới hoặc liên hệ Quản lý.');
    }
  }

  const now = new Date();
  const shouldAutoConfirmReceive =
    !existing.receivedAt && (input.toStatus === 'quoting' || input.toStatus === 'lost');

  // Không ghi quoteValueVnd/dealValueVnd: quy tắc không công khai giá. Giá trị cũ trong DB được giữ nguyên.
  const updated = await transitionLeadWithVersion(prisma, {
    leadId,
    expectedVersion: input.expectedVersion,
    patch: {
      pipelineStatus: input.toStatus,
      lostReason: input.toStatus === 'lost' ? input.reason?.trim() || null : existing.lostReason,
      // UC01 4.6e: Chuyển sang "Đang soạn báo giá" hoặc "Thất bại" mà chưa tiếp nhận -> hệ thống tự ghi tiếp nhận tại thời điểm đó
      ...(shouldAutoConfirmReceive
        ? {
          receivedAt: now,
          receivedByUserId: actor.id,
        }
        : {}),
      firstQuoteSentAt:
        input.toStatus === 'quote_sent' && !existing.firstQuoteSentAt
          ? now
          : existing.firstQuoteSentAt,
      quoteRespondedAt: input.markQuoteResponded ? now : existing.quoteRespondedAt,
      reopenCount: isReopening ? existing.reopenCount + 1 : existing.reopenCount,
      closedAt: input.toStatus === 'won' || input.toStatus === 'lost' ? now : null,
    },
    activity: {
      actionType: isReopening ? 'reopen_lead' : 'status_change',
      oldStatus: existing.pipelineStatus,
      newStatus: input.toStatus,
      transferReason: input.reason || null,
      actionById: actor.id,
      actorType: 'user',
      note:
        input.noteContent ||
        (input.reason
          ? `Chuyển trạng thái sang ${input.toStatus} · Lý do: ${input.reason}`
          : `Chuyển trạng thái Pipeline từ ${existing.pipelineStatus} sang ${input.toStatus}`),
    },
  });
  bumpDomainRevisions(['leads', 'reports', 'tracking', 'ads'], 'lead_pipeline_transition');
  return updated;
}
