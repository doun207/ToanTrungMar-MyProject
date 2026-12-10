import type React from 'react';
import {
  UI_VOCABULARY,
  type BaPermissionKey,
  type WorkspaceTabKey,
} from '@toantrung/contracts';
import { prefetchApiCache } from '../http/client';
import { readCurrentDashboardScope } from '../dashboard/useDashboardScope';

function appendCustomScopeParams(
  qs: URLSearchParams,
  scope: { preset: string; from: string; to: string },
): void {
  if (scope.preset === 'CUSTOM' && scope.from && scope.to) {
    qs.set('from', scope.from);
    qs.set('to', scope.to);
  }
}

export function prefetchRouteApiData(href: string): void {
  const scope = readCurrentDashboardScope();
  const preset = scope.preset || '7D';
  const websiteId = scope.websiteId || 'all';

  if (href === '/dashboard') {
    const qs = new URLSearchParams({
      websiteId: 'all',
      preset,
      compact: '1',
    });
    appendCustomScopeParams(qs, scope);
    prefetchApiCache(`/api/v1/reports?${qs.toString()}`);
    prefetchApiCache('/api/v1/dashboard/personal');
    return;
  }

  if (href === '/leads') {
    prefetchApiCache('/api/v1/leads?includeSpam=true');
    return;
  }

  if (href === '/sales') {
    prefetchApiCache('/api/v1/sales/activity?preset=30D');
    return;
  }

  if (href === '/tracking') {
    const qs = new URLSearchParams({
      view: 'spec',
      websiteId,
      preset,
      page: '1',
      pageSize: '60',
      adsPage: '1',
      adsPageSize: '100',
      adsScope: 'all',
    });
    appendCustomScopeParams(qs, scope);
    prefetchApiCache(`/api/v1/tracking?${qs.toString()}`);
    return;
  }

  if (href === '/ads') {
    const qs = new URLSearchParams({
      view: 'spec',
      websiteId,
      preset,
      page: '1',
      pageSize: '60',
      contentPage: '1',
      minImpr: '30',
      maxCtr: '3',
    });
    appendCustomScopeParams(qs, scope);
    prefetchApiCache(`/api/v1/ads?${qs.toString()}`);
    return;
  }

  if (href === '/reports') {
    const qs = new URLSearchParams({
      view: 'spec',
      websiteId,
      preset,
      granularity: 'day',
      pendingPage: '1',
      pageSize: '20',
    });
    appendCustomScopeParams(qs, scope);
    prefetchApiCache(`/api/v1/reports?${qs.toString()}`);

    const legacyQs = new URLSearchParams({
      websiteId,
      preset,
    });
    appendCustomScopeParams(legacyQs, scope);
    prefetchApiCache(`/api/v1/reports?${legacyQs.toString()}`);
    return;
  }

  if (href === '/design') {
    prefetchApiCache('/api/v1/design');
  }
}

export interface NavItem {
  href: string;
  tabKey?: WorkspaceTabKey;
  label: string;
  shortLabel?: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  badge?: number;
  adminOnly?: boolean;
  requiredPermission?: BaPermissionKey;
}

export interface IncomingHandoverLite {
  leadId: number;
  leadCode: string;
  version: number;
  customerLabel: string;
  projectName: string | null;
  fromSalesName: string | null;
  transferReason: string | null;
  waitingMinutes: number;
  slaLevel: 'normal' | 'warning' | 'overdue';
}

export const ROUTE_TAB_KEY: Record<string, WorkspaceTabKey> = {
  '/dashboard': 'dashboard',
  '/leads': 'leads',
  '/leads/preview': 'leads',
  '/sales': 'sales',
  '/sales/preview': 'sales',
  '/tracking': 'tracking',
  '/ads': 'ads',
  '/reports': 'reports',
  '/design': 'design',
};

export const ROUTE_REQUIRED_PERMISSION: Record<string, BaPermissionKey> = {
  '/dashboard': 'DASHBOARD_VIEW',
  '/leads': 'LEAD_VIEW_OWN',
  '/leads/preview': 'LEAD_VIEW_OWN',
  '/sales': 'LEAD_VIEW_OWN',
  '/sales/preview': 'LEAD_VIEW_OWN',
  '/tracking': 'TRACKING_ADS_OPTIMIZE',
  '/ads': 'AI_MARKETING_SEO',
  '/reports': 'DASHBOARD_VIEW',
  '/design': 'AI_DESIGN',
  '/admin/users': 'SYSTEM_USER_ADMIN',
  '/settings': 'SYSTEM_USER_ADMIN',
};

export const BREADCRUMB_LABELS: Record<string, string> = {
  '/dashboard': UI_VOCABULARY.menu.dashboard,
  '/leads': UI_VOCABULARY.menu.leads,
  '/leads/preview': `${UI_VOCABULARY.menu.leads} (Xem trước)`,
  '/sales': UI_VOCABULARY.menu.sales,
  '/sales/preview': `${UI_VOCABULARY.menu.sales} (Xem trước)`,
  '/tracking': UI_VOCABULARY.menu.campaigns,
  '/ads': UI_VOCABULARY.menu.seo,
  '/reports': UI_VOCABULARY.menu.reports,
  '/design': UI_VOCABULARY.menu.design,
  '/notifications': UI_VOCABULARY.menu.notifications,
  '/profile': UI_VOCABULARY.menu.profile,
  '/admin/users': UI_VOCABULARY.menu.users,
  '/settings': UI_VOCABULARY.menu.settings,
};

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return 'TT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatWaitingDuration(minutes: number): string {
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return `${days} ngày trước`;
}
