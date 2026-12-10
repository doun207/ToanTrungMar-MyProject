import { prisma } from '@toantrung/database';
import { getOrComputeScopedCache } from '../../core/cache/server-data-cache';
import {
  containsMonetaryAmountText,
  hasUserPermission,
  hasPlaceholderMacro,
  normalizeMarketingChannelDisplay,
  sanitizeProjectOrSubjectText,
  sanitizeWebsiteSourceDisplay,
  type ContactChannel,
  type CreateManualLeadDto,
  type LeadActivityDto,
  type LeadAttachmentDto,
  type LeadDesignSummaryDto,
  type LeadItemDto,
  type LeadQuoteVersionDto,
  type PipelineStatus,
  type PriceCheckAlertDto,
  type ProductCatalogDto,
  type SalesAssigneeOptionDto,
  type SessionUserDto,
  type UpdateLeadDetailsDto,
} from '@toantrung/contracts';
import {
  buildNormalizedLookupKey,
  canViewPrivateQuoteFinancials,
  loadProductGroupLabels,
  mapProductCatalogRow,
  mapProductCategory,
  maskEmail,
  maskPhone,
  normalizeLookupText,
  normalizeVietnamPhone,
  shouldAnonymizeLeadForRole,
} from './lead-catalog-and-helpers';
import {
  buildLeadActivityChanges,
  canManageMktSourceWebsite,
  formatActivityActorDisplay,
  sanitizeActivityNoteText,
} from './lead-activity-formatters';
import {
  MONETARY_NOTE_FORBIDDEN_MSG,
  confirmReceiveLead,
  createManualLeadWithDeps,
  transitionLeadPipeline,
  updateLeadInformationWithDeps,
} from './lead-lifecycle-mutations.service';

export {
  assertLeadMutationScope,
  buildNormalizedLookupKey,
  canViewPrivateQuoteFinancials,
  createProductCatalogItem,
  deleteProductCatalogItem,
  generateNextLeadCode,
  isLeadOwnedBySales,
  listProductCatalogWithGroups,
  maskEmail,
  maskPhone,
  normalizeLookupText,
  normalizeVietnamPhone,
  setSalesReceivingStatus,
  shouldAnonymizeLeadForRole,
  updateProductCatalogItem,
} from './lead-catalog-and-helpers';
export {
  createCompetitorPriceCheckAlert,
  deleteLeadAttachment,
  dismissCompetitorPriceCheckAlert,
  notifyLeadSalesOnDesignCompleted,
  reviewPendingSpamLead,
  updateLeadAttachment,
  uploadLeadAttachment,
  uploadLeadAttachmentsBatch,
} from './lead-attachments-and-alerts.service';
export {
  MONETARY_NOTE_FORBIDDEN_MSG,
  confirmReceiveLead,
  transitionLeadPipeline,
};

export async function inspectDuplicateAndPriceCheck(params: {
  phone: string;
  email?: string | null;
  companyName?: string | null;
  projectName?: string | null;
  excludeLeadId?: number;
}) {
  const { normalizedPhone } = normalizeVietnamPhone(params.phone);
  const lookupKey = buildNormalizedLookupKey(params.companyName, params.projectName);
  const companyNorm = normalizeLookupText(params.companyName);
  const projectNorm = normalizeLookupText(params.projectName);
  const normalizedEmail = params.email && params.email.trim() ? params.email.trim().toLowerCase() : null;

  const orConditions: Array<Record<string, unknown>> = [];
  if (normalizedPhone && normalizedPhone !== 'Chưa có SĐT') {
    orConditions.push({ phone: normalizedPhone });
  }
  if (normalizedEmail) {
    orConditions.push({ email: normalizedEmail });
  }
  if (lookupKey) {
    orConditions.push({ normalizedLookupKey: lookupKey });
  }
  // Independent company-only and project-only matching so changing/omitting project does not miss duplicate company
  if (companyNorm && companyNorm.length >= 3) {
    orConditions.push({ normalizedLookupKey: { startsWith: `${companyNorm}|` } });
  }
  if (projectNorm && projectNorm.length >= 4) {
    orConditions.push({ normalizedLookupKey: { endsWith: `|${projectNorm}` } });
  }

  const candidateLeads =
    orConditions.length === 0
      ? []
      : await prisma.lead.findMany({
          where: {
            ...(params.excludeLeadId ? { id: { not: params.excludeLeadId } } : {}),
            isSpam: false,
            NOT: {
              AND: [
                { pipelineStatus: 'lost' },
                { lostReason: { in: ['Sai số/nhầm máy', 'Sai số', 'Nhầm máy', 'SĐT không tồn tại', 'Trùng Lead', 'Spam'] } },
              ],
            },
            OR: orConditions,
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        });

  let isDuplicateAlert = false;
  let duplicateStatus = 'none';
  let matchedOldLead: (typeof candidateLeads)[number] | null = null;
  const matchReasons: Array<'phone' | 'email' | 'company' | 'project'> = [];

  if (candidateLeads.length > 0) {
    // UC01 4.3 priority:
    // 1. Existing 'new_lead' -> duplicate_red (tô đỏ cảnh báo trùng đang chờ xử lý, KHÔNG bị che bởi won cũ)
    // 2. Existing 'quoting' | 'quote_sent' -> has_old_lead (đã có Lead cũ đang chăm sóc)
    // 3. Existing 'won' -> won_returning (khách cũ từng chốt thành công quay lại)
    // 4. Existing 'lost' -> lost_returning (khách cũ từng thất bại quay lại)
    const activeNewLead = candidateLeads.find((l) => l.pipelineStatus === 'new_lead' && !l.isSpam);
    const activeProcessingLead = candidateLeads.find(
      (l) => (l.pipelineStatus === 'quoting' || l.pipelineStatus === 'quote_sent') && !l.isSpam,
    );
    const wonLead = candidateLeads.find((l) => l.pipelineStatus === 'won' && !l.isSpam);
    const lostLead = candidateLeads.find((l) => l.pipelineStatus === 'lost' && !l.isSpam);

    matchedOldLead = activeNewLead || activeProcessingLead || wonLead || lostLead || candidateLeads[0];
    isDuplicateAlert = true;
    duplicateStatus = activeNewLead
      ? 'duplicate_red'
      : activeProcessingLead
        ? 'has_old_lead'
        : wonLead
          ? 'won_returning'
          : lostLead
            ? 'lost_returning'
            : 'has_old_lead';

    if (matchedOldLead) {
      if (normalizedPhone && normalizedPhone !== 'Chưa có SĐT' && matchedOldLead.phone === normalizedPhone) {
        matchReasons.push('phone');
      }
      if (normalizedEmail && matchedOldLead.email?.trim().toLowerCase() === normalizedEmail) {
        matchReasons.push('email');
      }
      const oldCompanyNorm = normalizeLookupText(matchedOldLead.companyName);
      if (companyNorm && companyNorm.length >= 3 && oldCompanyNorm === companyNorm) {
        matchReasons.push('company');
      }
      const oldProjectNorm = normalizeLookupText(matchedOldLead.projectName);
      if (projectNorm && projectNorm.length >= 4 && oldProjectNorm === projectNorm) {
        matchReasons.push('project');
      }
    }
  }

  const priceAlerts = await prisma.priceCheckAlert.findMany({
    where: {
      status: 'active',
      OR: [
        ...(normalizedPhone && normalizedPhone !== 'Chưa có SĐT' ? [{ phone: normalizedPhone }] : []),
        ...(companyNorm ? [{ normalizedLookupKey: { contains: companyNorm } }] : []),
      ],
    },
    take: 1,
  });

  return {
    normalizedPhone,
    lookupKey,
    isDuplicateAlert,
    duplicateStatus,
    matchedOldLead,
    matchReasons,
    isSuspectedPriceCheck: priceAlerts.length > 0,
  };
}

export async function selectAutoAssignedSales(preferredOldSalesId?: number | null): Promise<{
  assignedSalesId: number | null;
  needsManagerAttention: boolean;
}> {
  if (preferredOldSalesId) {
    const existingSales = await prisma.user.findFirst({
      where: { id: preferredOldSalesId, isActive: true, deletedAt: null },
    });
    if (existingSales) {
      return { assignedSalesId: existingSales.id, needsManagerAttention: false };
    }
  }

  const onlineSales = await prisma.user.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      isOnline: true,
      isReceivingLeads: true,
      role: { roleCode: { in: ['SALES', 'SALES_LEAD'] } },
    },
    include: {
      assignedLeads: {
        where: {
          isSpam: false,
          pipelineStatus: { in: ['new_lead', 'quoting', 'quote_sent'] },
        },
        select: { id: true },
      },
    },
  });

  if (onlineSales.length === 0) {
    return { assignedSalesId: null, needsManagerAttention: true };
  }

  onlineSales.sort((a, b) => a.assignedLeads.length - b.assignedLeads.length || a.id - b.id);
  return {
    assignedSalesId: onlineSales[0].id,
    needsManagerAttention: false,
  };
}

export async function listProductsAndSalesOptions(currentUser: SessionUserDto) {
  const cached = await getOrComputeScopedCache({
    key: 'leads-products-and-sales-raw',
    domains: ['leads', 'auth'],
    ttlMs: 60_000,
    compute: async () => {
      const [products, groupLabels, salesUsers] = await Promise.all([
        prisma.product.findMany({
          where: { isActive: true },
          orderBy: { id: 'asc' },
        }),
        loadProductGroupLabels(),
        prisma.user.findMany({
          where: {
            isActive: true,
            deletedAt: null,
            role: { roleCode: { in: ['SALES', 'SALES_LEAD'] } },
          },
          select: {
            id: true,
            fullName: true,
            email: true,
            isOnline: true,
            isReceivingLeads: true,
            _count: {
              select: {
                assignedLeads: {
                  where: {
                    isSpam: false,
                    pipelineStatus: { in: ['new_lead', 'quoting', 'quote_sent'] },
                  },
                },
              },
            },
          },
          orderBy: { id: 'asc' },
        }),
      ]);
      return { products, groupLabels, salesUsers };
    },
  });

  const { products, groupLabels, salesUsers } = cached.data;
  const senderEntry = salesUsers.find((u) => u.id === currentUser.id);
  const senderActiveCount = senderEntry ? senderEntry._count.assignedLeads : 999;

  const salesOptions: SalesAssigneeOptionDto[] = salesUsers.map((u) => {
    const activeLeadCount = u._count.assignedLeads;
    return {
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      isOnline: u.isOnline,
      isReceivingLeads: u.isReceivingLeads,
      activeLeadCount,
      // UC02 5.2: Khi lý do chuyển là "Bận", người nhận phải online, đang nhận lead và có số Lead đang xử lý ít hơn người chuyển
      eligibleForBusyTransfer:
        u.id !== currentUser.id &&
        u.isOnline &&
        u.isReceivingLeads &&
        activeLeadCount < senderActiveCount,
    };
  });

  const productDtos: ProductCatalogDto[] = products.map((p) => mapProductCatalogRow(p, groupLabels));

  return { products: productDtos, salesOptions };
}

export async function listLeadsForUser(
  user: SessionUserDto,
  filters?: {
    status?: string;
    sourceWebsite?: string;
    search?: string;
    includeSpam?: boolean;
    validOnly?: boolean;
    overdueOnly?: boolean;
    unreceivedOnly?: boolean;
    missingProductOnly?: boolean;
    salesId?: string;
    productId?: string;
    fromDateStr?: string;
    toDateStr?: string;
    page?: number;
    pageSize?: number;
    limit?: number;
    cursorId?: number;
    leadId?: number;
    bypassCache?: boolean;
  },
): Promise<{
  leads: LeadItemDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  products: ProductCatalogDto[];
  salesOptions: SalesAssigneeOptionDto[];
  priceCheckAlerts: PriceCheckAlertDto[];
  freshness: {
    checkedAt: string;
    lastSyncedAt: string | null;
    latestSourceDataAt: string | null;
    fromCache: boolean;
  };
}> {
  const canViewAll = hasUserPermission(user, 'LEAD_VIEW_ALL');
  const isAnonymized = shouldAnonymizeLeadForRole(user.roleCode);

  const whereClause: Record<string, unknown> = {};
  if (!canViewAll) {
    if (user.roleCode === 'DESIGNER') {
      // PERMISSIONS.md: "3D, 2D" chỉ Lead có yêu cầu phối cảnh màn hình LED, không phải Lead báo giá thông thường
      whereClause.designRequests = { some: {} };
    } else {
      // Strict Sales scope: Sales KHÔNG thấy Lead của Sales khác (kể cả Lead mình tạo nhưng đã chuyển cho người khác)
      whereClause.OR = [
        { assignedSalesId: user.id },
        { AND: [{ assignedSalesId: null }, { createdByUserId: user.id }] },
      ];
    }
  }

  if (filters?.leadId && Number.isInteger(filters.leadId) && filters.leadId > 0) {
    whereClause.id = filters.leadId;
  }
  const rawNormStatus = (filters?.status || '').trim().toLowerCase();
  const normalizedStatus = rawNormStatus === 'new_info' ? 'new_lead' : rawNormStatus;
  if (normalizedStatus && normalizedStatus !== 'all') {
    whereClause.pipelineStatus = normalizedStatus;
  }
  if (filters?.validOnly || !filters?.includeSpam) {
    whereClause.isSpam = false;
  }
  if (filters?.overdueOnly) {
    whereClause.pipelineStatus = 'quote_sent';
    whereClause.quoteRespondedAt = null;
    whereClause.firstQuoteSentAt = {
      lte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
    };
  }
  if (filters?.unreceivedOnly) {
    whereClause.pipelineStatus = 'new_lead';
    whereClause.receivedAt = null;
  }
  if (filters?.salesId && filters.salesId !== 'all') {
    if (filters.salesId === 'unassigned' || filters.salesId === '0') {
      whereClause.assignedSalesId = null;
    } else {
      const parsedSid = Number(filters.salesId);
      if (Number.isInteger(parsedSid) && parsedSid > 0) {
        whereClause.assignedSalesId = parsedSid;
      }
    }
  }
  if (filters?.missingProductOnly || filters?.productId === 'unclassified' || filters?.productId === '0') {
    whereClause.leadProducts = { none: {} };
  } else if (filters?.productId && filters.productId !== 'all') {
    const parsedPid = Number(filters.productId);
    if (Number.isInteger(parsedPid) && parsedPid > 0) {
      whereClause.leadProducts = { some: { productId: parsedPid } };
    }
  }
  if (filters?.fromDateStr || filters?.toDateStr) {
    const createdAtFilter: Record<string, Date> = {};
    if (filters.fromDateStr && /^\d{4}-\d{2}-\d{2}$/.test(filters.fromDateStr)) {
      createdAtFilter.gte = new Date(`${filters.fromDateStr}T00:00:00.000+07:00`);
    }
    if (filters.toDateStr && /^\d{4}-\d{2}-\d{2}$/.test(filters.toDateStr)) {
      createdAtFilter.lte = new Date(`${filters.toDateStr}T23:59:59.999+07:00`);
    }
    if (createdAtFilter.gte || createdAtFilter.lte) {
      whereClause.createdAt = createdAtFilter;
    }
  }
  if (filters?.sourceWebsite && filters.sourceWebsite !== 'all') {
    const normWeb = filters.sourceWebsite.trim().toLowerCase();
    if (normWeb === '__unresolved__' || normWeb === 'missing') {
      whereClause.AND = [
        ...(Array.isArray(whereClause.AND) ? (whereClause.AND as unknown[]) : []),
        { OR: [{ sourceWebsite: null }, { sourceWebsite: '' }] },
      ];
    } else {
      whereClause.sourceWebsite = normWeb;
    }
  }
  if (filters?.search && filters.search.trim()) {
    const q = filters.search.trim();
    whereClause.AND = [
      ...(Array.isArray(whereClause.AND) ? (whereClause.AND as unknown[]) : []),
      {
        OR: [
          { leadCode: { contains: q } },
          ...(isAnonymized
            ? [{ sourceWebsite: { contains: q } }]
            : [
                { companyName: { contains: q } },
                { projectName: { contains: q } },
                { phone: { contains: q } },
                { contactName: { contains: q } },
              ]),
        ],
      },
    ];
  }

  const usePagePagination =
    filters?.page !== undefined || filters?.pageSize !== undefined;
  const pageSize = usePagePagination
    ? Math.min(Math.max(filters?.pageSize ?? 50, 1), 500)
    : Math.min(Math.max(filters?.limit ?? 500, 1), 1000);
  const page = usePagePagination ? Math.max(filters?.page ?? 1, 1) : 1;
  const skipCount = usePagePagination && !filters?.cursorId ? (page - 1) * pageSize : 0;

  const filterKey = JSON.stringify({
    uid: canViewAll ? user.roleCode : user.id,
    viewAll: canViewAll,
    anon: isAnonymized,
    status: filters?.status || '',
    sourceWebsite: filters?.sourceWebsite || '',
    search: filters?.search || '',
    includeSpam: Boolean(filters?.includeSpam),
    validOnly: Boolean(filters?.validOnly),
    overdueOnly: Boolean(filters?.overdueOnly),
    unreceivedOnly: Boolean(filters?.unreceivedOnly),
    missingProductOnly: Boolean(filters?.missingProductOnly),
    salesId: filters?.salesId || '',
    productId: filters?.productId || '',
    from: filters?.fromDateStr || '',
    to: filters?.toDateStr || '',
    page,
    pageSize,
    cursorId: filters?.cursorId || 0,
  });

  const cachedList = await getOrComputeScopedCache({
    key: `m01-leads:${filterKey}`,
    domains: ['leads', 'design', 'auth'],
    ttlMs: 120_000,
    bypassCache: filters?.bypassCache,
    compute: async () => {
      const [rows, totalCount, { products, salesOptions }, alertRows, gmailCfgRow] = await Promise.all([
        prisma.lead.findMany({
          where: whereClause,
          ...(filters?.cursorId
            ? { cursor: { id: filters.cursorId }, skip: 1 }
            : skipCount > 0
              ? { skip: skipCount }
              : {}),
          take: pageSize,
          include: {
            assignedSales: { select: { id: true, fullName: true } },
            createdBy: { select: { id: true, fullName: true } },
            receivedBy: { select: { id: true, fullName: true } },
            matchedOldLead: { select: { id: true, leadCode: true, pipelineStatus: true } },
            leadProducts: { include: { product: true } },
            tracking: { include: { campaign: { select: { id: true, campaignCode: true, campaignName: true } } } },
            attachments: {
              include: { uploadedBy: { select: { id: true, fullName: true } } },
              orderBy: { uploadedAt: 'desc' },
              take: 15,
            },
            activities: {
              include: {
                actionBy: { select: { fullName: true } },
                fromSales: { select: { fullName: true } },
                toSales: { select: { fullName: true } },
              },
              orderBy: { createdAt: 'desc' },
              take: 25,
            },
            designRequests: {
              include: {
                assignedDesigner: { select: { fullName: true } },
                assetVersions: {
                  orderBy: { versionNumber: 'desc' },
                  take: 1,
                },
              },
              orderBy: { createdAt: 'desc' },
              take: 10,
            },
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        }),
        prisma.lead.count({ where: whereClause }),
        listProductsAndSalesOptions(user),
        prisma.priceCheckAlert.findMany({
          include: {
            lead: { select: { leadCode: true } },
            createdBy: { select: { id: true, fullName: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
        prisma.systemSetting
          .findUnique({ where: { key: 'gmail_lead_sync_config' } })
          .catch(() => null),
      ]);
      return { rows, totalCount, products, salesOptions, alertRows, gmailCfgRow };
    },
  });

  const { rows, totalCount, products, salesOptions, alertRows, gmailCfgRow } = cachedList.data;
  let lastGmailSyncAt: string | null = null;
  if (gmailCfgRow?.value) {
    try {
      const parsedCfg = JSON.parse(gmailCfgRow.value) as { lastSyncAt?: string | null };
      lastGmailSyncAt = parsedCfg?.lastSyncAt || null;
    } catch {
      // ignore
    }
  }

  const nowMs = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  const leads: LeadItemDto[] = rows.map((r) => {
    const isOverdue7Days =
      r.pipelineStatus === 'quote_sent' &&
      !r.quoteRespondedAt &&
      r.firstQuoteSentAt !== null &&
      nowMs - r.firstQuoteSentAt.getTime() >= sevenDaysMs;

    const customNotes = r.leadProducts
      .map((lp) => lp.customProductName || lp.requestedDimension)
      .filter(Boolean)
      .join('; ');

    const spamStatus: LeadItemDto['spamStatus'] = !r.isSpam
      ? 'NONE'
      : r.spamAdsExclusionStatus === 'pending_confirm'
        ? 'PENDING_REVIEW'
        : 'CONFIRMED';

    const duplicateType: LeadItemDto['duplicateType'] = !r.isDuplicateAlert
      ? 'NONE'
      : r.duplicateStatus === 'duplicate_red'
        ? 'ACTIVE_RED'
        : 'PRIOR_LEAD';

    const slaStatus: LeadItemDto['slaStatus'] = r.needsManagerAttention
      ? 'ESCALATED'
      : !r.receivedAt && r.pipelineStatus === 'new_lead'
        ? 'WARN_UNRECEIVED'
        : isOverdue7Days
          ? 'WARN_STALE'
          : 'NORMAL';

    const canSeePrivateQuote = canViewPrivateQuoteFinancials(user.roleCode) && !isAnonymized;

    // Quy tắc không công khai giá: tệp "quote_doc" (hồ sơ báo giá) có thể chứa đơn giá/giá trị,
    // nên KHÔNG trả về trong danh sách tệp đính kèm cho bất kỳ vai trò nào (kể cả Admin/BOD).
    const attachments: LeadAttachmentDto[] = isAnonymized
      ? []
      : r.attachments
        .filter((att) => att.attachmentType !== 'quote_doc')
        .map((att) => ({
          id: att.id,
          leadId: att.leadId,
          fileName: att.fileName,
          fileType:
            att.attachmentType === 'site_photo'
              ? 'site_photo'
              : att.attachmentType === 'customer_drawing_doc'
                ? 'cad_drawing'
                : 'other',
          downloadUrl: `/api/v1/leads/attachments/${att.id}`,
          uploadedById: att.uploadedById,
          uploadedByName: att.uploadedBy.fullName,
          createdAt: att.uploadedAt.toISOString(),
        }));

    // Allowlist rõ ràng: chỉ trả về các trường tiến độ, tuyệt đối không có số tiền.
    const quoteVersions: LeadQuoteVersionDto[] = [];
    if (canSeePrivateQuote) {
      for (const act of r.activities) {
        if (act.actionType === 'quote_version' && act.newValueJson) {
          try {
            const parsed = JSON.parse(act.newValueJson) as {
              quoteCode?: string;
              versionNumber?: number;
              scopeSummary?: string;
              validUntilDate?: string | null;
              bypassPriceCheckConfirmed?: boolean;
            };
            const rawScope = parsed.scopeSummary || 'Gửi báo giá theo phạm vi khảo sát';
            quoteVersions.push({
              id: act.id,
              quoteCode: parsed.quoteCode || `BG-${r.leadCode}-V1`,
              versionNumber: parsed.versionNumber || 1,
              scopeSummary: containsMonetaryAmountText(rawScope)
                ? '[Nội dung có số tiền đã được ẩn theo quy định không công khai giá]'
                : rawScope,
              validUntilDate: parsed.validUntilDate || null,
              createdByName: act.actionBy?.fullName || 'Kinh doanh',
              createdAt: act.createdAt.toISOString(),
              bypassPriceCheckConfirmed: Boolean(parsed.bypassPriceCheckConfirmed),
            });
          } catch {
            // ignore malformed JSON
          }
        }
      }
    }

    const designRequests: LeadDesignSummaryDto[] = (r.designRequests || []).map((dr) => {
      const latestVer = dr.assetVersions[0];
      const approvedOrLatestId = dr.approvedVersionId || latestVer?.id || null;
      return {
        id: dr.id,
        requestType: dr.requestType === 'banner' ? 'banner' : 'perspective_3d',
        status:
          dr.designStatus === 'completed'
            ? 'completed'
            : dr.designStatus === 'in_review'
              ? 'in_review'
              : dr.designStatus === 'ai_drafting' || dr.designStatus === 'ai_drafted'
                ? 'ai_drafted'
                : 'pending',
        ledCategory: dr.ledCategory,
        screenDimensions: dr.screenDimensions,
        designerName: dr.assignedDesigner?.fullName || 'Phòng Thiết kế',
        latestVersionNumber: latestVer?.versionNumber || 1,
        previewImageUrl: approvedOrLatestId
          ? `/api/v1/design/asset/${approvedOrLatestId}`
          : '/brand/showroom-toan-trung.webp',
        updatedAt: (dr.completedAt || dr.createdAt).toISOString(),
      };
    });

    const canSeeMktWebsiteHistory = canManageMktSourceWebsite(user.roleCode);
    const activities: LeadActivityDto[] = r.activities
      .filter((act) => canSeeMktWebsiteHistory || act.actionType !== 'update_website')
      .map((act) => {
      let archivedAttachment: LeadActivityDto['archivedAttachment'] = null;
      if (!isAnonymized && act.actionType === 'upload_attachment' && act.oldValueJson) {
        try {
          const parsed = JSON.parse(act.oldValueJson) as {
            archivedAttachment?: {
              fileName?: string;
              fileUrl?: string;
              fileSizeKb?: number | null;
              attachmentType?: string;
              deletedByName?: string | null;
            };
          };
          const arch = parsed?.archivedAttachment;
          if (arch?.fileName && arch?.fileUrl && arch.attachmentType !== 'quote_doc') {
            archivedAttachment = {
              activityId: act.id,
              fileName: arch.fileName,
              fileType:
                arch.attachmentType === 'site_photo'
                  ? 'site_photo'
                  : arch.attachmentType === 'customer_drawing_doc'
                    ? 'cad_drawing'
                    : 'other',
              fileSizeKb: typeof arch.fileSizeKb === 'number' ? arch.fileSizeKb : null,
              downloadUrl: `/api/v1/leads/${act.leadId}/attachments?archivedActivityId=${act.id}`,
              deletedByName: arch.deletedByName || act.actionBy?.fullName || null,
            };
          }
        } catch {
          // ignore non-archive JSON
        }
      }

      const actorDisplay = formatActivityActorDisplay(act.actionBy?.fullName, act.actorRef);
      const rawChanges = buildLeadActivityChanges(act, isAnonymized);
      const filteredChanges = canSeeMktWebsiteHistory
        ? rawChanges
        : rawChanges.filter((chg) => chg.fieldKey !== 'sourceWebsite');
      return {
        id: act.id,
        leadId: act.leadId,
        actionType: act.actionType,
        actorType: (act.actorType.toUpperCase() as 'USER' | 'WEBHOOK' | 'SYSTEM') || 'USER',
        actorName: actorDisplay,
        fromStatus: act.oldStatus,
        toStatus: act.newStatus,
        fromSalesName: act.fromSales?.fullName || null,
        toSalesName: act.toSales?.fullName || null,
        reason: act.transferReason,
        noteContent: isAnonymized
          ? '[Nội dung chi tiết ẩn danh theo UC01]'
          : act.actionType === 'quote_version' && !canSeePrivateQuote
            ? '[Tiến độ gửi báo giá — chỉ Kinh doanh phụ trách và Quản lý xem chi tiết]'
            : containsMonetaryAmountText(act.note)
              ? '[Nội dung có số tiền đã được ẩn theo quy định không công khai giá]'
              : sanitizeActivityNoteText(act.note, actorDisplay),
        changes: filteredChanges,
        archivedAttachment,
        createdAt: act.createdAt.toISOString(),
        _hiddenWebsiteOnly:
          !canSeeMktWebsiteHistory &&
          act.actionType === 'update_info' &&
          rawChanges.length > 0 &&
          rawChanges.every((chg) => chg.fieldKey === 'sourceWebsite'),
      };
    })
      .filter((item) => !item._hiddenWebsiteOnly)
      .map(({ _hiddenWebsiteOnly: _omit, ...dto }) => dto);

    const rawCleanedProject = r.projectName
      ? r.projectName.replace(/\s*\(Dữ liệu tổng hợp\)/gi, '')
      : null;
    const hasPlaceholderSubj = hasPlaceholderMacro(rawCleanedProject);
    const sanitizedProject = sanitizeProjectOrSubjectText(rawCleanedProject);
    const parsedWebsite = sanitizeWebsiteSourceDisplay(r.sourceWebsite);
    const parsedSelfReported = sanitizeWebsiteSourceDisplay(r.selfReportedSource);

    return {
      id: r.id,
      leadCode: r.leadCode,
      version: r.version,
      contactName: isAnonymized ? 'Khách hàng ẩn danh' : r.contactName,
      companyName: isAnonymized
        ? r.companyName
          ? 'Đơn vị ẩn danh'
          : null
        : r.companyName
          ? r.companyName.replace(/\s*\(Dữ liệu tổng hợp\)/gi, '')
          : null,
      projectName: isAnonymized
        ? sanitizedProject
          ? 'Dự án ẩn danh'
          : null
        : sanitizedProject,
      rawProjectName: isAnonymized ? null : rawCleanedProject,
      hasMissingSubjectContent: hasPlaceholderSubj,
      technicalSourceMethod:
        parsedSelfReported.technicalMethod ||
        parsedWebsite.technicalMethod ||
        r.tracking?.sourceResolutionMethod ||
        null,
      needsManagerAttention: r.needsManagerAttention || hasPlaceholderSubj,
      phone: isAnonymized ? maskPhone(r.phone) : r.phone,
      email: isAnonymized ? maskEmail(r.email) : r.email,
      isPhoneNormalized: !r.isPhoneUnstandardized,
      contactChannel: (r.contactChannel as ContactChannel) || 'hotline',
      sourceWebsite: parsedWebsite.cleanLabel || null,
      selfReportedSource: parsedSelfReported.cleanLabel,
      areaType: r.areaType === 'tphcm' ? 'hcm' : r.areaType === 'other_province' ? 'other_province' : null,
      hcmDistrict: r.district,
      province: r.province,
      installationAddress: isAnonymized ? 'Ẩn địa chỉ chi tiết' : r.installationAddress,
      customProductNote: customNotes || null,
      assignedSalesId: r.assignedSalesId,
      assignedSalesName: r.assignedSales?.fullName || null,
      receivedConfirmedAt: r.receivedAt ? r.receivedAt.toISOString() : null,
      receivedConfirmedByName: r.receivedBy?.fullName || null,
      pipelineStatus: (r.pipelineStatus as PipelineStatus) || 'new_lead',
      lostReason: r.lostReason,
      reopenReason:
        r.duplicateStatus === 'won_returning'
          ? 'Khách cũ đã từng chốt hợp đồng trước đây quay lại'
          : r.duplicateStatus === 'lost_returning'
            ? r.lostReason || 'Khách từng hỏi trước đây nhưng chưa chốt nay quay lại hỏi mua'
            : null,
      quoteSentAt: r.firstQuoteSentAt ? r.firstQuoteSentAt.toISOString() : null,
      quoteRespondedAt: r.quoteRespondedAt ? r.quoteRespondedAt.toISOString() : null,
      closedAt: r.closedAt ? r.closedAt.toISOString() : null,
      statusChangedAt: r.statusChangedAt ? r.statusChangedAt.toISOString() : r.updatedAt.toISOString(),
      isQuoteOverdue7Days: isOverdue7Days,
      isDuplicateAlert: r.isDuplicateAlert,
      duplicateType,
      duplicateOfLeadId: r.matchedOldLeadId,
      duplicateOfLeadCode: r.matchedOldLead?.leadCode || null,
      duplicateOfLeadStatus:
        r.duplicateStatus === 'won_returning'
          ? 'won'
          : r.duplicateStatus === 'lost_returning'
            ? 'lost'
            : r.matchedOldLead?.pipelineStatus || null,
      isRepeatLead: r.tracking?.isRepeatLead ?? false,
      isPriceCheckSuspect: r.isSuspectedPriceCheck,
      spamStatus,
      spamReason: r.spamReason,
      slaStatus,
      initialNote: (() => {
        if (isAnonymized) return null;
        const rawInitialNote = r.activities[r.activities.length - 1]?.note || null;
        if (!rawInitialNote) return null;
        return containsMonetaryAmountText(rawInitialNote)
          ? '[Nội dung có số tiền đã được ẩn theo quy định không công khai giá]'
          : rawInitialNote;
      })(),
      createdByActorType:
        (r.createdByActorType.toUpperCase() as 'USER' | 'WEBHOOK' | 'SYSTEM') || 'USER',
      createdByName: r.createdBy?.fullName || r.createdByActorRef || 'Hệ thống Webhook',
      contactedAt: r.contactedAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      isAnonymized,
      products: r.leadProducts.map((lp) => ({
        id: lp.product.id,
        productCode: lp.product.productCode,
        productName: lp.product.productName,
        category: mapProductCategory(lp.product.categoryGroup),
        isActive: lp.product.isActive,
      })),
      tracking: r.tracking
        ? {
          marketingSource: normalizeMarketingChannelDisplay({
            marketingSource: r.tracking.marketingSource,
            utmSource: r.tracking.utmSource,
            utmMedium: r.tracking.utmMedium,
            gclid: r.tracking.gclid,
            contactChannel: r.contactChannel,
          }),
          attributionMethod: r.tracking.sourceResolutionMethod,
          intakeProvider: r.tracking.intakeSourceProvider || null,
          intakeAccountKey: r.tracking.intakeSourceAccountKey || null,
          utmSource: r.tracking.utmSource,
          utmMedium: r.tracking.utmMedium,
          utmCampaign: r.tracking.utmCampaign,
          campaignCode: r.tracking.campaign?.campaignCode || null,
          campaignName: r.tracking.campaignName || r.tracking.campaign?.campaignName || null,
          gclid: r.tracking.gclid,
          landingPageUrl: r.tracking.landingPageUrl,
          deviceType: r.tracking.deviceType,
          isUnmatchedUtm: r.tracking.isUnmatchedUtm,
          isUnknownSource: r.tracking.isUnknownSource,
          isUnknownCampaign: r.tracking.isUnknownCampaign,
          utmGclidMismatch: r.tracking.isUtmGclidMismatch,
        }
        : null,
      attachmentsCount: attachments.length,
      attachments,
      activities,
      quoteVersions,
      designRequests,
    };
  });

  const scrubTextPii = (raw: string | null | undefined): string => {
    if (!raw) return '';
    return raw
      .replace(/\b0\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3,4}\b/g, (m) => maskPhone(m.replace(/\D/g, '')))
      .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, (m) => maskEmail(m) || '***');
  };

  const priceCheckAlerts: PriceCheckAlertDto[] = alertRows.map((a) => ({
    id: a.id,
    leadId: a.leadId,
    leadCode: a.lead.leadCode,
    phone: isAnonymized ? maskPhone(a.phone) : a.phone,
    companyName: isAnonymized ? 'Khách hàng ẩn danh' : a.companyName,
    reasonEvidence: isAnonymized ? scrubTextPii(a.reason) : a.reason,
    chatScreenshotDownloadUrl:
      a.chatScreenshotUrl && !isAnonymized
        ? `/api/v1/leads/price-check-alerts?downloadAlertId=${a.id}`
        : null,
    status: a.status === 'active' ? 'ACTIVE' : 'DISMISSED',
    reportedById: a.createdByUserId,
    reportedByName: a.createdBy.fullName,
    createdAt: a.createdAt.toISOString(),
  }));

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const latestSourceDataAt = rows[0]?.createdAt ? rows[0].createdAt.toISOString() : null;

  return {
    leads,
    totalCount,
    page,
    pageSize,
    totalPages,
    products,
    salesOptions,
    priceCheckAlerts,
    freshness: {
      checkedAt: new Date().toISOString(),
      lastSyncedAt: lastGmailSyncAt || latestSourceDataAt,
      latestSourceDataAt,
      fromCache: cachedList.fromCache,
    },
  };
}

/**
 * Bounded batch iterator for exporting 100% of matching authorized Leads (DATA-02).
 * Fetches in bounded pages of 500 records per query (up to 100,000 records across 200 batches)
 * so large filters (> 5,000 leads, e.g. 5,001 leads) are never truncated while keeping memory bounded.
 */
export async function exportAllLeadsForUser(
  user: SessionUserDto,
  filters?: {
    status?: string;
    sourceWebsite?: string;
    search?: string;
    includeSpam?: boolean;
    validOnly?: boolean;
    overdueOnly?: boolean;
    unreceivedOnly?: boolean;
    missingProductOnly?: boolean;
    salesId?: string;
    productId?: string;
    fromDateStr?: string;
    toDateStr?: string;
  },
): Promise<{ leads: LeadItemDto[]; totalCount: number }> {
  const BATCH_SIZE = 500;
  const MAX_BATCHES = 200; // up to 100,000 records in bounded chunks
  const allLeads: LeadItemDto[] = [];
  const seenIds = new Set<number>();
  let currentPage = 1;
  let totalCount = 0;

  while (currentPage <= MAX_BATCHES) {
    const batch = await listLeadsForUser(user, {
      ...filters,
      page: currentPage,
      pageSize: BATCH_SIZE,
      bypassCache: true,
    });
    totalCount = batch.totalCount;
    for (const item of batch.leads) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        allLeads.push(item);
      }
    }
    if (batch.leads.length < BATCH_SIZE || allLeads.length >= batch.totalCount) {
      break;
    }
    currentPage += 1;
  }

  if (totalCount > BATCH_SIZE * MAX_BATCHES && allLeads.length < totalCount) {
    throw new Error(
      `LEAD_EXPORT_LIMIT_EXCEEDED: Bộ lọc hiện khớp ${totalCount.toLocaleString('vi-VN')} Lead, vượt ngưỡng xuất 1 lần (${(BATCH_SIZE * MAX_BATCHES).toLocaleString('vi-VN')} Lead). Vui lòng thu hẹp bộ lọc trước khi tải.`,
    );
  }

  return { leads: allLeads, totalCount };
}

export async function getLeadDetailForUser(
  user: SessionUserDto,
  leadId: number,
): Promise<{ status: 'ok'; lead: LeadItemDto } | { status: 'not_found' } | { status: 'forbidden' }> {
  const exists = await prisma.lead.findUnique({
    where: { id: leadId },
    select: { id: true },
  });
  if (!exists) return { status: 'not_found' };

  const res = await listLeadsForUser(user, {
    leadId,
    includeSpam: true,
    bypassCache: true,
    page: 1,
    pageSize: 1,
  });
  const lead = res.leads[0];
  if (!lead) return { status: 'forbidden' };
  return { status: 'ok', lead };
}

export async function createManualLead(
  actor: SessionUserDto,
  input: CreateManualLeadDto,
  options?: { idempotencyKey?: string | null },
) {
  return createManualLeadWithDeps(
    actor,
    input,
    { inspectDuplicateAndPriceCheck, selectAutoAssignedSales },
    options,
  );
}

export async function updateLeadInformation(
  actor: SessionUserDto,
  leadId: number,
  input: UpdateLeadDetailsDto,
) {
  return updateLeadInformationWithDeps(actor, leadId, input, {
    inspectDuplicateAndPriceCheck,
    selectAutoAssignedSales,
  });
}

export {
  reassignLeadSales,
  markLeadSpam,
  createPrivateQuoteVersion,
  bulkReassignLeads,
  bulkTransitionLeadsPipeline,
} from './lead-bulk-and-mutations.service';
