import {
  prisma,
  ConcurrencyConflictError,
  ingestLeadWithTrackingIdempotent,
  parseBigIntString,
  transitionLeadWithVersion,
} from '@toantrung/database';
import { bumpDomainRevisions, getOrComputeScopedCache } from '../../core/cache/server-data-cache';
import { recordAuditLog } from '../../core/audit';
import { dispatchExternalNotification } from '../../core/notifications/delivery.service';
import {
  PIPELINE_STATUS_LABELS,
  containsMonetaryAmountText,
  hasBaPermission,
  hasUserPermission,
  hasPlaceholderMacro,
  inferAreaTypeFromProvince,
  normalizeMarketingChannelDisplay,
  sanitizeProjectOrSubjectText,
  sanitizeWebsiteSourceDisplay,
  type BulkLeadActionResultDto,
  type BulkReassignLeadsDto,
  type BulkTransitionPipelineDto,
  type ContactChannel,
  type CreateManualLeadDto,
  type CreatePrivateQuoteVersionDto,
  type CreateProductCatalogItemDto,
  type LeadActivityChangeDto,
  type LeadActivityDto,
  type LeadAttachmentDto,
  type LeadDesignSummaryDto,
  type LeadItemDto,
  type LeadQuoteVersionDto,
  type MarkLeadSpamDto,
  type PipelineStatus,
  type PriceCheckAlertDto,
  type ProductCatalogDto,
  type ProductGroupOptionDto,
  type ReassignLeadDto,
  type SalesAssigneeOptionDto,
  type SessionUserDto,
  type TransitionPipelineDto,
  type UpdateLeadDetailsDto,
  type UpdateProductCatalogItemDto,
} from '@toantrung/contracts';
import {
  deletePrivateBusinessFile,
  savePrivateBusinessFile,
} from '../../core/storage/private-files.service';

import {
  assertLeadMutationScope,
  buildNormalizedLookupKey,
  canViewPrivateQuoteFinancials,
  generateNextLeadCode,
  isLeadOwnedBySales,
  loadProductGroupLabels,
  mapProductCatalogRow,
  mapProductCategory,
  maskEmail,
  maskPhone,
  normalizeLookupText,
  normalizeVietnamPhone,
  shouldAnonymizeLeadForRole,
} from './lead-catalog-and-helpers';

export {
  assertLeadMutationScope,
  buildNormalizedLookupKey,
  canViewPrivateQuoteFinancials,
  createProductCatalogItem,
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

const LEAD_FIELD_LABELS: Record<string, string> = {
  companyName: 'Tên công ty',
  contactName: 'Người liên hệ',
  projectName: 'Dự án',
  phone: 'Số điện thoại',
  email: 'Email',
  sourceWebsite: 'Website nguồn',
  selfReportedSource: 'Nguồn dự án',
  province: 'Tỉnh / Thành',
  district: 'Quận / Huyện',
  installationAddress: 'Địa chỉ lắp đặt',
  products: 'Sản phẩm quan tâm',
  customProductNote: 'Khách hàng yêu cầu',
};

const LEAD_PII_CHANGE_KEYS = new Set([
  'companyName',
  'contactName',
  'phone',
  'email',
  'installationAddress',
]);

const MKT_WEBSITE_ROLES = new Set(['MKT_STAFF', 'MKT_LEAD', 'ADS', 'ADMIN']);

function canManageMktSourceWebsite(roleCode?: string | null): boolean {
  return Boolean(roleCode && MKT_WEBSITE_ROLES.has(roleCode));
}

function normalizeSourceWebsiteInput(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .split('/')[0]
    .trim()
    .toLowerCase();
  return cleaned || null;
}

function formatActivityActorDisplay(fullName?: string | null, actorRef?: string | null): string {
  if (fullName && fullName.trim()) return fullName.trim();
  const ref = (actorRef || '').trim();
  if (!ref) return 'Hệ thống tự động';
  if (/^user:\d+$/i.test(ref)) return 'Nhân sự CRM';
  return ref;
}

function sanitizeActivityNoteText(note: string | null, actorDisplay: string): string | null {
  if (!note) return null;
  return note.replace(/Tiếp nhận Lead từ\s+user:\d+/gi, `Tiếp nhận Lead từ ${actorDisplay}`);
}

function safeParseActivityJson(raw: string | null): Record<string, unknown> | null {
  if (!raw || !raw.trim().startsWith('{')) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function formatLeadChangeValue(key: string, val: unknown, isAnonymized: boolean): string {
  if (val === null || val === undefined || val === '') return 'Trống';
  if (isAnonymized && LEAD_PII_CHANGE_KEYS.has(key)) return '***';
  if (key === 'pipelineStatus' && typeof val === 'string') {
    return (PIPELINE_STATUS_LABELS as Record<string, string>)[val] || val;
  }
  if (key === 'customProductNote' && typeof val === 'string') {
    const cleaned = val
      .replace(/\[Dịch vụ khác:\s*([^\]]+)\]/gi, '$1')
      .replace(/\s*·\s*/g, ' · ')
      .trim();
    return cleaned ? cleaned.slice(0, 160) : 'Trống';
  }
  return String(val).slice(0, 120);
}

function buildLeadActivityChanges(
  act: {
    oldStatus: string | null;
    newStatus: string | null;
    oldValueJson: string | null;
    newValueJson: string | null;
  },
  isAnonymized: boolean,
): LeadActivityChangeDto[] {
  const changes: LeadActivityChangeDto[] = [];
  if (act.oldStatus && act.newStatus && act.oldStatus !== act.newStatus) {
    changes.push({
      fieldKey: 'pipelineStatus',
      fieldLabel: 'Trạng thái',
      from: formatLeadChangeValue('pipelineStatus', act.oldStatus, isAnonymized),
      to: formatLeadChangeValue('pipelineStatus', act.newStatus, isAnonymized),
    });
  }
  const oldObj = safeParseActivityJson(act.oldValueJson);
  const newObj = safeParseActivityJson(act.newValueJson);
  if (oldObj || newObj) {
    const keys = new Set<string>([
      ...Object.keys(oldObj || {}),
      ...Object.keys(newObj || {}),
    ]);
    for (const key of keys) {
      if (key === 'archivedAttachment' || key === 'version' || key === 'updatedAt') continue;
      if (!LEAD_FIELD_LABELS[key]) continue;
      const fromStr = formatLeadChangeValue(key, oldObj?.[key], isAnonymized);
      const toStr = formatLeadChangeValue(key, newObj?.[key], isAnonymized);
      if (fromStr === toStr) continue;
      changes.push({
        fieldKey: key,
        fieldLabel: LEAD_FIELD_LABELS[key],
        from: fromStr,
        to: toStr,
      });
    }
  }
  return changes;
}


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

export const MONETARY_NOTE_FORBIDDEN_MSG =
  'Không nhập số tiền, đơn giá hay giá trị báo giá vào ghi chú hệ thống. Chỉ ghi thông tin kỹ thuật và tiến độ.';

const MANUAL_LEAD_DEDUP_WINDOW_MS = 10_000;
const MANUAL_LEAD_IDEM_KEY_WINDOW_MS = 60_000;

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

export async function createManualLead(
  actor: SessionUserDto,
  input: CreateManualLeadDto,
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
    const pendingPromise = createManualLeadInternal(actor, input, normalizedPhone, isUnstandardized);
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

  return createManualLeadInternal(actor, input, normalizedPhone, isUnstandardized);
}

async function createManualLeadInternal(
  actor: SessionUserDto,
  input: CreateManualLeadDto,
  normalizedPhone: string,
  isUnstandardized: boolean,
) {
  const dupCheck = await inspectDuplicateAndPriceCheck({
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

  if (input.reassignToSalesId && input.reassignToSalesId !== actor.id) {
    const transferTitle = `Nhận bàn giao Lead ${ingested.lead.leadCode}`;
    const transferSummary = `${actor.fullName} vừa tạo và chuyển giao Lead ${input.companyName || normalizedPhone} cho bạn (${input.reassignReason || 'Chuyển ngay khi tạo mới'}).`;
    await prisma.notification
      .create({
        data: {
          userId: input.reassignToSalesId,
          title: transferTitle,
          summary: transferSummary,
          category: 'Lead',
          actionLabel: 'Mở hồ sơ Lead',
          actionUrl: `/leads?leadId=${ingested.lead.id}`,
          requiredPermission: 'LEAD_VIEW_OWN',
        },
      })
      .catch(() => null);
    void dispatchExternalNotification({
      userIds: [input.reassignToSalesId],
      title: transferTitle,
      summary: transferSummary,
      category: 'Lead',
      actionUrl: `/leads?leadId=${ingested.lead.id}`,
      eventType: 'lead_transfer',
    });
    bumpDomainRevisions(['leads', 'reports', 'tracking', 'ads', 'notifications'], 'lead_created_and_reassigned');
  } else {
    // Nếu nhân sự MKT / Ads / Admin tự tạo Lead (chưa chuyển riêng cho NVKD khác), vẫn thông báo Trưởng phòng Sales & Admin nắm thông tin
    if (!['SALES', 'SALES_LEAD'].includes(actor.roleCode)) {
      const managers = await prisma.user.findMany({
        where: { isActive: true, role: { roleCode: { in: ['SALES_LEAD', 'ADMIN'] } }, id: { not: actor.id } },
        select: { id: true },
        take: 5,
      });
      const mgrIds = managers.map((m) => m.id);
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

  const oldProductsText =
    existing.leadProducts
      .map((lp) => lp.product?.productName)
      .filter((name): name is string => Boolean(name && name.trim()))
      .join(', ') || null;
  const oldCustomProductNote =
    existing.leadProducts
      .map((lp) => lp.customProductName || lp.requestedDimension)
      .find((note): note is string => Boolean(note && note.trim())) || null;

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

export async function updateLeadInformation(
  actor: SessionUserDto,
  leadId: number,
  input: UpdateLeadDetailsDto,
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

  const dupCheck = await inspectDuplicateAndPriceCheck({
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

export {
  reassignLeadSales,
  markLeadSpam,
  createPrivateQuoteVersion,
  bulkReassignLeads,
  bulkTransitionLeadsPipeline,
} from './lead-bulk-and-mutations.service';
