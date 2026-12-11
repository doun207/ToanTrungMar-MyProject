'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRightLeft,
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  LayoutGrid,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { UI_VOCABULARY, type SessionUserDto } from '@toantrung/contracts';
import { formatCompactLeadCode } from '@/modules/01-leads/leads-helpers';
import {
  formatWaitingDuration,
  getInitials,
  type IncomingHandoverLite,
  type NavItem,
} from './workspace-shell-config';

export interface WorkspaceMobileDrawerProps {
  open: boolean;
  onClose: () => void;
  pathname: string;
  user: SessionUserDto;
  visibleWorkNav: NavItem[];
  visibleSystemNav: NavItem[];
  logout: () => Promise<void>;
}

export function WorkspaceMobileDrawer({
  open,
  onClose,
  pathname,
  user,
  visibleWorkNav,
  visibleSystemNav,
  logout,
}: WorkspaceMobileDrawerProps) {
  if (!open) return null;

  return (
    <>
      <button
        type="button"
        aria-label="Đóng thanh điều hướng"
        onClick={onClose}
        className="fixed inset-0 z-40 bg-slate-900/45 lg:hidden"
      />
      <aside
        aria-label="Menu điều hướng di động"
        className="fixed inset-y-0 left-0 z-50 w-[264px] bg-gradient-to-b from-[#071128] via-[#0B1938] to-[#0E224A] text-white shadow-2xl flex flex-col lg:hidden"
      >
        <div className="h-[54px] px-4 flex items-center justify-between border-b border-white/10">
          <Link href="/dashboard" onClick={onClose} className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-500 to-blue-700 text-white font-extrabold text-xs grid place-items-center">
              TT
            </span>
            <span className="font-display font-bold text-sm text-white">Toàn Trung CRM</span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng menu"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          <ul role="list" className="space-y-1">
            {visibleWorkNav.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onClose}
                    className={`flex items-center gap-3 min-h-10 px-3 rounded-xl text-sm font-medium transition ${
                      active
                        ? 'bg-blue-600/35 text-white font-semibold border border-sky-400/30'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>

          {visibleSystemNav.length > 0 && (
            <div className="pt-3 border-t border-white/10">
              <div className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Quản trị hệ thống
              </div>
              <ul role="list" className="space-y-1">
                {visibleSystemNav.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onClose}
                        className={`flex items-center gap-3 min-h-10 px-3 rounded-xl text-sm font-medium transition ${
                          active
                            ? 'bg-blue-600/35 text-white font-semibold'
                            : 'text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <Link
            href="/profile"
            onClick={onClose}
            className="flex items-center gap-2.5 p-2 rounded-xl bg-white/5 hover:bg-white/10"
          >
            <span className="w-8 h-8 rounded-full bg-[#2563EB] text-white font-bold text-xs grid place-items-center shrink-0">
              {getInitials(user.fullName)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">{user.fullName}</p>
              <p className="text-[11px] text-sky-200/80 truncate">{user.roleName}</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => {
              onClose();
              void logout();
            }}
            className="w-full h-9 px-3 rounded-xl bg-white/5 hover:bg-rose-500/20 text-rose-200 text-xs font-semibold inline-flex items-center justify-center gap-2"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>
    </>
  );
}

export interface WorkspaceGlobalHandoverStripProps {
  incomingHandovers: IncomingHandoverLite[];
  firstHandover: IncomingHandoverLite;
  confirmingLeadId: number | null;
  handoverPopoverOpen: boolean;
  setHandoverPopoverOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onConfirmHandover: (item: IncomingHandoverLite) => Promise<void>;
}

export function WorkspaceGlobalHandoverStrip({
  incomingHandovers,
  firstHandover,
  confirmingLeadId,
  handoverPopoverOpen,
  setHandoverPopoverOpen,
  onConfirmHandover,
}: WorkspaceGlobalHandoverStripProps) {
  return (
    <div
      role="region"
      aria-label="Lead chuyển giao chờ tiếp nhận"
      className="relative z-20 bg-amber-50/90 border-b border-amber-200/80 px-3 sm:px-5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden"
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-900 ring-1 ring-amber-400/40 text-[11px] font-bold shrink-0">
          <ArrowRightLeft className="w-3 h-3" />
          <span>Chờ tiếp nhận ({incomingHandovers.length})</span>
        </span>
        <span className="text-slate-800 font-medium truncate">
          <strong className="font-mono text-[#0F275C]" title={firstHandover.leadCode}>
            {formatCompactLeadCode(firstHandover.leadCode)}
          </strong>{' '}
          · <strong>{firstHandover.customerLabel}</strong>
          {firstHandover.fromSalesName ? ` (từ ${firstHandover.fromSalesName})` : ''}
          <span className="ml-1.5 text-amber-800">
            · {formatWaitingDuration(firstHandover.waitingMinutes)}
          </span>
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          disabled={confirmingLeadId === firstHandover.leadId}
          onClick={() => void onConfirmHandover(firstHandover)}
          className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1 transition disabled:opacity-50"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{confirmingLeadId === firstHandover.leadId ? 'Đang lưu...' : 'Xác nhận nhận'}</span>
        </button>
        {incomingHandovers.length > 1 && (
          <button
            type="button"
            onClick={() => setHandoverPopoverOpen((p) => !p)}
            className="h-7 px-2.5 rounded-lg bg-white hover:bg-amber-100/70 border border-amber-200 text-amber-950 font-semibold inline-flex items-center gap-1 transition"
          >
            <span>Tất cả ({incomingHandovers.length})</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        )}
        <Link
          href={`/leads?highlight=${firstHandover.leadId}`}
          className="h-7 px-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold inline-flex items-center"
        >
          Mở hồ sơ
        </Link>
      </div>

      {handoverPopoverOpen && incomingHandovers.length > 1 && (
        <div className="absolute right-5 top-full mt-1 w-[min(460px,calc(100vw-2rem))] rounded-2xl bg-white border border-slate-200 shadow-2xl p-3 space-y-2 z-50">
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
            <span className="font-bold text-slate-900">
              {incomingHandovers.length} Lead chuyển giao chờ bạn xác nhận
            </span>
            <button
              type="button"
              onClick={() => setHandoverPopoverOpen(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="max-h-64 overflow-y-auto space-y-1.5">
            {incomingHandovers.map((item) => (
              <div
                key={item.leadId}
                className="p-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-[#1E3A8A]" title={item.leadCode}>
                      {formatCompactLeadCode(item.leadCode)}
                    </span>
                    <span className="font-semibold text-slate-900 truncate">
                      {item.customerLabel}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {item.fromSalesName ? `Từ: ${item.fromSalesName} · ` : ''}
                    <span
                      className={
                        item.slaLevel === 'overdue'
                          ? 'text-rose-700 font-semibold'
                          : item.slaLevel === 'warning'
                            ? 'text-amber-700 font-semibold'
                            : ''
                      }
                    >
                      {formatWaitingDuration(item.waitingMinutes)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={confirmingLeadId === item.leadId}
                  onClick={() => void onConfirmHandover(item)}
                  className="shrink-0 h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Xác nhận</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export interface WorkspaceMobileBottomNavProps {
  pathname: string;
  incomingHandoversCount: number;
  unreadCount: number;
  onOpenMobileDrawer: () => void;
}

export function WorkspaceMobileBottomNav({
  pathname,
  incomingHandoversCount,
  unreadCount,
  onOpenMobileDrawer,
}: WorkspaceMobileBottomNavProps) {
  return (
    <nav
      aria-label="Điều hướng di động"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 min-h-14 pt-1 safe-area-pb backdrop-blur-md bg-white/95 border-t border-slate-200 px-1.5 sm:px-2 flex items-center justify-around gap-0.5 shadow-md print:hidden"
    >
      {[
        { href: '/dashboard', label: UI_VOCABULARY.menu.dashboard, icon: LayoutGrid },
        {
          href: '/leads',
          label: UI_VOCABULARY.menu.leads,
          icon: FileSpreadsheet,
          badge: incomingHandoversCount > 0 ? incomingHandoversCount : undefined,
        },
        { href: '/reports', label: UI_VOCABULARY.menu.reports, icon: BarChart3 },
        { href: '/notifications', label: UI_VOCABULARY.menu.notifications, icon: Bell, badge: unreadCount },
      ].map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`relative min-w-[60px] min-h-[44px] px-2 py-1 rounded-[10px] flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
              active ? 'text-[#1E3A8A] font-bold bg-blue-50/80' : 'text-slate-600 font-medium'
            }`}
          >
            <Icon aria-hidden="true" className="w-4 h-4" />
            <span>{item.label}</span>
            {item.badge !== undefined && item.badge > 0 && (
              <span className="absolute top-0.5 right-2 min-w-[16px] min-h-4 px-1 rounded-full bg-[#2563EB] text-white text-[9px] font-bold grid place-items-center">
                {item.badge}
              </span>
            )}
          </Link>
        );
      })}
      <button
        type="button"
        onClick={onOpenMobileDrawer}
        className="min-w-[60px] min-h-[44px] px-2 py-1 rounded-[10px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-600"
      >
        <Menu aria-hidden="true" className="w-4 h-4" />
        <span>Menu</span>
      </button>
    </nav>
  );
}
