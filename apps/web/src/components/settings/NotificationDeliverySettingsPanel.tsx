'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  HelpCircle,
  Mail,
  MessageCircle,
  Moon,
  Plus,
  RefreshCw,
  Send,
  Sun,
  X,
} from 'lucide-react';
import { apiRequest } from '@/core/http/client';
import { useSession } from '@/core/session/SessionContext';
import {
  disableWebPush,
  enableWebPush,
  getWebPushStatus,
  isWebPushSupported,
  triggerLocalDesktopNotification,
  type WebPushStatusDto,
} from '@/components/notifications/web-push-client';

interface PublicDeliveryConfigDto {
  enabled: boolean;
  timezone: string;
  workDays: number[];
  morningStart: string;
  morningEnd: string;
  afternoonStart: string;
  afternoonEnd: string;
  holdOffHoursPush: boolean;
  enableWebPush: boolean;
  adminReceiveAll?: boolean;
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
    sendInstant24x7?: boolean;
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
  lastOfflineTest?: {
    executedAt: string;
    vnTime: string;
    delaySeconds: number;
    notificationId: number | null;
    push: { enabled: boolean; sent: number; failed: number; errors: string[] };
    emails: Array<{ to: string; ok: boolean; messageId?: string; response?: string; error?: string }>;
    telegram?: { enabled: boolean; ok: boolean; error?: string };
  } | null;
}

const WEEK_DAYS = [
  { day: 1, label: 'Thứ 2' },
  { day: 2, label: 'Thứ 3' },
  { day: 3, label: 'Thứ 4' },
  { day: 4, label: 'Thứ 5' },
  { day: 5, label: 'Thứ 6' },
  { day: 6, label: 'Thứ 7' },
  { day: 0, label: 'Chủ nhật' },
];

export function NotificationDeliverySettingsPanel() {
  const { user } = useSession();
  const [cfg, setCfg] = useState<PublicDeliveryConfigDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingAction, setTestingAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Editable draft fields
  const [enabled, setEnabled] = useState(true);
  const [workDays, setWorkDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [morningStart, setMorningStart] = useState('08:00');
  const [morningEnd, setMorningEnd] = useState('12:00');
  const [afternoonStart, setAfternoonStart] = useState('13:30');
  const [afternoonEnd, setAfternoonEnd] = useState('17:30');
  const [holdOffHoursPush, setHoldOffHoursPush] = useState(true);
  const [enableWebPushFlag, setEnableWebPushFlag] = useState(true);
  const [adminReceiveAll, setAdminReceiveAll] = useState(true);

  const [emailEnabled, setEmailEnabled] = useState(false);
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState(587);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPasswordDraft, setSmtpPasswordDraft] = useState('');
  const [fromName, setFromName] = useState('Toàn Trung CRM');
  const [fallbackRecipient, setFallbackRecipient] = useState('');
  const [newRecipientEmailDraft, setNewRecipientEmailDraft] = useState('');
  const [emailInstant, setEmailInstant] = useState(true);
  const [emailInstant24x7, setEmailInstant24x7] = useState(true);
  const [emailDigest, setEmailDigest] = useState(true);
  const [showGmailGuide, setShowGmailGuide] = useState(false);

  const [tgEnabled, setTgEnabled] = useState(false);
  const [tgTokenDraft, setTgTokenDraft] = useState('');
  const [tgChatId, setTgChatId] = useState('');
  const [tgInstant, setTgInstant] = useState(true);
  const [tgDigest, setTgDigest] = useState(true);

  const [pushStatus, setPushStatus] = useState<WebPushStatusDto | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [offlineCountdown, setOfflineCountdown] = useState<number | null>(null);
  const [offlineTargetEmails, setOfflineTargetEmails] = useState<string[]>([]);
  const [offlineTestEmailDraft, setOfflineTestEmailDraft] = useState('');

  useEffect(() => {
    if (offlineCountdown === null || offlineCountdown <= 0) return;
    const timer = window.setTimeout(() => {
      setOfflineCountdown((prev) => (prev !== null && prev > 0 ? prev - 1 : prev));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [offlineCountdown]);

  const hydrateFromDto = useCallback((d: PublicDeliveryConfigDto) => {
    setCfg(d);
    setEnabled(d.enabled);
    setWorkDays(d.workDays);
    setMorningStart(d.morningStart);
    setMorningEnd(d.morningEnd);
    setAfternoonStart(d.afternoonStart);
    setAfternoonEnd(d.afternoonEnd);
    setHoldOffHoursPush(d.holdOffHoursPush);
    setEnableWebPushFlag(d.enableWebPush);
    setAdminReceiveAll(d.adminReceiveAll !== false);

    setEmailEnabled(d.email.enabled);
    setSmtpHost(d.email.smtpHost || 'smtp.gmail.com');
    setSmtpPort(d.email.smtpPort || 587);
    setSmtpUser(d.email.smtpUser || '');
    setFromName(d.email.fromName || 'Toàn Trung CRM');
    setFallbackRecipient(d.email.fallbackRecipient || '');
    setEmailInstant(d.email.sendInstantInWorkHours);
    setEmailInstant24x7(d.email.sendInstant24x7 !== false);
    setEmailDigest(d.email.sendShiftDigest);
    setOfflineTestEmailDraft((prev) => prev || d.email.fallbackRecipient || d.email.smtpUser || '');

    setTgEnabled(d.telegram.enabled);
    setTgChatId(d.telegram.defaultChatId || '');
    setTgInstant(d.telegram.sendInstantInWorkHours);
    setTgDigest(d.telegram.sendShiftDigest);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [configRes, pushRes] = await Promise.all([
        apiRequest<PublicDeliveryConfigDto>('/api/v1/notifications/delivery-config', {
          skipCache: true,
        }),
        getWebPushStatus(),
      ]);
      hydrateFromDto(configRes);
      setPushStatus(pushRes);
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể tải cấu hình thông báo.',
      });
    } finally {
      setLoading(false);
    }
  }, [hydrateFromDto]);

  useEffect(() => {
    if (offlineCountdown !== 0) return;
    const refreshTimer = window.setTimeout(() => {
      void apiRequest<PublicDeliveryConfigDto>('/api/v1/notifications/delivery-config', {
        skipCache: true,
      })
        .then((fresh) => {
          hydrateFromDto(fresh);
        })
        .catch(() => null);
    }, 2500);
    return () => window.clearTimeout(refreshTimer);
  }, [offlineCountdown, hydrateFromDto]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const toggleWorkDay = (d: number) => {
    setWorkDays((prev) =>
      prev.includes(d)
        ? prev.length > 1
          ? prev.filter((x) => x !== d)
          : prev
        : [...prev, d],
    );
  };

  const recipientEmailList = React.useMemo(() => {
    const parts = fallbackRecipient
      .split(/[,;\r\n]+/)
      .map((s) => s.trim())
      .filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
    const seen = new Set<string>();
    const out: string[] = [];
    for (const p of parts) {
      const key = p.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(p);
      }
    }
    return out;
  }, [fallbackRecipient]);

  const handleAddRecipientEmails = () => {
    const candidates = newRecipientEmailDraft
      .split(/[,;\r\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (candidates.length === 0) return;
    const invalid = candidates.find((c) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c));
    if (invalid) {
      setNotice({ type: 'err', text: `Địa chỉ Email không hợp lệ: ${invalid}` });
      return;
    }
    const existingKeys = new Set(recipientEmailList.map((e) => e.toLowerCase()));
    const nextList = [...recipientEmailList];
    for (const c of candidates) {
      if (!existingKeys.has(c.toLowerCase())) {
        existingKeys.add(c.toLowerCase());
        nextList.push(c);
      }
    }
    const joined = nextList.join(', ');
    setFallbackRecipient(joined);
    setOfflineTestEmailDraft(joined);
    setNewRecipientEmailDraft('');
  };

  const handleRemoveRecipientEmail = (target: string) => {
    const nextList = recipientEmailList.filter(
      (e) => e.toLowerCase() !== target.toLowerCase(),
    );
    const joined = nextList.join(', ');
    setFallbackRecipient(joined);
    if (offlineTestEmailDraft.toLowerCase().includes(target.toLowerCase())) {
      setOfflineTestEmailDraft(joined);
    }
  };

  const handleSaveConfig = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const saved = await apiRequest<PublicDeliveryConfigDto>(
        '/api/v1/notifications/delivery-config',
        {
          method: 'PATCH',
          csrfToken: user?.csrfToken,
          body: {
            enabled,
            workDays,
            morningStart,
            morningEnd,
            afternoonStart,
            afternoonEnd,
            holdOffHoursPush,
            enableWebPush: enableWebPushFlag,
            adminReceiveAll,
            email: {
              enabled: emailEnabled,
              smtpHost,
              smtpPort: Number(smtpPort) || 587,
              smtpUser,
              ...(smtpPasswordDraft.trim() ? { smtpPassword: smtpPasswordDraft.trim() } : {}),
              fromName,
              fallbackRecipient,
              sendInstantInWorkHours: emailInstant,
              sendInstant24x7: emailInstant24x7,
              sendShiftDigest: emailDigest,
            },
            telegram: {
              enabled: tgEnabled,
              ...(tgTokenDraft.trim() ? { botToken: tgTokenDraft.trim() } : {}),
              defaultChatId: tgChatId,
              sendInstantInWorkHours: tgInstant,
              sendShiftDigest: tgDigest,
            },
          },
        },
      );
      hydrateFromDto(saved);
      setSmtpPasswordDraft('');
      setTgTokenDraft('');
      setNotice({
        type: 'ok',
        text: 'Đã lưu cấu hình Giờ hành chính & Kênh thông báo thành công.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể lưu cấu hình.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRunAction = async (
    action: 'test_push' | 'test_email' | 'test_telegram' | 'flush_digest' | 'test_offline_delayed',
  ) => {
    setTestingAction(action);
    setNotice(null);
    try {
      let pushWarning = '';
      if ((action === 'test_push' || action === 'test_offline_delayed') && !pushStatus?.subscribed) {
        const subRes = await enableWebPush(user?.csrfToken, false);
        setPushStatus(await getWebPushStatus());
        if (!subRes.ok) {
          if (action === 'test_push') {
            setNotice({ type: 'err', text: subRes.message });
            return;
          }
          pushWarning = ` (Lưu ý Web Push chưa bật trên trình duyệt: ${subRes.message})`;
        }
      }

      const res = await apiRequest<{
        ok: boolean;
        sent?: number;
        failed?: number;
        delaySeconds?: number;
        targetEmails?: string[];
        payload?: { title: string; body: string; url: string };
        message?: string;
        config?: PublicDeliveryConfigDto;
      }>('/api/v1/notifications/delivery-config', {
        method: 'PATCH',
        csrfToken: user?.csrfToken,
        body:
          action === 'test_offline_delayed'
            ? {
                action,
                delaySeconds: 15,
                testEmail: offlineTestEmailDraft.trim() || undefined,
              }
            : action === 'test_email'
              ? {
                  action,
                  testEmail: fallbackRecipient.trim() || undefined,
                }
              : { action },
      });
      if (res.config) hydrateFromDto(res.config);

      if (action === 'test_offline_delayed') {
        const delay = res.delaySeconds ?? 15;
        setOfflineCountdown(delay);
        setOfflineTargetEmails(Array.isArray(res.targetEmails) ? res.targetEmails : []);
        setNotice({
          type: 'ok',
          text: `${res.message || `Đã đặt lịch kiểm thử sau ${delay}s!`} Hãy ĐÓNG TAB CRM ngay bây giờ.${pushWarning}`,
        });
        return;
      }

      if (action === 'test_push') {
        await triggerLocalDesktopNotification(
          res.payload?.title || 'Toàn Trung CRM · Thử nghiệm Web Push',
          res.payload?.body ||
            'Kết nối Web Push hoạt động tốt! Khi đóng tab bạn vẫn nhận được thông báo này.',
          res.payload?.url || '/notifications',
        );
        setNotice({
          type: 'ok',
          text: `${res.message || 'Đã gửi thử Web Push.'} Nếu góc màn hình Windows không hiện popup ngoài trình duyệt, hãy kiểm tra chế độ Không làm phiền / Focus Assist sau 23:00 trên Windows hoặc Cài đặt thông báo của Chrome/Edge.`,
        });
        return;
      }

      setNotice({
        type: 'ok',
        text: res.message || 'Thao tác thử nghiệm thành công.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Thử nghiệm thất bại.',
      });
    } finally {
      setTestingAction(null);
    }
  };

  const handleToggleDevicePush = async () => {
    setPushBusy(true);
    setNotice(null);
    try {
      if (pushStatus?.subscribed) {
        await disableWebPush(user?.csrfToken);
        setNotice({ type: 'ok', text: 'Đã tắt thông báo ngoài web trên thiết bị này.' });
      } else {
        const res = await enableWebPush(user?.csrfToken, true);
        setNotice({ type: res.ok ? 'ok' : 'err', text: res.message });
      }
      setPushStatus(await getWebPushStatus());
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể thay đổi Web Push.',
      });
    } finally {
      setPushBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 bg-white rounded-2xl border border-slate-200 flex items-center justify-center gap-2 text-xs text-slate-500">
        <RefreshCw className="w-4 h-4 animate-spin" />
        <span>Đang tải cấu hình Thông báo &amp; Giờ hành chính...</span>
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSaveConfig(e)} className="space-y-6">
      {notice && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-2 ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-bold underline shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* 1. Khung Giờ Hành Chính */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#1E3A8A] grid place-items-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                1. Giờ hành chính &amp; Gom việc ngoài giờ (Không bỏ sót ca nghỉ)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Lead đổ về lúc nào vẫn lưu chính xác 100% giờ thực tế (realtime). Nếu ngoài giờ hành chính, thông báo sẽ gom lại để nổ đúng lúc vào ca.
              </p>
            </div>
          </div>

          {cfg && (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                cfg.isWithinBusinessHours
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-indigo-50 border-indigo-200 text-indigo-800'
              }`}
            >
              {cfg.isWithinBusinessHours ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  <span>Đang TRONG giờ hành chính</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Đang NGOÀI giờ hành chính</span>
                </>
              )}
            </span>
          )}
        </div>

        <div className="space-y-4 text-xs sm:text-sm">
          <label className="inline-flex items-center gap-2.5 cursor-pointer font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#1E3A8A] rounded"
            />
            <span>Kích hoạt chế độ phân biệt Giờ hành chính (Múi giờ Việt Nam UTC+7)</span>
          </label>

          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-slate-700">Các ngày làm việc trong tuần</span>
            <div className="flex flex-wrap gap-1.5">
              {WEEK_DAYS.map((wd) => {
                const active = workDays.includes(wd.day);
                return (
                  <button
                    key={wd.day}
                    type="button"
                    onClick={() => toggleWorkDay(wd.day)}
                    className={`h-8 px-3 rounded-lg border text-xs font-semibold transition ${
                      active
                        ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {wd.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Ca sáng bắt đầu</label>
              <input
                type="time"
                value={morningStart}
                onChange={(e) => setMorningStart(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Ca sáng kết thúc</label>
              <input
                type="time"
                value={morningEnd}
                onChange={(e) => setMorningEnd(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Ca chiều bắt đầu</label>
              <input
                type="time"
                value={afternoonStart}
                onChange={(e) => setAfternoonStart(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Ca chiều kết thúc</label>
              <input
                type="time"
                value={afternoonEnd}
                onChange={(e) => setAfternoonEnd(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm font-mono text-slate-900"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 cursor-pointer text-xs sm:text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={holdOffHoursPush}
              onChange={(e) => setHoldOffHoursPush(e.target.checked)}
              className="w-4 h-4 accent-[#1E3A8A] rounded"
            />
            <span>
              Ngoài giờ hành chính: tạm giữ thông báo Web Push / Telegram vào hàng đợi để gửi gom 1 bản tin lúc vào ca
            </span>
          </label>

          <label className="inline-flex items-center gap-2.5 cursor-pointer text-xs sm:text-sm font-semibold text-[#0F275C] bg-blue-50/60 border border-blue-200/80 rounded-xl px-3 py-2">
            <input
              type="checkbox"
              data-testid="admin-receive-all-checkbox"
              checked={adminReceiveAll}
              onChange={(e) => setAdminReceiveAll(e.target.checked)}
              className="w-4 h-4 accent-[#1E3A8A] rounded shrink-0"
            />
            <span>
              Chế độ Admin nhận toàn bộ thông báo &amp; Việc đầu ca (để test &amp; giám sát mọi Lead mới / chuyển Lead / cần tư vấn; các vai trò Sales/MKT/Ads/Designer vẫn phân quyền chặt)
            </span>
          </label>

          {cfg && cfg.pendingOffHoursCount > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-amber-900">
                Hiện có <strong>{cfg.pendingOffHoursCount}</strong> thông báo ngoài giờ đang chờ phát lúc vào ca.
              </span>
              <button
                type="button"
                disabled={testingAction === 'flush_digest'}
                onClick={() => void handleRunAction('flush_digest')}
                className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{testingAction === 'flush_digest' ? 'Đang phát...' : 'Phát bản tin đầu ca ngay'}</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. Lớp 1: Web Push (Tắt web vẫn báo - Miễn phí 100%) */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 grid place-items-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                2. Thông báo khi ĐÓNG WEB (Web Push · Miễn phí 100%)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Khi đóng tab CRM hoặc tắt trình duyệt trên Windows/điện thoại, hệ thống vẫn đẩy popup góc màn hình nếu trình duyệt đang bật chạy nền.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
            <input
              type="checkbox"
              checked={enableWebPushFlag}
              onChange={(e) => setEnableWebPushFlag(e.target.checked)}
              className="w-4 h-4 accent-indigo-700 rounded"
            />
            <span>Cho phép gửi Web Push toàn hệ thống</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
          <div className="space-y-0.5">
            <p className="font-bold text-slate-900">
              Thiết bị hiện tại:{' '}
              {pushStatus?.subscribed ? (
                <span className="text-emerald-700">Đã bật ({pushStatus.deviceCount} thiết bị đang nhận)</span>
              ) : (
                <span className="text-amber-700">Chưa bật Web Push</span>
              )}
            </p>
            {!isWebPushSupported() && (
              <p className="text-rose-700">
                Trình duyệt hoặc tên miền chưa chạy HTTPS nên Web Push bị hạn chế.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pushBusy}
              onClick={() => void handleToggleDevicePush()}
              className={`h-9 px-3.5 rounded-xl font-bold inline-flex items-center gap-1.5 transition ${
                pushStatus?.subscribed
                  ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  : 'bg-indigo-700 hover:bg-indigo-800 text-white'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>
                {pushBusy
                  ? 'Đang xử lý...'
                  : pushStatus?.subscribed
                    ? 'Tắt thông báo thiết bị này'
                    : 'Bật thông báo thiết bị này'}
              </span>
            </button>
            <button
              type="button"
              disabled={testingAction === 'test_push'}
              onClick={() => void handleRunAction('test_push')}
              className="h-9 px-3.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold inline-flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{testingAction === 'test_push' ? 'Đang gửi...' : 'Gửi Push thử'}</span>
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3.5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 max-w-2xl">
              <p className="font-bold text-indigo-950">
                Kiểm thử thực tế khi ĐÓNG HẲN TAB WEB (Hẹn giờ 15 giây)
              </p>
              <p className="text-slate-600 leading-relaxed">
                Bấm nút bên cạnh rồi đóng hẳn tab CRM trong 15 giây. Máy chủ sẽ tự bắn đồng thời: Web Push chạy ngầm + Email thật + lưu biên nhận vào chuông hệ thống.
              </p>
            </div>
            <button
              type="button"
              data-testid="test-offline-delayed-btn"
              disabled={testingAction === 'test_offline_delayed'}
              onClick={() => void handleRunAction('test_offline_delayed')}
              className="h-9 px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-bold inline-flex items-center gap-1.5 shadow-xs disabled:opacity-50 shrink-0"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>
                {testingAction === 'test_offline_delayed'
                  ? 'Đang đặt lịch...'
                  : 'Hẹn gửi thử sau 15s (đóng tab để test)'}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="offline-test-email-input" className="font-semibold text-slate-700 shrink-0">
              Email nhận kiểm thử:
            </label>
            <input
              id="offline-test-email-input"
              data-testid="offline-test-email-input"
              type="text"
              value={offlineTestEmailDraft}
              onChange={(e) => setOfflineTestEmailDraft(e.target.value)}
              placeholder="Nhập 1 hoặc nhiều Gmail cách nhau dấu phẩy (vd: vtv55hd@gmail.com)"
              className="h-8 px-2.5 rounded-lg border border-indigo-200 bg-white text-slate-900 text-xs min-w-[240px] flex-1 max-w-sm"
            />
          </div>

          {offlineCountdown !== null && (
            <div
              data-testid="offline-test-countdown-banner"
              className={`rounded-lg border px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
                offlineCountdown > 0
                  ? 'bg-white border-indigo-300 text-indigo-950'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-950'
              }`}
            >
              <span>
                {offlineCountdown > 0 ? (
                  <>
                    <strong>Còn {offlineCountdown}s</strong> — Hãy <strong>ĐÓNG TAB CRM</strong> ngay bây giờ để kiểm chứng!
                    {offlineTargetEmails.length > 0 && (
                      <span className="text-slate-600">
                        {' '}
                        (Email sẽ gửi tới: <strong>{offlineTargetEmails.join(', ')}</strong>)
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <strong>Máy chủ vừa phát xong gói kiểm thử!</strong> Hãy kiểm tra biên nhận bên dưới, mở Gmail
                    {offlineTargetEmails.length > 0 ? ` (${offlineTargetEmails.join(', ')})` : ''} (cả mục <em>Thư rác / Spam</em>) và chuông CRM.
                  </>
                )}
              </span>
              {offlineCountdown === 0 && (
                <button
                  type="button"
                  onClick={() => setOfflineCountdown(null)}
                  className="text-xs font-bold underline shrink-0"
                >
                  Ẩn
                </button>
              )}
            </div>
          )}

          {cfg?.lastOfflineTest && (
            <div
              data-testid="last-offline-test-receipt"
              className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-slate-800">
                <span>Biên nhận lần chạy gần nhất ({cfg.lastOfflineTest.vnTime})</span>
                <button
                  type="button"
                  onClick={() => void loadAll()}
                  className="text-[11px] font-semibold text-indigo-700 hover:underline inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Làm mới</span>
                </button>
              </div>
              <div className="space-y-1 text-slate-700">
                {cfg.lastOfflineTest.emails.length === 0 ? (
                  <p className="text-amber-800">
                    • Email: Chưa cấu hình Gmail SMTP hoặc chưa nhập Email nhận.
                  </p>
                ) : (
                  cfg.lastOfflineTest.emails.map((em) => (
                    <p key={em.to} className={em.ok ? 'text-emerald-800' : 'text-rose-700'}>
                      • Email tới <strong>{em.to}</strong>:{' '}
                      {em.ok ? (
                        <span>
                          <strong>Đã gửi thành công</strong> ({em.response || em.messageId || 'SMTP 250 OK'}) — nếu chưa thấy ở Hộp thư đến, hãy kiểm tra mục <em>Thư rác (Spam)</em> hoặc <em>Tất cả thư</em>.
                        </span>
                      ) : (
                        <span>
                          <strong>Gửi THẤT BẠI</strong> ({em.error || 'Lỗi SMTP'})
                        </span>
                      )}
                    </p>
                  ))
                )}
                <p className={cfg.lastOfflineTest.push.sent > 0 ? 'text-emerald-800' : 'text-amber-800'}>
                  • Web Push chạy ngầm: Đã đẩy <strong>{cfg.lastOfflineTest.push.sent}</strong> thiết bị (lỗi: {cfg.lastOfflineTest.push.failed})
                  {cfg.lastOfflineTest.push.errors.length > 0 && ` — ${cfg.lastOfflineTest.push.errors[0]}`}.
                </p>
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500">
            <strong>Mẹo bật popup Windows khi đóng tab:</strong> Nếu không thấy thông báo nổi ở góc màn hình Windows, hãy mở <strong>Cài đặt Windows → Hệ thống → Thông báo (Notifications)</strong> để bật Thông báo cho Windows &amp; Google Chrome, đồng thời tắt chế độ <em>Không làm phiền (Do Not Disturb)</em> ban đêm.
          </p>
        </div>
      </section>

      {/* 3. Lớp 3A: Email SMTP Miễn phí (Gmail App Password) */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                3. Kênh dự phòng Email (Gmail SMTP · Miễn phí 100%)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Dùng Gmail App Password của công ty (~500–2.000 thư/ngày miễn phí), báo cả khi tắt hẳn máy tính.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
            <input
              type="checkbox"
              checked={emailEnabled}
              onChange={(e) => setEmailEnabled(e.target.checked)}
              className="w-4 h-4 accent-emerald-700 rounded"
            />
            <span>Bật gửi Email thông báo</span>
          </label>
        </div>

        {cfg?.email.hasPassword && !emailEnabled && (
          <div
            data-testid="email-disabled-warning-banner"
            className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950"
          >
            <strong>Lưu ý:</strong> Bạn đã lưu Gmail nhưng <strong>CHƯA BẬT gửi Email thông báo</strong> — hãy tick <strong>&ldquo;Bật gửi Email thông báo&rdquo;</strong> ở góc phải và bấm <strong>&ldquo;Lưu toàn bộ cấu hình&rdquo;</strong> để Lead mới / chuyển Lead tự động gửi thư.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs sm:text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Gmail gửi thông báo (SMTP User)</label>
            <input
              type="email"
              value={smtpUser}
              onChange={(e) => setSmtpUser(e.target.value)}
              placeholder="vd: thongbao@toantrung.vn hoặc toantrung.mkt@gmail.com"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Mật khẩu ứng dụng (App Password)
              {cfg?.email.hasPassword && (
                <span className="ml-2 text-emerald-700 font-normal">
                  Đã lưu ({cfg.email.passwordPreview})
                </span>
              )}
            </label>
            <input
              type="password"
              value={smtpPasswordDraft}
              onChange={(e) => setSmtpPasswordDraft(e.target.value)}
              placeholder={cfg?.email.hasPassword ? 'Để trống nếu giữ nguyên mật khẩu cũ...' : 'Dán 16 ký tự App Password...'}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tên hiển thị người gửi</label>
            <input
              type="text"
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Danh sách Gmail nhận thông báo (thêm được nhiều Gmail cùng lúc)
            </label>
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              {recipientEmailList.length > 0 && (
                <div className="flex flex-wrap gap-1.5" data-testid="recipient-email-chips">
                  {recipientEmailList.map((em) => (
                    <span
                      key={em}
                      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900"
                    >
                      <span>{em}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveRecipientEmail(em)}
                        aria-label={`Xóa ${em}`}
                        className="text-emerald-700 hover:text-rose-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  data-testid="multi-email-recipient-input"
                  value={newRecipientEmailDraft}
                  onChange={(e) => setNewRecipientEmailDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddRecipientEmails();
                    }
                  }}
                  placeholder="Nhập thêm Gmail rồi bấm Thêm (có thể dán nhiều email ngăn cách dấu phẩy)..."
                  className="flex-1 min-w-[220px] h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm"
                />
                <button
                  type="button"
                  data-testid="add-recipient-email-btn"
                  onClick={handleAddRecipientEmails}
                  className="h-9 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm Gmail</span>
                </button>
              </div>
              <input
                type="text"
                value={fallbackRecipient}
                onChange={(e) => setFallbackRecipient(e.target.value)}
                placeholder="Danh sách cách nhau bởi dấu phẩy: vtv55hd@gmail.com, sales@toantrung.com.vn"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-mono text-slate-700"
              />
              <p className="text-[11px] text-slate-500">
                Mọi địa chỉ trong danh sách trên đều nhận Email khi có Lead mới, chuyển giao Lead, khách cần tư vấn và Bản tin đầu ca (nhớ bấm <strong>Lưu cấu hình</strong> bên dưới sau khi thêm).
              </p>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">SMTP Host</label>
            <input
              type="text"
              value={smtpHost}
              onChange={(e) => setSmtpHost(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">SMTP Port (587 TLS / 465 SSL)</label>
            <input
              type="number"
              value={smtpPort}
              onChange={(e) => setSmtpPort(Number(e.target.value) || 587)}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
            <input
              type="checkbox"
              checked={emailInstant}
              onChange={(e) => setEmailInstant(e.target.checked)}
              className="w-4 h-4 accent-emerald-700 rounded"
            />
            <span>Gửi Email ngay trong giờ hành chính khi có Lead mới / chuyển Lead</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-emerald-900">
            <input
              type="checkbox"
              data-testid="email-instant-24x7-checkbox"
              checked={emailInstant24x7}
              onChange={(e) => setEmailInstant24x7(e.target.checked)}
              className="w-4 h-4 accent-emerald-700 rounded"
            />
            <span>Bắn thẳng vào Gmail ngay 24/7 (kể cả ngoài giờ, đồng thời vẫn đưa vào Việc đầu ca)</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
            <input
              type="checkbox"
              checked={emailDigest}
              onChange={(e) => setEmailDigest(e.target.checked)}
              className="w-4 h-4 accent-emerald-700 rounded"
            />
            <span>Gửi Email tổng hợp việc tồn ngoài giờ lúc vào ca</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShowGmailGuide((p) => !p)}
            className="text-xs font-semibold text-[#1E3A8A] hover:underline inline-flex items-center gap-1"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>{showGmailGuide ? 'Ẩn hướng dẫn lấy App Password Gmail' : 'Cách lấy Mật khẩu ứng dụng Gmail miễn phí (30 giây)'}</span>
          </button>
          <button
            type="button"
            disabled={testingAction === 'test_email'}
            onClick={() => void handleRunAction('test_email')}
            className="h-9 px-3.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{testingAction === 'test_email' ? 'Đang gửi...' : 'Gửi Email thử (nhớ Lưu trước)'}</span>
          </button>
        </div>

        {showGmailGuide && (
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
            <p className="font-bold text-slate-900">3 bước tạo App Password Gmail miễn phí:</p>
            <p>1. Vào <strong>myaccount.google.com/security</strong> → bật <strong>Xác minh 2 bước (2-Step Verification)</strong>.</p>
            <p>2. Tìm mục <strong>Mật khẩu ứng dụng (App passwords)</strong> → đặt tên <code>ToanTrung CRM</code> → bấm Tạo.</p>
            <p>3. Copy chuỗi 16 ký tự và dán vào ô <strong>Mật khẩu ứng dụng</strong> ở trên → bấm Lưu.</p>
          </div>
        )}
      </section>

      {/* 4. Lớp 3B: Telegram Bot Miễn phí */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 grid place-items-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                4. Kênh dự phòng Telegram Bot (Báo điện thoại tức thì · Miễn phí)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tạo Bot qua <code>@BotFather</code> trên Telegram, thêm Bot vào nhóm Sales/MKT là nhận thông báo realtime trên mọi điện thoại.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
            <input
              type="checkbox"
              checked={tgEnabled}
              onChange={(e) => setTgEnabled(e.target.checked)}
              className="w-4 h-4 accent-sky-600 rounded"
            />
            <span>Bật Telegram Bot</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs sm:text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Bot Token
              {cfg?.telegram.hasBotToken && (
                <span className="ml-2 text-emerald-700 font-normal">
                  Đã lưu ({cfg.telegram.botTokenPreview})
                </span>
              )}
            </label>
            <input
              type="password"
              value={tgTokenDraft}
              onChange={(e) => setTgTokenDraft(e.target.value)}
              placeholder={cfg?.telegram.hasBotToken ? 'Để trống nếu giữ Token cũ...' : 'VD: 7123456789:AAF...'}
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Chat ID nhóm / người nhận mặc định</label>
            <input
              type="text"
              value={tgChatId}
              onChange={(e) => setTgChatId(e.target.value)}
              placeholder="VD: -1001234567890"
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={tgInstant}
                onChange={(e) => setTgInstant(e.target.checked)}
                className="w-4 h-4 accent-sky-600 rounded"
              />
              <span>Báo ngay trong giờ hành chính</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700">
              <input
                type="checkbox"
                checked={tgDigest}
                onChange={(e) => setTgDigest(e.target.checked)}
                className="w-4 h-4 accent-sky-600 rounded"
              />
              <span>Gửi bản tin gom đầu ca</span>
            </label>
          </div>
          <button
            type="button"
            disabled={testingAction === 'test_telegram'}
            onClick={() => void handleRunAction('test_telegram')}
            className="h-9 px-3.5 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{testingAction === 'test_telegram' ? 'Đang gửi...' : 'Gửi Telegram thử'}</span>
          </button>
        </div>
      </section>

      {/* Sticky Save */}
      <div className="flex items-center justify-end gap-2">
        <button
          type="submit"
          disabled={saving}
          className="h-10 px-6 rounded-xl bg-[#0F275C] hover:bg-[#1E3A8A] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm disabled:opacity-50"
        >
          {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{saving ? 'Đang lưu cấu hình...' : 'Lưu cấu hình Thông báo & Giờ hành chính'}</span>
        </button>
      </div>
    </form>
  );
}
