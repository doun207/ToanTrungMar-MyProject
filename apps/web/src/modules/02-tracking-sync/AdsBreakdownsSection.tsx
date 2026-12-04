'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, Layers, Search } from 'lucide-react';
import type { M02TrafficInteractionDto } from '@toantrung/contracts';

export interface AdsBreakdownsSectionProps {
  ads: M02TrafficInteractionDto['ads'] | null | undefined;
  searchTerm: string;
  refreshing: boolean;
  onReloadManual: () => void;
}

type KeywordRow = NonNullable<M02TrafficInteractionDto['ads']>['breakdowns']['keywords'][number];

interface CampaignKeywordGroup {
  campaignName: string;
  impressions: number;
  clicks: number;
  cost: number;
  conversions: number;
  ctrPct: number | null;
  keywords: KeywordRow[];
}

export function AdsBreakdownsSection({
  ads,
  searchTerm,
  refreshing,
  onReloadManual,
}: AdsBreakdownsSectionProps) {
  const [expandedCampaigns, setExpandedCampaigns] = useState<Record<string, boolean>>({});
  const [kwQuery, setKwQuery] = useState('');
  const [matchFilter, setMatchFilter] = useState<'ALL' | 'EXACT' | 'PHRASE' | 'BROAD'>('ALL');
  const activeQuery = (kwQuery.trim() || searchTerm).toLowerCase();

  const campaignGroups = useMemo<CampaignKeywordGroup[]>(() => {
    const raw = ads?.breakdowns.keywords || [];
    const filtered = raw.filter((kw) => {
      if (matchFilter !== 'ALL' && kw.matchType !== matchFilter) return false;
      if (
        activeQuery &&
        !kw.keywordText.toLowerCase().includes(activeQuery) &&
        !kw.campaignName.toLowerCase().includes(activeQuery) &&
        !kw.adGroupName.toLowerCase().includes(activeQuery)
      ) {
        return false;
      }
      return true;
    });
    const map = new Map<string, KeywordRow[]>();
    for (const kw of filtered) {
      const cname = kw.campaignName?.trim() || 'Chiến dịch khác';
      const arr = map.get(cname) || [];
      arr.push(kw);
      map.set(cname, arr);
    }
    return Array.from(map.entries())
      .map(([campaignName, keywords]) => {
        const impressions = keywords.reduce((s, k) => s + (k.impressions || 0), 0);
        const clicks = keywords.reduce((s, k) => s + (k.clicks || 0), 0);
        const cost = keywords.reduce((s, k) => s + (k.cost || 0), 0);
        const conversions = keywords.reduce((s, k) => s + (k.conversions || 0), 0);
        const ctrPct = impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : null;
        return {
          campaignName,
          impressions,
          clicks,
          cost,
          conversions,
          ctrPct,
          keywords: [...keywords].sort((a, b) => (b.cost || 0) - (a.cost || 0)),
        };
      })
      .sort((a, b) => b.cost - a.cost);
  }, [ads?.breakdowns.keywords, activeQuery, matchFilter]);

  const allExpanded =
    campaignGroups.length > 0 &&
    campaignGroups.every((g) => Boolean(expandedCampaigns[g.campaignName]));

  const toggleAll = () => {
    if (allExpanded) {
      setExpandedCampaigns({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const g of campaignGroups) next[g.campaignName] = true;
    setExpandedCampaigns(next);
  };

  return (
    <div className="space-y-4">
      {ads && ads.status !== 'CONNECTED' && (
        <div className="rounded-[12px] border bg-amber-50/80 border-amber-200 px-4 py-3 text-xs text-amber-900 flex items-center justify-between gap-2">
          <span>{ads.statusMessage}</span>
          <Link href="/settings" className="font-semibold text-[#1E3A8A] hover:underline shrink-0">
            Kiểm tra kết nối →
          </Link>
        </div>
      )}

      {/* Bảng Từ khóa theo Chiến dịch (kéo cột Chiến dịch về đầu, bấm vào chiến dịch để sổ từ khóa) */}
      <section className="bg-white border border-slate-200/90 rounded-[12px] shadow-2xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#1E3A8A]" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Từ khóa quảng cáo theo Chiến dịch ({ads?.breakdowns.keywords.length ?? 0})
              </h3>
              <p className="text-[11px] text-slate-500">
                Nhấn vào từng tên chiến dịch để sổ danh sách từ khóa thuộc chiến dịch đó.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={kwQuery}
                onChange={(e) => setKwQuery(e.target.value)}
                placeholder="Tìm chiến dịch hoặc từ khóa..."
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
            <select
              aria-label="Lọc kiểu đối sánh từ khóa"
              value={matchFilter}
              onChange={(e) =>
                setMatchFilter(e.target.value as 'ALL' | 'EXACT' | 'PHRASE' | 'BROAD')
              }
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700"
            >
              <option value="ALL">Mọi đối sánh</option>
              <option value="EXACT">EXACT</option>
              <option value="PHRASE">PHRASE</option>
              <option value="BROAD">BROAD</option>
            </select>
            {campaignGroups.length > 0 && (
              <button
                type="button"
                onClick={toggleAll}
                className="h-8 px-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition"
              >
                {allExpanded ? 'Thu gọn tất cả' : 'Mở tất cả chiến dịch'}
              </button>
            )}
          </div>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Bảng Từ khóa theo Chiến dịch Google Ads"
          className="overflow-x-auto"
        >
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th scope="col" className="py-2.5 px-4 font-semibold">
                  Chiến dịch / Từ khóa
                </th>
                <th scope="col" className="py-2.5 px-3 font-semibold">
                  Đối sánh
                </th>
                <th scope="col" className="py-2.5 px-3 font-semibold text-right">
                  Hiển thị
                </th>
                <th scope="col" className="py-2.5 px-3 font-semibold text-right">
                  Click
                </th>
                <th scope="col" className="py-2.5 px-3 font-semibold text-right">
                  CTR
                </th>
                <th scope="col" className="py-2.5 px-3 font-semibold text-right">
                  Chi phí
                </th>
                <th scope="col" className="py-2.5 px-4 font-semibold text-right">
                  Chuyển đổi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {campaignGroups.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-slate-600">
                    <div role="status" aria-live="polite" className="max-w-xl mx-auto space-y-2">
                      <p>
                        {ads?.breakdowns.keywordAvailabilityNote ||
                          'Chưa có dữ liệu từ khóa chi tiết trong phạm vi đang chọn.'}
                      </p>
                      {ads?.breakdowns.dataState === 'SYNCING' && (
                        <button
                          type="button"
                          onClick={onReloadManual}
                          disabled={refreshing}
                          className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-semibold hover:bg-[#172E6E] disabled:opacity-60 transition"
                        >
                          {refreshing ? 'Đang tải lại…' : 'Tải lại dữ liệu'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                campaignGroups.map((group) => {
                  const isExpanded = Boolean(expandedCampaigns[group.campaignName]) || Boolean(searchTerm);
                  return (
                    <React.Fragment key={group.campaignName}>
                      <tr
                        onClick={() =>
                          setExpandedCampaigns((prev) => ({
                            ...prev,
                            [group.campaignName]: !prev[group.campaignName],
                          }))
                        }
                        className="bg-blue-50/40 hover:bg-blue-50/80 cursor-pointer transition"
                      >
                        <th scope="row" className="py-2.5 px-4 font-bold text-[#0F275C]">
                          <span className="inline-flex items-center gap-2">
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                            )}
                            <span>{group.campaignName}</span>
                            <span className="px-2 py-0.5 rounded-full bg-white border border-blue-200 text-[10px] font-bold text-[#1E3A8A]">
                              {group.keywords.length} từ khóa
                            </span>
                          </span>
                        </th>
                        <td className="py-2.5 px-3 text-slate-400">—</td>
                        <td className="py-2.5 px-3 text-right font-semibold text-slate-700 tabular-nums">
                          {group.impressions.toLocaleString('vi-VN')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                          {group.clicks.toLocaleString('vi-VN')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-slate-700 tabular-nums">
                          {group.ctrPct !== null ? `${group.ctrPct.toFixed(2)}%` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                          {Math.round(group.cost).toLocaleString('vi-VN')} ₫
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-emerald-700 tabular-nums">
                          {Number.isInteger(group.conversions)
                            ? group.conversions.toLocaleString('vi-VN')
                            : group.conversions.toFixed(2)}
                        </td>
                      </tr>

                      {isExpanded &&
                        group.keywords.map((kw, idx) => (
                          <tr
                            key={`${group.campaignName}-${kw.adGroupName}-${kw.keywordText}-${idx}`}
                            className="bg-white hover:bg-slate-50/80"
                          >
                            <td className="py-2 pl-10 pr-4 text-slate-800 font-medium">
                              <span>{kw.keywordText}</span>
                              {kw.adGroupName && (
                                <span className="ml-2 text-[10px] text-slate-400">
                                  ({kw.adGroupName})
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-slate-600">
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-medium">
                                {kw.matchType}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right text-slate-600 tabular-nums">
                              {kw.impressions.toLocaleString('vi-VN')}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold text-slate-800 tabular-nums">
                              {kw.clicks.toLocaleString('vi-VN')}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-600 tabular-nums">
                              {kw.ctrPct !== null ? `${kw.ctrPct.toFixed(2)}%` : '—'}
                            </td>
                            <td className="py-2 px-3 text-right font-semibold text-slate-800 tabular-nums">
                              {Math.round(kw.cost).toLocaleString('vi-VN')} ₫
                            </td>
                            <td className="py-2 px-4 text-right text-slate-700 tabular-nums">
                              {Number.isInteger(kw.conversions)
                                ? kw.conversions.toLocaleString('vi-VN')
                                : kw.conversions.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
