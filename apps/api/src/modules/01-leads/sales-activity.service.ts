import { prisma } from '@toantrung/database';
import { hasUserPermission, type SessionUserDto } from '@toantrung/contracts';
import { resolveDatePresetRange } from '../../core/reporting-dates';
import { shouldAnonymizeLeadForRole } from './lead-catalog-and-helpers';
import {
  ACTION_GROUP_TYPES,
  ACTION_LABELS,
  ACTION_TYPE_TO_GROUP,
  PRODUCT_GROUP_LABELS,
  SALES_METRIC_DEFINITIONS,
  STATUS_LABELS,
  buildScopePiiTokens,
  extractActivityChanges,
  formatAnonymizedCustomerLabel,
  formatCleanActorName,
  formatCleanLeadProductLabel,
  getVnTimeFromDate,
  getVnYmdFromDate,
  maskPiiText,
  normalizeProductGroup,
  type SalesActionGroupKey,
} from './sales-activity-analytics';

export { ACTION_GROUP_TYPES, type SalesActionGroupKey };

export class ForbiddenSalesAccessError extends Error {
  constructor(message = 'Vai trò hiện tại không được phép truy cập phân hệ Kinh doanh (/sales).') {
    super(message);
    this.name = 'ForbiddenSalesAccessError';
  }
}

export async function getSalesActivityDashboard(user: SessionUserDto, url: URL) {
  if (user.roleCode === 'DESIGNER') {
    throw new ForbiddenSalesAccessError(
      'Tài khoản Thiết kế không được phân quyền truy cập phân hệ Kinh doanh (/sales).',
    );
  }

  const presetRaw = (url.searchParams.get('preset') || '30D').trim().toUpperCase();
  const fromParam = url.searchParams.get('from') || url.searchParams.get('dateFrom') || undefined;
  const toParam = url.searchParams.get('to') || url.searchParams.get('dateTo') || undefined;
  const statusFilter = (url.searchParams.get('status') || 'all').trim();
  const actionTypeFilter = (url.searchParams.get('actionType') || 'all').trim();
  const actionGroupRaw = (url.searchParams.get('actionGroup') || 'all').trim() as SalesActionGroupKey;
  const actionGroup: SalesActionGroupKey =
    actionGroupRaw === 'handover' ||
    actionGroupRaw === 'pipeline' ||
    actionGroupRaw === 'interaction' ||
    actionGroupRaw === 'risk'
      ? actionGroupRaw
      : 'all';
  const searchQuery = (url.searchParams.get('search') || '').trim().toLowerCase();

  const dailyDateRaw = (url.searchParams.get('dailyDate') || '').trim();
  const dailyDate = /^\d{4}-\d{2}-\d{2}$/.test(dailyDateRaw)
    ? dailyDateRaw
    : getVnYmdFromDate(new Date());
  const dayStartUtc = new Date(`${dailyDate}T00:00:00+07:00`);
  const dayEndUtc = new Date(`${dailyDate}T23:59:59.999+07:00`);

  const restrictToSelf = !hasUserPermission(user, 'LEAD_VIEW_ALL');
  const isAnonymized = shouldAnonymizeLeadForRole(user.roleCode);
  const canDispatch = ['ADMIN', 'BOD', 'SALES_LEAD'].includes(user.roleCode);

  const salesIdParam = url.searchParams.get('salesId');
  let requestedSalesId: number | null = null;
  if (salesIdParam && salesIdParam !== 'all') {
    const parsed = Number(salesIdParam);
    if (Number.isInteger(parsed) && parsed > 0) {
      requestedSalesId = parsed;
    }
  }
  const effectiveSalesId = restrictToSelf ? user.id : requestedSalesId;

  const isAllTime = presetRaw === 'ALL' || presetRaw === 'ALL_TIME';
  const range = isAllTime ? null : resolveDatePresetRange(presetRaw, fromParam, toParam);
  const createdAtFilter = range
    ? { gte: range.startDateTime, lte: range.endDateTime }
    : undefined;

  const usersRaw = await prisma.user.findMany({
    where: {
      isActive: true,
      deletedAt: null,
      ...(restrictToSelf
        ? { id: user.id }
        : {
            OR: [
              { role: { roleCode: { in: ['SALES', 'SALES_LEAD'] } } },
              { assignedLeads: { some: { isSpam: false } } },
            ],
          }),
    },
    orderBy: [{ fullName: 'asc' }],
    select: {
      id: true,
      fullName: true,
      avatarUrl: true,
      isOnline: true,
      isReceivingLeads: true,
      specialtyGroup: true,
      role: { select: { roleCode: true } },
    },
  });

  const salesList = usersRaw.map((u) => ({
    id: u.id,
    fullName: u.fullName,
    avatarUrl: u.avatarUrl,
    roleCode: u.role.roleCode,
    isOnline: u.isOnline,
    isReceivingLeads: u.isReceivingLeads,
    specialtyGroup: u.specialtyGroup,
  }));
  const salesNameById = new Map<number, string>(salesList.map((u) => [u.id, u.fullName]));

  const teamLeadsWhere = {
    isSpam: false,
    ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
    ...(restrictToSelf ? { assignedSalesId: user.id } : {}),
  };

  const nowMs = Date.now();
  const oneDayMs = 24 * 60 * 60 * 1000;
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  const allowedActionTypes =
    actionGroup !== 'all'
      ? ACTION_GROUP_TYPES[actionGroup]
      : actionTypeFilter !== 'all'
        ? [actionTypeFilter]
        : null;

  const [
    teamLeadsRaw,
    activitiesRaw,
    openLeadsPointInTimeRaw,
    periodSalesEventsRaw,
    latestSalesActivitiesRaw,
    dailyActivitiesRaw,
    teamAllOpenLeadsRaw,
    activeAlertsRaw,
  ] = await Promise.all([
    prisma.lead.findMany({
      where: teamLeadsWhere,
      orderBy: [{ updatedAt: 'desc' }],
      take: 1000,
      select: {
        id: true,
        leadCode: true,
        version: true,
        companyName: true,
        contactName: true,
        projectName: true,
        phone: true,
        email: true,
        installationAddress: true,
        sourceWebsite: true,
        contactChannel: true,
        pipelineStatus: true,
        lostReason: true,
        reopenCount: true,
        areaType: true,
        district: true,
        province: true,
        firstQuoteSentAt: true,
        quoteRespondedAt: true,
        needsManagerAttention: true,
        autoReassignCount: true,
        isSuspectedPriceCheck: true,
        assignedSalesId: true,
        receivedAt: true,
        createdAt: true,
        updatedAt: true,
        statusChangedAt: true,
        assignedSales: { select: { id: true, fullName: true } },
        _count: { select: { activities: true } },
        leadProducts: {
          take: 3,
          select: {
            customProductName: true,
            product: { select: { categoryGroup: true, productName: true } },
          },
        },
        activities: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            actionType: true,
            note: true,
            createdAt: true,
          },
        },
      },
    }),
    prisma.leadActivity.findMany({
      where: {
        ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
        lead: { isSpam: false },
        ...(effectiveSalesId
          ? {
              OR: [
                { actionById: effectiveSalesId },
                { fromSalesId: effectiveSalesId },
                { toSalesId: effectiveSalesId },
                { lead: { assignedSalesId: effectiveSalesId } },
              ],
            }
          : {}),
        ...(allowedActionTypes ? { actionType: { in: allowedActionTypes } } : {}),
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 250,
      include: {
        actionBy: { select: { id: true, fullName: true } },
        fromSales: { select: { id: true, fullName: true } },
        toSales: { select: { id: true, fullName: true } },
        lead: {
          select: {
            id: true,
            leadCode: true,
            companyName: true,
            contactName: true,
            projectName: true,
            phone: true,
            email: true,
            installationAddress: true,
            sourceWebsite: true,
            pipelineStatus: true,
            assignedSalesId: true,
          },
        },
      },
    }),
    prisma.lead.findMany({
      where: {
        isSpam: false,
        pipelineStatus: { in: ['new_lead', 'quoting', 'quote_sent'] },
        ...(effectiveSalesId ? { assignedSalesId: effectiveSalesId } : {}),
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 1000,
      select: {
        id: true,
        leadCode: true,
        version: true,
        companyName: true,
        contactName: true,
        projectName: true,
        phone: true,
        email: true,
        installationAddress: true,
        contactChannel: true,
        sourceWebsite: true,
        pipelineStatus: true,
        assignedSalesId: true,
        receivedAt: true,
        receivedByUserId: true,
        firstQuoteSentAt: true,
        quoteRespondedAt: true,
        needsManagerAttention: true,
        autoReassignCount: true,
        statusChangedAt: true,
        contactedAt: true,
        createdAt: true,
        updatedAt: true,
        assignedSales: { select: { id: true, fullName: true } },
        leadProducts: {
          take: 2,
          select: {
            product: { select: { categoryGroup: true } },
          },
        },
        activities: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            actionType: true,
            note: true,
            createdAt: true,
          },
        },
      },
    }),
    prisma.leadActivity.findMany({
      where: {
        ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
        lead: { isSpam: false },
        actionType: {
          in: ['create_lead', 'confirm_receive', 'reassign_sales', 'auto_reassign', 'quote_version', 'status_change'],
        },
        ...(effectiveSalesId
          ? {
              OR: [
                { actionById: effectiveSalesId },
                { toSalesId: effectiveSalesId },
                { lead: { assignedSalesId: effectiveSalesId } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        leadId: true,
        actionType: true,
        actionById: true,
        toSalesId: true,
        newStatus: true,
        createdAt: true,
        lead: {
          select: {
            assignedSalesId: true,
            receivedAt: true,
            receivedByUserId: true,
            firstQuoteSentAt: true,
          },
        },
      },
      take: 3000,
    }),
    prisma.leadActivity.findMany({
      where: {
        lead: { isSpam: false },
        actionById: effectiveSalesId ? effectiveSalesId : { in: salesList.map((s) => s.id) },
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 500,
      select: {
        id: true,
        leadId: true,
        actionById: true,
        actionType: true,
        note: true,
        createdAt: true,
        lead: {
          select: {
            leadCode: true,
            companyName: true,
            contactName: true,
            projectName: true,
            phone: true,
            email: true,
            installationAddress: true,
          },
        },
      },
    }),
    // Daily Work Log: hoạt động nghiệp vụ thực tế theo đúng ngày (Asia/Ho_Chi_Minh)
    prisma.leadActivity.findMany({
      where: {
        createdAt: { gte: dayStartUtc, lte: dayEndUtc },
        lead: { isSpam: false },
        actionById: effectiveSalesId ? effectiveSalesId : { not: null },
        actorType: 'user',
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 400,
      include: {
        actionBy: { select: { id: true, fullName: true } },
        fromSales: { select: { id: true, fullName: true } },
        toSales: { select: { id: true, fullName: true } },
        lead: {
          select: {
            id: true,
            leadCode: true,
            companyName: true,
            contactName: true,
            projectName: true,
            phone: true,
            email: true,
            installationAddress: true,
            sourceWebsite: true,
            pipelineStatus: true,
          },
        },
      },
    }),
    // Toàn bộ Lead đang mở trên hệ thống (không lọc theo effectiveSalesId) phục vụ Bàn Điều phối Tải việc (Khối 2)
    restrictToSelf
      ? Promise.resolve([])
      : prisma.lead.findMany({
          where: {
            isSpam: false,
            pipelineStatus: { in: ['new_lead', 'quoting', 'quote_sent'] },
          },
          orderBy: [{ createdAt: 'asc' }],
          take: 2000,
          select: {
            id: true,
            leadCode: true,
            version: true,
            companyName: true,
            contactName: true,
            projectName: true,
            phone: true,
            email: true,
            installationAddress: true,
            assignedSalesId: true,
            receivedAt: true,
            contactedAt: true,
            createdAt: true,
            updatedAt: true,
            statusChangedAt: true,
            needsManagerAttention: true,
            autoReassignCount: true,
            assignedSales: { select: { id: true, fullName: true } },
            leadProducts: {
              take: 1,
              select: { product: { select: { categoryGroup: true } } },
            },
            activities: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: { createdAt: true },
            },
          },
        }),
    // Radar Dò giá active (Khối 4)
    restrictToSelf
      ? Promise.resolve([])
      : prisma.priceCheckAlert.findMany({
          where: {
            status: 'active',
            lead: {
              isSpam: false,
              ...(effectiveSalesId ? { assignedSalesId: effectiveSalesId } : {}),
            },
          },
          orderBy: [{ createdAt: 'desc' }],
          take: 50,
          select: {
            id: true,
            leadId: true,
            reason: true,
            chatScreenshotUrl: true,
            createdAt: true,
            createdBy: { select: { id: true, fullName: true } },
            lead: {
              select: {
                leadCode: true,
                companyName: true,
                contactName: true,
                projectName: true,
                phone: true,
                email: true,
                installationAddress: true,
              },
            },
          },
        }),
  ]);

  const [receivedInPeriodLeads, quoteSentInPeriodLeads] = await Promise.all([
    prisma.lead.findMany({
      where: {
        isSpam: false,
        receivedAt: createdAtFilter ?? { not: null },
        ...(effectiveSalesId ? { assignedSalesId: effectiveSalesId } : {}),
      },
      select: { id: true, assignedSalesId: true, receivedByUserId: true },
      take: 1000,
    }),
    prisma.lead.findMany({
      where: {
        isSpam: false,
        firstQuoteSentAt: createdAtFilter ?? { not: null },
        ...(effectiveSalesId ? { assignedSalesId: effectiveSalesId } : {}),
      },
      select: { id: true, assignedSalesId: true },
      take: 1000,
    }),
  ]);

  // Shared PII dictionary when anonymized so cross-lead mentions in notes never leak customer details
  const scopePiiTokens = isAnonymized
    ? buildScopePiiTokens([
        ...teamLeadsRaw,
        ...openLeadsPointInTimeRaw,
        ...teamAllOpenLeadsRaw,
        ...activitiesRaw.map((a) => a.lead),
        ...dailyActivitiesRaw.map((a) => a.lead),
        ...activeAlertsRaw.map((a) => a.lead),
      ])
    : [];

  // 1. Bar chart & KPIs across Sales
  const bySalesMap = new Map<
    number | 'unassigned',
    {
      salesUserId: number | null;
      salesFullName: string;
      newLead: number;
      quoting: number;
      quoteSent: number;
      won: number;
      lost: number;
      total: number;
    }
  >();

  for (const s of salesList) {
    bySalesMap.set(s.id, {
      salesUserId: s.id,
      salesFullName: s.fullName,
      newLead: 0,
      quoting: 0,
      quoteSent: 0,
      won: 0,
      lost: 0,
      total: 0,
    });
  }

  for (const l of teamLeadsRaw) {
    const key = l.assignedSalesId ?? 'unassigned';
    let bucket = bySalesMap.get(key);
    if (!bucket) {
      bucket = {
        salesUserId: l.assignedSalesId,
        salesFullName: l.assignedSales?.fullName || 'Chưa phân bổ',
        newLead: 0,
        quoting: 0,
        quoteSent: 0,
        won: 0,
        lost: 0,
        total: 0,
      };
      bySalesMap.set(key, bucket);
    }
    if (l.pipelineStatus === 'new_lead') bucket.newLead += 1;
    else if (l.pipelineStatus === 'quoting') bucket.quoting += 1;
    else if (l.pipelineStatus === 'quote_sent') bucket.quoteSent += 1;
    else if (l.pipelineStatus === 'won') bucket.won += 1;
    else if (l.pipelineStatus === 'lost') bucket.lost += 1;
    bucket.total += 1;
  }

  const bySalesChart = Array.from(bySalesMap.values())
    .filter((row) => row.total > 0 || row.salesUserId !== null)
    .sort((a, b) => b.total - a.total);

  const scopedLeadsAllStatuses = effectiveSalesId
    ? teamLeadsRaw.filter((l) => l.assignedSalesId === effectiveSalesId)
    : teamLeadsRaw;

  const statusCounts: Record<string, number> = {
    new_lead: 0,
    quoting: 0,
    quote_sent: 0,
    won: 0,
    lost: 0,
  };
  const productCounts: Record<string, number> = {
    led_screen: 0,
    electronic_board: 0,
    other: 0,
  };
  let pendingReceive = 0;

  for (const l of scopedLeadsAllStatuses) {
    if (statusCounts[l.pipelineStatus] !== undefined) {
      statusCounts[l.pipelineStatus] += 1;
    }
    if (
      !l.receivedAt &&
      (l.pipelineStatus === 'new_lead' ||
        l.pipelineStatus === 'quoting' ||
        l.pipelineStatus === 'quote_sent')
    ) {
      pendingReceive += 1;
    }
    const normalizedGroup = normalizeProductGroup(l.leadProducts[0]?.product?.categoryGroup);
    productCounts[normalizedGroup] += 1;
  }

  const totalLeads = scopedLeadsAllStatuses.length;
  const quotingCount = statusCounts.quoting + statusCounts.quote_sent;
  const wonCount = statusCounts.won;
  const lostCount = statusCounts.lost;
  const winRatePct = totalLeads > 0 ? Math.round((wonCount / totalLeads) * 1000) / 10 : 0;

  const byStatusDonut = [
    { key: 'new_lead', label: STATUS_LABELS.new_lead, count: statusCounts.new_lead, color: '#0EA5E9' },
    { key: 'quoting', label: STATUS_LABELS.quoting, count: statusCounts.quoting, color: '#F59E0B' },
    { key: 'quote_sent', label: STATUS_LABELS.quote_sent, count: statusCounts.quote_sent, color: '#6366F1' },
    { key: 'won', label: STATUS_LABELS.won, count: statusCounts.won, color: '#10B981' },
    { key: 'lost', label: STATUS_LABELS.lost, count: statusCounts.lost, color: '#EF4444' },
  ];

  const byProductGroup = [
    { key: 'led_screen', label: PRODUCT_GROUP_LABELS.led_screen, count: productCounts.led_screen },
    { key: 'electronic_board', label: PRODUCT_GROUP_LABELS.electronic_board, count: productCounts.electronic_board },
    { key: 'other', label: PRODUCT_GROUP_LABELS.other, count: productCounts.other },
  ];

  const leads = scopedLeadsAllStatuses
    .filter((l) => (statusFilter === 'all' ? true : l.pipelineStatus === statusFilter))
    .filter((l) => {
      if (!searchQuery) return true;
      const haystack = [
        l.leadCode,
        isAnonymized ? '' : l.companyName,
        isAnonymized ? '' : l.contactName,
        isAnonymized ? '' : l.projectName,
        l.sourceWebsite,
        l.assignedSales?.fullName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(searchQuery);
    })
    .map((l) => {
      const customerLabel = formatAnonymizedCustomerLabel(isAnonymized, l);
      const latestAct = l.activities[0] || null;
      const isHcmArea = l.areaType === 'tphcm' || l.areaType === 'hcm';
      const areaLabel =
        l.district && isHcmArea
          ? `${l.district}, TP.HCM`
          : l.district && l.province
            ? `${l.district}, ${l.province}`
            : l.province
              ? l.province
              : isHcmArea
                ? 'TP.HCM'
                : null;
      return {
        id: l.id,
        leadCode: l.leadCode,
        version: l.version,
        customerLabel,
        phone: isAnonymized ? null : l.phone || null,
        areaLabel,
        projectName: maskPiiText(l.projectName, l, isAnonymized, scopePiiTokens),
        sourceWebsite: l.sourceWebsite,
        contactChannel: l.contactChannel,
        pipelineStatus: l.pipelineStatus,
        pipelineStatusLabel: STATUS_LABELS[l.pipelineStatus] || l.pipelineStatus,
        lostReason: l.lostReason || null,
        reopenCount: l.reopenCount,
        firstQuoteSentAt: l.firstQuoteSentAt ? l.firstQuoteSentAt.toISOString() : null,
        quoteRespondedAt: l.quoteRespondedAt ? l.quoteRespondedAt.toISOString() : null,
        needsManagerAttention: Boolean(l.needsManagerAttention),
        autoReassignCount: l.autoReassignCount ?? 0,
        isSuspectedPriceCheck: Boolean(l.isSuspectedPriceCheck),
        activityCount: l._count?.activities ?? 0,
        assignedSalesId: l.assignedSalesId,
        assignedSalesName: l.assignedSales?.fullName || 'Chưa phân bổ',
        productLabel: formatCleanLeadProductLabel(l.leadProducts),
        productGroup: normalizeProductGroup(l.leadProducts[0]?.product?.categoryGroup),
        receivedAt: l.receivedAt ? l.receivedAt.toISOString() : null,
        createdAt: l.createdAt.toISOString(),
        updatedAt: l.updatedAt.toISOString(),
        lastActivityType: latestAct?.actionType || null,
        lastActivityLabel: latestAct ? ACTION_LABELS[latestAct.actionType] || latestAct.actionType : null,
        lastActivityNote: maskPiiText(latestAct?.note, l, isAnonymized, scopePiiTokens),
        lastActivityAt: latestAct ? latestAct.createdAt.toISOString() : null,
      };
    });

  const activities = activitiesRaw
    .map((act) => {
      const customerLabel = formatAnonymizedCustomerLabel(isAnonymized, act.lead);
      const actorName = formatCleanActorName(act.actionBy?.fullName, act.actorRef);
      const actionLabel = ACTION_LABELS[act.actionType] || act.actionType;
      const changes = extractActivityChanges(act, salesNameById, isAnonymized, scopePiiTokens);
      return {
        id: act.id,
        leadId: act.leadId,
        leadCode: act.lead.leadCode,
        customerLabel,
        sourceWebsite: act.lead.sourceWebsite,
        pipelineStatus: act.lead.pipelineStatus,
        actionType: act.actionType,
        actionGroup: ACTION_TYPE_TO_GROUP[act.actionType] || 'interaction',
        actionLabel,
        actorName,
        fromSalesName: act.fromSales?.fullName || null,
        toSalesName: act.toSales?.fullName || null,
        transferReason: maskPiiText(act.transferReason, act.lead, isAnonymized, scopePiiTokens),
        note: maskPiiText(act.note, act.lead, isAnonymized, scopePiiTokens),
        changes,
        createdAt: act.createdAt.toISOString(),
      };
    })
    .filter((act) => {
      if (!searchQuery) return true;
      const haystack = [
        act.leadCode,
        act.customerLabel,
        act.actorName,
        act.actionLabel,
        act.note,
        act.transferReason,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(searchQuery);
    });

  // 2. Khối 1 Action Queue (point-in-time)
  type OpenActionItem = {
    leadId: number;
    leadCode: string;
    version: number;
    customerLabel: string;
    projectName: string | null;
    sourceWebsite: string | null;
    contactChannel: string;
    productGroup: 'led_screen' | 'electronic_board' | 'other';
    pipelineStatus: string;
    pipelineStatusLabel: string;
    assignedSalesId: number | null;
    assignedSalesName: string;
    reasonLabel: string;
    waitingHours: number;
    createdAt: string;
    lastActivityLabel: string | null;
    lastActivityAt: string | null;
    isPendingReceive: boolean;
    isOverdueFollowUp: boolean;
    isQuoteOverdue7d: boolean;
  };

  const pendingReceiveItems: OpenActionItem[] = [];
  const overdueFollowUpItems: OpenActionItem[] = [];
  const quoteOverdue7dItems: OpenActionItem[] = [];
  const openItemsBySalesId = new Map<number, OpenActionItem[]>();

  for (const l of openLeadsPointInTimeRaw) {
    const customerLabel = formatAnonymizedCustomerLabel(isAnonymized, l);
    const latestAct = l.activities[0] || null;
    const isPendingReceive = !l.receivedAt;
    const contactAnchorMs = (l.contactedAt || l.createdAt).getTime();
    const staleAnchorMs = Math.max(
      l.statusChangedAt?.getTime() || 0,
      l.receivedAt?.getTime() || 0,
      latestAct?.createdAt?.getTime() || 0,
      l.createdAt.getTime(),
    );
    const isUnreceivedOver24h = isPendingReceive && nowMs - contactAnchorMs >= oneDayMs;
    const isStaleOpen7d = !isPendingReceive && nowMs - staleAnchorMs >= sevenDaysMs;
    const isQuoteOverdue7d =
      l.pipelineStatus === 'quote_sent' &&
      !l.quoteRespondedAt &&
      l.firstQuoteSentAt !== null &&
      nowMs - l.firstQuoteSentAt.getTime() >= sevenDaysMs;
    const isOverdueFollowUp = isUnreceivedOver24h || isStaleOpen7d;

    const reasonParts: string[] = [];
    if (isPendingReceive) {
      const hrs = Math.max(1, Math.floor((nowMs - contactAnchorMs) / (60 * 60 * 1000)));
      reasonParts.push(`Chờ tiếp nhận (${hrs}h)`);
    }
    if (isQuoteOverdue7d && l.firstQuoteSentAt) {
      const days = Math.max(7, Math.floor((nowMs - l.firstQuoteSentAt.getTime()) / oneDayMs));
      reasonParts.push(`Báo giá quá ${days} ngày chưa phản hồi`);
    } else if (isStaleOpen7d) {
      const days = Math.max(7, Math.floor((nowMs - staleAnchorMs) / oneDayMs));
      reasonParts.push(`Chưa có ghi chú mới ${days} ngày`);
    }

    const waitingHours = Math.max(0, Math.floor((nowMs - contactAnchorMs) / (60 * 60 * 1000)));
    const item: OpenActionItem = {
      leadId: l.id,
      leadCode: l.leadCode,
      version: l.version,
      customerLabel,
      projectName: maskPiiText(l.projectName, l, isAnonymized, scopePiiTokens),
      sourceWebsite: l.sourceWebsite,
      contactChannel: l.contactChannel,
      productGroup: normalizeProductGroup(l.leadProducts[0]?.product?.categoryGroup),
      pipelineStatus: l.pipelineStatus,
      pipelineStatusLabel: STATUS_LABELS[l.pipelineStatus] || l.pipelineStatus,
      assignedSalesId: l.assignedSalesId,
      assignedSalesName: l.assignedSales?.fullName || 'Chưa phân bổ',
      reasonLabel: reasonParts.join(' · ') || 'Đang theo dõi',
      waitingHours,
      createdAt: l.createdAt.toISOString(),
      lastActivityLabel: latestAct ? ACTION_LABELS[latestAct.actionType] || latestAct.actionType : null,
      lastActivityAt: latestAct ? latestAct.createdAt.toISOString() : null,
      isPendingReceive,
      isOverdueFollowUp,
      isQuoteOverdue7d,
    };

    if (isPendingReceive) pendingReceiveItems.push(item);
    if (isOverdueFollowUp) overdueFollowUpItems.push(item);
    if (isQuoteOverdue7d) quoteOverdue7dItems.push(item);

    if (l.assignedSalesId) {
      const arr = openItemsBySalesId.get(l.assignedSalesId) || [];
      arr.push(item);
      openItemsBySalesId.set(l.assignedSalesId, arr);
    }
  }

  // 3. Summary table per Sales
  const scopedSalesForSummary = effectiveSalesId
    ? salesList.filter((s) => s.id === effectiveSalesId)
    : salesList;

  const latestActivityBySalesId = new Map<
    number,
    {
      createdAt: string;
      actionType: string;
      actionLabel: string;
      leadCode: string;
      note: string | null;
    }
  >();
  const recentActivitiesBySalesId = new Map<
    number,
    Array<{
      id: number;
      leadId: number;
      leadCode: string;
      customerLabel: string;
      actionLabel: string;
      note: string | null;
      createdAt: string;
    }>
  >();

  for (const act of latestSalesActivitiesRaw) {
    const uid = act.actionById;
    if (!uid) continue;
    const actionLabel = ACTION_LABELS[act.actionType] || act.actionType;
    const safeNote = maskPiiText(act.note, act.lead, isAnonymized, scopePiiTokens);
    if (!latestActivityBySalesId.has(uid)) {
      latestActivityBySalesId.set(uid, {
        createdAt: act.createdAt.toISOString(),
        actionType: act.actionType,
        actionLabel,
        leadCode: act.lead.leadCode,
        note: safeNote,
      });
    }
    const list = recentActivitiesBySalesId.get(uid) || [];
    if (list.length < 8) {
      list.push({
        id: act.id,
        leadId: act.leadId,
        leadCode: act.lead.leadCode,
        customerLabel: formatAnonymizedCustomerLabel(isAnonymized, act.lead),
        actionLabel,
        note: safeNote,
        createdAt: act.createdAt.toISOString(),
      });
      recentActivitiesBySalesId.set(uid, list);
    }
  }

  const bySalesSummary = scopedSalesForSummary.map((s) => {
    const assignedIds = new Set<number>();
    for (const l of teamLeadsRaw) {
      if (l.assignedSalesId === s.id) assignedIds.add(l.id);
    }
    for (const ev of periodSalesEventsRaw) {
      if ((ev.actionType === 'reassign_sales' || ev.actionType === 'auto_reassign') && ev.toSalesId === s.id) {
        assignedIds.add(ev.leadId);
      }
    }

    const receivedIds = new Set<number>();
    for (const l of receivedInPeriodLeads) {
      if (l.receivedByUserId === s.id || (!l.receivedByUserId && l.assignedSalesId === s.id)) {
        receivedIds.add(l.id);
      }
    }
    for (const ev of periodSalesEventsRaw) {
      if (
        ev.actionType === 'confirm_receive' &&
        (ev.actionById === s.id || ev.lead.assignedSalesId === s.id)
      ) {
        receivedIds.add(ev.leadId);
      }
    }

    const quoteSentIds = new Set<number>();
    for (const l of quoteSentInPeriodLeads) {
      if (l.assignedSalesId === s.id) quoteSentIds.add(l.id);
    }
    for (const ev of periodSalesEventsRaw) {
      if (
        (ev.actionType === 'quote_version' ||
          (ev.actionType === 'status_change' && ev.newStatus === 'quote_sent')) &&
        (ev.actionById === s.id || ev.lead.assignedSalesId === s.id)
      ) {
        quoteSentIds.add(ev.leadId);
      }
    }

    const salesOpenItems = openItemsBySalesId.get(s.id) || [];
    const currentPendingReceiveCount = salesOpenItems.filter((i) => i.isPendingReceive).length;
    const currentQuoteOverdue7dCount = salesOpenItems.filter((i) => i.isQuoteOverdue7d).length;
    const currentOverdueCount = salesOpenItems.filter(
      (i) => i.isOverdueFollowUp || i.isQuoteOverdue7d,
    ).length;

    const latestAct = latestActivityBySalesId.get(s.id) || null;
    return {
      salesId: s.id,
      salesName: s.fullName,
      roleCode: s.roleCode,
      assignedInPeriod: assignedIds.size,
      receivedInPeriod: receivedIds.size,
      quotesSentInPeriod: quoteSentIds.size,
      currentOverdueCount,
      currentPendingReceiveCount,
      currentQuoteOverdue7dCount,
      openLeadCount: salesOpenItems.length,
      lastBusinessActivityAt: latestAct ? latestAct.createdAt : null,
      lastBusinessActivityLabel: latestAct ? `${latestAct.actionLabel} (${latestAct.leadCode})` : null,
      relatedLeads: salesOpenItems,
      recentActivities: recentActivitiesBySalesId.get(s.id) || [],
    };
  });

  // 4. Khối 2: Workload & Dispatch Radar (ẩn hoàn toàn với SALES thường)
  const workloadRadar: Array<{
    salesId: number;
    fullName: string;
    roleCode: string;
    isOnline: boolean;
    isReceivingLeads: boolean;
    specialtyGroup: string | null;
    openLeadCount: number;
    pendingReceiveCount: number;
    staleLeadCount: number;
    oldestPendingLeadId: number | null;
    loadLevel: 'light' | 'balanced' | 'heavy';
  }> = [];

  const managerAttentionLeads: Array<{
    leadId: number;
    leadCode: string;
    version: number;
    customerLabel: string;
    productGroup: 'led_screen' | 'electronic_board' | 'other';
    assignedSalesId: number | null;
    assignedSalesName: string;
    autoReassignCount: number;
    waitingHours: number;
  }> = [];

  if (!restrictToSelf) {
    const teamRadarStats = new Map<
      number,
      {
        openLeadCount: number;
        pendingReceiveCount: number;
        staleLeadCount: number;
        oldestPendingLeadId: number | null;
      }
    >();
    for (const s of salesList) {
      teamRadarStats.set(s.id, {
        openLeadCount: 0,
        pendingReceiveCount: 0,
        staleLeadCount: 0,
        oldestPendingLeadId: null,
      });
    }

    for (const l of teamAllOpenLeadsRaw) {
      const latestActAt = l.activities[0]?.createdAt?.getTime() || 0;
      const staleAnchorMs = Math.max(
        l.statusChangedAt?.getTime() || 0,
        l.receivedAt?.getTime() || 0,
        latestActAt,
        l.createdAt.getTime(),
      );
      const isPending = !l.receivedAt;
      const isStale = !isPending && nowMs - staleAnchorMs >= sevenDaysMs;

      if (l.assignedSalesId) {
        const entry = teamRadarStats.get(l.assignedSalesId);
        if (entry) {
          entry.openLeadCount += 1;
          if (isPending) {
            entry.pendingReceiveCount += 1;
            if (!entry.oldestPendingLeadId) {
              entry.oldestPendingLeadId = l.id;
            }
          }
          if (isStale) {
            entry.staleLeadCount += 1;
          }
        }
      }

      if (l.needsManagerAttention || l.autoReassignCount >= 2) {
        const anchorMs = (l.contactedAt || l.createdAt).getTime();
        managerAttentionLeads.push({
          leadId: l.id,
          leadCode: l.leadCode,
          version: l.version,
          customerLabel: formatAnonymizedCustomerLabel(isAnonymized, l),
          productGroup: normalizeProductGroup(l.leadProducts[0]?.product?.categoryGroup),
          assignedSalesId: l.assignedSalesId,
          assignedSalesName: l.assignedSales?.fullName || 'Chưa phân bổ',
          autoReassignCount: l.autoReassignCount,
          waitingHours: Math.max(0, Math.floor((nowMs - anchorMs) / (60 * 60 * 1000))),
        });
      }
    }

    for (const s of salesList) {
      if (s.roleCode !== 'SALES' && s.roleCode !== 'SALES_LEAD' && (teamRadarStats.get(s.id)?.openLeadCount ?? 0) === 0) {
        continue;
      }
      const stat = teamRadarStats.get(s.id) || {
        openLeadCount: 0,
        pendingReceiveCount: 0,
        staleLeadCount: 0,
        oldestPendingLeadId: null,
      };
      const loadLevel: 'light' | 'balanced' | 'heavy' =
        stat.openLeadCount <= 7 ? 'light' : stat.openLeadCount <= 15 ? 'balanced' : 'heavy';
      workloadRadar.push({
        salesId: s.id,
        fullName: s.fullName,
        roleCode: s.roleCode,
        isOnline: s.isOnline,
        isReceivingLeads: s.isReceivingLeads,
        specialtyGroup: s.specialtyGroup,
        openLeadCount: stat.openLeadCount,
        pendingReceiveCount: stat.pendingReceiveCount,
        staleLeadCount: stat.staleLeadCount,
        oldestPendingLeadId: stat.oldestPendingLeadId,
        loadLevel,
      });
    }
  }

  // 5. Khối 3: Daily Work Log (đúng ngày theo Asia/Ho_Chi_Minh + bảng hoạt động theo NVKD cho Giám đốc / Trưởng phòng)
  const dailyTimeline = dailyActivitiesRaw.map((act) => ({
    id: act.id,
    leadId: act.leadId,
    leadCode: act.lead.leadCode,
    customerLabel: formatAnonymizedCustomerLabel(isAnonymized, act.lead),
    sourceWebsite: act.lead.sourceWebsite,
    pipelineStatus: act.lead.pipelineStatus,
    newStatus: act.newStatus || null,
    actionType: act.actionType,
    actionGroup: ACTION_TYPE_TO_GROUP[act.actionType] || 'interaction',
    actionLabel: ACTION_LABELS[act.actionType] || act.actionType,
    actorId: act.actionById,
    actorName: formatCleanActorName(act.actionBy?.fullName, act.actorRef),
    fromSalesName: act.fromSales?.fullName || null,
    toSalesName: act.toSales?.fullName || null,
    transferReason: maskPiiText(act.transferReason, act.lead, isAnonymized, scopePiiTokens),
    note: maskPiiText(act.note, act.lead, isAnonymized, scopePiiTokens),
    changes: extractActivityChanges(act, salesNameById, isAnonymized, scopePiiTokens),
    createdAt: act.createdAt.toISOString(),
    timeVn: getVnTimeFromDate(act.createdAt),
  }));

  const dailySummary = {
    totalCount: dailyTimeline.length,
    receivedCount: 0,
    noteCount: 0,
    quoteCount: 0,
    statusChangeCount: 0,
    handoverCount: 0,
    otherCount: 0,
  };

  const dailyBreakdownMap = new Map<
    number,
    {
      salesId: number;
      salesName: string;
      roleCode: string;
      receivedCount: number;
      noteCount: number;
      quoteCount: number;
      statusChangeCount: number;
      handoverCount: number;
      totalActions: number;
      lastActionAt: string | null;
      lastActionLabel: string | null;
    }
  >();

  for (const s of scopedSalesForSummary) {
    dailyBreakdownMap.set(s.id, {
      salesId: s.id,
      salesName: s.fullName,
      roleCode: s.roleCode,
      receivedCount: 0,
      noteCount: 0,
      quoteCount: 0,
      statusChangeCount: 0,
      handoverCount: 0,
      totalActions: 0,
      lastActionAt: null,
      lastActionLabel: null,
    });
  }

  for (const item of dailyTimeline) {
    let bucket: 'receivedCount' | 'noteCount' | 'quoteCount' | 'statusChangeCount' | 'handoverCount' | 'otherCount' =
      'otherCount';
    if (item.actionType === 'confirm_receive') bucket = 'receivedCount';
    else if (item.actionType === 'add_note') bucket = 'noteCount';
    else if (
      item.actionType === 'quote_version' ||
      (item.actionType === 'status_change' && item.newStatus === 'quote_sent')
    ) {
      bucket = 'quoteCount';
    } else if (item.actionType === 'status_change' || item.actionType === 'reopen_lead') {
      bucket = 'statusChangeCount';
    } else if (item.actionType === 'reassign_sales' || item.actionType === 'auto_reassign') {
      bucket = 'handoverCount';
    }

    dailySummary[bucket] += 1;

    if (item.actorId) {
      let row = dailyBreakdownMap.get(item.actorId);
      if (!row && !restrictToSelf) {
        row = {
          salesId: item.actorId,
          salesName: item.actorName,
          roleCode: 'STAFF',
          receivedCount: 0,
          noteCount: 0,
          quoteCount: 0,
          statusChangeCount: 0,
          handoverCount: 0,
          totalActions: 0,
          lastActionAt: null,
          lastActionLabel: null,
        };
        dailyBreakdownMap.set(item.actorId, row);
      }
      if (row) {
        row.totalActions += 1;
        if (bucket !== 'otherCount') {
          row[bucket] += 1;
        }
        if (!row.lastActionAt) {
          row.lastActionAt = item.createdAt;
          row.lastActionLabel = `${item.actionLabel} (${item.leadCode})`;
        }
      }
    }
  }

  const teamDailyBreakdown = Array.from(dailyBreakdownMap.values()).sort(
    (a, b) => b.totalActions - a.totalActions || a.salesName.localeCompare(b.salesName),
  );

  // 6. Khối 4: Loss & Risk Intelligence
  const lostReasonMap = new Map<
    string,
    {
      reason: string;
      count: number;
      byProductGroup: { led_screen: number; electronic_board: number; other: number };
      leadIds: number[];
    }
  >();

  const lostLeads = scopedLeadsAllStatuses.filter((l) => l.pipelineStatus === 'lost');
  for (const l of lostLeads) {
    const reason = (l.lostReason || '').trim() || 'Chưa ghi nhận lý do';
    const pg = normalizeProductGroup(l.leadProducts[0]?.product?.categoryGroup);
    let entry = lostReasonMap.get(reason);
    if (!entry) {
      entry = {
        reason,
        count: 0,
        byProductGroup: { led_screen: 0, electronic_board: 0, other: 0 },
        leadIds: [],
      };
      lostReasonMap.set(reason, entry);
    }
    entry.count += 1;
    entry.byProductGroup[pg] += 1;
    entry.leadIds.push(l.id);
  }

  const totalLostForPct = lostLeads.length;
  const lostReasons = Array.from(lostReasonMap.values())
    .map((r) => ({
      ...r,
      pct: totalLostForPct > 0 ? Math.round((r.count / totalLostForPct) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const reopenedLeadRaw = scopedLeadsAllStatuses.filter((l) => l.reopenCount > 0);
  const latestReopenNoteByLeadId = new Map<number, string | null>();
  if (reopenedLeadRaw.length > 0) {
    const reopenActs = await prisma.leadActivity.findMany({
      where: {
        leadId: { in: reopenedLeadRaw.map((l) => l.id) },
        actionType: 'reopen_lead',
      },
      orderBy: [{ createdAt: 'desc' }],
      select: { leadId: true, note: true },
    });
    for (const act of reopenActs) {
      if (!latestReopenNoteByLeadId.has(act.leadId)) {
        latestReopenNoteByLeadId.set(act.leadId, act.note || null);
      }
    }
  }

  const reopenedLeads = reopenedLeadRaw.map((l) => ({
    leadId: l.id,
    leadCode: l.leadCode,
    customerLabel: formatAnonymizedCustomerLabel(isAnonymized, l),
    assignedSalesName: l.assignedSales?.fullName || 'Chưa phân bổ',
    pipelineStatusLabel: STATUS_LABELS[l.pipelineStatus] || l.pipelineStatus,
    reopenCount: l.reopenCount,
    lastReopenNote: maskPiiText(latestReopenNoteByLeadId.get(l.id), l, isAnonymized, scopePiiTokens),
  }));

  const activePriceCheckAlerts = activeAlertsRaw.map((a) => ({
    id: a.id,
    leadId: a.leadId,
    leadCode: a.lead.leadCode,
    customerLabel: formatAnonymizedCustomerLabel(isAnonymized, a.lead),
    reason: maskPiiText(a.reason, a.lead, isAnonymized, scopePiiTokens) || 'Cảnh báo dò giá',
    hasScreenshot: Boolean(a.chatScreenshotUrl),
    screenshotUrl:
      !isAnonymized && a.chatScreenshotUrl
        ? `/api/v1/leads/price-check-alerts?downloadAlertId=${a.id}`
        : null,
    createdByName: a.createdBy?.fullName || 'Nhân sự CRM',
    createdAt: a.createdAt.toISOString(),
  }));

  const metricDefinitions = SALES_METRIC_DEFINITIONS;

  return {
    generatedAt: new Date().toISOString(),
    scope: {
      preset: presetRaw,
      from: range ? range.startDateStr : null,
      to: range ? range.endDateStr : null,
      salesId: effectiveSalesId,
      dailyDate,
      actionGroup,
      restrictToSelf,
      isAnonymized,
      canDispatch,
    },
    salesList,
    kpis: {
      totalLeads,
      pendingReceive,
      quotingCount,
      wonCount,
      lostCount,
      winRatePct,
      activityCount: activities.length,
    },
    bySalesChart,
    byStatusDonut,
    byProductGroup,
    leads,
    activities,
    actionNeeded: {
      pendingReceive: {
        count: pendingReceiveItems.length,
        leadIds: pendingReceiveItems.map((i) => i.leadId),
        items: pendingReceiveItems,
      },
      overdueFollowUp: {
        count: overdueFollowUpItems.length,
        leadIds: overdueFollowUpItems.map((i) => i.leadId),
        items: overdueFollowUpItems,
      },
      quoteOverdue7d: {
        count: quoteOverdue7dItems.length,
        leadIds: quoteOverdue7dItems.map((i) => i.leadId),
        items: quoteOverdue7dItems,
      },
    },
    bySalesSummary,
    workloadRadar,
    managerAttentionLeads,
    dailyWorkLog: {
      date: dailyDate,
      summary: dailySummary,
      teamDailyBreakdown,
      timeline: dailyTimeline,
    },
    lossAndRisk: {
      lostReasons,
      activePriceCheckAlerts,
      reopenedLeads,
    },
    metricDefinitions,
  };
}
