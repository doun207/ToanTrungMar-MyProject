import { z } from 'zod';
import { prisma } from '@toantrung/database';
import {
  PIPELINE_STATUS_LABELS,
  hasBaPermission,
} from '@toantrung/contracts';
import { enforceMutationRateLimit, jsonError, jsonSuccess } from '../../../../../core/http';
import { requirePermissionSession } from '../../../../../core/permissions';
import {
  buildStandardXlsxBuffer,
  formatSpreadsheetSafeDateTime,
  formatSpreadsheetSafePhone,
  sanitizeForFormulaInjection,
} from '../../../../../core/export/xlsx-builder';
import {
  uploadXlsxToGoogleSheets,
  type GoogleSheetStructuredTab,
} from '../../../../../core/export/google-sheets-upload';
import { formatVietnamDateTime } from '../../../../../core/reporting-dates';
import {
  generateScopedReportExportBuffer,
  getScopedReportsDashboard,
} from '../../../../../modules/04-reports/service';
import {
  exportAllLeadsForUser,
  shouldAnonymizeLeadForRole,
} from '../../../../../modules/01-leads/service';
import {
  ForbiddenSalesAccessError,
  getSalesActivityDashboard,
} from '../../../../../modules/01-leads/sales-activity.service';
import { getTrackingDashboardData } from '../../../../../modules/02-tracking-sync/service';

const GoogleSheetsExportBodySchema = z.object({
  source: z.enum(['reports', 'leads', 'tracking', 'sales']),
  params: z.record(z.string(), z.string()).optional(),
});

function toTsvCell(val: string | number | null | undefined): string {
  const safe = sanitizeForFormulaInjection(val == null ? '' : String(val));
  return safe.replace(/[\t\r\n]+/g, ' ').trim();
}

function buildTsv(rows: Array<Array<string | number | null | undefined>>): string {
  return rows.map((row) => row.map(toTsvCell).join('\t')).join('\n');
}

export async function POST(req: Request) {
  const auth = await requirePermissionSession(req, 'EXPORT_DATA');
  if (!auth.ok) return auth.response;

  const limited = enforceMutationRateLimit(req, 'export_google_sheets_post', auth.user.id);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError('INVALID_JSON', 'Dữ liệu yêu cầu xuất Google Sheets không hợp lệ.', 400);
  }

  const parsed = GoogleSheetsExportBodySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError('INVALID_INPUT', 'Tham số nguồn dữ liệu Google Sheets không hợp lệ.', 400);
  }

  const { source, params = {} } = parsed.data;
  const dateStamp = new Date().toISOString().slice(0, 10);

  try {
    if (source === 'reports') {
      const websiteId = params.websiteId || 'all';
      const preset = params.preset || '30d';
      const fromDate = params.fromDate || params.from || undefined;
      const toDate = params.toDate || params.to || undefined;
      const granularity = params.granularity || null;

      const [{ buffer }, dash] = await Promise.all([
        generateScopedReportExportBuffer(
          auth.user,
          { websiteId, preset, fromDate, toDate, granularity },
          'xlsx',
          { mode: 'report', granularity },
        ),
        getScopedReportsDashboard(auth.user, { websiteId, preset, fromDate, toDate }),
      ]);

      const reportHeaders = [
        'STT',
        'Mã Lead',
        'Ngày nhận',
        'Sales phụ trách',
        'Khách hàng / Dự án',
        'Số điện thoại',
        'Website nguồn',
        'Hình thức liên hệ',
        'Kênh marketing',
        'Sản phẩm',
        'Trạng thái bán hàng',
        'Ghi chú',
      ];
      const reportRows = dash.detailedLeads.map((r) => [
        r.stt,
        r.leadCode,
        formatVietnamDateTime(r.receivedAt),
        r.assignedSalesName,
        r.companyOrCustomer,
        r.phone || '',
        r.sourceWebsite,
        r.contactChannel,
        r.marketingSource,
        r.productsText,
        r.pipelineStatusLabel,
        r.noteOrReason,
      ]);

      const tsv = buildTsv([
        reportHeaders,
        ...dash.detailedLeads.map((r) => [
          r.stt,
          r.leadCode,
          formatSpreadsheetSafeDateTime(r.receivedAt),
          r.assignedSalesName,
          r.companyOrCustomer,
          formatSpreadsheetSafePhone(r.phone),
          r.sourceWebsite,
          r.contactChannel,
          r.marketingSource,
          r.productsText,
          r.pipelineStatusLabel,
          r.noteOrReason,
        ]),
      ]);

      const structuredTabs: GoogleSheetStructuredTab[] = [
        {
          name: 'BaoCao_TongHop',
          title: `BÁO CÁO HIỆU QUẢ MARKETING & BÁN HÀNG — TOÀN TRUNG (${websiteId})`,
          subtitle: `Kỳ: ${preset} · Ngày xuất: ${dateStamp} · Tổng hồ sơ: ${reportRows.length}`,
          headers: reportHeaders,
          rows: reportRows,
        },
      ];

      const title = `BaoCao_ToanTrung_${websiteId}_${dateStamp}`;
      const result = await uploadXlsxToGoogleSheets(buffer, title, tsv, {
        actorEmail: auth.user.email,
        structuredTabs,
      });
      await prisma.auditLog.create({
        data: {
          actorUserId: auth.user.id,
          action: 'GOOGLE_SHEET_EXPORTED',
          targetType: 'ReportsExport',
          targetId: `${source}_${result.mode}`,
          detailsJson: JSON.stringify({ source, websiteId, preset, mode: result.mode }),
        },
      });
      return jsonSuccess(result);
    }

    if (source === 'sales') {
      const qs = new URLSearchParams({
        preset: params.preset || '30D',
        status: 'all',
        ...(params.salesId ? { salesId: params.salesId } : {}),
        ...(params.from ? { from: params.from } : {}),
        ...(params.to ? { to: params.to } : {}),
        ...(params.dailyDate ? { dailyDate: params.dailyDate } : {}),
      });
      const synthUrl = `http://localhost/api/v1/sales/activity?${qs.toString()}`;

      let dash: Awaited<ReturnType<typeof getSalesActivityDashboard>>;
      try {
        dash = await getSalesActivityDashboard(auth.user, new URL(synthUrl));
      } catch (salesErr) {
        if (salesErr instanceof ForbiddenSalesAccessError) {
          return jsonError('FORBIDDEN_PERMISSION', salesErr.message, 403);
        }
        throw salesErr;
      }

      const chartWonMap = new Map<number, number>();
      const chartTotalMap = new Map<number, number>();
      for (const c of dash.bySalesChart) {
        if (c.salesUserId !== null) {
          chartWonMap.set(c.salesUserId, c.won);
          chartTotalMap.set(c.salesUserId, c.total);
        }
      }

      const summaryRows = dash.bySalesSummary.map((s, idx) => {
        const won = chartWonMap.get(s.salesId) ?? 0;
        const total = chartTotalMap.get(s.salesId) ?? s.assignedInPeriod;
        const winPct = total > 0 ? Math.round((won / total) * 1000) / 10 : 0;
        return {
          stt: idx + 1,
          salesName: s.salesName,
          openLeadCount: s.openLeadCount,
          pendingReceive: s.currentPendingReceiveCount,
          quotesSent: s.quotesSentInPeriod,
          overdueCount: s.currentOverdueCount,
          wonCount: won,
          winRateText: `${winPct}%`,
          lastActivity: s.lastBusinessActivityLabel || 'Chưa ghi nhận',
        };
      });

      const leadRows = dash.leads.map((l, idx) => ({
        stt: idx + 1,
        leadCode: l.leadCode,
        createdAt: formatVietnamDateTime(l.createdAt),
        createdAtSafe: formatSpreadsheetSafeDateTime(l.createdAt),
        salesName: l.assignedSalesName,
        customerLabel: l.customerLabel,
        projectName: l.projectName || '—',
        areaLabel: l.areaLabel || '—',
        productLabel: l.productLabel,
        statusLabel: l.pipelineStatusLabel,
        activityCount: l.activityCount,
        latestNote: l.lastActivityNote || l.lastActivityLabel || 'Chưa có tương tác Sales',
      }));

      const buffer = buildStandardXlsxBuffer([
        {
          name: 'TongQuan_Sales',
          title: 'BÁO CÁO HIỆU SUẤT KINH DOANH & ĐỘI SALES — TOÀN TRUNG',
          subtitle: `Tổng hồ sơ: ${dash.kpis.totalLeads} · Chờ tiếp nhận: ${dash.kpis.pendingReceive} · Đang báo giá: ${dash.kpis.quotingCount} · Đã chốt: ${dash.kpis.wonCount} (${dash.kpis.winRatePct}%) · Ngày xuất: ${dateStamp}`,
          tabColor: '1B365D',
          columns: [
            { header: 'STT', key: 'stt', width: 7, type: 'number', align: 'center' },
            { header: 'Nhân viên Sales', key: 'salesName', width: 24, type: 'string' },
            { header: 'Đang mở', key: 'openLeadCount', width: 12, type: 'number', summaryAgg: 'sum' },
            { header: 'Chờ tiếp nhận', key: 'pendingReceive', width: 14, type: 'number', summaryAgg: 'sum' },
            { header: 'Đã gửi báo giá', key: 'quotesSent', width: 15, type: 'number', summaryAgg: 'sum' },
            { header: 'Cần bám sát', key: 'overdueCount', width: 14, type: 'number', summaryAgg: 'sum' },
            { header: 'Đã chốt', key: 'wonCount', width: 12, type: 'number', summaryAgg: 'sum' },
            { header: 'Tỷ lệ chốt', key: 'winRateText', width: 12, type: 'string', align: 'center' },
            { header: 'Hoạt động gần nhất', key: 'lastActivity', width: 32, type: 'string' },
          ],
          rows: summaryRows,
        },
        {
          name: 'HoSo_SalesPhuTrach',
          title: 'DANH SÁCH HỒ SƠ SALES PHỤ TRÁCH — TOÀN TRUNG',
          subtitle: `Tổng số: ${leadRows.length} hồ sơ · Ngày xuất: ${dateStamp}`,
          tabColor: '0F766E',
          columns: [
            { header: 'STT', key: 'stt', width: 7, type: 'number', align: 'center' },
            { header: 'Mã Lead', key: 'leadCode', width: 16, type: 'string', align: 'center' },
            { header: 'Ngày nhận', key: 'createdAt', width: 19, type: 'string', align: 'center' },
            { header: 'Sales phụ trách', key: 'salesName', width: 22, type: 'string' },
            { header: 'Khách hàng / Công ty', key: 'customerLabel', width: 28, type: 'string' },
            { header: 'Dự án', key: 'projectName', width: 26, type: 'string' },
            { header: 'Khu vực', key: 'areaLabel', width: 18, type: 'string' },
            { header: 'Sản phẩm', key: 'productLabel', width: 24, type: 'string' },
            { header: 'Trạng thái', key: 'statusLabel', width: 18, type: 'string', align: 'center' },
            { header: 'Số tương tác', key: 'activityCount', width: 13, type: 'number', align: 'center' },
            { header: 'Ghi chú mới nhất', key: 'latestNote', width: 36, type: 'string' },
          ],
          rows: leadRows,
        },
      ]);

      const structuredTabs: GoogleSheetStructuredTab[] = [
        {
          name: 'TongQuan_Sales',
          title: 'BÁO CÁO HIỆU SUẤT KINH DOANH & ĐỘI SALES — TOÀN TRUNG',
          subtitle: `Tổng hồ sơ: ${dash.kpis.totalLeads} · Chờ tiếp nhận: ${dash.kpis.pendingReceive} · Đang báo giá: ${dash.kpis.quotingCount} · Đã chốt: ${dash.kpis.wonCount} (${dash.kpis.winRatePct}%) · Ngày xuất: ${dateStamp}`,
          headers: [
            'STT',
            'Nhân viên Sales',
            'Đang mở',
            'Chờ tiếp nhận',
            'Đã gửi báo giá',
            'Cần bám sát',
            'Đã chốt',
            'Tỷ lệ chốt',
            'Hoạt động gần nhất',
          ],
          rows: summaryRows.map((r) => [
            r.stt,
            r.salesName,
            r.openLeadCount,
            r.pendingReceive,
            r.quotesSent,
            r.overdueCount,
            r.wonCount,
            r.winRateText,
            r.lastActivity,
          ]),
        },
        {
          name: 'HoSo_SalesPhuTrach',
          title: 'DANH SÁCH HỒ SƠ SALES PHỤ TRÁCH — TOÀN TRUNG',
          subtitle: `Tổng số: ${leadRows.length} hồ sơ · Ngày xuất: ${dateStamp}`,
          headers: [
            'STT',
            'Mã Lead',
            'Ngày nhận',
            'Sales phụ trách',
            'Khách hàng / Công ty',
            'Dự án',
            'Khu vực',
            'Sản phẩm',
            'Trạng thái',
            'Số tương tác',
            'Ghi chú mới nhất',
          ],
          rows: leadRows.map((r) => [
            r.stt,
            r.leadCode,
            r.createdAt,
            r.salesName,
            r.customerLabel,
            r.projectName,
            r.areaLabel,
            r.productLabel,
            r.statusLabel,
            r.activityCount,
            r.latestNote,
          ]),
        },
      ];

      const tsv = buildTsv([
        [
          'STT',
          'Mã Lead',
          'Ngày nhận',
          'Sales phụ trách',
          'Khách hàng / Công ty',
          'Dự án',
          'Khu vực',
          'Sản phẩm',
          'Trạng thái',
          'Số tương tác',
          'Ghi chú mới nhất',
        ],
        ...leadRows.map((r) => [
          r.stt,
          r.leadCode,
          r.createdAtSafe,
          r.salesName,
          r.customerLabel,
          r.projectName,
          r.areaLabel,
          r.productLabel,
          r.statusLabel,
          r.activityCount,
          r.latestNote,
        ]),
      ]);

      const title = `KinhDoanh_Sales_ToanTrung_${dateStamp}`;
      const result = await uploadXlsxToGoogleSheets(buffer, title, tsv, {
        actorEmail: auth.user.email,
        structuredTabs,
      });
      await prisma.auditLog.create({
        data: {
          actorUserId: auth.user.id,
          action: 'GOOGLE_SHEET_EXPORTED',
          targetType: 'SalesExport',
          targetId: `${source}_${result.mode}`,
          detailsJson: JSON.stringify({
            source,
            preset: dash.scope.preset,
            salesCount: summaryRows.length,
            leadCount: leadRows.length,
            mode: result.mode,
          }),
        },
      });
      return jsonSuccess(result);
    }

    if (source === 'leads') {
      if (!hasBaPermission(auth.user.roleCode, 'LEAD_VIEW_OWN')) {
        return jsonError('FORBIDDEN_PERMISSION', 'Bạn không có quyền xuất dữ liệu Lead.', 403);
      }
      const validOnly = params.validOnly === '1' || params.validOnly === 'true';
      const includeSpam = !validOnly && params.includeSpam === 'true';
      const overdueOnly = params.overdueOnly === 'true' || params.overdue === '1';
      const unreceivedOnly = params.unreceived === '1' || params.unreceivedOnly === 'true';
      const missingProductOnly = params.missingProduct === '1';
      const sourceWebsite =
        params.sourceWebsite ||
        params.websiteId ||
        (params.missingWebsite === '1' ? '__unresolved__' : undefined);

      const { leads } = await exportAllLeadsForUser(auth.user, {
        status: params.status || undefined,
        sourceWebsite,
        search: params.search || undefined,
        validOnly,
        includeSpam,
        overdueOnly,
        unreceivedOnly,
        missingProductOnly,
        salesId: params.salesId || undefined,
        productId: params.productId || undefined,
        fromDateStr: params.fromDate || params.from || undefined,
        toDateStr: params.toDate || params.to || undefined,
      });

      const hideIdentity = shouldAnonymizeLeadForRole(auth.user.roleCode);
      const rows = leads.map((l, idx) => ({
        stt: idx + 1,
        leadCode: l.leadCode,
        createdAt: formatVietnamDateTime(l.createdAt),
        createdAtSafe: formatSpreadsheetSafeDateTime(l.createdAt),
        phone: hideIdentity ? 'Ẩn danh' : l.phone,
        phoneSafe: hideIdentity ? 'Ẩn danh' : formatSpreadsheetSafePhone(l.phone),
        contactName: hideIdentity ? 'Ẩn danh' : l.contactName || 'Khách liên hệ',
        customerName: hideIdentity
          ? 'Khách hàng ẩn danh (UC01)'
          : l.companyName || l.contactName || 'Chưa cập nhật',
        projectName: l.projectName || '—',
        products: l.products.map((p) => p.productName).join(', ') || 'Chưa phân loại',
        source: l.sourceWebsite || l.tracking?.marketingSource || l.selfReportedSource || 'Chưa xác định',
        status:
          l.spamStatus !== 'NONE'
            ? `Spam (${l.spamReason || ''})`
            : (PIPELINE_STATUS_LABELS as Record<string, string>)[l.pipelineStatus] || l.pipelineStatus,
        salesName: l.assignedSalesName || 'Chưa phân bổ',
      }));

      const leadHeaders = [
        'STT',
        'Mã Lead',
        'Ngày Nhận',
        'Số Điện Thoại',
        'Người Liên Hệ',
        'Khách Hàng / Công Ty',
        'Tên Dự Án',
        'Sản Phẩm Quan Tâm',
        'Nguồn Dự Án',
        'Trạng Thái',
        'Sales Phụ Trách',
      ];

      const buffer = buildStandardXlsxBuffer([
        {
          name: 'DanhSach_Lead',
          title: 'DANH SÁCH KHÁCH HÀNG & TIẾN ĐỘ BÁN HÀNG — TOÀN TRUNG',
          subtitle: `Tổng số: ${rows.length} hồ sơ · Ngày xuất: ${dateStamp}`,
          tabColor: '1B365D',
          columns: [
            { header: 'STT', key: 'stt', width: 7, type: 'number', align: 'center' },
            { header: 'Mã Lead', key: 'leadCode', width: 18, type: 'string', align: 'center' },
            { header: 'Ngày Nhận', key: 'createdAt', width: 19, type: 'string', align: 'center' },
            { header: 'Số Điện Thoại', key: 'phone', width: 16, type: 'string', align: 'center' },
            { header: 'Người Liên Hệ', key: 'contactName', width: 20, type: 'string' },
            { header: 'Khách Hàng / Công Ty', key: 'customerName', width: 28, type: 'string' },
            { header: 'Tên Dự Án', key: 'projectName', width: 26, type: 'string' },
            { header: 'Sản Phẩm Quan Tâm', key: 'products', width: 28, type: 'string' },
            { header: 'Nguồn Dự Án', key: 'source', width: 20, type: 'string' },
            { header: 'Trạng Thái', key: 'status', width: 20, type: 'string', align: 'center' },
            { header: 'Sales Phụ Trách', key: 'salesName', width: 20, type: 'string' },
          ],
          rows,
        },
      ]);

      const structuredTabs: GoogleSheetStructuredTab[] = [
        {
          name: 'DanhSach_Lead',
          title: 'DANH SÁCH KHÁCH HÀNG & TIẾN ĐỘ BÁN HÀNG — TOÀN TRUNG',
          subtitle: `Tổng số: ${rows.length} hồ sơ · Ngày xuất: ${dateStamp}`,
          headers: leadHeaders,
          rows: rows.map((r) => [
            r.stt,
            r.leadCode,
            r.createdAt,
            r.phone,
            r.contactName,
            r.customerName,
            r.projectName,
            r.products,
            r.source,
            r.status,
            r.salesName,
          ]),
        },
      ];

      const tsv = buildTsv([
        leadHeaders,
        ...rows.map((r) => [
          r.stt,
          r.leadCode,
          r.createdAtSafe,
          r.phoneSafe,
          r.contactName,
          r.customerName,
          r.projectName,
          r.products,
          r.source,
          r.status,
          r.salesName,
        ]),
      ]);

      const title = `DanhSach_Lead_ToanTrung_${dateStamp}`;
      const result = await uploadXlsxToGoogleSheets(buffer, title, tsv, {
        actorEmail: auth.user.email,
        structuredTabs,
      });
      await prisma.auditLog.create({
        data: {
          actorUserId: auth.user.id,
          action: 'GOOGLE_SHEET_EXPORTED',
          targetType: 'LeadExport',
          targetId: `${source}_${result.mode}`,
          detailsJson: JSON.stringify({ source, count: rows.length, mode: result.mode }),
        },
      });
      return jsonSuccess(result);
    }

    // source === 'tracking'
    if (
      !hasBaPermission(auth.user.roleCode, 'TRACKING_ADS_OPTIMIZE') &&
      auth.user.roleCode !== 'BOD'
    ) {
      return jsonError(
        'FORBIDDEN_PERMISSION',
        'Bạn không có quyền xuất dữ liệu Tracking & Chiến dịch.',
        403,
      );
    }
    const presetParam = (params.preset || '30D').trim().toUpperCase();
    const safePeriod =
      presetParam === '7D' ? 7 : presetParam === '14D' ? 14 : presetParam === '90D' ? 90 : 30;
    const data = await getTrackingDashboardData(safePeriod);

    const rows = data.bySource.map((s, idx) => ({
      stt: idx + 1,
      source: s.dimensionLabel,
      l1Count: s.rawLeadsL1,
      l2Count: s.validLeadsL2,
      l3Count: s.effectiveLeadsL3,
      repeatCount: s.repeatLeads,
      quoteSentCount: s.quoteSentCount,
      wonCount: s.wonCount,
      validRate: s.rawLeadsL1 > 0 ? Number((s.validLeadsL2 / s.rawLeadsL1).toFixed(4)) : 0,
      winRate: s.validLeadsL2 > 0 ? Number((s.wonCount / s.validLeadsL2).toFixed(4)) : 0,
    }));

    const buffer = buildStandardXlsxBuffer([
      {
        name: 'Tracking_NguonKhach',
        title: 'ĐỐI SOÁT HIỆU QUẢ ĐA KÊNH & PHỄU CHẤT LƯỢNG LEAD (L1 → L3)',
        subtitle: `Kỳ ${safePeriod} ngày · Ngày xuất: ${dateStamp}`,
        tabColor: '1B365D',
        columns: [
          { header: 'STT', key: 'stt', width: 7, type: 'number', align: 'center' },
          { header: 'Nguồn / Kênh Marketing', key: 'source', width: 32, type: 'string' },
          { header: 'Tổng Lead (L1)', key: 'l1Count', width: 16, type: 'number', summaryAgg: 'sum' },
          { header: 'Hợp Lệ (L2)', key: 'l2Count', width: 16, type: 'number', summaryAgg: 'sum' },
          { header: 'Hiệu Quả Ads (L3)', key: 'l3Count', width: 18, type: 'number', summaryAgg: 'sum' },
          { header: 'Quay Lại', key: 'repeatCount', width: 14, type: 'number', summaryAgg: 'sum' },
          { header: 'Gửi Báo Giá', key: 'quoteSentCount', width: 14, type: 'number', summaryAgg: 'sum' },
          { header: 'Chốt Won', key: 'wonCount', width: 14, type: 'number', summaryAgg: 'sum' },
          { header: 'Tỷ Lệ Hợp Lệ', key: 'validRate', width: 14, type: 'percent' },
          { header: 'Tỷ Lệ Chốt', key: 'winRate', width: 14, type: 'percent' },
        ],
        rows,
      },
    ]);

    const trackingHeaders = [
      'STT',
      'Nguồn / Kênh Marketing',
      'Tổng Lead (L1)',
      'Hợp Lệ (L2)',
      'Hiệu Quả Ads (L3)',
      'Quay Lại',
      'Gửi Báo Giá',
      'Chốt Won',
      'Tỷ Lệ Hợp Lệ (%)',
      'Tỷ Lệ Chốt (%)',
    ];
    const trackingRows = rows.map((r) => [
      r.stt,
      r.source,
      r.l1Count,
      r.l2Count,
      r.l3Count,
      r.repeatCount,
      r.quoteSentCount,
      r.wonCount,
      `${(r.validRate * 100).toFixed(1)}%`,
      `${(r.winRate * 100).toFixed(1)}%`,
    ]);

    const structuredTabs: GoogleSheetStructuredTab[] = [
      {
        name: 'Tracking_NguonKhach',
        title: 'ĐỐI SOÁT HIỆU QUẢ ĐA KÊNH & PHỄU CHẤT LƯỢNG LEAD (L1 → L3)',
        subtitle: `Kỳ ${safePeriod} ngày · Ngày xuất: ${dateStamp}`,
        headers: trackingHeaders,
        rows: trackingRows,
      },
    ];

    const tsv = buildTsv([trackingHeaders, ...trackingRows]);

    const title = `Tracking_ToanTrung_${dateStamp}`;
    const result = await uploadXlsxToGoogleSheets(buffer, title, tsv, {
      actorEmail: auth.user.email,
      structuredTabs,
    });
    await prisma.auditLog.create({
      data: {
        actorUserId: auth.user.id,
        action: 'GOOGLE_SHEET_EXPORTED',
        targetType: 'TrackingExport',
        targetId: `${source}_${result.mode}`,
        detailsJson: JSON.stringify({ source, periodDays: safePeriod, mode: result.mode }),
      },
    });
    return jsonSuccess(result);
  } catch (err) {
    return jsonError(
      'GOOGLE_SHEET_EXPORT_FAILED',
      err instanceof Error ? err.message : 'Không thể xuất dữ liệu lên Google Sheets lúc này.',
      400,
    );
  }
}
