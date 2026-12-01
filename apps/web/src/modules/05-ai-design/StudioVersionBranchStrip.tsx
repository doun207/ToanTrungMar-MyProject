'use client';

import React, { useState } from 'react';
import { GitBranch, Image as ImageIcon } from 'lucide-react';
import type { DesignAssetVersionItemDto } from '@toantrung/contracts';

export interface StudioVersionBranchStripProps {
  versions: DesignAssetVersionItemDto[];
  selectedVersionId: number | null;
  currentVersionId: number | null;
  viewMode: 'original' | 'result' | 'live_3d' | 'compare' | 'bom';
  showHandles: boolean;
  sitePhotoUrl: string | null;
  sitePhotoName: string | null;
  projectDesignType?: string | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectOriginalPhoto: () => void;
  onSelectVersion: (ver: DesignAssetVersionItemDto) => void;
  onRenameVersion: (ver: DesignAssetVersionItemDto, currentTitle: string | null) => void;
  onDeleteVersion: (ver: DesignAssetVersionItemDto) => void;
}

export const StudioVersionBranchStrip = React.memo(function StudioVersionBranchStrip({
  versions,
  selectedVersionId,
  currentVersionId,
  viewMode,
  showHandles,
  sitePhotoUrl,
  sitePhotoName,
  projectDesignType,
  collapsed,
  onToggleCollapse,
  onSelectOriginalPhoto,
  onSelectVersion,
  onRenameVersion,
  onDeleteVersion,
}: StudioVersionBranchStripProps) {
  const [showTechnicalCodes, setShowTechnicalCodes] = useState(false);
  const activeVersion =
    (!showHandles && viewMode !== 'original'
      ? versions.find((v) => v.id === (selectedVersionId ?? currentVersionId))
      : null) || null;

  const skippedVersions = activeVersion
    ? versions.filter((v) => v.versionNumber > activeVersion.versionNumber)
    : [];

  return (
    <div className="mt-2 shrink-0 border-t border-slate-100 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-slate-600">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-slate-800">
            <GitBranch className="h-3.5 w-3.5 text-indigo-600" />
            <span>Phiên bản · {versions.length ? `${versions.length} bản` : 'Chưa có bản thiết kế'}</span>
          </span>
          {versions.length > 0 && (
            <button
              type="button"
              aria-expanded={showTechnicalCodes}
              onClick={() => setShowTechnicalCodes((shown) => !shown)}
              className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 underline decoration-dotted underline-offset-2 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {showTechnicalCodes ? 'Ẩn mã kỹ thuật' : 'Xem mã kỹ thuật'}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-extrabold text-slate-600 hover:bg-slate-100 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            title={
              collapsed
                ? 'Mở rộng dải phiên bản rẽ nhánh'
                : 'Thu gọn dải phiên bản để tăng diện tích ảnh chính'
            }
          >
            {collapsed ? 'Mở rộng ▴' : 'Thu gọn ▾'}
          </button>
        </div>

        {activeVersion ? (
          skippedVersions.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-800">
              <span>
                Đang dùng Phiên bản thứ {activeVersion.versionNumber} làm ảnh chỉnh sửa.
                {skippedVersions.length > 0 ? ' Các bản mới hơn không thuộc nhánh này.' : ''}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10.5px] font-bold text-indigo-800">
              <span>Đang dùng Phiên bản thứ {activeVersion.versionNumber} làm ảnh chỉnh sửa</span>
            </span>
          )
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-600">
            <ImageIcon className="h-3 w-3 text-slate-500" />
            <span>Đang dùng Ảnh gốc</span>
          </span>
        )}
      </div>

      {showTechnicalCodes && versions.length > 0 && (
        <p className="mt-1 rounded-md bg-slate-50 px-2 py-1 text-[10px] text-slate-500">
          Mã kỹ thuật: <code>{versions.map((version) => `R${version.versionNumber}`).join(' · ')}</code>
        </p>
      )}

      {!collapsed && (
        <div className="mt-2 flex gap-2.5 overflow-x-auto pb-1.5">
          {sitePhotoUrl && (
            <button
              type="button"
              onClick={onSelectOriginalPhoto}
              className="group relative flex w-32 shrink-0 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              title="Quay lại chọn Ảnh hiện trạng gốc để tạo phương án mới từ đầu"
            >
              <div
                className={`relative h-20 w-full overflow-hidden rounded-xl border-2 bg-slate-900 transition ${
                  viewMode === 'original' || showHandles
                    ? 'border-[#1553A2] ring-2 ring-blue-500/25'
                    : 'border-slate-200 hover:border-blue-300'
                }`}
              >
                <img
                  src={sitePhotoUrl}
                  alt={sitePhotoName || 'Ảnh hiện trạng gốc'}
                  className="h-full w-full object-cover"
                />
                <span className="absolute left-1.5 top-1.5 rounded bg-slate-900/85 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                  Ảnh gốc
                </span>
              </div>
              <span
                className={`mt-1 truncate rounded-md px-1.5 py-0.5 text-center text-[11px] font-bold ${
                  viewMode === 'original' || showHandles
                    ? 'bg-blue-50 text-[#1553A2]'
                    : 'text-slate-600 group-hover:text-[#1553A2]'
                }`}
              >
                {sitePhotoName ? sitePhotoName.slice(0, 14) : 'Hiện trường'}
              </span>
            </button>
          )}

          {versions.map((ver) => {
            const isSelectedVer =
              !showHandles &&
              viewMode !== 'bom' &&
              viewMode !== 'original' &&
              (selectedVersionId === ver.id || currentVersionId === ver.id);
            const parentId = ver.sourceVersionId ?? ver.parentVersionId ?? null;
            const parentVer = parentId ? versions.find((v) => v.id === parentId) : null;
            const isPosterVer =
              /poster|banner/i.test(ver.promptUsed || '') ||
              projectDesignType === 'banner';
            const isCadBlueprintVer = /Sơ đồ ghép Cabin|BOM/i.test(ver.promptUsed || '');
            const customTitle =
              ver.promptUsed &&
              !isCadBlueprintVer &&
              !/^\s*@(?:taoanh|taoanhposter)/i.test(ver.promptUsed.trim()) &&
              ver.promptUsed.trim().length <= 42
                ? ver.promptUsed.trim()
                : null;
            const shortTitle = customTitle
              ? customTitle
              : isCadBlueprintVer
                ? 'Bản vẽ Cabin & BOM'
                : isPosterVer
                  ? 'Banner / Poster'
                  : 'Phối cảnh LED';

            return (
              <div key={ver.id} className="group relative w-44 shrink-0">
                <button
                  type="button"
                  data-testid={`version-card-v${ver.versionNumber}`}
                  aria-pressed={isSelectedVer}
                  onClick={() => onSelectVersion(ver)}
                  className="w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                  title="Chọn phiên bản này để tiếp tục chỉnh sửa"
                >
                  <div
                    className={`relative h-20 w-full overflow-hidden rounded-xl border-2 bg-slate-900 transition ${
                      isSelectedVer
                        ? 'border-[#7846FF] ring-2 ring-purple-500/25'
                        : 'border-slate-200 hover:border-purple-300'
                    }`}
                  >
                    {ver.fileAvailable === false ? (
                      <div className="flex h-full w-full items-center justify-center bg-slate-800 px-2 text-center text-[10px] font-medium text-slate-300">
                        Chưa có tệp đầu ra
                      </div>
                    ) : (
                      <img
                        src={`/api/v1/design/asset/${ver.id}`}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    )}
                    <span className="absolute left-1.5 top-1.5 rounded bg-slate-900/85 px-1.5 py-0.5 text-[9.5px] font-extrabold text-white shadow">
                      Phiên bản thứ {ver.versionNumber}
                    </span>
                    {parentVer && (
                      <span
                        className="absolute bottom-1.5 left-1.5 rounded bg-indigo-600/90 px-1.5 py-0.5 text-[9px] font-bold text-white shadow"
                        title="Được phát triển từ một phiên bản trước"
                      >
                        Bản chỉnh sửa tiếp
                      </span>
                    )}
                    {ver.isApprovedFinal && (
                      <span className="absolute right-1.5 top-1.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white shadow">
                        Đã duyệt
                      </span>
                    )}
                  </div>
                  <div className="mt-1 px-0.5">
                    <div
                      className={`truncate text-[11px] font-bold ${
                        isSelectedVer
                          ? 'text-[#6D28D9]'
                          : 'text-slate-700 group-hover:text-[#6D28D9]'
                      }`}
                      title={customTitle || shortTitle}
                    >
                      {customTitle || shortTitle}
                    </div>
                    <div className="mt-0.5 text-[10px] font-semibold text-slate-500">
                      {isSelectedVer ? 'Đang dùng làm ảnh chỉnh sửa' : 'Dùng làm ảnh chỉnh sửa'}
                    </div>
                  </div>
                </button>
                <div
                  className="absolute right-1.5 top-1.5 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
                  onClick={(event) => event.stopPropagation()}
                >
                  <button
                    type="button"
                    aria-label={`Đổi tên Phiên bản thứ ${ver.versionNumber}`}
                    onClick={() => onRenameVersion(ver, customTitle)}
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/85 text-[10px] font-bold text-white hover:bg-[#1553A2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    title="Đổi tên phiên bản này"
                  >
                    ✎
                  </button>
                  <button
                    type="button"
                    aria-label={`Xóa Phiên bản thứ ${ver.versionNumber}`}
                    onClick={() => onDeleteVersion(ver)}
                    className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/85 text-xs font-bold text-white hover:bg-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    title="Xóa phiên bản này"
                  >
                    ×
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});
