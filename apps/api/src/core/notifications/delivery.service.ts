import * as webPushNs from 'web-push';
import * as nodemailerNs from 'nodemailer';
import { prisma } from '@toantrung/database';
import type { RoleCode } from '@toantrung/contracts';
import { decryptSecret, encryptSecret, maskSecret } from '../security/vault';
import { shouldAnonymizeLeadForRole } from '../../modules/01-leads/lead-catalog-and-helpers';

const webPush =
  (webPushNs as unknown as { default?: typeof webPushNs }).default || webPushNs;
const nodemailer =
  (nodemailerNs as unknown as { default?: typeof nodemailerNs }).default || nodemailerNs;

const VAPID_SETTING_KEY = 'notif_vapid_keys_v1';
const CONFIG_SETTING_KEY = 'notif_delivery_config_v1';
const OFFHOURS_QUEUE_KEY = 'notif_offhours_queue_v1';
const LAST_OFFLINE_TEST_KEY = 'notif_last_offline_test_v1';
const PUSH_SUB_PREFIX = 'notif_push_subs_user_';

const VN_TZ = 'Asia/Ho_Chi_Minh';
const VN_PARTS_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: VN_TZ,
  weekday: 'short',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const VN_DISPLAY_TIME_FMT = new Intl.DateTimeFormat('vi-VN', {
  timeZone: VN_TZ,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export interface NotificationDeliveryConfig {
  enabled: boolean;
  timezone: string;
  workDays: number[]; // 0=CN, 1=T2 ... 6=T7
  morningStart: string; // "08:00"
  morningEnd: string; // "12:00"
  afternoonStart: string; // "13:30"
  afternoonEnd: string; // "17:30"
  holdOffHoursPush: boolean;
  enableWebPush: boolean;
  adminReceiveAll: boolean;
  email: {
    enabled: boolean;
    smtpHost: string;
    smtpPort: number;
    smtpUser: string;
    smtpPassEncrypted: string;
    fromName: string;
    fallbackRecipient: string;
    sendInstantInWorkHours: boolean;
    sendInstant24x7: boolean;
    sendShiftDigest: boolean;
  };
  telegram: {
    enabled: boolean;
    botTokenEncrypted: string;
    defaultChatId: string;
    sendInstantInWorkHours: boolean;
    sendShiftDigest: boolean;
  };
}

export interface PublicDeliveryConfigDto {
  enabled: boolean;
  timezone: string;
  workDays: number[];
  morningStart: string;
  morningEnd: string;
  afternoonStart: string;
  afternoonEnd: string;
  holdOffHoursPush: boolean;
  enableWebPush: boolean;
  adminReceiveAll: boolean;
  isWithinBusinessHours: boolean;
  scheduleSummary: string;
  pendingOffHoursCount: number;
  email: {
    enabled: boolean;
    smtpHost: string;
    smtpPort: number;
    smtpUser: string;
    hasPassword: boolean;
    passwordPreview: string;
    fromName: string;
    fallbackRecipient: string;
    sendInstantInWorkHours: boolean;
    sendInstant24x7: boolean;
    sendShiftDigest: boolean;
  };
  telegram: {
    enabled: boolean;
    hasBotToken: boolean;
    botTokenPreview: string;
    defaultChatId: string;
    sendInstantInWorkHours: boolean;
    sendShiftDigest: boolean;
  };
  lastOfflineTest?: OfflineTestReceiptDto | null;
}

export interface OfflineTestReceiptDto {
  executedAt: string;
  vnTime: string;
  delaySeconds: number;
  notificationId: number | null;
  push: {
    enabled: boolean;
    sent: number;
    failed: number;
    errors: string[];
  };
  emails: Array<{
    to: string;
    ok: boolean;
    messageId?: string;
    response?: string;
    error?: string;
  }>;
  telegram?: {
    enabled: boolean;
    ok: boolean;
    error?: string;
  };
}

export interface StoredPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  deviceLabel?: string;
  createdAt: string;
}

export interface OffHoursQueuedItem {
  id: string;
  userId: number;
  title: string;
  summary: string;
  category: string;
  actionUrl: string;
  eventType: 'lead_new' | 'lead_transfer' | 'lead_auto' | 'broadcast' | 'other';
  createdAt: string;
}

export const DEFAULT_DELIVERY_CONFIG: NotificationDeliveryConfig = {
  enabled: true,
  timezone: VN_TZ,
  workDays: [1, 2, 3, 4, 5, 6],
  morningStart: '08:00',
  morningEnd: '12:00',
  afternoonStart: '13:30',
  afternoonEnd: '17:30',
  holdOffHoursPush: true,
  enableWebPush: true,
  adminReceiveAll: true,
  email: {
    enabled: false,
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587,
    smtpUser: '',
    smtpPassEncrypted: '',
    fromName: 'Toàn Trung CRM',
    fallbackRecipient: '',
    sendInstantInWorkHours: true,
    sendInstant24x7: true,
    sendShiftDigest: true,
  },
  telegram: {
    enabled: false,
    botTokenEncrypted: '',
    defaultChatId: '',
    sendInstantInWorkHours: true,
    sendShiftDigest: true,
  },
};

function parseHmToMinutes(hm: string, fallback: number): number {
  const m = String(hm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return fallback;
  }
  return h * 60 + min;
}

function getVnTimeParts(date: Date = new Date()) {
  const parts = VN_PARTS_FMT.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const dayOfWeek = WEEKDAY_MAP[map.weekday] ?? 1;
  const hour = Number(map.hour || '0') % 24;
  const minute = Number(map.minute || '0');
  const ymd = `${map.year}-${map.month}-${map.day}`;
  return { dayOfWeek, hour, minute, totalMinutes: hour * 60 + minute, ymd };
}

export function isWithinBusinessHours(
  date: Date,
  cfg: NotificationDeliveryConfig,
): boolean {
  if (!cfg.enabled) return true;
  const { dayOfWeek, totalMinutes } = getVnTimeParts(date);
  if (!cfg.workDays.includes(dayOfWeek)) return false;

  const mStart = parseHmToMinutes(cfg.morningStart, 8 * 60);
  const mEnd = parseHmToMinutes(cfg.morningEnd, 12 * 60);
  const aStart = parseHmToMinutes(cfg.afternoonStart, 13 * 60 + 30);
  const aEnd = parseHmToMinutes(cfg.afternoonEnd, 17 * 60 + 30);

  const inMorning = totalMinutes >= mStart && totalMinutes < mEnd;
  const inAfternoon = totalMinutes >= aStart && totalMinutes < aEnd;
  return inMorning || inAfternoon;
}

export function formatScheduleSummary(cfg: NotificationDeliveryConfig): string {
  const dayLabels: Record<number, string> = {
    1: 'T2',
    2: 'T3',
    3: 'T4',
    4: 'T5',
    5: 'T6',
    6: 'T7',
    0: 'CN',
  };
  const sorted = [...cfg.workDays].sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b));
  const dayStr =
    sorted.length === 6 && !sorted.includes(0)
      ? 'T2–T7'
      : sorted.length === 5 && !sorted.includes(0) && !sorted.includes(6)
        ? 'T2–T6'
        : sorted.map((d) => dayLabels[d] || '').filter(Boolean).join(', ');
  return `${dayStr} · ${cfg.morningStart}–${cfg.morningEnd} & ${cfg.afternoonStart}–${cfg.afternoonEnd}`;
}

export function getCurrentShiftKey(date: Date = new Date()): string {
  const { ymd, totalMinutes } = getVnTimeParts(date);
  return `${ymd}-${totalMinutes < 13 * 60 ? 'AM' : 'PM'}`;
}

const DEMO_SEED_EMAILS = new Set([
  'admin@toantrung.vn',
  'admin2@toantrung.vn',
  'admin3@toantrung.vn',
  'sales@toantrung.vn',
  'sales2@toantrung.vn',
  'sales.lead@toantrung.vn',
  'marketing@toantrung.vn',
  'mkt.lead@toantrung.vn',
  'designer@toantrung.vn',
  'ads@toantrung.vn',
  'bod@toantrung.vn',
]);

export function isNonDeliverableDemoEmail(email: string | null | undefined): boolean {
  const clean = (email || '').trim().toLowerCase();
  if (!clean || !clean.includes('@')) return true;
  if (
    clean.endsWith('.local') ||
    clean.endsWith('@example.com') ||
    clean.endsWith('@example.org') ||
    clean.endsWith('@test.local')
  ) {
    return true;
  }
  return DEMO_SEED_EMAILS.has(clean);
}

const EMAIL_SHAPE_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function parseEmailList(raw: string | string[] | null | undefined): string[] {
  const parts = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[,;\r\n]+/)
      : [];
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const part of parts) {
    const clean = String(part || '').trim();
    if (!clean || !EMAIL_SHAPE_RE.test(clean) || isNonDeliverableDemoEmail(clean)) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push(clean);
  }
  return valid;
}

export function resolveDeliverableEmailRecipients(
  users: Array<{ email?: string | null; fullName?: string | null }>,
  fallbackRecipient: string | null | undefined,
): string[] {
  const fallbackEmails = parseEmailList(fallbackRecipient);
  const seen = new Set<string>();
  const resolved: string[] = [];

  const add = (addr: string) => {
    const clean = addr.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) return;
    seen.add(key);
    resolved.push(clean);
  };

  for (const u of users) {
    const userEmail = (u.email || '').trim();
    if (userEmail && !isNonDeliverableDemoEmail(userEmail)) {
      add(userEmail);
    } else {
      for (const fb of fallbackEmails) add(fb);
    }
  }

  for (const fb of fallbackEmails) {
    add(fb);
  }

  return resolved;
}

// ---------- VAPID Key Management (Auto-provisioned once, zero manual setup) ----------

interface VapidKeysRecord {
  publicKey: string;
  privateKeyEncrypted: string;
  subject: string;
}

let cachedVapid: { publicKey: string; privateKey: string; subject: string } | null = null;

export async function getOrProvisionVapidKeys(): Promise<{
  publicKey: string;
  privateKey: string;
  subject: string;
}> {
  if (cachedVapid) return cachedVapid;

  const envPub = (process.env.WEB_PUSH_VAPID_PUBLIC_KEY || '').trim();
  const envPriv = (process.env.WEB_PUSH_VAPID_PRIVATE_KEY || '').trim();
  const envSub = (process.env.WEB_PUSH_VAPID_SUBJECT || 'mailto:admin@toantrung.com.vn').trim();
  if (envPub && envPriv) {
    cachedVapid = { publicKey: envPub, privateKey: envPriv, subject: envSub };
    webPush.setVapidDetails(envSub, envPub, envPriv);
    return cachedVapid;
  }

  const row = await prisma.systemSetting.findUnique({
    where: { key: VAPID_SETTING_KEY },
    select: { value: true },
  });
  if (row?.value) {
    try {
      const parsed = JSON.parse(row.value) as VapidKeysRecord;
      const privateKey = decryptSecret(parsed.privateKeyEncrypted);
      if (parsed.publicKey && privateKey) {
        cachedVapid = {
          publicKey: parsed.publicKey,
          privateKey,
          subject: parsed.subject || 'mailto:admin@toantrung.com.vn',
        };
        webPush.setVapidDetails(cachedVapid.subject, cachedVapid.publicKey, cachedVapid.privateKey);
        return cachedVapid;
      }
    } catch {
      // fall through and regenerate
    }
  }

  const generated = webPush.generateVAPIDKeys();
  const record: VapidKeysRecord = {
    publicKey: generated.publicKey,
    privateKeyEncrypted: encryptSecret(generated.privateKey),
    subject: 'mailto:admin@toantrung.com.vn',
  };
  await prisma.systemSetting.upsert({
    where: { key: VAPID_SETTING_KEY },
    create: { key: VAPID_SETTING_KEY, value: JSON.stringify(record) },
    update: { value: JSON.stringify(record) },
  });

  cachedVapid = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    subject: record.subject,
  };
  webPush.setVapidDetails(cachedVapid.subject, cachedVapid.publicKey, cachedVapid.privateKey);
  return cachedVapid;
}

// ---------- Delivery Config CRUD ----------

export async function getDeliveryConfig(): Promise<NotificationDeliveryConfig> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: CONFIG_SETTING_KEY },
    select: { value: true },
  });
  if (!row?.value) return DEFAULT_DELIVERY_CONFIG;
  try {
    const raw = JSON.parse(row.value) as Partial<NotificationDeliveryConfig>;
    return {
      ...DEFAULT_DELIVERY_CONFIG,
      ...raw,
      adminReceiveAll: raw.adminReceiveAll !== false,
      workDays:
        Array.isArray(raw.workDays) && raw.workDays.length > 0
          ? raw.workDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
          : DEFAULT_DELIVERY_CONFIG.workDays,
      email: {
        ...DEFAULT_DELIVERY_CONFIG.email,
        ...(raw.email || {}),
        sendInstant24x7: raw.email?.sendInstant24x7 !== false,
      },
      telegram: {
        ...DEFAULT_DELIVERY_CONFIG.telegram,
        ...(raw.telegram || {}),
      },
    };
  } catch {
    return DEFAULT_DELIVERY_CONFIG;
  }
}

export async function getLastOfflineTestReceipt(): Promise<OfflineTestReceiptDto | null> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: LAST_OFFLINE_TEST_KEY } });
    if (!row?.value) return null;
    const parsed = JSON.parse(row.value) as Partial<OfflineTestReceiptDto>;
    if (!parsed || typeof parsed !== 'object' || !parsed.executedAt) return null;
    return {
      executedAt: String(parsed.executedAt),
      vnTime: String(parsed.vnTime || ''),
      delaySeconds: Number(parsed.delaySeconds) || 15,
      notificationId: typeof parsed.notificationId === 'number' ? parsed.notificationId : null,
      push: {
        enabled: Boolean(parsed.push?.enabled),
        sent: Number(parsed.push?.sent) || 0,
        failed: Number(parsed.push?.failed) || 0,
        errors: Array.isArray(parsed.push?.errors) ? parsed.push.errors.map(String) : [],
      },
      emails: Array.isArray(parsed.emails) ? parsed.emails : [],
      telegram: parsed.telegram,
    };
  } catch {
    return null;
  }
}

export async function saveLastOfflineTestReceipt(receipt: OfflineTestReceiptDto): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: LAST_OFFLINE_TEST_KEY },
    create: { key: LAST_OFFLINE_TEST_KEY, value: JSON.stringify(receipt) },
    update: { value: JSON.stringify(receipt) },
  });
}

export async function getPublicDeliveryConfig(): Promise<PublicDeliveryConfigDto> {
  const [cfg, queue, lastOfflineTest] = await Promise.all([
    getDeliveryConfig(),
    readOffHoursQueue(),
    getLastOfflineTestReceipt(),
  ]);
  const decPass = cfg.email.smtpPassEncrypted ? decryptSecret(cfg.email.smtpPassEncrypted) : '';
  const decBot = cfg.telegram.botTokenEncrypted
    ? decryptSecret(cfg.telegram.botTokenEncrypted)
    : '';
  return {
    enabled: cfg.enabled,
    timezone: cfg.timezone,
    workDays: cfg.workDays,
    morningStart: cfg.morningStart,
    morningEnd: cfg.morningEnd,
    afternoonStart: cfg.afternoonStart,
    afternoonEnd: cfg.afternoonEnd,
    holdOffHoursPush: cfg.holdOffHoursPush,
    enableWebPush: cfg.enableWebPush,
    adminReceiveAll: cfg.adminReceiveAll,
    isWithinBusinessHours: isWithinBusinessHours(new Date(), cfg),
    scheduleSummary: formatScheduleSummary(cfg),
    pendingOffHoursCount: queue.length,
    email: {
      enabled: cfg.email.enabled,
      smtpHost: cfg.email.smtpHost,
      smtpPort: cfg.email.smtpPort,
      smtpUser: cfg.email.smtpUser,
      hasPassword: Boolean(decPass),
      passwordPreview: decPass ? maskSecret(decPass) : '',
      fromName: cfg.email.fromName,
      fallbackRecipient: cfg.email.fallbackRecipient,
      sendInstantInWorkHours: cfg.email.sendInstantInWorkHours,
      sendInstant24x7: cfg.email.sendInstant24x7,
      sendShiftDigest: cfg.email.sendShiftDigest,
    },
    telegram: {
      enabled: cfg.telegram.enabled,
      hasBotToken: Boolean(decBot),
      botTokenPreview: decBot ? maskSecret(decBot) : '',
      defaultChatId: cfg.telegram.defaultChatId,
      sendInstantInWorkHours: cfg.telegram.sendInstantInWorkHours,
      sendShiftDigest: cfg.telegram.sendShiftDigest,
    },
    lastOfflineTest,
  };
}

export async function updateDeliveryConfig(
  actorId: number,
  patch: {
    enabled?: boolean;
    workDays?: number[];
    morningStart?: string;
    morningEnd?: string;
    afternoonStart?: string;
    afternoonEnd?: string;
    holdOffHoursPush?: boolean;
    enableWebPush?: boolean;
    adminReceiveAll?: boolean;
    email?: {
      enabled?: boolean;
      smtpHost?: string;
      smtpPort?: number;
      smtpUser?: string;
      smtpPassword?: string;
      clearPassword?: boolean;
      fromName?: string;
      fallbackRecipient?: string;
      sendInstantInWorkHours?: boolean;
      sendInstant24x7?: boolean;
      sendShiftDigest?: boolean;
    };
    telegram?: {
      enabled?: boolean;
      botToken?: string;
      clearBotToken?: boolean;
      defaultChatId?: string;
      sendInstantInWorkHours?: boolean;
      sendShiftDigest?: boolean;
    };
  },
): Promise<PublicDeliveryConfigDto> {
  const current = await getDeliveryConfig();

  const nextEmailPass = patch.email?.clearPassword
    ? ''
    : patch.email?.smtpPassword && patch.email.smtpPassword.trim()
      ? encryptSecret(patch.email.smtpPassword.trim())
      : current.email.smtpPassEncrypted;

  const nextBotToken = patch.telegram?.clearBotToken
    ? ''
    : patch.telegram?.botToken && patch.telegram.botToken.trim()
      ? encryptSecret(patch.telegram.botToken.trim())
      : current.telegram.botTokenEncrypted;

  const next: NotificationDeliveryConfig = {
    enabled: patch.enabled ?? current.enabled,
    timezone: VN_TZ,
    workDays:
      Array.isArray(patch.workDays) && patch.workDays.length > 0
        ? Array.from(new Set(patch.workDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)))
        : current.workDays,
    morningStart: patch.morningStart || current.morningStart,
    morningEnd: patch.morningEnd || current.morningEnd,
    afternoonStart: patch.afternoonStart || current.afternoonStart,
    afternoonEnd: patch.afternoonEnd || current.afternoonEnd,
    holdOffHoursPush: patch.holdOffHoursPush ?? current.holdOffHoursPush,
    enableWebPush: patch.enableWebPush ?? current.enableWebPush,
    adminReceiveAll: patch.adminReceiveAll ?? current.adminReceiveAll,
    email: {
      enabled: patch.email?.enabled ?? current.email.enabled,
      smtpHost: (patch.email?.smtpHost ?? current.email.smtpHost).trim() || 'smtp.gmail.com',
      smtpPort: Number(patch.email?.smtpPort ?? current.email.smtpPort) || 587,
      smtpUser: (patch.email?.smtpUser ?? current.email.smtpUser).trim(),
      smtpPassEncrypted: nextEmailPass,
      fromName: (patch.email?.fromName ?? current.email.fromName).trim() || 'Toàn Trung CRM',
      fallbackRecipient: parseEmailList(
        patch.email?.fallbackRecipient ?? current.email.fallbackRecipient,
      )
        .join(', ')
        .slice(0, 1000),
      sendInstantInWorkHours:
        patch.email?.sendInstantInWorkHours ?? current.email.sendInstantInWorkHours,
      sendInstant24x7: patch.email?.sendInstant24x7 ?? current.email.sendInstant24x7,
      sendShiftDigest: patch.email?.sendShiftDigest ?? current.email.sendShiftDigest,
    },
    telegram: {
      enabled: patch.telegram?.enabled ?? current.telegram.enabled,
      botTokenEncrypted: nextBotToken,
      defaultChatId: (patch.telegram?.defaultChatId ?? current.telegram.defaultChatId).trim(),
      sendInstantInWorkHours:
        patch.telegram?.sendInstantInWorkHours ?? current.telegram.sendInstantInWorkHours,
      sendShiftDigest: patch.telegram?.sendShiftDigest ?? current.telegram.sendShiftDigest,
    },
  };

  await prisma.systemSetting.upsert({
    where: { key: CONFIG_SETTING_KEY },
    create: {
      key: CONFIG_SETTING_KEY,
      value: JSON.stringify(next),
      updatedById: actorId,
    },
    update: {
      value: JSON.stringify(next),
      updatedById: actorId,
    },
  });

  return getPublicDeliveryConfig();
}

// ---------- Per-User Push Subscriptions ----------

export async function getUserPushSubscriptions(userId: number): Promise<StoredPushSubscription[]> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: `${PUSH_SUB_PREFIX}${userId}` },
    select: { value: true },
  });
  if (!row?.value) return [];
  try {
    const parsed = JSON.parse(row.value) as StoredPushSubscription[];
    return Array.isArray(parsed) ? parsed.filter((s) => Boolean(s?.endpoint && s?.keys?.p256dh)) : [];
  } catch {
    return [];
  }
}

export async function saveUserPushSubscription(
  userId: number,
  sub: { endpoint: string; keys: { p256dh: string; auth: string }; deviceLabel?: string },
): Promise<StoredPushSubscription[]> {
  const existing = await getUserPushSubscriptions(userId);
  const filtered = existing.filter((s) => s.endpoint !== sub.endpoint);
  const next: StoredPushSubscription[] = [
    {
      endpoint: sub.endpoint,
      keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
      deviceLabel: (sub.deviceLabel || 'Trình duyệt').slice(0, 80),
      createdAt: new Date().toISOString(),
    },
    ...filtered,
  ].slice(0, 5);

  await prisma.systemSetting.upsert({
    where: { key: `${PUSH_SUB_PREFIX}${userId}` },
    create: {
      key: `${PUSH_SUB_PREFIX}${userId}`,
      value: JSON.stringify(next),
      updatedById: userId,
    },
    update: {
      value: JSON.stringify(next),
      updatedById: userId,
    },
  });
  return next;
}

export async function removeUserPushSubscription(
  userId: number,
  endpoint?: string,
): Promise<StoredPushSubscription[]> {
  const existing = await getUserPushSubscriptions(userId);
  const next = endpoint ? existing.filter((s) => s.endpoint !== endpoint) : [];
  await prisma.systemSetting.upsert({
    where: { key: `${PUSH_SUB_PREFIX}${userId}` },
    create: {
      key: `${PUSH_SUB_PREFIX}${userId}`,
      value: JSON.stringify(next),
      updatedById: userId,
    },
    update: {
      value: JSON.stringify(next),
      updatedById: userId,
    },
  });
  return next;
}

// ---------- Off-Hours Queue Storage ----------

async function readOffHoursQueue(): Promise<OffHoursQueuedItem[]> {
  const row = await prisma.systemSetting.findUnique({
    where: { key: OFFHOURS_QUEUE_KEY },
    select: { value: true },
  });
  if (!row?.value) return [];
  try {
    const parsed = JSON.parse(row.value) as OffHoursQueuedItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeOffHoursQueue(items: OffHoursQueuedItem[]): Promise<void> {
  const trimmed = items.slice(-300);
  await prisma.systemSetting.upsert({
    where: { key: OFFHOURS_QUEUE_KEY },
    create: { key: OFFHOURS_QUEUE_KEY, value: JSON.stringify(trimmed) },
    update: { value: JSON.stringify(trimmed) },
  });
}

// ---------- Low-Level Channel Senders ----------

export async function sendWebPushToUser(
  userId: number,
  payload: { title: string; body: string; url: string; tag?: string },
): Promise<{ sent: number; failed: number; errors: string[] }> {
  const subs = await getUserPushSubscriptions(userId);
  if (subs.length === 0) return { sent: 0, failed: 0, errors: [] };

  await getOrProvisionVapidKeys();

  const bodyJson = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || '/leads',
    tag: payload.tag || `toantrung-${Date.now()}`,
  });

  let sent = 0;
  let failed = 0;
  const errors: string[] = [];
  const expiredEndpoints: string[] = [];

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webPush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          bodyJson,
          { TTL: 12 * 3600, urgency: 'high' },
        );
        sent += 1;
      } catch (err: unknown) {
        failed += 1;
        errors.push(err instanceof Error ? err.message : String(err));
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.push(sub.endpoint);
        }
      }
    }),
  );

  if (expiredEndpoints.length > 0) {
    const remaining = subs.filter((s) => !expiredEndpoints.includes(s.endpoint));
    await prisma.systemSetting.upsert({
      where: { key: `${PUSH_SUB_PREFIX}${userId}` },
      create: { key: `${PUSH_SUB_PREFIX}${userId}`, value: JSON.stringify(remaining) },
      update: { value: JSON.stringify(remaining) },
    });
  }

  return { sent, failed, errors };
}

export async function sendTelegramAlert(
  cfg: NotificationDeliveryConfig,
  textHtml: string,
  chatIdOverride?: string,
): Promise<{ ok: boolean; error?: string }> {
  const token = cfg.telegram.botTokenEncrypted
    ? decryptSecret(cfg.telegram.botTokenEncrypted)
    : '';
  const chatId = (chatIdOverride || cfg.telegram.defaultChatId || '').trim();
  if (!token || !chatId) {
    return { ok: false, error: 'Chưa cấu hình Bot Token hoặc Chat ID Telegram.' };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: textHtml,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      return { ok: false, error: `Telegram lỗi (${res.status}): ${errText.slice(0, 160)}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Lỗi kết nối Telegram API.',
    };
  }
}

export async function sendEmailAlert(
  cfg: NotificationDeliveryConfig,
  toEmail: string,
  subject: string,
  html: string,
): Promise<{ ok: boolean; recipient?: string; messageId?: string; response?: string; error?: string }> {
  const smtpUser = cfg.email.smtpUser.trim();
  const smtpPass = cfg.email.smtpPassEncrypted
    ? decryptSecret(cfg.email.smtpPassEncrypted).replace(/\s+/g, '')
    : '';
  const recipient = (toEmail || cfg.email.fallbackRecipient || smtpUser).trim();
  if (!smtpUser || !smtpPass || !recipient) {
    return {
      ok: false,
      recipient,
      error: 'Chưa cấu hình đầy đủ tài khoản Gmail SMTP / App Password.',
    };
  }
  const plainText = html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  try {
    const transporter = nodemailer.createTransport({
      host: cfg.email.smtpHost || 'smtp.gmail.com',
      port: cfg.email.smtpPort || 587,
      secure: (cfg.email.smtpPort || 587) === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    const info = await transporter.sendMail({
      from: {
        name: (cfg.email.fromName || 'Toàn Trung CRM').trim(),
        address: smtpUser,
      },
      to: recipient,
      subject,
      text: plainText,
      html,
    });
    return {
      ok: true,
      recipient,
      messageId: typeof info.messageId === 'string' ? info.messageId : undefined,
      response: typeof info.response === 'string' ? info.response : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      recipient,
      error: err instanceof Error ? err.message : 'Không thể gửi Email qua SMTP.',
    };
  }
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildAbsoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const rawBase =
    process.env.PUBLIC_WEBHOOK_BASE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'http://localhost:3000';
  const base = rawBase.trim().replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

// ---------- High-Level Dispatcher (Respects Business Hours, Preserves Lead Realtime!) ----------

function buildInstantEmailHtml(params: {
  category: string;
  title: string;
  summary: string;
  timeStr: string;
  fullUrl: string;
  offHoursNote?: boolean;
}): string {
  return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:16px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;">
      <div style="font-size:12px;color:#1e3a8a;font-weight:700;text-transform:uppercase;">Toàn Trung CRM · ${escapeHtml(params.category)}</div>
      <h2 style="margin:8px 0;font-size:17px;color:#0f172a;">${escapeHtml(params.title)}</h2>
      <p style="font-size:14px;color:#334155;line-height:1.5;">${escapeHtml(params.summary)}</p>
      ${
        params.offHoursNote
          ? '<p style="font-size:12px;color:#b45309;background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:8px 10px;">Phát sinh ngoài giờ hành chính — hệ thống đã tự động ghi nhận vào <strong>Bảng Việc Đầu Ca</strong> và sẽ nhắc lại đúng giờ vào ca.</p>'
          : ''
      }
      <p style="font-size:12px;color:#64748b;">Thời điểm phát sinh (realtime): <strong>${escapeHtml(params.timeStr)}</strong></p>
      <a href="${escapeHtml(params.fullUrl)}" style="display:inline-block;margin-top:10px;padding:10px 18px;background:#1e3a8a;color:#fff;text-decoration:none;border-radius:8px;font-weight:700;font-size:13px;">Mở xử lý ngay →</a>
    </div>`;
}

export async function resolveRecipientsWithAdmin(
  baseUserIds: number[],
  existingCfg?: NotificationDeliveryConfig,
): Promise<{ userIds: number[]; cfg: NotificationDeliveryConfig }> {
  const cfg = existingCfg || (await getDeliveryConfig());
  const idSet = new Set(baseUserIds.filter((id) => Number.isInteger(id) && id > 0));
  if (cfg.adminReceiveAll !== false) {
    const admins = await prisma.user.findMany({
      where: { isActive: true, role: { roleCode: 'ADMIN' } },
      select: { id: true },
      take: 10,
    });
    for (const admin of admins) idSet.add(admin.id);
  }
  return { userIds: Array.from(idSet), cfg };
}

export async function dispatchExternalNotification(params: {
  userIds: number[];
  title: string;
  summary: string;
  category?: string;
  actionUrl?: string;
  eventType?: OffHoursQueuedItem['eventType'];
  occurredAt?: Date;
}): Promise<void> {
  try {
    const { userIds: uniqueUserIds, cfg } = await resolveRecipientsWithAdmin(params.userIds);
    if (uniqueUserIds.length === 0) return;

    const now = params.occurredAt || new Date();
    const inWorkHours = isWithinBusinessHours(now, cfg);
    const actionUrl = params.actionUrl || '/leads';
    const category = params.category || 'Lead';
    const eventType = params.eventType || 'lead_new';
    const fullUrl = buildAbsoluteUrl(actionUrl);
    const timeStr = VN_DISPLAY_TIME_FMT.format(now);

    // Ngoài giờ hành chính -> giữ Web Push vào hàng đợi đầu ca, nhưng nếu bật Email 24/7 vẫn bắn thẳng vào Gmail ngay!
    // (Lưu ý: Lead & Notification DB vẫn lưu chính xác 100% thời gian realtime thực tế.)
    if (cfg.enabled && cfg.holdOffHoursPush && !inWorkHours) {
      const queue = await readOffHoursQueue();
      const iso = now.toISOString();
      for (const uid of uniqueUserIds) {
        queue.push({
          id: `${uid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          userId: uid,
          title: params.title,
          summary: params.summary,
          category,
          actionUrl,
          eventType,
          createdAt: iso,
        });
      }
      await writeOffHoursQueue(queue);

      if (cfg.email.enabled && cfg.email.sendInstant24x7 !== false) {
        const users = await prisma.user.findMany({
          where: { id: { in: uniqueUserIds }, isActive: true },
          select: { id: true, email: true, fullName: true },
        });
        const targetEmails = resolveDeliverableEmailRecipients(users, cfg.email.fallbackRecipient);
        if (targetEmails.length > 0) {
          const html = buildInstantEmailHtml({
            category,
            title: params.title,
            summary: params.summary,
            timeStr,
            fullUrl,
            offHoursNote: true,
          });
          await Promise.allSettled(
            targetEmails.map((targetEmail) =>
              sendEmailAlert(cfg, targetEmail, `[Toàn Trung CRM] ${params.title}`, html),
            ),
          );
        }
      }
      return;
    }

    // Trong giờ hành chính -> đẩy thông báo ngay qua Web Push + Telegram + Email (nếu đã bật)
    if (cfg.enableWebPush) {
      await Promise.allSettled(
        uniqueUserIds.map((uid) =>
          sendWebPushToUser(uid, {
            title: params.title,
            body: params.summary,
            url: actionUrl,
            tag: `${eventType}-${uid}`,
          }),
        ),
      );
    }

    if (cfg.telegram.enabled && cfg.telegram.sendInstantInWorkHours) {
      const tgText = [
        `🔔 <b>${escapeHtml(params.title)}</b>`,
        escapeHtml(params.summary),
        `🕒 <i>${timeStr}</i> · <a href="${escapeHtml(fullUrl)}">Mở trên CRM →</a>`,
      ].join('\n');
      await sendTelegramAlert(cfg, tgText);
    }

    if (cfg.email.enabled && (cfg.email.sendInstantInWorkHours || cfg.email.sendInstant24x7)) {
      const users = await prisma.user.findMany({
        where: { id: { in: uniqueUserIds }, isActive: true },
        select: { id: true, email: true, fullName: true },
      });
      const targetEmails = resolveDeliverableEmailRecipients(users, cfg.email.fallbackRecipient);
      if (targetEmails.length > 0) {
        const html = buildInstantEmailHtml({
          category,
          title: params.title,
          summary: params.summary,
          timeStr,
          fullUrl,
        });
        await Promise.allSettled(
          targetEmails.map((targetEmail) =>
            sendEmailAlert(cfg, targetEmail, `[Toàn Trung CRM] ${params.title}`, html),
          ),
        );
      }
    }
  } catch {
    // External notification delivery must never break core CRM mutations
  }
}

// ---------- Shift-Start Flush (Gửi bản tin gom đầu ca cho mọi việc chạy ngầm ngoài giờ) ----------

export async function flushOffHoursDigestIfDue(force = false): Promise<{
  flushedUsers: number;
  flushedItems: number;
  skippedReason?: string;
}> {
  const cfg = await getDeliveryConfig();
  if (!force && !isWithinBusinessHours(new Date(), cfg)) {
    return {
      flushedUsers: 0,
      flushedItems: 0,
      skippedReason: 'Đang ngoài giờ hành chính — giữ lại chờ tới giờ vào ca.',
    };
  }

  const queue = await readOffHoursQueue();
  if (queue.length === 0) {
    return { flushedUsers: 0, flushedItems: 0, skippedReason: 'Không có thông báo tồn ngoài giờ.' };
  }

  // Xóa hàng đợi trước để tránh bắn trùng nếu 2 tiến trình gọi cùng lúc
  await writeOffHoursQueue([]);

  const byUser = new Map<number, OffHoursQueuedItem[]>();
  for (const item of queue) {
    const arr = byUser.get(item.userId) || [];
    arr.push(item);
    byUser.set(item.userId, arr);
  }

  const userIds = Array.from(byUser.keys());
  const users = await prisma.user.findMany({
    where: { id: { in: userIds }, isActive: true },
    select: { id: true, email: true, fullName: true },
  });
  const userMap = new Map(users.map((u) => [u.id, u]));

  const digestByEmail = new Map<
    string,
    { label: string; itemsById: Map<string, OffHoursQueuedItem> }
  >();

  for (const [uid, items] of byUser.entries()) {
    const u = userMap.get(uid);
    const leadCount = items.filter((i) => i.eventType !== 'broadcast').length;
    const title = `☀️ Đầu ca làm việc: Có ${items.length} thông báo phát sinh ngoài giờ`;
    const body =
      leadCount > 0
        ? `Gồm ${leadCount} việc Lead / bàn giao mới chưa xử lý. Bấm để mở Bảng việc đầu ca.`
        : items[0]?.summary || 'Bấm để xem chi tiết các thông báo phát sinh ngoài giờ.';

    if (cfg.enableWebPush) {
      await sendWebPushToUser(uid, {
        title,
        body,
        url: '/sales?briefing=1',
        tag: `shift-digest-${uid}`,
      }).catch(() => null);
    }

    if (cfg.email.enabled && cfg.email.sendShiftDigest) {
      const recipients = resolveDeliverableEmailRecipients(
        u ? [u] : [],
        cfg.email.fallbackRecipient,
      );
      for (const emailAddr of recipients) {
        const key = emailAddr.toLowerCase();
        const entry = digestByEmail.get(key) || {
          label:
            u && !isNonDeliverableDemoEmail(u.email) && u.email?.toLowerCase() === key
              ? u.fullName
              : 'Quản trị / Team Kinh doanh',
          itemsById: new Map<string, OffHoursQueuedItem>(),
        };
        for (const it of items) {
          const dedupKey = `${it.eventType}|${it.title}|${it.summary}`;
          if (!entry.itemsById.has(dedupKey)) {
            entry.itemsById.set(dedupKey, it);
          }
        }
        digestByEmail.set(key, entry);
      }
    }
  }

  if (cfg.email.enabled && cfg.email.sendShiftDigest && digestByEmail.size > 0) {
    await Promise.allSettled(
      Array.from(digestByEmail.entries()).map(([recipient, entry]) => {
        const itemsList = Array.from(entry.itemsById.values());
        const title = `☀️ Đầu ca làm việc: Có ${itemsList.length} thông báo phát sinh ngoài giờ`;
        const listHtml = itemsList
          .slice(0, 20)
          .map((it) => {
            const t = VN_DISPLAY_TIME_FMT.format(new Date(it.createdAt));
            return `<li style="margin-bottom:8px;"><strong>${escapeHtml(it.title)}</strong> <span style="color:#64748b;font-size:12px;">(${t})</span><br/><span style="color:#334155;font-size:13px;">${escapeHtml(it.summary)}</span></li>`;
          })
          .join('');
        const html = `
          <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:18px;border:1px solid #e2e8f0;border-radius:12px;">
            <h2 style="margin:0 0 8px;color:#0f275c;font-size:18px;">☀️ Chào đầu ca ${escapeHtml(entry.label)}!</h2>
            <p style="font-size:14px;color:#334155;">Trong thời gian ngoài giờ hành chính có <strong>${itemsList.length}</strong> thông báo/Lead phát sinh đang chờ xử lý:</p>
            <ul style="padding-left:18px;color:#0f172a;">${listHtml}</ul>
            <a href="${escapeHtml(buildAbsoluteUrl('/sales?briefing=1'))}" style="display:inline-block;margin-top:12px;padding:10px 18px;background:#1e3a8a;color:#fff;text-decoration:none;border-radius:8px;font-weight:700;font-size:13px;">Mở Bảng Việc Đầu Ca →</a>
          </div>`;
        return sendEmailAlert(cfg, recipient, `[Toàn Trung CRM] ${title}`, html);
      }),
    );
  }

  if (cfg.telegram.enabled && cfg.telegram.sendShiftDigest) {
    const topLines = queue
      .slice(0, 12)
      .map((it) => {
        const t = VN_DISPLAY_TIME_FMT.format(new Date(it.createdAt));
        return `• <b>${escapeHtml(it.title)}</b> (${t})\n  ${escapeHtml(it.summary)}`;
      })
      .join('\n');
    const tgText = [
      `☀️ <b>TỔNG HỢP VIỆC NGOÀI GIỜ ĐẦU CA (${queue.length} mục)</b>`,
      topLines,
      queue.length > 12 ? `... và ${queue.length - 12} mục khác.` : '',
      `<a href="${escapeHtml(buildAbsoluteUrl('/sales?briefing=1'))}">Mở CRM xử lý ngay →</a>`,
    ]
      .filter(Boolean)
      .join('\n');
    await sendTelegramAlert(cfg, tgText).catch(() => null);
  }

  return { flushedUsers: byUser.size, flushedItems: queue.length };
}

// Background 60s ticker (singleton across hot reloads) to auto-flush off-hours queue at shift start
const globalTicker = globalThis as unknown as { __ttShiftFlushTickerStarted?: boolean };
export function ensureShiftFlushTicker(): void {
  if (globalTicker.__ttShiftFlushTickerStarted) return;
  globalTicker.__ttShiftFlushTickerStarted = true;
  const timer = setInterval(() => {
    void flushOffHoursDigestIfDue(false).catch(() => null);
  }, 60_000);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
}

// ---------- Shift Catch-Up Briefing Payload (For Logged-In User) ----------

export interface ShiftBriefingLeadItem {
  id: number;
  leadCode: string;
  version: number;
  customerLabel: string;
  phone: string;
  projectName: string | null;
  sourceWebsite: string | null;
  createdAt: string;
  isOffHours: boolean;
  isHandover: boolean;
  handoverNote: string | null;
}

export interface ShiftBriefingNotificationItem {
  id: number;
  title: string;
  summary: string;
  category: string;
  actionUrl: string | null;
  createdAt: string;
  isOffHours: boolean;
}

export interface ShiftBriefingDto {
  shiftKey: string;
  isWithinBusinessHours: boolean;
  scheduleSummary: string;
  totalPendingCount: number;
  offHoursCount: number;
  overdueQuotesCount?: number;
  missingWebsiteCount?: number;
  pendingDesignCount?: number;
  unreceivedLeads: ShiftBriefingLeadItem[];
  pendingHandovers: ShiftBriefingLeadItem[];
  unreadNotifications: ShiftBriefingNotificationItem[];
}

export async function getShiftBriefingForUser(
  userId: number,
  roleCode: RoleCode,
): Promise<ShiftBriefingDto> {
  ensureShiftFlushTicker();
  const cfg = await getDeliveryConfig();
  const now = new Date();
  const inWorkHours = isWithinBusinessHours(now, cfg);

  // Nếu đang trong giờ hành chính và còn tồn queue ngoài giờ -> tự flush luôn không bỏ sót
  if (inWorkHours) {
    void flushOffHoursDigestIfDue(false).catch(() => null);
  }

  const isAdminMonitor = roleCode === 'ADMIN' && cfg.adminReceiveAll !== false;
  const canSeeAllLeads = isAdminMonitor || ['ADMIN', 'BOD', 'SALES_LEAD'].includes(roleCode);
  const canSeeOwnLeads = ['SALES', 'SALES_LEAD', 'ADMIN', 'BOD', 'MKT_LEAD'].includes(roleCode);

  type BriefingRawLead = {
    id: number;
    leadCode: string;
    version: number;
    companyName: string | null;
    contactName: string | null;
    phone: string;
    projectName: string | null;
    sourceWebsite: string | null;
    createdAt: Date;
    assignedSalesId: number | null;
    receivedAt: Date | null;
    receivedByUserId: number | null;
    activities: Array<{
      toSalesId: number | null;
      note: string | null;
      transferReason: string | null;
      createdAt: Date;
    }>;
  };

  const isAnonymized = shouldAnonymizeLeadForRole(roleCode);
  const canSeeMktMissingWeb = ['MKT_STAFF', 'MKT_LEAD', 'ADS', 'ADMIN', 'BOD'].includes(roleCode);
  const canSeeAllDesign = ['DESIGNER', 'ADMIN', 'BOD', 'SALES_LEAD', 'MKT_LEAD'].includes(roleCode);
  const canSeeOwnDesign = canSeeAllDesign || ['SALES', 'MKT_STAFF'].includes(roleCode);
  const quoteOverdueCutoff = new Date(now.getTime() - 7 * 86400_000);

  const [
    rawUnreceived,
    rawPendingReassign,
    rawUnreadNotifs,
    overdueQuotesCount,
    missingWebsiteCount,
    pendingDesignCount,
  ] = await Promise.all([
    canSeeOwnLeads
      ? (prisma.lead.findMany({
          where: {
            isSpam: false,
            receivedAt: null,
            pipelineStatus: { notIn: ['won', 'lost'] },
            ...(canSeeAllLeads
              ? {}
              : {
                  OR: [{ assignedSalesId: userId }, { assignedSalesId: null }],
                }),
          },
          orderBy: { createdAt: 'desc' },
          take: 30,
          select: {
            id: true,
            leadCode: true,
            version: true,
            companyName: true,
            contactName: true,
            phone: true,
            projectName: true,
            sourceWebsite: true,
            createdAt: true,
            assignedSalesId: true,
            receivedAt: true,
            receivedByUserId: true,
            activities: {
              where: { actionType: 'reassign_sales' },
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: { toSalesId: true, note: true, transferReason: true, createdAt: true },
            },
          },
        }) as Promise<BriefingRawLead[]>)
      : Promise.resolve([] as BriefingRawLead[]),
    canSeeOwnLeads
      ? (prisma.lead.findMany({
          where: isAdminMonitor
            ? {
                isSpam: false,
                pipelineStatus: { notIn: ['won', 'lost'] },
                assignedSalesId: { not: null },
                activities: {
                  some: {
                    actionType: 'reassign_sales',
                  },
                },
              }
            : {
                isSpam: false,
                pipelineStatus: { notIn: ['won', 'lost'] },
                assignedSalesId: userId,
                receivedAt: { not: null },
                OR: [{ receivedByUserId: null }, { receivedByUserId: { not: userId } }],
                activities: {
                  some: {
                    actionType: 'reassign_sales',
                    toSalesId: userId,
                  },
                },
              },
          orderBy: { updatedAt: 'desc' },
          take: isAdminMonitor ? 30 : 20,
          select: {
            id: true,
            leadCode: true,
            version: true,
            companyName: true,
            contactName: true,
            phone: true,
            projectName: true,
            sourceWebsite: true,
            createdAt: true,
            assignedSalesId: true,
            receivedAt: true,
            receivedByUserId: true,
            activities: {
              where: { actionType: 'reassign_sales' },
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: { toSalesId: true, note: true, transferReason: true, createdAt: true },
            },
          },
        }) as Promise<BriefingRawLead[]>)
      : Promise.resolve([] as BriefingRawLead[]),
    prisma.notification.findMany({
      where: { userId, isRead: false },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        title: true,
        summary: true,
        category: true,
        actionUrl: true,
        createdAt: true,
      },
    }),
    canSeeOwnLeads
      ? prisma.lead.count({
          where: {
            isSpam: false,
            pipelineStatus: 'quote_sent',
            quoteRespondedAt: null,
            firstQuoteSentAt: { lte: quoteOverdueCutoff },
            ...(canSeeAllLeads ? {} : { assignedSalesId: userId }),
          },
        })
      : Promise.resolve(0),
    canSeeMktMissingWeb
      ? prisma.lead.count({
          where: {
            isSpam: false,
            OR: [{ sourceWebsite: null }, { sourceWebsite: '' }],
          },
        })
      : Promise.resolve(0),
    canSeeOwnDesign
      ? prisma.designRequest.count({
          where: {
            designStatus: { in: ['pending', 'ai_drafting', 'revision_needed'] },
            ...(canSeeAllDesign
              ? {}
              : {
                  OR: [{ assignedDesignerId: userId }, { requestedBySalesId: userId }],
                }),
          },
        })
      : Promise.resolve(0),
  ]);

  const filteredPendingReassign = isAdminMonitor
    ? rawPendingReassign.filter(
        (l) =>
          l.receivedAt === null ||
          l.receivedByUserId === null ||
          l.receivedByUserId !== l.assignedSalesId,
      )
    : rawPendingReassign;

  const seenLeadIds = new Set<number>();
  const combinedCandidateLeads: BriefingRawLead[] = [];
  for (const l of [...filteredPendingReassign, ...rawUnreceived]) {
    if (seenLeadIds.has(l.id)) continue;
    seenLeadIds.add(l.id);
    combinedCandidateLeads.push(l);
  }

  const pendingHandovers: ShiftBriefingLeadItem[] = [];
  const unreceivedLeads: ShiftBriefingLeadItem[] = [];

  for (const l of combinedCandidateLeads) {
    const latestTransfer = l.activities[0];
    const isHandover = Boolean(
      latestTransfer &&
        (isAdminMonitor
          ? l.receivedAt === null ||
            l.receivedByUserId === null ||
            l.receivedByUserId !== l.assignedSalesId
          : latestTransfer.toSalesId === userId || l.assignedSalesId === userId),
    );
    const refTimestamp = isHandover && latestTransfer?.createdAt ? latestTransfer.createdAt : l.createdAt;
    const rawNote = latestTransfer?.transferReason || latestTransfer?.note || null;
    const item: ShiftBriefingLeadItem = {
      id: l.id,
      leadCode: l.leadCode,
      version: l.version,
      customerLabel: isAnonymized
        ? `*** (${l.leadCode})`
        : l.companyName || l.contactName || l.phone,
      phone: isAnonymized ? '***' : l.phone,
      projectName: isAnonymized ? null : l.projectName,
      sourceWebsite: l.sourceWebsite,
      createdAt: l.createdAt.toISOString(),
      isOffHours: !isWithinBusinessHours(refTimestamp, cfg),
      isHandover,
      handoverNote: isAnonymized ? null : rawNote,
    };
    if (isHandover) {
      pendingHandovers.push(item);
    } else {
      unreceivedLeads.push(item);
    }
  }

  const unreadNotifications: ShiftBriefingNotificationItem[] = rawUnreadNotifs.map((n) => ({
    id: n.id,
    title: n.title,
    summary: n.summary,
    category: n.category,
    actionUrl: n.actionUrl,
    createdAt: n.createdAt.toISOString(),
    isOffHours: !isWithinBusinessHours(n.createdAt, cfg),
  }));

  const offHoursCount =
    pendingHandovers.filter((i) => i.isOffHours).length +
    unreceivedLeads.filter((i) => i.isOffHours).length;

  const totalPendingCount =
    pendingHandovers.length + unreceivedLeads.length + overdueQuotesCount;

  return {
    shiftKey: getCurrentShiftKey(now),
    isWithinBusinessHours: inWorkHours,
    scheduleSummary: formatScheduleSummary(cfg),
    totalPendingCount,
    offHoursCount,
    overdueQuotesCount,
    missingWebsiteCount,
    pendingDesignCount,
    unreceivedLeads,
    pendingHandovers,
    unreadNotifications,
  };
}
