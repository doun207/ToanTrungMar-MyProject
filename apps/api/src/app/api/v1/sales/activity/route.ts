import { prisma } from '@toantrung/database';
import { hasUserPermission } from '@toantrung/contracts';
import { jsonError, jsonSuccess } from '../../../../../core/http';
import { requirePermissionSession } from '../../../../../core/permissions';
import { resolveDatePresetRange } from '../../../../../core/reporting-dates';
import { shouldAnonymizeLeadForRole } from '../../../../../modules/01-leads/service';

export interface SalesActivityChangeItem {
  fieldKey: string;
  fieldLabel: string;
  from: string;
  to: string;
}

const STATUS_LABELS: Record<string, string> = {
  new_lead: 'Vừa nhận thông tin',
  quoting: 'Đang soạn báo giá',
  quote_sent: 'Đã gửi báo giá',
  won: 'Chốt thành công',
  lost: 'Thất bại',
};

const PRODUCT_GROUP_LABELS: Record<string, string> = {
  led_screen: 'Màn hình LED',
  electronic_board: 'Bảng điện tử',
  other: 'Sản phẩm khác',
};

const ACTION_LABELS: Record<string, string> = {
  create_lead: 'Tiếp nhận Lead mới',
  confirm_receive: 'Xác nhận tiếp nhận',
  update_info: 'Cập nhật hồ sơ',
  reassign_sales: 'Chuyển giao Sales',
  auto_reassign: 'Luân chuyển tự động',
  status_change: 'Chuyển trạng thái',
  reopen_lead: 'Mở lại hồ sơ',
  mark_spam: 'Đánh dấu Spam',
  restore_spam: 'Khôi phục Spam',
  price_check_alert: 'Cảnh báo dò giá',
  upload_attachment: 'Tải lên tài liệu',
  add_note: 'Ghi chú tương tác',
  tracking_update: 'Cập nhật Tracking',
  quote_version: 'Cập nhật báo giá',
  design_completed: 'Hoàn tất thiết kế AI',
};

const FIELD_LABELS: Record<string, string> = {
  pipelineStatus: 'Trạng thái',
  assignedSalesId: 'Sales phụ trách',
  assignedSalesName: 'Sales phụ trách',
  companyName: 'Tên công ty',
  contactName: 'Người liên hệ',
  phone: 'Số điện thoại',
  email: 'Email',
  projectName: 'Dự án',
  sourceWebsite: 'Website nguồn',
  contactChannel: 'Kênh liên hệ',
  lostReason: 'Lý do thất bại',
  areaType: 'Khu vực',
  province: 'Tỉnh / Thành',
  installationAddress: 'Địa chỉ lắp đặt',
  quoteValueVnd: 'Giá trị báo giá',
  dealValueVnd: 'Giá trị chốt',
  receivedAt: 'Thời điểm tiếp nhận',
  isSpam: 'Trạng thái Spam',
  spamStatus: 'Trạng thái Spam',
  customProductNote: 'Khách hàng yêu cầu',
  products: 'Sản phẩm quan tâm',
  productIds: 'Sản phẩm quan tâm',
  selfReportedSource: 'Nguồn khách hàng',
  hcmDistrict: 'Quận / Huyện',
};

function formatCleanLeadProductLabel(
  leadProducts: Array<{
    customProductName?: string | null;
    product?: { productName?: string | null } | null;
  }>,
): string {
  if (!leadProducts || leadProducts.length === 0) return 'Chưa chọn SP';
  const canonicalNames = Array.from(
    new Set(
      leadProducts
        .map((lp) => lp.product?.productName?.trim())
        .filter((n): n is string => Boolean(n && n !== 'Chưa phân loại')),
    ),
  );
  if (canonicalNames.length === 1) return canonicalNames[0];
  if (canonicalNames.length > 1) return `${canonicalNames[0]} (+${canonicalNames.length - 1})`;

  const fallbackRaw = (leadProducts[0]?.customProductName || '')
    .replace(/\[NHU CẦU KHÁCH:[^\]]*\]\s*/gi, '')
    .split('·')[0]
    ?.trim();
  return fallbackRaw || leadProducts[0]?.product?.productName || 'Chưa chọn SP';
}

const PII_FIELD_KEYS = new Set(['companyName', 'contactName', 'phone', 'email', 'installationAddress']);

function formatCleanActorName(fullName?: string | null, actorRef?: string | null): string {
  if (fullName && fullName.trim()) return fullName.trim();
  const ref = (actorRef || '').trim();
  if (!ref) return 'Hệ thống CRM';
  const lower = ref.toLowerCase();
  if (lower.startsWith('website_webhook:') || lower.startsWith('webhook:')) {
    const domain = ref
      .split(':')
      .slice(1)
      .join(':')
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .trim();
    return domain ? `Web ${domain}` : 'Biểu mẫu Website';
  }
  if (lower.startsWith('gmail_sync:')) return 'Đồng bộ Gmail';
  if (lower.startsWith('google_lead_form')) return 'Form Google Ads';
  if (lower.startsWith('user:')) return 'Nhân sự CRM';
  if (lower === 'system' || lower === 'cron') return 'Hệ thống CRM';
  if (ref.includes('@')) return 'Đồng bộ tự động';
  return ref;
}

function safeParseJsonObject(raw: string | null): Record<string, unknown> | null {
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

function formatFieldValue(
  key: string,
  val: unknown,
  salesNameById: Map<number, string>,
  isAnonymized: boolean,
): string {
  if (val === null || val === undefined || val === '') return '—';
  if (isAnonymized && PII_FIELD_KEYS.has(key)) return '***';
  if (key === 'pipelineStatus' && typeof val === 'string') {
    return STATUS_LABELS[val] || val;
  }
  if (key === 'assignedSalesId') {
    const id = typeof val === 'number' ? val : Number(val);
    if (Number.isFinite(id) && salesNameById.has(id)) {
      return salesNameById.get(id) || `Sales #${id}`;
    }
    return id > 0 ? `Sales #${id}` : 'Chưa phân bổ';
  }
  if (typeof val === 'boolean') return val ? 'Có' : 'Không';
  if (typeof val === 'number') return val.toLocaleString('vi-VN');
  return String(val).slice(0, 120);
}

function extractActivityChanges(
  act: {
    actionType: string;
    oldStatus: string | null;
    newStatus: string | null;
    oldValueJson: string | null;
    newValueJson: string | null;
    fromSales?: { fullName: string } | null;
    toSales?: { fullName: string } | null;
  },
  salesNameById: Map<number, string>,
  isAnonymized: boolean,
): SalesActivityChangeItem[] {
  const changes: SalesActivityChangeItem[] = [];

  if (act.oldStatus || act.newStatus) {
    changes.push({
      fieldKey: 'pipelineStatus',
      fieldLabel: 'Trạng thái',
      from: act.oldStatus ? STATUS_LABELS[act.oldStatus] || act.oldStatus : '—',
      to: act.newStatus ? STATUS_LABELS[act.newStatus] || act.newStatus : '—',
    });
  }

  if (
    (act.actionType === 'reassign_sales' || act.actionType === 'auto_reassign') &&
    (act.fromSales || act.toSales)
  ) {
    changes.push({
      fieldKey: 'assignedSalesId',
      fieldLabel: 'Sales phụ trách',
      from: act.fromSales?.fullName || 'Chưa phân bổ',
      to: act.toSales?.fullName || 'Chưa phân bổ',
    });
  }

  const oldObj = safeParseJsonObject(act.oldValueJson);
  const newObj = safeParseJsonObject(act.newValueJson);
  if (oldObj || newObj) {
    const keys = new Set<string>([
      ...Object.keys(oldObj || {}),
      ...Object.keys(newObj || {}),
    ]);
    for (const key of keys) {
      if (key === 'version' || key === 'updatedAt') continue;
      if (key === 'pipelineStatus' && changes.some((c) => c.fieldKey === 'pipelineStatus')) continue;
      if (key === 'assignedSalesId' && changes.some((c) => c.fieldKey === 'assignedSalesId')) continue;
      const fromStr = formatFieldValue(key, oldObj?.[key], salesNameById, isAnonymized);
      const toStr = formatFieldValue(key, newObj?.[key], salesNameById, isAnonymized);
      if (fromStr === toStr && fromStr === '—') continue;
      if (fromStr === toStr) continue;
      changes.push({
        fieldKey: key,
        fieldLabel: FIELD_LABELS[key] || key,
        from: fromStr,
        to: toStr,
      });
    }
  }

  return changes;
}

export async function GET(req: Request) {
  const auth = await requirePermissionSession(req, 'LEAD_VIEW_OWN', {
    requireCsrf: false,
  });
  if (!auth.ok) return auth.response;

  try {
    const url = new URL(req.url);
    const presetRaw = (url.searchParams.get('preset') || '30D').trim().toUpperCase();
    const fromParam = url.searchParams.get('from') || url.searchParams.get('dateFrom') || undefined;
    const toParam = url.searchParams.get('to') || url.searchParams.get('dateTo') || undefined;
    const statusFilter = (url.searchParams.get('status') || 'all').trim();
    const actionTypeFilter = (url.searchParams.get('actionType') || 'all').trim();
    const searchQuery = (url.searchParams.get('search') || '').trim().toLowerCase();

    const restrictToSelf = !hasUserPermission(auth.user, 'LEAD_VIEW_ALL');
    const isAnonymized = shouldAnonymizeLeadForRole(auth.user.roleCode);

    const salesIdParam = url.searchParams.get('salesId');
    let requestedSalesId: number | null = null;
    if (salesIdParam && salesIdParam !== 'all') {
      const parsed = Number(salesIdParam);
      if (Number.isInteger(parsed) && parsed > 0) {
        requestedSalesId = parsed;
      }
    }
    const effectiveSalesId = restrictToSelf ? auth.user.id : requestedSalesId;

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
          ? { id: auth.user.id }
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
        role: { select: { roleCode: true } },
      },
    });

    const salesList = usersRaw.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      avatarUrl: u.avatarUrl,
      roleCode: u.role.roleCode,
    }));
    const salesNameById = new Map<number, string>(salesList.map((u) => [u.id, u.fullName]));

    const teamLeadsWhere = {
      isSpam: false,
      ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
      ...(restrictToSelf ? { assignedSalesId: auth.user.id } : {}),
    };

    const nowMs = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    const [
      teamLeadsRaw,
      activitiesRaw,
      openLeadsPointInTimeRaw,
      periodSalesEventsRaw,
      latestSalesActivitiesRaw,
    ] = await Promise.all([
      prisma.lead.findMany({
        where: teamLeadsWhere,
        orderBy: [{ updatedAt: 'desc' }],
        take: 1000,
        select: {
          id: true,
          leadCode: true,
          companyName: true,
          contactName: true,
          projectName: true,
          phone: true,
          sourceWebsite: true,
          contactChannel: true,
          pipelineStatus: true,
          assignedSalesId: true,
          receivedAt: true,
          createdAt: true,
          updatedAt: true,
          statusChangedAt: true,
          assignedSales: { select: { id: true, fullName: true } },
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
          ...(actionTypeFilter !== 'all' ? { actionType: actionTypeFilter } : {}),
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
              sourceWebsite: true,
              pipelineStatus: true,
              assignedSalesId: true,
            },
          },
        },
      }),
      // Danh sách Lead đang mở tại thời điểm xem (không lọc theo ngày tạo) để tính "Cần xử lý" & "Đang quá hạn"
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
          companyName: true,
          contactName: true,
          projectName: true,
          contactChannel: true,
          sourceWebsite: true,
          pipelineStatus: true,
          assignedSalesId: true,
          receivedAt: true,
          receivedByUserId: true,
          firstQuoteSentAt: true,
          quoteRespondedAt: true,
          statusChangedAt: true,
          contactedAt: true,
          createdAt: true,
          updatedAt: true,
          assignedSales: { select: { id: true, fullName: true } },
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
      // Các sự kiện giao việc / tiếp nhận / báo giá trong kỳ được chọn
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
      // Hoạt động nghiệp vụ gần nhất do chính Sales thực hiện (tối đa 500 log gần đây)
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

    // Bar chart across Sales (team scope unless restricted)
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

    // Selected-scope leads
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
      const primaryGroup = l.leadProducts[0]?.product?.categoryGroup || 'other';
      const normalizedGroup =
        primaryGroup === 'led_screen' || primaryGroup === 'electronic_board'
          ? primaryGroup
          : 'other';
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
          l.projectName,
          l.sourceWebsite,
          l.assignedSales?.fullName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(searchQuery);
      })
      .map((l) => {
        const customerLabel = isAnonymized
          ? l.projectName || l.leadCode
          : l.companyName || l.contactName || l.projectName || l.leadCode;
        const latestAct = l.activities[0] || null;
        return {
          id: l.id,
          leadCode: l.leadCode,
          customerLabel,
          projectName: l.projectName,
          sourceWebsite: l.sourceWebsite,
          contactChannel: l.contactChannel,
          pipelineStatus: l.pipelineStatus,
          pipelineStatusLabel: STATUS_LABELS[l.pipelineStatus] || l.pipelineStatus,
          assignedSalesId: l.assignedSalesId,
          assignedSalesName: l.assignedSales?.fullName || 'Chưa phân bổ',
          productLabel: formatCleanLeadProductLabel(l.leadProducts),
          productGroup: l.leadProducts[0]?.product?.categoryGroup || 'other',
          receivedAt: l.receivedAt ? l.receivedAt.toISOString() : null,
          createdAt: l.createdAt.toISOString(),
          updatedAt: l.updatedAt.toISOString(),
          lastActivityType: latestAct?.actionType || null,
          lastActivityLabel: latestAct ? ACTION_LABELS[latestAct.actionType] || latestAct.actionType : null,
          lastActivityNote: latestAct?.note || null,
          lastActivityAt: latestAct ? latestAct.createdAt.toISOString() : null,
        };
      });

    const activities = activitiesRaw
      .map((act) => {
        const customerLabel = isAnonymized
          ? act.lead.projectName || act.lead.leadCode
          : act.lead.companyName || act.lead.contactName || act.lead.projectName || '';
        const actorName = formatCleanActorName(act.actionBy?.fullName, act.actorRef);
        const actionLabel = ACTION_LABELS[act.actionType] || act.actionType;
        const changes = extractActivityChanges(act, salesNameById, isAnonymized);
        return {
          id: act.id,
          leadId: act.leadId,
          leadCode: act.lead.leadCode,
          customerLabel,
          sourceWebsite: act.lead.sourceWebsite,
          pipelineStatus: act.lead.pipelineStatus,
          actionType: act.actionType,
          actionLabel,
          actorName,
          fromSalesName: act.fromSales?.fullName || null,
          toSalesName: act.toSales?.fullName || null,
          transferReason: act.transferReason || null,
          note: act.note || null,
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

    // Khối "Cần xử lý" tại thời điểm xem (point-in-time) & Bảng "Theo nhân viên" cho Giám đốc (Task 5)
    type OpenActionItem = {
      leadId: number;
      leadCode: string;
      customerLabel: string;
      projectName: string | null;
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
      const customerLabel = isAnonymized
        ? l.projectName || l.leadCode
        : l.companyName || l.contactName || l.projectName || l.leadCode;
      const isPendingReceive = !l.receivedAt;
      const contactAnchorMs = (l.contactedAt || l.createdAt).getTime();
      const statusAnchorMs = (l.statusChangedAt || l.updatedAt).getTime();
      const isUnreceivedOver24h = isPendingReceive && nowMs - contactAnchorMs >= oneDayMs;
      const isStaleOpen7d = !isPendingReceive && nowMs - statusAnchorMs >= sevenDaysMs;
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
        const days = Math.max(7, Math.floor((nowMs - statusAnchorMs) / oneDayMs));
        reasonParts.push(`Chưa cập nhật tiến độ ${days} ngày`);
      }

      const latestAct = l.activities[0] || null;
      const waitingHours = Math.max(0, Math.floor((nowMs - contactAnchorMs) / (60 * 60 * 1000)));
      const item: OpenActionItem = {
        leadId: l.id,
        leadCode: l.leadCode,
        customerLabel,
        projectName: l.projectName,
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
      const safeNote = isAnonymized ? null : act.note || null;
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
          customerLabel: isAnonymized
            ? act.lead.projectName || act.lead.leadCode
            : act.lead.companyName || act.lead.contactName || act.lead.projectName || act.lead.leadCode,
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

    const metricDefinitions = [
      {
        key: 'pendingReceive',
        label: 'Lead chờ tiếp nhận',
        sourceEvent: 'Lead (!isSpam, trạng thái mở) có receivedAt = null',
        timeBasis: 'Tại thời điểm xem',
        countingRule: 'Đếm số Lead đang mở chưa xác nhận tiếp nhận',
        visibility: 'BOD / Trưởng nhóm xem toàn đội; Sales chỉ xem của mình',
      },
      {
        key: 'overdueFollowUp',
        label: 'Việc theo dõi quá hạn',
        sourceEvent: 'Chưa tiếp nhận > 24h từ contactedAt/createdAt HOẶC đang mở > 7 ngày từ statusChangedAt/updatedAt',
        timeBasis: 'Tại thời điểm xem',
        countingRule: 'Đếm số Lead đang mở quá ngưỡng phản hồi mặc định (chưa có cột hạn hẹn tùy chỉnh)',
        visibility: 'BOD / Trưởng nhóm xem toàn đội; Sales chỉ xem của mình',
      },
      {
        key: 'quoteOverdue7d',
        label: 'Báo giá quá 7 ngày chưa phản hồi',
        sourceEvent: "Lead pipelineStatus = 'quote_sent', quoteRespondedAt = null, firstQuoteSentAt <= now - 7 ngày",
        timeBasis: 'Tại thời điểm xem',
        countingRule: 'Đếm số Lead đã gửi báo giá >= 7 ngày nhưng chưa đánh dấu phản hồi',
        visibility: 'BOD / Trưởng nhóm xem toàn đội; Sales chỉ xem của mình',
      },
      {
        key: 'assignedInPeriod',
        label: 'Lead được giao trong kỳ',
        sourceEvent: 'Lead tạo trong kỳ gắn assignedSalesId HOẶC LeadActivity (reassign_sales / auto_reassign) trong kỳ',
        timeBasis: 'Trong khoảng ngày đã chọn',
        countingRule: 'Đếm số Lead duy nhất được giao cho từng Sales trong kỳ',
        visibility: 'BOD / Trưởng nhóm xem toàn đội; Sales chỉ xem của mình',
      },
      {
        key: 'receivedInPeriod',
        label: 'Đã tiếp nhận trong kỳ',
        sourceEvent: 'Lead.receivedAt trong kỳ HOẶC LeadActivity.actionType = confirm_receive trong kỳ',
        timeBasis: 'Trong khoảng ngày đã chọn',
        countingRule: 'Đếm số Lead duy nhất được Sales xác nhận tiếp nhận trong khoảng ngày',
        visibility: 'BOD / Trưởng nhóm xem toàn đội; Sales chỉ xem của mình',
      },
      {
        key: 'quotesSentInPeriod',
        label: 'Báo giá đã gửi trong kỳ',
        sourceEvent: "Lead.firstQuoteSentAt trong kỳ HOẶC LeadActivity (quote_version / status_change -> 'quote_sent') trong kỳ",
        timeBasis: 'Trong khoảng ngày đã chọn',
        countingRule: 'Đếm số Lead duy nhất có phát sinh gửi/cập nhật báo giá trong kỳ',
        visibility: 'BOD / Trưởng nhóm xem toàn đội; Sales chỉ xem của mình',
      },
      {
        key: 'lastBusinessActivityAt',
        label: 'Hoạt động nghiệp vụ gần nhất',
        sourceEvent: 'Bản ghi LeadActivity mới nhất có actionById = Sales',
        timeBasis: 'Sự kiện mới nhất ghi nhận trong CRM',
        countingRule: 'Hiển thị thời gian & loại thao tác gần nhất; hiện "Chưa ghi nhận hoạt động trong CRM" nếu trống',
        visibility: 'BOD / Trưởng nhóm xem toàn đội; Sales chỉ xem của mình',
      },
    ];

    return jsonSuccess({
      generatedAt: new Date().toISOString(),
      scope: {
        preset: presetRaw,
        from: range ? range.startDateStr : null,
        to: range ? range.endDateStr : null,
        salesId: effectiveSalesId,
        restrictToSelf,
        isAnonymized,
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
      metricDefinitions,
    });
  } catch (err) {
    return jsonError(
      'SALES_ACTIVITY_FAILED',
      err instanceof Error ? err.message : 'Không thể tải hoạt động & tiến độ kinh doanh.',
      500,
    );
  }
}
