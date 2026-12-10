import {
  PIPELINE_STATUS_LABELS,
  formatContactChannelClean,
  type LeadItemDto,
} from '@toantrung/contracts';

export type ExcelColKey = 'product' | 'sales' | 'date';

const VN_YMD_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function toVnYmd(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return VN_YMD_FMT.format(d);
}

export function formatYmdToVi(ymd: string): string {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatRealtimeStamp(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} ${dd}/${mo}/${d.getFullYear()}`;
}

export function extractKdStageNotes(
  lead: LeadItemDto,
): Array<{ id: number; dateShort: string; timeShort: string; stage: string | null; text: string }> {
  const acts = lead.activities || [];
  const items: Array<{
    id: number;
    dateShort: string;
    timeShort: string;
    stage: string | null;
    text: string;
    ts: number;
  }> = [];
  for (const act of acts) {
    if (act.actionType !== 'add_note' && act.actionType !== 'status_change') continue;
    const raw = (act.noteContent || '').trim();
    if (!raw) continue;
    if (/^\[Đồng bộ tự động từ Gmail:/i.test(raw)) continue;
    if (/^Tiếp nhận Lead từ/i.test(raw)) continue;
    if (/^Chuyển trạng thái Pipeline/i.test(raw) && !act.reason) continue;
    const d = new Date(act.createdAt);
    const validDate = !Number.isNaN(d.getTime());
    const dateShort = validDate
      ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
      : '';
    const timeShort = validDate
      ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      : '';
    const stageKey = (act.toStatus || act.fromStatus) as keyof typeof PIPELINE_STATUS_LABELS | null;
    const stage = stageKey ? PIPELINE_STATUS_LABELS[stageKey] || null : null;
    items.push({
      id: act.id,
      dateShort,
      timeShort,
      stage,
      text: raw,
      ts: validDate ? d.getTime() : 0,
    });
  }
  return items
    .sort((a, b) => b.ts - a.ts)
    .map(({ ts: _ts, ...rest }) => rest);
}

export function resolveChannelOnlyLabel(lead: LeadItemDto): string | null {
  if (lead.contactChannel === 'form_web') return null;
  if (lead.contactChannel === 'zalo') return 'Zalo';
  if (lead.contactChannel === 'hotline') return 'SĐT / Hotline';
  if (lead.contactChannel === 'email') return 'Email';
  if (lead.contactChannel === 'fanpage') return 'Fanpage';
  if (lead.contactChannel === 'google_lead_form') return 'Form Google Ads';
  return formatContactChannelClean(lead.contactChannel);
}
