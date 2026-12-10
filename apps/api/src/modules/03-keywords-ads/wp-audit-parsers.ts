import type {
  M03GscQueryPageDiffRowDto,
  M03WpAuditLengthStatus,
  M03WpAuditRowDto,
  M03WpAuditSourceMode,
  M03WpFocusKwSource,
} from '@toantrung/contracts';
import {
  normalizeDomainKey,
  sanitizeLandingPageUrl,
} from '../../core/website-catalog';

export const MAX_ROWS_PER_SITE = 1200;

export interface RawAuditRecord {
  postType?: string;
  title?: string;
  permalink?: string;
  publishedDate?: string | null;
  categoriesSummary?: string | null;
  productCategories?: string | null;
  quoteCategories?: string | null;
  focusKeyword?: string | null;
  focusKeywordSource?: M03WpFocusKwSource;
  gscTopQuery?: string | null;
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

export function decodeHtmlEntities(raw: string): string {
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

export function stripTags(html: string): string {
  return decodeHtmlEntities(String(html || '').replace(/<[^>]+>/g, ' '));
}

export function extractFirstH1FromHtml(html: string): string | null {
  const m = String(html || '').match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (!m || !m[1]) return null;
  const text = stripTags(m[1]);
  return text || null;
}

export function extractMetaDescriptionFromHtml(html: string): string | null {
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

export function extractTitleTagFromHtml(html: string): string | null {
  const m = String(html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!m || !m[1]) return null;
  const text = stripTags(m[1]);
  return text || null;
}

export function extractMetaKeywordsFromHtml(html: string): string | null {
  const m1 = String(html || '').match(
    /<meta[^>]+name=["']keywords["'][^>]+content=["']([^"']*)["'][^>]*>/i,
  );
  const m2 =
    m1 ||
    String(html || '').match(
      /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']keywords["'][^>]*>/i,
    );
  const text = m2 && m2[1] ? decodeHtmlEntities(m2[1]) : '';
  return text || null;
}

export function extractPublishedDateFromHtml(html: string): string | null {
  const m = String(html || '').match(
    /article:published_time["'][^>]*content=["'](\d{4}-\d{2}-\d{2})/i,
  );
  return m && m[1] ? m[1] : null;
}

export function extractJsonLdSeoMetaFromHtml(html: string): {
  schemaFocusKeyword: string | null;
  schemaCategory: string | null;
  publishedDate: string | null;
} {
  let schemaFocusKeyword: string | null = null;
  let schemaCategory: string | null = null;
  let publishedDate: string | null = null;

  const scripts = String(html || '').matchAll(
    /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const m of scripts) {
    if (!m[1]) continue;
    try {
      const parsed = JSON.parse(m[1].trim()) as Record<string, unknown>;
      const nodes: Array<Record<string, unknown>> = Array.isArray(parsed['@graph'])
        ? (parsed['@graph'] as Array<Record<string, unknown>>)
        : [parsed];
      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        if (!schemaFocusKeyword && node.keywords) {
          if (typeof node.keywords === 'string' && node.keywords.trim()) {
            schemaFocusKeyword = decodeHtmlEntities(node.keywords.trim());
          } else if (Array.isArray(node.keywords) && node.keywords.length > 0) {
            const joined = node.keywords
              .map((k) => String(k || '').trim())
              .filter(Boolean)
              .join(', ');
            if (joined) schemaFocusKeyword = decodeHtmlEntities(joined);
          }
        }
        if (!schemaCategory && node.articleSection) {
          if (typeof node.articleSection === 'string' && node.articleSection.trim()) {
            schemaCategory = decodeHtmlEntities(node.articleSection.trim());
          } else if (Array.isArray(node.articleSection)) {
            const joined = node.articleSection
              .map((s) => String(s || '').trim())
              .filter(Boolean)
              .join(', ');
            if (joined) schemaCategory = decodeHtmlEntities(joined);
          }
        }
        if (!publishedDate && typeof node.datePublished === 'string') {
          const dMatch = node.datePublished.match(/^(\d{4}-\d{2}-\d{2})/);
          if (dMatch) publishedDate = dMatch[1];
        }
      }
    } catch {
      // ignore malformed JSON-LD block
    }
  }

  return { schemaFocusKeyword, schemaCategory, publishedDate };
}

export function extractSitemapLocations(xmlText: string): {
  childSitemaps: string[];
  urls: Array<{ loc: string; lastmod: string | null }>;
} {
  const childSitemaps: string[] = [];
  const urls: Array<{ loc: string; lastmod: string | null }> = [];
  const text = String(xmlText || '');

  const smMatches = text.matchAll(/<sitemap\b[^>]*>([\s\S]*?)<\/sitemap>/gi);
  for (const m of smMatches) {
    const loc = (m[1].match(/<loc[^>]*>([\s\S]*?)<\/loc>/i) || [])[1]?.trim();
    if (loc && /^https?:\/\//i.test(loc)) {
      childSitemaps.push(decodeHtmlEntities(loc));
    }
  }

  const urlMatches = text.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi);
  for (const m of urlMatches) {
    const loc = (m[1].match(/<loc[^>]*>([\s\S]*?)<\/loc>/i) || [])[1]?.trim();
    if (!loc || !/^https?:\/\//i.test(loc)) continue;
    const lm = (m[1].match(/<lastmod[^>]*>([\s\S]*?)<\/lastmod>/i) || [])[1]?.trim() || null;
    urls.push({ loc: decodeHtmlEntities(loc), lastmod: lm ? lm.slice(0, 10) : null });
  }

  return { childSitemaps, urls };
}

export function inferPostTypeFromUrlAndSitemap(
  pageUrl: string,
  sitemapUrl?: string,
): string {
  const sm = (sitemapUrl || '').toLowerCase();
  const u = pageUrl.toLowerCase();
  if (sm.includes('product-sitemap') || /\/(san-pham|bang-led|man-hinh-led-|dong-ho-)/.test(u)) {
    return 'Sản phẩm (Products)';
  }
  if (
    sm.includes('page-sitemap') ||
    /\/(gioi-thieu|lien-he|chinh-sach|bao-hanh|tuyen-dung|ve-chung-toi|index\.html)(\.html)?\/?$/.test(u) ||
    new URL(pageUrl).pathname === '/'
  ) {
    return 'Trang (Pages)';
  }
  if (sm.includes('category-sitemap') || sm.includes('tag-sitemap')) {
    return 'Danh mục (Categories)';
  }
  return 'Bài viết (Posts)';
}

export function sanitizeNormalizedRow(website: string, raw: RawAuditRecord): M03WpAuditRowDto {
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
    focusKeywordSource: raw.focusKeywordSource || (focusKeyword ? 'RANK_MATH' : 'HIDDEN'),
    gscTopQuery: raw.gscTopQuery || null,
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

export function parseAuditRowsFromSheetGrid(
  grid: string[][],
  fallbackDomain: string,
): M03WpAuditRowDto[] {
  if (!Array.isArray(grid) || grid.length < 2) return [];
  const headerRow = grid[0].map((h) => String(h || '').trim().toLowerCase());
  const colIdx = (patterns: string[]) =>
    headerRow.findIndex((h) => patterns.some((p) => h === p || h.includes(p)));

  const iPostType = colIdx(['post type', 'loại trang']);
  const iSourceLabel = colIdx(['nguồn dữ liệu']);
  const iTitle = colIdx(['title']);
  const iPermalink = colIdx(['permalink', 'url', 'link']);
  const iDate = colIdx(['date', 'ngày đăng']);
  const iCatSum = colIdx(['danh mục tổng hợp', 'categories']);
  const iProdCat = colIdx(['danh mục sản phẩm', 'product categories']);
  const iQuoteCat = colIdx(['danh mục báo giá']);
  const iFocusKw = colIdx(['rank_math_focus_keyword', 'từ khóa chính', 'focus keyword', 'từ khóa trọng tâm']);
  const iSeoTitle = colIdx(['rank_math_title', 'tiêu đề', 'seo title']);
  const iH1 = colIdx(['h1']);
  const iSeoDesc = colIdx(['rank_math_description', 'mô tả', 'meta description', 'seo meta']);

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

    const rawPostType =
      (iSourceLabel >= 0 && row[iSourceLabel]) ||
      (iPostType >= 0 && row[iPostType]) ||
      'Bài viết (Posts)';

    rows.push(
      sanitizeNormalizedRow(siteDomain, {
        postType: rawPostType,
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

export function parseGscComparisonRowsFromSheetGrid(
  grid: string[][],
  fallbackDomain: string,
): M03GscQueryPageDiffRowDto[] {
  if (!Array.isArray(grid) || grid.length < 2) return [];
  const headerRow = grid[0].map((h) => String(h || '').trim().toLowerCase().replace(/\s+/g, ' '));
  const iQuery = headerRow.findIndex(
    (h) => h === 'query' || h === 'top queries' || h.includes('từ khóa'),
  );
  const iPage = headerRow.findIndex(
    (h) => h === 'page' || h === 'top pages' || h.includes('trang đích'),
  );
  if (iQuery < 0 || iPage < 0) return [];

  const clickCols = headerRow
    .map((h, i) => (h.startsWith('clicks') ? i : -1))
    .filter((i) => i >= 0);
  const imprCols = headerRow
    .map((h, i) => (h.startsWith('impressions') ? i : -1))
    .filter((i) => i >= 0);
  const ctrCols = headerRow
    .map((h, i) => (h.startsWith('ctr') ? i : -1))
    .filter((i) => i >= 0);
  const posCols = headerRow
    .map((h, i) => (h.startsWith('avg position') || h.startsWith('position') ? i : -1))
    .filter((i) => i >= 0);

  const toNum = (v: string | undefined) => {
    const n = Number(String(v || '').replace(/,/g, '.').trim());
    return Number.isFinite(n) ? n : 0;
  };
  const toCtrPct = (v: string | undefined) => {
    const raw = String(v || '').trim();
    if (!raw) return null;
    const n = Number(raw.replace('%', '').replace(/,/g, '.').trim());
    if (!Number.isFinite(n)) return null;
    return !raw.includes('%') && Math.abs(n) <= 1 ? Number((n * 100).toFixed(2)) : Number(n.toFixed(2));
  };

  const out: M03GscQueryPageDiffRowDto[] = [];
  for (let r = 1; r < grid.length && out.length < 1500; r++) {
    const row = grid[r];
    if (!row) continue;
    const query = (row[iQuery] || '').trim();
    const page = (row[iPage] || '').trim();
    if (!query || !page) continue;

    const website = /^https?:\/\//i.test(page)
      ? normalizeDomainKey(page) || fallbackDomain
      : fallbackDomain;
    const clicksCur = clickCols[0] !== undefined ? Math.round(toNum(row[clickCols[0]])) : 0;
    const clicksPrev = clickCols[1] !== undefined ? Math.round(toNum(row[clickCols[1]])) : 0;
    const clicksDiff =
      clickCols[2] !== undefined ? Math.round(toNum(row[clickCols[2]])) : clicksCur - clicksPrev;

    const imprCur = imprCols[0] !== undefined ? Math.round(toNum(row[imprCols[0]])) : 0;
    const imprPrev = imprCols[1] !== undefined ? Math.round(toNum(row[imprCols[1]])) : 0;
    const imprDiff =
      imprCols[2] !== undefined ? Math.round(toNum(row[imprCols[2]])) : imprCur - imprPrev;

    const ctrCur = ctrCols[0] !== undefined ? toCtrPct(row[ctrCols[0]]) : null;
    const ctrPrev = ctrCols[1] !== undefined ? toCtrPct(row[ctrCols[1]]) : null;
    const ctrDiff =
      ctrCols[2] !== undefined
        ? toCtrPct(row[ctrCols[2]])
        : ctrCur !== null && ctrPrev !== null
          ? Number((ctrCur - ctrPrev).toFixed(2))
          : null;

    const posCur = posCols[0] !== undefined && row[posCols[0]] ? Number(toNum(row[posCols[0]]).toFixed(2)) : null;
    const posPrev = posCols[1] !== undefined && row[posCols[1]] ? Number(toNum(row[posCols[1]]).toFixed(2)) : null;
    const posDiff =
      posCols[2] !== undefined && row[posCols[2]]
        ? Number(toNum(row[posCols[2]]).toFixed(2))
        : posCur !== null && posPrev !== null
          ? Number((posCur - posPrev).toFixed(2))
          : null;

    out.push({
      website,
      query,
      page,
      clicksCurrent: clicksCur,
      clicksPrevious: clicksPrev,
      clicksDiff,
      impressionsCurrent: imprCur,
      impressionsPrevious: imprPrev,
      impressionsDiff: imprDiff,
      ctrCurrentPct: ctrCur,
      ctrPreviousPct: ctrPrev,
      ctrDiffPct: ctrDiff,
      avgPositionCurrent: posCur,
      avgPositionPrevious: posPrev,
      avgPositionDiff: posDiff,
    });
  }
  return out;
}
