import {
  PIPELINE_STATUS_LABELS,
  type LeadActivityChangeDto,
} from '@toantrung/contracts';

export const LEAD_FIELD_LABELS: Record<string, string> = {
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

export const LEAD_PII_CHANGE_KEYS = new Set([
  'companyName',
  'contactName',
  'phone',
  'email',
  'installationAddress',
]);

export const MKT_WEBSITE_ROLES = new Set(['MKT_STAFF', 'MKT_LEAD', 'ADS', 'ADMIN']);

export function canManageMktSourceWebsite(roleCode?: string | null): boolean {
  return Boolean(roleCode && MKT_WEBSITE_ROLES.has(roleCode));
}

export function normalizeSourceWebsiteInput(raw?: string | null): string | null {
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

export function formatActivityActorDisplay(fullName?: string | null, actorRef?: string | null): string {
  if (fullName && fullName.trim()) return fullName.trim();
  const ref = (actorRef || '').trim();
  if (!ref) return 'Hệ thống tự động';
  if (/^user:\d+$/i.test(ref)) return 'Nhân sự CRM';
  return ref;
}

export function sanitizeActivityNoteText(note: string | null, actorDisplay: string): string | null {
  if (!note) return null;
  return note.replace(/Tiếp nhận Lead từ\s+user:\d+/gi, `Tiếp nhận Lead từ ${actorDisplay}`);
}

export function safeParseActivityJson(raw: string | null): Record<string, unknown> | null {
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

export function formatLeadChangeValue(key: string, val: unknown, isAnonymized: boolean): string {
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

export function buildLeadActivityChanges(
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
