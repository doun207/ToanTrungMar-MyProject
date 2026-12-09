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
  RefreshCw,
  Send,
  Sun,
} from 'lucide-react';
import { apiRequest } from '@/core/http/client';
import { useSession } from '@/core/session/SessionContext';
import {
  disableWebPush,
  enableWebPush,
  getWebPushStatus,
  isWebPushSupported,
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

  const [emailEnabled, setEmailEnabled] = useState(false);
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState(587);
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPasswordDraft, setSmtpPasswordDraft] = useState('');
  const [fromName, setFromName] = useState('Toàn Trung CRM');
  const [fallbackRecipient, setFallbackRecipient] = useState('');
  const [emailInstant, setEmailInstant] = useState(true);
  const [emailDigest, setEmailDigest] = useState(true);
  const [showGmailGuide, setShowGmailGuide] = useState(false);

  const [tgEnabled, setTgEnabled] = useState(false);
  const [tgTokenDraft, setTgTokenDraft] = useState('');
  const [tgChatId, setTgChatId] = useState('');
  const [tgInstant, setTgInstant] = useState(true);
  const [tgDigest, setTgDigest] = useState(true);

  const [pushStatus, setPushStatus] = useState<WebPushStatusDto | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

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

    setEmailEnabled(d.email.enabled);
    setSmtpHost(d.email.smtpHost || 'smtp.gmail.com');
    setSmtpPort(d.email.smtpPort || 587);
    setSmtpUser(d.email.smtpUser || '');
    setFromName(d.email.fromName || 'Toàn Trung CRM');
    setFallbackRecipient(d.email.fallbackRecipient || '');
    setEmailInstant(d.email.sendInstantInWorkHours);
    setEmailDigest(d.email.sendShiftDigest);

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
            email: {
              enabled: emailEnabled,
              smtpHost,
              smtpPort: Number(smtpPort) || 587,
              smtpUser,
              ...(smtpPasswordDraft.trim() ? { smtpPassword: smtpPasswordDraft.trim() } : {}),
              fromName,
              fallbackRecipient,
              sendInstantInWorkHours: emailInstant,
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
    action: 'test_push' | 'test_email' | 'test_telegram' | 'flush_digest',
  ) => {
    setTestingAction(action);
    setNotice(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        message?: string;
        config?: PublicDeliveryConfigDto;
      }>('/api/v1/notifications/delivery-config', {
        method: 'PATCH',
        csrfToken: user?.csrfToken,
        body: { action },
      });
      if (res.config) hydrateFromDto(res.config);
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
              Ngoài giờ hành chính: tạm giữ thông báo Web Push / Email / Telegram vào hàng đợi để gửi gom 1 bản tin lúc vào ca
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
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email nhận dự phòng / Test</label>
            <input
              type="email"
              value={fallbackRecipient}
              onChange={(e) => setFallbackRecipient(e.target.value)}
              placeholder="Email nhận khi nhân viên chưa có email hoặc test..."
              className="w-full h-9 px-3 rounded-lg border border-slate-200 text-xs sm:text-sm"
            />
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
