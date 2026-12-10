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
import { uploadXlsxToGoogleSheets } from '../../../../../core/export/google-sheets-upload';
import { formatVietnamDateTime } from '../../../../../core/reporting-dates';
import {
  generateScopedReportExportBuffer,
  getScopedReportsDashboard,
} from '../../../../../modules/04-reports/service';
import {
  exportAllLeadsForUser,
  shouldAnonymizeLeadForRole,
} from '../../../../../modules/01-leads/service';
import { getTrackingDashboardData } from '../../../../../modules/02-tracking-sync/service';

const GoogleSheetsExportBodySchema = z.object({
  source: z.enum(['reports', 'leads', 'tracking']),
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

      const tsv = buildTsv([
        [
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
        ],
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

      const title = `BaoCao_ToanTrung_${websiteId}_${dateStamp}`;
      const result = await uploadXlsxToGoogleSheets(buffer, title, tsv);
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
        phone: l.phone,
        phoneSafe: formatSpreadsheetSafePhone(l.phone),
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

      const tsv = buildTsv([
        [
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
        ],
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
      const result = await uploadXlsxToGoogleSheets(buffer, title, tsv);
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

    const tsv = buildTsv([
      [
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
      ],
      ...rows.map((r) => [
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
      ]),
    ]);

    const title = `Tracking_ToanTrung_${dateStamp}`;
    const result = await uploadXlsxToGoogleSheets(buffer, title, tsv);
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
