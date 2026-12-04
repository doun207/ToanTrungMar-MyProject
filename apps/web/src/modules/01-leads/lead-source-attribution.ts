import { CONTACT_CHANNEL_LABELS, type ContactChannel, type LeadItemDto } from '@toantrung/contracts';

export interface LeadSourceBreakdown {
  /** Kênh liên hệ thực tế của khách: Form Website, Điện thoại / Hotline, Zalo, Email, ... */
  contactChannel: ContactChannel;
  contactChannelLabel: string;
  /** Cổng tiếp nhận kỹ thuật (VD: Gmail chỉ là nơi tiếp nhận thư, không phải website khách xem) */
  intakeReceiverNote: string | null;
  /** Website gửi form đã xác minh từ form/URL/metadata (null nếu khách gọi điện, nhắn Zalo...) */
  verifiedFormWebsite: string | null;
  /** Nhãn hiển thị ngắn cho trường Website gửi form */
  verifiedFormDisplay: string;
  /** Website khách có thể đã xem (nhận định của Marketing, luôn gắn cờ ước tính nếu có) */
  estimatedViewedWebsite: string | null;
  /** Căn cứ nhận định nếu hệ thống có lưu */
  estimatedBasis: string | null;
  /** Dòng tóm tắt ngắn gọn để quét nhanh trên danh sách */
  compactSummary: string;
  /** Cờ để UI gắn nhãn "Ước tính" */
  isEstimatedWebsite: boolean;
}

const NON_FORM_CHANNELS = new Set<ContactChannel>(['hotline', 'zalo', 'email', 'fanpage']);

/**
 * Kiểm tra xem nguồn website hiện có được coi là bằng chứng gửi form đã xác minh hay chỉ là ước tính.
 */
export function isVerifiedFormSubmission(lead: Pick<
  LeadItemDto,
  'contactChannel' | 'createdByActorType' | 'tracking' | 'sourceWebsite'
>): boolean {
  const provider = lead.tracking?.intakeProvider || '';
  const hasVerifiedUrl = Boolean(lead.tracking?.landingPageUrl?.trim());

  if (lead.contactChannel === 'form_web' || lead.contactChannel === 'google_lead_form') {
    return Boolean(lead.sourceWebsite?.trim() || hasVerifiedUrl);
  }

  if (
    provider === 'website_webhook' ||
    provider === 'google_lead_form' ||
    (provider === 'gmail_sync' && Boolean(lead.sourceWebsite?.trim()))
  ) {
    return true;
  }

  if (lead.createdByActorType === 'WEBHOOK' && !NON_FORM_CHANNELS.has(lead.contactChannel)) {
    return Boolean(lead.sourceWebsite?.trim() || hasVerifiedUrl);
  }

  return false;
}

/**
 * Tách 3 khái niệm có ý nghĩa khác nhau từ dữ liệu V2:
 * 1) Website gửi form (xác minh từ form/URL/metadata)
 * 2) Kênh liên hệ (Form, Điện thoại, Zalo, Email...)
 * 3) Website khách có thể đã xem (Ước tính của Marketing + căn cứ nếu có)
 */
export function resolveLeadSourceBreakdown(
  lead: Pick<
    LeadItemDto,
    | 'contactChannel'
    | 'sourceWebsite'
    | 'selfReportedSource'
    | 'createdByActorType'
    | 'tracking'
  >,
): LeadSourceBreakdown {
  const shortChannelLabel: Record<ContactChannel, string> = {
    form_web: 'Form Website',
    hotline: 'Điện thoại',
    zalo: 'Zalo',
    email: 'Email',
    fanpage: 'Fanpage',
    google_lead_form: 'Google Lead Form',
  };

  const contactChannelLabel =
    shortChannelLabel[lead.contactChannel] ||
    CONTACT_CHANNEL_LABELS[lead.contactChannel] ||
    lead.contactChannel;

  const provider = lead.tracking?.intakeProvider || null;
  const intakeReceiverNote =
    provider === 'gmail_sync'
      ? `Tiếp nhận qua hòm thư Gmail${lead.tracking?.intakeAccountKey ? ` (${lead.tracking.intakeAccountKey})` : ''} — Gmail chỉ là kênh nhận thư`
      : provider === 'website_webhook'
        ? 'Tiếp nhận trực tiếp từ Webhook website'
        : provider === 'google_lead_form'
          ? 'Tiếp nhận từ Google Lead Form'
          : null;

  const rawWebsite = lead.sourceWebsite?.trim() || null;
  const verified = isVerifiedFormSubmission(lead);

  if (verified) {
    let verifiedDomain = rawWebsite;
    if (!verifiedDomain && lead.tracking?.landingPageUrl) {
      try {
        verifiedDomain = new URL(lead.tracking.landingPageUrl).hostname.replace(/^www\./, '');
      } catch {
        verifiedDomain = null;
      }
    }
    const verifiedFormDisplay = verifiedDomain || 'Đã xác minh từ form (chưa tách domain)';
    const compactSummary = verifiedDomain
      ? `${contactChannelLabel} · ${verifiedDomain}`
      : contactChannelLabel;

    return {
      contactChannel: lead.contactChannel,
      contactChannelLabel,
      intakeReceiverNote,
      verifiedFormWebsite: verifiedDomain,
      verifiedFormDisplay,
      estimatedViewedWebsite: null,
      estimatedBasis: null,
      compactSummary,
      isEstimatedWebsite: false,
    };
  }

  // Trường hợp KHÔNG phải form xác minh (VD: Điện thoại, Zalo, Email...)
  const verifiedFormDisplay = NON_FORM_CHANNELS.has(lead.contactChannel)
    ? 'Không áp dụng'
    : 'Chưa xác minh';

  const cleanSelfReported = lead.selfReportedSource?.trim() || '';
  const attrMethod = lead.tracking?.attributionMethod?.trim() || '';
  const isGenericChannelLabel =
    !cleanSelfReported ||
    cleanSelfReported === 'Nhập tay' ||
    cleanSelfReported === 'Chưa xác định' ||
    cleanSelfReported === 'SĐT / Hotline' ||
    cleanSelfReported === 'Zalo' ||
    cleanSelfReported === 'Email Dự án';

  let estimatedBasis: string | null = null;
  if (rawWebsite) {
    if (!isGenericChannelLabel) {
      estimatedBasis = cleanSelfReported;
    } else if (attrMethod && attrMethod !== 'manual') {
      estimatedBasis = `Đối chiếu: ${attrMethod}`;
    } else {
      estimatedBasis = 'Nhận định của Marketing khi tiếp nhận';
    }
  }

  const compactSummary = rawWebsite
    ? `${contactChannelLabel} · Có thể từ ${rawWebsite}`
    : `${contactChannelLabel}`;

  return {
    contactChannel: lead.contactChannel,
    contactChannelLabel,
    intakeReceiverNote,
    verifiedFormWebsite: null,
    verifiedFormDisplay,
    estimatedViewedWebsite: rawWebsite,
    estimatedBasis,
    compactSummary,
    isEstimatedWebsite: Boolean(rawWebsite),
  };
}
