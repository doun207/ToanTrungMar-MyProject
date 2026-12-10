import { prisma } from '@toantrung/database';
import { hasBaPermission } from '@toantrung/contracts';
import { jsonError } from '../../../../../core/http';
import { requirePermissionSession } from '../../../../../core/permissions';
import { buildStandardXlsxBuffer } from '../../../../../core/export/xlsx-builder';
import { buildExecutivePdfBuffer } from '../../../../../core/export/pdf-builder';
import { formatVietnamDateTime } from '../../../../../core/reporting-dates';
import { getTrackingDashboardData } from '../../../../../modules/02-tracking-sync/service';

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(req: Request) {
  const auth = await requirePermissionSession(req, 'EXPORT_DATA');
  if (!auth.ok) return auth.response;
  if (
    !hasBaPermission(auth.user.roleCode, 'TRACKING_ADS_OPTIMIZE') &&
    auth.user.roleCode !== 'BOD'
  ) {
    return jsonError(
      'FORBIDDEN_PERMISSION',
      'Chỉ nhân sự Marketing, Ads, Ban Giám đốc hoặc Quản trị viên mới được kết xuất báo cáo Tracking.',
      403,
    );
  }

  try {
    const url = new URL(req.url);
    const format = (url.searchParams.get('format') || 'xlsx').trim().toLowerCase();
    const presetParam = (url.searchParams.get('preset') || '').trim().toUpperCase();
    const rawPeriod = url.searchParams.get('periodDays');
    const inferredFromPreset =
      presetParam === '7D' ? 7 : presetParam === '14D' ? 14 : presetParam === '90D' ? 90 : 30;
    const periodDays = Number(rawPeriod || inferredFromPreset);
    const safePeriod = Number.isFinite(periodDays) && periodDays > 0 ? periodDays : 30;
    const dateStamp = new Date().toISOString().slice(0, 10);

    const data = await getTrackingDashboardData(safePeriod);

    const totalL1 = data.totals.rawLeadsL1;
    const totalL2 = data.totals.validLeadsL2;
    const totalL3 = data.totals.effectiveLeadsL3;
    const validRate = totalL1 > 0 ? Number((totalL2 / totalL1).toFixed(4)) : 0;

    if (format === 'csv') {
      const csvLines: string[] = [
        [
          'STT',
          'Nguồn / Kênh Marketing',
          'Tổng Lead Thu Nhận (L1)',
          'Lead Hợp Lệ (L2)',
          'Lead Hiệu Quả Ads (L3)',
          'Lead Quay Lại',
          'Đã Gửi Báo Giá',
          'Thành Công (Won)',
          'Tỷ Lệ Hợp Lệ (%)',
          'Tỷ Lệ Chốt (%)',
        ]
          .map(escapeCsvCell)
          .join(','),
        ...data.bySource.map((s, idx) =>
          [
            idx + 1,
            s.dimensionLabel,
            s.rawLeadsL1,
            s.validLeadsL2,
            s.effectiveLeadsL3,
            s.repeatLeads,
            s.quoteSentCount,
            s.wonCount,
            s.rawLeadsL1 > 0 ? `${((s.validLeadsL2 / s.rawLeadsL1) * 100).toFixed(1)}%` : '0%',
            s.validLeadsL2 > 0 ? `${((s.wonCount / s.validLeadsL2) * 100).toFixed(1)}%` : '0%',
          ]
            .map(escapeCsvCell)
            .join(','),
        ),
      ];

      await prisma.auditLog.create({
        data: {
          actorUserId: auth.user.id,
          action: 'TRACKING_DATA_EXPORTED',
          targetType: 'TrackingExport',
          targetId: `csv_${safePeriod}d`,
          detailsJson: JSON.stringify({ format: 'csv', periodDays: safePeriod, totalL1, totalL2, totalL3 }),
        },
      });

      return new Response(`\uFEFF${csvLines.join('\r\n')}`, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="02_Tracking_DongBo_${dateStamp}.csv"`,
          'Cache-Control': 'private, no-store',
        },
      });
    }

    if (format === 'pdf') {
      const wonSum = data.bySource.reduce((acc, s) => acc + s.wonCount, 0);
      const quoteSum = data.bySource.reduce((acc, s) => acc + s.quoteSentCount, 0);
      const pdfBuffer = await buildExecutivePdfBuffer({
        title: `BÁO CÁO TRACKING ĐA KÊNH & PHỄU LEAD L1/L2/L3 — ${safePeriod} NGÀY`,
        subtitle: `Kỳ dữ liệu: ${safePeriod} ngày gần nhất · Xuất ngày ${dateStamp}`,
        docCode: `TT-TRK-${dateStamp.replace(/-/g, '')}`,
        orientation: 'landscape',
        metadata: [
          { label: 'Đơn vị', value: 'CÔNG TY TNHH ĐT VT TOÀN TRUNG' },
          { label: 'Người xuất', value: `${auth.user.fullName} (${auth.user.roleName})` },
          { label: 'Lead hiệu quả (L3)', value: `${totalL3} hồ sơ` },
          { label: 'Thời gian', value: formatVietnamDateTime(new Date().toISOString()) },
        ],
        kpis: [
          { label: 'Tổng Lead (L1)', value: String(totalL1), accent: '#0B1D48' },
          { label: 'Lead hợp lệ (L2)', value: String(totalL2), sub: `${(validRate * 100).toFixed(1)}% hợp lệ`, accent: '#0284C7' },
          { label: 'Lead Ads tính CPL (L3)', value: String(totalL3), accent: '#4F46E5' },
          { label: 'Chốt từ Tracking', value: String(wonSum), sub: `Quay lại: ${data.totals.repeatLeads}`, accent: '#059669' },
        ],
        sections: [
          {
            title: 'I. Phân bổ chất lượng Lead theo Kênh Marketing',
            table: {
              headers: ['STT', 'Nguồn / Kênh', 'Thu nhận (L1)', 'Hợp lệ (L2)', 'Hiệu quả (L3)', 'Quay lại', 'Báo giá', 'Chốt', 'Tỷ lệ L2/L1'],
              rightCols: [0, 2, 3, 4, 5, 6, 7, 8],
              colWeights: [0.45, 2.2, 1, 1, 1, 0.85, 0.85, 0.75, 1],
              rows: data.bySource.map((s, idx) => [
                String(idx + 1),
                s.dimensionLabel,
                String(s.rawLeadsL1),
                String(s.validLeadsL2),
                String(s.effectiveLeadsL3),
                String(s.repeatLeads),
                String(s.quoteSentCount),
                String(s.wonCount),
                s.rawLeadsL1 > 0 ? `${((s.validLeadsL2 / s.rawLeadsL1) * 100).toFixed(1)}%` : '0%',
              ]),
              footerRow:
                data.bySource.length > 0
                  ? [
                      '',
                      'TỔNG CỘNG',
                      String(totalL1),
                      String(totalL2),
                      String(totalL3),
                      String(data.totals.repeatLeads),
                      String(quoteSum),
                      String(wonSum),
                      `${(validRate * 100).toFixed(1)}%`,
                    ]
                  : undefined,
            },
          },
          {
            title: `II. Đối soát chênh lệch nền tảng & CRM (${data.reconciliations.length} bản ghi)`,
            table: {
              headers: ['Ngày', 'Nền tảng', 'Nền tảng báo', 'CRM thực nhận', 'Chênh lệch', 'Trạng thái', 'Ghi chú'],
              rightCols: [2, 3, 4],
              colWeights: [1, 1.2, 1, 1, 0.9, 1.1, 2.2],
              rows: data.reconciliations.slice(0, 30).map((a) => [
                a.reconcileDate,
                a.platform,
                String(a.platformReportedCount),
                String(a.crmLeadCount),
                String(a.discrepancyCount),
                a.status === 'RESOLVED' ? 'Đã xử lý' : a.status === 'MATCHED' ? 'Khớp 100%' : 'Cảnh báo lệch',
                a.resolutionNote || 'Đang theo dõi',
              ]),
            },
          },
        ],
        signatures: [
          { role: 'Người lập báo cáo', hint: '(Ký, ghi rõ họ tên)', name: auth.user.fullName },
          { role: 'Ban Giám đốc phê duyệt', hint: '(Kiểm tra & xác nhận)' },
        ],
      });

      await prisma.auditLog.create({
        data: {
          actorUserId: auth.user.id,
          action: 'TRACKING_DATA_EXPORTED',
          targetType: 'TrackingExport',
          targetId: `pdf_${safePeriod}d`,
          detailsJson: JSON.stringify({ format: 'pdf', periodDays: safePeriod, totalL1, totalL2, totalL3 }),
        },
      });

      return new Response(new Uint8Array(pdfBuffer), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="02_Tracking_DongBo_${dateStamp}.pdf"`,
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }

    const buffer = buildStandardXlsxBuffer([
      {
        name: '01_PhanBo_NguonTracking',
        title: `BÁO CÁO TRACKING ĐA KÊNH & PHỄU CHẤT LƯỢNG LEAD (L1/L2/L3) — ${safePeriod} NGÀY`,
        subtitle: `Phân bổ & chất lượng chuyển đổi theo kênh Marketing (${safePeriod} ngày · Asia/Ho_Chi_Minh)`,
        tabColor: '1B365D',
        metadata: [
          { label: 'Đơn vị', value: 'CÔNG TY TNHH ĐT VT TOÀN TRUNG' },
          { label: 'Kỳ dữ liệu', value: `${safePeriod} ngày gần nhất` },
          { label: 'Người xuất', value: `${auth.user.fullName} (${auth.user.roleName})` },
          { label: 'Thời gian', value: formatVietnamDateTime(new Date().toISOString()) },
        ],
        kpiSummary: [
          { label: 'Tổng Lead thu nhận (L1)', value: totalL1 },
          { label: 'Lead hợp lệ (L2)', value: totalL2 },
          { label: 'Lead hiệu quả tính CPL (L3)', value: totalL3 },
          { label: 'Tỷ lệ Lead hợp lệ', value: `${(validRate * 100).toFixed(1)}%` },
          { label: 'Lead quay lại', value: data.totals.repeatLeads },
        ],
        columns: [
          { header: 'STT', key: 'stt', width: 8, type: 'number' },
          { header: 'Nguồn / Kênh Marketing', key: 'source', width: 28, type: 'string' },
          { header: 'Tổng Lead Thu Nhận (L1)', key: 'l1Count', width: 22, type: 'number', summaryAgg: 'sum' },
          { header: 'Lead Hợp Lệ (L2)', key: 'l2Count', width: 20, type: 'number', summaryAgg: 'sum' },
          { header: 'Lead Hiệu Quả Ads (L3)', key: 'l3Count', width: 22, type: 'number', summaryAgg: 'sum' },
          { header: 'Lead Quay Lại', key: 'repeatCount', width: 16, type: 'number', summaryAgg: 'sum' },
          { header: 'Đã Gửi Báo Giá', key: 'quoteSentCount', width: 18, type: 'number', summaryAgg: 'sum' },
          { header: 'Thành Công (Won)', key: 'wonCount', width: 18, type: 'number', summaryAgg: 'sum' },
          {
            header: 'Tỷ Lệ Hợp Lệ (L2/L1)',
            key: 'validRatio',
            width: 20,
            type: 'percent',
            rowFormula: ({ rowNum, colLetters }) =>
              `IFERROR(${colLetters.l2Count}${rowNum}/${colLetters.l1Count}${rowNum},0)`,
            summaryAgg: ({ summaryRowNum, colLetters }) =>
              `IFERROR(${colLetters.l2Count}${summaryRowNum}/${colLetters.l1Count}${summaryRowNum},0)`,
          },
          {
            header: 'Tỷ Lệ Chốt (Won/L2)',
            key: 'winRate',
            width: 20,
            type: 'percent',
            rowFormula: ({ rowNum, colLetters }) =>
              `IFERROR(${colLetters.wonCount}${rowNum}/${colLetters.l2Count}${rowNum},0)`,
            summaryAgg: ({ summaryRowNum, colLetters }) =>
              `IFERROR(${colLetters.wonCount}${summaryRowNum}/${colLetters.l2Count}${summaryRowNum},0)`,
          },
        ],
        rows: data.bySource.map((s, idx) => ({
          stt: idx + 1,
          source: s.dimensionLabel,
          l1Count: s.rawLeadsL1,
          l2Count: s.validLeadsL2,
          l3Count: s.effectiveLeadsL3,
          repeatCount: s.repeatLeads,
          quoteSentCount: s.quoteSentCount,
          wonCount: s.wonCount,
          validRatio: s.rawLeadsL1 > 0 ? Number((s.validLeadsL2 / s.rawLeadsL1).toFixed(4)) : 0,
          winRate: s.validLeadsL2 > 0 ? Number((s.wonCount / s.validLeadsL2).toFixed(4)) : 0,
        })),
        summaryRow: {
          stt: '',
          source: 'TỔNG CỘNG TOÀN HỆ THỐNG',
          l1Count: totalL1,
          l2Count: totalL2,
          l3Count: totalL3,
          repeatCount: data.totals.repeatLeads,
          quoteSentCount: data.bySource.reduce((acc, s) => acc + s.quoteSentCount, 0),
          wonCount: data.bySource.reduce((acc, s) => acc + s.wonCount, 0),
          validRatio: validRate,
          winRate:
            totalL2 > 0
              ? Number((data.bySource.reduce((acc, s) => acc + s.wonCount, 0) / totalL2).toFixed(4))
              : 0,
        },
        footerNotes: [
          'Định nghĩa BA (UC02 & UC03): L1 = Tổng Lead thu nhận; L2 = Lead hợp lệ (!isSpam); L3 = Lead hiệu quả truyền về Ads & tính CPL (trừ Spam tự động & Spam đã xác nhận).',
        ],
      },
      {
        name: '02_LichSu_DongBo_Worker',
        title: 'NHẬT KÝ ĐỒNG BỘ DỮ LIỆU ĐA NỀN TẢNG & TÁC VỤ WORKER',
        subtitle: 'Theo dõi kết quả thực thi tự động của các kết nối nền tảng quảng cáo & Search Console',
        tabColor: '0369A1',
        metadata: [
          { label: 'Tổng phiên chạy', value: String(data.syncLogs.length) },
          { label: 'Thời gian xuất', value: formatVietnamDateTime(new Date().toISOString()) },
        ],
        columns: [
          { header: 'STT', key: 'stt', width: 8, type: 'number' },
          { header: 'Mã Phiên (#ID)', key: 'execId', width: 16, type: 'string' },
          { header: 'Khung Lịch (Slot)', key: 'scheduleSlot', width: 20, type: 'string' },
          { header: 'Nền Tảng', key: 'platform', width: 20, type: 'string' },
          { header: 'Tài Khoản / Property', key: 'accountPropertyId', width: 24, type: 'string' },
          { header: 'Số Ngày Quét Lùi', key: 'windowDays', width: 18, type: 'number' },
          { header: 'Số Bản Ghi Xử Lý', key: 'recordsUpserted', width: 18, type: 'number' },
          { header: 'Trạng Thái', key: 'status', width: 18, type: 'string' },
          { header: 'Thời Gian Bắt Đầu', key: 'startedAt', width: 20, type: 'string' },
          { header: 'Chi Tiết / Lỗi', key: 'errorMessage', width: 38, type: 'string' },
        ],
        rows: data.syncLogs.map((w, idx) => ({
          stt: idx + 1,
          execId: `EXEC-${w.id}`,
          scheduleSlot: w.scheduleSlot,
          platform: w.platform,
          accountPropertyId: w.accountPropertyId,
          windowDays: w.windowDays,
          recordsUpserted: w.recordsUpserted,
          status: w.status === 'SUCCESS' ? 'Thành công' : 'Thất bại',
          startedAt: formatVietnamDateTime(w.startedAt),
          errorMessage: w.errorMessage || 'Đồng bộ ổn định, khớp chữ ký dimensionFingerprint',
        })),
      },
      {
        name: '03_DoiSoat_ChenhLech',
        title: 'DANH SÁCH CẢNH BÁO ĐỐI SOÁT CHÊNH LỆCH LEAD QUẢNG CÁO VÀ CRM',
        subtitle: 'Phát hiện và xử lý sai lệch giữa số chuyển đổi nền tảng báo cáo và hồ sơ CRM thực nhận',
        tabColor: '0F766E',
        metadata: [
          { label: 'Tổng số bản ghi đối soát', value: String(data.reconciliations.length) },
        ],
        columns: [
          { header: 'STT', key: 'stt', width: 8, type: 'number' },
          { header: 'Ngày Đối Soát', key: 'reconcileDate', width: 16, type: 'string' },
          { header: 'Nền Tảng', key: 'platform', width: 18, type: 'string' },
          { header: 'Chuyển Đổi Nền Tảng Báo Cáo', key: 'platformReportedCount', width: 26, type: 'number' },
          { header: 'Lead CRM Thực Nhận', key: 'crmLeadCount', width: 22, type: 'number' },
          { header: 'Chênh Lệch', key: 'discrepancyCount', width: 16, type: 'number' },
          { header: 'Trạng Thái Xử Lý', key: 'status', width: 20, type: 'string' },
          { header: 'Ghi Chú Đối Soát', key: 'resolutionNote', width: 38, type: 'string' },
        ],
        rows: data.reconciliations.map((a, idx) => ({
          stt: idx + 1,
          reconcileDate: a.reconcileDate,
          platform: a.platform,
          platformReportedCount: a.platformReportedCount,
          crmLeadCount: a.crmLeadCount,
          discrepancyCount: a.discrepancyCount,
          status: a.status === 'RESOLVED' ? 'Đã xử lý' : a.status === 'MATCHED' ? 'Khớp 100%' : 'Cảnh báo lệch',
          resolutionNote: a.resolutionNote || 'Đang theo dõi hàng đợi Webhook Retry',
        })),
      },
    ]);

    await prisma.auditLog.create({
      data: {
        actorUserId: auth.user.id,
        action: 'TRACKING_DATA_EXPORTED',
        targetType: 'TrackingExport',
        targetId: `xlsx_${safePeriod}d`,
        detailsJson: JSON.stringify({ periodDays: safePeriod, totalL1, totalL2, totalL3 }),
      },
    });

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="02_Tracking_DongBo_${dateStamp}.xlsx"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    return jsonError(
      'TRACKING_EXPORT_FAILED',
      err instanceof Error ? err.message : 'Không thể xuất báo cáo Tracking & Đồng bộ.',
      400
    );
  }
}
