'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Edit3,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import type { LeadItemDto } from '@toantrung/contracts';
import { apiRequest } from '@/core/http/client';
import { useSession } from '@/core/session/SessionContext';
import {
  downloadCustomReportPdf,
  openGoogleSheetsWithTsv,
} from '@/core/export/client-export-helpers';
import type { ComposerExportHandlers } from './custom-boss-report-config';

type ProductGroupKey = 'bdt' | 'indoor' | 'outdoor';

interface GroupMetricsRow {
  key: ProductGroupKey;
  label: string;
  newLeads: number;
  noResponse: number;
  inProgress: number;
  pausedStopped: number;
  won: number;
}

interface ReportDetailsState {
  noResponseNote: string;
  pausedStoppedBdtNote: string;
  pausedStoppedLedNote: string;
  wonNote: string;
}

interface SavedMonthlyOverride {
  counts?: Partial<
    Record<
      ProductGroupKey,
      Partial<Pick<GroupMetricsRow, 'noResponse' | 'inProgress' | 'pausedStopped' | 'won'>>
    >
  >;
  details?: Partial<ReportDetailsState>;
}

interface MonthlyLeadExecutiveReportProps {
  websiteId?: string;
  onRegisterExportHandlers?: (handlers: ComposerExportHandlers | null) => void;
}

function getMonthBounds(ym: string): { from: string; to: string; shortLabel: string; longLabel: string } {
  const [yStr, mStr] = ym.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const month = Number(mStr) || new Date().getMonth() + 1;
  const lastDay = new Date(year, month, 0).getDate();
  const mm = String(month).padStart(2, '0');
  const yy = String(year).slice(-2);
  return {
    from: `${year}-${mm}-01`,
    to: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
    shortLabel: `${month}/${yy}`,
    longLabel: `Tháng ${month}/${year}`,
  };
}

function getDefaultCurrentYm(): string {
  const nowVn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return nowVn.toISOString().slice(0, 7);
}

function getPreviousYm(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  let y = Number(yStr) || new Date().getFullYear();
  let m = Number(mStr) || 1;
  m -= 1;
  if (m <= 0) {
    m = 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

function classifyLeadGroup(lead: LeadItemDto): ProductGroupKey {
  const products = lead.products || [];
  const joinedText = [
    lead.projectName || '',
    lead.customProductNote || '',
    ...products.map((p) => `${p.productName || ''} ${p.category || ''}`),
  ]
    .join(' ')
    .toLowerCase();

  // Nhận diện BĐT (Bảng điện tử, Đồng hồ LED, Bảng tỷ giá...)
  if (
    products.some((p) => p.categoryGroup === 'electronic_board' || p.category === 'BANG_DIEN_TU') ||
    /(bảng điện tử|bang dien tu|đồng hồ|dong ho|bấm giây|tỷ giá|năng suất|bảng led chữ|ma trận)/.test(
      joinedText,
    )
  ) {
    return 'bdt';
  }

  // Nhận diện Outdoor
  if (/(outdoor|ngoài trời|ngoai troi|ooh|p4\.81|p5|p6|p8|p10)/.test(joinedText)) {
    return 'outdoor';
  }

  return 'indoor';
}

type ReportStatusBucket = 'noResponse' | 'inProgress' | 'pausedStopped' | 'won';

function classifyLeadStatus(lead: LeadItemDto): ReportStatusBucket {
  if (lead.pipelineStatus === 'won') return 'won';

  const lostReasonLower = (lead.lostReason || '').toLowerCase();
  if (lead.pipelineStatus === 'lost') {
    if (/(không phản hồi|khong phan hoi|không nghe máy|thuê bao)/.test(lostReasonLower)) {
      return 'noResponse';
    }
    return 'pausedStopped';
  }

  if (lead.isQuoteOverdue7Days) return 'noResponse';

  // Nếu Lead đã gửi báo giá > 7 ngày chưa phản hồi -> xếp nhóm Không phản hồi
  if (lead.pipelineStatus === 'quote_sent') {
    const refTime = new Date(lead.updatedAt || lead.createdAt).getTime();
    if (!Number.isNaN(refTime) && Date.now() - refTime > 7 * 86400_000) {
      return 'noResponse';
    }
  }

  return 'inProgress';
}

function computeRowsFromLeads(leads: LeadItemDto[]): {
  rows: GroupMetricsRow[];
  seededDetails: ReportDetailsState;
} {
  const map: Record<ProductGroupKey, GroupMetricsRow> = {
    bdt: { key: 'bdt', label: 'BĐT', newLeads: 0, noResponse: 0, inProgress: 0, pausedStopped: 0, won: 0 },
    indoor: {
      key: 'indoor',
      label: 'Indoor',
      newLeads: 0,
      noResponse: 0,
      inProgress: 0,
      pausedStopped: 0,
      won: 0,
    },
    outdoor: {
      key: 'outdoor',
      label: 'Outdoor',
      newLeads: 0,
      noResponse: 0,
      inProgress: 0,
      pausedStopped: 0,
      won: 0,
    },
  };

  const bdtPausedNotes: string[] = [];
  const ledPausedNotes: string[] = [];
  const wonNotes: string[] = [];
  let noRespCount = 0;

  for (const lead of leads) {
    const gk = classifyLeadGroup(lead);
    const st = classifyLeadStatus(lead);
    map[gk].newLeads += 1;
    map[gk][st] += 1;

    const primaryProduct = lead.products?.[0]?.productName || lead.projectName || 'Màn hình LED / BĐT';
    const customer = lead.companyName || lead.contactName || lead.leadCode;
    if (st === 'noResponse') {
      noRespCount += 1;
    } else if (st === 'pausedStopped') {
      const itemText = `- ${primaryProduct} - ${customer}${lead.lostReason ? ` (${lead.lostReason})` : ''}`;
      if (gk === 'bdt') bdtPausedNotes.push(itemText);
      else ledPausedNotes.push(itemText);
    } else if (st === 'won') {
      wonNotes.push(`- ${primaryProduct} - ${customer}`);
    }
  }

  const seededDetails: ReportDetailsState = {
    noResponseNote:
      noRespCount > 0
        ? `- Khách không phản hồi sau khi gửi báo giá (${noRespCount} hồ sơ)`
        : '- Khách không phản hồi sau khi gửi báo giá',
    pausedStoppedBdtNote: bdtPausedNotes.slice(0, 6).join('\n') || '- Đang tổng hợp lý do tạm hoãn',
    pausedStoppedLedNote: ledPausedNotes.slice(0, 6).join('\n') || '- Đang tổng hợp lý do tạm hoãn',
    wonNote: wonNotes.slice(0, 8).join('\n') || '- Chưa ghi nhận đơn chốt trong tháng',
  };

  return {
    rows: [map.bdt, map.indoor, map.outdoor],
    seededDetails,
  };
}

function formatPctComma(part: number, total: number): string {
  if (total <= 0) return '0,0%';
  return `${((part / total) * 100).toFixed(1).replace('.', ',')}%`;
}

function getStorageKey(ym: string, websiteId: string): string {
  return `tt-m03-exec-report-v1:${ym}:${websiteId || 'all'}`;
}

export function MonthlyLeadExecutiveReport({
  websiteId = 'all',
  onRegisterExportHandlers,
}: MonthlyLeadExecutiveReportProps) {
  const { user } = useSession();
  const [reportMonth, setReportMonth] = useState<string>(() => getDefaultCurrentYm());
  const [compareMonth, setCompareMonth] = useState<string>(() => getPreviousYm(getDefaultCurrentYm()));

  const [reportLeads, setReportLeads] = useState<LeadItemDto[]>([]);
  const [compareLeads, setCompareLeads] = useState<LeadItemDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [overrides, setOverrides] = useState<SavedMonthlyOverride>({});

  // Tải override đã lưu theo tháng báo cáo
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(getStorageKey(reportMonth, websiteId));
      setOverrides(raw ? (JSON.parse(raw) as SavedMonthlyOverride) : {});
    } catch {
      setOverrides({});
    }
  }, [reportMonth, websiteId]);

  const saveOverrides = useCallback(
    (next: SavedMonthlyOverride) => {
      setOverrides(next);
      try {
        window.localStorage.setItem(getStorageKey(reportMonth, websiteId), JSON.stringify(next));
      } catch {
        // Bỏ qua nếu localStorage đầy
      }
    },
    [reportMonth, websiteId],
  );

  const fetchBothMonths = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const repBounds = getMonthBounds(reportMonth);
      const cmpBounds = getMonthBounds(compareMonth);

      const buildQs = (from: string, to: string) => {
        const qs = new URLSearchParams({
          validOnly: '1',
          from,
          to,
          page: '1',
          pageSize: '1000',
        });
        if (websiteId && websiteId !== 'all') {
          qs.set('sourceWebsite', websiteId);
        }
        return qs.toString();
      };

      const [repRes, cmpRes] = await Promise.all([
        apiRequest<{ leads?: LeadItemDto[]; items?: LeadItemDto[] }>(
          `/api/v1/leads?${buildQs(repBounds.from, repBounds.to)}`,
          { skipCache: true },
        ),
        apiRequest<{ leads?: LeadItemDto[]; items?: LeadItemDto[] }>(
          `/api/v1/leads?${buildQs(cmpBounds.from, cmpBounds.to)}`,
          { skipCache: true },
        ),
      ]);

      const repList = Array.isArray(repRes?.leads)
        ? repRes.leads
        : Array.isArray(repRes?.items)
          ? repRes.items
          : [];
      const cmpList = Array.isArray(cmpRes?.leads)
        ? cmpRes.leads
        : Array.isArray(cmpRes?.items)
          ? cmpRes.items
          : [];
      setReportLeads(repList);
      setCompareLeads(cmpList);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải dữ liệu Lead theo tháng từ CRM.');
    } finally {
      setLoading(false);
    }
  }, [reportMonth, compareMonth, websiteId]);

  useEffect(() => {
    void fetchBothMonths();
  }, [fetchBothMonths]);

  const reportComputed = useMemo(() => computeRowsFromLeads(reportLeads), [reportLeads]);
  const compareComputed = useMemo(() => computeRowsFromLeads(compareLeads), [compareLeads]);

  const effectiveRows = useMemo<GroupMetricsRow[]>(() => {
    return reportComputed.rows.map((base) => {
      const ov = overrides.counts?.[base.key];
      const noResponse = ov?.noResponse ?? base.noResponse;
      const inProgress = ov?.inProgress ?? base.inProgress;
      const pausedStopped = ov?.pausedStopped ?? base.pausedStopped;
      const won = ov?.won ?? base.won;
      return {
        ...base,
        noResponse,
        inProgress,
        pausedStopped,
        won,
        newLeads: noResponse + inProgress + pausedStopped + won,
      };
    });
  }, [reportComputed.rows, overrides.counts]);

  const totalRow = useMemo<GroupMetricsRow>(() => {
    return effectiveRows.reduce<GroupMetricsRow>(
      (acc, r) => ({
        key: 'indoor',
        label: 'Tổng',
        newLeads: acc.newLeads + r.newLeads,
        noResponse: acc.noResponse + r.noResponse,
        inProgress: acc.inProgress + r.inProgress,
        pausedStopped: acc.pausedStopped + r.pausedStopped,
        won: acc.won + r.won,
      }),
      {
        key: 'indoor',
        label: 'Tổng',
        newLeads: 0,
        noResponse: 0,
        inProgress: 0,
        pausedStopped: 0,
        won: 0,
      },
    );
  }, [effectiveRows]);

  const compareTotal = useMemo<GroupMetricsRow>(() => {
    return compareComputed.rows.reduce<GroupMetricsRow>(
      (acc, r) => ({
        key: 'indoor',
        label: 'Tổng',
        newLeads: acc.newLeads + r.newLeads,
        noResponse: acc.noResponse + r.noResponse,
        inProgress: acc.inProgress + r.inProgress,
        pausedStopped: acc.pausedStopped + r.pausedStopped,
        won: acc.won + r.won,
      }),
      {
        key: 'indoor',
        label: 'Tổng',
        newLeads: 0,
        noResponse: 0,
        inProgress: 0,
        pausedStopped: 0,
        won: 0,
      },
    );
  }, [compareComputed.rows]);

  const details: ReportDetailsState = {
    noResponseNote: overrides.details?.noResponseNote ?? reportComputed.seededDetails.noResponseNote,
    pausedStoppedBdtNote:
      overrides.details?.pausedStoppedBdtNote ?? reportComputed.seededDetails.pausedStoppedBdtNote,
    pausedStoppedLedNote:
      overrides.details?.pausedStoppedLedNote ?? reportComputed.seededDetails.pausedStoppedLedNote,
    wonNote: overrides.details?.wonNote ?? reportComputed.seededDetails.wonNote,
  };

  const repBounds = getMonthBounds(reportMonth);
  const cmpBounds = getMonthBounds(compareMonth);

  const handleCountChange = (
    groupKey: ProductGroupKey,
    field: 'noResponse' | 'inProgress' | 'pausedStopped' | 'won',
    val: string,
  ) => {
    const num = Math.max(0, Number.parseInt(val || '0', 10) || 0);
    saveOverrides({
      ...overrides,
      counts: {
        ...overrides.counts,
        [groupKey]: {
          ...overrides.counts?.[groupKey],
          [field]: num,
        },
      },
    });
  };

  const handleDetailChange = (field: keyof ReportDetailsState, value: string) => {
    saveOverrides({
      ...overrides,
      details: {
        ...overrides.details,
        [field]: value,
      },
    });
  };

  const handleOpenMonthlyGoogleSheets = async () => {
    const header = [
      `BÁO CÁO TỔNG HỢP KHÁCH HÀNG ${repBounds.longLabel.toUpperCase()}`,
      'Khách hàng mới',
      'Không phản hồi',
      'Tỷ lệ Không PH',
      'Đang làm việc',
      'Tỷ lệ Đang LV',
      'Dừng / Tạm hoãn',
      'Tỷ lệ Dừng/Hoãn',
      'Đã chốt',
      'Tỷ lệ Đã chốt',
    ];
    const allRows = [...effectiveRows, totalRow].map((r) => [
      r.label,
      r.newLeads,
      r.noResponse,
      formatPctComma(r.noResponse, r.newLeads),
      r.inProgress,
      formatPctComma(r.inProgress, r.newLeads),
      r.pausedStopped,
      formatPctComma(r.pausedStopped, r.newLeads),
      r.won,
      formatPctComma(r.won, r.newLeads),
    ]);
    const tsv = [header, ...allRows]
      .map((cols) => cols.map((v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ').trim()).join('\t'))
      .join('\r\n');
    await openGoogleSheetsWithTsv(tsv);
  };

  const handleDownloadMonthlyPdf = async () => {
    const tableHeaders = [
      'Nhóm SP',
      'KH mới',
      'Không PH',
      'Tỷ lệ',
      'Đang LV',
      'Tỷ lệ',
      'Dừng/Hoãn',
      'Tỷ lệ',
      'Đã chốt',
      'Tỷ lệ',
    ];
    const tableRows = effectiveRows.map((r) => [
      r.label,
      String(r.newLeads),
      String(r.noResponse),
      formatPctComma(r.noResponse, r.newLeads),
      String(r.inProgress),
      formatPctComma(r.inProgress, r.newLeads),
      String(r.pausedStopped),
      formatPctComma(r.pausedStopped, r.newLeads),
      String(r.won),
      formatPctComma(r.won, r.newLeads),
    ]);
    const footerRow = [
      totalRow.label,
      String(totalRow.newLeads),
      String(totalRow.noResponse),
      formatPctComma(totalRow.noResponse, totalRow.newLeads),
      String(totalRow.inProgress),
      formatPctComma(totalRow.inProgress, totalRow.newLeads),
      String(totalRow.pausedStopped),
      formatPctComma(totalRow.pausedStopped, totalRow.newLeads),
      String(totalRow.won),
      formatPctComma(totalRow.won, totalRow.newLeads),
    ];

    await downloadCustomReportPdf(
      {
        title: `BÁO CÁO TỔNG HỢP KHÁCH HÀNG ${repBounds.longLabel.toUpperCase()}`,
        subtitle: `Đối chiếu với ${cmpBounds.longLabel} · Website: ${websiteId === 'all' ? 'Tất cả' : websiteId}`,
        orientation: 'landscape',
        fileName: `BaoCao_KhachHang_Thang_${reportMonth}.pdf`,
        sections: [
          {
            title: `I. Bảng tổng hợp hiệu quả xử lý theo nhóm sản phẩm (${repBounds.longLabel})`,
            table: {
              headers: tableHeaders,
              rows: tableRows,
              footerRow,
              rightCols: [1, 2, 3, 4, 5, 6, 7, 8, 9],
              colWeights: [1.3, 0.9, 0.9, 0.85, 0.9, 0.85, 0.95, 0.85, 0.9, 0.85],
            },
          },
          {
            title: 'II. Ghi chú chi tiết theo trạng thái xử lý',
            paragraphs: [
              `Không phản hồi: ${details.noResponseNote}`,
              `Dừng / Tạm hoãn (BĐT): ${details.pausedStoppedBdtNote}`,
              `Dừng / Tạm hoãn (LED): ${details.pausedStoppedLedNote}`,
              `Đã chốt hợp đồng: ${details.wonNote}`,
            ],
          },
        ],
        signatures: [
          { role: 'Người lập báo cáo', hint: '(Ký, ghi rõ họ tên)', name: user?.fullName },
          { role: 'Ban Giám đốc phê duyệt', hint: '(Kiểm tra & xác nhận)' },
        ],
      },
      user?.csrfToken,
    );
  };

  const exportHandlersRef = useRef<ComposerExportHandlers>({});
  exportHandlersRef.current = {
    exportGoogleSheet: handleOpenMonthlyGoogleSheets,
    exportPdf: handleDownloadMonthlyPdf,
  };

  useEffect(() => {
    if (!onRegisterExportHandlers) return;
    onRegisterExportHandlers({
      exportGoogleSheet: () => exportHandlersRef.current.exportGoogleSheet?.(),
      exportPdf: () => exportHandlersRef.current.exportPdf?.(),
    });
    return () => {
      onRegisterExportHandlers(null);
    };
  }, [onRegisterExportHandlers]);

  // Data chuẩn cho Biểu đồ So sánh số lượng 2 tháng theo 5 trạng thái
  const chart2Categories = useMemo(
    () => [
      { label: 'Khách hàng mới', prev: compareTotal.newLeads, curr: totalRow.newLeads },
      { label: 'Không phản hồi', prev: compareTotal.noResponse, curr: totalRow.noResponse },
      { label: 'Đang làm việc', prev: compareTotal.inProgress, curr: totalRow.inProgress },
      { label: 'Dừng/Tạm hoãn', prev: compareTotal.pausedStopped, curr: totalRow.pausedStopped },
      { label: 'Đã chốt', prev: compareTotal.won, curr: totalRow.won },
    ],
    [compareTotal, totalRow],
  );

  const chart2MaxVal = useMemo(() => {
    return Math.max(10, ...chart2Categories.flatMap((c) => [c.prev, c.curr]));
  }, [chart2Categories]);

  return (
    <div className="p-4 space-y-6 bg-white">
      {/* Thanh điều khiển tháng & chỉnh sửa gọn nhẹ (tự động đồng bộ CRM; nút In/PDF & Xuất nằm chung trên thanh trên cùng) */}
      <div className="print:hidden flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
            <span>Tháng báo cáo:</span>
            <input
              type="month"
              value={reportMonth}
              onChange={(e) => {
                const nextYm = e.target.value;
                if (!nextYm) return;
                setReportMonth(nextYm);
                setCompareMonth(getPreviousYm(nextYm));
              }}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-900"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
            <span>So sánh với:</span>
            <input
              type="month"
              value={compareMonth}
              onChange={(e) => e.target.value && setCompareMonth(e.target.value)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-900"
            />
          </label>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[11px] font-semibold">
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Đang tự động đồng bộ CRM...' : 'Tự động đồng bộ CRM'}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setIsEditing((v) => !v)}
            className={`h-8 px-3 rounded-lg border font-semibold inline-flex items-center gap-1.5 transition ${
              isEditing
                ? 'bg-[#1E3A8A] border-[#1E3A8A] text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{isEditing ? 'Xong chỉnh sửa' : 'Chỉnh sửa số & chi tiết'}</span>
          </button>
          {Object.keys(overrides).length > 0 && (
            <button
              type="button"
              onClick={() => saveOverrides({})}
              className="h-8 px-3 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 font-semibold inline-flex items-center gap-1"
              title="Bỏ chỉnh sửa tay, lấy lại 100% số liệu từ CRM"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Theo CRM gốc</span>
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl border border-rose-200 bg-rose-50 text-xs font-medium text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* BÁO CÁO 1 — Y CHANG MẪU CÔNG TY (ẢNH 1) */}
      <div className="space-y-2">
        <div className="overflow-x-auto border border-slate-300 rounded-md">
          <table className="w-full min-w-[980px] border-collapse text-xs text-slate-900">
            <thead>
              <tr>
                <th
                  rowSpan={2}
                  className="border border-slate-300 bg-[#F4F1F1] px-3 py-2 text-center font-bold text-slate-900 w-24"
                >
                  C
                </th>
                <th
                  colSpan={9}
                  className="border border-slate-300 bg-[#D6E6F4] px-3 py-2 text-center font-extrabold text-sm tracking-wide text-slate-950 uppercase"
                >
                  THÁNG {repBounds.shortLabel}
                </th>
              </tr>
              <tr className="bg-[#F9EDED] text-slate-900">
                <th className="border border-slate-300 px-2.5 py-2 text-center font-bold">
                  Khách hàng mới
                </th>
                <th className="border border-slate-300 px-2.5 py-2 text-center font-bold">
                  Không phản hồi
                </th>
                <th className="border border-slate-300 px-2 py-2 text-center font-bold w-20">
                  Tỷ lệ
                </th>
                <th className="border border-slate-300 px-2.5 py-2 text-center font-bold">
                  Đang làm việc
                </th>
                <th className="border border-slate-300 px-2 py-2 text-center font-bold w-20">
                  Tỷ lệ
                </th>
                <th className="border border-slate-300 px-3 py-2 text-center font-bold leading-snug">
                  Dừng làm việc/
                  <br />
                  Tạm hoãn
                </th>
                <th className="border border-slate-300 px-2 py-2 text-center font-bold w-20">
                  Tỷ lệ
                </th>
                <th className="border border-slate-300 px-2.5 py-2 text-center font-bold">
                  Đã chốt
                </th>
                <th className="border border-slate-300 px-2 py-2 text-center font-bold w-20">
                  Tỷ lệ
                </th>
              </tr>
            </thead>
            <tbody>
              {effectiveRows.map((row) => (
                <tr key={row.key} className="bg-white">
                  <th
                    scope="row"
                    className="border border-slate-300 bg-[#F9EDED] px-3 py-2.5 text-center font-bold text-slate-900"
                  >
                    {row.label}
                  </th>
                  <td className="border border-slate-300 px-2.5 py-2 text-center font-semibold tabular-nums">
                    {row.newLeads}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">
                    {isEditing ? (
                      <input
                        type="number"
                        min={0}
                        value={row.noResponse}
                        onChange={(e) => handleCountChange(row.key, 'noResponse', e.target.value)}
                        className="w-16 h-7 text-center border border-blue-300 rounded font-semibold"
                      />
                    ) : (
                      row.noResponse
                    )}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-bold tabular-nums">
                    {formatPctComma(row.noResponse, row.newLeads)}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">
                    {isEditing ? (
                      <input
                        type="number"
                        min={0}
                        value={row.inProgress}
                        onChange={(e) => handleCountChange(row.key, 'inProgress', e.target.value)}
                        className="w-16 h-7 text-center border border-blue-300 rounded font-semibold"
                      />
                    ) : (
                      row.inProgress
                    )}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-bold tabular-nums">
                    {formatPctComma(row.inProgress, row.newLeads)}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">
                    {isEditing ? (
                      <input
                        type="number"
                        min={0}
                        value={row.pausedStopped}
                        onChange={(e) => handleCountChange(row.key, 'pausedStopped', e.target.value)}
                        className="w-16 h-7 text-center border border-blue-300 rounded font-semibold"
                      />
                    ) : (
                      row.pausedStopped
                    )}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-bold tabular-nums">
                    {formatPctComma(row.pausedStopped, row.newLeads)}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center tabular-nums">
                    {isEditing ? (
                      <input
                        type="number"
                        min={0}
                        value={row.won}
                        onChange={(e) => handleCountChange(row.key, 'won', e.target.value)}
                        className="w-16 h-7 text-center border border-blue-300 rounded font-semibold"
                      />
                    ) : (
                      row.won
                    )}
                  </td>
                  <td className="border border-slate-300 px-2 py-2 text-center font-bold tabular-nums">
                    {formatPctComma(row.won, row.newLeads)}
                  </td>
                </tr>
              ))}

              {/* Dòng Chi Tiết giống Ảnh 1 */}
              <tr className="bg-white align-top">
                <th
                  scope="row"
                  className="border border-slate-300 bg-[#F9EDED] px-3 py-4 text-center font-bold align-middle text-slate-900"
                >
                  Chi Tiết
                </th>
                <td className="border border-slate-300 px-2.5 py-3" />
                <td colSpan={2} className="border border-slate-300 px-3 py-3 text-[11px] leading-relaxed">
                  {isEditing ? (
                    <textarea
                      rows={4}
                      value={details.noResponseNote}
                      onChange={(e) => handleDetailChange('noResponseNote', e.target.value)}
                      className="w-full p-1.5 border border-blue-300 rounded text-[11px]"
                    />
                  ) : (
                    <div className="whitespace-pre-line">{details.noResponseNote}</div>
                  )}
                </td>
                <td colSpan={2} className="border border-slate-300 px-2.5 py-3" />
                <td colSpan={2} className="border border-slate-300 px-3 py-3 text-[11px] leading-relaxed space-y-2">
                  <div>
                    <div className="font-bold text-rose-700">Bảng điện tử:</div>
                    {isEditing ? (
                      <textarea
                        rows={3}
                        value={details.pausedStoppedBdtNote}
                        onChange={(e) => handleDetailChange('pausedStoppedBdtNote', e.target.value)}
                        className="w-full mt-1 p-1.5 border border-blue-300 rounded text-[11px]"
                      />
                    ) : (
                      <div className="whitespace-pre-line">{details.pausedStoppedBdtNote}</div>
                    )}
                  </div>
                  <div>
                    <div className="font-bold text-rose-700">Màn hình LED:</div>
                    {isEditing ? (
                      <textarea
                        rows={4}
                        value={details.pausedStoppedLedNote}
                        onChange={(e) => handleDetailChange('pausedStoppedLedNote', e.target.value)}
                        className="w-full mt-1 p-1.5 border border-blue-300 rounded text-[11px]"
                      />
                    ) : (
                      <div className="whitespace-pre-line">{details.pausedStoppedLedNote}</div>
                    )}
                  </div>
                </td>
                <td colSpan={2} className="border border-slate-300 px-3 py-3 text-[11px] leading-relaxed">
                  {isEditing ? (
                    <textarea
                      rows={6}
                      value={details.wonNote}
                      onChange={(e) => handleDetailChange('wonNote', e.target.value)}
                      className="w-full p-1.5 border border-blue-300 rounded text-[11px]"
                    />
                  ) : (
                    <div className="whitespace-pre-line">{details.wonNote}</div>
                  )}
                </td>
              </tr>

              {/* Dòng Tổng */}
              <tr className="bg-white font-bold text-slate-950">
                <th scope="row" className="border border-slate-300 px-3 py-2.5 text-center font-extrabold">
                  Tổng
                </th>
                <td className="border border-slate-300 px-2.5 py-2.5 text-center font-extrabold tabular-nums">
                  {totalRow.newLeads}
                </td>
                <td className="border border-slate-300 px-2.5 py-2.5 text-center font-extrabold tabular-nums">
                  {totalRow.noResponse}
                </td>
                <td className="border border-slate-300 px-2 py-2.5 text-center font-extrabold tabular-nums">
                  {formatPctComma(totalRow.noResponse, totalRow.newLeads)}
                </td>
                <td className="border border-slate-300 px-2.5 py-2.5 text-center font-extrabold tabular-nums">
                  {totalRow.inProgress}
                </td>
                <td className="border border-slate-300 px-2 py-2.5 text-center font-extrabold tabular-nums">
                  {formatPctComma(totalRow.inProgress, totalRow.newLeads)}
                </td>
                <td className="border border-slate-300 px-2.5 py-2.5 text-center font-extrabold tabular-nums">
                  {totalRow.pausedStopped}
                </td>
                <td className="border border-slate-300 px-2 py-2.5 text-center font-extrabold tabular-nums">
                  {formatPctComma(totalRow.pausedStopped, totalRow.newLeads)}
                </td>
                <td className="border border-slate-300 px-2.5 py-2.5 text-center font-extrabold tabular-nums">
                  {totalRow.won}
                </td>
                <td className="border border-slate-300 px-2 py-2.5 text-center font-extrabold tabular-nums">
                  {formatPctComma(totalRow.won, totalRow.newLeads)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* BIỂU ĐỒ SO SÁNH SỐ LƯỢNG KHÁCH HÀNG THEO TRẠNG THÁI */}
      <div className="max-w-4xl mx-auto">
        <section className="rounded-2xl bg-[#FAF8F2] text-slate-900 p-5 border border-slate-200 shadow-sm space-y-3">
          <div className="text-center space-y-2">
            <h3 className="text-base font-extrabold tracking-wide text-slate-950 uppercase">
              SO SÁNH SỐ LƯỢNG KHÁCH HÀNG THEO TRẠNG THÁI
            </h3>
            <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-xs bg-[#2563EB]" />
                <span>{cmpBounds.longLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded-xs bg-[#EA580C]" />
                <span>{repBounds.longLabel}</span>
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 640 310"
              className="w-full h-auto min-w-[480px]"
              role="img"
              aria-label="So sánh số lượng khách hàng theo trạng thái giữa hai tháng"
            >
              {/* Y-axis label */}
              <text
                x={18}
                y={145}
                transform="rotate(-90 18 145)"
                textAnchor="middle"
                fill="#475569"
                fontSize="12"
                fontWeight="600"
              >
                Số lượng
              </text>

              {/* Base horizontal axis */}
              <line x1={48} y1={255} x2={620} y2={255} stroke="#CBD5E1" strokeWidth={1.5} />

              {chart2Categories.map((cat, idx) => {
                const centerX = 104 + idx * 112;
                const barW = 28;
                const gap = 8;
                const maxH = 195;
                const hPrev = Math.max(0, (cat.prev / chart2MaxVal) * maxH);
                const hCurr = Math.max(0, (cat.curr / chart2MaxVal) * maxH);
                const xPrev = centerX - barW - gap / 2;
                const xCurr = centerX + gap / 2;
                const yPrev = 255 - hPrev;
                const yCurr = 255 - hCurr;

                return (
                  <g key={cat.label}>
                    <rect
                      x={xPrev}
                      y={yPrev}
                      width={barW}
                      height={Math.max(2, hPrev)}
                      rx={2}
                      fill="#2563EB"
                    />
                    <text
                      x={xPrev + barW / 2}
                      y={yPrev - 6}
                      textAnchor="middle"
                      fill="#0F172A"
                      fontSize="12"
                      fontWeight="700"
                    >
                      {cat.prev}
                    </text>

                    <rect
                      x={xCurr}
                      y={yCurr}
                      width={barW}
                      height={Math.max(2, hCurr)}
                      rx={2}
                      fill="#EA580C"
                    />
                    <text
                      x={xCurr + barW / 2}
                      y={yCurr - 6}
                      textAnchor="middle"
                      fill="#0F172A"
                      fontSize="12"
                      fontWeight="700"
                    >
                      {cat.curr}
                    </text>

                    <text
                      x={centerX}
                      y={278}
                      textAnchor="middle"
                      fill="#1E293B"
                      fontSize="11.5"
                      fontWeight="600"
                    >
                      {cat.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>
      </div>
    </div>
  );
}
