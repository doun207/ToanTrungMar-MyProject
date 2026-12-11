export interface SalesActivityChangeItem {
  fieldKey: string;
  fieldLabel: string;
  from: string;
  to: string;
}

export type SalesActionGroupKey = 'all' | 'handover' | 'pipeline' | 'interaction' | 'risk';

export const ACTION_GROUP_TYPES: Record<Exclude<SalesActionGroupKey, 'all'>, string[]> = {
  handover: ['reassign_sales', 'auto_reassign', 'confirm_receive'],
  pipeline: ['status_change', 'reopen_lead'],
  interaction: ['add_note', 'quote_version', 'upload_attachment', 'update_info'],
  risk: ['mark_spam', 'restore_spam', 'price_check_alert'],
};

export const ACTION_TYPE_TO_GROUP: Record<string, Exclude<SalesActionGroupKey, 'all'>> = {
  reassign_sales: 'handover',
  auto_reassign: 'handover',
  confirm_receive: 'handover',
  status_change: 'pipeline',
  reopen_lead: 'pipeline',
  add_note: 'interaction',
  quote_version: 'interaction',
  upload_attachment: 'interaction',
  update_info: 'interaction',
  mark_spam: 'risk',
  restore_spam: 'risk',
  price_check_alert: 'risk',
};

export const STATUS_LABELS: Record<string, string> = {
  new_lead: 'Vừa nhận thông tin',
  quoting: 'Đang soạn báo giá',
  quote_sent: 'Đã gửi báo giá',
  won: 'Chốt thành công',
  lost: 'Thất bại',
};

export const PRODUCT_GROUP_LABELS: Record<string, string> = {
  led_screen: 'Màn hình LED',
  electronic_board: 'Bảng điện tử',
  other: 'Sản phẩm khác',
};

export const ACTION_LABELS: Record<string, string> = {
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

export const FIELD_LABELS: Record<string, string> = {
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
  receivedAt: 'Thời điểm tiếp nhận',
  isSpam: 'Trạng thái Spam',
  spamStatus: 'Trạng thái Spam',
  customProductNote: 'Khách hàng yêu cầu',
  products: 'Sản phẩm quan tâm',
  productIds: 'Sản phẩm quan tâm',
  selfReportedSource: 'Nguồn khách hàng',
  hcmDistrict: 'Quận / Huyện',
  district: 'Quận / Huyện',
  needsManagerAttention: 'Cờ Quản lý xử lý',
  reopenCount: 'Số lần mở lại',
};

const HIDDEN_MONETARY_FIELD_KEYS = new Set([
  'quoteValueVnd',
  'dealValueVnd',
  'quoteValue',
  'dealValue',
]);
const PII_FIELD_KEYS = new Set([
  'companyName',
  'contactName',
  'phone',
  'email',
  'installationAddress',
]);

export function normalizeProductGroup(
  raw?: string | null,
): 'led_screen' | 'electronic_board' | 'other' {
  if (raw === 'led_screen' || raw === 'electronic_board') return raw;
  return 'other';
}

export function getVnYmdFromDate(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function getVnTimeFromDate(d: Date): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export interface LeadPiiFields {
  phone?: string | null;
  email?: string | null;
  companyName?: string | null;
  contactName?: string | null;
  installationAddress?: string | null;
}

export function buildScopePiiTokens(records: LeadPiiFields[]): string[] {
  const tokenSet = new Set<string>();
  for (const r of records) {
    for (const raw of [r.phone, r.email, r.companyName, r.contactName, r.installationAddress]) {
      const clean = (raw || '').trim();
      if (clean.length >= 2) {
        tokenSet.add(clean);
      }
    }
  }
  return Array.from(tokenSet).sort((a, b) => b.length - a.length);
}

export function maskPiiText(
  text: string | null | undefined,
  leadPii: LeadPiiFields,
  isAnonymized: boolean,
  scopePiiTokens: string[] = [],
): string | null {
  if (!text) return null;
  if (!isAnonymized) return text;

  let masked = text
    .replace(/(?:\+?84|0)\d[\d.\-\s]{7,12}\d/g, '***')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '***');

  const combinedSet = new Set<string>(scopePiiTokens);
  for (const raw of [
    leadPii.phone,
    leadPii.email,
    leadPii.companyName,
    leadPii.contactName,
    leadPii.installationAddress,
  ]) {
    const clean = (raw || '').trim();
    if (clean.length >= 2) combinedSet.add(clean);
  }
  const tokens = Array.from(combinedSet).sort((a, b) => b.length - a.length);
  for (const token of tokens) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    masked = masked.replace(new RegExp(escaped, 'gi'), '***');
  }

  return masked;
}

export function formatAnonymizedCustomerLabel(
  isAnonymized: boolean,
  lead: {
    leadCode: string;
    companyName?: string | null;
    contactName?: string | null;
    projectName?: string | null;
  },
): string {
  if (isAnonymized) {
    return `*** (${lead.leadCode})`;
  }
  return lead.companyName || lead.contactName || lead.projectName || lead.leadCode;
}

export function formatCleanLeadProductLabel(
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

export function formatCleanActorName(fullName?: string | null, actorRef?: string | null): string {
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
  scopePiiTokens: string[],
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
  const rawStr = String(val).slice(0, 120);
  if (isAnonymized) {
    return maskPiiText(rawStr, {}, true, scopePiiTokens) || '***';
  }
  return rawStr;
}

export function extractActivityChanges(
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
  scopePiiTokens: string[] = [],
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
      if (key === 'version' || key === 'updatedAt' || HIDDEN_MONETARY_FIELD_KEYS.has(key)) continue;
      if (key === 'pipelineStatus' && changes.some((c) => c.fieldKey === 'pipelineStatus')) continue;
      if (key === 'assignedSalesId' && changes.some((c) => c.fieldKey === 'assignedSalesId')) continue;
      const fromStr = formatFieldValue(key, oldObj?.[key], salesNameById, isAnonymized, scopePiiTokens);
      const toStr = formatFieldValue(key, newObj?.[key], salesNameById, isAnonymized, scopePiiTokens);
      if (fromStr === toStr && fromStr === '—') continue;
      if (fromStr === toStr) continue;
      changes.push({
        fieldKey: key,
        fieldLabel: FIELD_LABELS[key] || 'Thông tin hồ sơ',
        from: fromStr,
        to: toStr,
      });
    }
  }

  return changes;
}

export const SALES_METRIC_DEFINITIONS = [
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
    label: 'Việc theo dõi quá hạn / Im ắng',
    sourceEvent: 'Chưa tiếp nhận > 24h HOẶC đã nhận nhưng > 7 ngày chưa có tương tác/ghi chú mới',
    timeBasis: 'Tại thời điểm xem',
    countingRule: 'Hết cảnh báo ngay khi Sales cập nhật ghi chú chăm sóc mới',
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
    countingRule: 'Hiển thị thời gian & loại thao tác gần nhất; hiện "Chưa ghi nhận" nếu trống',
    visibility: 'BOD / Trưởng nhóm xem toàn đội; Sales chỉ xem của mình',
  },
];
