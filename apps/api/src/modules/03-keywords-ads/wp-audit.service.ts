import { prisma } from '@toantrung/database';
import type {
  M03GscQueryPageDiffRowDto,
  M03WpAuditOverviewDto,
  M03WpAuditRowDto,
  M03WpAuditSourceMode,
  M03WpSiteConfigDto,
  SessionUserDto,
} from '@toantrung/contracts';
import { bumpDomainRevisions } from '../../core/cache/server-data-cache';
import { buildStandardXlsxBuffer } from '../../core/export/xlsx-builder';
import { encryptSecret, decryptSecret } from '../../core/security/vault';
import {
  normalizeDomainKey,
  resolveDashboardScope,
  sanitizeLandingPageUrl,
} from '../../core/website-catalog';
import {
  extractAllowedGoogleSheetExportUrl,
  parseCsvBufferToGrid,
  parseXlsxSheetsToGrids,
} from '../../app/api/v1/ads/export/spreadsheet-parser';
import {
  findCachedGscComparisonPairForSites,
} from './gsc-live-cache.service';
import { assertMarketingEditorRole, createSeoKeyword, generateSeoArticleDraftByAi } from './service';
import {
  MAX_ROWS_PER_SITE,
  type RawAuditRecord,
  buildGoogleAppsScriptCode,
  buildWordpressAuditSnippetPhp,
  computeMetaAuditStatus,
  computeTitleAuditStatus,
  decodeHtmlEntities,
  extractFirstH1FromHtml,
  extractJsonLdSeoMetaFromHtml,
  extractMetaDescriptionFromHtml,
  extractMetaKeywordsFromHtml,
  extractPublishedDateFromHtml,
  extractSitemapLocations,
  extractTitleTagFromHtml,
  inferPostTypeFromUrlAndSitemap,
  parseAuditRowsFromSheetGrid,
  parseGscComparisonRowsFromSheetGrid,
  sanitizeNormalizedRow,
  stripTags,
} from './wp-audit-parsers';
import {
  getAllowedSiteCatalog,
  readCrawlQueueForDomain,
  readStoredConfigMap,
  readStoredRowsForDomain,
  readStoredSasRows,
  validateAllowedWpEndpointUrl,
  writeCrawlQueueForDomain,
  writeStoredConfigMap,
  writeStoredRowsForDomain,
  writeStoredSasRows,
} from './wp-audit-storage';

export {
  computeTitleAuditStatus,
  computeMetaAuditStatus,
  extractJsonLdSeoMetaFromHtml,
  extractSitemapLocations,
  inferPostTypeFromUrlAndSitemap,
  validateAllowedWpEndpointUrl,
  buildWordpressAuditSnippetPhp,
  buildGoogleAppsScriptCode,
  parseAuditRowsFromSheetGrid,
  parseGscComparisonRowsFromSheetGrid,
};

async function fetchJsonWithTimeout(
  url: string,
  headers?: Record<string, string>,
  timeoutMs = 12_000,
): Promise<{ status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'ToanTrungCRM-SeoAudit/2.0',
        ...(headers || {}),
      },
      signal: controller.signal,
    });
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(
  url: string,
  timeoutMs = 10_000,
): Promise<{ status: number; text: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/xml,text/xml,text/html;q=0.9,*/*;q=0.8',
        'User-Agent': 'ToanTrungCRM-SeoAudit/2.0',
      },
      signal: controller.signal,
    });
    if (!res.ok) return { status: res.status, text: '' };
    return { status: res.status, text: await res.text() };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchHtmlHeadAudit(
  pageUrl: string,
  timeoutMs = 6_000,
): Promise<{
  seoTitle: string | null;
  h1: string | null;
  seoDescription: string | null;
  metaKeywords: string | null;
  schemaFocusKeyword: string | null;
  schemaCategory: string | null;
  publishedDate: string | null;
} | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(pageUrl, {
      method: 'GET',
      headers: {
        Accept: 'text/html',
        'User-Agent': 'ToanTrungCRM-SeoAudit/2.0',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const html = (await res.text()).slice(0, 180_000);
    const jsonLd = extractJsonLdSeoMetaFromHtml(html);
    return {
      seoTitle: extractTitleTagFromHtml(html),
      h1: extractFirstH1FromHtml(html),
      seoDescription: extractMetaDescriptionFromHtml(html),
      metaKeywords: extractMetaKeywordsFromHtml(html),
      schemaFocusKeyword: jsonLd.schemaFocusKeyword,
      schemaCategory: jsonLd.schemaCategory,
      publishedDate: extractPublishedDateFromHtml(html) || jsonLd.publishedDate,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function syncViaCustomWpSnippet(
  domain: string,
  endpointUrl: string,
  secretToken: string,
): Promise<{ rows: M03WpAuditRowDto[]; pagesFetched: number }> {
  const collected: M03WpAuditRowDto[] = [];
  let page = 1;
  let totalPages = 1;
  while (page <= totalPages && page <= 6) {
    const urlObj = new URL(endpointUrl);
    urlObj.searchParams.set('per_page', '250');
    urlObj.searchParams.set('page', String(page));

    const { status, data } = await fetchJsonWithTimeout(urlObj.toString(), {
      'X-ToanTrung-Token': secretToken,
    });
    if (status === 401 || status === 403) {
      throw new Error(`Website ${domain} từ chối mã token (${status}). Kiểm tra lại Token trong WPCode và CRM.`);
    }
    if (status === 404) {
      throw new Error('WP_SNIPPET_NOT_INSTALLED');
    }
    if (status < 200 || status >= 300 || !data) {
      throw new Error(`Endpoint ${domain} trả về HTTP ${status}.`);
    }

    const items = Array.isArray(data)
      ? (data as RawAuditRecord[])
      : Array.isArray((data as { items?: unknown }).items)
        ? ((data as { items: RawAuditRecord[] }).items)
        : [];
    if (!Array.isArray(data) && typeof (data as { totalPages?: number }).totalPages === 'number') {
      totalPages = Math.max(1, (data as { totalPages: number }).totalPages);
    } else {
      totalPages = items.length >= 250 ? page + 1 : page;
    }

    for (const item of items) {
      collected.push(sanitizeNormalizedRow(domain, { ...item, sourceMode: 'WP_SNIPPET' }));
    }
    if (items.length === 0) break;
    page += 1;
  }
  return { rows: collected, pagesFetched: page - 1 };
}

async function fetchWpCategoryMap(
  domain: string,
  taxonomy: 'categories' | 'product_cat',
): Promise<Map<number, string>> {
  const map = new Map<number, string>();
  try {
    const { status, data } = await fetchJsonWithTimeout(
      `https://${domain}/wp-json/wp/v2/${taxonomy}?per_page=100&_fields=id,name`,
      undefined,
      8_000,
    );
    if (status >= 200 && status < 300 && Array.isArray(data)) {
      for (const item of data as Array<{ id?: number; name?: string }>) {
        if (typeof item.id === 'number' && item.name) {
          map.set(item.id, decodeHtmlEntities(item.name));
        }
      }
    }
  } catch {
    // ignore unavailable taxonomy
  }
  return map;
}

async function discoverZeroTouchSiteRecords(domain: string): Promise<{
  mode: M03WpAuditSourceMode;
  records: M03WpAuditRowDto[];
}> {
  const normDom = normalizeDomainKey(domain);
  const byUrl = new Map<string, RawAuditRecord>();
  let usedWpRest = false;

  // 1) Try WordPress Public REST paginated (Posts, Pages, Products) + Categories
  const [postCatMap, prodCatMap] = await Promise.all([
    fetchWpCategoryMap(normDom, 'categories'),
    fetchWpCategoryMap(normDom, 'product_cat'),
  ]);

  const wpTypes: Array<{ wpType: string; label: string }> = [
    { wpType: 'posts', label: 'Bài viết (Posts)' },
    { wpType: 'pages', label: 'Trang (Pages)' },
    { wpType: 'product', label: 'Sản phẩm (Products)' },
  ];

  for (const t of wpTypes) {
    for (let page = 1; page <= 8; page++) {
      const restUrl = `https://${normDom}/wp-json/wp/v2/${t.wpType}?per_page=100&page=${page}&_fields=id,link,date,title,content,categories,product_cat,yoast_head_json`;
      try {
        const { status, data } = await fetchJsonWithTimeout(restUrl, undefined, 10_000);
        if (status < 200 || status >= 300 || !Array.isArray(data) || data.length === 0) break;
        usedWpRest = true;
        for (const wpItem of data as Array<{
          link?: string;
          date?: string;
          title?: { rendered?: string };
          content?: { rendered?: string };
          categories?: number[];
          product_cat?: number[];
          yoast_head_json?: { title?: string; description?: string };
        }>) {
          if (!wpItem.link) continue;
          const cleanLink = wpItem.link.trim();
          const title = stripTags(wpItem.title?.rendered || '');
          const h1 = extractFirstH1FromHtml(wpItem.content?.rendered || '') || title;
          const catNames = (wpItem.categories || [])
            .map((id) => postCatMap.get(id))
            .filter((v): v is string => Boolean(v));
          const prodNames = (wpItem.product_cat || [])
            .map((id) => prodCatMap.get(id))
            .filter((v): v is string => Boolean(v));
          const allCats = Array.from(new Set([...catNames, ...prodNames])).join(', ');

          byUrl.set(cleanLink.toLowerCase(), {
            postType: t.label,
            title,
            permalink: cleanLink,
            publishedDate: wpItem.date ? wpItem.date.slice(0, 10) : null,
            categoriesSummary: allCats || null,
            productCategories: prodNames.join(', ') || null,
            seoTitle: wpItem.yoast_head_json?.title || null,
            h1,
            seoDescription: wpItem.yoast_head_json?.description || null,
            focusKeyword: null,
            focusKeywordSource: 'HIDDEN',
            sourceMode: 'WP_PUBLIC_REST',
          });
        }
        if (data.length < 100) break;
      } catch {
        break;
      }
    }
  }

  // 2) Read sitemap_index.xml / sitemap.xml recursively (covers manhinhled.net.vn 939 URLs + any missing WP URLs)
  const visitedSitemaps = new Set<string>();
  const sitemapQueue: string[] = [
    `https://${normDom}/sitemap_index.xml`,
    `https://${normDom}/sitemap.xml`,
  ];

  while (sitemapQueue.length > 0 && visitedSitemaps.size < 16 && byUrl.size < MAX_ROWS_PER_SITE) {
    const smUrl = sitemapQueue.shift()!;
    if (visitedSitemaps.has(smUrl)) continue;
    visitedSitemaps.add(smUrl);

    const res = await fetchTextWithTimeout(smUrl, 10_000);
    if (!res || res.status < 200 || res.status >= 300 || !res.text) continue;

    const { childSitemaps, urls } = extractSitemapLocations(res.text);
    for (const child of childSitemaps) {
      const childDom = normalizeDomainKey(child);
      if (childDom === normDom && !visitedSitemaps.has(child)) {
        sitemapQueue.push(child);
      }
    }

    for (const u of urls) {
      if (byUrl.size >= MAX_ROWS_PER_SITE) break;
      if (normalizeDomainKey(u.loc) !== normDom) continue;
      // Skip raw media/image sitemap entries if any
      if (/\.(jpg|jpeg|png|gif|webp|pdf|svg)$/i.test(u.loc)) continue;

      const key = u.loc.toLowerCase();
      if (!byUrl.has(key)) {
        byUrl.set(key, {
          postType: inferPostTypeFromUrlAndSitemap(u.loc, smUrl),
          title: '',
          permalink: u.loc,
          publishedDate: u.lastmod,
          focusKeyword: null,
          focusKeywordSource: 'HIDDEN',
          sourceMode: usedWpRest ? 'WP_PUBLIC_REST' : 'SITEMAP_HTML',
        });
      }
    }
  }

  const mode: M03WpAuditSourceMode = usedWpRest ? 'WP_PUBLIC_REST' : 'SITEMAP_HTML';
  const records = Array.from(byUrl.values()).map((r) =>
    sanitizeNormalizedRow(normDom, { ...r, sourceMode: mode }),
  );
  return { mode, records };
}

export async function prepareWpCrawlForSite(
  user: SessionUserDto,
  domainInput: string,
): Promise<{
  domain: string;
  mode: M03WpAuditSourceMode;
  totalDiscovered: number;
  alreadyCompleted: boolean;
  batchSize: number;
  message: string;
}> {
  assertMarketingEditorRole(user);
  const catalog = await getAllowedSiteCatalog();
  const normDomain = normalizeDomainKey(domainInput);
  const targetSite = catalog.find((s) => s.domain === normDomain);
  if (!targetSite) {
    throw new Error(`Website ${domainInput} không nằm trong 3 website hiện tại của công ty.`);
  }

  const cfgMap = await readStoredConfigMap();
  const siteCfg = cfgMap[targetSite.domain] || {};
  const endpointUrl = validateAllowedWpEndpointUrl(
    siteCfg.endpointUrl || '',
    targetSite.domain,
  );
  const secretToken = siteCfg.encryptedToken ? decryptSecret(siteCfg.encryptedToken) : '';

  if (secretToken) {
    try {
      const res = await syncViaCustomWpSnippet(targetSite.domain, endpointUrl, secretToken);
      await writeStoredRowsForDomain(targetSite.domain, res.rows, user.id);
      const msg = `Đồng bộ trực tiếp qua WPCode Snippet (${res.rows.length} URL, đủ 17 cột + Rank Math Focus Keyword).`;
      cfgMap[targetSite.domain] = {
        ...siteCfg,
        endpointUrl,
        lastSyncedAt: new Date().toISOString(),
        lastSyncMode: 'WP_SNIPPET',
        lastSyncStatus: res.rows.length > 0 ? 'OK' : 'ERROR',
        lastSyncMessage: msg,
        totalItems: res.rows.length,
      };
      await writeStoredConfigMap(cfgMap, user.id);
      bumpDomainRevisions(['ads', 'websites'], 'wp_audit_synced');
      return {
        domain: targetSite.domain,
        mode: 'WP_SNIPPET',
        totalDiscovered: res.rows.length,
        alreadyCompleted: true,
        batchSize: 60,
        message: msg,
      };
    } catch (err) {
      const m = err instanceof Error ? err.message : '';
      if (m !== 'WP_SNIPPET_NOT_INSTALLED') throw err;
    }
  }

  const discovered = await discoverZeroTouchSiteRecords(targetSite.domain);
  await writeCrawlQueueForDomain(targetSite.domain, discovered.records, user.id);
  await writeStoredRowsForDomain(targetSite.domain, discovered.records, user.id);

  const msg =
    discovered.records.length > 0
      ? `Đã tìm thấy ${discovered.records.length} URL (${discovered.mode}). Đang tiến hành quét HTML SEO Title/H1/Meta...`
      : `Không đọc được sitemap.xml hoặc WP REST công khai từ ${targetSite.domain}.`;

  cfgMap[targetSite.domain] = {
    ...siteCfg,
    endpointUrl,
    lastSyncedAt: new Date().toISOString(),
    lastSyncMode: discovered.mode,
    lastSyncStatus: discovered.records.length > 0 ? 'OK' : 'ERROR',
    lastSyncMessage: msg,
    totalItems: discovered.records.length,
  };
  await writeStoredConfigMap(cfgMap, user.id);
  bumpDomainRevisions(['ads', 'websites'], 'wp_audit_crawl_prepared');

  return {
    domain: targetSite.domain,
    mode: discovered.mode,
    totalDiscovered: discovered.records.length,
    alreadyCompleted: discovered.records.length === 0,
    batchSize: 60,
    message: msg,
  };
}

export async function crawlWpSiteBatch(
  user: SessionUserDto,
  domainInput: string,
  offset = 0,
  limit = 60,
): Promise<{
  domain: string;
  processed: number;
  totalDiscovered: number;
  done: boolean;
  percent: number;
  message: string;
}> {
  assertMarketingEditorRole(user);
  const catalog = await getAllowedSiteCatalog();
  const normDomain = normalizeDomainKey(domainInput);
  const targetSite = catalog.find((s) => s.domain === normDomain);
  if (!targetSite) {
    throw new Error(`Website ${domainInput} không hợp lệ.`);
  }

  const queue = await readCrawlQueueForDomain(targetSite.domain);
  const totalDiscovered = queue.length;
  if (totalDiscovered === 0) {
    return {
      domain: targetSite.domain,
      processed: 0,
      totalDiscovered: 0,
      done: true,
      percent: 100,
      message: 'Không có URL cần quét.',
    };
  }

  const safeOffset = Math.max(0, Math.min(totalDiscovered, Math.round(offset)));
  const safeLimit = Math.max(10, Math.min(100, Math.round(limit)));
  const slice = queue.slice(safeOffset, safeOffset + safeLimit);

  const CONCURRENCY = 8;
  for (let i = 0; i < slice.length; i += CONCURRENCY) {
    const chunk = slice.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async (item, idx) => {
        const qIdx = safeOffset + i + idx;
        // Skip only if we already have rich WP REST + snippet data AND html title/meta
        const head = await fetchHtmlHeadAudit(item.permalink);
        if (!head) return;

        const nextSeoTitle = head.seoTitle || item.seoTitle;
        const nextH1 = head.h1 || item.h1;
        const nextDesc = head.seoDescription ?? item.seoDescription;
        const nextTitle = nextH1 || head.seoTitle || item.title;
        const nextCategories = item.categoriesSummary || head.schemaCategory || null;
        const nextFocusKw =
          (item.focusKeywordSource === 'RANK_MATH' ? item.focusKeyword : null) ||
          head.schemaFocusKeyword ||
          head.metaKeywords ||
          item.focusKeyword ||
          null;
        const nextKwSource =
          item.focusKeyword && item.focusKeywordSource === 'RANK_MATH'
            ? ('RANK_MATH' as const)
            : head.schemaFocusKeyword
              ? ('RANK_MATH_SCHEMA' as const)
              : head.metaKeywords
                ? ('HTML_META_KEYWORDS' as const)
                : ('HIDDEN' as const);

        queue[qIdx] = sanitizeNormalizedRow(targetSite.domain, {
          postType: item.postType,
          title: nextTitle,
          permalink: item.permalink,
          publishedDate: head.publishedDate || item.publishedDate,
          categoriesSummary: nextCategories,
          productCategories: item.productCategories,
          quoteCategories: item.quoteCategories,
          focusKeyword: nextFocusKw,
          focusKeywordSource: nextKwSource,
          seoTitle: nextSeoTitle,
          h1: nextH1,
          seoDescription: nextDesc,
          sourceMode: item.sourceMode,
        });
      }),
    );
  }

  const processed = Math.min(totalDiscovered, safeOffset + slice.length);
  const done = processed >= totalDiscovered;
  const percent = totalDiscovered > 0 ? Math.round((processed / totalDiscovered) * 100) : 100;

  await writeCrawlQueueForDomain(targetSite.domain, queue, user.id);
  await writeStoredRowsForDomain(targetSite.domain, queue, user.id);

  const cfgMap = await readStoredConfigMap();
  const prev = cfgMap[targetSite.domain] || {};
  const msg = done
    ? `Đã cào trực tiếp xong ${totalDiscovered} URL từ ${targetSite.domain} (Title, H1, Meta${
        queue.some((r) => r.focusKeywordSource === 'HTML_META_KEYWORDS')
          ? ', Meta Keywords'
          : ' — Rank Math Focus Keyword tạm ẩn chờ cấp quyền Web'
      }).`
    : `Đang cào ${targetSite.domain}: ${processed}/${totalDiscovered} URL (${percent}%)...`;

  cfgMap[targetSite.domain] = {
    ...prev,
    lastSyncedAt: new Date().toISOString(),
    lastSyncStatus: 'OK',
    lastSyncMessage: msg,
    totalItems: totalDiscovered,
  };
  await writeStoredConfigMap(cfgMap, user.id);

  if (done) {
    bumpDomainRevisions(['ads', 'websites'], 'wp_audit_crawl_done');
  }

  return {
    domain: targetSite.domain,
    processed,
    totalDiscovered,
    done,
    percent,
    message: msg,
  };
}

export async function saveWpAuditSiteConfig(
  user: SessionUserDto,
  input: {
    domain: string;
    endpointUrl?: string;
    secretToken?: string;
    gsheetUrl?: string | null;
  },
): Promise<M03WpSiteConfigDto> {
  assertMarketingEditorRole(user);
  const catalog = await getAllowedSiteCatalog();
  const normDomain = normalizeDomainKey(input.domain);
  const targetSite = catalog.find((s) => s.domain === normDomain);
  if (!targetSite) {
    throw new Error(`Website ${input.domain} không nằm trong danh sách website của Toàn Trung.`);
  }

  const endpointUrl = validateAllowedWpEndpointUrl(
    input.endpointUrl || '',
    targetSite.domain,
  );

  let cleanSheetUrl: string | null = null;
  if (input.gsheetUrl && input.gsheetUrl.trim()) {
    const allowed = extractAllowedGoogleSheetExportUrl(input.gsheetUrl);
    if (!allowed) {
      throw new Error('Link Google Sheets không hợp lệ (chỉ chấp nhận URL docs.google.com/spreadsheets/d/...).');
    }
    cleanSheetUrl = input.gsheetUrl.trim();
  }

  const cfgMap = await readStoredConfigMap();
  const prev = cfgMap[targetSite.domain] || {};
  const trimmedToken = (input.secretToken || '').trim();
  const encryptedToken = trimmedToken ? encryptSecret(trimmedToken) : prev.encryptedToken;

  cfgMap[targetSite.domain] = {
    ...prev,
    endpointUrl,
    encryptedToken,
    gsheetUrl: cleanSheetUrl,
  };
  await writeStoredConfigMap(cfgMap, user.id);
  bumpDomainRevisions(['ads', 'websites'], 'wp_audit_config_saved');

  return {
    domain: targetSite.domain,
    shortName: targetSite.shortName,
    endpointUrl,
    hasSecretToken: Boolean(encryptedToken),
    gsheetUrl: cleanSheetUrl,
    lastSyncedAt: prev.lastSyncedAt || null,
    lastSyncMode: prev.lastSyncMode || null,
    lastSyncStatus: prev.lastSyncStatus || 'UNCONFIGURED',
    lastSyncMessage: prev.lastSyncMessage || null,
    totalItems: prev.totalItems || 0,
  };
}

export async function syncWpAuditForSite(
  user: SessionUserDto,
  domainInput: string,
): Promise<{
  domain: string;
  mode: M03WpAuditSourceMode;
  totalItems: number;
  message: string;
}> {
  const prep = await prepareWpCrawlForSite(user, domainInput);
  if (prep.alreadyCompleted) {
    return {
      domain: prep.domain,
      mode: prep.mode,
      totalItems: prep.totalDiscovered,
      message: prep.message,
    };
  }
  let offset = 0;
  let lastMsg = prep.message;
  while (offset < prep.totalDiscovered) {
    const batch = await crawlWpSiteBatch(user, prep.domain, offset, prep.batchSize);
    lastMsg = batch.message;
    offset = batch.processed;
    if (batch.done) break;
  }
  return {
    domain: prep.domain,
    mode: prep.mode,
    totalItems: prep.totalDiscovered,
    message: lastMsg,
  };
}

export async function syncWpAuditFromGoogleSheet(
  user: SessionUserDto,
  input: { domain?: string; gsheetUrl: string },
): Promise<{
  totalImported: number;
  byWebsite: Record<string, number>;
  message: string;
}> {
  assertMarketingEditorRole(user);
  const exportUrl = extractAllowedGoogleSheetExportUrl(input.gsheetUrl);
  if (!exportUrl) {
    throw new Error('Link Google Sheets không hợp lệ (chỉ hỗ trợ link docs.google.com/spreadsheets/d/...).');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  let buf: Buffer;
  let ct = '';
  try {
    const res = await fetch(exportUrl, { signal: controller.signal, redirect: 'follow' });
    ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok) {
      throw new Error(
        `Không tải được Google Sheet (HTTP ${res.status}). Kiểm tra quyền "Bất kỳ ai có đường liên kết đều có thể xem".`,
      );
    }
    const ab = await res.arrayBuffer();
    buf = Buffer.from(ab);
  } finally {
    clearTimeout(timer);
  }

  let parsedRows: M03WpAuditRowDto[] = [];
  const fallbackDom = normalizeDomainKey(input.domain || 'toantrung.com.vn') || 'toantrung.com.vn';
  if (ct.includes('csv') || ct.includes('text/plain')) {
    const grid = parseCsvBufferToGrid(buf);
    parsedRows = parseAuditRowsFromSheetGrid(grid, fallbackDom);
  } else {
    const sheets = parseXlsxSheetsToGrids(buf);
    for (const grid of sheets) {
      const sheetRows = parseAuditRowsFromSheetGrid(grid, fallbackDom);
      if (sheetRows.length > 0) {
        parsedRows.push(...sheetRows);
      } else {
        const sasRows = parseGscComparisonRowsFromSheetGrid(grid, fallbackDom);
        if (sasRows.length > 0) {
          await writeStoredSasRows(sasRows, user.id);
        }
      }
    }
  }

  if (parsedRows.length === 0) {
    throw new Error(
      'Không đọc được dòng dữ liệu SEO nào từ Google Sheet (cần tối thiểu cột Permalink / URL và Title).',
    );
  }

  const catalog = await getAllowedSiteCatalog();
  const allowedDomains = new Set(catalog.map((c) => c.domain));
  const grouped = new Map<string, M03WpAuditRowDto[]>();

  for (const row of parsedRows) {
    const dom = allowedDomains.has(row.website) ? row.website : fallbackDom;
    if (!allowedDomains.has(dom)) continue;
    const arr = grouped.get(dom) || [];
    arr.push({ ...row, website: dom });
    grouped.set(dom, arr);
  }

  const cfgMap = await readStoredConfigMap();
  const byWebsite: Record<string, number> = {};
  const nowIso = new Date().toISOString();

  for (const [dom, domRows] of grouped.entries()) {
    await writeStoredRowsForDomain(dom, domRows, user.id);
    byWebsite[dom] = domRows.length;
    cfgMap[dom] = {
      ...(cfgMap[dom] || {}),
      gsheetUrl: input.gsheetUrl.trim(),
      lastSyncedAt: nowIso,
      lastSyncMode: 'GSHEET_17COL',
      lastSyncStatus: 'OK',
      lastSyncMessage: `Đã nạp ${domRows.length} URL từ Google Sheet 17 cột.`,
      totalItems: domRows.length,
    };
  }
  await writeStoredConfigMap(cfgMap, user.id);
  bumpDomainRevisions(['ads', 'websites'], 'wp_audit_gsheet_synced');

  return {
    totalImported: parsedRows.length,
    byWebsite,
    message: `Đã đồng bộ thành công ${parsedRows.length} URL từ Google Sheet 17 cột.`,
  };
}

export async function pushWpAuditUrlToContentPlan(
  user: SessionUserDto,
  input: {
    website: string;
    title: string;
    permalink: string;
    focusKeyword?: string | null;
    seoTitle?: string | null;
    seoDescription?: string | null;
  },
): Promise<{ articleId: number; title: string; keyword: string }> {
  assertMarketingEditorRole(user);
  const normDom = normalizeDomainKey(input.website);
  const targetWebsite: 'toantrung.com.vn' | 'bangled.vn' | 'manhinhled.net.vn' =
    normDom === 'bangled.vn' || normDom === 'manhinhled.net.vn'
      ? normDom
      : 'toantrung.com.vn';

  const kwText = (input.focusKeyword || input.title || 'màn hình led').trim().slice(0, 120);
  const kwRecord = await createSeoKeyword(user, {
    keywordText: kwText,
    searchIntent: 'COMMERCIAL',
    targetWebsite,
  });

  const issueHints: string[] = [];
  if (!input.seoDescription || input.seoDescription.trim().length === 0) {
    issueHints.push('bổ sung Meta Description chuẩn <= 160 ký tự');
  } else if (input.seoDescription.trim().length > 160) {
    issueHints.push('rút gọn Meta Description xuống <= 160 ký tự');
  }
  const effTitleLen = (input.seoTitle || input.title || '').trim().length;
  if (effTitleLen > 60) {
    issueHints.push('tối ưu lại SEO Title gọn <= 60 ký tự');
  }
  if (!input.focusKeyword) {
    issueHints.push('xác định Focus Keyword chính cho Rank Math');
  }

  const topicFocus = `Tối ưu bài hiện có (${input.permalink}): ${
    issueHints.length > 0 ? issueHints.join(', ') : `cập nhật nội dung theo chuẩn SEO LED cho "${input.title}"`
  }`;

  const article = await generateSeoArticleDraftByAi(user, {
    keywordId: kwRecord.id,
    targetWebsite,
    topicFocus,
  });

  bumpDomainRevisions(['ads', 'seo_articles'], 'wp_audit_push_content');
  return { articleId: article.id, title: article.title, keyword: kwText };
}

export async function getWpAuditOverviewForScope(params?: {
  websiteId?: string | null;
  preset?: string | null;
  from?: string | null;
  to?: string | null;
}): Promise<M03WpAuditOverviewDto> {
  const scope = await resolveDashboardScope(params);
  const catalog = await getAllowedSiteCatalog();
  const cfgMap = await readStoredConfigMap();

  const sites: M03WpSiteConfigDto[] = catalog.map((site) => {
    const cfg = cfgMap[site.domain] || {};
    return {
      domain: site.domain,
      shortName: site.shortName,
      endpointUrl:
        cfg.endpointUrl || `https://${site.domain}/wp-json/toantrung-seo/v1/audit`,
      hasSecretToken: Boolean(cfg.encryptedToken),
      gsheetUrl: cfg.gsheetUrl || null,
      lastSyncedAt: cfg.lastSyncedAt || null,
      lastSyncMode: cfg.lastSyncMode || null,
      lastSyncStatus: cfg.lastSyncStatus || 'UNCONFIGURED',
      lastSyncMessage: cfg.lastSyncMessage || null,
      totalItems: cfg.totalItems || 0,
    };
  });

  const targetDomains = scope.selectedWebsite
    ? [normalizeDomainKey(scope.selectedWebsite.domain)]
    : catalog.map((c) => c.domain);

  const [domainRowLists, gscPair, gscDbRows, storedSasRows] = await Promise.all([
    Promise.all(targetDomains.map((dom) => readStoredRowsForDomain(dom))),
    findCachedGscComparisonPairForSites(
      scope.gscSiteUrls,
      scope.startDateStr,
      scope.endDateStr,
      scope.prevStartDateStr,
      scope.prevEndDateStr,
    ).catch(() => ({
      currentSnaps: [],
      prevSnaps: [],
      currentLabel: `${scope.startDateStr} → ${scope.endDateStr}`,
      previousLabel: `${scope.prevStartDateStr} → ${scope.prevEndDateStr}`,
      fromCacheFallback: false,
    })),
    scope.gscSiteUrls.length > 0
      ? prisma.platformDailyMetric.findMany({
          where: {
            platform: 'search_console',
            grain: 'page',
            accountPropertyId: { in: scope.gscSiteUrls },
            metricDate: { gte: scope.startDateStr, lte: scope.endDateStr },
          },
          select: {
            accountPropertyId: true,
            pageUrlRaw: true,
            clicks: true,
            impressions: true,
            avgPosition: true,
          },
        })
      : Promise.resolve([]),
    readStoredSasRows(),
  ]);
  const gscLiveSnaps = gscPair.currentSnaps;
  const gscPrevLiveSnaps = gscPair.prevSnaps;

  // Build 1-1 lookup map: `<domain>|<pathKey>` AND fallback `<pathKey>` -> GSC metrics
  const gscMap = new Map<
    string,
    { clicks: number; impressions: number; posW: number }
  >();

  const addGscPoint = (domainKey: string, rawPathOrUrl: string, clicks: number, impressions: number, avgPos: number | null) => {
    const pathKey = sanitizeLandingPageUrl(rawPathOrUrl);
    const keys = [
      domainKey ? `${domainKey}|${pathKey}` : '',
      pathKey,
    ].filter(Boolean);
    for (const k of keys) {
      const cur = gscMap.get(k) || { clicks: 0, impressions: 0, posW: 0 };
      cur.clicks += clicks;
      cur.impressions += impressions;
      if (avgPos !== null && impressions > 0) {
        cur.posW += avgPos * impressions;
      }
      gscMap.set(k, cur);
    }
  };

  const topQueryMap = new Map<string, { query: string; score: number }>();
  if (gscLiveSnaps.some((s) => s.pages.length > 0)) {
    for (const snap of gscLiveSnaps) {
      const dom = normalizeDomainKey(snap.siteUrl);
      for (const pg of snap.pages) {
        addGscPoint(dom, pg.key, pg.clicks, pg.impressions, pg.averagePosition);
      }
      for (const qp of snap.queryPages || []) {
        const pKey = sanitizeLandingPageUrl(qp.page);
        const score = (qp.clicks || 0) * 100000 + (qp.impressions || 0);
        for (const k of [dom ? `${dom}|${pKey}` : '', pKey].filter(Boolean)) {
          const prev = topQueryMap.get(k);
          if (!prev || score > prev.score) {
            topQueryMap.set(k, { query: qp.query, score });
          }
        }
      }
    }
  } else {
    for (const dbRow of gscDbRows) {
      const dom = normalizeDomainKey(dbRow.accountPropertyId);
      addGscPoint(
        dom,
        dbRow.pageUrlRaw || '/',
        dbRow.clicks || 0,
        dbRow.impressions || 0,
        dbRow.avgPosition,
      );
    }
  }

  const combinedRows: M03WpAuditRowDto[] = [];
  for (const list of domainRowLists) {
    for (const row of list) {
      const normW = normalizeDomainKey(row.website);
      const gsc = gscMap.get(`${normW}|${row.pathKey}`) || gscMap.get(row.pathKey);
      const topQ = (topQueryMap.get(`${normW}|${row.pathKey}`) || topQueryMap.get(row.pathKey))?.query || null;
      const clicks = gsc ? gsc.clicks : null;
      const impressions = gsc ? gsc.impressions : null;
      const ctrPct =
        gsc && gsc.impressions > 0
          ? Number(((gsc.clicks / gsc.impressions) * 100).toFixed(2))
          : null;
      const avgPos =
        gsc && gsc.impressions > 0 && gsc.posW > 0
          ? Number((gsc.posW / gsc.impressions).toFixed(1))
          : null;

      const focusKwSource = row.focusKeyword
        ? row.focusKeywordSource || 'RANK_MATH'
        : topQ
          ? 'GSC_TOP_QUERY'
          : 'HIDDEN';

      combinedRows.push({
        ...row,
        focusKeywordSource: focusKwSource,
        gscTopQuery: topQ,
        gscClicks: clicks,
        gscImpressions: impressions,
        gscCtrPct: ctrPct,
        gscAvgPosition: avgPos,
      });
    }
  }

  // Sort URLs with GSC traffic or SEO issues prominently, then newest published date
  combinedRows.sort((a, b) => {
    const ac = a.gscClicks ?? -1;
    const bc = b.gscClicks ?? -1;
    if (bc !== ac) return bc - ac;
    const ai = a.gscImpressions ?? -1;
    const bi = b.gscImpressions ?? -1;
    if (bi !== ai) return bi - ai;
    return (b.publishedDate || '').localeCompare(a.publishedDate || '');
  });

  const missingMetaCount = combinedRows.filter((r) => r.seoMetaStatus === 'MISSING').length;
  const longMetaCount = combinedRows.filter((r) => r.seoMetaStatus === 'TOO_LONG').length;
  const longTitleCount = combinedRows.filter((r) => r.seoTitleStatus === 'TOO_LONG').length;
  const missingFocusKwCount = combinedRows.filter((r) => !r.focusKeyword).length;
  const healthyCount = combinedRows.filter(
    (r) => r.seoTitleStatus === 'OK' && r.seoMetaStatus === 'OK',
  ).length;
  const withGscTrafficCount = combinedRows.filter((r) => (r.gscClicks ?? 0) > 0).length;

  // Build Tab 2 (SAS Query x Page 2-period comparison) directly from GSC Live or imported Sheet SAS fallback
  const hasLiveQp = gscLiveSnaps.some((s) => (s.queryPages || []).length > 0);
  let sasRowsOut: M03GscQueryPageDiffRowDto[] = [];
  let sasSource: 'GSC_LIVE' | 'GSHEET_SAS' | 'EMPTY' = 'EMPTY';

  if (hasLiveQp) {
    sasSource = 'GSC_LIVE';
    const pairMap = new Map<
      string,
      {
        website: string;
        query: string;
        page: string;
        clicksCur: number;
        imprCur: number;
        posWCur: number;
        clicksPrev: number;
        imprPrev: number;
        posWPrev: number;
      }
    >();

    for (const snap of gscLiveSnaps) {
      const dom = normalizeDomainKey(snap.siteUrl);
      for (const qp of snap.queryPages || []) {
        const cleanPath = sanitizeLandingPageUrl(qp.page);
        const fullUrl = /^https?:\/\//i.test(qp.page) ? qp.page : `https://${dom}${cleanPath}`;
        const key = `${dom}|${qp.query.toLowerCase()}|${cleanPath.toLowerCase()}`;
        const cur = pairMap.get(key) || {
          website: dom,
          query: qp.query,
          page: fullUrl,
          clicksCur: 0,
          imprCur: 0,
          posWCur: 0,
          clicksPrev: 0,
          imprPrev: 0,
          posWPrev: 0,
        };
        cur.clicksCur += qp.clicks || 0;
        cur.imprCur += qp.impressions || 0;
        if (qp.averagePosition !== null && (qp.impressions || 0) > 0) {
          cur.posWCur += qp.averagePosition * qp.impressions;
        }
        pairMap.set(key, cur);
      }
    }

    for (const prevSnap of gscPrevLiveSnaps) {
      const dom = normalizeDomainKey(prevSnap.siteUrl);
      for (const qp of prevSnap.queryPages || []) {
        const cleanPath = sanitizeLandingPageUrl(qp.page);
        const fullUrl = /^https?:\/\//i.test(qp.page) ? qp.page : `https://${dom}${cleanPath}`;
        const key = `${dom}|${qp.query.toLowerCase()}|${cleanPath.toLowerCase()}`;
        const cur = pairMap.get(key) || {
          website: dom,
          query: qp.query,
          page: fullUrl,
          clicksCur: 0,
          imprCur: 0,
          posWCur: 0,
          clicksPrev: 0,
          imprPrev: 0,
          posWPrev: 0,
        };
        cur.clicksPrev += qp.clicks || 0;
        cur.imprPrev += qp.impressions || 0;
        if (qp.averagePosition !== null && (qp.impressions || 0) > 0) {
          cur.posWPrev += qp.averagePosition * qp.impressions;
        }
        pairMap.set(key, cur);
      }
    }

    sasRowsOut = Array.from(pairMap.values())
      .map((x) => {
        const ctrCur = x.imprCur > 0 ? Number(((x.clicksCur / x.imprCur) * 100).toFixed(2)) : null;
        const ctrPrev =
          x.imprPrev > 0 ? Number(((x.clicksPrev / x.imprPrev) * 100).toFixed(2)) : null;
        const posCur =
          x.imprCur > 0 && x.posWCur > 0 ? Number((x.posWCur / x.imprCur).toFixed(2)) : null;
        const posPrev =
          x.imprPrev > 0 && x.posWPrev > 0 ? Number((x.posWPrev / x.imprPrev).toFixed(2)) : null;

        return {
          website: x.website,
          query: x.query,
          page: x.page,
          clicksCurrent: x.clicksCur,
          clicksPrevious: x.clicksPrev,
          clicksDiff: x.clicksCur - x.clicksPrev,
          impressionsCurrent: x.imprCur,
          impressionsPrevious: x.imprPrev,
          impressionsDiff: x.imprCur - x.imprPrev,
          ctrCurrentPct: ctrCur,
          ctrPreviousPct: ctrPrev,
          ctrDiffPct:
            ctrCur !== null && ctrPrev !== null ? Number((ctrCur - ctrPrev).toFixed(2)) : null,
          avgPositionCurrent: posCur,
          avgPositionPrevious: posPrev,
          avgPositionDiff:
            posCur !== null && posPrev !== null ? Number((posCur - posPrev).toFixed(2)) : null,
        };
      })
      .sort(
        (a, b) =>
          b.clicksCurrent - a.clicksCurrent ||
          b.impressionsCurrent - a.impressionsCurrent ||
          b.clicksDiff - a.clicksDiff,
      )
      .slice(0, 1200);
  } else if (storedSasRows.length > 0) {
    sasSource = 'GSHEET_SAS';
    const domainSet = new Set(targetDomains);
    sasRowsOut = storedSasRows.filter((r) => domainSet.has(normalizeDomainKey(r.website)));
  }

  return {
    sites,
    summary: {
      totalUrls: combinedRows.length,
      missingMetaCount,
      longMetaCount,
      longTitleCount,
      missingFocusKwCount,
      healthyCount,
      withGscTrafficCount,
    },
    rows: combinedRows,
    queryPageComparison: {
      currentLabel: gscPair.currentLabel,
      previousLabel: gscPair.previousLabel,
      source: sasSource,
      rows: sasRowsOut,
    },
    snippets: {
      wordpressPhp: buildWordpressAuditSnippetPhp(),
      googleAppsScript: buildGoogleAppsScriptCode(),
    },
  };
}

export async function buildWpAuditXlsxBuffer(params?: {
  websiteId?: string | null;
  preset?: string | null;
  from?: string | null;
  to?: string | null;
}): Promise<{ buffer: Buffer; filename: string }> {
  const overview = await getWpAuditOverviewForScope(params);
  const titleLabel = (st: string) =>
    st === 'MISSING' ? 'Thiếu Title' : st === 'OK' ? 'Chuẩn (<=60)' : 'Dài (>60)';
  const metaLabel = (st: string) =>
    st === 'MISSING' ? 'Thiếu Meta' : st === 'OK' ? 'Chuẩn (<=160)' : 'Dài (>160)';

  const rows = overview.rows.map((r, idx) => ({
    stt: idx + 1,
    website: r.website,
    sourceLabel: r.postType,
    postType: r.postType,
    title: r.title,
    permalink: r.permalink,
    publishedDate: r.publishedDate || '',
    categoriesSummary: r.categoriesSummary || '',
    productCategories: r.productCategories || '',
    quoteCategories: r.quoteCategories || '',
    focusKeyword:
      r.focusKeyword ||
      (r.focusKeywordSource === 'HIDDEN' || r.focusKeywordSource === 'GSC_TOP_QUERY'
        ? '(Bị Rank Math ẩn — chờ cấp quyền Web)'
        : ''),
    gscTopQuery: r.gscTopQuery || '',
    seoTitle: r.seoTitle || r.title,
    h1: r.h1 || '',
    seoDescription: r.seoDescription || '',
    seoTitleLength: r.seoTitleLength,
    seoTitleStatus: titleLabel(r.seoTitleStatus),
    seoMetaLength: r.seoMetaLength,
    seoMetaStatus: metaLabel(r.seoMetaStatus),
    gscClicks: r.gscClicks ?? '',
    gscAvgPosition: r.gscAvgPosition ?? '',
  }));

  const sasCmp = overview.queryPageComparison;
  const sasRows = (sasCmp?.rows || []).map((r) => ({
    website: r.website,
    query: r.query,
    page: r.page,
    clicksCur: r.clicksCurrent,
    clicksPrev: r.clicksPrevious,
    clicksDiff: r.clicksDiff,
    imprCur: r.impressionsCurrent,
    imprPrev: r.impressionsPrevious,
    imprDiff: r.impressionsDiff,
    ctrCur: r.ctrCurrentPct !== null ? `${r.ctrCurrentPct}%` : '',
    ctrPrev: r.ctrPreviousPct !== null ? `${r.ctrPreviousPct}%` : '',
    ctrDiff: r.ctrDiffPct !== null ? `${r.ctrDiffPct > 0 ? '+' : ''}${r.ctrDiffPct}%` : '',
    posCur: r.avgPositionCurrent ?? '',
    posPrev: r.avgPositionPrevious ?? '',
    posDiff: r.avgPositionDiff ?? '',
  }));

  const dateStamp = new Date().toISOString().slice(0, 10);
  const siteTag = (params?.websiteId || '3web').replace(/[^a-zA-Z0-9.-]/g, '_');

  const buffer = buildStandardXlsxBuffer([
    {
      name: 'Master_All_Data',
      title: `KIỂM TOÁN SEO 17 CỘT — 3 WEBSITE TOÀN TRUNG (${siteTag})`,
      subtitle: `Xuất từ CRM M03 ngày ${dateStamp} · Đối chiếu 1-1 Google Search Console`,
      kpiSummary: [
        { label: 'Tổng URL', value: overview.summary.totalUrls },
        { label: 'Thiếu Meta', value: overview.summary.missingMetaCount },
        { label: 'Title dài >60', value: overview.summary.longTitleCount },
        { label: 'Chuẩn Title & Meta', value: overview.summary.healthyCount },
      ],
      columns: [
        { header: 'STT', key: 'stt', width: 7, type: 'number' },
        { header: 'Nguồn dữ liệu', key: 'sourceLabel', width: 20, type: 'string' },
        { header: 'Post Type', key: 'postType', width: 20, type: 'string' },
        { header: 'Title', key: 'title', width: 42, type: 'string' },
        { header: 'Permalink', key: 'permalink', width: 48, type: 'string' },
        { header: 'Date', key: 'publishedDate', width: 14, type: 'string' },
        { header: 'Danh mục tổng hợp', key: 'categoriesSummary', width: 24, type: 'string' },
        { header: 'Danh mục sản phẩm', key: 'productCategories', width: 24, type: 'string' },
        { header: 'Danh mục báo giá', key: 'quoteCategories', width: 20, type: 'string' },
        { header: 'rank_math_focus_keyword', key: 'focusKeyword', width: 34, type: 'string' },
        { header: 'rank_math_title', key: 'seoTitle', width: 42, type: 'string' },
        { header: 'H1', key: 'h1', width: 38, type: 'string' },
        { header: 'rank_math_description', key: 'seoDescription', width: 50, type: 'string' },
        { header: 'Độ dài SEO Title', key: 'seoTitleLength', width: 16, type: 'number' },
        { header: 'Trạng thái SEO Title', key: 'seoTitleStatus', width: 18, type: 'string' },
        { header: 'Độ dài SEO Meta', key: 'seoMetaLength', width: 16, type: 'number' },
        { header: 'Trạng thái SEO Meta', key: 'seoMetaStatus', width: 18, type: 'string' },
        { header: 'Website', key: 'website', width: 18, type: 'string' },
        { header: 'Từ khóa Top GSC', key: 'gscTopQuery', width: 28, type: 'string' },
        { header: 'Click GSC', key: 'gscClicks', width: 12, type: 'number' },
        { header: 'Vị trí TB GSC', key: 'gscAvgPosition', width: 14, type: 'number' },
      ],
      rows,
    },
    {
      name: 'SAS_GSC_SoSanh_2Ky',
      title: `ĐỐI CHIẾU TỪ KHÓA × TRANG ĐÍCH GSC (${siteTag})`,
      subtitle: `Kỳ hiện tại: ${sasCmp?.currentLabel || '—'} · So với kỳ trước: ${sasCmp?.previousLabel || '—'}`,
      columns: [
        { header: 'Website', key: 'website', width: 18, type: 'string' },
        { header: 'Query', key: 'query', width: 34, type: 'string' },
        { header: 'Page', key: 'page', width: 48, type: 'string' },
        { header: `Clicks (${sasCmp?.currentLabel || 'Hiện tại'})`, key: 'clicksCur', width: 16, type: 'number' },
        { header: `Clicks (${sasCmp?.previousLabel || 'Kỳ trước'})`, key: 'clicksPrev', width: 16, type: 'number' },
        { header: 'Clicks Difference', key: 'clicksDiff', width: 16, type: 'number' },
        { header: `Impressions (${sasCmp?.currentLabel || 'Hiện tại'})`, key: 'imprCur', width: 18, type: 'number' },
        { header: `Impressions (${sasCmp?.previousLabel || 'Kỳ trước'})`, key: 'imprPrev', width: 18, type: 'number' },
        { header: 'Impressions Difference', key: 'imprDiff', width: 18, type: 'number' },
        { header: 'CTR (Hiện tại)', key: 'ctrCur', width: 14, type: 'string' },
        { header: 'CTR (Kỳ trước)', key: 'ctrPrev', width: 14, type: 'string' },
        { header: 'CTR Difference', key: 'ctrDiff', width: 14, type: 'string' },
        { header: 'Avg Position (Hiện tại)', key: 'posCur', width: 18, type: 'number' },
        { header: 'Avg Position (Kỳ trước)', key: 'posPrev', width: 18, type: 'number' },
        { header: 'Avg Position Difference', key: 'posDiff', width: 18, type: 'number' },
      ],
      rows: sasRows,
    },
  ]);

  return {
    buffer,
    filename: `KiemToan_SEO_${siteTag}_${dateStamp}.xlsx`,
  };
}
