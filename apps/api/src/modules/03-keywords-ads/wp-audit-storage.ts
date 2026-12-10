import { prisma } from '@toantrung/database';
import type {
  M03GscQueryPageDiffRowDto,
  M03WpAuditRowDto,
  M03WpAuditSourceMode,
} from '@toantrung/contracts';
import { logServerEvent, summarizeError } from '../../core/logging/logger';
import { normalizeDomainKey } from '../../core/website-catalog';
import { MAX_ROWS_PER_SITE } from './wp-audit-parsers';

export const CONFIG_SETTING_KEY = 'm03_wp_audit_config_v1';
export const ROWS_KEY_PREFIX = 'm03_wp_audit_rows_v1_';
export const QUEUE_KEY_PREFIX = 'm03_wp_audit_queue_v1_';
export const SAS_COMPARISON_KEY = 'm03_wp_audit_sas_v1';

export const ACTIVE_3_COMPANY_DOMAINS = [
  { domain: 'toantrung.com.vn', shortName: 'Website Toàn Trung' },
  { domain: 'bangled.vn', shortName: 'Chuyên trang Bảng LED' },
  { domain: 'manhinhled.net.vn', shortName: 'Chuyên trang Màn hình LED' },
];

export interface StoredSiteConfig {
  endpointUrl?: string;
  encryptedToken?: string;
  gsheetUrl?: string | null;
  lastSyncedAt?: string | null;
  lastSyncMode?: M03WpAuditSourceMode | null;
  lastSyncStatus?: 'OK' | 'ERROR' | 'UNCONFIGURED';
  lastSyncMessage?: string | null;
  totalItems?: number;
}

export type StoredAuditConfigMap = Record<string, StoredSiteConfig>;

export async function getAllowedSiteCatalog(): Promise<Array<{ domain: string; shortName: string }>> {
  // Hiện tại chỉ quét 3 website chính đang hoạt động trực thuộc công ty
  return [...ACTIVE_3_COMPANY_DOMAINS];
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

export async function readStoredConfigMap(): Promise<StoredAuditConfigMap> {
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

export async function writeStoredConfigMap(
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

export async function readStoredRowsForDomain(domain: string): Promise<M03WpAuditRowDto[]> {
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

export async function writeStoredRowsForDomain(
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

export async function readCrawlQueueForDomain(domain: string): Promise<M03WpAuditRowDto[]> {
  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: `${QUEUE_KEY_PREFIX}${normalizeDomainKey(domain)}` },
    });
    if (row?.value) {
      const parsed = JSON.parse(row.value) as M03WpAuditRowDto[];
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // ignore
  }
  return [];
}

export async function writeCrawlQueueForDomain(
  domain: string,
  rows: M03WpAuditRowDto[],
  userId?: number,
): Promise<void> {
  const key = `${QUEUE_KEY_PREFIX}${normalizeDomainKey(domain)}`;
  await prisma.systemSetting.upsert({
    where: { key },
    create: {
      key,
      value: JSON.stringify(rows.slice(0, MAX_ROWS_PER_SITE)),
      updatedById: userId ?? null,
    },
    update: {
      value: JSON.stringify(rows.slice(0, MAX_ROWS_PER_SITE)),
      updatedById: userId ?? null,
    },
  });
}

export async function readStoredSasRows(): Promise<M03GscQueryPageDiffRowDto[]> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: SAS_COMPARISON_KEY } });
    if (row?.value) {
      const parsed = JSON.parse(row.value) as M03GscQueryPageDiffRowDto[];
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // ignore
  }
  return [];
}

export async function writeStoredSasRows(
  rows: M03GscQueryPageDiffRowDto[],
  userId?: number,
): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: SAS_COMPARISON_KEY },
    create: {
      key: SAS_COMPARISON_KEY,
      value: JSON.stringify(rows.slice(0, 1500)),
      updatedById: userId ?? null,
    },
    update: {
      value: JSON.stringify(rows.slice(0, 1500)),
      updatedById: userId ?? null,
    },
  });
}
