'use client';

import React, { useEffect, useState } from 'react';
import { ArrowUpRight, BellRing, X } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface LivePushToastItem {
  id: string;
  title: string;
  body: string;
  url: string;
}

export function LivePushToastBridge() {
  const router = useRouter();
  const [toast, setToast] = useState<LivePushToastItem | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let dismissTimer: number | null = null;
    const showToast = (detail: { title?: string; body?: string; url?: string }) => {
      if (!detail.title && !detail.body) return;
      setToast({
        id: String(Date.now()),
        title: detail.title || 'Toàn Trung CRM · Thông báo mới',
        body: detail.body || '',
        url: detail.url || '/sales?briefing=1',
      });
      if (dismissTimer !== null) window.clearTimeout(dismissTimer);
      dismissTimer = window.setTimeout(() => setToast(null), 10_000);
    };

    const onCustomEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ title?: string; body?: string; url?: string }>).detail;
      if (detail) showToast(detail);
    };

    const onSwMessage = (ev: MessageEvent) => {
      const data = ev.data as {
        type?: string;
        payload?: { title?: string; body?: string; url?: string };
      } | null;
      if (data?.type === 'TT_PUSH_RECEIVED' && data.payload) {
        showToast(data.payload);
      }
    };

    window.addEventListener('tt:live-push-toast', onCustomEvent as EventListener);
    const hasSw = 'serviceWorker' in navigator;
    if (hasSw) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    return () => {
      if (dismissTimer !== null) window.clearTimeout(dismissTimer);
      window.removeEventListener('tt:live-push-toast', onCustomEvent as EventListener);
      if (hasSw) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, []);

  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="live-push-popup-toast"
      className="fixed top-4 right-4 z-[90] max-w-sm w-[calc(100vw-24px)] rounded-2xl bg-white border border-indigo-200 shadow-2xl p-4"
    >
      <div className="flex items-start gap-3">
        <span className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-700 grid place-items-center shrink-0">
          <BellRing className="w-4 h-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
              Web Push Realtime
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Đóng popup thông báo"
              className="p-0.5 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs font-bold text-slate-900 leading-snug">{toast.title}</p>
          {toast.body && (
            <p className="text-xs text-slate-600 leading-relaxed">{toast.body}</p>
          )}
          <div className="pt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const targetUrl = toast.url || '/sales?briefing=1';
                setToast(null);
                router.push(targetUrl);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#0F275C] hover:bg-[#1E3A8A] text-white text-[11px] font-bold inline-flex items-center gap-1"
            >
              <span>Mở ngay</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-slate-500 hover:bg-slate-100"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
