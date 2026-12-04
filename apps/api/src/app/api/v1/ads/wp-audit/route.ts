import { hasBaPermission } from '@toantrung/contracts';
import { enforceMutationRateLimit, jsonError, jsonSuccess } from '../../../../../core/http';
import { requirePermissionSession } from '../../../../../core/permissions';
import {
  buildWpAuditXlsxBuffer,
  crawlWpSiteBatch,
  getWpAuditOverviewForScope,
  prepareWpCrawlForSite,
  pushWpAuditUrlToContentPlan,
  saveWpAuditSiteConfig,
  syncWpAuditForSite,
  syncWpAuditFromGoogleSheet,
} from '../../../../../modules/03-keywords-ads/wp-audit.service';

export async function GET(req: Request) {
  const auth = await requirePermissionSession(req, 'AI_MARKETING_SEO');
  if (!auth.ok) return auth.response;

  try {
    const url = new URL(req.url);
    const scopeParams = {
      websiteId: url.searchParams.get('websiteId'),
      preset: url.searchParams.get('preset'),
      from: url.searchParams.get('from'),
      to: url.searchParams.get('to'),
    };

    if (url.searchParams.get('export') === 'xlsx') {
      if (!hasBaPermission(auth.user.roleCode, 'EXPORT_DATA')) {
        return jsonError('FORBIDDEN', 'Bạn không có quyền xuất file Excel.', 403);
      }
      const { buffer, filename } = await buildWpAuditXlsxBuffer(scopeParams);
      return new Response(new Uint8Array(buffer), {
        status: 200,
        headers: {
          'Content-Type':
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const data = await getWpAuditOverviewForScope(scopeParams);
    return jsonSuccess(data);
  } catch (err) {
    return jsonError(
      'WP_AUDIT_LOAD_FAILED',
      err instanceof Error ? err.message : 'Không thể tải dữ liệu kiểm toán SEO Website.',
      500,
    );
  }
}

export async function POST(req: Request) {
  const auth = await requirePermissionSession(req, 'AI_MARKETING_SEO');
  if (!auth.ok) return auth.response;
  const limited = enforceMutationRateLimit(req, 'ads_wp_audit_post', auth.user.id, 30, 60_000);
  if (limited) return limited;

  try {
    const raw = (await req.json()) as Record<string, unknown>;
    const action = String(raw.action || '');

    if (action === 'save_config') {
      const domain = String(raw.domain || '').trim();
      if (!domain) {
        return jsonError('VALIDATION_ERROR', 'Thiếu domain website cần cấu hình.', 400);
      }
      const saved = await saveWpAuditSiteConfig(auth.user, {
        domain,
        endpointUrl: typeof raw.endpointUrl === 'string' ? raw.endpointUrl : undefined,
        secretToken: typeof raw.secretToken === 'string' ? raw.secretToken : undefined,
        gsheetUrl:
          typeof raw.gsheetUrl === 'string'
            ? raw.gsheetUrl
            : raw.gsheetUrl === null
              ? null
              : undefined,
      });
      return jsonSuccess({ site: saved });
    }

    if (action === 'prepare_crawl') {
      const domain = String(raw.domain || '').trim();
      if (!domain) {
        return jsonError('VALIDATION_ERROR', 'Thiếu domain website cần chuẩn bị quét.', 400);
      }
      const prep = await prepareWpCrawlForSite(auth.user, domain);
      return jsonSuccess(prep);
    }

    if (action === 'crawl_batch') {
      const domain = String(raw.domain || '').trim();
      if (!domain) {
        return jsonError('VALIDATION_ERROR', 'Thiếu domain website cần quét.', 400);
      }
      const offset = Number(raw.offset || 0);
      const limit = Number(raw.limit || 60);
      const batch = await crawlWpSiteBatch(auth.user, domain, offset, limit);
      return jsonSuccess(batch);
    }

    if (action === 'sync_site') {
      const domain = String(raw.domain || '').trim();
      if (!domain) {
        return jsonError('VALIDATION_ERROR', 'Thiếu domain website cần đồng bộ.', 400);
      }
      const result = await syncWpAuditForSite(auth.user, domain);
      return jsonSuccess(result);
    }

    if (action === 'sync_all') {
      const overview = await getWpAuditOverviewForScope({
        websiteId: typeof raw.websiteId === 'string' ? raw.websiteId : 'all',
      });
      const targetDomains =
        typeof raw.websiteId === 'string' && raw.websiteId !== 'all'
          ? overview.sites.filter((s) => s.domain === raw.websiteId).map((s) => s.domain)
          : overview.sites.map((s) => s.domain);

      const results: Array<{
        domain: string;
        ok: boolean;
        mode?: string;
        totalItems?: number;
        message: string;
      }> = [];

      for (const dom of targetDomains) {
        try {
          const r = await syncWpAuditForSite(auth.user, dom);
          results.push({ domain: dom, ok: true, mode: r.mode, totalItems: r.totalItems, message: r.message });
        } catch (err) {
          results.push({
            domain: dom,
            ok: false,
            message: err instanceof Error ? err.message : 'Đồng bộ lỗi.',
          });
        }
      }

      return jsonSuccess({ results });
    }

    if (action === 'sync_gsheet') {
      const gsheetUrl = String(raw.gsheetUrl || '').trim();
      if (!gsheetUrl) {
        return jsonError('VALIDATION_ERROR', 'Vui lòng nhập link Google Sheet 17 cột.', 400);
      }
      const result = await syncWpAuditFromGoogleSheet(auth.user, {
        domain: typeof raw.domain === 'string' ? raw.domain : undefined,
        gsheetUrl,
      });
      return jsonSuccess(result);
    }

    if (action === 'push_to_content_plan') {
      const title = String(raw.title || '').trim();
      const permalink = String(raw.permalink || '').trim();
      const website = String(raw.website || 'toantrung.com.vn').trim();
      if (!title || !permalink) {
        return jsonError('VALIDATION_ERROR', 'Thiếu tiêu đề hoặc URL bài viết cần tối ưu.', 400);
      }
      const created = await pushWpAuditUrlToContentPlan(auth.user, {
        website,
        title,
        permalink,
        focusKeyword: typeof raw.focusKeyword === 'string' ? raw.focusKeyword : null,
        seoTitle: typeof raw.seoTitle === 'string' ? raw.seoTitle : null,
        seoDescription: typeof raw.seoDescription === 'string' ? raw.seoDescription : null,
      });
      return jsonSuccess(created, 201);
    }

    return jsonError('VALIDATION_ERROR', `Hành động không hỗ trợ: ${action}`, 400);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Thao tác Kiểm toán SEO Website thất bại.';
    if (/chỉ có quyền xem|không có quyền|không được phép|read-only/i.test(msg)) {
      return jsonError('FORBIDDEN_PERMISSION', msg, 403);
    }
    return jsonError('WP_AUDIT_ACTION_FAILED', msg, 400);
  }
}
