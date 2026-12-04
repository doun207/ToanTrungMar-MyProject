import { prisma } from '@toantrung/database';
import type {
  M03WpAuditLengthStatus,
  M03WpAuditOverviewDto,
  M03WpAuditRowDto,
  M03WpAuditSourceMode,
  M03WpSiteConfigDto,
  SessionUserDto,
} from '@toantrung/contracts';
import { bumpDomainRevisions } from '../../core/cache/server-data-cache';
import { encryptSecret, decryptSecret } from '../../core/security/vault';
import { logServerEvent, summarizeError } from '../../core/logging/logger';
import {
  getConfiguredWebsites,
  normalizeDomainKey,
  resolveDashboardScope,
  sanitizeLandingPageUrl,
} from '../../core/website-catalog';
import {
  extractAllowedGoogleSheetExportUrl,
  parseCsvBufferToGrid,
  parseXlsxSheetsToGrids,
} from '../../app/api/v1/ads/export/spreadsheet-parser';
import { getGscLiveSnapshotsForSites } from './gsc-live-cache.service';
import { assertMarketingEditorRole, createSeoKeyword, generateSeoArticleDraftByAi } from './service';

const CONFIG_SETTING_KEY = 'm03_wp_audit_config_v1';
const ROWS_KEY_PREFIX = 'm03_wp_audit_rows_v1_';
const MAX_ROWS_PER_SITE = 1200;
const DEFAULT_KNOWN_COMPANY_DOMAINS = [
  { domain: 'toantrung.com.vn', shortName: 'Website Toàn Trung' },
  { domain: 'bangled.vn', shortName: 'Chuyên trang Bảng LED' },
  { domain: 'manhinhled.net.vn', shortName: 'Chuyên trang Màn hình LED' },
  { domain: 'bangdientu.com.vn', shortName: 'Chuyên trang Bảng Điện Tử' },
];

interface StoredSiteConfig {
  endpointUrl?: string;
  encryptedToken?: string;
  gsheetUrl?: string | null;
  lastSyncedAt?: string | null;
  lastSyncMode?: M03WpAuditSourceMode | null;
  lastSyncStatus?: 'OK' | 'ERROR' | 'UNCONFIGURED';
  lastSyncMessage?: string | null;
  totalItems?: number;
}

type StoredAuditConfigMap = Record<string, StoredSiteConfig>;

interface RawAuditRecord {
  postType?: string;
  title?: string;
  permalink?: string;
  publishedDate?: string | null;
  categoriesSummary?: string | null;
  productCategories?: string | null;
  quoteCategories?: string | null;
  focusKeyword?: string | null;
  seoTitle?: string | null;
  h1?: string | null;
  seoDescription?: string | null;
  sourceMode?: M03WpAuditSourceMode;
}

export function computeTitleAuditStatus(titleText: string): {
  length: number;
  status: M03WpAuditLengthStatus;
} {
  const len = titleText.trim().length;
  if (len === 0) return { length: 0, status: 'MISSING' };
  if (len <= 60) return { length: len, status: 'OK' };
  return { length: len, status: 'TOO_LONG' };
}

export function computeMetaAuditStatus(metaText: string): {
  length: number;
  status: M03WpAuditLengthStatus;
} {
  const len = metaText.trim().length;
  if (len === 0) return { length: 0, status: 'MISSING' };
  if (len <= 160) return { length: len, status: 'OK' };
  return { length: len, status: 'TOO_LONG' };
}

function decodeHtmlEntities(raw: string): string {
  return String(raw || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(String(html || '').replace(/<[^>]+>/g, ' '));
}

function extractFirstH1FromHtml(html: string): string | null {
  const m = String(html || '').match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (!m || !m[1]) return null;
  const text = stripTags(m[1]);
  return text || null;
}

function extractMetaDescriptionFromHtml(html: string): string | null {
  const m1 = String(html || '').match(
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["'][^>]*>/i,
  );
  const m2 =
    m1 ||
    String(html || '').match(
      /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["'][^>]*>/i,
    );
  const text = m2 && m2[1] ? decodeHtmlEntities(m2[1]) : '';
  return text || null;
}

function extractTitleTagFromHtml(html: string): string | null {
  const m = String(html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!m || !m[1]) return null;
  const text = stripTags(m[1]);
  return text || null;
}

function sanitizeNormalizedRow(website: string, raw: RawAuditRecord): M03WpAuditRowDto {
  const title = decodeHtmlEntities(raw.title || '');
  const permalink = (raw.permalink || '').trim() || `https://${website}/`;
  const pathKey = sanitizeLandingPageUrl(permalink);
  const seoTitle = raw.seoTitle ? decodeHtmlEntities(raw.seoTitle) : null;
  const seoDescription = raw.seoDescription ? decodeHtmlEntities(raw.seoDescription) : null;
  const h1 = raw.h1 ? decodeHtmlEntities(raw.h1) : null;
  const focusKeyword = raw.focusKeyword ? decodeHtmlEntities(raw.focusKeyword) : null;

  const titleCheck = computeTitleAuditStatus(seoTitle || title);
  const metaCheck = computeMetaAuditStatus(seoDescription || '');

  return {
    website,
    postType: (raw.postType || 'Bài viết (Posts)').trim(),
    title: title || pathKey,
    permalink,
    pathKey,
    publishedDate: raw.publishedDate ? String(raw.publishedDate).trim().slice(0, 25) : null,
    categoriesSummary: raw.categoriesSummary ? decodeHtmlEntities(raw.categoriesSummary) : null,
    productCategories: raw.productCategories ? decodeHtmlEntities(raw.productCategories) : null,
    quoteCategories: raw.quoteCategories ? decodeHtmlEntities(raw.quoteCategories) : null,
    focusKeyword: focusKeyword || null,
    seoTitle: seoTitle || null,
    h1: h1 || null,
    seoDescription: seoDescription || null,
    seoTitleLength: titleCheck.length,
    seoTitleStatus: titleCheck.status,
    seoMetaLength: metaCheck.length,
    seoMetaStatus: metaCheck.status,
    sourceMode: raw.sourceMode || 'WP_SNIPPET',
    gscClicks: null,
    gscImpressions: null,
    gscCtrPct: null,
    gscAvgPosition: null,
  };
}

async function getAllowedSiteCatalog(): Promise<Array<{ domain: string; shortName: string }>> {
  const configured = await getConfiguredWebsites();
  const byDomain = new Map<string, { domain: string; shortName: string }>();
  for (const w of configured) {
    const dom = normalizeDomainKey(w.domain);
    if (!dom || dom.startsWith('ga4-')) continue;
    byDomain.set(dom, { domain: dom, shortName: w.shortName });
  }
  for (const known of DEFAULT_KNOWN_COMPANY_DOMAINS) {
    if (!byDomain.has(known.domain)) {
      byDomain.set(known.domain, known);
    }
  }
  return Array.from(byDomain.values());
}

export function validateAllowedWpEndpointUrl(
  rawUrl: string,
  expectedDomain: string,
): string {
  const trimmed = (rawUrl || '').trim();
  const defaultUrl = `https://${expectedDomain}/wp-json/toantrung-seo/v1/audit`;
  if (!trimmed) return defaultUrl;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Endpoint WordPress cho ${expectedDomain} không đúng định dạng URL.`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Endpoint WordPress bắt buộc sử dụng HTTPS để bảo mật token.');
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const target = normalizeDomainKey(expectedDomain);
  if (host !== target && !host.endsWith(`.${target}`)) {
    throw new Error(
      `Domain endpoint (${host}) không khớp website nội bộ được phép (${target}).`,
    );
  }
  if (parsed.username || parsed.password) {
    throw new Error('Không nhúng trực tiếp username/password trong URL.');
  }
  return parsed.toString();
}

async function readStoredConfigMap(): Promise<StoredAuditConfigMap> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: CONFIG_SETTING_KEY } });
    if (row?.value) {
      return JSON.parse(row.value) as StoredAuditConfigMap;
    }
  } catch (err) {
    logServerEvent('warn', 'm03.wp_audit', 'Failed to read WP audit config', summarizeError(err));
  }
  return {};
}

async function writeStoredConfigMap(
  map: StoredAuditConfigMap,
  userId?: number,
): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: CONFIG_SETTING_KEY },
    create: {
      key: CONFIG_SETTING_KEY,
      value: JSON.stringify(map),
      updatedById: userId ?? null,
    },
    update: {
      value: JSON.stringify(map),
      updatedById: userId ?? null,
    },
  });
}

async function readStoredRowsForDomain(domain: string): Promise<M03WpAuditRowDto[]> {
  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: `${ROWS_KEY_PREFIX}${normalizeDomainKey(domain)}` },
    });
    if (row?.value) {
      const parsed = JSON.parse(row.value) as M03WpAuditRowDto[];
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch (err) {
    logServerEvent('warn', 'm03.wp_audit', `Failed to read rows for ${domain}`, summarizeError(err));
  }
  return [];
}

async function writeStoredRowsForDomain(
  domain: string,
  rows: M03WpAuditRowDto[],
  userId?: number,
): Promise<void> {
  const norm = normalizeDomainKey(domain);
  const compact = rows.slice(0, MAX_ROWS_PER_SITE);
  await prisma.systemSetting.upsert({
    where: { key: `${ROWS_KEY_PREFIX}${norm}` },
    create: {
      key: `${ROWS_KEY_PREFIX}${norm}`,
      value: JSON.stringify(compact),
      updatedById: userId ?? null,
    },
    update: {
      value: JSON.stringify(compact),
      updatedById: userId ?? null,
    },
  });
}

export function buildWordpressAuditSnippetPhp(): string {
  return `<?php
/**
 * Toàn Trung M03 — SEO Audit REST Endpoint (Dán vào WPCode -> Add Snippet -> PHP Snippet -> Everywhere)
 * Trả về đủ 17 trường dữ liệu Posts + Pages + Products kèm Rank Math Focus Keyword, SEO Title, Meta Description & H1.
 * KHÔNG chứa dữ liệu khách hàng. Đổi giá trị TOANTRUNG_AUDIT_TOKEN bên dưới trước khi kích hoạt.
 */
if (!defined('TOANTRUNG_AUDIT_TOKEN')) {
    define('TOANTRUNG_AUDIT_TOKEN', 'THAY_BANG_MA_BI_MAT_CUA_BAN_32_KY_TU');
}

add_action('rest_api_init', function () {
    register_rest_route('toantrung-seo/v1', '/audit', array(
        'methods'  => 'GET',
        'permission_callback' => function ($request) {
            $provided = (string) $request->get_header('x-toantrung-token');
            if (!$provided && isset($_GET['token'])) {
                $provided = (string) $_GET['token'];
            }
            return $provided !== '' && hash_equals((string) TOANTRUNG_AUDIT_TOKEN, $provided);
        },
        'callback' => function ($request) {
            $page     = max(1, (int) $request->get_param('page'));
            $per_page = min(500, max(20, (int) ($request->get_param('per_page') ?: 250)));
            $post_types = array('post', 'page');
            if (post_type_exists('product')) {
                $post_types[] = 'product';
            }
            $query = new WP_Query(array(
                'post_type'      => $post_types,
                'post_status'    => 'publish',
                'posts_per_page' => $per_page,
                'paged'          => $page,
                'orderby'        => 'modified',
                'order'          => 'DESC',
            ));

            $type_labels = array(
                'post'    => 'Bài viết (Posts)',
                'page'    => 'Trang (Pages)',
                'product' => 'Sản phẩm (Products)',
            );
            $items = array();
            foreach ($query->posts as $p) {
                $ptype = $p->post_type;
                $cats  = wp_get_post_terms($p->ID, 'category', array('fields' => 'names'));
                $pcats = taxonomy_exists('product_cat') ? wp_get_post_terms($p->ID, 'product_cat', array('fields' => 'names')) : array();
                $all_cats = array_values(array_unique(array_merge(is_array($cats) ? $cats : array(), is_array($pcats) ? $pcats : array())));

                $focus_kw  = (string) get_post_meta($p->ID, 'rank_math_focus_keyword', true);
                $seo_title = (string) get_post_meta($p->ID, 'rank_math_title', true);
                $seo_desc  = (string) get_post_meta($p->ID, 'rank_math_description', true);

                // Bóc tách thẻ H1 thật trong nội dung (fallback về Title nếu theme render Title làm H1)
                $h1 = $p->post_title;
                if (preg_match('/<h1[^>]*>(.*?)<\\/h1>/is', (string) $p->post_content, $m)) {
                    $clean_h1 = trim(wp_strip_all_tags($m[1]));
                    if ($clean_h1 !== '') $h1 = $clean_h1;
                }

                $items[] = array(
                    'postType'          => isset($type_labels[$ptype]) ? $type_labels[$ptype] : $ptype,
                    'title'             => html_entity_decode(get_the_title($p), ENT_QUOTES, 'UTF-8'),
                    'permalink'         => get_permalink($p),
                    'publishedDate'     => get_the_date('Y-m-d', $p),
                    'categoriesSummary' => implode(', ', $all_cats),
                    'productCategories' => is_array($pcats) ? implode(', ', $pcats) : '',
                    'quoteCategories'   => '',
                    'focusKeyword'      => $focus_kw,
                    'seoTitle'          => $seo_title,
                    'h1'                => $h1,
                    'seoDescription'    => $seo_desc,
                );
            }

            return array(
                'site'       => parse_url(home_url(), PHP_URL_HOST),
                'page'       => $page,
                'perPage'    => $per_page,
                'total'      => (int) $query->found_posts,
                'totalPages' => (int) $query->max_num_pages,
                'items'      => $items,
            );
        },
    ));
});`;
}

export function buildGoogleAppsScriptCode(): string {
  return `/**
 * Google Apps Script — Tự động kéo 4 Website Toàn Trung ra Google Sheet chuẩn 17 cột
 * Mở Google Sheets -> Tiện ích mở rộng -> Apps Script -> Dán code này -> Chạy syncAllToanTrungSeoAudit()
 */
const TOANTRUNG_SITES = [
  { domain: 'toantrung.com.vn', url: 'https://toantrung.com.vn/wp-json/toantrung-seo/v1/audit', token: 'THAY_TOKEN_TOANTRUNG' },
  { domain: 'bangled.vn', url: 'https://bangled.vn/wp-json/toantrung-seo/v1/audit', token: 'THAY_TOKEN_BANGLED' },
  { domain: 'manhinhled.net.vn', url: 'https://manhinhled.net.vn/wp-json/toantrung-seo/v1/audit', token: 'THAY_TOKEN_MANHINHLED' },
  { domain: 'bangdientu.com.vn', url: 'https://bangdientu.com.vn/wp-json/toantrung-seo/v1/audit', token: 'THAY_TOKEN_BANGDIENTU' },
];

function syncAllToanTrungSeoAudit() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName('Audit SEO 4 Web') || ss.insertSheet('Audit SEO 4 Web');
  const headers = [
    'STT', 'Nguồn dữ liệu', 'Post Type', 'Title', 'Permalink', 'Date',
    'Danh mục tổng hợp', 'Danh mục sản phẩm', 'Danh mục báo giá',
    'rank_math_focus_keyword', 'rank_math_title', 'H1', 'rank_math_description',
    'Độ dài SEO Title', 'Trạng thái SEO Title', 'Độ dài SEO Meta', 'Trạng thái SEO Meta'
  ];
  const rows = [headers];
  let stt = 1;

  for (const site of TOANTRUNG_SITES) {
    let page = 1;
    let totalPages = 1;
    while (page <= totalPages && page <= 10) {
      const resp = UrlFetchApp.fetch(site.url + '?per_page=250&page=' + page, {
        headers: { 'X-ToanTrung-Token': site.token },
        muteHttpExceptions: true,
      });
      if (resp.getResponseCode() !== 200) break;
      const json = JSON.parse(resp.getContentText());
      totalPages = json.totalPages || 1;
      for (const it of (json.items || [])) {
        const effTitle = (it.seoTitle || it.title || '').trim();
        const meta = (it.seoDescription || '').trim();
        const tLen = effTitle.length;
        const mLen = meta.length;
        rows.push([
          stt++,
          it.postType || '',
          it.postType || '',
          it.title || '',
          it.permalink || '',
          it.publishedDate || '',
          it.categoriesSummary || '',
          it.productCategories || '',
          it.quoteCategories || '',
          it.focusKeyword || '',
          it.seoTitle || '',
          it.h1 || it.title || '',
          it.seoDescription || '',
          tLen,
          tLen === 0 ? 'Thiếu Title' : (tLen <= 60 ? 'Chuẩn (<=60)' : 'Dài (>60)'),
          mLen,
          mLen === 0 ? 'Thiếu Meta' : (mLen <= 160 ? 'Chuẩn (<=160)' : 'Dài (>160)'),
        ]);
      }
      page++;
    }
  }

  sheet.clearContents();
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
  sheet.setFrozenRows(1);
}`;
}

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

async function fetchHtmlHeadAudit(
  pageUrl: string,
  timeoutMs = 6_000,
): Promise<{ seoTitle: string | null; h1: string | null; seoDescription: string | null } | null> {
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
    const html = (await res.text()).slice(0, 120_000);
    return {
      seoTitle: extractTitleTagFromHtml(html),
      h1: extractFirstH1FromHtml(html),
      seoDescription: extractMetaDescriptionFromHtml(html),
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

async function syncViaPublicWpRestFallback(domain: string): Promise<M03WpAuditRowDto[]> {
  const typeEndpoints: Array<{ wpType: string; label: string }> = [
    { wpType: 'posts', label: 'Bài viết (Posts)' },
    { wpType: 'pages', label: 'Trang (Pages)' },
    { wpType: 'product', label: 'Sản phẩm (Products)' },
  ];

  const records: Array<{ raw: RawAuditRecord; needsHtmlHead: boolean }> = [];
  for (const t of typeEndpoints) {
    const restUrl = `https://${domain}/wp-json/wp/v2/${t.wpType}?per_page=100&_fields=id,link,date,title,content,yoast_head_json`;
    try {
      const { status, data } = await fetchJsonWithTimeout(restUrl, undefined, 10_000);
      if (status < 200 || status >= 300 || !Array.isArray(data)) continue;
      for (const wpItem of data as Array<{
        link?: string;
        date?: string;
        title?: { rendered?: string };
        content?: { rendered?: string };
        yoast_head_json?: { title?: string; description?: string };
      }>) {
        if (!wpItem.link) continue;
        const title = stripTags(wpItem.title?.rendered || '');
        const h1 = extractFirstH1FromHtml(wpItem.content?.rendered || '') || title;
        const yoastTitle = wpItem.yoast_head_json?.title || null;
        const yoastDesc = wpItem.yoast_head_json?.description || null;
        records.push({
          raw: {
            postType: t.label,
            title,
            permalink: wpItem.link,
            publishedDate: wpItem.date ? wpItem.date.slice(0, 10) : null,
            seoTitle: yoastTitle,
            h1,
            seoDescription: yoastDesc,
            focusKeyword: null,
            sourceMode: 'WP_PUBLIC_REST',
          },
          needsHtmlHead: !yoastDesc || !yoastTitle,
        });
      }
    } catch {
      // ignore unavailable post type
    }
  }

  // Enrich up to 40 URLs without Yoast JSON by reading public HTML <title>/<meta description>/<h1>
  const targetsToEnrich = records.filter((r) => r.needsHtmlHead && r.raw.permalink).slice(0, 40);
  const CONCURRENCY = 5;
  for (let i = 0; i < targetsToEnrich.length; i += CONCURRENCY) {
    const batch = targetsToEnrich.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (entry) => {
        if (!entry.raw.permalink) return;
        const head = await fetchHtmlHeadAudit(entry.raw.permalink);
        if (!head) return;
        if (!entry.raw.seoTitle && head.seoTitle) entry.raw.seoTitle = head.seoTitle;
        if (!entry.raw.seoDescription && head.seoDescription) {
          entry.raw.seoDescription = head.seoDescription;
        }
        if (head.h1) entry.raw.h1 = head.h1;
      }),
    );
  }

  return records.map((r) => sanitizeNormalizedRow(domain, r.raw));
}

export function parseAuditRowsFromSheetGrid(
  grid: string[][],
  fallbackDomain: string,
): M03WpAuditRowDto[] {
  if (!Array.isArray(grid) || grid.length < 2) return [];
  const headerRow = grid[0].map((h) => String(h || '').trim().toLowerCase());
  const colIdx = (patterns: string[]) =>
    headerRow.findIndex((h) => patterns.some((p) => h === p || h.includes(p)));

  const iPostType = colIdx(['post type', 'loại trang', 'nguồn dữ liệu']);
  const iTitle = colIdx(['title', 'tiêu đề']);
  const iPermalink = colIdx(['permalink', 'url', 'link']);
  const iDate = colIdx(['date', 'ngày đăng']);
  const iCatSum = colIdx(['danh mục tổng hợp', 'categories']);
  const iProdCat = colIdx(['danh mục sản phẩm', 'product categories']);
  const iQuoteCat = colIdx(['danh mục báo giá']);
  const iFocusKw = colIdx(['rank_math_focus_keyword', 'focus keyword', 'từ khóa trọng tâm']);
  const iSeoTitle = colIdx(['rank_math_title', 'seo title']);
  const iH1 = colIdx(['h1']);
  const iSeoDesc = colIdx(['rank_math_description', 'meta description', 'seo meta']);

  if (iPermalink < 0 && iTitle < 0) return [];

  const rows: M03WpAuditRowDto[] = [];
  for (let r = 1; r < grid.length && rows.length < MAX_ROWS_PER_SITE; r++) {
    const row = grid[r];
    if (!row || row.length === 0) continue;
    const permalink = iPermalink >= 0 ? (row[iPermalink] || '').trim() : '';
    const title = iTitle >= 0 ? (row[iTitle] || '').trim() : '';
    if (!permalink && !title) continue;

    let siteDomain = normalizeDomainKey(fallbackDomain);
    if (permalink && /^https?:\/\//i.test(permalink)) {
      siteDomain = normalizeDomainKey(permalink) || siteDomain;
    }

    rows.push(
      sanitizeNormalizedRow(siteDomain, {
        postType: iPostType >= 0 ? row[iPostType] : 'Bài viết (Posts)',
        title,
        permalink,
        publishedDate: iDate >= 0 ? row[iDate] || null : null,
        categoriesSummary: iCatSum >= 0 ? row[iCatSum] || null : null,
        productCategories: iProdCat >= 0 ? row[iProdCat] || null : null,
        quoteCategories: iQuoteCat >= 0 ? row[iQuoteCat] || null : null,
        focusKeyword: iFocusKw >= 0 ? row[iFocusKw] || null : null,
        seoTitle: iSeoTitle >= 0 ? row[iSeoTitle] || null : null,
        h1: iH1 >= 0 ? row[iH1] || null : null,
        seoDescription: iSeoDesc >= 0 ? row[iSeoDesc] || null : null,
        sourceMode: 'GSHEET_17COL',
      }),
    );
  }
  return rows;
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
  assertMarketingEditorRole(user);
  const catalog = await getAllowedSiteCatalog();
  const normDomain = normalizeDomainKey(domainInput);
  const targetSite = catalog.find((s) => s.domain === normDomain);
  if (!targetSite) {
    throw new Error(`Website ${domainInput} không hợp lệ.`);
  }

  const cfgMap = await readStoredConfigMap();
  const siteCfg = cfgMap[targetSite.domain] || {};
  const endpointUrl = validateAllowedWpEndpointUrl(
    siteCfg.endpointUrl || '',
    targetSite.domain,
  );
  const secretToken = siteCfg.encryptedToken ? decryptSecret(siteCfg.encryptedToken) : '';

  let rows: M03WpAuditRowDto[] = [];
  let mode: M03WpAuditSourceMode = 'WP_SNIPPET';
  let statusMsg = '';

  try {
    if (secretToken) {
      try {
        const res = await syncViaCustomWpSnippet(targetSite.domain, endpointUrl, secretToken);
        rows = res.rows;
        mode = 'WP_SNIPPET';
        statusMsg = `Đồng bộ trực tiếp qua WPCode Snippet (${rows.length} URL, đủ 17 cột + Rank Math Focus Keyword).`;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg !== 'WP_SNIPPET_NOT_INSTALLED') {
          throw err;
        }
        rows = await syncViaPublicWpRestFallback(targetSite.domain);
        mode = 'WP_PUBLIC_REST';
        statusMsg =
          rows.length > 0
            ? `Website chưa cài WPCode Snippet (404); đã tự kéo ${rows.length} URL qua WP REST công khai (chưa có rank_math_focus_keyword).`
            : 'Website chưa cài WPCode Snippet và chưa mở WP REST công khai.';
      }
    } else {
      rows = await syncViaPublicWpRestFallback(targetSite.domain);
      mode = 'WP_PUBLIC_REST';
      statusMsg =
        rows.length > 0
          ? `Đã quét nhanh ${rows.length} URL qua WP REST công khai. Hãy cài WPCode Snippet + Token để lấy thêm rank_math_focus_keyword.`
          : 'Chưa cấu hình Token WPCode và không đọc được WP REST công khai của website.';
    }

    await writeStoredRowsForDomain(targetSite.domain, rows, user.id);
    cfgMap[targetSite.domain] = {
      ...siteCfg,
      endpointUrl,
      lastSyncedAt: new Date().toISOString(),
      lastSyncMode: mode,
      lastSyncStatus: rows.length > 0 ? 'OK' : 'ERROR',
      lastSyncMessage: statusMsg,
      totalItems: rows.length,
    };
    await writeStoredConfigMap(cfgMap, user.id);
    bumpDomainRevisions(['ads', 'websites'], 'wp_audit_synced');

    return {
      domain: targetSite.domain,
      mode,
      totalItems: rows.length,
      message: statusMsg,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Đồng bộ WordPress thất bại.';
    cfgMap[targetSite.domain] = {
      ...siteCfg,
      endpointUrl,
      lastSyncedAt: new Date().toISOString(),
      lastSyncStatus: 'ERROR',
      lastSyncMessage: errMsg,
      totalItems: siteCfg.totalItems || 0,
    };
    await writeStoredConfigMap(cfgMap, user.id);
    throw err;
  }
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

  const [domainRowLists, gscLiveSnaps, gscDbRows] = await Promise.all([
    Promise.all(targetDomains.map((dom) => readStoredRowsForDomain(dom))),
    getGscLiveSnapshotsForSites(scope.gscSiteUrls, scope.startDateStr, scope.endDateStr).catch(
      () => [],
    ),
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
  ]);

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

  if (gscLiveSnaps.some((s) => s.pages.length > 0)) {
    for (const snap of gscLiveSnaps) {
      const dom = normalizeDomainKey(snap.siteUrl);
      for (const pg of snap.pages) {
        addGscPoint(dom, pg.key, pg.clicks, pg.impressions, pg.averagePosition);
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
      const gsc =
        gscMap.get(`${normalizeDomainKey(row.website)}|${row.pathKey}`) ||
        gscMap.get(row.pathKey);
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

      combinedRows.push({
        ...row,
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
    snippets: {
      wordpressPhp: buildWordpressAuditSnippetPhp(),
      googleAppsScript: buildGoogleAppsScriptCode(),
    },
  };
}
