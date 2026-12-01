'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  Clock3,
  Download,
  Expand,
  Image as ImageIcon,
  LockKeyhole,
  Maximize2,
  MessageSquareText,
  Minus,
  Plus,
  Settings2,
  Sparkles,
  X,
} from 'lucide-react';
import { hasBaPermission } from '@toantrung/contracts';
import { useSession } from '@/core/session/SessionContext';

const TEST_LABEL = '[DỮ LIỆU TEST]';
const DISABLED_ACTION_REASON =
  'Bản xem trước chỉ dùng dữ liệu mẫu; thao tác này chưa kết nối với dự án thật.';

const MOCK_VERSIONS = [
  {
    id: 'concept-original',
    title: 'Ảnh gốc',
    detail: 'Ảnh tham chiếu ban đầu',
    color: '#2365a8',
    isOriginal: true,
  },
  {
    id: 'concept-first',
    title: 'Bản thiết kế đầu tiên',
    detail: 'Bố cục rõ ràng, tông xanh',
    color: '#2460a0',
    isOriginal: false,
  },
  {
    id: 'concept-current',
    title: 'Bản phối màu mới',
    detail: 'Đang xem · Nháp minh họa',
    color: '#56358c',
    isOriginal: false,
  },
] as const;

const MOCK_PIN = {
  x: 68,
  y: 58,
  title: 'Ghi chú mẫu',
  body: 'Có thể cân nhắc tăng độ tương phản của tiêu đề để dễ đọc hơn từ xa.',
};

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2';
const quietButton =
  `inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-55 ${focusRing}`;
const primaryButton =
  `inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#173b69] px-3.5 text-sm font-semibold text-white transition hover:bg-[#102c50] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 ${focusRing}`;

type ViewMode = 'result' | 'original' | 'compare';

function MockArtwork({
  versionId,
  viewMode,
  comparison,
}: {
  versionId: string;
  viewMode: ViewMode;
  comparison: number;
}) {
  const selectedVersion = MOCK_VERSIONS.find((version) => version.id === versionId);
  const showResult = viewMode !== 'original';
  const clipWidth = viewMode === 'compare' ? (650 * comparison) / 100 : 650;

  return (
    <svg
      aria-label="Ảnh minh họa dự án mẫu, giữ nguyên tỷ lệ gốc"
      className="absolute inset-0 h-full w-full"
      role="img"
      viewBox="0 0 650 650"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <clipPath id="preview-result-clip">
          <rect height="650" width={clipWidth} x="0" y="0" />
        </clipPath>
        <linearGradient id="preview-screen-gradient" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor={selectedVersion?.color ?? '#2460a0'} />
          <stop offset="100%" stopColor="#0d2748" />
        </linearGradient>
      </defs>
      <image
        href="/brand/login-hero-led-building.jpg"
        height="650"
        width="650"
        x="0"
        y="0"
        preserveAspectRatio="xMidYMid meet"
      />
      {showResult && (
        <g clipPath="url(#preview-result-clip)">
          <polygon
            fill="url(#preview-screen-gradient)"
            points="198,351 499,329 507,419 201,446"
          />
          <path
            d="M215 365 482 346"
            fill="none"
            opacity=".42"
            stroke="#bce8ff"
            strokeWidth="2"
          />
          <text
            fill="#d9f3ff"
            fontFamily="Arial, sans-serif"
            fontSize="9"
            fontWeight="700"
            letterSpacing="2"
            transform="rotate(-4.2 350 380)"
            x="224"
            y="380"
          >
            KHÔNG GIAN SÁNG TẠO
          </text>
          <text
            fill="white"
            fontFamily="Arial, sans-serif"
            fontSize="27"
            fontWeight="800"
            transform="rotate(-4.2 350 400)"
            x="224"
            y="407"
          >
            CHẠM ĐẾN TƯƠNG LAI
          </text>
          <text
            fill="#dcecff"
            fontFamily="Arial, sans-serif"
            fontSize="10"
            transform="rotate(-4.2 350 425)"
            x="225"
            y="425"
          >
            Mỗi ý tưởng mở ra một trải nghiệm mới
          </text>
          <circle cx="467" cy="382" fill="#c6f4ff" opacity=".85" r="13" />
          <path d="m462 382 4 4 7-9" fill="none" stroke="#173b69" strokeWidth="2" />
        </g>
      )}
      {viewMode === 'compare' && (
        <line
          stroke="white"
          strokeWidth="3"
          x1={(650 * comparison) / 100}
          x2={(650 * comparison) / 100}
          y1="0"
          y2="650"
        />
      )}
    </svg>
  );
}

function SettingsModal({
  canManageSettings,
  onClose,
}: {
  canManageSettings: boolean;
  onClose: () => void;
}) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="preview-settings-title"
        aria-modal="true"
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.14em] text-blue-700">
              {TEST_LABEL}
            </p>
            <h2 className="mt-1 text-xl font-bold text-slate-900" id="preview-settings-title">
              Cài đặt
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Thông tin kỹ thuật chỉ hiển thị trong khu vực có phân quyền.
            </p>
          </div>
          <button
            aria-label="Đóng Cài đặt"
            className={`${quietButton} min-h-10 w-10 p-0`}
            onClick={onClose}
            ref={closeButtonRef}
            type="button"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h3 className="font-semibold text-slate-900">Thiết lập bản xem</h3>
            <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Tỷ lệ minh họa</dt>
                <dd className="font-medium text-slate-800">Ảnh gốc · Không cắt khung</dd>
              </div>
              <div>
                <dt className="text-slate-500">Trạng thái kết nối mẫu</dt>
                <dd className="font-medium text-amber-800">Chưa kết nối</dd>
              </div>
            </dl>
          </div>

          {canManageSettings ? (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
              <div className="flex items-center gap-2">
                <LockKeyhole aria-hidden="true" className="h-4 w-4 text-indigo-700" />
                <h3 className="font-semibold text-slate-900">Thông tin quản trị · Chỉ dữ liệu mẫu</h3>
              </div>
              <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-slate-500">Danh mục mô hình (Registry)</dt>
                  <dd className="font-medium text-slate-800">Chưa đồng bộ</dd>
                </div>
                <div>
                  <dt className="text-slate-500">API Key</dt>
                  <dd className="font-medium text-slate-800">Không có khóa thật trong bản xem trước</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Token minh họa</dt>
                  <dd className="font-medium text-slate-800">Không phát sinh</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Thông số đầu ra</dt>
                  <dd className="font-medium text-slate-800">Chưa cấu hình</dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-600">
              Thông tin kết nối và quản trị chỉ dành cho người có quyền cấu hình hệ thống.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

export function AiDesignPreview() {
  const { user, loading } = useSession();
  const canAccess = Boolean(user && hasBaPermission(user.roleCode, 'AI_DESIGN'));
  const canOpenSettings = Boolean(
    user &&
      (hasBaPermission(user.roleCode, 'AI_DESIGN') ||
        hasBaPermission(user.roleCode, 'SYSTEM_USER_ADMIN')),
  );
  const canManageSettings = Boolean(
    user && hasBaPermission(user.roleCode, 'SYSTEM_USER_ADMIN'),
  );
  const [selectedVersionId, setSelectedVersionId] = useState<string>('concept-current');
  const [viewMode, setViewMode] = useState<ViewMode>('result');
  const [comparison, setComparison] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [activePin, setActivePin] = useState(false);
  const [showTechnicalCode, setShowTechnicalCode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const selectedVersion =
    MOCK_VERSIONS.find((version) => version.id === selectedVersionId) ?? MOCK_VERSIONS[2];
  const isOriginal = viewMode === 'original';

  if (loading) {
    return (
      <div aria-busy="true" className="mx-auto max-w-7xl p-6 text-sm text-slate-500">
        Đang kiểm tra quyền truy cập…
      </div>
    );
  }

  if (!canAccess) {
    return (
      <main className="mx-auto max-w-2xl p-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <LockKeyhole aria-hidden="true" className="mt-1 h-5 w-5 text-slate-500" />
            <div>
              <h1 className="font-semibold text-slate-900">Bạn chưa có quyền xem màn hình này</h1>
              <p className="mt-1 text-sm text-slate-600">
                Màn hình xem trước chỉ dành cho người được cấp quyền thiết kế AI.
              </p>
              <Link
                className={`mt-4 ${quietButton}`}
                href="/dashboard"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                Về trang chính
              </Link>
            </div>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1600px] px-3 py-4 text-slate-900 sm:px-5 sm:py-6 xl:px-7">
      <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <Link
              className={`inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold text-slate-600 hover:text-blue-800 ${focusRing}`}
              href="/design"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              Quay lại Studio
            </Link>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900">
                {TEST_LABEL} · Bản xem trước
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                Đã lưu
              </span>
            </div>
            <h1 className="mt-2 truncate text-xl font-bold tracking-tight sm:text-2xl">
              Sảnh hội trường · Thiết kế màn hình LED
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Dự án minh họa để duyệt bố cục trước khi áp dụng thật.
            </p>
          </div>

          <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end">
            <button
              aria-describedby="preview-disabled-reason"
              className={primaryButton}
              disabled
              title={DISABLED_ACTION_REASON}
              type="button"
            >
              <Sparkles aria-hidden="true" className="h-4 w-4" />
              Tạo thiết kế
            </button>
            <button
              aria-describedby="preview-disabled-reason"
              className={quietButton}
              disabled
              title={DISABLED_ACTION_REASON}
              type="button"
            >
              <Download aria-hidden="true" className="h-4 w-4" />
              Xuất file
            </button>
            <button
              aria-describedby="preview-disabled-reason"
              className={quietButton}
              disabled
              title={DISABLED_ACTION_REASON}
              type="button"
            >
              <Check aria-hidden="true" className="h-4 w-4" />
              Duyệt bản này
            </button>
          </div>
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600" id="preview-disabled-reason">
          <CircleHelp aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          {DISABLED_ACTION_REASON}
        </p>
      </header>

      <div
        className="mt-4 flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-rose-950 shadow-sm"
        role="alert"
      >
        <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
        <div>
          <p className="font-bold">Lỗi kết nối AI · {TEST_LABEL}</p>
          <p className="mt-0.5 text-sm leading-5">
            Trợ lý AI chưa kết nối trong bản xem trước này. Đây là tình huống minh họa, không phải
            trạng thái hệ thống thật.
          </p>
        </div>
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section
          aria-label="Vùng xem ảnh"
          className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ImageIcon aria-hidden="true" className="h-4 w-4 text-blue-700" />
              <h2 className="font-semibold">Ảnh gốc và bản thiết kế</h2>
              <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                {TEST_LABEL}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                aria-label="Thu nhỏ ảnh"
                className={`${quietButton} min-h-9 w-9 p-0`}
                disabled={zoom <= 1}
                onClick={() => setZoom((current) => Math.max(1, current - 0.25))}
                title="Thu nhỏ"
                type="button"
              >
                <Minus aria-hidden="true" className="h-4 w-4" />
              </button>
              <span aria-live="polite" className="min-w-12 text-center text-xs font-semibold text-slate-600">
                {Math.round(zoom * 100)}%
              </span>
              <button
                aria-label="Phóng to ảnh"
                className={`${quietButton} min-h-9 w-9 p-0`}
                disabled={zoom >= 2}
                onClick={() => setZoom((current) => Math.min(2, current + 0.25))}
                title="Phóng to"
                type="button"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
              </button>
              <button
                aria-pressed={zoom > 1}
                className={`${quietButton} min-h-9 px-2.5 text-xs`}
                onClick={() => setZoom((current) => (current > 1 ? 1 : 1.5))}
                type="button"
              >
                <Maximize2 aria-hidden="true" className="h-3.5 w-3.5" />
                Zoom
              </button>
              <button
                className={`${quietButton} min-h-9 px-2.5 text-xs`}
                onClick={() => setZoom(1)}
                type="button"
              >
                <Expand aria-hidden="true" className="h-3.5 w-3.5" />
                Vừa khung
              </button>
              {canOpenSettings && (
                <button
                  aria-label="Mở Cài đặt"
                  className={`${quietButton} min-h-9 w-9 p-0`}
                  onClick={() => setSettingsOpen(true)}
                  title="Cài đặt"
                  type="button"
                >
                  <Settings2 aria-hidden="true" className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-3 overflow-auto rounded-xl bg-slate-950 p-2 sm:p-3">
            <div className="mx-auto flex min-h-[300px] w-full max-w-[650px] items-center justify-center overflow-hidden">
              <div
                className="relative aspect-square w-full shrink-0 overflow-hidden rounded-lg bg-slate-900 transition-transform duration-150"
                style={{ transform: `scale(${zoom})` }}
              >
                <MockArtwork
                  comparison={comparison}
                  versionId={selectedVersionId}
                  viewMode={viewMode}
                />
                <div className="pointer-events-none absolute inset-x-2 top-2 flex justify-between gap-2 sm:inset-x-3 sm:top-3">
                  <span className="rounded-md bg-slate-950/80 px-2 py-1 text-[11px] font-bold text-white">
                    {viewMode === 'compare' ? 'Kết quả' : isOriginal ? 'Ảnh gốc' : selectedVersion.title}
                  </span>
                  {viewMode === 'compare' && (
                    <span className="rounded-md bg-slate-950/80 px-2 py-1 text-[11px] font-bold text-white">
                      Ảnh gốc
                    </span>
                  )}
                  <span className="rounded-md bg-amber-300 px-2 py-1 text-[10px] font-extrabold text-amber-950">
                    {TEST_LABEL}
                  </span>
                </div>
                <button
                  aria-label={activePin ? 'Đóng ghi chú mẫu' : 'Mở ghi chú mẫu'}
                  aria-expanded={activePin}
                  className={`absolute grid h-8 w-8 place-items-center rounded-full border-2 border-white text-white shadow-lg ${focusRing} ${
                    activePin ? 'bg-blue-800' : 'bg-amber-500 hover:bg-amber-600'
                  }`}
                  onClick={() => setActivePin((active) => !active)}
                  style={{ left: `${MOCK_PIN.x}%`, top: `${MOCK_PIN.y}%` }}
                  title={MOCK_PIN.title}
                  type="button"
                >
                  <MessageSquareText aria-hidden="true" className="h-4 w-4" />
                </button>
                {activePin && (
                  <aside className="absolute left-[38%] top-[64%] z-10 w-[min(250px,58%)] rounded-xl border border-amber-200 bg-white p-3 text-xs shadow-xl">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-slate-900">{MOCK_PIN.title}</p>
                      <button
                        aria-label="Đóng ghi chú"
                        className={`rounded-md p-1 text-slate-500 hover:bg-slate-100 ${focusRing}`}
                        onClick={() => setActivePin(false)}
                        type="button"
                      >
                        <X aria-hidden="true" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="mt-1.5 leading-5 text-slate-700">{MOCK_PIN.body}</p>
                    <p className="mt-2 text-[10px] font-semibold text-amber-800">{TEST_LABEL}</p>
                  </aside>
                )}
              </div>
            </div>
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-[auto_minmax(0,1fr)] md:items-center">
            <div aria-label="Chế độ xem ảnh" className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1" role="group">
              {([
                ['original', 'Ảnh gốc'],
                ['result', 'Kết quả'],
                ['compare', 'So sánh'],
              ] as const).map(([mode, label]) => (
                <button
                  aria-pressed={viewMode === mode}
                  className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition ${focusRing} ${
                    viewMode === mode ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                  key={mode}
                  onClick={() => {
                    if (mode !== 'original' && selectedVersion.isOriginal) {
                      setSelectedVersionId('concept-current');
                    }
                    setViewMode(mode);
                  }}
                  type="button"
                >
                  {label}
                </button>
              ))}
            </div>
            {viewMode === 'compare' ? (
              <label className="flex min-w-0 items-center gap-3 text-xs font-semibold text-slate-600">
                <span className="shrink-0">Ảnh gốc</span>
                <input
                  aria-label="Điều chỉnh vị trí so sánh giữa ảnh gốc và kết quả"
                  className="h-2 min-w-0 flex-1 cursor-ew-resize accent-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  max="100"
                  min="0"
                  onChange={(event) => setComparison(Number(event.target.value))}
                  type="range"
                  value={comparison}
                />
                <span className="shrink-0">Kết quả</span>
              </label>
            ) : (
              <p className="text-xs text-slate-500">
                {viewMode === 'original'
                  ? 'Đang xem ảnh tham chiếu chưa chỉnh sửa.'
                  : 'Ảnh được hiển thị theo tỷ lệ gốc, không cắt khung.'}
              </p>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <p className="text-xs leading-5 text-slate-500">
              Ghim ghi chú là minh họa tương tác; nội dung không được lưu.
            </p>
            <button
              aria-describedby="preview-disabled-reason"
              className={quietButton}
              disabled
              title={DISABLED_ACTION_REASON}
              type="button"
            >
              <ImageIcon aria-hidden="true" className="h-4 w-4" />
              Dùng làm ảnh chỉnh sửa
            </button>
          </div>
        </section>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <ImageIcon aria-hidden="true" className="h-4 w-4 text-blue-700" />
              <h2 className="font-bold">Yêu cầu thiết kế</h2>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-700">
              Làm mới màn hình sảnh theo phong cách hiện đại, tạo điểm nhấn rõ ràng và giữ tổng thể
              hài hòa với không gian.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800">
                Sáng tạo
              </span>
              <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800">
                Không gian sảnh
              </span>
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900">
                {TEST_LABEL}
              </span>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <Sparkles aria-hidden="true" className="h-4 w-4 text-violet-700" />
              <h2 className="font-bold">Trợ lý</h2>
            </div>
            <div className="mt-3 rounded-xl bg-violet-50 p-3">
              <p className="text-sm leading-5 text-slate-700">
                Bố cục đã có điểm nhấn chính. Hãy thử tăng khoảng thở quanh tiêu đề để nội dung dễ
                đọc hơn.
              </p>
              <p className="mt-2 text-[10px] font-semibold text-violet-800">{TEST_LABEL}</p>
            </div>
            <label className="mt-3 block text-xs font-semibold text-slate-600" htmlFor="preview-assistant-input">
              Trao đổi về bản thiết kế
            </label>
            <textarea
              className="mt-1.5 min-h-20 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600 placeholder:text-slate-400"
              disabled
              id="preview-assistant-input"
              placeholder="Chưa khả dụng trong bản xem trước."
              title={DISABLED_ACTION_REASON}
            />
            <p className="mt-1 text-xs text-slate-500">{DISABLED_ACTION_REASON}</p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <Clock3 aria-hidden="true" className="h-4 w-4 text-blue-700" />
              <h2 className="font-bold">Thuộc tính phiên bản</h2>
            </div>
            <dl className="mt-3 space-y-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-slate-500">Tên gọi</dt>
                <dd className="text-right font-semibold text-slate-800">{selectedVersion.title}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-slate-500">Tình trạng</dt>
                <dd className="text-right font-semibold text-amber-800">
                  {isOriginal ? 'Ảnh tham chiếu' : 'Bản nháp'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-slate-500">Người thực hiện</dt>
                <dd className="text-right font-semibold text-slate-800">Designer mẫu</dd>
              </div>
            </dl>
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
              {selectedVersion.detail} · {TEST_LABEL}
            </p>
            <button
              aria-expanded={showTechnicalCode}
              className={`mt-3 inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-slate-500 underline decoration-dotted underline-offset-2 hover:text-slate-800 ${focusRing}`}
              onClick={() => setShowTechnicalCode((shown) => !shown)}
              type="button"
            >
              {showTechnicalCode ? 'Ẩn mã kỹ thuật' : 'Xem mã kỹ thuật'}
              {showTechnicalCode ? (
                <ChevronUp aria-hidden="true" className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
              )}
            </button>
            {showTechnicalCode && (
              <code className="mt-2 block break-all rounded-lg bg-slate-900 px-3 py-2 text-xs text-slate-100">
                preview_id: {selectedVersion.id} · source: mock
              </code>
            )}
          </section>
        </aside>
      </div>

      <section className="mt-4 rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-center gap-2">
            <Clock3 aria-hidden="true" className="h-4 w-4 text-blue-700" />
            <h2 className="font-bold">Phiên bản</h2>
            <span className="text-xs text-slate-500">· {MOCK_VERSIONS.length} bản mẫu</span>
            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
              {TEST_LABEL}
            </span>
          </div>
          <button
            aria-expanded={historyOpen}
            className={quietButton}
            onClick={() => setHistoryOpen((open) => !open)}
            type="button"
          >
            {historyOpen ? 'Thu gọn' : 'Mở rộng'}
            {historyOpen ? (
              <ChevronUp aria-hidden="true" className="h-4 w-4" />
            ) : (
              <ChevronDown aria-hidden="true" className="h-4 w-4" />
            )}
          </button>
        </div>
        {historyOpen && (
          <div className="grid gap-2 border-t border-slate-100 p-3 sm:grid-cols-3 sm:p-4">
            {MOCK_VERSIONS.map((version, index) => {
              const isSelected = selectedVersionId === version.id;
              return (
                <button
                  aria-pressed={isSelected}
                  className={`flex min-h-[76px] items-center gap-3 rounded-xl border p-3 text-left transition ${focusRing} ${
                    isSelected
                      ? 'border-blue-400 bg-blue-50 ring-1 ring-blue-200'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                  key={version.id}
                  onClick={() => {
                    setSelectedVersionId(version.id);
                    setViewMode(version.isOriginal ? 'original' : 'result');
                  }}
                  type="button"
                >
                  <span
                    aria-hidden="true"
                    className="grid h-11 w-14 shrink-0 place-items-center overflow-hidden rounded-lg"
                    style={{ backgroundColor: version.isOriginal ? '#dbeafe' : version.color }}
                  >
                    {version.isOriginal ? (
                      <ImageIcon className="h-5 w-5 text-blue-800" />
                    ) : (
                      <Sparkles className="h-5 w-5 text-white" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900">
                      {version.title}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-slate-500">
                      {version.detail}
                    </span>
                  </span>
                  {isSelected && <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-700" />}
                  {!isSelected && index === 0 && (
                    <span className="sr-only">Chọn ảnh gốc</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {settingsOpen && canOpenSettings && (
        <SettingsModal
          canManageSettings={canManageSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </main>
  );
}
