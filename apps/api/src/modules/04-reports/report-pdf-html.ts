import type { SessionUserDto } from '@toantrung/contracts';
import { getVietnamDateParts } from '../../core/reporting-dates';
import { buildExecutivePdfBuffer } from '../../core/export/pdf-builder';
import { getM04ResultsReportSpec } from './m04-spec.service';

function escHtml(val: unknown): string {
  if (val == null) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(val: number | null | undefined): string {
  if (val == null || Number.isNaN(val)) return '—';
  return Math.round(val).toLocaleString('vi-VN');
}

function fmtVnd(val: number | null | undefined): string {
  if (val == null || Number.isNaN(val)) return '—';
  return `${Math.round(val).toLocaleString('vi-VN')} ₫`;
}

function fmtPct(val: number | null | undefined): string {
  if (val == null || Number.isNaN(val)) return '—';
  return `${Number(val).toFixed(1)}%`;
}

export async function generateScopedReportPdfHtml(
  user: SessionUserDto,
  params?: {
    websiteId?: string;
    preset?: string;
    fromDate?: string;
    toDate?: string;
    autoprint?: boolean;
  },
): Promise<{ html: string; fileName: string }> {
  const websiteId = params?.websiteId || 'all';
  const preset = (params?.preset || '30d').toUpperCase();
  const fromDate = params?.fromDate || undefined;
  const toDate = params?.toDate || undefined;

  const spec = await getM04ResultsReportSpec(user, {
    websiteId,
    preset,
    from: fromDate,
    to: toDate,
  });

  const dateStamp = getVietnamDateParts(new Date()).dateStr;
  const docCode = `TT-BC-${dateStamp.replace(/-/g, '')}`;
  const scopeLabel = websiteId === 'all' ? 'Tất cả website' : websiteId;
  const receivedCount = spec.metrics.receivedLeadCount ?? spec.metrics.totalLeadCount;
  const winRateStr = fmtPct(spec.metrics.winRatePct);
  const adCostStr =
    spec.metrics.attributedAdCost != null ? fmtVnd(spec.metrics.attributedAdCost) : 'Chưa kết nối';
  const cplStr =
    spec.metrics.costPerValidAdLead != null
      ? fmtVnd(spec.metrics.costPerValidAdLead)
      : 'Chưa đủ dữ liệu';

  const renderTable = (
    headers: string[],
    rows: string[][],
    rightAlignedCols: number[] = [],
    footerRow?: string[] | null,
    cellClassResolver?: (rowIdx: number, colIdx: number, val: string) => string,
  ): string => {
    if (rows.length === 0) {
      return '<p class="empty-note">Chưa có dữ liệu phát sinh trong kỳ báo cáo này.</p>';
    }
    const rightSet = new Set(rightAlignedCols);
    const thHtml = headers
      .map((h, idx) => `<th class="${rightSet.has(idx) ? 'num' : ''}">${escHtml(h)}</th>`)
      .join('');
    const bodyHtml = rows
      .map(
        (row, rIdx) =>
          `<tr>${row
            .map((cell, idx) => {
              const extra = cellClassResolver ? cellClassResolver(rIdx, idx, cell) : '';
              const cls = [rightSet.has(idx) ? 'num' : '', extra].filter(Boolean).join(' ');
              return `<td${cls ? ` class="${cls}"` : ''}>${escHtml(cell)}</td>`;
            })
            .join('')}</tr>`,
      )
      .join('');
    const tfootHtml = footerRow
      ? `<tfoot><tr>${footerRow
          .map((cell, idx) => `<td class="${rightSet.has(idx) ? 'num' : ''}">${escHtml(cell)}</td>`)
          .join('')}</tr></tfoot>`
      : '';
    return `<table><thead><tr>${thHtml}</tr></thead><tbody>${bodyHtml}</tbody>${tfootHtml}</table>`;
  };

  const websiteRows = spec.tables.byWebsite.map((w) => [
    w.website,
    fmtNum(w.leadCount),
    fmtNum(w.validCount),
    fmtNum(w.quotedCount),
    fmtNum(w.wonCount),
    fmtPct(w.winRatePct),
    w.adCost != null ? fmtVnd(w.adCost) : '—',
    w.cpl != null ? fmtVnd(w.cpl) : '—',
  ]);
  const wTotals = spec.tables.byWebsite.reduce(
    (acc, w) => ({
      leads: acc.leads + w.leadCount,
      valid: acc.valid + w.validCount,
      quoted: acc.quoted + w.quotedCount,
      won: acc.won + w.wonCount,
      adCost: acc.adCost + (w.adCost ?? 0),
      hasCost: acc.hasCost || w.adCost != null,
      adValid: acc.adValid + (w.adLeadCount ?? 0),
    }),
    { leads: 0, valid: 0, quoted: 0, won: 0, adCost: 0, hasCost: false, adValid: 0 },
  );
  const websiteFooter =
    spec.tables.byWebsite.length > 0
      ? [
          'Tổng cộng',
          fmtNum(wTotals.leads),
          fmtNum(wTotals.valid),
          fmtNum(wTotals.quoted),
          fmtNum(wTotals.won),
          fmtPct(wTotals.valid > 0 ? (wTotals.won / wTotals.valid) * 100 : null),
          wTotals.hasCost ? fmtVnd(wTotals.adCost) : '—',
          wTotals.hasCost && wTotals.adValid > 0 ? fmtVnd(wTotals.adCost / wTotals.adValid) : '—',
        ]
      : null;

  const channelRows = spec.tables.byChannel.map((ch) => [
    ch.channel,
    fmtNum(ch.leadCount),
    fmtNum(ch.validCount),
    fmtNum(ch.quotedCount),
    fmtNum(ch.wonCount),
    fmtPct(ch.winRatePct),
  ]);
  const cTotals = spec.tables.byChannel.reduce(
    (acc, ch) => ({
      leads: acc.leads + ch.leadCount,
      valid: acc.valid + ch.validCount,
      quoted: acc.quoted + ch.quotedCount,
      won: acc.won + ch.wonCount,
    }),
    { leads: 0, valid: 0, quoted: 0, won: 0 },
  );
  const channelFooter =
    spec.tables.byChannel.length > 0
      ? [
          'Tổng cộng',
          fmtNum(cTotals.leads),
          fmtNum(cTotals.valid),
          fmtNum(cTotals.quoted),
          fmtNum(cTotals.won),
          fmtPct(cTotals.valid > 0 ? (cTotals.won / cTotals.valid) * 100 : null),
        ]
      : null;

  const salesRows = spec.tables.bySales.map((s) => {
    const rate = s.validCount > 0 ? (s.wonCount / s.validCount) * 100 : null;
    return [
      s.salesName,
      fmtNum(s.leadCount),
      fmtNum(s.validCount),
      fmtNum(s.quotedCount),
      fmtNum(s.overdueCount),
      `${fmtNum(s.wonCount)} (${fmtPct(rate)})`,
    ];
  });
  const sTotals = spec.tables.bySales.reduce(
    (acc, s) => ({
      leads: acc.leads + s.leadCount,
      valid: acc.valid + s.validCount,
      quoted: acc.quoted + s.quotedCount,
      overdue: acc.overdue + s.overdueCount,
      won: acc.won + s.wonCount,
    }),
    { leads: 0, valid: 0, quoted: 0, overdue: 0, won: 0 },
  );
  const salesFooter =
    spec.tables.bySales.length > 0
      ? [
          'Tổng cộng',
          fmtNum(sTotals.leads),
          fmtNum(sTotals.valid),
          fmtNum(sTotals.quoted),
          fmtNum(sTotals.overdue),
          `${fmtNum(sTotals.won)} (${fmtPct(sTotals.valid > 0 ? (sTotals.won / sTotals.valid) * 100 : null)})`,
        ]
      : null;

  const pendingRows = (spec.tables.pendingActionLeads?.rows || []).slice(0, 25).map((p) => [
    p.leadCode,
    p.customerLabel,
    p.assignedSalesName || 'Chưa phân bổ',
    p.website || '—',
    `${p.waitingDays} ngày`,
  ]);

  const autoPrintScript = params?.autoprint
    ? `<script>window.addEventListener('load',function(){setTimeout(function(){window.print();},260);});</script>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Báo cáo Toàn Trung — ${escHtml(spec.scope.startDate)} đến ${escHtml(spec.scope.endDate)}</title>
  <style>
    @page { size: A4; margin: 12mm 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px;
      background: #f1f5f9;
      color: #0f172a;
      font-family: 'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif;
      font-size: 10.5pt;
      line-height: 1.48;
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
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 10px 14px;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
    }
    .toolbar-info { font-size: 12px; color: #475569; }
    .toolbar-actions { display: flex; gap: 8px; }
    .btn-primary {
      background: #0B1D48;
      color: #ffffff;
      border: none;
      border-radius: 8px;
      padding: 8px 14px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-secondary {
      background: #ffffff;
      color: #334155;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .sheet {
      max-width: 900px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 10px;
      box-shadow: 0 6px 24px rgba(15, 23, 42, 0.08);
      padding: 22px 26px 28px;
    }
    .brand-banner {
      background: #0B1D48;
      color: #ffffff;
      padding: 16px 20px;
      border-radius: 8px;
      border-bottom: 4px solid #38BDF8;
      margin-bottom: 14px;
    }
    .brand-kicker {
      font-size: 8.5pt;
      font-weight: 700;
      color: #93C5FD;
      letter-spacing: 0.5px;
    }
    .brand-title {
      font-size: 15pt;
      font-weight: 800;
      color: #ffffff;
      margin: 4px 0 4px;
      text-transform: uppercase;
    }
    .brand-sub { font-size: 9pt; color: #e2e8f0; }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px 18px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-left: 4px solid #1e3a8a;
      border-radius: 6px;
      padding: 9px 14px;
      font-size: 9pt;
      color: #334155;
      margin-bottom: 14px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 16px;
    }
    .kpi-card {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-top: 3px solid #1e3a8a;
      border-radius: 8px;
      padding: 10px 12px;
    }
    .kpi-card.accent-navy { border-top-color: #0b1d48; }
    .kpi-card.accent-sky { border-top-color: #0284c7; }
    .kpi-card.accent-emerald { border-top-color: #059669; }
    .kpi-card.accent-indigo { border-top-color: #4f46e5; }
    tfoot td {
      background: #eff6ff !important;
      color: #0b1d48;
      font-weight: 800;
      border-top: 1.5px solid #1e3a8a;
    }
    td.num-rose { color: #be123c; font-weight: 700; }
    td.num-emerald { color: #047857; font-weight: 700; }
    .doc-footer {
      margin-top: 16px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
      font-size: 8pt;
      color: #64748b;
      text-align: center;
    }
    .kpi-label {
      font-size: 8pt;
      font-weight: 700;
      text-transform: uppercase;
      color: #475569;
    }
    .kpi-val {
      font-size: 13pt;
      font-weight: 800;
      color: #0b1d48;
      margin: 3px 0 2px;
      font-variant-numeric: tabular-nums;
    }
    .kpi-sub { font-size: 8pt; color: #64748b; }
    h2 {
      font-size: 10.5pt;
      font-weight: 800;
      color: #0f275c;
      background: #eff6ff;
      border-left: 4px solid #1553a2;
      border-bottom: 1.5px solid #1e3a8a;
      padding: 6px 10px;
      margin: 14px 0 8px;
      text-transform: uppercase;
      break-after: avoid;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.8pt;
      margin-bottom: 12px;
    }
    thead { display: table-header-group; }
    th {
      background: #1b365d;
      color: #ffffff;
      font-weight: 700;
      text-align: left;
      padding: 6px 8px;
      border: 1px solid #1b365d;
    }
    td {
      padding: 5.5px 8px;
      border: 1px solid #cbd5e1;
      color: #1e293b;
      vertical-align: top;
    }
    tbody tr:nth-child(even) td { background: #f8fafc; }
    tr { break-inside: avoid; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .empty-note { font-size: 9pt; color: #64748b; font-style: italic; margin: 4px 0 10px; }
    .sign-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 24px;
      margin-top: 22px;
      padding-top: 14px;
      border-top: 1px solid #cbd5e1;
      text-align: center;
      font-size: 9.5pt;
      break-inside: avoid;
    }
    .sign-title { font-weight: 800; color: #0f275c; margin-bottom: 4px; }
    .sign-hint { font-size: 8.5pt; color: #64748b; margin-bottom: 44px; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .toolbar, .no-print { display: none !important; }
      .sheet { max-width: none; box-shadow: none; padding: 0; border-radius: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar no-print">
    <div class="toolbar-info">
      <strong>Bản in PDF chuẩn A4 — Toàn Trung CRM</strong> · Chọn &ldquo;Save as PDF&rdquo; / &ldquo;Microsoft Print to PDF&rdquo; để lưu tệp
    </div>
    <div class="toolbar-actions">
      <button type="button" class="btn-primary" onclick="window.print()">In / Lưu PDF chuẩn A4</button>
      <button type="button" class="btn-secondary" onclick="window.close()">Đóng</button>
    </div>
  </div>

  <main class="sheet">
    <div class="brand-banner">
      <div class="brand-kicker">CÔNG TY TNHH ĐIỆN TỬ VIỄN THÔNG TOÀN TRUNG · HỆ THỐNG CRM NỘI BỘ</div>
      <div class="brand-title">BÁO CÁO HIỆU QUẢ MARKETING &amp; KINH DOANH</div>
      <div class="brand-sub">Kỳ báo cáo: ${escHtml(spec.scope.startDate)} đến ${escHtml(spec.scope.endDate)} &nbsp;·&nbsp; Phạm vi: ${escHtml(scopeLabel)}</div>
    </div>

    <div class="meta-grid">
      <div><strong>Mã văn bản:</strong> ${escHtml(docCode)}</div>
      <div><strong>Người xuất:</strong> ${escHtml(user.fullName)} (${escHtml(user.roleName)})</div>
      <div><strong>Phạm vi phân quyền:</strong> ${escHtml(spec.scopeDescription)}</div>
      <div><strong>Thời điểm xuất:</strong> ${escHtml(new Date().toLocaleString('vi-VN'))} (GMT+7)</div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card accent-navy">
        <div class="kpi-label">Chi phí Quảng cáo</div>
        <div class="kpi-val">${escHtml(adCostStr)}</div>
        <div class="kpi-sub">Theo phạm vi website đang xem</div>
      </div>
      <div class="kpi-card accent-sky">
        <div class="kpi-label">Tiếp nhận / Hợp lệ</div>
        <div class="kpi-val">${escHtml(`${fmtNum(receivedCount)} / ${fmtNum(spec.metrics.validLeadCount)}`)}</div>
        <div class="kpi-sub">Đã loại trừ hồ sơ xác minh spam</div>
      </div>
      <div class="kpi-card accent-indigo">
        <div class="kpi-label">CPL Quảng cáo hợp lệ</div>
        <div class="kpi-val">${escHtml(cplStr)}</div>
        <div class="kpi-sub">${fmtNum(spec.metrics.validAttributedAdLeadCount)} Lead quy về quảng cáo</div>
      </div>
      <div class="kpi-card accent-emerald">
        <div class="kpi-label">Chốt thành công</div>
        <div class="kpi-val">${escHtml(`${fmtNum(spec.metrics.wonLeadCount)} (${winRateStr})`)}</div>
        <div class="kpi-sub">Quá hạn BG &gt;7 ngày: ${fmtNum(spec.metrics.overdueQuoteCount)}</div>
      </div>
    </div>

    <h2>I. Hiệu quả theo Website</h2>
    ${renderTable(
      ['Website', 'Tiếp nhận', 'Hợp lệ', 'Đã báo giá', 'Chốt', 'Tỷ lệ chốt', 'Chi phí Ads', 'CPL Ads'],
      websiteRows,
      [1, 2, 3, 4, 5, 6, 7],
      websiteFooter,
      (rIdx, cIdx) => (cIdx === 4 && (spec.tables.byWebsite[rIdx]?.wonCount ?? 0) > 0 ? 'num-emerald' : ''),
    )}

    <h2>II. Hiệu quả theo Kênh Marketing</h2>
    ${renderTable(
      ['Kênh Marketing', 'Tiếp nhận', 'Hợp lệ', 'Đã báo giá', 'Chốt thành công', 'Tỷ lệ chốt'],
      channelRows,
      [1, 2, 3, 4, 5],
      channelFooter,
      (rIdx, cIdx) => (cIdx === 4 && (spec.tables.byChannel[rIdx]?.wonCount ?? 0) > 0 ? 'num-emerald' : ''),
    )}

    <h2>III. Hiệu suất theo Nhân sự Kinh doanh (Sales)</h2>
    ${renderTable(
      ['Nhân sự Sales', 'Tiếp nhận', 'Hợp lệ', 'Đã báo giá', 'Quá hạn >7 ngày', 'Chốt (Tỷ lệ)'],
      salesRows,
      [1, 2, 3, 4, 5],
      salesFooter,
      (rIdx, cIdx) => {
        const s = spec.tables.bySales[rIdx];
        if (!s) return '';
        if (cIdx === 4 && s.overdueCount > 0) return 'num-rose';
        if (cIdx === 5 && s.wonCount > 0) return 'num-emerald';
        return '';
      },
    )}

    <h2>IV. Hồ sơ đã gửi báo giá chờ phản hồi (${fmtNum(pendingRows.length)})</h2>
    ${renderTable(
      ['Mã Lead', 'Khách hàng / Dự án', 'Sales phụ trách', 'Website', 'Thời gian chờ'],
      pendingRows,
      [4],
    )}

    <div class="sign-grid">
      <div>
        <div class="sign-title">NGƯỜI LẬP BÁO CÁO</div>
        <div class="sign-hint">(Ký, ghi rõ họ tên)</div>
        <div><strong>${escHtml(user.fullName)}</strong></div>
      </div>
      <div>
        <div class="sign-title">BAN GIÁM ĐỐC PHÊ DUYỆT</div>
        <div class="sign-hint">TP. Hồ Chí Minh, ngày ${new Date().getDate()} tháng ${new Date().getMonth() + 1} năm ${new Date().getFullYear()}</div>
      </div>
    </div>
    <div class="doc-footer">Toàn Trung CRM · Tài liệu lưu hành nội bộ · Mã: ${escHtml(docCode)}</div>
  </main>
  ${autoPrintScript}
</body>
</html>`;

  return {
    html,
    fileName: `BaoCao_ToanTrung_${websiteId}_${dateStamp}.html`,
  };
}

export async function generateScopedReportPdfBuffer(
  user: SessionUserDto,
  params?: {
    websiteId?: string;
    preset?: string;
    fromDate?: string;
    toDate?: string;
  },
): Promise<{ buffer: Buffer; fileName: string }> {
  const websiteId = params?.websiteId || 'all';
  const preset = (params?.preset || '30d').toUpperCase();
  const spec = await getM04ResultsReportSpec(user, {
    websiteId,
    preset,
    from: params?.fromDate || undefined,
    to: params?.toDate || undefined,
  });

  const dateStamp = getVietnamDateParts(new Date()).dateStr;
  const docCode = `TT-BC-${dateStamp.replace(/-/g, '')}`;
  const scopeLabel = websiteId === 'all' ? 'Tất cả website' : websiteId;
  const receivedCount = spec.metrics.receivedLeadCount ?? spec.metrics.totalLeadCount;
  const winRateStr = fmtPct(spec.metrics.winRatePct);
  const adCostStr =
    spec.metrics.attributedAdCost != null ? fmtVnd(spec.metrics.attributedAdCost) : 'Chưa kết nối';
  const cplStr =
    spec.metrics.costPerValidAdLead != null
      ? fmtVnd(spec.metrics.costPerValidAdLead)
      : 'Chưa đủ dữ liệu';

  const wTotals = spec.tables.byWebsite.reduce(
    (acc, w) => ({
      leads: acc.leads + w.leadCount,
      valid: acc.valid + w.validCount,
      quoted: acc.quoted + w.quotedCount,
      won: acc.won + w.wonCount,
      adCost: acc.adCost + (w.adCost ?? 0),
      hasCost: acc.hasCost || w.adCost != null,
      adValid: acc.adValid + (w.adLeadCount ?? 0),
    }),
    { leads: 0, valid: 0, quoted: 0, won: 0, adCost: 0, hasCost: false, adValid: 0 },
  );
  const cTotals = spec.tables.byChannel.reduce(
    (acc, ch) => ({
      leads: acc.leads + ch.leadCount,
      valid: acc.valid + ch.validCount,
      quoted: acc.quoted + ch.quotedCount,
      won: acc.won + ch.wonCount,
    }),
    { leads: 0, valid: 0, quoted: 0, won: 0 },
  );
  const sTotals = spec.tables.bySales.reduce(
    (acc, s) => ({
      leads: acc.leads + s.leadCount,
      valid: acc.valid + s.validCount,
      quoted: acc.quoted + s.quotedCount,
      overdue: acc.overdue + s.overdueCount,
      won: acc.won + s.wonCount,
    }),
    { leads: 0, valid: 0, quoted: 0, overdue: 0, won: 0 },
  );

  const pendingRows = (spec.tables.pendingActionLeads?.rows || []).slice(0, 25).map((p) => [
    p.leadCode,
    p.customerLabel,
    p.assignedSalesName || 'Chưa phân bổ',
    p.website || '—',
    `${p.waitingDays} ngày`,
  ]);

  const buffer = await buildExecutivePdfBuffer({
    title: 'BÁO CÁO HIỆU QUẢ MARKETING & KINH DOANH',
    subtitle: `Kỳ báo cáo: ${spec.scope.startDate} đến ${spec.scope.endDate} · Phạm vi: ${scopeLabel}`,
    docCode,
    metadata: [
      { label: 'Mã văn bản', value: docCode },
      { label: 'Người xuất', value: `${user.fullName} (${user.roleName})` },
      { label: 'Phạm vi phân quyền', value: spec.scopeDescription },
      { label: 'Thời điểm xuất', value: `${new Date().toLocaleString('vi-VN')} (GMT+7)` },
    ],
    kpis: [
      { label: 'Chi phí Quảng cáo', value: adCostStr, sub: 'Theo phạm vi website', accent: '#0B1D48' },
      {
        label: 'Tiếp nhận / Hợp lệ',
        value: `${fmtNum(receivedCount)} / ${fmtNum(spec.metrics.validLeadCount)}`,
        sub: 'Đã loại trừ spam',
        accent: '#0284C7',
      },
      {
        label: 'CPL Quảng cáo hợp lệ',
        value: cplStr,
        sub: `${fmtNum(spec.metrics.validAttributedAdLeadCount)} Lead quảng cáo`,
        accent: '#4F46E5',
      },
      {
        label: 'Chốt thành công',
        value: `${fmtNum(spec.metrics.wonLeadCount)} (${winRateStr})`,
        sub: `Quá hạn BG >7 ngày: ${fmtNum(spec.metrics.overdueQuoteCount)}`,
        accent: '#059669',
      },
    ],
    sections: [
      {
        title: 'I. Hiệu quả theo Website',
        table: {
          headers: ['Website', 'Tiếp nhận', 'Hợp lệ', 'Đã báo giá', 'Chốt', 'Tỷ lệ', 'Chi phí Ads', 'CPL Ads'],
          rightCols: [1, 2, 3, 4, 5, 6, 7],
          colWeights: [2.1, 0.9, 0.8, 0.9, 0.7, 0.8, 1.3, 1.2],
          rows: spec.tables.byWebsite.map((w) => [
            w.website,
            fmtNum(w.leadCount),
            fmtNum(w.validCount),
            fmtNum(w.quotedCount),
            fmtNum(w.wonCount),
            fmtPct(w.winRatePct),
            w.adCost != null ? fmtVnd(w.adCost) : '—',
            w.cpl != null ? fmtVnd(w.cpl) : '—',
          ]),
          footerRow:
            spec.tables.byWebsite.length > 0
              ? [
                  'Tổng cộng',
                  fmtNum(wTotals.leads),
                  fmtNum(wTotals.valid),
                  fmtNum(wTotals.quoted),
                  fmtNum(wTotals.won),
                  fmtPct(wTotals.valid > 0 ? (wTotals.won / wTotals.valid) * 100 : null),
                  wTotals.hasCost ? fmtVnd(wTotals.adCost) : '—',
                  wTotals.hasCost && wTotals.adValid > 0 ? fmtVnd(wTotals.adCost / wTotals.adValid) : '—',
                ]
              : undefined,
        },
      },
      {
        title: 'II. Hiệu quả theo Kênh Marketing',
        table: {
          headers: ['Kênh Marketing', 'Tiếp nhận', 'Hợp lệ', 'Đã báo giá', 'Chốt', 'Tỷ lệ chốt'],
          rightCols: [1, 2, 3, 4, 5],
          colWeights: [2.3, 1, 1, 1, 0.9, 1.1],
          rows: spec.tables.byChannel.map((ch) => [
            ch.channel,
            fmtNum(ch.leadCount),
            fmtNum(ch.validCount),
            fmtNum(ch.quotedCount),
            fmtNum(ch.wonCount),
            fmtPct(ch.winRatePct),
          ]),
          footerRow:
            spec.tables.byChannel.length > 0
              ? [
                  'Tổng cộng',
                  fmtNum(cTotals.leads),
                  fmtNum(cTotals.valid),
                  fmtNum(cTotals.quoted),
                  fmtNum(cTotals.won),
                  fmtPct(cTotals.valid > 0 ? (cTotals.won / cTotals.valid) * 100 : null),
                ]
              : undefined,
        },
      },
      {
        title: 'III. Hiệu suất theo Nhân sự Kinh doanh (Sales)',
        table: {
          headers: ['Nhân sự Sales', 'Tiếp nhận', 'Hợp lệ', 'Đã báo giá', 'Quá hạn >7d', 'Chốt (Tỷ lệ)'],
          rightCols: [1, 2, 3, 4, 5],
          colWeights: [2.3, 0.9, 0.9, 1, 1, 1.3],
          rows: spec.tables.bySales.map((s) => {
            const rate = s.validCount > 0 ? (s.wonCount / s.validCount) * 100 : null;
            return [
              s.salesName,
              fmtNum(s.leadCount),
              fmtNum(s.validCount),
              fmtNum(s.quotedCount),
              fmtNum(s.overdueCount),
              `${fmtNum(s.wonCount)} (${fmtPct(rate)})`,
            ];
          }),
          footerRow:
            spec.tables.bySales.length > 0
              ? [
                  'Tổng cộng',
                  fmtNum(sTotals.leads),
                  fmtNum(sTotals.valid),
                  fmtNum(sTotals.quoted),
                  fmtNum(sTotals.overdue),
                  `${fmtNum(sTotals.won)} (${fmtPct(sTotals.valid > 0 ? (sTotals.won / sTotals.valid) * 100 : null)})`,
                ]
              : undefined,
        },
      },
      {
        title: `IV. Hồ sơ đã gửi báo giá chờ phản hồi (${fmtNum(pendingRows.length)})`,
        table: {
          headers: ['Mã Lead', 'Khách hàng / Dự án', 'Sales phụ trách', 'Website', 'Thời gian chờ'],
          rightCols: [4],
          colWeights: [1.3, 2.3, 1.5, 1.5, 1],
          rows: pendingRows,
        },
      },
    ],
    signatures: [
      { role: 'Người lập báo cáo', hint: '(Ký, ghi rõ họ tên)', name: user.fullName },
      { role: 'Ban Giám đốc phê duyệt', hint: '(Ký, đóng dấu xác nhận)' },
    ],
  });

  return {
    buffer,
    fileName: `BaoCao_ToanTrung_${websiteId.replace(/[^a-z0-9._-]/gi, '_')}_${dateStamp}.pdf`,
  };
}
