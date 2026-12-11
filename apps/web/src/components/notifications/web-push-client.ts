'use client';

import { apiRequest } from '@/core/http/client';

export interface WebPushStatusDto {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  deviceCount: number;
  enableWebPush: boolean;
  isWithinBusinessHours: boolean;
  scheduleSummary: string;
  vapidPublicKey?: string;
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function inferDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Trình duyệt';
  const ua = navigator.userAgent;
  if (/Edg\//i.test(ua)) return 'Microsoft Edge';
  if (/Chrome\//i.test(ua)) return 'Google Chrome';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari';
  return 'Trình duyệt web';
}

async function getSwRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
  return (
    (await navigator.serviceWorker.getRegistration('/').catch(() => undefined)) ||
    (await navigator.serviceWorker.getRegistration('/sw.js').catch(() => undefined))
  );
}

export async function getWebPushStatus(): Promise<WebPushStatusDto> {
  const supported = isWebPushSupported();
  const permission: NotificationPermission | 'unsupported' = supported
    ? Notification.permission
    : 'unsupported';

  try {
    const server = await apiRequest<{
      vapidPublicKey: string;
      subscribed: boolean;
      deviceCount: number;
      enableWebPush: boolean;
      isWithinBusinessHours: boolean;
      scheduleSummary: string;
    }>('/api/v1/notifications/push-subscribe', { skipCache: true });

    let browserHasSub = false;
    if (supported) {
      const reg = await getSwRegistration();
      const existing = reg ? await reg.pushManager.getSubscription().catch(() => null) : null;
      browserHasSub = Boolean(existing);
    }

    return {
      supported,
      permission,
      subscribed: Boolean(server.subscribed && browserHasSub && permission === 'granted'),
      deviceCount: server.deviceCount || 0,
      enableWebPush: server.enableWebPush,
      isWithinBusinessHours: server.isWithinBusinessHours,
      scheduleSummary: server.scheduleSummary,
      vapidPublicKey: server.vapidPublicKey,
    };
  } catch {
    return {
      supported,
      permission,
      subscribed: false,
      deviceCount: 0,
      enableWebPush: true,
      isWithinBusinessHours: true,
      scheduleSummary: 'T2–T7 · 08:00–12:00 & 13:30–17:30',
    };
  }
}

export async function enableWebPush(
  csrfToken?: string,
  sendTest = true,
): Promise<{ ok: boolean; message: string }> {
  if (!isWebPushSupported()) {
    return {
      ok: false,
      message:
        'Trình duyệt hiện tại không hỗ trợ Web Push (cần chạy trên HTTPS hoặc localhost bằng Chrome/Edge/Firefox).',
    };
  }

  if (
    typeof window !== 'undefined' &&
    window.location.protocol !== 'https:' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    return {
      ok: false,
      message: 'Web Push yêu cầu tên miền chạy HTTPS (hoặc localhost).',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      message:
        'Bạn đã từ chối quyền thông báo trên trình duyệt. Hãy bấm biểu tượng ổ khóa cạnh thanh địa chỉ để cho phép Thông báo.',
    };
  }

  const status = await apiRequest<{ vapidPublicKey: string }>(
    '/api/v1/notifications/push-subscribe',
    { skipCache: true },
  );
  if (!status?.vapidPublicKey) {
    return { ok: false, message: 'Không lấy được khóa VAPID từ máy chủ.' };
  }

  const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;

  const targetKeyBytes = urlBase64ToUint8Array(status.vapidPublicKey);
  let subscription = await registration.pushManager.getSubscription();
  if (subscription) {
    const curBuf = subscription.options?.applicationServerKey;
    const curBytes = curBuf ? new Uint8Array(curBuf) : null;
    const sameKey =
      curBytes &&
      curBytes.length === targetKeyBytes.length &&
      curBytes.every((b, idx) => b === targetKeyBytes[idx]);
    if (!sameKey) {
      await subscription.unsubscribe().catch(() => false);
      subscription = null;
    }
  }
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: targetKeyBytes,
    });
  }

  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    return { ok: false, message: 'Trình duyệt không trả về đầy đủ khóa Push Subscription.' };
  }

  const saved = await apiRequest<{ subscribed: boolean; deviceCount: number }>(
    '/api/v1/notifications/push-subscribe',
    {
      method: 'POST',
      csrfToken,
      body: {
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
        deviceLabel: inferDeviceLabel(),
        sendTest,
      },
    },
  );

  return {
    ok: saved.subscribed,
    message: 'Đã bật thông báo ngoài web cho thiết bị này (kể cả khi đóng trình duyệt).',
  };
}

export async function disableWebPush(csrfToken?: string): Promise<void> {
  let endpoint: string | undefined;
  if (isWebPushSupported()) {
    const reg = await getSwRegistration();
    const sub = reg ? await reg.pushManager.getSubscription().catch(() => null) : null;
    if (sub) {
      endpoint = sub.endpoint;
      await sub.unsubscribe().catch(() => false);
    }
  }
  await apiRequest('/api/v1/notifications/push-subscribe', {
    method: 'DELETE',
    csrfToken,
    body: { endpoint },
  });
}

export async function triggerLocalDesktopNotification(
  title: string,
  body: string,
  url = '/sales?briefing=1',
): Promise<boolean> {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('tt:live-push-toast', {
        detail: { title, body, url },
      }),
    );
  }
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await getSwRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: '/brand/logo-toan-trung.png',
          badge: '/brand/logo-toan-trung.png',
          tag: `tt-local-${Date.now()}`,
          data: { url },
        });
        return true;
      }
    }
    const n = new Notification(title, { body });
    n.onclick = () => {
      window.focus();
      window.location.assign(url);
    };
    return true;
  } catch {
    return false;
  }
}
