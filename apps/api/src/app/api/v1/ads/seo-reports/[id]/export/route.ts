import { buildExecutivePdfBuffer } from '../../../../../../../core/export/pdf-builder';
import { jsonError } from '../../../../../../../core/http';
import { requirePermissionSession } from '../../../../../../../core/permissions';
import {
  exportSeoReportDocxBuffer,
  exportSeoReportXlsxBuffer,
  listSeoAiReports,
  type SeoAiReportRecord,
} from '../../../../../../../modules/03-keywords-ads/seo-report.service';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> | { id: string } },
) {
  const auth = await requirePermissionSession(req, 'AI_MARKETING_SEO');
  if (!auth.ok) return auth.response;

  try {
    const resolvedParams = await Promise.resolve(context.params);
    const reportId = resolvedParams.id;
    const reports = await listSeoAiReports();
    const report = reports.find((r: SeoAiReportRecord) => r.id === reportId);
    if (!report) {
      return jsonError('NOT_FOUND', 'Không tìm thấy báo cáo SEO AI.', 404);
    }

    const url = new URL(req.url);
    const format = (url.searchParams.get('format') || 'docx').toLowerCase();
    const safeSite = report.website.replace(/[^a-z0-9._-]/gi, '_');

    if (format === 'pdf' || format === 'print') {
      const s = report.snapshot;
      const contentLines = (report.editedContent || report.aiOriginalContent || '')
        .split(/\r?\n/)
        .map((line) => line.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim())
        .filter(Boolean);

      const topicsRows = (s.recommendedTopics || []).slice(0, 15).map((t, idx) => [
        String(idx + 1),
        t.keyword,
        t.suggestedTopicTitle,
        t.impressions.toLocaleString('vi-VN'),
        `${t.ctrPct}%`,
      ]);

      const pdfBuf = await buildExecutivePdfBuffer({
        title: `BÁO CÁO PHÂN TÍCH SEO — ${report.website}`,
        subtitle: `Nguồn: ${s.sourcePlatform} · Kỳ hiện tại: ${s.current.startDate} → ${s.current.endDate}`,
        docCode: report.id,
        metadata: [
          { label: 'Website', value: report.website },
          { label: 'Chu kỳ đối chứng', value: `${s.periodDays} ngày vs kỳ trước` },
          { label: 'Kỳ hiện tại', value: `${s.current.startDate} → ${s.current.endDate}` },
          { label: 'Người lập', value: report.createdByName || auth.user.fullName },
        ],
        kpis: [
          {
            label: 'Clicks Google (GSC)',
            value: s.current.totalClicks.toLocaleString('vi-VN'),
            sub: s.comparison.clicksDeltaLabel,
            accent: '#0B1D48',
          },
          {
            label: 'Hiển thị (Impressions)',
            value: s.current.totalImpressions.toLocaleString('vi-VN'),
            sub: s.comparison.impressionsDeltaLabel,
            accent: '#0284C7',
          },
          {
            label: 'CTR trung bình',
            value: `${s.current.overallCtrPct}%`,
            sub: `${s.comparison.ctrDeltaPctPoints >= 0 ? '+' : ''}${s.comparison.ctrDeltaPctPoints} điểm %`,
            accent: '#059669',
          },
          {
            label: 'Lead từ Website',
            value: String(s.leadsFromWebsiteCount),
            sub: s.current.weightedAvgPosition != null ? `Vị trí TB: ${s.current.weightedAvgPosition}` : undefined,
            accent: '#4F46E5',
          },
        ],
        sections: [
          {
            title: 'I. Bảng đối chiếu chỉ số Google Search Console 2 kỳ',
            table: {
              headers: ['Chỉ số', 'Kỳ hiện tại', 'Kỳ trước', 'Biến động'],
              rightCols: [1, 2, 3],
              colWeights: [2.2, 1.1, 1.1, 1.4],
              rows: [
                [
                  'Lượt nhấp (Clicks)',
                  s.current.totalClicks.toLocaleString('vi-VN'),
                  s.previous.totalClicks.toLocaleString('vi-VN'),
                  s.comparison.clicksDeltaLabel,
                ],
                [
                  'Lượt hiển thị (Impressions)',
                  s.current.totalImpressions.toLocaleString('vi-VN'),
                  s.previous.totalImpressions.toLocaleString('vi-VN'),
                  s.comparison.impressionsDeltaLabel,
                ],
                [
                  'CTR tổng hợp (%)',
                  `${s.current.overallCtrPct}%`,
                  `${s.previous.overallCtrPct}%`,
                  `${s.comparison.ctrDeltaPctPoints >= 0 ? '+' : ''}${s.comparison.ctrDeltaPctPoints} điểm %`,
                ],
                [
                  'Vị trí trung bình',
                  s.current.weightedAvgPosition != null ? String(s.current.weightedAvgPosition) : '—',
                  s.previous.weightedAvgPosition != null ? String(s.previous.weightedAvgPosition) : '—',
                  'Theo lượt hiển thị',
                ],
              ],
            },
          },
          {
            title: 'II. Nội dung phân tích & Đề xuất tối ưu SEO',
            paragraphs: contentLines,
          },
          ...(topicsRows.length > 0
            ? [
                {
                  title: `III. Chủ đề gợi ý viết bài mới (${topicsRows.length})`,
                  table: {
                    headers: ['STT', 'Từ khóa', 'Chủ đề đề xuất', 'Hiển thị', 'CTR'],
                    rightCols: [0, 3, 4],
                    colWeights: [0.45, 1.5, 2.5, 0.85, 0.7],
                    rows: topicsRows,
                  },
                },
              ]
            : []),
        ],
        signatures: [
          { role: 'Người lập báo cáo SEO', hint: '(Ký, ghi rõ họ tên)', name: report.createdByName || auth.user.fullName },
          { role: 'Ban Giám đốc phê duyệt', hint: '(Kiểm tra & xác nhận)' },
        ],
      });

      return new Response(new Uint8Array(pdfBuf), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="BaoCao_SEO_${safeSite}_${report.id}.pdf"`,
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'private, no-store',
        },
      });
    }

    if (format === 'xlsx') {
      const buf = exportSeoReportXlsxBuffer(report);
      return new Response(new Uint8Array(buf), {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="BaoCao_SEO_${safeSite}_${report.id}.xlsx"`,
        },
      });
    }

    const buf = exportSeoReportDocxBuffer(report);
    return new Response(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="BaoCao_SEO_${safeSite}_${report.id}.docx"`,
      },
    });
  } catch (err) {
    return jsonError(
      'SEO_REPORT_EXPORT_FAILED',
      err instanceof Error ? err.message : 'Không thể xuất báo cáo SEO.',
      500,
    );
  }
}
