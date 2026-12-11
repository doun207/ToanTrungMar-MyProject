'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowUpRight,
  BarChart3,
  Bell,
  Crosshair,
  FileSpreadsheet,
  LayoutGrid,
  Megaphone,
  Menu,
  Search,
  Settings,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  UI_VOCABULARY,
  canUserAccessTab,
  hasUserPermission,
  type NotificationDto,
} from '@toantrung/contracts';
import { apiRequest } from '../http/client';
import { publishDataSync, subscribeDataSync } from '../http/data-sync-bus';
import { useSession } from '../session/SessionContext';
import { SectionErrorBoundary } from '../components/common/WorkspaceFaultIsolation';
import { ShiftCatchUpModal } from '@/components/notifications/ShiftCatchUpModal';
import { LivePushToastBridge } from '@/components/notifications/LivePushToastBridge';
import {
  enableWebPush,
  getWebPushStatus,
} from '@/components/notifications/web-push-client';
import {
  BREADCRUMB_LABELS,
  ROUTE_REQUIRED_PERMISSION,
  ROUTE_TAB_KEY,
  prefetchRouteApiData,
  type IncomingHandoverLite,
  type NavItem,
} from './workspace-shell-config';
import { WorkspaceTopbarMenus } from './WorkspaceTopbarMenus';
import {
  WorkspaceGlobalHandoverStrip,
  WorkspaceMobileBottomNav,
  WorkspaceMobileDrawer,
} from './WorkspaceHandoverAndMobileNav';

export { getInitials, formatWaitingDuration } from './workspace-shell-config';

const GlobalCommandPalette = dynamic(
  () => import('../components/common/GlobalCommandPalette'),
  { ssr: false },
);
const AutoOverflowTooltip = dynamic(
  () => import('@/components/common/AutoOverflowTooltip').then((m) => m.AutoOverflowTooltip),
  { ssr: false },
);

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/dashboard';
  const router = useRouter();
  const {
    user,
    loading,
    unreadCount,
    setUnreadCountState,
    latestAlertNotification,
    dismissLatestAlert,
    desktopNotifPermission,
    requestDesktopNotifPermission,
    logout,
  } = useSession();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [globalSearchText, setGlobalSearchText] = useState('');
  const globalSearchInputRef = useRef<HTMLInputElement | null>(null);

  const [bellOpen, setBellOpen] = useState(false);
  const [recentNotifications, setRecentNotifications] = useState<NotificationDto[]>([]);
  const [loadingBell, setLoadingBell] = useState(false);
  const bellRef = useRef<HTMLDivElement | null>(null);
  const [shiftBriefingSignal, setShiftBriefingSignal] = useState(0);
  const [webPushSubscribed, setWebPushSubscribed] = useState<boolean>(true);
  const [webPushBusy, setWebPushBusy] = useState(false);
  const [webPushHint, setWebPushHint] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void getWebPushStatus().then((st) => {
      if (active) setWebPushSubscribed(st.subscribed);
    });
    const onOpenShift = () => setShiftBriefingSignal((n) => n + 1);
    window.addEventListener('tt-open-shift-briefing', onOpenShift);
    return () => {
      active = false;
      window.removeEventListener('tt-open-shift-briefing', onOpenShift);
    };
  }, [user]);

  const handleEnableWebPushFromBell = useCallback(async () => {
    if (!user) return;
    setWebPushBusy(true);
    setWebPushHint(null);
    try {
      const res = await enableWebPush(user.csrfToken, true);
      setWebPushHint(res.message);
      if (res.ok) setWebPushSubscribed(true);
    } catch (err) {
      setWebPushHint(err instanceof Error ? err.message : 'Không thể bật thông báo ngoài web.');
    } finally {
      setWebPushBusy(false);
    }
  }, [user]);

  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  const [incomingHandovers, setIncomingHandovers] = useState<IncomingHandoverLite[]>([]);
  const [handoverPopoverOpen, setHandoverPopoverOpen] = useState(false);
  const [confirmingLeadId, setConfirmingLeadId] = useState<number | null>(null);
  const [avatarBroken, setAvatarBroken] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !user?.avatarUrl) return false;
    try {
      const raw = window.sessionStorage.getItem('tt_broken_avatar_urls');
      if (!raw) return false;
      const list = JSON.parse(raw) as string[];
      return Array.isArray(list) && list.includes(user.avatarUrl);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!user?.avatarUrl) {
      setAvatarBroken(false);
      return;
    }
    try {
      const raw = window.sessionStorage.getItem('tt_broken_avatar_urls');
      const list = raw ? (JSON.parse(raw) as string[]) : [];
      setAvatarBroken(Array.isArray(list) && list.includes(user.avatarUrl));
    } catch {
      setAvatarBroken(false);
    }
  }, [user?.avatarUrl]);

  const currentBreadcrumb = BREADCRUMB_LABELS[pathname] || UI_VOCABULARY.menu.dashboard;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const q = params.get('search');
    if (q !== null) {
      setGlobalSearchText(q);
    } else {
      setGlobalSearchText('');
      window.dispatchEvent(new CustomEvent('tt-global-search', { detail: '' }));
    }
  }, [pathname]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncGlobalSearch = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      const next = typeof detail === 'string' ? detail : '';
      setGlobalSearchText((prev) => (prev === next ? prev : next));
    };
    window.addEventListener('tt-global-search', syncGlobalSearch as EventListener);
    return () =>
      window.removeEventListener('tt-global-search', syncGlobalSearch as EventListener);
  }, []);

  useEffect(() => {
    if (
      user?.email &&
      globalSearchText.trim().toLowerCase() === user.email.trim().toLowerCase() &&
      document.activeElement !== globalSearchInputRef.current
    ) {
      setGlobalSearchText('');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('tt-global-search', { detail: '' }));
      }
    }
  }, [user?.email, globalSearchText]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
        return;
      }
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (!isInputFocused && e.key === '/') {
        e.preventDefault();
        globalSearchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const fetchIncomingHandovers = useCallback(async () => {
    if (!user || !hasUserPermission(user, 'LEAD_VIEW_OWN')) {
      setIncomingHandovers([]);
      return;
    }
    try {
      const res = await apiRequest<{ incomingHandovers?: IncomingHandoverLite[] }>(
        '/api/v1/dashboard/personal',
        { skipCache: true },
      );
      setIncomingHandovers(res.incomingHandovers || []);
    } catch {
      // silent
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setIncomingHandovers([]);
      return;
    }
    void fetchIncomingHandovers();
    let handoverSyncTimer: number | null = null;
    const unsub = subscribeDataSync(['leads', 'notifications'], () => {
      if (handoverSyncTimer !== null) {
        window.clearTimeout(handoverSyncTimer);
      }
      handoverSyncTimer = window.setTimeout(() => {
        handoverSyncTimer = null;
        void fetchIncomingHandovers();
      }, 400);
    });
    return () => {
      if (handoverSyncTimer !== null) {
        window.clearTimeout(handoverSyncTimer);
      }
      unsub();
    };
  }, [user, fetchIncomingHandovers]);

  // Background Idle Pre-Warmer: chỉ warm 1 lần sau khi trang hiện tại đã ổn định (không tranh chấp CPU khi bấm chuyển tab)
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;

  useEffect(() => {
    if (!user || typeof window === 'undefined') return;
    const candidateRoutes = ['/dashboard', '/leads', '/sales', '/tracking', '/ads', '/reports', '/design'].filter((href) => {
      const tabKey = ROUTE_TAB_KEY[href];
      const reqPerm = ROUTE_REQUIRED_PERMISSION[href];
      if (tabKey) return canUserAccessTab(user, tabKey, reqPerm);
      return !reqPerm || hasUserPermission(user, reqPerm);
    });

    let timers: number[] = [];
    const scheduleWarmup = (initialDelayMs: number) => {
      for (const id of timers) window.clearTimeout(id);
      timers = [];
      const currentPath = pathnameRef.current;
      const targets = candidateRoutes.filter(
        (href) => !(currentPath === href || currentPath.startsWith(`${href}/`)),
      );
      targets.forEach((href, idx) => {
        const timerId = window.setTimeout(() => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
          router.prefetch(href);
          prefetchRouteApiData(href);
        }, initialDelayMs + idx * 450);
        timers.push(timerId);
      });
    };

    scheduleWarmup(2200);

    const onScopeChange = () => scheduleWarmup(1800);
    window.addEventListener('tt-dashboard-scope-change', onScopeChange);
    return () => {
      for (const id of timers) window.clearTimeout(id);
      window.removeEventListener('tt-dashboard-scope-change', onScopeChange);
    };
  }, [user, router]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const pendingCount = incomingHandovers.length;
    if (pendingCount > 0) {
      document.title = `(${pendingCount} chờ nhận) Toàn Trung CRM`;
    } else if (unreadCount > 0) {
      document.title = `(${unreadCount}) Toàn Trung CRM`;
    } else {
      document.title = 'Toàn Trung CRM';
    }
  }, [incomingHandovers.length, unreadCount]);

  const handleQuickConfirmHandover = async (item: IncomingHandoverLite) => {
    if (!user || confirmingLeadId !== null) return;
    setConfirmingLeadId(item.leadId);
    try {
      await apiRequest(`/api/v1/leads/${item.leadId}`, {
        method: 'PATCH',
        csrfToken: user.csrfToken,
        body: {
          action: 'confirm_receive',
          expectedVersion: item.version,
        },
      });
      setIncomingHandovers((prev) => prev.filter((x) => x.leadId !== item.leadId));
      publishDataSync(['leads', 'reports', 'notifications'], 'mutation:confirm_receive');
    } catch {
      void fetchIncomingHandovers();
    } finally {
      setConfirmingLeadId(null);
    }
  };

  const fetchBellNotifications = useCallback(async () => {
    setLoadingBell(true);
    try {
      const res = await apiRequest<{ items: NotificationDto[]; unreadCount: number }>(
        '/api/v1/notifications',
        { skipCache: true },
      );
      setRecentNotifications((res.items || []).slice(0, 6));
      setUnreadCountState(res.unreadCount ?? 0);
    } catch {
      // ignore
    } finally {
      setLoadingBell(false);
    }
  }, [setUnreadCountState]);

  useEffect(() => {
    if (bellOpen) {
      void fetchBellNotifications();
    }
  }, [bellOpen, fetchBellNotifications]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBellOpen(false);
        setAccountMenuOpen(false);
        setHandoverPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const handleMarkAllReadQuick = async () => {
    if (!user || unreadCount === 0) return;
    try {
      const res = await apiRequest<{ items: NotificationDto[]; unreadCount: number }>(
        '/api/v1/notifications',
        {
          method: 'PATCH',
          csrfToken: user.csrfToken,
          body: { markAll: true },
        },
      );
      setRecentNotifications((res.items || []).slice(0, 6));
      setUnreadCountState(res.unreadCount ?? 0);
    } catch {
      // ignore
    }
  };

  const isFullBleed = pathname === '/design';
  const currentTabKeyForRoute = ROUTE_TAB_KEY[pathname];
  const requiredPermForCurrentRoute = ROUTE_REQUIRED_PERMISSION[pathname];
  const isRouteUnauthorized = Boolean(
    user &&
    ((currentTabKeyForRoute &&
      !canUserAccessTab(user, currentTabKeyForRoute, requiredPermForCurrentRoute)) ||
      (!currentTabKeyForRoute &&
        requiredPermForCurrentRoute &&
        !hasUserPermission(user, requiredPermForCurrentRoute))),
  );

  useEffect(() => {
    if (!loading && isRouteUnauthorized) {
      router.replace('/dashboard');
    }
  }, [loading, isRouteUnauthorized, router]);

  const workNav: NavItem[] = [
    {
      href: '/dashboard',
      tabKey: 'dashboard',
      label: UI_VOCABULARY.menu.dashboard,
      shortLabel: 'Tổng quan',
      icon: LayoutGrid,
      requiredPermission: 'DASHBOARD_VIEW',
    },
    {
      href: '/leads',
      tabKey: 'leads',
      label: UI_VOCABULARY.menu.leads,
      shortLabel: 'Quản lí khách',
      icon: FileSpreadsheet,
      badge: incomingHandovers.length > 0 ? incomingHandovers.length : undefined,
      requiredPermission: 'LEAD_VIEW_OWN',
    },
    {
      href: '/sales',
      tabKey: 'sales',
      label: UI_VOCABULARY.menu.sales,
      shortLabel: 'Kinh doanh',
      icon: UserCheck,
      requiredPermission: 'LEAD_VIEW_OWN',
    },
    {
      href: '/tracking',
      tabKey: 'tracking',
      label: UI_VOCABULARY.menu.campaigns,
      shortLabel: 'Chiến dịch',
      icon: Crosshair,
      requiredPermission: 'TRACKING_ADS_OPTIMIZE',
    },
    {
      href: '/ads',
      tabKey: 'ads',
      label: UI_VOCABULARY.menu.seo,
      shortLabel: 'SEO',
      icon: Megaphone,
      requiredPermission: 'AI_MARKETING_SEO',
    },
    {
      href: '/reports',
      tabKey: 'reports',
      label: UI_VOCABULARY.menu.reports,
      shortLabel: 'Báo cáo',
      icon: BarChart3,
      requiredPermission: 'DASHBOARD_VIEW',
    },
    {
      href: '/design',
      tabKey: 'design',
      label: UI_VOCABULARY.menu.design,
      shortLabel: 'Thiết kế AI',
      icon: Sparkles,
      requiredPermission: 'AI_DESIGN',
    },
  ];

  const systemNav: NavItem[] = [
    {
      href: '/admin/users',
      label: UI_VOCABULARY.menu.users,
      shortLabel: 'Nhân sự',
      icon: Users,
      adminOnly: true,
      requiredPermission: 'SYSTEM_USER_ADMIN',
    },
    {
      href: '/settings',
      label: UI_VOCABULARY.menu.settings,
      shortLabel: 'Cài đặt',
      icon: Settings,
      adminOnly: true,
      requiredPermission: 'SYSTEM_USER_ADMIN',
    },
  ];

  const showTopbarSearch =
    pathname === '/dashboard' ||
    pathname === '/leads' ||
    pathname.startsWith('/leads/') ||
    pathname === '/tracking' ||
    pathname === '/reports' ||
    pathname === '/design';

  const topbarSearchPlaceholder =
    pathname === '/leads' || pathname.startsWith('/leads/')
      ? 'Tìm SĐT, khách, mã Lead...'
      : `Tìm nhanh trong ${currentBreadcrumb}...`;

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col w-full">
        <div className="h-[54px] bg-white/90 border-b border-slate-200/75 px-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-7 w-28 rounded-lg bg-slate-200/80 animate-pulse" />
            <div className="hidden lg:flex items-center gap-2">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="h-7 w-20 rounded-lg bg-slate-100 animate-pulse" />
              ))}
            </div>
          </div>
          <div className="h-8 w-44 rounded-full bg-slate-100 animate-pulse" />
        </div>
        <div className="p-4 space-y-3">
          <div className="h-24 rounded-2xl bg-white border border-slate-200/80 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-[108px] rounded-2xl bg-white border border-slate-200/80 animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!user || isRouteUnauthorized) {
    return null;
  }

  const visibleWorkNav = workNav.filter((item) => {
    if (item.adminOnly && user.roleCode !== 'ADMIN') return false;
    if (item.tabKey) return canUserAccessTab(user, item.tabKey, item.requiredPermission);
    return !item.requiredPermission || hasUserPermission(user, item.requiredPermission);
  });

  const visibleSystemNav = systemNav.filter(
    (item) =>
      (!item.adminOnly || user.roleCode === 'ADMIN') &&
      (!item.requiredPermission || hasUserPermission(user, item.requiredPermission)),
  );

  const showGlobalHandoverStrip =
    incomingHandovers.length > 0 &&
    pathname !== '/dashboard' &&
    pathname !== '/leads';

  const firstHandover = incomingHandovers[0] || null;

  return (
    <div
      className={
        isFullBleed
          ? 'h-dvh bg-[#F8FAFC] text-slate-800 flex flex-col w-full overflow-hidden'
          : 'min-h-screen bg-[#F8FAFC] text-slate-800 flex flex-col w-full'
      }
    >
      <a
        href="#main-workspace-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-[10px] focus:bg-[#0B1D48] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Chuyển đến nội dung chính
      </a>

      {/* Drawer điều hướng chỉ dành cho tablet / mobile (< lg) */}
      <WorkspaceMobileDrawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        pathname={pathname}
        user={user}
        visibleWorkNav={visibleWorkNav}
        visibleSystemNav={visibleSystemNav}
        logout={logout}
      />

      {/* ===================================================================== */}
      {/* TOPBAR TINH GIẢN CHUẨN LINEAR / STRIPE (54px, không khung hộp thô)     */}
      {/* Chỉ 3 điểm chạm bên phải: Tìm nhanh mềm · Chuông mảnh · Menu Avatar   */}
      {/* ===================================================================== */}
      <header className="sticky top-0 z-30 h-[54px] shrink-0 bg-white border-b border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04)] px-3 sm:px-5 flex items-center justify-between gap-3 print:hidden">
        {/* Trái: Thương hiệu thanh thoát + Menu 6 phân hệ có vạch nhấn mảnh */}
        <div className="flex items-center gap-2.5 lg:gap-4 min-w-0 h-full">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Mở menu điều hướng"
            className="lg:hidden w-8 h-8 rounded-full text-slate-600 hover:text-slate-900 hover:bg-slate-100 grid place-items-center shrink-0"
          >
            <Menu aria-hidden="true" className="w-4 h-4" />
          </button>

          <Link
            href="/dashboard"
            className="flex items-center gap-2 shrink-0 focus-visible:outline-2 focus-visible:outline-[#1E3A8A] rounded-lg"
          >
            <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#0B1F4D] via-[#1E3A8A] to-[#2563EB] text-white font-extrabold text-[11px] tracking-tight grid place-items-center shadow-xs shrink-0">
              TT
            </span>
            <span className="hidden sm:inline font-display font-bold tracking-tight text-[14px] text-slate-900">
              Toàn Trung
            </span>
          </Link>

          <span className="hidden lg:block h-4 w-px bg-slate-200/90 shrink-0" aria-hidden="true" />

          <span className="lg:hidden text-slate-900 font-bold text-sm truncate">
            {currentBreadcrumb}
          </span>

          {/* Menu chính: nền dịu khi active + vạch nhấn 2px thanh lịch dưới mép */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden lg:flex items-center gap-0.5 xl:gap-1 h-full min-w-0"
          >
            {visibleWorkNav.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  onMouseEnter={() => prefetchRouteApiData(item.href)}
                  onFocus={() => prefetchRouteApiData(item.href)}
                  onPointerDown={() => prefetchRouteApiData(item.href)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative h-full inline-flex items-center px-1 group focus-visible:outline-none`}
                >
                  <span
                    className={`inline-flex items-center gap-1.5 h-8 px-2.5 xl:px-3 rounded-lg text-[13px] whitespace-nowrap transition-colors group-focus-visible:ring-2 group-focus-visible:ring-[#1E3A8A]/40 ${active
                        ? 'bg-blue-50/85 text-[#0F275C] font-semibold'
                        : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100/75 font-medium'
                      }`}
                  >
                    <Icon
                      aria-hidden="true"
                      className={`w-[15px] h-[15px] shrink-0 transition-colors ${active ? 'text-[#1E3A8A]' : 'text-slate-400 group-hover:text-slate-600'
                        }`}
                    />
                    <span className="hidden 2xl:inline">{item.label}</span>
                    <span className="2xl:hidden">{item.shortLabel || item.label}</span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        title={`${item.badge} Lead chờ xác nhận tiếp nhận`}
                        className="ml-0.5 inline-flex items-center justify-center min-w-[17px] h-[17px] px-1 rounded-full bg-amber-500/15 text-amber-800 ring-1 ring-amber-400/50 text-[10px] font-bold tabular-nums"
                      >
                        {item.badge}
                      </span>
                    )}
                  </span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-2.5 bottom-0 h-[2px] rounded-t-full bg-[#1E3A8A]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Phải: Chỉ 3 điểm chạm tinh tế — Tìm kiếm mềm · Chuông không viền · Menu Avatar hợp nhất */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {showTopbarSearch && (
            <div className="hidden md:flex w-44 xl:w-56 2xl:w-64 items-center gap-2 h-8 px-3 rounded-full bg-slate-100/80 hover:bg-slate-100 focus-within:bg-white border border-transparent focus-within:border-[#1E3A8A]/35 focus-within:ring-4 focus-within:ring-blue-500/10 text-xs text-slate-800 transition-all">
              <Search aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <label htmlFor="tt-global-search-input" className="sr-only">
                {topbarSearchPlaceholder}
              </label>
              <input
                id="tt-global-search-input"
                ref={globalSearchInputRef}
                type="search"
                name="tt-crm-scoped-search"
                autoComplete="off"
                spellCheck={false}
                value={globalSearchText}
                onChange={(e) => {
                  const val = e.target.value;
                  setGlobalSearchText(val);
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('tt-global-search', { detail: val }));
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && globalSearchText) {
                    setGlobalSearchText('');
                    if (typeof window !== 'undefined') {
                      window.dispatchEvent(new CustomEvent('tt-global-search', { detail: '' }));
                    }
                  }
                }}
                placeholder={topbarSearchPlaceholder}
                className="flex-1 bg-transparent outline-none text-xs text-slate-800 placeholder:text-slate-400 min-w-0"
              />
              {globalSearchText ? (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => {
                    setGlobalSearchText('');
                    if (typeof window !== 'undefined') {
                      window.dispatchEvent(new CustomEvent('tt-global-search', { detail: '' }));
                    }
                  }}
                  className="w-4 h-4 rounded-full hover:bg-slate-200 text-slate-500 text-xs font-bold grid place-items-center shrink-0"
                >
                  ×
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setCommandPaletteOpen(true)}
                  title="Mở Thanh Lệnh Toàn Cục (Ctrl + K)"
                  className="text-[10px] font-mono text-slate-500 hover:text-[#1E3A8A] bg-white/90 hover:bg-blue-50 px-1.5 py-0.5 rounded-md shadow-[0_1px_0_rgba(15,23,42,0.08)] shrink-0 transition"
                >
                  Ctrl K
                </button>
              )}
            </div>
          )}

          {!showTopbarSearch && (
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              title="Mở Thanh Lệnh Toàn Cục (Ctrl + K)"
              className="hidden md:inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-slate-100/80 hover:bg-slate-200/70 text-xs font-medium text-slate-600 transition"
            >
              <Search aria-hidden="true" className="w-3.5 h-3.5 text-slate-400" />
              <span>Tìm &amp; Lệnh nhanh</span>
              <kbd className="text-[10px] font-mono text-slate-500 bg-white px-1.5 py-0.5 rounded-md">
                Ctrl K
              </kbd>
            </button>
          )}

          {showTopbarSearch && (
            <button
              type="button"
              onClick={() => setMobileSearchOpen(!mobileSearchOpen)}
              aria-label="Mở ô tìm kiếm"
              aria-expanded={mobileSearchOpen}
              className="md:hidden w-8 h-8 rounded-full hover:bg-slate-100 text-slate-500 grid place-items-center"
            >
              <Search aria-hidden="true" className="w-4 h-4" />
            </button>
          )}

          <WorkspaceTopbarMenus
            user={user}
            pathname={pathname}
            unreadCount={unreadCount}
            bellOpen={bellOpen}
            setBellOpen={setBellOpen}
            bellRef={bellRef}
            loadingBell={loadingBell}
            recentNotifications={recentNotifications}
            handleMarkAllReadQuick={handleMarkAllReadQuick}
            webPushSubscribed={webPushSubscribed}
            webPushBusy={webPushBusy}
            webPushHint={webPushHint}
            handleEnableWebPushFromBell={handleEnableWebPushFromBell}
            desktopNotifPermission={desktopNotifPermission}
            requestDesktopNotifPermission={requestDesktopNotifPermission}
            accountMenuOpen={accountMenuOpen}
            setAccountMenuOpen={setAccountMenuOpen}
            accountMenuRef={accountMenuRef}
            avatarBroken={avatarBroken}
            setAvatarBroken={setAvatarBroken}
            visibleSystemNav={visibleSystemNav}
            logout={logout}
          />
        </div>
      </header>

      {/* Dải nhắc Chuyển giao Lead im lặng trên toàn hệ thống (chỉ hiện ngoài trang Tổng quan & Lead) */}
      {showGlobalHandoverStrip && firstHandover && (
        <WorkspaceGlobalHandoverStrip
          incomingHandovers={incomingHandovers}
          firstHandover={firstHandover}
          confirmingLeadId={confirmingLeadId}
          handoverPopoverOpen={handoverPopoverOpen}
          setHandoverPopoverOpen={setHandoverPopoverOpen}
          onConfirmHandover={handleQuickConfirmHandover}
        />
      )}

      {mobileSearchOpen && (
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2.5 flex items-center gap-2 shrink-0">
          <Search aria-hidden="true" className="w-4 h-4 text-slate-400 shrink-0" />
          <label htmlFor="tt-mobile-search-input" className="sr-only">
            Tìm kiếm trong {currentBreadcrumb}
          </label>
          <input
            id="tt-mobile-search-input"
            type="search"
            autoComplete="off"
            value={globalSearchText}
            onChange={(e) => {
              const val = e.target.value;
              setGlobalSearchText(val);
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('tt-global-search', { detail: val }));
              }
            }}
            placeholder={`Tìm kiếm trong ${currentBreadcrumb}...`}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                setMobileSearchOpen(false);
              }
            }}
            className="flex-1 text-xs bg-transparent outline-none text-slate-800"
          />
          <button
            type="button"
            onClick={() => setMobileSearchOpen(false)}
            className="text-xs text-slate-500 px-2 py-1"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Vùng nội dung chính rộng 100% có cô lập lỗi SectionErrorBoundary */}
      <main
        id="main-workspace-content"
        tabIndex={-1}
        className={
          isFullBleed
            ? 'flex-1 min-h-0 min-w-0 w-full overflow-x-clip overflow-y-auto flex flex-col p-0 pb-20 md:pb-0 bg-[#F8FAFC] focus:outline-none'
            : 'flex-1 min-w-0 w-full overflow-x-clip px-2.5 sm:px-3.5 py-2.5 pb-20 md:pb-4 bg-[#F8FAFC] focus:outline-none'
        }
      >
        <SectionErrorBoundary key={pathname} sectionTitle={currentBreadcrumb}>
          {children}
        </SectionErrorBoundary>
      </main>

      {user && (
        <ShiftCatchUpModal
          userId={user.id}
          csrfToken={user.csrfToken}
          forceOpenSignal={shiftBriefingSignal}
        />
      )}

      {commandPaletteOpen && (
        <GlobalCommandPalette
          open={commandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
          user={user}
        />
      )}

      <AutoOverflowTooltip />

      {/* Thanh điều hướng di động (< 768px) */}
      <WorkspaceMobileBottomNav
        pathname={pathname}
        incomingHandoversCount={incomingHandovers.length}
        unreadCount={unreadCount}
        onOpenMobileDrawer={() => setMobileOpen(true)}
      />

      {/* Thông báo nổi im lặng (không âm thanh) */}
      {latestAlertNotification && (
        <div
          role="alert"
          data-testid="global-incoming-alert-toast"
          className="fixed bottom-16 md:bottom-5 right-4 z-50 w-[min(380px,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl shadow-slate-900/15"
        >
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#1E3A8A] grid place-items-center shrink-0">
              <Bell aria-hidden="true" className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#1E3A8A]">
                  {latestAlertNotification.category || 'Thông báo mới'}
                </span>
                <button
                  type="button"
                  onClick={dismissLatestAlert}
                  aria-label="Đóng thông báo nổi"
                  className="text-slate-400 hover:text-slate-700 p-0.5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs font-bold text-slate-900 leading-snug">
                {latestAlertNotification.title}
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {latestAlertNotification.summary}
              </p>
              <div className="pt-1.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const targetUrl = latestAlertNotification.actionUrl || '/leads';
                    const nid = latestAlertNotification.id;
                    dismissLatestAlert();
                    if (user) {
                      void apiRequest('/api/v1/notifications', {
                        method: 'PATCH',
                        csrfToken: user.csrfToken,
                        body: { notificationId: nid },
                      })
                        .then(() => setUnreadCountState(Math.max(0, unreadCount - 1)))
                        .catch(() => { });
                    }
                    router.push(targetUrl);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#0F275C] hover:bg-[#1E3A8A] text-white text-xs font-semibold inline-flex items-center gap-1 transition"
                >
                  <span>{latestAlertNotification.actionLabel || 'Mở hồ sơ ngay'}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={dismissLatestAlert}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-100"
                >
                  Để sau
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <LivePushToastBridge />
    </div>
  );
}
