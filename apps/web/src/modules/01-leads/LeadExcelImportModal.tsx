'use client';

import React, { useRef, useState } from 'react';
import { Download, FolderUp, X } from 'lucide-react';
import type { LeadItemDto, SessionUserDto } from '@toantrung/contracts';
import { apiRequest } from '@/core/http/client';

export interface LeadImportPreviewRow {
  rowNumber: number;
  phone: string;
  contactName: string;
  companyName: string;
  projectName: string;
  email: string;
  source: string;
  region: string;
  address: string;
  productsText: string;
  note: string;
}

export function LeadExcelImportModal({
  open,
  onClose,
  user,
  leads,
  onImported,
  onOpenLeadDetail,
  onError,
}: {
  open: boolean;
  onClose: () => void;
  user: SessionUserDto | null;
  leads: LeadItemDto[];
  onImported: (message: string, tone?: 'success' | 'warning') => Promise<void> | void;
  onOpenLeadDetail: (leadId: number) => void;
  onError: (msg: string | null) => void;
}) {
  const [importPreviewRows, setImportPreviewRows] = useState<LeadImportPreviewRow[]>([]);
  const [importParsing, setImportParsing] = useState(false);
  const [importCommitting, setImportCommitting] = useState(false);
  const [importSkipOpenDup, setImportSkipOpenDup] = useState(true);
  const [importPastedText, setImportPastedText] = useState('');
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [emptyFileDetected, setEmptyFileDetected] = useState(false);
  const [pasteFeedback, setPasteFeedback] = useState<{
    tone: 'info' | 'warning' | 'error';
    message: string;
  } | null>(null);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const seenPhonesInBatch = new Set<string>();
  const evaluatedRows = importPreviewRows.map((row) => {
    const rawDigits = (row.phone || '').replace(/\D/g, '');
    const normPhone =
      rawDigits.startsWith('84') && rawDigits.length >= 10
        ? `0${rawDigits.slice(2)}`
        : rawDigits.length === 9 && !rawDigits.startsWith('0')
          ? `0${rawDigits}`
          : rawDigits;
    const normComp = (row.companyName || '').trim().toLowerCase();

    const isDupInBatch = normPhone.length >= 8 && seenPhonesInBatch.has(normPhone);
    if (normPhone.length >= 8) {
      seenPhonesInBatch.add(normPhone);
    }

    const matchedLeads = leads.filter((l) => {
      if (l.spamStatus !== 'NONE') return false;
      const lPhone = (l.phone || '').replace(/\D/g, '');
      const phoneHit = normPhone.length >= 8 && !lPhone.includes('*') && lPhone === normPhone;
      const compHit =
        normComp.length >= 5 && (l.companyName || '').trim().toLowerCase() === normComp;
      return phoneHit || compHit;
    });

    const openMatch = matchedLeads.find(
      (l) =>
        l.pipelineStatus === 'new_lead' ||
        l.pipelineStatus === 'quoting' ||
        l.pipelineStatus === 'quote_sent',
    );
    const wonMatch = matchedLeads.find((l) => l.pipelineStatus === 'won');
    const lostMatch = matchedLeads.find((l) => l.pipelineStatus === 'lost');

    let rowStatus: 'OPEN_DUP' | 'IN_FILE_DUP' | 'WON_RETURNING' | 'LOST_RETURNING' | 'NEW_VALID' =
      'NEW_VALID';
    let matchedLead: LeadItemDto | null = null;

    if (openMatch) {
      rowStatus = 'OPEN_DUP';
      matchedLead = openMatch;
    } else if (isDupInBatch) {
      rowStatus = 'IN_FILE_DUP';
    } else if (wonMatch) {
      rowStatus = 'WON_RETURNING';
      matchedLead = wonMatch;
    } else if (lostMatch) {
      rowStatus = 'LOST_RETURNING';
      matchedLead = lostMatch;
    }

    return {
      ...row,
      rowStatus,
      matchedLead,
    };
  });

  const openDupCount = evaluatedRows.filter(
    (r) => r.rowStatus === 'OPEN_DUP' || r.rowStatus === 'IN_FILE_DUP',
  ).length;
  const wonReturningCount = evaluatedRows.filter((r) => r.rowStatus === 'WON_RETURNING').length;
  const lostReturningCount = evaluatedRows.filter((r) => r.rowStatus === 'LOST_RETURNING').length;
  const newValidCount = evaluatedRows.filter((r) => r.rowStatus === 'NEW_VALID').length;

  const rowsToCommit = importSkipOpenDup
    ? evaluatedRows.filter(
        (r) => r.rowStatus !== 'OPEN_DUP' && r.rowStatus !== 'IN_FILE_DUP',
      )
    : evaluatedRows;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-5xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[90vh]">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center shadow-xs">
              <FolderUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-slate-900 text-lg">
                Nháº­p danh sÃ¡ch Lead tá»« Excel (.xlsx / .csv)
              </h2>
              <p className="text-xs text-slate-500">
                Tá»± Ä‘á»™ng chuáº©n hÃ³a SÄT vÃ  phÃ¡t cáº£nh bÃ¡o trÃ¹ng láº·p / khÃ¡ch cÅ© quay láº¡i trÃªn tá»«ng dÃ²ng trÆ°á»›c khi lÆ°u
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEmptyFileDetected(false);
                setPasteFeedback(null);
                setImportFileName('5_Truong_Hop_Test_Mau.xlsx');
                setImportPreviewRows([
                  {
                    rowNumber: 6,
                    phone: '0908100201',
                    contactName: 'Anh Minh HoÃ ng (TH1: KhÃ¡ch cÅ© Ä‘Ã£ mua)',
                    companyName: 'CÃ´ng ty CP Trung tÃ¢m Há»™i nghá»‹ Ãnh DÆ°Æ¡ng',
                    projectName: 'MÃ n hÃ¬nh LED Há»™i trÆ°á»ng Táº§ng 6',
                    email: 'minh.hoang@anhduong.vn',
                    source: 'Website ToÃ n Trung',
                    region: 'TP.HCM - TP. Thá»§ Äá»©c',
                    address: 'Khu CÃ´ng Nghá»‡ Cao, TP. Thá»§ Äá»©c',
                    productsText: 'MÃ n hÃ¬nh LED Indoor',
                    note: 'TrÃ¹ng vá»›i TT-20261101-0001 Ä‘Ã£ Chá»‘t thÃ nh cÃ´ng',
                  },
                  {
                    rowNumber: 7,
                    phone: '0364759204',
                    contactName: 'Anh Long (TH2: KhÃ¡ch tháº¥t báº¡i quay láº¡i)',
                    companyName: 'CÃ´ng ty TNHH XÃ¢y dá»±ng Long PhÃ¡t',
                    projectName: 'MÃ n hÃ¬nh LED PhÃ²ng há»p Táº§ng 2',
                    email: 'long@longphat.vn',
                    source: 'Zalo',
                    region: 'TP.HCM - TP. Thá»§ Äá»©c',
                    address: 'ÄÆ°á»ng VÃµ VÄƒn NgÃ¢n, TP. Thá»§ Äá»©c',
                    productsText: 'MÃ n hÃ¬nh LED Indoor',
                    note: 'TrÃ¹ng vá»›i TT-20261106-000720 tá»«ng Tháº¥t báº¡i',
                  },
                  {
                    rowNumber: 8,
                    phone: '0908100204',
                    contactName: 'BÃ¡c sÄ© Khanh (TH3: TrÃ¹ng Lead Ä‘ang má»Ÿ)',
                    companyName: 'Bá»‡nh viá»‡n Äa khoa Quá»‘c táº¿ Minh TÃ¢m',
                    projectName: 'MÃ n hÃ¬nh LED Sáº£nh khÃ¡m & Äá»“ng há»“ LED',
                    email: 'khanh@minhtamhospital.vn',
                    source: 'Google Ads',
                    region: 'TP.HCM - Quáº­n 7',
                    address: 'Nguyá»…n LÆ°Æ¡ng Báº±ng, Quáº­n 7',
                    productsText: 'MÃ n hÃ¬nh LED Indoor',
                    note: 'TrÃ¹ng vá»›i TT-20261105-0004 Ä‘ang má»Ÿ',
                  },
                  {
                    rowNumber: 9,
                    phone: '0918888999',
                    contactName: 'Chá»‹ Lan (TH4: KhÃ¡ch má»›i há»£p lá»‡)',
                    companyName: 'NhÃ  mÃ¡y Sáº£n xuáº¥t HÃ²a BÃ¬nh',
                    projectName: 'Báº£ng Ä‘iá»‡n tá»­ NÄƒng suáº¥t & An toÃ n',
                    email: 'lan.bql@hoabinhfactory.vn',
                    source: 'Zalo',
                    region: 'BÃ¬nh DÆ°Æ¡ng',
                    address: 'KCN VSIP 1, Thuáº­n An, BÃ¬nh DÆ°Æ¡ng',
                    productsText: 'Báº£ng NÄƒng suáº¥t',
                    note: 'KhÃ¡ch hÃ ng má»›i hoÃ n toÃ n',
                  },
                  {
                    rowNumber: 10,
                    phone: '0918888999',
                    contactName: 'Chá»‹ Lan (TH5: Láº·p SÄT trong cÃ¹ng file Excel)',
                    companyName: 'NhÃ  mÃ¡y Sáº£n xuáº¥t HÃ²a BÃ¬nh',
                    projectName: 'Báº£ng Ä‘iá»‡n tá»­ NÄƒng suáº¥t (DÃ²ng láº·p)',
                    email: 'lan.bql@hoabinhfactory.vn',
                    source: 'Website ToÃ n Trung',
                    region: 'BÃ¬nh DÆ°Æ¡ng',
                    address: 'KCN VSIP 1, Thuáº­n An, BÃ¬nh DÆ°Æ¡ng',
                    productsText: 'Báº£ng NÄƒng suáº¥t',
                    note: 'TrÃ¹ng SÄT vá»›i dÃ²ng #9 ngay trong file Excel',
                  },
                ]);
              }}
              className="h-9 px-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <span>âš¡ Náº¡p 5 trÆ°á»ng há»£p máº«u Ä‘á»ƒ test ngay</span>
            </button>
            <a
              href="/api/v1/leads/export?template=1"
              className="h-9 px-3 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#1E3A8A] text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Táº£i file Excel máº«u (.xlsx)</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div
              onClick={() => importFileInputRef.current?.click()}
              className="cursor-pointer rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50/80 p-4 flex flex-col items-center justify-center text-center transition"
            >
              <input
                ref={importFileInputRef}
                type="file"
                accept=".xlsx,.csv,.tsv"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file || !user) return;
                  setImportFileName(file.name);
                  setImportParsing(true);
                  setEmptyFileDetected(false);
                  setPasteFeedback(null);
                  onError(null);
                  void (async () => {
                    try {
                      const fd = new FormData();
                      fd.append('file', file);
                      const res = await apiRequest<{ rows: LeadImportPreviewRow[] }>(
                        '/api/v1/leads/export',
                        {
                          method: 'POST',
                          csrfToken: user.csrfToken,
                          isFormData: true,
                          body: fd,
                        },
                      );
                      const parsedRows = res.rows || [];
                      setImportPreviewRows(parsedRows);
                      setEmptyFileDetected(parsedRows.length === 0);
                    } catch (err) {
                      setEmptyFileDetected(false);
                      onError(err instanceof Error ? err.message : 'KhÃ´ng thá»ƒ Ä‘á»c file Excel.');
                    } finally {
                      setImportParsing(false);
                      if (importFileInputRef.current) {
                        importFileInputRef.current.value = '';
                      }
                    }
                  })();
                }}
              />
              <FolderUp className="w-7 h-7 text-emerald-700 mb-1.5" />
              <p className="text-sm font-bold text-slate-800">
                {importFileName
                  ? `ÄÃ£ chá»n: ${importFileName}`
                  : 'Báº¥m Ä‘á»ƒ chá»n file Excel (.xlsx, .csv)'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Há»— trá»£ cáº£ file Máº«u Nháº­p Lead vÃ  file Xuáº¥t Excel tá»« há»‡ thá»‘ng ToÃ n Trung
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">
                  Hoáº·c dÃ¡n trá»±c tiáº¿p cÃ¡c dÃ²ng copy tá»« báº£ng Excel:
                </span>
                <button
                  type="button"
                  disabled={!importPastedText.trim() || importParsing}
                  onClick={() => {
                    if (!user || !importPastedText.trim()) return;
                    setImportParsing(true);
                    setEmptyFileDetected(false);
                    setPasteFeedback(null);
                    onError(null);
                    void (async () => {
                      try {
                        const fd = new FormData();
                        fd.append('pastedText', importPastedText);
                        const res = await apiRequest<{ rows: LeadImportPreviewRow[] }>(
                          '/api/v1/leads/export',
                          {
                            method: 'POST',
                            csrfToken: user.csrfToken,
                            isFormData: true,
                            body: fd,
                          },
                        );
                        const parsedRows = res.rows || [];
                        setImportPreviewRows(parsedRows);
                        if (parsedRows.length === 0) {
                          setPasteFeedback({
                            tone: 'warning',
                            message:
                              'KhÃ´ng Ä‘á»c Ä‘Æ°á»£c dÃ²ng Lead há»£p lá»‡ nÃ o tá»« dá»¯ liá»‡u Ä‘Ã£ dÃ¡n. Vui lÃ²ng kiá»ƒm tra cá»™t Sá»‘ Ä‘iá»‡n thoáº¡i vÃ  giá»¯ nguyÃªn dá»¯ liá»‡u Ä‘á»ƒ chá»‰nh sá»­a.',
                          });
                        } else {
                          setPasteFeedback({
                            tone: 'info',
                            message: `ÄÃ£ nháº­n diá»‡n ${parsedRows.length} dÃ²ng tá»« dá»¯ liá»‡u Ä‘Ã£ dÃ¡n.`,
                          });
                        }
                      } catch (err) {
                        const msg =
                          err instanceof Error ? err.message : 'KhÃ´ng thá»ƒ phÃ¢n tÃ­ch dá»¯ liá»‡u dÃ¡n.';
                        setPasteFeedback({ tone: 'error', message: msg });
                        onError(msg);
                      } finally {
                        setImportParsing(false);
                      }
                    })();
                  }}
                  className="min-h-9 px-3.5 rounded-lg bg-[#1E3A8A] hover:bg-blue-900 text-white text-xs font-bold disabled:opacity-40 whitespace-nowrap shrink-0 transition"
                >
                  {importParsing ? 'Äang kiá»ƒm tra...' : 'Kiá»ƒm tra dá»¯ liá»‡u dÃ¡n'}
                </button>
              </div>
              <textarea
                rows={2}
                value={importPastedText}
                onChange={(e) => {
                  setImportPastedText(e.target.value);
                  if (pasteFeedback) setPasteFeedback(null);
                }}
                placeholder="Copy cÃ¡c dÃ²ng tá»« Excel (Sá»‘ Ä‘iá»‡n thoáº¡i | NgÆ°á»i liÃªn há»‡ | CÃ´ng ty | Dá»± Ã¡n...) vÃ  dÃ¡n vÃ o Ä‘Ã¢y..."
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#1E3A8A]"
              />
              {pasteFeedback && (
                <div
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium ${
                    pasteFeedback.tone === 'error'
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : pasteFeedback.tone === 'warning'
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-blue-50 border-blue-200 text-[#1E3A8A]'
                  }`}
                >
                  {pasteFeedback.message}
                </div>
              )}
            </div>
          </div>

          {importParsing ? (
            <div className="p-8 text-center text-sm font-semibold text-slate-600 bg-slate-50 rounded-xl border border-slate-200">
              Äang Ä‘á»c file Excel vÃ  Ä‘á»‘i chiáº¿u trÃ¹ng láº·p vá»›i cÆ¡ sá»Ÿ dá»¯ liá»‡u...
            </div>
          ) : evaluatedRows.length > 0 ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-800">
                    Tá»•ng cá»™ng: {evaluatedRows.length} dÃ²ng
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                    Má»›i há»£p lá»‡: {newValidCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 border border-emerald-300">
                    KhÃ¡ch cÅ© quay láº¡i (ÄÃ£ mua): {wonReturningCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-blue-100 text-[#1E3A8A] border border-blue-300">
                    KhÃ¡ch quay láº¡i (Tháº¥t báº¡i): {lostReturningCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-900 border border-rose-300">
                    Cáº£nh bÃ¡o trÃ¹ng Lead Ä‘ang má»Ÿ: {openDupCount}
                  </span>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={importSkipOpenDup}
                    onChange={(e) => setImportSkipOpenDup(e.target.checked)}
                    className="rounded border-slate-300 text-[#1E3A8A]"
                  />
                  <span>Tá»± Ä‘á»™ng bá» qua dÃ²ng Ä‘ang TrÃ¹ng Lead Ä‘ang má»Ÿ ({openDupCount})</span>
                </label>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[340px] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 text-slate-700 sticky top-0 z-10 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 font-bold">DÃ²ng</th>
                      <th className="py-2.5 px-3 font-bold">Sá»‘ Ä‘iá»‡n thoáº¡i</th>
                      <th className="py-2.5 px-3 font-bold">KhÃ¡ch hÃ ng / CÃ´ng ty</th>
                      <th className="py-2.5 px-3 font-bold">Dá»± Ã¡n &amp; Nguá»“n</th>
                      <th className="py-2.5 px-3 font-bold">Sáº£n pháº©m</th>
                      <th className="py-2.5 px-3 font-bold">Tráº¡ng thÃ¡i Kiá»ƒm tra TrÃ¹ng</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {evaluatedRows.map((r, idx) => (
                      <tr
                        key={`${r.rowNumber}-${idx}`}
                        className={
                          r.rowStatus === 'OPEN_DUP' || r.rowStatus === 'IN_FILE_DUP'
                            ? 'bg-rose-50/70'
                            : r.rowStatus === 'WON_RETURNING'
                              ? 'bg-emerald-50/50'
                              : r.rowStatus === 'LOST_RETURNING'
                                ? 'bg-blue-50/40'
                                : 'bg-white'
                        }
                      >
                        <td className="py-2 px-3 font-mono text-slate-500">#{r.rowNumber}</td>
                        <td className="py-2 px-3 font-mono font-bold text-slate-900">{r.phone}</td>
                        <td className="py-2 px-3">
                          <div className="font-semibold text-slate-900">
                            {r.companyName || r.contactName || 'KhÃ¡ch liÃªn há»‡'}
                          </div>
                          {r.contactName && r.companyName && (
                            <div className="text-[11px] text-slate-500">{r.contactName}</div>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          <div className="text-slate-800 truncate max-w-[180px]">
                            {r.projectName || r.region}
                          </div>
                          <span className="text-[11px] text-slate-500">{r.source}</span>
                        </td>
                        <td className="py-2 px-3 text-slate-700 max-w-[160px] truncate">
                          {r.productsText}
                        </td>
                        <td className="py-2 px-3">
                          {r.rowStatus === 'OPEN_DUP' && r.matchedLead && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold text-[11px]">
                                Cáº¢NH BÃO TRÃ™NG LEAD ({r.matchedLead.leadCode})
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  onOpenLeadDetail(r.matchedLead!.id);
                                }}
                                className="text-[11px] font-bold text-[#1E3A8A] underline"
                              >
                                Xem há»“ sÆ¡ â†’
                              </button>
                            </div>
                          )}
                          {r.rowStatus === 'IN_FILE_DUP' && (
                            <span className="px-2 py-0.5 rounded bg-amber-600 text-white font-bold text-[11px]">
                              TRÃ™NG SÄT TRONG FILE EXCEL
                            </span>
                          )}
                          {r.rowStatus === 'WON_RETURNING' && r.matchedLead && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold text-[11px]">
                                KHÃCH CÅ¨ QUAY Láº I ({r.matchedLead.leadCode})
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  onOpenLeadDetail(r.matchedLead!.id);
                                }}
                                className="text-[11px] font-bold text-emerald-800 underline"
                              >
                                Xem há»“ sÆ¡ Ä‘Ã£ mua â†’
                              </button>
                            </div>
                          )}
                          {r.rowStatus === 'LOST_RETURNING' && r.matchedLead && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-blue-100 border border-blue-300 text-[#1E3A8A] font-bold text-[11px]">
                                KHÃCH QUAY Láº I ({r.matchedLead.leadCode})
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  onOpenLeadDetail(r.matchedLead!.id);
                                }}
                                className="text-[11px] font-bold text-[#1E3A8A] underline"
                              >
                                Xem há»“ sÆ¡ cÅ© â†’
                              </button>
                            </div>
                          )}
                          {r.rowStatus === 'NEW_VALID' && (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]">
                              Má»›i há»£p lá»‡
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : emptyFileDetected ? (
            <div className="p-6 text-center bg-amber-50/90 rounded-xl border border-amber-300 space-y-2.5">
              <p className="text-sm font-bold text-amber-900">
                File Excel {importFileName ? `"${importFileName}" ` : ''}khÃ´ng cÃ³ há»“ sÆ¡ (0 dÃ²ng dá»¯ liá»‡u)
              </p>
              <p className="text-xs text-amber-800">
                File chá»‰ cÃ³ dÃ²ng tiÃªu Ä‘á» hoáº·c khÃ´ng chá»©a dÃ²ng Lead há»£p lá»‡ nÃ o. Vui lÃ²ng kiá»ƒm tra láº¡i hoáº·c chá»n file khÃ¡c.
              </p>
              <button
                type="button"
                onClick={() => importFileInputRef.current?.click()}
                className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <FolderUp className="w-3.5 h-3.5" />
                <span>Chá»n file khÃ¡c</span>
              </button>
            </div>
          ) : (
            <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
              Chá»n file Excel (`.xlsx`, `.csv`) hoáº·c dÃ¡n danh sÃ¡ch tá»« Excel Ä‘á»ƒ xem trÆ°á»›c káº¿t quáº£ kiá»ƒm tra trÃ¹ng láº·p.
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            {evaluatedRows.length > 0
              ? `Sáºµn sÃ ng nháº­p ${rowsToCommit.length} / ${evaluatedRows.length} dÃ²ng vÃ o há»‡ thá»‘ng`
              : 'ChÆ°a cÃ³ dá»¯ liá»‡u xem trÆ°á»›c'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold"
            >
              ÄÃ³ng
            </button>
            <button
              type="button"
              disabled={rowsToCommit.length === 0 || importCommitting}
              onClick={() => {
                if (!user || rowsToCommit.length === 0) return;
                setImportCommitting(true);
                onError(null);
                void (async () => {
                  try {
                    const res = await apiRequest<{
                      createdCount: number;
                      failedCount: number;
                    }>('/api/v1/leads/export', {
                      method: 'POST',
                      csrfToken: user.csrfToken,
                      body: { rows: rowsToCommit },
                    });
                    onClose();
                    if (res.createdCount === 0) {
                      await onImported(
                        `KhÃ´ng cÃ³ há»“ sÆ¡ nÃ o Ä‘Æ°á»£c nháº­p vÃ o há»‡ thá»‘ng (0 thÃ nh cÃ´ng${
                          res.failedCount > 0 ? `, ${res.failedCount} dÃ²ng lá»—i/bá» qua` : ''
                        }).`,
                        'warning',
                      );
                    } else {
                      await onImported(
                        `ÄÃ£ nháº­p thÃ nh cÃ´ng ${res.createdCount} há»“ sÆ¡ Lead tá»« Excel${
                          res.failedCount > 0 ? ` (${res.failedCount} dÃ²ng lá»—i bá»‹ bá» qua)` : ''
                        }.`,
                        'success',
                      );
                    }
                  } catch (err) {
                    onError(err instanceof Error ? err.message : 'Lá»—i khi nháº­p danh sÃ¡ch Excel.');
                  } finally {
                    setImportCommitting(false);
                  }
                })();
              }}
              className="h-9 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-40 transition"
            >
              <FolderUp className="w-4 h-4" />
              <span>
                {importCommitting
                  ? 'Äang nháº­p dá»¯ liá»‡u...'
                  : `Nháº­p ${rowsToCommit.length} há»“ sÆ¡ vÃ o há»‡ thá»‘ng`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
export default LeadExcelImportModal;
