import { z } from 'zod';
import { enforceMutationRateLimit, jsonError } from '../../../../../core/http';
import { requirePermissionSession } from '../../../../../core/permissions';
import { buildExecutivePdfBuffer } from '../../../../../core/export/pdf-builder';
import { generateScopedReportPdfBuffer } from '../../../../../modules/04-reports/report-pdf-html';

const CustomPdfPayloadSchema = z.object({
  title: z.string().trim().min(1).max(300),
  subtitle: z.string().trim().max(400).optional(),
  docCode: z.string().trim().max(100).optional(),
  orientation: z.enum(['portrait', 'landscape']).optional(),
  fileName: z.string().trim().max(140).optional(),
  metadata: z
    .array(z.object({ label: z.string().max(100), value: z.string().max(300) }))
    .max(20)
    .optional(),
  kpis: z
    .array(
      z.object({
        label: z.string().max(100),
        value: z.string().max(120),
        sub: z.string().max(180).optional(),
        accent: z.string().max(20).optional(),
      }),
    )
    .max(24)
    .optional(),
  sections: z
    .array(
      z.object({
        title: z.string().max(240),
        badge: z.string().max(60).optional(),
        paragraphs: z.array(z.string().max(2000)).max(60).optional(),
        bullets: z.array(z.string().max(1000)).max(60).optional(),
        kpis: z
          .array(
            z.object({
              label: z.string().max(100),
              value: z.string().max(120),
              sub: z.string().max(180).optional(),
              accent: z.string().max(20).optional(),
            }),
          )
          .max(12)
          .optional(),
        table: z
          .object({
            headers: z.array(z.string().max(120)).max(20),
            rows: z.array(z.array(z.string().max(500)).max(20)).max(500),
            rightCols: z.array(z.number().int().min(0).max(20)).max(20).optional(),
            colWeights: z.array(z.number().positive().max(20)).max(20).optional(),
            footerRow: z.array(z.string().max(200)).max(20).optional(),
          })
          .optional(),
      }),
    )
    .max(40),
  signatures: z
    .array(
      z.object({
        role: z.string().max(120),
        hint: z.string().max(160),
        name: z.string().max(120).optional(),
      }),
    )
    .max(4)
    .optional(),
});

export async function GET(request: Request) {
  const auth = await requirePermissionSession(request, 'EXPORT_DATA');
  if (!auth.ok) return auth.response;

  try {
    const url = new URL(request.url);
    const websiteId = url.searchParams.get('websiteId') ?? 'all';
    const preset = url.searchParams.get('preset') ?? '30d';
    const fromDate = url.searchParams.get('from') ?? url.searchParams.get('fromDate') ?? undefined;
    const toDate = url.searchParams.get('to') ?? url.searchParams.get('toDate') ?? undefined;

    const { buffer, fileName } = await generateScopedReportPdfBuffer(auth.user, {
      websiteId,
      preset,
      fromDate,
      toDate,
    });

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    return jsonError(
      'REPORT_PDF_FAILED',
      err instanceof Error ? err.message : 'Không thể tạo tệp PDF báo cáo.',
      400,
    );
  }
}

export async function POST(request: Request) {
  const auth = await requirePermissionSession(request, 'EXPORT_DATA');
  if (!auth.ok) return auth.response;

  const limitRes = enforceMutationRateLimit(request, 'reports_pdf_export', auth.user.id);
  if (limitRes) return limitRes;

  try {
    const rawBody: unknown = await request.json();
    const parsed = CustomPdfPayloadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonError(
        'INVALID_PDF_PAYLOAD',
        'Dữ liệu kết xuất PDF không hợp lệ.',
        400,
      );
    }

    const payload = parsed.data;
    const buffer = await buildExecutivePdfBuffer({
      title: payload.title,
      subtitle: payload.subtitle,
      docCode: payload.docCode,
      orientation: payload.orientation,
      metadata: payload.metadata,
      kpis: payload.kpis,
      sections: payload.sections,
      signatures: payload.signatures,
    });

    const safeFileName = (payload.fileName || `BaoCao_ToanTrung_${new Date().toISOString().slice(0, 10)}.pdf`)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/(?!\.pdf$)(?:\.[a-z0-9]+)?$/i, '.pdf');

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${safeFileName}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    return jsonError(
      'CUSTOM_PDF_FAILED',
      err instanceof Error ? err.message : 'Không thể tạo tệp PDF báo cáo.',
      400,
    );
  }
}
