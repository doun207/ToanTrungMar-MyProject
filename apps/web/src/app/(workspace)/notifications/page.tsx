'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { NotificationDto, ReportsDashboardDto } from '@toantrung/contracts';
import {
  Bell,
  Building2,
  Check,
  CheckCheck,
  Clock,
  Eye,
  FileText,
  MailOpen,
  PenSquare,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useSession } from '@/core/session/SessionContext';
import { apiRequest } from '@/core/http/client';
import { subscribeDataSync } from '@/core/http/data-sync-bus';
import { formatVnDate } from '@/core/format/date';
import { SafeHtmlRenderer } from '@/components/common/SafeHtmlRenderer';

type DepartmentScopeCode =
  | 'ALL'
  | 'KINH_DOANH'
  | 'MARKETING_SEO'
  | 'ADS'
  | 'KY_THUAT_THIET_KE';

interface ScopedNotificationItem extends NotificationDto {
  departmentScope?: DepartmentScopeCode;
  departmentLabel?: string;
}

interface DispatchedReportItem {
  id: number;
  reportCode: string;
  status: 'DRAFT' | 'ISSUED';
  title: string;
  summary: string;
  contentHtml: string;
  targetDepartments: string[];
  reportingPeriod: string;
  authorName: string;
  authorRole: string;
  createdAt: string;
}

const DEPARTMENT_OPTIONS: Array<{ code: DepartmentScopeCode; label: string }> = [
  { code: 'ALL', label: 'ToÃ n cÃ´ng ty (Táº¥t cáº£ phÃ²ng ban)' },
  { code: 'KINH_DOANH', label: 'PhÃ²ng Kinh doanh' },
  { code: 'MARKETING_SEO', label: 'PhÃ²ng Marketing & SEO' },
  { code: 'ADS', label: 'Bá»™ pháº­n Quáº£ng cÃ¡o Ads' },
  { code: 'KY_THUAT_THIET_KE', label: 'Bá»™ pháº­n Thiáº¿t káº¿ Ká»¹ thuáº­t' },
];

function getRelativeTimeVi(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const diffMin = Math.max(1, Math.floor(diffMs / 60000));
  if (diffMin < 60) return `${diffMin} phÃºt trÆ°á»›c`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giá» trÆ°á»›c`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 7) return `${diffDays} ngÃ y trÆ°á»›c`;
  return formatVnDate(isoDate);
}

export default function NotificationsPage() {
  const { user, unreadCount, refreshUnreadCount, setUnreadCountState } = useSession();

  const [activeTab, setActiveTab] = useState<'inbox' | 'reports' | 'compose'>('inbox');
  const [readFilter, setReadFilter] = useState<'all' | 'unread'>('all');
  const [deptFilter, setDeptFilter] = useState<DepartmentScopeCode>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [scopedItems, setScopedItems] = useState<ScopedNotificationItem[]>([]);
  const [userDepartmentCode, setUserDepartmentCode] =
    useState<DepartmentScopeCode>('ALL');
  const [userDepartmentLabel, setUserDepartmentLabel] = useState<string>(
    'ToÃ n cÃ´ng ty',
  );
  const [canSendFullReport, setCanSendFullReport] = useState<boolean>(false);
  const [reports, setReports] = useState<DispatchedReportItem[]>([]);
  const [selectedReport, setSelectedReport] =
    useState<DispatchedReportItem | null>(null);

  // Report Composer states
  const [reportTitle, setReportTitle] = useState('');
  const [reportSummary, setReportSummary] = useState('');
  const [reportBodyText, setReportBodyText] = useState('');
  const [selectedTargetDepts, setSelectedTargetDepts] = useState<DepartmentScopeCode[]>([
    'ALL',
  ]);
  const [loadingLiveMetrics, setLoadingLiveMetrics] = useState(false);

  const loadNotificationCenter = useCallback(async (silent = false) => {
    if (!silent) setBusy(true);
    try {
      const data = await apiRequest<{
        items: ScopedNotificationItem[];
        unreadCount: number;
        userDepartmentCode: DepartmentScopeCode;
        userDepartmentLabel: string;
        canSendFullReport: boolean;
        reports: DispatchedReportItem[];
      }>('/api/v1/notifications', { skipCache: silent });

      setScopedItems(data.items || []);
      setUnreadCountState(data.unreadCount ?? 0);
      setUserDepartmentCode(data.userDepartmentCode || 'ALL');
      setUserDepartmentLabel(data.userDepartmentLabel || 'PhÃ²ng ban');
      setCanSendFullReport(Boolean(data.canSendFullReport));
      setReports(data.reports || []);

      if (!data.canSendFullReport && data.userDepartmentCode) {
        setSelectedTargetDepts([data.userDepartmentCode]);
      }

      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const rptId = Number(params.get('reportId'));
        if (rptId && data.reports) {
          const found = data.reports.find((r) => r.id === rptId);
          if (found) {
            setSelectedReport(found);
          }
        }
      }
    } catch {
      // ignore error
    } finally {
      if (!silent) setBusy(false);
    }
  }, [setUnreadCountState]);

  useEffect(() => {
    void loadNotificationCenter(false);
    return subscribeDataSync(['notifications', 'leads', 'design', 'reports'], () => {
      void loadNotificationCenter(true);
    });
  }, [loadNotificationCenter]);

  useEffect(() => {
    if (!feedbackMsg) return;
    const t = window.setTimeout(() => setFeedbackMsg(null), 3800);
    return () => window.clearTimeout(t);
  }, [feedbackMsg]);

  const handleMarkOne = async (notificationId: number) => {
    if (!user) return;
    setBusy(true);
    try {
      await apiRequest('/api/v1/notifications', {
        method: 'PATCH',
        csrfToken: user.csrfToken,
        body: { notificationId },
      });
      await refreshUnreadCount();
      await loadNotificationCenter();
    } finally {
      setBusy(false);
    }
  };

  const handleMarkAll = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await apiRequest('/api/v1/notifications', {
        method: 'PATCH',
        csrfToken: user.csrfToken,
        body: { markAll: true },
      });
      await refreshUnreadCount();
      await loadNotificationCenter();
      setFeedbackMsg('ÄÃ£ Ä‘Ã¡nh dáº¥u toÃ n bá»™ thÃ´ng bÃ¡o lÃ  Ä‘Ã£ Ä‘á»c.');
    } finally {
      setBusy(false);
    }
  };

  const handleFillExecutiveMetrics = async () => {
    setLoadingLiveMetrics(true);
    setErrorMsg(null);
    try {
      const reportData = await apiRequest<ReportsDashboardDto>(
        '/api/v1/reports?preset=30d',
      );
      const ov = reportData.overview;
      const mkt = reportData.marketingSummary;
      const dsn = reportData.designSummary;
      const todayStr = formatVnDate(new Date());

      if (canSendFullReport) {
        setReportTitle(
          `BÃ¡o cÃ¡o Äiá»u hÃ nh Tá»•ng há»£p ToÃ n CÃ´ng ty â€” NgÃ y ${todayStr}`,
        );
        setReportSummary(
          `Tá»•ng há»£p thá»±c táº¿: ${ov.totalLeadsL1} Lead tiáº¿p nháº­n (Há»£p lá»‡ L2: ${ov.validLeadsL2}, Hiá»‡u quáº£ L3: ${ov.effectiveLeadsL3}), chá»‘t ${ov.wonCount} há»£p Ä‘á»“ng (${ov.winRateText}), ${ov.unansweredQuoteCount} há»“ sÆ¡ Ä‘Ã£ gá»­i bÃ¡o giÃ¡ Ä‘ang theo dÃµi.`,
        );
        setReportBodyText(
          [
            `I. Tá»”NG QUAN KINH DOANH & PIPELINE Dá»° ÃN LED`,
            `- Tá»•ng há»“ sÆ¡ Lead tiáº¿p nháº­n (L1): ${ov.totalLeadsL1} há»“ sÆ¡`,
            `- Lead há»£p lá»‡ Ä‘Æ°a vÃ o Pipeline (L2): ${ov.validLeadsL2} há»“ sÆ¡ | Lead hiá»‡u quáº£ tÃ­nh CPL (L3): ${ov.effectiveLeadsL3} há»“ sÆ¡`,
            `- Tráº¡ng thÃ¡i xá»­ lÃ½: Má»›i nháº­n (${ov.newLeadCount}) Â· Äang soáº¡n bÃ¡o giÃ¡ (${ov.quotingCount}) Â· ÄÃ£ gá»­i bÃ¡o giÃ¡ (${ov.quoteSentCount}) Â· ÄÃ£ chá»‘t há»£p Ä‘á»“ng (${ov.wonCount} - Tá»· lá»‡ chá»‘t ${ov.winRateText})`,
            `- Há»“ sÆ¡ bÃ¡o giÃ¡ cáº§n liÃªn há»‡ láº¡i (>= 7 ngÃ y): ${ov.overdue7DaysQuoteCount} há»“ sÆ¡`,
            ``,
            `II. HIá»†U QUáº¢ QUáº¢NG CÃO ADS & Ná»˜I DUNG SEO`,
            `- Sá»‘ bÃ i viáº¿t SEO Ä‘Ã£ xuáº¥t báº£n: ${mkt.publishedSeoArticles} bÃ i (${mkt.draftSeoArticles} báº£n nhÃ¡p)`,
            `- Tá»•ng Lead hiá»‡u quáº£ tá»« Quáº£ng cÃ¡o (L3): ${mkt.effectiveLeadsFromAds} Lead`,
            ``,
            `III. TIáº¾N Äá»˜ Bá»˜ PHáº¬N THIáº¾T Káº¾ Ká»¸ THUáº¬T 3D & BANNER`,
            `- Tá»•ng yÃªu cáº§u thiáº¿t káº¿ AI: ${dsn.totalRequests} yÃªu cáº§u (HoÃ n táº¥t ${dsn.completed3dCount} Phá»‘i cáº£nh 3D & ${dsn.completedBannerCount} Banner)`,
            ``,
            `IV. CHá»ˆ Äáº O & PHá»I Há»¢P CÃC PHÃ’NG BAN`,
            `1. PhÃ²ng Kinh doanh: RÃ  soÃ¡t lá»‹ch háº¹n liÃªn há»‡ láº¡i cÃ¡c há»“ sÆ¡ bÃ¡o giÃ¡ chu ká»³ 1-2 thÃ¡ng vÃ  cáº­p nháº­t tráº¡ng thÃ¡i trá»±c tiáº¿p trÃªn báº£ng Lead.`,
            `2. PhÃ²ng Marketing & Bá»™ pháº­n Ads: Tá»‘i Æ°u nhÃ³m tá»« khÃ³a mÃ n hÃ¬nh LED há»™i trÆ°á»ng & báº£ng Ä‘iá»‡n tá»­ cÃ´ng nghiá»‡p cÃ³ tá»· lá»‡ chuyá»ƒn Ä‘á»•i L3 cao.`,
            `3. Bá»™ pháº­n Thiáº¿t káº¿: Äáº£m báº£o bÃ n giao báº£n váº½ phá»‘i cáº£nh 3D Ä‘Ãºng tiáº¿n Ä‘á»™ cho cÃ¡c há»“ sÆ¡ dá»± Ã¡n trá»ng Ä‘iá»ƒm.`,
          ].join('\n'),
        );
      } else {
        setReportTitle(
          `BÃ¡o cÃ¡o Tiáº¿n Ä‘á»™ ${userDepartmentLabel} â€” NgÃ y ${todayStr}`,
        );
        setReportSummary(
          `BÃ¡o cÃ¡o káº¿t quáº£ cÃ´ng viá»‡c cá»§a ${userDepartmentLabel} trÃ¬nh Ban GiÃ¡m Ä‘á»‘c vÃ  ná»™i bá»™ phÃ²ng.`,
        );
        setReportBodyText(
          [
            `I. Káº¾T QUáº¢ THá»°C HIá»†N TRONG Ká»² (${userDepartmentLabel.toUpperCase()})`,
            `- Há»“ sÆ¡ cÃ´ng viá»‡c Ä‘Ã£ tiáº¿p nháº­n vÃ  xá»­ lÃ½: ${ov.validLeadsL2} há»“ sÆ¡`,
            `- Há»“ sÆ¡ Ä‘ang theo dÃµi lá»‹ch háº¹n tiáº¿p theo: ${ov.unansweredQuoteCount} há»“ sÆ¡`,
            `- Káº¿t quáº£ hoÃ n thÃ nh / chá»‘t há»£p Ä‘á»“ng: ${ov.wonCount} há»“ sÆ¡`,
            ``,
            `II. Äá»€ XUáº¤T & KIáº¾N NGHá»Š TRÃŒNH BAN GIÃM Äá»C`,
            `- Phá»‘i há»£p há»— trá»£ ká»¹ thuáº­t vÃ  phÆ°Æ¡ng Ã¡n máº·t báº±ng cho cÃ¡c dá»± Ã¡n chu ká»³ dÃ i háº¡n.`,
          ].join('\n'),
        );
      }
    } catch {
      setErrorMsg('KhÃ´ng thá»ƒ tá»± Ä‘á»™ng láº¥y sá»‘ liá»‡u tá»•ng há»£p. Báº¡n váº«n cÃ³ thá»ƒ nháº­p ná»™i dung trá»±c tiáº¿p.');
    } finally {
      setLoadingLiveMetrics(false);
    }
  };

  const handleToggleTargetDept = (code: DepartmentScopeCode) => {
    if (!canSendFullReport) return;
    if (code === 'ALL') {
      setSelectedTargetDepts(['ALL']);
      return;
    }
    setSelectedTargetDepts((prev) => {
      const withoutAll = prev.filter((item) => item !== 'ALL');
      if (withoutAll.includes(code)) {
        const next = withoutAll.filter((item) => item !== code);
        return next.length === 0 ? ['ALL'] : next;
      }
      return [...withoutAll, code];
    });
  };

  const handleDispatchReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!reportTitle.trim() || !reportBodyText.trim()) {
      setErrorMsg('Vui lÃ²ng nháº­p tiÃªu Ä‘á» vÃ  ná»™i dung chi tiáº¿t cá»§a bÃ¡o cÃ¡o.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setFeedbackMsg(null);

    try {
      const formattedHtml = reportBodyText
        .split('\n')
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return '<br/>';
          if (/^(I|II|III|IV|V)\./.test(trimmed)) {
            return `<h3 style="font-weight:700;color:#1E3A8A;margin-top:12px;margin-bottom:4px;">${trimmed}</h3>`;
          }
          return `<p style="margin:4px 0;line-height:1.6;">${trimmed}</p>`;
        })
        .join('');

      await apiRequest('/api/v1/notifications', {
        method: 'POST',
        csrfToken: user.csrfToken,
        body: {
          title: reportTitle.trim(),
          summary:
            reportSummary.trim() ||
            reportBodyText.trim().replace(/\s+/g, ' ').slice(0, 220),
          contentHtml: formattedHtml,
          targetDepartments: canSendFullReport
            ? selectedTargetDepts
            : [userDepartmentCode],
          actionLabel: 'Xem bÃ¡o cÃ¡o chi tiáº¿t',
        },
      });

      setReportTitle('');
      setReportSummary('');
      setReportBodyText('');
      await refreshUnreadCount();
      await loadNotificationCenter();
      setActiveTab('inbox');
      setFeedbackMsg(
        canSendFullReport
          ? 'ÄÃ£ phÃ¡t hÃ nh BÃ¡o cÃ¡o Äiá»u hÃ nh thÃ nh cÃ´ng tá»›i cÃ¡c phÃ²ng ban Ä‘Ã£ chá»n.'
          : `ÄÃ£ gá»­i bÃ¡o cÃ¡o cá»§a ${userDepartmentLabel} tá»›i Ban GiÃ¡m Ä‘á»‘c vÃ  ná»™i bá»™ phÃ²ng.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'KhÃ´ng thá»ƒ gá»­i bÃ¡o cÃ¡o lÃºc nÃ y.',
      );
    } finally {
      setBusy(false);
    }
  };

  const filteredNotifications = useMemo(() => {
    return scopedItems.filter((item) => {
      if (readFilter === 'unread' && item.isRead) return false;
      if (
        canSendFullReport &&
        deptFilter !== 'ALL' &&
        item.departmentScope !== deptFilter &&
        item.departmentScope !== 'ALL'
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          item.title.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [scopedItems, readFilter, canSendFullReport, deptFilter, searchQuery]);

  return (
    <div className="space-y-3.5 text-sm">
      {/* 1. CLEAN MODERN WHITE HEADER */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:px-5 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-blue-50 border border-blue-200/80 text-[#1E3A8A] text-xs font-bold">
              <Bell className="w-3.5 h-3.5" />
              <span>Trung tÃ¢m ThÃ´ng bÃ¡o &amp; BÃ¡o cÃ¡o Ná»™i bá»™</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
              <Building2 className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {canSendFullReport
                  ? 'Pháº¡m vi: GiÃ¡m Ä‘á»‘c / Quáº£n trá»‹ xem toÃ n bá»™ cÃ¡c phÃ²ng ban'
                  : `Pháº¡m vi báº£o máº­t: Chá»‰ xem thÃ´ng bÃ¡o cá»§a ${userDepartmentLabel}`}
              </span>
            </span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            ThÃ´ng bÃ¡o
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {canSendFullReport
              ? 'Theo dÃµi thÃ´ng bÃ¡o cá»§a táº¥t cáº£ phÃ²ng ban vÃ  phÃ¡t hÃ nh BÃ¡o cÃ¡o Äiá»u hÃ nh toÃ n diá»‡n (Full) xuá»‘ng tá»«ng bá»™ pháº­n hoáº·c toÃ n cÃ´ng ty.'
              : `Nháº­n thÃ´ng bÃ¡o cÃ´ng viá»‡c riÃªng cá»§a ${userDepartmentLabel} vÃ  soáº¡n bÃ¡o cÃ¡o gá»­i trá»±c tiáº¿p lÃªn Ban GiÃ¡m Ä‘á»‘c.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => void loadNotificationCenter()}
            className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            <span>LÃ m má»›i</span>
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleMarkAll()}
              className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition"
            >
              <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>ÄÃ¡nh dáº¥u Ä‘Ã£ Ä‘á»c ({unreadCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('compose')}
            className="h-9 px-3.5 rounded-xl bg-[#1E3A8A] hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition"
          >
            <PenSquare className="w-3.5 h-3.5" />
            <span>
              {canSendFullReport ? 'Soáº¡n & Gá»­i BÃ¡o cÃ¡o Full' : 'Soáº¡n BÃ¡o cÃ¡o PhÃ²ng'}
            </span>
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-xs font-bold text-emerald-700"
          >
            ÄÃ³ng
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-xs font-bold text-rose-700"
          >
            ÄÃ³ng
          </button>
        </div>
      )}

      {/* 2. UNIFIED NAVIGATION BAR (No Module Split!) */}
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200/80 bg-slate-50/60 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('inbox')}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition ${
                activeTab === 'inbox'
                  ? 'bg-[#1E3A8A] text-white shadow-2xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bell className="w-4 h-4" />
              <span>Há»™p thÆ° ThÃ´ng bÃ¡o ({scopedItems.length})</span>
              {unreadCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                    activeTab === 'inbox'
                      ? 'bg-white text-[#1E3A8A]'
                      : 'bg-blue-50 text-[#1E3A8A]'
                  }`}
                >
                  {unreadCount} má»›i
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition ${
                activeTab === 'reports'
                  ? 'bg-[#1E3A8A] text-white shadow-2xs'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>BÃ¡o cÃ¡o Ná»™i bá»™ ({reports.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('compose')}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition ${
                activeTab === 'compose'
                  ? 'bg-[#1E3A8A] text-white shadow-2xs'
                  : 'bg-white border border-slate-200 text-[#1E3A8A] hover:bg-blue-50/50'
              }`}
            >
              <PenSquare className="w-4 h-4" />
              <span>
                {canSendFullReport ? '+ Soáº¡n BÃ¡o cÃ¡o Full (GiÃ¡m Ä‘á»‘c)' : '+ Soáº¡n BÃ¡o cÃ¡o PhÃ²ng'}
              </span>
            </button>
          </div>

          {activeTab === 'inbox' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-0.5 rounded-xl bg-slate-200/70">
                <button
                  type="button"
                  onClick={() => setReadFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    readFilter === 'all'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Táº¥t cáº£
                </button>
                <button
                  type="button"
                  onClick={() => setReadFilter('unread')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                    readFilter === 'unread'
                      ? 'bg-white text-[#1E3A8A] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  ChÆ°a Ä‘á»c ({unreadCount})
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="TÃ¬m kiáº¿m thÃ´ng bÃ¡o..."
                  className="h-8 pl-8 pr-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A] w-52"
                />
              </div>
            </div>
          )}
        </div>

        {/* Department Filter Strip for BOD / ADMIN */}
        {activeTab === 'inbox' && canSendFullReport && (
          <div className="px-4 py-2.5 border-b border-slate-100 bg-white flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-slate-500 mr-1">
              Lá»c theo phÃ²ng ban:
            </span>
            {DEPARTMENT_OPTIONS.map((dept) => (
              <button
                key={dept.code}
                type="button"
                onClick={() => setDeptFilter(dept.code)}
                className={`px-2.5 py-1 rounded-lg border font-medium transition ${
                  deptFilter === dept.code
                    ? 'bg-blue-50 border-blue-200 text-[#1E3A8A] font-semibold'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {dept.label}
              </button>
            ))}
          </div>
        )}

        {/* TAB 1: CLEAN WEB NOTIFICATION FEED */}
        {activeTab === 'inbox' && (
          <div className="divide-y divide-slate-100">
            {filteredNotifications.length === 0 ? (
              <div className="py-14 px-4 text-center space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 grid place-items-center mx-auto">
                  <MailOpen className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-slate-700">
                  KhÃ´ng cÃ³ thÃ´ng bÃ¡o nÃ o trong danh sÃ¡ch
                </p>
                <p className="text-xs text-slate-500">
                  Má»i thÃ´ng bÃ¡o cÃ´ng viá»‡c thuá»™c pháº¡m vi {userDepartmentLabel} Ä‘Ã£ Ä‘Æ°á»£c xá»­ lÃ½.
                </p>
              </div>
            ) : (
              filteredNotifications.map((n) => {
                const reportIdMatch = n.actionUrl?.match(/reportId=(\d+)/);
                const linkedReportId = reportIdMatch ? Number(reportIdMatch[1]) : null;
                const matchedReport = linkedReportId
                  ? reports.find((r) => r.id === linkedReportId)
                  : null;

                return (
                  <div
                    key={n.id}
                    className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                      !n.isRead
                        ? 'bg-blue-50/25 hover:bg-blue-50/45 border-l-2 border-l-[#1E3A8A]'
                        : 'bg-white hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl border grid place-items-center shrink-0 mt-0.5 ${
                          !n.isRead
                            ? 'bg-blue-50 border-blue-200 text-[#1E3A8A]'
                            : 'bg-slate-50 border-slate-200 text-slate-400'
                        }`}
                      >
                        <Bell className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-slate-700 text-[11px] font-semibold">
                            {n.category}
                          </span>
                          {!n.isRead && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-[#1E3A8A] border border-blue-200 text-[11px] font-bold">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#1E3A8A]" />
                              Má»›i
                            </span>
                          )}
                          <span className="text-xs text-slate-400 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {getRelativeTimeVi(n.createdAt)}
                          </span>
                        </div>
                        <h3
                          className={`text-sm ${
                            !n.isRead
                              ? 'font-bold text-slate-900'
                              : 'font-semibold text-slate-700'
                          }`}
                        >
                          {n.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                          {n.summary}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 sm:self-center">
                      {matchedReport ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedReport(matchedReport);
                            if (!n.isRead) void handleMarkOne(n.id);
                          }}
                          className="h-8 px-3 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[#1E3A8A] text-xs font-semibold inline-flex items-center gap-1.5 transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Äá»c bÃ¡o cÃ¡o</span>
                        </button>
                      ) : n.actionUrl ? (
                        <Link
                          href={n.actionUrl}
                          onClick={() => {
                            if (!n.isRead) void handleMarkOne(n.id);
                          }}
                          className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-[#1E3A8A] text-xs font-semibold inline-flex items-center transition shadow-2xs"
                        >
                          {n.actionLabel || 'Chi tiáº¿t'}
                        </Link>
                      ) : null}

                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => void handleMarkOne(n.id)}
                          className="h-8 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 text-xs font-medium inline-flex items-center gap-1 transition"
                          title="ÄÃ¡nh dáº¥u Ä‘Ã£ Ä‘á»c"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span className="hidden md:inline">ÄÃ£ Ä‘á»c</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* TAB 2: DISPATCHED REPORTS LIST */}
        {activeTab === 'reports' && (
          <div className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Danh sÃ¡ch BÃ¡o cÃ¡o Äiá»u hÃ nh &amp; BÃ¡o cÃ¡o PhÃ²ng ban
                </h2>
                <p className="text-xs text-slate-500">
                  {canSendFullReport
                    ? 'GiÃ¡m Ä‘á»‘c xem toÃ n bá»™ bÃ¡o cÃ¡o tá»« cÃ¡c phÃ²ng ban vÃ  bÃ¡o cÃ¡o Ä‘iá»u hÃ nh Ä‘Ã£ phÃ¡t hÃ nh.'
                    : `Hiá»ƒn thá»‹ cÃ¡c bÃ¡o cÃ¡o thuá»™c pháº¡m vi ${userDepartmentLabel} vÃ  bÃ¡o cÃ¡o chung tá»« Ban GiÃ¡m Ä‘á»‘c.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('compose')}
                className="h-8 px-3 rounded-lg bg-[#1E3A8A] hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <PenSquare className="w-3.5 h-3.5" />
                <span>Soáº¡n bÃ¡o cÃ¡o má»›i</span>
              </button>
            </div>

            {reports.length === 0 ? (
              <div className="py-10 text-center text-slate-500 space-y-2">
                <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-700">
                  ChÆ°a cÃ³ bÃ¡o cÃ¡o nÃ o Ä‘Æ°á»£c gá»­i trong pháº¡m vi phÃ²ng ban cá»§a báº¡n
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('compose')}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-[#1E3A8A] text-xs font-semibold"
                >
                  Soáº¡n bÃ¡o cÃ¡o Ä‘áº§u tiÃªn â†’
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {reports.map((rpt) => (
                  <div
                    key={rpt.id}
                    className="p-4 rounded-xl bg-white border border-slate-200/90 hover:border-blue-300 transition flex flex-col justify-between gap-3 shadow-2xs"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#1E3A8A] bg-blue-50 px-2 py-0.5 rounded border border-blue-200/70">
                          {rpt.reportCode}
                        </span>
                        <span className="text-xs text-slate-400">
                          {new Date(rpt.createdAt).toLocaleString('vi-VN')}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {rpt.title}
                      </h3>
                      <p className="text-xs text-slate-600 line-clamp-2">
                        {rpt.summary}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500">
                        NgÆ°á»i gá»­i: <strong className="text-slate-800">{rpt.authorName}</strong>{' '}
                        ({rpt.authorRole})
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedReport(rpt)}
                        className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-[#1E3A8A] font-semibold inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Xem toÃ n vÄƒn</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: BUILT-IN REPORT COMPOSER RIGHT INSIDE NOTIFICATIONS */}
        {activeTab === 'compose' && (
          <form onSubmit={(e) => void handleDispatchReport(e)} className="p-4 sm:p-5 space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#1E3A8A]" />
                  <strong className="text-sm font-bold text-slate-900">
                    {canSendFullReport
                      ? 'Cháº¿ Ä‘á»™ GiÃ¡m Ä‘á»‘c / Quáº£n trá»‹: Soáº¡n & Gá»­i BÃ¡o cÃ¡o Full Ä‘a phÃ²ng ban'
                      : `Cháº¿ Ä‘á»™ BÃ¡o cÃ¡o PhÃ²ng ban: ${userDepartmentLabel}`}
                  </strong>
                </div>
                <p className="text-xs text-slate-500">
                  {canSendFullReport
                    ? 'BÃ¡o cÃ¡o Ä‘Æ°á»£c gá»­i trá»±c tiáº¿p vÃ o Há»™p thÆ° ThÃ´ng bÃ¡o cá»§a toÃ n cÃ´ng ty hoáº·c tá»«ng phÃ²ng ban Ä‘Æ°á»£c chá»n.'
                    : `BÃ¡o cÃ¡o sáº½ Ä‘Æ°á»£c gá»­i trá»±c tiáº¿p tá»›i Ban GiÃ¡m Ä‘á»‘c vÃ  cÃ¡c thÃ nh viÃªn thuá»™c ${userDepartmentLabel}.`}
                </p>
              </div>

              <button
                type="button"
                disabled={loadingLiveMetrics}
                onClick={() => void handleFillExecutiveMetrics()}
                className="h-9 px-3.5 rounded-xl bg-white hover:bg-blue-50 border border-blue-200 text-[#1E3A8A] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 shadow-2xs transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {loadingLiveMetrics
                    ? 'Äang láº¥y sá»‘ liá»‡u...'
                    : 'ChÃ¨n sá»‘ liá»‡u thá»±c táº¿ tá»« Há»‡ thá»‘ng'}
                </span>
              </button>
            </div>

            {/* Target Department Selector (Full Control for BOD/ADMIN; Scoped for Department Users) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                PhÃ²ng ban nháº­n bÃ¡o cÃ¡o &amp; thÃ´ng bÃ¡o *
              </label>
              {canSendFullReport ? (
                <div className="flex flex-wrap gap-2">
                  {DEPARTMENT_OPTIONS.map((dept) => {
                    const active = selectedTargetDepts.includes(dept.code);
                    return (
                      <button
                        key={dept.code}
                        type="button"
                        onClick={() => handleToggleTargetDept(dept.code)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                          active
                            ? 'bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-2xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span>{active ? 'âœ“' : '+'}</span>
                        <span>{dept.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700">
                  <Building2 className="w-3.5 h-3.5 text-[#1E3A8A]" />
                  <span>Ban GiÃ¡m Ä‘á»‘c &amp; {userDepartmentLabel} (Theo phÃ¢n quyá»n phÃ²ng ban)</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  TiÃªu Ä‘á» BÃ¡o cÃ¡o / ThÃ´ng bÃ¡o Ä‘iá»u hÃ nh *
                </label>
                <input
                  type="text"
                  required
                  value={reportTitle}
                  onChange={(e) => setReportTitle(e.target.value)}
                  placeholder="VD: BÃ¡o cÃ¡o Äiá»u hÃ nh Tá»•ng há»£p Tuáº§n 1 ThÃ¡ng 11/2026..."
                  className="w-full h-9 px-3 rounded-xl border border-slate-300 text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  TÃ³m táº¯t ngáº¯n hiá»ƒn thá»‹ ngoÃ i thÃ´ng bÃ¡o
                </label>
                <input
                  type="text"
                  value={reportSummary}
                  onChange={(e) => setReportSummary(e.target.value)}
                  placeholder="TÃ³m táº¯t trá»ng tÃ¢m bÃ¡o cÃ¡o hoáº·c chá»‰ Ä‘áº¡o..."
                  className="w-full h-9 px-3 rounded-xl border border-slate-300 text-sm text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ná»™i dung chi tiáº¿t BÃ¡o cÃ¡o *
              </label>
              <textarea
                rows={10}
                required
                value={reportBodyText}
                onChange={(e) => setReportBodyText(e.target.value)}
                placeholder="Nháº­p ná»™i dung bÃ¡o cÃ¡o chi tiáº¿t hoáº·c nháº¥n nÃºt 'ChÃ¨n sá»‘ liá»‡u thá»±c táº¿ tá»« Há»‡ thá»‘ng' á»Ÿ gÃ³c pháº£i phÃ­a trÃªn..."
                className="w-full p-3.5 rounded-xl border border-slate-300 text-sm text-slate-800 leading-relaxed focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActiveTab('inbox')}
                className="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
              >
                Há»§y
              </button>
              <button
                type="submit"
                disabled={busy}
                className="h-9 px-5 rounded-xl bg-[#1E3A8A] hover:bg-blue-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shadow-2xs transition disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {busy
                    ? 'Äang gá»­i bÃ¡o cÃ¡o...'
                    : canSendFullReport
                      ? 'PhÃ¡t hÃ nh BÃ¡o cÃ¡o & Gá»­i ThÃ´ng bÃ¡o'
                      : 'Gá»­i BÃ¡o cÃ¡o PhÃ²ng ban'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* MODAL XEM TOÃ€N VÄ‚N BÃO CÃO NGAY TRONG TRANG THÃ”NG BÃO */}
      {selectedReport && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setSelectedReport(null)}
        >
          <div
            className="bg-white w-full max-w-3xl max-h-[88vh] rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#1E3A8A] bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    {selectedReport.reportCode}
                  </span>
                  <span className="text-xs text-slate-500">
                    NgÆ°á»i gá»­i: <strong>{selectedReport.authorName}</strong> ({selectedReport.authorRole})
                  </span>
                  <span className="text-xs text-slate-400">
                    Â· {new Date(selectedReport.createdAt).toLocaleString('vi-VN')}
                  </span>
                </div>
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 mt-1">
                  {selectedReport.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3 text-sm text-slate-800 leading-relaxed">
              {selectedReport.summary && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs sm:text-sm text-slate-700 font-medium">
                  {selectedReport.summary}
                </div>
              )}
              <SafeHtmlRenderer
                className="prose prose-sm max-w-none text-slate-800"
                html={selectedReport.contentHtml}
              />
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="h-9 px-4 rounded-xl bg-[#1E3A8A] text-white text-xs font-semibold"
              >
                ÄÃ³ng bÃ¡o cÃ¡o
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
