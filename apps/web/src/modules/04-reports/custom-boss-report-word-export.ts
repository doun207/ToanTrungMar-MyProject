import type { ClientPdfExportPayload } from '@/core/export/client-export-helpers';
import {
  REPORT_ITEMS,
  ROMAN_NUMERALS,
  SOURCE_GROUPS,
  escapeHtml,
  fmtDec,
  fmtNum,
  fmtPct,
  fmtVnd,
  formatDateVi,
  type BossReportComputedContext,
  type ReportAuthorInput,
  type ReportSectionItemId,
} from './custom-boss-report-config';

interface KpiBoxSpec {
  label: string;
  value: string;
  accent?: string;
}

function renderKpiCardsTable(cards: KpiBoxSpec[]): string {
  const cellWidthPct = (100 / Math.max(1, cards.length)).toFixed(2);
  const cells = cards
    .map((card) => {
      const topColor = card.accent || '#1E3A8A';
      return `<td style="width:${cellWidthPct}%;padding:9px 10px;border:1px solid #CBD5E1;border-top:3px solid ${topColor};background:#F8FAFC;vertical-align:top;">
        <div style="font-size:7.8pt;font-weight:700;text-transform:uppercase;color:#475569;letter-spacing:0.2px;margin-bottom:4px;">${escapeHtml(card.label)}</div>
        <div style="font-size:12.5pt;font-weight:800;color:#0B1D48;font-variant-numeric:tabular-nums;">${escapeHtml(card.value)}</div>
      </td>`;
    })
    .join('');
  return `<table class="kpi-table"><tr>${cells}</tr></table>`;
}

function renderStyledTable(
  headers: string[],
  rows: string[][],
  rightCols: number[] = [],
  boldCols: number[] = [],
): string {
  if (rows.length === 0) {
    return '<p class="empty-note"><em>Chưa có dữ liệu phát sinh trong kỳ báo cáo này.</em></p>';
  }
  const rightSet = new Set(rightCols);
  const boldSet = new Set(boldCols);
  const thead = `<thead><tr>${headers
    .map((h, idx) => `<th class="${rightSet.has(idx) ? 'num' : ''}">${escapeHtml(h)}</th>`)
    .join('')}</tr></thead>`;
  const tbody = `<tbody>${rows
    .map(
      (r) =>
        `<tr>${r
          .map((c, idx) => {
            const cls = [rightSet.has(idx) ? 'num' : '', boldSet.has(idx) ? 'emph' : '']
              .filter(Boolean)
              .join(' ');
            return `<td${cls ? ` class="${cls}"` : ''}>${escapeHtml(c)}</td>`;
          })
          .join('')}</tr>`,
    )
    .join('')}</tbody>`;
  return `<table class="data-table">${thead}${tbody}</table>`;
}

export function buildWordSectionHtml(
  id: ReportSectionItemId,
  roman: string,
  ctx: BossReportComputedContext,
): string {
  const def = REPORT_ITEMS.find((i) => i.id === id);
  const grp = SOURCE_GROUPS.find((g) => g.id === def?.group);
  const badgeHtml = grp
    ? `<span class="sec-badge">${escapeHtml(grp.badge)}</span>`
    : '';
  const title = `<div class="sec-head"><h2>PHẦN ${escapeHtml(roman)}. ${escapeHtml((def?.label || id).toUpperCase())}</h2>${badgeHtml}</div>`;

  switch (id) {
    case 'ga4_kpi':
      return `<div class="sec-block">${title}${renderKpiCardsTable([
        { label: 'Người dùng', value: fmtNum(ctx.ga4Metrics?.users), accent: '#0B1D48' },
        { label: 'Người dùng mới', value: fmtNum(ctx.ga4Metrics?.newUsers), accent: '#0284C7' },
        { label: 'Phiên truy cập', value: fmtNum(ctx.ga4Metrics?.sessions), accent: '#1E3A8A' },
        { label: 'Lượt xem trang', value: fmtNum(ctx.ga4Metrics?.pageViews), accent: '#475569' },
        { label: 'Tỷ lệ tương tác', value: fmtPct(ctx.ga4Metrics?.engagementRatePct), accent: '#059669' },
        { label: 'Lead Form GA4', value: fmtNum(ctx.ga4Metrics?.validFormLeadCount), accent: '#0B1D48' },
      ])}</div>`;
    case 'ga4_channels':
      return `<div class="sec-block">${title}${renderStyledTable(
        ['Kênh GA4', 'Phiên', 'Phiên tương tác', 'Tỷ lệ tương tác', 'Lead hợp lệ'],
        ctx.ga4Channels.slice(0, 12).map((r) => [
          r.channelLabel,
          fmtNum(r.sessions),
          fmtNum(r.engagedSessions),
          fmtPct(r.engagementRatePct),
          fmtNum(r.validLeadCount),
        ]),
        [1, 2, 3, 4],
        [4],
      )}</div>`;
    case 'ga4_landing_pages':
      return `<div class="sec-block">${title}${renderStyledTable(
        ['Trang đích', 'Phiên', 'Người dùng mới', 'Tỷ lệ tương tác', 'Lead CRM'],
        ctx.ga4LandingPages.map((r) => [
          r.landingPage,
          fmtNum(r.sessions),
          fmtNum(r.newUsers),
          fmtPct(r.engagementRatePct),
          fmtNum(r.validLeadCount),
        ]),
        [1, 2, 3, 4],
        [4],
      )}</div>`;
    case 'ga4_interactions':
      return `<div class="sec-block">${title}${renderStyledTable(
        ['Hành vi', 'Sự kiện GA4', 'Số lượt', 'Người dùng'],
        ctx.ga4Interactions.map((r) => [
          r.actionLabel,
          r.mappedEventName || '—',
          fmtNum(r.count),
          fmtNum(r.users),
        ]),
        [2, 3],
        [2],
      )}</div>`;
    case 'ga4_devices_geo':
      return `<div class="sec-block">${title}${renderStyledTable(
        ['Thiết bị truy cập', 'Số phiên'],
        ctx.ga4Devices.map((d) => [d.deviceCategory, fmtNum(d.sessions)]),
        [1],
        [1],
      )}${renderStyledTable(
        ['Khu vực địa lý', 'Số phiên'],
        ctx.ga4Geo.map((g) => [g.locationLabel, fmtNum(g.sessions)]),
        [1],
        [1],
      )}</div>`;
    case 'ads_kpi':
      return `<div class="sec-block">${title}${renderKpiCardsTable([
        { label: 'Chi phí Ads', value: fmtVnd(ctx.adsMetrics?.cost ?? ctx.crmAdCost), accent: '#0B1D48' },
        { label: 'Lượt nhấp (Clicks)', value: fmtNum(ctx.adsMetrics?.clicks), accent: '#0284C7' },
        { label: 'Hiển thị', value: fmtNum(ctx.adsMetrics?.impressions), accent: '#475569' },
        { label: 'CTR trung bình', value: fmtPct(ctx.adsMetrics?.ctrPct), accent: '#059669' },
        { label: 'CPC trung bình', value: fmtVnd(ctx.adsMetrics?.avgCpc), accent: '#D97706' },
        { label: 'CPL (Chi phí/Lead)', value: fmtVnd(ctx.adsMetrics?.costPerValidLead ?? ctx.crmCpl), accent: '#1E3A8A' },
      ])}</div>`;
    case 'ads_campaigns':
      return `<div class="sec-block">${title}${renderStyledTable(
        ['Chiến dịch', 'Chi phí', 'Clicks', 'CTR', 'CPC', 'Lead hợp lệ', 'CPL'],
        ctx.adsCampaigns.slice(0, 15).map((c) => [
          c.campaignName,
          fmtVnd(c.cost),
          fmtNum(c.clicks),
          fmtPct(c.ctrPct),
          fmtVnd(c.avgCpc),
          fmtNum(c.validAttributedLeadCount),
          fmtVnd(c.costPerValidLead),
        ]),
        [1, 2, 3, 4, 5, 6],
        [1, 5],
      )}</div>`;
    case 'ads_search_terms':
      return `<div class="sec-block">${title}${renderStyledTable(
        ['Cụm từ tìm kiếm', 'Chiến dịch', 'Clicks', 'Hiển thị', 'Chi phí', 'Chuyển đổi'],
        ctx.adsSearchTerms.map((s) => [
          s.searchTerm,
          s.campaignName,
          fmtNum(s.clicks),
          fmtNum(s.impressions),
          fmtVnd(s.cost),
          fmtDec(s.conversions, 1),
        ]),
        [2, 3, 4, 5],
        [5],
      )}</div>`;
    case 'ads_landing_pages':
      return `<div class="sec-block">${title}${renderStyledTable(
        ['URL Trang đích', 'Clicks', 'CTR', 'CPC', 'Chi phí', 'Chuyển đổi'],
        ctx.adsLandingPages.map((lp) => [
          lp.url,
          fmtNum(lp.clicks),
          fmtPct(lp.ctrPct),
          fmtVnd(lp.avgCpc),
          fmtVnd(lp.cost),
          fmtDec(lp.conversions, 1),
        ]),
        [1, 2, 3, 4, 5],
        [5],
      )}</div>`;
    case 'seo_kpi':
      return `<div class="sec-block">${title}${renderKpiCardsTable([
        { label: 'Clicks SEO', value: fmtNum(ctx.seoMetrics?.organicSearchClicks), accent: '#059669' },
        { label: 'Lượt hiển thị', value: fmtNum(ctx.seoMetrics?.organicSearchImpressions), accent: '#0284C7' },
        { label: 'CTR tự nhiên', value: fmtPct(ctx.seoMetrics?.organicSearchCtrPct), accent: '#1E3A8A' },
        { label: 'Vị trí trung bình', value: fmtDec(ctx.seoMetrics?.averageSearchPosition, 1), accent: '#475569' },
        { label: 'Lead SEO hợp lệ', value: fmtNum(ctx.seoMetrics?.organicValidLeadCount), accent: '#0B1D48' },
      ])}</div>`;
    case 'seo_queries':
      return `<div class="sec-block">${title}${renderStyledTable(
        ['Từ khóa tìm kiếm', 'Clicks', 'Hiển thị', 'CTR', 'Vị trí TB'],
        ctx.seoQueries.map((q) => [
          q.key,
          fmtNum(q.clicks),
          fmtNum(q.impressions),
          fmtPct(q.ctrPct),
          fmtDec(q.averagePosition, 1),
        ]),
        [1, 2, 3, 4],
        [1],
      )}</div>`;
    case 'seo_pages':
      return `<div class="sec-block">${title}${renderStyledTable(
        ['URL Trang SEO', 'Clicks', 'Hiển thị', 'CTR', 'Vị trí TB'],
        ctx.seoPages.map((p) => [
          p.key,
          fmtNum(p.clicks),
          fmtNum(p.impressions),
          fmtPct(p.ctrPct),
          fmtDec(p.averagePosition, 1),
        ]),
        [1, 2, 3, 4],
        [1],
      )}</div>`;
    case 'seo_opportunities':
      return `<div class="sec-block">${title}${renderStyledTable(
        ['Từ khóa cơ hội', 'Hiển thị', 'CTR hiện tại', 'Vị trí TB'],
        ctx.seoOpportunities.map((o) => [
          o.query,
          fmtNum(o.impressions),
          fmtPct(o.ctrPct),
          fmtDec(o.averagePosition, 1),
        ]),
        [1, 2, 3],
        [2],
      )}</div>`;
    case 'crm_kpi':
      return `<div class="sec-block">${title}${renderKpiCardsTable([
        { label: 'Tiếp nhận', value: fmtNum(ctx.crmReceived), accent: '#475569' },
        { label: 'Hợp lệ', value: fmtNum(ctx.crmValid), accent: '#0B1D48' },
        { label: 'Đã báo giá', value: fmtNum(ctx.crmQuoted), accent: '#0284C7' },
        { label: 'Quá hạn >7 ngày', value: fmtNum(ctx.crmOverdue), accent: ctx.crmOverdue > 0 ? '#BE123C' : '#64748B' },
        { label: 'Chốt thành công', value: fmtNum(ctx.crmWon), accent: '#059669' },
        { label: 'Tỷ lệ chốt', value: fmtPct(ctx.crmWinRate), accent: '#1E3A8A' },
      ])}</div>`;
    case 'crm_websites':
      return `<div class="sec-block">${title}${renderStyledTable(
        ['Website nguồn', 'Tiếp nhận', 'Hợp lệ', 'Chi phí Ads', 'Lead Ads', 'Chốt'],
        ctx.data.tables.byWebsite.map((w) => [
          w.website,
          fmtNum(w.leadCount),
          fmtNum(w.validCount),
          fmtVnd(w.adCost),
          fmtNum(w.adLeadCount),
          fmtNum(w.wonCount),
        ]),
        [1, 2, 3, 4, 5],
        [2, 5],
      )}</div>`;
    case 'crm_channels':
      return `<div class="sec-block">${title}${renderStyledTable(
        ['Kênh tiếp nhận', 'Tiếp nhận', 'Hợp lệ', 'Đã báo giá', 'Chốt', 'Tỷ lệ chốt'],
        ctx.data.tables.byChannel.map((c) => [
          c.channel,
          fmtNum(c.leadCount),
          fmtNum(c.validCount),
          fmtNum(c.quotedCount),
          fmtNum(c.wonCount),
          c.validCount > 0 ? fmtPct((c.wonCount / c.validCount) * 100) : '—',
        ]),
        [1, 2, 3, 4, 5],
        [4],
      )}</div>`;
    case 'crm_products':
      return `<div class="sec-block">${title}${renderStyledTable(
        ['Sản phẩm / Mặt hàng', 'Lead hỏi giá', 'Hợp lệ', 'Đã báo giá', 'Chốt'],
        ctx.activeProducts.slice(0, 15).map((p) => [
          p.productName,
          fmtNum(p.leadCount),
          fmtNum(p.validCount),
          fmtNum(p.quotedCount),
          fmtNum(p.wonCount),
        ]),
        [1, 2, 3, 4],
        [4],
      )}</div>`;
    case 'crm_sales':
      return `<div class="sec-block">${title}${renderStyledTable(
        ['Nhân viên Kinh doanh', 'Tiếp nhận', 'Hợp lệ', 'Đã báo giá', 'Quá hạn >7d', 'Chốt', 'Tỷ lệ chốt'],
        ctx.data.tables.bySales.map((s) => [
          s.salesName,
          fmtNum(s.leadCount),
          fmtNum(s.validCount),
          fmtNum(s.quotedCount),
          fmtNum(s.overdueCount),
          fmtNum(s.wonCount),
          fmtPct(s.validCount > 0 ? (s.wonCount / s.validCount) * 100 : null),
        ]),
        [1, 2, 3, 4, 5, 6],
        [5, 6],
      )}</div>`;
    case 'exec_insights':
      return `<div class="sec-block">${title}
        <div class="callout callout-emerald">
          <div class="callout-title">Điểm nổi bật trong kỳ</div>
          <ul>${ctx.autoAnalysis.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>
        </div>
        <div class="callout callout-amber">
          <div class="callout-title">Cảnh báo &amp; Điểm cần cải thiện</div>
          <ul>${ctx.autoAnalysis.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>
        </div>
        <div class="callout callout-navy">
          <div class="callout-title">Đề xuất hành động kỳ tới</div>
          <ol>${ctx.autoAnalysis.actions.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ol>
        </div>
        ${
          ctx.mktAdditionalNotes.trim()
            ? `<div class="callout callout-note"><strong>Ghi chú bổ sung của Team Marketing:</strong> ${escapeHtml(ctx.mktAdditionalNotes.trim())}</div>`
            : ''
        }
      </div>`;
    default:
      return '';
  }
}

export interface ExecutiveExportDocParams {
  mode: 'word' | 'pdf';
  reportTitle: string;
  recipientLine: string;
  user?: ReportAuthorInput | null;
  executiveSummaryBullets: string[];
  selectedIds: ReportSectionItemId[];
  ctx: BossReportComputedContext;
}

export function buildExecutiveWordOrPdfHtml({
  mode,
  reportTitle,
  recipientLine,
  user,
  executiveSummaryBullets,
  selectedIds,
  ctx,
}: ExecutiveExportDocParams): string {
  const isPdf = mode === 'pdf';
  const todayStr = new Date().toLocaleDateString('vi-VN');
  const periodLine = `${formatDateVi(ctx.data.scope.startDate)} đến ${formatDateVi(ctx.data.scope.endDate)}`;
  const authorName = user?.fullName || 'Team Marketing';

  const sectionsHtml = selectedIds
    .map((id, idx) => {
      const roman = ROMAN_NUMERALS[idx] ?? String(idx + 1);
      return buildWordSectionHtml(id, roman, ctx);
    })
    .join('\n');

  const htmlAttrs = isPdf
    ? 'lang="vi"'
    : `xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40" lang="vi"`;

  const toolbarHtml = isPdf
    ? `<div class="toolbar no-print">
        <div class="toolbar-info"><strong>Bản xem &amp; in PDF chuẩn A4 — Toàn Trung CRM</strong> · Chọn &ldquo;Save as PDF&rdquo; hoặc &ldquo;Microsoft Print to PDF&rdquo;</div>
        <div class="toolbar-actions">
          <button type="button" class="btn-primary" onclick="window.print()">In / Lưu PDF chuẩn A4</button>
          <button type="button" class="btn-secondary" onclick="window.close()">Đóng</button>
        </div>
      </div>`
    : '';

  const autoPrintScript = isPdf
    ? `<script>window.addEventListener('load',function(){setTimeout(function(){window.print();},260);});</script>`
    : '';

  return `<!DOCTYPE html>
<html ${htmlAttrs}>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(reportTitle)}</title>
  <style>
    @page { size: A4 portrait; margin: 13mm 14mm; }
    @page Section1 { size: 21cm 29.7cm; margin: 1.4cm 1.5cm; }
    div.Section1 { page: Section1; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif;
      color: #0F172A;
      font-size: 10pt;
      line-height: 1.5;
      margin: 0;
      padding: ${isPdf ? '20px' : '16px'};
      background: ${isPdf ? '#F1F5F9' : '#FFFFFF'};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      max-width: 900px;
      margin: 0 auto 14px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      background: #FFFFFF;
      border: 1px solid #CBD5E1;
      border-radius: 12px;
      padding: 10px 14px;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
    }
    .toolbar-info { font-size: 12px; color: #475569; }
    .toolbar-actions { display: flex; gap: 8px; }
    .btn-primary { background: #0B1D48; color: #FFFFFF; border: none; border-radius: 8px; padding: 8px 14px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .btn-secondary { background: #FFFFFF; color: #334155; border: 1px solid #CBD5E1; border-radius: 8px; padding: 8px 12px; font-size: 12px; font-weight: 600; cursor: pointer; }
    .sheet {
      ${isPdf ? 'max-width: 900px; margin: 0 auto; background: #FFFFFF; border-radius: 10px; box-shadow: 0 6px 24px rgba(15, 23, 42, 0.08); padding: 24px 28px 30px;' : 'width: 100%;'}
    }
    .brand-banner {
      background: #0B1D48;
      color: #FFFFFF;
      padding: 16px 20px;
      border-bottom: 4px solid #38BDF8;
      border-radius: ${isPdf ? '8px' : '4px'};
      margin-bottom: 12px;
    }
    .brand-kicker { font-size: 8.5pt; font-weight: 700; color: #93C5FD; letter-spacing: 0.4px; }
    .brand-banner h1 { font-size: 15pt; color: #FFFFFF; margin: 4px 0; text-transform: uppercase; letter-spacing: 0.25px; }
    .brand-sub { font-size: 9pt; color: #E2E8F0; }
    .meta-table { width: 100%; border-collapse: collapse; background: #F8FAFC; border: 1px solid #CBD5E1; border-left: 4px solid #1E3A8A; margin-bottom: 14px; }
    .meta-table td { padding: 7px 12px; font-size: 9pt; color: #334155; border: none; }
    .exec-box { background: #EFF6FF; border: 1px solid #BFDBFE; border-left: 4px solid #1553A2; border-radius: 6px; padding: 11px 15px; margin-bottom: 16px; }
    .exec-title { font-size: 10pt; font-weight: 800; color: #0F275C; text-transform: uppercase; margin: 0 0 6px; }
    .exec-box ul { margin: 0; padding-left: 18px; }
    .exec-box li { font-size: 9.5pt; color: #1E293B; margin-bottom: 3px; }
    .sec-block { margin-top: 16px; break-inside: avoid; }
    .sec-head { display: flex; justify-content: space-between; align-items: center; background: #EFF6FF; border-left: 4px solid #1553A2; border-bottom: 1.5px solid #1E3A8A; padding: 5px 10px; margin-bottom: 8px; break-after: avoid; }
    .sec-head h2 { margin: 0; font-size: 10.5pt; font-weight: 800; color: #0F275C; }
    .sec-badge { font-size: 8pt; font-weight: 700; color: #1E3A8A; }
    .kpi-table { width: 100%; border-collapse: separate; border-spacing: 6px; margin: 0 -6px 8px; }
    .data-table { width: 100%; border-collapse: collapse; margin: 6px 0 12px; font-size: 8.8pt; }
    .data-table thead { display: table-header-group; }
    .data-table th { background: #1B365D; color: #FFFFFF; font-weight: 700; text-align: left; padding: 6.5px 8px; border: 1px solid #1B365D; }
    .data-table td { padding: 5.5px 8px; border: 1px solid #CBD5E1; color: #1E293B; vertical-align: top; }
    .data-table tbody tr:nth-child(even) td { background: #F8FAFC; }
    .data-table tr { break-inside: avoid; }
    .data-table th.num, .data-table td.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .data-table td.emph { font-weight: 700; color: #0B1D48; }
    .empty-note { font-size: 9pt; color: #64748B; margin: 4px 0 10px; }
    .callout { border-radius: 6px; padding: 9px 13px; margin-bottom: 8px; border: 1px solid #CBD5E1; }
    .callout-emerald { background: #ECFDF5; border-color: #A7F3D0; border-left: 4px solid #059669; }
    .callout-amber { background: #FFFBEB; border-color: #FDE68A; border-left: 4px solid #D97706; }
    .callout-navy { background: #EFF6FF; border-color: #BFDBFE; border-left: 4px solid #1E3A8A; }
    .callout-note { background: #F8FAFC; border-left: 4px solid #475569; font-size: 9.5pt; }
    .callout-title { font-size: 9.2pt; font-weight: 800; color: #0F172A; margin-bottom: 4px; }
    .callout ul, .callout ol { margin: 0; padding-left: 18px; }
    .callout li { font-size: 9.2pt; color: #1E293B; margin-bottom: 2px; }
    .sign-table { width: 100%; margin-top: 22px; border-top: 1px solid #CBD5E1; border-collapse: collapse; break-inside: avoid; }
    .sign-table td { border: none; background: #FFFFFF; text-align: center; padding-top: 16px; width: 33.33%; vertical-align: top; font-size: 9.2pt; }
    .sign-line { border-bottom: 1px dotted #94A3B8; width: 135px; margin: 42px auto 6px; }
    .doc-footer { margin-top: 16px; border-top: 1px solid #E2E8F0; padding-top: 7px; font-size: 8pt; color: #64748B; text-align: center; }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .toolbar, .no-print { display: none !important; }
      .sheet { max-width: none; box-shadow: none; padding: 0; border-radius: 0; }
    }
  </style>
</head>
<body>
  ${toolbarHtml}
  <div class="Section1 sheet">
    <div class="brand-banner">
      <div class="brand-kicker">CÔNG TY TNHH ĐIỆN TỬ VIỄN THÔNG TOÀN TRUNG · BÁO CÁO QUẢN TRỊ</div>
      <h1>${escapeHtml(reportTitle)}</h1>
      <div class="brand-sub">Phạm vi: ${escapeHtml(ctx.data.scope.websiteLabel)} &nbsp;|&nbsp; Kỳ báo cáo: ${escapeHtml(periodLine)}</div>
    </div>
    <table class="meta-table">
      <tr>
        <td><strong>Kính gửi:</strong> ${escapeHtml(recipientLine)}</td>
        <td style="text-align:right;"><strong>Ngày lập:</strong> ${escapeHtml(todayStr)}</td>
      </tr>
      <tr>
        <td><strong>Người lập:</strong> ${escapeHtml(authorName)}</td>
        <td style="text-align:right;"><strong>Phạm vi số liệu:</strong> ${escapeHtml(ctx.data.scope.websiteLabel)}</td>
      </tr>
    </table>

    <div class="exec-box">
      <div class="exec-title">Tóm tắt điều hành (Executive Summary)</div>
      <ul>${executiveSummaryBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
    </div>

    ${sectionsHtml}

    <table class="sign-table">
      <tr>
        <td>
          <strong>Người lập báo cáo</strong><br/>
          <span style="color:#64748B;font-size:8.5pt;">(Ký, ghi rõ họ tên)</span>
          <div class="sign-line"></div>
          <strong>${escapeHtml(authorName)}</strong>
        </td>
        <td>
          <strong>Trưởng bộ phận Marketing</strong><br/>
          <span style="color:#64748B;font-size:8.5pt;">(Kiểm tra &amp; xác nhận)</span>
          <div class="sign-line"></div>
        </td>
        <td>
          <strong>Ban Giám đốc</strong><br/>
          <span style="color:#64748B;font-size:8.5pt;">(Phê duyệt)</span>
          <div class="sign-line"></div>
        </td>
      </tr>
    </table>
    <div class="doc-footer">Toàn Trung CRM · Tài liệu lưu hành nội bộ · Xuất ngày ${escapeHtml(todayStr)}</div>
  </div>
  ${autoPrintScript}
</body>
</html>`;
}

export function buildBossReportPdfPayload({
  reportTitle,
  recipientLine,
  user,
  executiveSummaryBullets,
  selectedIds,
  ctx,
}: Omit<ExecutiveExportDocParams, 'mode'>): ClientPdfExportPayload {
  const todayStr = new Date().toLocaleDateString('vi-VN');
  const periodLine = `${formatDateVi(ctx.data.scope.startDate)} đến ${formatDateVi(ctx.data.scope.endDate)}`;
  const authorName = user?.fullName || 'Team Marketing';

  const sections: ClientPdfExportPayload['sections'] = [];
  if (executiveSummaryBullets.length > 0) {
    sections.push({
      title: 'TÓM TẮT ĐIỀU HÀNH (EXECUTIVE SUMMARY)',
      badge: 'TỔNG HỢP',
      bullets: executiveSummaryBullets,
    });
  }

  selectedIds.forEach((id, idx) => {
    const roman = ROMAN_NUMERALS[idx] ?? String(idx + 1);
    const def = REPORT_ITEMS.find((i) => i.id === id);
    const grp = SOURCE_GROUPS.find((g) => g.id === def?.group);
    const secTitle = `PHẦN ${roman}. ${def?.label || id}`;
    const badge = grp?.badge;

    switch (id) {
      case 'ga4_kpi':
        sections.push({
          title: secTitle,
          badge,
          kpis: [
            { label: 'Người dùng', value: fmtNum(ctx.ga4Metrics?.users), accent: '#0B1D48' },
            { label: 'Người dùng mới', value: fmtNum(ctx.ga4Metrics?.newUsers), accent: '#0284C7' },
            { label: 'Phiên truy cập', value: fmtNum(ctx.ga4Metrics?.sessions), accent: '#1E3A8A' },
            { label: 'Tỷ lệ tương tác', value: fmtPct(ctx.ga4Metrics?.engagementRatePct), accent: '#059669' },
          ],
        });
        break;
      case 'ga4_channels':
        sections.push({
          title: secTitle,
          badge,
          table: {
            headers: ['Kênh GA4', 'Phiên', 'Phiên tương tác', 'Tỷ lệ tương tác', 'Lead hợp lệ'],
            rightCols: [1, 2, 3, 4],
            rows: ctx.ga4Channels.slice(0, 12).map((r) => [
              r.channelLabel,
              fmtNum(r.sessions),
              fmtNum(r.engagedSessions),
              fmtPct(r.engagementRatePct),
              fmtNum(r.validLeadCount),
            ]),
          },
        });
        break;
      case 'ga4_landing_pages':
        sections.push({
          title: secTitle,
          badge,
          table: {
            headers: ['Trang đích', 'Phiên', 'Người dùng mới', 'Tỷ lệ tương tác', 'Lead CRM'],
            rightCols: [1, 2, 3, 4],
            rows: ctx.ga4LandingPages.map((r) => [
              r.landingPage,
              fmtNum(r.sessions),
              fmtNum(r.newUsers),
              fmtPct(r.engagementRatePct),
              fmtNum(r.validLeadCount),
            ]),
          },
        });
        break;
      case 'ga4_interactions':
        sections.push({
          title: secTitle,
          badge,
          table: {
            headers: ['Hành vi', 'Sự kiện GA4', 'Số lượt', 'Người dùng'],
            rightCols: [2, 3],
            rows: ctx.ga4Interactions.map((r) => [
              r.actionLabel,
              r.mappedEventName || '—',
              fmtNum(r.count),
              fmtNum(r.users),
            ]),
          },
        });
        break;
      case 'ga4_devices_geo':
        sections.push({
          title: secTitle,
          badge,
          table: {
            headers: ['Thiết bị / Khu vực truy cập', 'Phân loại', 'Số phiên'],
            rightCols: [2],
            rows: [
              ...ctx.ga4Devices.map((d) => [d.deviceCategory, 'Thiết bị', fmtNum(d.sessions)]),
              ...ctx.ga4Geo.map((g) => [g.locationLabel, 'Khu vực', fmtNum(g.sessions)]),
            ],
          },
        });
        break;
      case 'ads_kpi':
        sections.push({
          title: secTitle,
          badge,
          kpis: [
            { label: 'Chi phí Ads', value: fmtVnd(ctx.adsMetrics?.cost ?? ctx.crmAdCost), accent: '#0B1D48' },
            { label: 'Lượt nhấp (Clicks)', value: fmtNum(ctx.adsMetrics?.clicks), accent: '#0284C7' },
            { label: 'CTR trung bình', value: fmtPct(ctx.adsMetrics?.ctrPct), accent: '#059669' },
            { label: 'CPL (Chi phí/Lead)', value: fmtVnd(ctx.adsMetrics?.costPerValidLead ?? ctx.crmCpl), accent: '#1E3A8A' },
          ],
        });
        break;
      case 'ads_campaigns':
        sections.push({
          title: secTitle,
          badge,
          table: {
            headers: ['Chiến dịch', 'Chi phí', 'Clicks', 'CTR', 'CPC', 'Lead hợp lệ', 'CPL'],
            rightCols: [1, 2, 3, 4, 5, 6],
            rows: ctx.adsCampaigns.slice(0, 15).map((c) => [
              c.campaignName,
              fmtVnd(c.cost),
              fmtNum(c.clicks),
              fmtPct(c.ctrPct),
              fmtVnd(c.avgCpc),
              fmtNum(c.validAttributedLeadCount),
              fmtVnd(c.costPerValidLead),
            ]),
          },
        });
        break;
      case 'ads_search_terms':
        sections.push({
          title: secTitle,
          badge,
          table: {
            headers: ['Cụm từ tìm kiếm', 'Chiến dịch', 'Clicks', 'Hiển thị', 'Chi phí', 'Chuyển đổi'],
            rightCols: [2, 3, 4, 5],
            rows: ctx.adsSearchTerms.map((s) => [
              s.searchTerm,
              s.campaignName,
              fmtNum(s.clicks),
              fmtNum(s.impressions),
              fmtVnd(s.cost),
              fmtDec(s.conversions, 1),
            ]),
          },
        });
        break;
      case 'ads_landing_pages':
        sections.push({
          title: secTitle,
          badge,
          table: {
            headers: ['URL Trang đích', 'Clicks', 'CTR', 'CPC', 'Chi phí', 'Chuyển đổi'],
            rightCols: [1, 2, 3, 4, 5],
            rows: ctx.adsLandingPages.map((lp) => [
              lp.url,
              fmtNum(lp.clicks),
              fmtPct(lp.ctrPct),
              fmtVnd(lp.avgCpc),
              fmtVnd(lp.cost),
              fmtDec(lp.conversions, 1),
            ]),
          },
        });
        break;
      case 'seo_kpi':
        sections.push({
          title: secTitle,
          badge,
          kpis: [
            { label: 'Clicks SEO', value: fmtNum(ctx.seoMetrics?.organicSearchClicks), accent: '#059669' },
            { label: 'Hiển thị', value: fmtNum(ctx.seoMetrics?.organicSearchImpressions), accent: '#0284C7' },
            { label: 'CTR tự nhiên', value: fmtPct(ctx.seoMetrics?.organicSearchCtrPct), accent: '#1E3A8A' },
            { label: 'Lead SEO', value: fmtNum(ctx.seoMetrics?.organicValidLeadCount), accent: '#0B1D48' },
          ],
        });
        break;
      case 'seo_queries':
        sections.push({
          title: secTitle,
          badge,
          table: {
            headers: ['Từ khóa tìm kiếm', 'Clicks', 'Hiển thị', 'CTR', 'Vị trí TB'],
            rightCols: [1, 2, 3, 4],
            rows: ctx.seoQueries.map((q) => [
              q.key,
              fmtNum(q.clicks),
              fmtNum(q.impressions),
              fmtPct(q.ctrPct),
              fmtDec(q.averagePosition, 1),
            ]),
          },
        });
        break;
      case 'seo_pages':
        sections.push({
          title: secTitle,
          badge,
          table: {
            headers: ['URL Trang SEO', 'Clicks', 'Hiển thị', 'CTR', 'Vị trí TB'],
            rightCols: [1, 2, 3, 4],
            rows: ctx.seoPages.map((p) => [
              p.key,
              fmtNum(p.clicks),
              fmtNum(p.impressions),
              fmtPct(p.ctrPct),
              fmtDec(p.averagePosition, 1),
            ]),
          },
        });
        break;
      case 'seo_opportunities':
        sections.push({
          title: secTitle,
          badge,
          table: {
            headers: ['Từ khóa cơ hội', 'Hiển thị', 'CTR hiện tại', 'Vị trí TB'],
            rightCols: [1, 2, 3],
            rows: ctx.seoOpportunities.map((o) => [
              o.query,
              fmtNum(o.impressions),
              fmtPct(o.ctrPct),
              fmtDec(o.averagePosition, 1),
            ]),
          },
        });
        break;
      case 'crm_kpi':
        sections.push({
          title: secTitle,
          badge,
          kpis: [
            { label: 'Tiếp nhận / Hợp lệ', value: `${fmtNum(ctx.crmReceived)} / ${fmtNum(ctx.crmValid)}`, accent: '#0B1D48' },
            { label: 'Đã báo giá', value: fmtNum(ctx.crmQuoted), accent: '#0284C7' },
            { label: 'Quá hạn >7 ngày', value: fmtNum(ctx.crmOverdue), accent: ctx.crmOverdue > 0 ? '#BE123C' : '#64748B' },
            { label: 'Chốt thành công', value: `${fmtNum(ctx.crmWon)} (${fmtPct(ctx.crmWinRate)})`, accent: '#059669' },
          ],
        });
        break;
      case 'crm_websites':
        sections.push({
          title: secTitle,
          badge,
          table: {
            headers: ['Website nguồn', 'Tiếp nhận', 'Hợp lệ', 'Chi phí Ads', 'Lead Ads', 'Chốt'],
            rightCols: [1, 2, 3, 4, 5],
            rows: ctx.data.tables.byWebsite.map((w) => [
              w.website,
              fmtNum(w.leadCount),
              fmtNum(w.validCount),
              fmtVnd(w.adCost),
              fmtNum(w.adLeadCount),
              fmtNum(w.wonCount),
            ]),
          },
        });
        break;
      case 'crm_channels':
        sections.push({
          title: secTitle,
          badge,
          table: {
            headers: ['Kênh tiếp nhận', 'Tiếp nhận', 'Hợp lệ', 'Đã báo giá', 'Chốt', 'Tỷ lệ chốt'],
            rightCols: [1, 2, 3, 4, 5],
            rows: ctx.data.tables.byChannel.map((c) => [
              c.channel,
              fmtNum(c.leadCount),
              fmtNum(c.validCount),
              fmtNum(c.quotedCount),
              fmtNum(c.wonCount),
              c.validCount > 0 ? fmtPct((c.wonCount / c.validCount) * 100) : '—',
            ]),
          },
        });
        break;
      case 'crm_products':
        sections.push({
          title: secTitle,
          badge,
          table: {
            headers: ['Sản phẩm / Mặt hàng', 'Lead hỏi giá', 'Hợp lệ', 'Đã báo giá', 'Chốt'],
            rightCols: [1, 2, 3, 4],
            rows: ctx.activeProducts.slice(0, 15).map((p) => [
              p.productName,
              fmtNum(p.leadCount),
              fmtNum(p.validCount),
              fmtNum(p.quotedCount),
              fmtNum(p.wonCount),
            ]),
          },
        });
        break;
      case 'crm_sales':
        sections.push({
          title: secTitle,
          badge,
          table: {
            headers: ['Nhân viên Kinh doanh', 'Tiếp nhận', 'Hợp lệ', 'Đã báo giá', 'Quá hạn >7d', 'Chốt', 'Tỷ lệ chốt'],
            rightCols: [1, 2, 3, 4, 5, 6],
            rows: ctx.data.tables.bySales.map((s) => [
              s.salesName,
              fmtNum(s.leadCount),
              fmtNum(s.validCount),
              fmtNum(s.quotedCount),
              fmtNum(s.overdueCount),
              fmtNum(s.wonCount),
              fmtPct(s.validCount > 0 ? (s.wonCount / s.validCount) * 100 : null),
            ]),
          },
        });
        break;
      case 'exec_insights':
        sections.push({
          title: secTitle,
          badge,
          bullets: [
            ...ctx.autoAnalysis.highlights.map((h) => `[Điểm nổi bật] ${h}`),
            ...ctx.autoAnalysis.warnings.map((w) => `[Cảnh báo] ${w}`),
            ...ctx.autoAnalysis.actions.map((a) => `[Đề xuất] ${a}`),
          ],
          paragraphs: ctx.mktAdditionalNotes.trim()
            ? [`Ghi chú bổ sung: ${ctx.mktAdditionalNotes.trim()}`]
            : undefined,
        });
        break;
      default:
        break;
    }
  });

  return {
    title: reportTitle,
    subtitle: `Phạm vi: ${ctx.data.scope.websiteLabel} · Kỳ báo cáo: ${periodLine}`,
    fileName: `BaoCao_ToanTrung_${ctx.data.scope.startDate}_${ctx.data.scope.endDate}.pdf`,
    metadata: [
      { label: 'Kính gửi', value: recipientLine },
      { label: 'Ngày lập', value: todayStr },
      { label: 'Người lập', value: authorName },
      { label: 'Phạm vi', value: ctx.data.scope.websiteLabel },
    ],
    sections,
    signatures: [
      { role: 'Người lập báo cáo', hint: '(Ký, ghi rõ họ tên)', name: authorName },
      { role: 'Trưởng bộ phận MKT', hint: '(Kiểm tra & xác nhận)' },
      { role: 'Ban Giám đốc', hint: '(Phê duyệt)' },
    ],
  };
}
