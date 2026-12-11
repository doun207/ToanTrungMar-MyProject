'use client';

import React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BellRing,
  CheckCheck,
  ChevronDown,
  Clock,
  LogOut,
  UserCircle2,
} from 'lucide-react';
import type { NotificationDto, SessionUserDto } from '@toantrung/contracts';
import { isWebPushSupported } from '@/components/notifications/web-push-client';
import { getInitials, type NavItem } from './workspace-shell-config';

export interface WorkspaceTopbarMenusProps {
  user: SessionUserDto;
  pathname: string;
  unreadCount: number;
  bellOpen: boolean;
  setBellOpen: React.Dispatch<React.SetStateAction<boolean>>;
  bellRef: React.RefObject<HTMLDivElement>;
  loadingBell: boolean;
  recentNotifications: NotificationDto[];
  handleMarkAllReadQuick: () => Promise<void>;
  webPushSubscribed: boolean;
  webPushBusy: boolean;
  webPushHint: string | null;
  handleEnableWebPushFromBell: () => Promise<void>;
  desktopNotifPermission: NotificationPermission | 'unsupported';
  requestDesktopNotifPermission: () => Promise<NotificationPermission | 'unsupported'>;
  accountMenuOpen: boolean;
  setAccountMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  accountMenuRef: React.RefObject<HTMLDivElement>;
  avatarBroken: boolean;
  setAvatarBroken: React.Dispatch<React.SetStateAction<boolean>>;
  visibleSystemNav: NavItem[];
  logout: () => Promise<void>;
}

export function WorkspaceTopbarMenus({
  user,
  pathname,
  unreadCount,
  bellOpen,
  setBellOpen,
  bellRef,
  loadingBell,
  recentNotifications,
  handleMarkAllReadQuick,
  webPushSubscribed,
  webPushBusy,
  webPushHint,
  handleEnableWebPushFromBell,
  desktopNotifPermission,
  requestDesktopNotifPermission,
  accountMenuOpen,
  setAccountMenuOpen,
  accountMenuRef,
  avatarBroken,
  setAvatarBroken,
  visibleSystemNav,
  logout,
}: WorkspaceTopbarMenusProps) {
  return (
    <>
      {/* Chuông thông báo không viền hộp */}
      <div ref={bellRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setAccountMenuOpen(false);
            setBellOpen((prev) => !prev);
          }}
          aria-label={unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo'}
          aria-expanded={bellOpen}
          aria-haspopup="dialog"
          className={`relative w-8 h-8 rounded-full grid place-items-center transition-colors focus-visible:outline-2 focus-visible:outline-[#1E3A8A] ${
            bellOpen
              ? 'bg-blue-50 text-[#1E3A8A]'
              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Bell aria-hidden="true" className="w-[17px] h-[17px]" />
          {unreadCount > 0 && (
            <span className="absolute top-0.5 right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#2563EB] text-white text-[9px] font-bold grid place-items-center ring-2 ring-white tabular-nums">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {bellOpen && (
          <div
            role="dialog"
            aria-label="Thông báo gần đây"
            className="absolute right-0 mt-2 w-[min(360px,calc(100vw-16px))] sm:w-96 rounded-2xl bg-white border border-slate-200/90 shadow-2xl shadow-slate-900/10 z-50 overflow-hidden"
          >
            <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-900">Thông báo</span>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#1E3A8A] text-[11px] font-semibold">
                    {unreadCount} mới
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllReadQuick()}
                  className="text-xs font-semibold text-[#1E3A8A] hover:underline inline-flex items-center gap-1"
                >
                  <CheckCheck aria-hidden="true" className="w-3.5 h-3.5" />
                  <span>Đọc hết</span>
                </button>
              )}
            </div>

            {isWebPushSupported() && !webPushSubscribed && (
              <div className="px-4 py-2.5 bg-indigo-50/75 border-b border-indigo-100 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-indigo-950 font-semibold flex items-center gap-1.5">
                    <BellRing className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                    <span>Bật thông báo cả khi đóng web:</span>
                  </span>
                  <button
                    type="button"
                    disabled={webPushBusy}
                    onClick={() => void handleEnableWebPushFromBell()}
                    className="shrink-0 px-2.5 py-1 rounded-lg bg-[#0F275C] text-white text-[11px] font-bold hover:bg-[#1E3A8A] transition disabled:opacity-50"
                  >
                    {webPushBusy ? 'Đang bật...' : 'Bật ngay'}
                  </button>
                </div>
                {webPushHint && <p className="text-[10px] text-indigo-800">{webPushHint}</p>}
              </div>
            )}
            {!isWebPushSupported() &&
              desktopNotifPermission !== 'unsupported' &&
              desktopNotifPermission === 'default' && (
                <div className="px-4 py-2 bg-blue-50/50 border-b border-blue-100/80 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-700 font-medium">
                    Nhận báo Lead im lặng khi mở tab khác:
                  </span>
                  <button
                    type="button"
                    onClick={() => void requestDesktopNotifPermission()}
                    className="shrink-0 px-2.5 py-1 rounded-lg bg-[#0F275C] text-white text-[11px] font-semibold hover:bg-[#1E3A8A] transition"
                  >
                    Bật ngay
                  </button>
                </div>
              )}

            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
              {loadingBell ? (
                <div className="p-6 text-center text-xs text-slate-400">Đang tải...</div>
              ) : recentNotifications.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Không có thông báo mới.
                </div>
              ) : (
                recentNotifications.map((item) => {
                  const isWarn =
                    item.category.toLowerCase().includes('cảnh báo') ||
                    item.category.toLowerCase().includes('quá hạn') ||
                    item.category.toLowerCase().includes('nhắc');
                  return (
                    <Link
                      key={item.id}
                      href={item.actionUrl || '/notifications'}
                      onClick={() => setBellOpen(false)}
                      className={`block px-4 py-3 hover:bg-slate-50/80 transition ${
                        !item.isRead ? 'bg-blue-50/35' : ''
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div
                          className={`mt-0.5 w-7 h-7 rounded-lg grid place-items-center shrink-0 ${
                            isWarn
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-blue-50 text-[#1E3A8A]'
                          }`}
                        >
                          {isWarn ? (
                            <AlertTriangle aria-hidden="true" className="w-3.5 h-3.5" />
                          ) : (
                            <Bell aria-hidden="true" className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {item.title}
                            </p>
                            {!item.isRead && (
                              <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB] shrink-0" />
                            )}
                          </div>
                          <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">
                            {item.summary}
                          </p>
                          <span className="text-[11px] text-slate-400 flex items-center gap-1 mt-1">
                            <Clock aria-hidden="true" className="w-3 h-3" />
                            {new Date(item.createdAt).toLocaleString('vi-VN')}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>

            <div className="p-2 bg-slate-50/70 border-t border-slate-100 text-center">
              <Link
                href="/notifications"
                onClick={() => setBellOpen(false)}
                className="w-full h-8 rounded-xl hover:bg-slate-200/60 text-[#1E3A8A] text-xs font-semibold inline-flex items-center justify-center gap-1 transition"
              >
                <span>Xem tất cả thông báo</span>
                <ArrowUpRight aria-hidden="true" className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </div>

      <span className="hidden sm:block h-4 w-px bg-slate-200/80" aria-hidden="true" />

      {/* 1 Nút Avatar hợp nhất: Hồ sơ · Nhân sự · Cài đặt · Đăng xuất (không còn khung hộp rời rạc) */}
      <div ref={accountMenuRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setBellOpen(false);
            setAccountMenuOpen((prev) => !prev);
          }}
          aria-label={`Tài khoản ${user.fullName}`}
          aria-expanded={accountMenuOpen}
          aria-haspopup="menu"
          className={`h-8 pl-1 pr-2 rounded-full inline-flex items-center gap-2 transition-colors focus-visible:outline-2 focus-visible:outline-[#1E3A8A] ${
            accountMenuOpen
              ? 'bg-slate-100 text-slate-900'
              : 'hover:bg-slate-100/90 text-slate-700'
          }`}
        >
          {user.avatarUrl && !avatarBroken ? (
            <img
              src={user.avatarUrl}
              alt=""
              onError={() => {
                setAvatarBroken(true);
                try {
                  const raw = window.sessionStorage.getItem('tt_broken_avatar_urls');
                  const list = raw ? (JSON.parse(raw) as string[]) : [];
                  if (user.avatarUrl && !list.includes(user.avatarUrl)) {
                    window.sessionStorage.setItem(
                      'tt_broken_avatar_urls',
                      JSON.stringify([...list.slice(-10), user.avatarUrl]),
                    );
                  }
                } catch {
                  // ignore storage quota errors
                }
              }}
              className="w-6 h-6 rounded-full object-cover ring-1 ring-slate-200 shrink-0"
            />
          ) : (
            <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#0F275C] to-[#2563EB] text-white font-bold text-[10px] grid place-items-center shrink-0">
              {getInitials(user.fullName)}
            </span>
          )}
          <span className="hidden sm:inline text-xs font-semibold max-w-[124px] truncate text-slate-800">
            {user.fullName}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
              accountMenuOpen ? 'rotate-180 text-slate-700' : ''
            }`}
          />
        </button>

        {accountMenuOpen && (
          <div
            role="menu"
            aria-label="Menu tài khoản và hệ thống"
            className="absolute right-0 mt-2 w-60 rounded-2xl bg-white border border-slate-200/90 shadow-2xl shadow-slate-900/10 py-1.5 z-50"
          >
            <div className="px-3.5 py-2.5 border-b border-slate-100">
              <p className="text-xs font-bold text-slate-900 truncate">{user.fullName}</p>
              <p className="text-[11px] text-slate-500 truncate mt-0.5">{user.email}</p>
              <span className="inline-block mt-1.5 px-2 py-0.5 rounded-md bg-blue-50 text-[#1E3A8A] text-[10px] font-semibold">
                {user.roleName}
              </span>
            </div>

            <div className="py-1">
              <Link
                href="/profile"
                role="menuitem"
                onClick={() => setAccountMenuOpen(false)}
                className={`flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium transition ${
                  pathname === '/profile'
                    ? 'bg-blue-50/80 text-[#0F275C] font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <UserCircle2 className="w-4 h-4 text-slate-400" />
                <span>Hồ sơ cá nhân</span>
              </Link>
              <Link
                href="/notifications"
                role="menuitem"
                onClick={() => setAccountMenuOpen(false)}
                className={`flex items-center justify-between gap-2.5 px-3.5 py-2 text-xs font-medium transition ${
                  pathname === '/notifications'
                    ? 'bg-blue-50/80 text-[#0F275C] font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Bell className="w-4 h-4 text-slate-400" />
                  <span>Trung tâm thông báo</span>
                </span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-blue-100 text-[#1E3A8A] text-[10px] font-bold">
                    {unreadCount}
                  </span>
                )}
              </Link>
            </div>

            {visibleSystemNav.length > 0 && (
              <div className="py-1 border-t border-slate-100">
                <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Quản trị hệ thống
                </div>
                {visibleSystemNav.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className={`flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium transition ${
                        active
                          ? 'bg-blue-50/80 text-[#0F275C] font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-slate-400" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            )}

            <div className="pt-1 border-t border-slate-100">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAccountMenuOpen(false);
                  void logout();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50/80 transition text-left"
              >
                <LogOut className="w-4 h-4" />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
