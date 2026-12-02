'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import {
  ChevronDown,
  Download,
  Edit2,
  Expand,
  Loader2,
  Minus,
  Pin,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  DesignRequestItemDto,
  QuadCoordinatesDto,
  SessionUserDto,
} from '@toantrung/contracts';
import type { ProjectParameterFormState } from './ai-workspace-helpers';
import type { StudioLiveSpecs, StudioTouchPoint } from './studio-composite-renderer';
import { StudioBomMatrixView } from './StudioBomMatrixView';

const StudioVisualPinOverlay = dynamic(
  () => import('./StudioVisualPinOverlay'),
  { ssr: false },
);

export interface StudioPromptModalState {
  title: string;
  label: string;
  value: string;
  placeholder?: string;
  onConfirm: (val: string) => Promise<void> | void;
}

export interface StudioCanvasStageProps {
  user: SessionUserDto | null;
  currentProject: DesignRequestItemDto | null;
  selectedPhoto: DesignRequestItemDto['photos'][number] | null;
  currentVersion: DesignRequestItemDto['assetVersions'][number] | null;
  sitePhotoUrl: string;
  versionImageUrl: string;
  viewMode: 'original' | 'result' | 'live_3d' | 'compare' | 'bom';
  setViewMode: React.Dispatch<React.SetStateAction<'original' | 'result' | 'live_3d' | 'compare' | 'bom'>>;
  showHandles: boolean;
  setShowHandles: React.Dispatch<React.SetStateAction<boolean>>;
  pinModeActive: boolean;
  setPinModeActive: React.Dispatch<React.SetStateAction<boolean>>;
  zoomLevel: number;
  setZoomLevel: React.Dispatch<React.SetStateAction<number>>;
  touchPoints: StudioTouchPoint[];
  setTouchPoints: React.Dispatch<React.SetStateAction<StudioTouchPoint[]>>;
  applyPresetTouchPoints: (preset: '4_rect' | '6_lshape' | '8_polygon') => void;
  paramForm: ProjectParameterFormState;
  setParamForm: React.Dispatch<React.SetStateAction<ProjectParameterFormState>>;
  computedLiveSpecs: StudioLiveSpecs;
  exportingBlueprint: boolean;
  onExportCadBlueprintVersion: () => void | Promise<void>;
  uploadPhotoInputRef: React.MutableRefObject<HTMLInputElement | null>;
  canvasContainerRef: React.MutableRefObject<HTMLDivElement | null>;
  canvasRatioMode: '16:9' | 'fit_image';
  setCanvasRatioMode?: React.Dispatch<React.SetStateAction<'16:9' | 'fit_image'>>;
  canvasRatio: number;
  imageFitMode: 'contain' | 'cover';
  setImageFitMode?: React.Dispatch<React.SetStateAction<'contain' | 'cover'>>;
  ambientLightingMode: 'daylight' | 'night_glow' | 'stage_concert';
  ledBrightnessNits: number;
  draggingPointIdx: number | null;
  draggingHandle: keyof QuadCoordinatesDto | null;
  draggingCompare: boolean;
  setDraggingCompare: React.Dispatch<React.SetStateAction<boolean>>;
  compareSplit: number;
  setNaturalImageRatio: React.Dispatch<React.SetStateAction<number | null>>;
  onCanvasClickToAddPoint: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMouseMoveCanvas: (e: React.MouseEvent<HTMLDivElement>) => void;
  onMouseUpCanvas: () => void;
  onMouseDownTouchPoint: (idx: number) => (e: React.MouseEvent) => void;
  onPromptChange: (val: string) => void;
  setPromptModal: React.Dispatch<React.SetStateAction<StudioPromptModalState | null>>;
  setSuccessToast: React.Dispatch<React.SetStateAction<string | null>>;
  setError: React.Dispatch<React.SetStateAction<string | null>>;
  showVersionDetails: boolean;
  setShowVersionDetails: React.Dispatch<React.SetStateAction<boolean>>;
}

export function StudioCanvasStage({
  user,
  currentProject,
  selectedPhoto,
  currentVersion,
  sitePhotoUrl,
  versionImageUrl,
  viewMode,
  setViewMode,
  showHandles,
  setShowHandles,
  pinModeActive,
  setPinModeActive,
  zoomLevel,
  setZoomLevel,
  touchPoints,
  setTouchPoints,
  applyPresetTouchPoints,
  paramForm,
  setParamForm,
  computedLiveSpecs,
  exportingBlueprint,
  onExportCadBlueprintVersion,
  uploadPhotoInputRef,
  canvasContainerRef,
  canvasRatioMode,
  setCanvasRatioMode,
  canvasRatio,
  imageFitMode,
  setImageFitMode,
  ambientLightingMode,
  ledBrightnessNits,
  draggingPointIdx,
  draggingHandle,
  draggingCompare,
  setDraggingCompare,
  compareSplit,
  setNaturalImageRatio,
  onCanvasClickToAddPoint,
  onMouseMoveCanvas,
  onMouseUpCanvas,
  onMouseDownTouchPoint,
  onPromptChange,
  setPromptModal,
  setSuccessToast,
  setError,
  showVersionDetails,
  setShowVersionDetails,
}: StudioCanvasStageProps) {
  const [exporting4k, setExporting4k] = React.useState(false);
  const [showToolsMenu, setShowToolsMenu] = React.useState(false);

  const activeImageSrc =
    showHandles || viewMode === 'original' || !currentVersion ? sitePhotoUrl : versionImageUrl;

  const handleDownload4kUpscaled = React.useCallback(async () => {
    if (!activeImageSrc || exporting4k) return;
    setExporting4k(true);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Không thể tải ảnh để xuất 4K.'));
        el.src = activeImageSrc;
      });
      const natW = img.naturalWidth || 1920;
      const natH = img.naturalHeight || 1080;
      const targetLongEdge = Math.max(3840, paramForm.bannerWidthPx || 3840);
      const ratio = natW / natH;
      const outW = ratio >= 1 ? targetLongEdge : Math.round(targetLongEdge * ratio);
      const outH = ratio >= 1 ? Math.round(targetLongEdge / ratio) : targetLongEdge;

      const canvas = document.createElement('canvas');
      canvas.width = Math.min(4096, outW);
      canvas.height = Math.min(4096, outH);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Trình duyệt không hỗ trợ Canvas 2D.');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `ToanTrung-4K-${canvas.width}x${canvas.height}-v${currentVersion?.versionNumber || 1}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setSuccessToast(`Đã xuất ảnh 4K (${canvas.width}×${canvas.height}px) miễn phí ($0 token AI).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xuất ảnh 4K.');
    } finally {
      setExporting4k(false);
    }
  }, [
    activeImageSrc,
    exporting4k,
    paramForm.bannerWidthPx,
    currentVersion?.versionNumber,
    setSuccessToast,
    setError,
  ]);

  return (
    <>
      {/* SINGLE-ROW CLEAN CANVAS TOOLBAR (3 Primary Controls + Compact Options Popover) */}
      <div className="mb-2.5 flex items-center justify-between gap-2 shrink-0 relative z-20">
        {/* Left: 3-Segment View Switcher */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded-xl border border-slate-200/90 bg-slate-100/90 p-0.5 text-[11px] font-bold shrink-0">
            <button
              type="button"
              data-testid="view-mode-original"
              onClick={() => setViewMode('original')}
              className={`rounded-lg px-2.5 py-1 transition ${
                (viewMode === 'original' || showHandles) && viewMode !== 'bom'
                  ? 'bg-white text-[#0B1D48] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Xem ảnh gốc / hiện trường công trình"
            >
              Ảnh gốc
            </button>
            <button
              type="button"
              data-testid="view-mode-result"
              onClick={() => {
                setShowHandles(false);
                setViewMode('result');
              }}
              className={`rounded-lg px-2.5 py-1 transition ${
                viewMode === 'result' && !showHandles
                  ? 'bg-gradient-to-r from-[#6D28D9] to-[#7846FF] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Xem ảnh phương án thiết kế do AI tạo"
            >
              Kết quả{currentVersion ? ` v${currentVersion.versionNumber}` : ''}
            </button>
            {selectedPhoto && currentVersion && (
              <button
                type="button"
                data-testid="view-mode-compare"
                onClick={() => {
                  setShowHandles(false);
                  setViewMode('compare');
                }}
                className={`rounded-lg px-2.5 py-1 transition ${
                  viewMode === 'compare' && !showHandles
                    ? 'bg-[#0B1D48] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="Kéo thanh trượt để so sánh ảnh Trước và Sau"
              >
                So sánh
              </button>
            )}
          </div>
        </div>

        {/* Right: Chấm điểm + Zoom + Tải ảnh + Tùy chọn ▾ */}
        <div className="flex items-center gap-1.5 shrink-0">
          {showHandles && (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => applyPresetTouchPoints('4_rect')}
                className="rounded-lg border border-cyan-300 bg-cyan-50 px-2 py-1 text-[11px] font-bold text-cyan-900 hover:bg-cyan-100"
                title="Tạo nhanh 4 điểm góc A, B, C, D"
              >
                + 4 điểm
              </button>
              {touchPoints.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTouchPoints([])}
                  className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-bold text-red-600 hover:bg-red-100"
                  title="Xoá tất cả các điểm đã chấm"
                >
                  Xoá ({touchPoints.length})
                </button>
              )}
            </div>
          )}

          {pinModeActive && (
            <button
              type="button"
              onClick={() => setPinModeActive(false)}
              className="inline-flex items-center gap-1 rounded-xl bg-amber-500 text-white px-2.5 py-1 text-xs font-bold shadow-2xs hover:bg-amber-600 transition"
              title="Tắt chế độ ghim nhận xét"
            >
              <Pin className="h-3.5 w-3.5" />
              <span>Đang ghim ×</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (!selectedPhoto) {
                setSuccessToast(
                  'Hãy chọn ảnh công trình để tải lên trước khi chấm điểm lắp đặt!',
                );
                uploadPhotoInputRef.current?.click();
                return;
              }
              const next = !showHandles;
              setShowHandles(next);
              if (next) {
                setPinModeActive(false);
                setViewMode('original');
              }
            }}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-bold transition shadow-2xs ${
              showHandles
                ? 'bg-[#06B6D4] text-white ring-2 ring-cyan-300'
                : 'border border-cyan-300 bg-cyan-50 text-cyan-900 hover:bg-cyan-100'
            }`}
            title="Bấm trực tiếp lên ảnh để chấm 4 điểm góc A, B, C, D tại vị trí lắp LED"
          >
            <Edit2 className="h-3.5 w-3.5" />
            <span>{showHandles ? `Đang chấm (${touchPoints.length})` : 'Chấm điểm'}</span>
          </button>

          {viewMode !== 'bom' && (
            <div className="hidden md:inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 px-1 py-0.5 text-[11px] font-bold text-slate-700 shadow-2xs">
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.max(60, z - 15))}
                className="rounded px-1.5 py-0.5 hover:bg-white text-slate-600"
                title="Thu nhỏ"
              >
                <Minus className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel(100)}
                className="px-1 text-[10px] font-extrabold text-slate-600 hover:text-[#1553A2] tabular-nums"
                title="Đưa tỷ lệ thu phóng về 100%"
              >
                {zoomLevel}%
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.min(200, z + 15))}
                className="rounded px-1.5 py-0.5 hover:bg-white text-slate-600"
                title="Phóng to"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>
          )}

          {(selectedPhoto || currentVersion) && viewMode !== 'bom' && (
            !showHandles && viewMode !== 'original' && currentVersion && currentVersion.fileAvailable === false ? (
              <button
                type="button"
                disabled
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-400 cursor-not-allowed"
                title="Chưa có tệp trên kho lưu trữ"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Chưa có tệp</span>
              </button>
            ) : (
              <a
                href={activeImageSrc}
                download={`ToanTrung-AI-v${currentVersion?.versionNumber || 1}-${paramForm.pixelPitch}.jpg`}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 shadow-2xs transition"
                title="Tải ảnh đang xem về máy"
              >
                <Download className="h-3.5 w-3.5 text-slate-600" />
                <span className="hidden sm:inline">Tải ảnh</span>
              </a>
            )
          )}

          {/* Compact Options Popover: Specs, Frame Ratio, Pin Comment, 4K Export */}
          {viewMode !== 'bom' && (
            <div className="relative">
              <button
                type="button"
                aria-expanded={showToolsMenu}
                onClick={() => setShowToolsMenu((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-semibold transition shadow-2xs ${
                  showToolsMenu
                    ? 'border-[#1E3A8A] bg-blue-50 text-[#0F275C]'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
                title="Thông số khung hình, ghim nhận xét và tải 4K"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Thông số</span>
                <ChevronDown className="h-3 w-3 opacity-70" />
              </button>

              {showToolsMenu && (
                <div className="absolute right-0 top-full mt-1.5 w-60 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl space-y-2 text-xs z-40">
                  {currentProject && (
                    <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                      <span className="text-slate-500">Cấu hình LED</span>
                      <span className="font-bold text-slate-800">
                        {paramForm.pixelPitch} · {paramForm.aspectRatio}
                      </span>
                    </div>
                  )}

                  {setCanvasRatioMode && setImageFitMode && (
                    <div className="space-y-1">
                      <div className="px-1 text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        Khung hiển thị
                      </div>
                      <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setCanvasRatioMode('fit_image');
                            setImageFitMode('contain');
                          }}
                          className={`rounded-md py-1 text-[11px] font-bold transition ${
                            canvasRatioMode === 'fit_image'
                              ? 'bg-white text-[#0B1D48] shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Khớp ảnh
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCanvasRatioMode('16:9');
                            setImageFitMode('contain');
                          }}
                          className={`rounded-md py-1 text-[11px] font-bold transition ${
                            canvasRatioMode === '16:9'
                              ? 'bg-white text-[#0B1D48] shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Khung 16:9
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="pt-1 border-t border-slate-100 space-y-1">
                    {currentProject && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = !pinModeActive;
                          setPinModeActive(next);
                          if (next) setShowHandles(false);
                          setShowToolsMenu(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left font-semibold transition ${
                          pinModeActive
                            ? 'bg-amber-50 text-amber-900 border border-amber-200'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Pin className="h-3.5 w-3.5 text-amber-600" />
                          <span>{pinModeActive ? 'Tắt ghim nhận xét' : 'Ghim nhận xét lên ảnh'}</span>
                        </span>
                      </button>
                    )}

                    {(selectedPhoto || currentVersion) && (
                      <button
                        type="button"
                        disabled={exporting4k}
                        onClick={() => {
                          setShowToolsMenu(false);
                          void handleDownload4kUpscaled();
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-emerald-50 text-emerald-800 font-semibold transition disabled:opacity-50"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {exporting4k ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                          <span>Tải 4K ($0)</span>
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* MAIN VIEWPORT: CLEAN LIGHT STUDIO STAGE (ZERO BLACK BARS, ZERO CROPPED EDGES) */}
      <div
        className="relative flex-1 min-h-0 overflow-hidden flex items-center justify-center rounded-xl bg-[#EDF1F7] p-3 ring-1 ring-slate-200/90 [container-type:size]"
        style={{
          backgroundImage: 'radial-gradient(rgba(15, 23, 42, 0.08) 1px, transparent 1px)',
          backgroundSize: '18px 18px',
        }}
      >
        {viewMode === 'bom' ? (
          <StudioBomMatrixView
            currentProject={currentProject}
            paramForm={paramForm}
            computedLiveSpecs={computedLiveSpecs}
            exportingBlueprint={exportingBlueprint}
            onExportCadBlueprintVersion={onExportCadBlueprintVersion}
          />
        ) : !selectedPhoto && !currentVersion ? (
          <div className="w-full max-w-xl rounded-2xl border-2 border-dashed border-slate-300 bg-white/95 p-6 sm:p-7 text-center shadow-sm">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 border border-blue-200 text-[#1553A2]">
              <Upload className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              {currentProject?.projectName
                ? `Bắt đầu thiết kế cho "${currentProject.projectName}"`
                : 'Bắt đầu thiết kế phối cảnh LED AI'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Hoàn thiện ảnh phối cảnh chân thực chỉ với 3 bước nhanh:
            </p>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2 text-left">
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#0F275C] text-[11px] font-bold text-white">
                  1
                </span>
                <div className="mt-1.5 text-xs font-bold text-slate-800">Tải ảnh hiện trạng</div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Mặt tiền, hội trường hoặc sảnh thực tế
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#06B6D4] text-[11px] font-bold text-white">
                  2
                </span>
                <div className="mt-1.5 text-xs font-bold text-slate-800">Chấm 4 góc lắp LED</div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Định vị chính xác khung A-B-C-D
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#7846FF] text-[11px] font-bold text-white">
                  3
                </span>
                <div className="mt-1.5 text-xs font-bold text-slate-800">Gõ @TaoAnh / @Banner</div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  AI ghép phối cảnh &amp; ánh sáng thật
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => uploadPhotoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F275C] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#1E3A8A] transition"
              >
                <Upload className="h-4 w-4" />
                <span>Tải ảnh công trình lên</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onPromptChange(
                    `@TaoAnhPoster: Thiết kế Poster quảng cáo tỷ lệ ${paramForm.aspectRatio} (${computedLiveSpecs.resW}×${computedLiveSpecs.resH}px)`,
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
              >
                <Sparkles className="h-4 w-4 text-pink-600" />
                <span>Tạo Poster độc lập</span>
              </button>
            </div>
          </div>
        ) : (
          <div
            ref={canvasContainerRef}
            onClick={onCanvasClickToAddPoint}
            onMouseMove={onMouseMoveCanvas}
            onMouseUp={onMouseUpCanvas}
            onMouseLeave={onMouseUpCanvas}
            style={{
              aspectRatio: canvasRatioMode === '16:9' ? '16 / 9' : String(canvasRatio),
              width: `min(calc(100cqw - 24px), calc((100cqh - 24px) * ${canvasRatio}))`,
              height: `min(calc(100cqh - 24px), calc((100cqw - 24px) / ${canvasRatio}))`,
              maxHeight: '100%',
              maxWidth: '100%',
              transform: `scale(${zoomLevel / 100})`,
              transformOrigin: 'center center',
              filter:
                ambientLightingMode === 'night_glow'
                  ? `brightness(${(0.82 + (ledBrightnessNits - 800) / 14000).toFixed(2)}) contrast(1.16) saturate(1.18)`
                  : ambientLightingMode === 'stage_concert'
                    ? `brightness(${(0.88 + (ledBrightnessNits - 800) / 14000).toFixed(2)}) contrast(1.22) saturate(1.25)`
                    : ledBrightnessNits !== 1200
                      ? `brightness(${(0.95 + (ledBrightnessNits - 800) / 18000).toFixed(2)})`
                      : undefined,
              transition:
                draggingPointIdx !== null || draggingHandle || draggingCompare
                  ? 'none'
                  : 'transform 0.15s ease-out, filter 0.2s ease-out',
            }}
            className={`relative select-none overflow-hidden rounded-xl bg-white shadow-md ring-1 ring-slate-300/80 ${
              showHandles ? 'cursor-crosshair' : viewMode === 'compare' ? 'cursor-ew-resize' : ''
            }`}
          >
            {viewMode === 'compare' && selectedPhoto && currentVersion ? (
              <div
                className="relative h-full w-full select-none"
                onMouseDown={() => setDraggingCompare(true)}
              >
                <img
                  data-testid="canvas-result-image"
                  src={versionImageUrl}
                  alt={`Phiên bản AI v${currentVersion.versionNumber}`}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (
                      sitePhotoUrl &&
                      img.dataset.fallbackTried !== '1' &&
                      img.getAttribute('src') !== sitePhotoUrl
                    ) {
                      img.dataset.fallbackTried = '1';
                      img.src = sitePhotoUrl;
                    } else {
                      img.onerror = null;
                    }
                  }}
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                      setNaturalImageRatio(img.naturalWidth / img.naturalHeight);
                    }
                  }}
                  className={`h-full w-full ${imageFitMode === 'cover' ? 'object-cover' : 'object-contain'} bg-white`}
                />
                <div
                  className="absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
                >
                  <img
                    data-testid="canvas-original-image"
                    src={sitePhotoUrl}
                    alt={selectedPhoto.name}
                    className={`h-full w-full ${imageFitMode === 'cover' ? 'object-cover' : 'object-contain'} bg-white`}
                  />
                </div>
                <span className="pointer-events-none absolute left-3 top-3 rounded-lg bg-slate-900/80 px-2.5 py-1 text-[11px] font-extrabold text-white shadow">
                  📷 TRƯỚC KHI LẮP (Ảnh gốc)
                </span>
                <span className="pointer-events-none absolute right-3 top-3 rounded-lg bg-[#7846FF]/90 px-2.5 py-1 text-[11px] font-extrabold text-white shadow">
                  ✨ SAU KHI LẮP LED AI (v{currentVersion.versionNumber})
                </span>
                <div
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_12px_rgba(0,0,0,0.8)]"
                  style={{ left: `${compareSplit}%` }}
                >
                  <div className="pointer-events-auto absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-9 w-9 cursor-ew-resize items-center justify-center rounded-full border-2 border-white bg-[#1553A2] text-xs font-extrabold text-white shadow-xl">
                    ⇄
                  </div>
                </div>
              </div>
            ) : viewMode === 'original' || showHandles || !currentVersion ? (
              <img
                data-testid="canvas-original-image"
                src={sitePhotoUrl}
                alt={selectedPhoto?.name || 'Ảnh dự án'}
                onError={(e) => {
                  const img = e.currentTarget;
                  if (currentVersion && currentVersion.fileAvailable !== false) {
                    const fallbackUrl = `/api/v1/design/asset/${currentVersion.id}`;
                    if (
                      img.dataset.fallbackTried !== '1' &&
                      img.getAttribute('src') !== fallbackUrl
                    ) {
                      img.dataset.fallbackTried = '1';
                      img.src = fallbackUrl;
                      return;
                    }
                  }
                  img.onerror = null;
                }}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    setNaturalImageRatio(img.naturalWidth / img.naturalHeight);
                  }
                }}
                className={`h-full w-full ${imageFitMode === 'cover' ? 'object-cover' : 'object-contain'} bg-white`}
              />
            ) : (
              <img
                data-testid="canvas-result-image"
                src={versionImageUrl}
                alt={
                  currentVersion
                    ? `Phiên bản AI v${currentVersion.versionNumber}`
                    : 'Ảnh sau khi AI sửa'
                }
                onError={(e) => {
                  const img = e.currentTarget;
                  if (
                    sitePhotoUrl &&
                    img.dataset.fallbackTried !== '1' &&
                    img.getAttribute('src') !== sitePhotoUrl
                  ) {
                    img.dataset.fallbackTried = '1';
                    img.src = sitePhotoUrl;
                  } else {
                    img.onerror = null;
                  }
                }}
                onLoad={(e) => {
                  const img = e.currentTarget;
                  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                    setNaturalImageRatio(img.naturalWidth / img.naturalHeight);
                  }
                }}
                className={`h-full w-full ${imageFitMode === 'cover' ? 'object-cover' : 'object-contain'} bg-white`}
              />
            )}

            {showHandles && (
              <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-slate-900/85 px-3 py-1.5 text-xs font-bold text-cyan-300 shadow border border-cyan-400/40">
                {touchPoints.length === 0
                  ? '👆 Bấm trực tiếp lên vị trí lắp đặt trên ảnh để chấm điểm A, B, C, D...'
                  : `Đã chấm ${touchPoints.length} điểm (${touchPoints.map((p) => p.label).join(' → ')}) · Bấm lên cạnh để nhập số đo (m) hoặc gửi sang Ô Chat bên phải`}
              </div>
            )}

            {showHandles && touchPoints.length > 0 && (
              <div className="absolute inset-0 pointer-events-none">
                <svg className="absolute inset-0 h-full w-full pointer-events-none">
                  {touchPoints.length >= 3 ? (
                    <polygon
                      points={touchPoints.map((pt) => `${pt.x}%,${pt.y}%`).join(' ')}
                      fill="rgba(6, 182, 212, 0.16)"
                      stroke="#22D3EE"
                      strokeWidth="2.5"
                      strokeDasharray="6 3"
                    />
                  ) : (
                    <polyline
                      points={touchPoints.map((pt) => `${pt.x}%,${pt.y}%`).join(' ')}
                      fill="none"
                      stroke="#22D3EE"
                      strokeWidth="2.5"
                      strokeDasharray="6 3"
                    />
                  )}
                </svg>

                {touchPoints.length >= 2 &&
                  touchPoints.map((pt, idx) => {
                    const nextPt = touchPoints[(idx + 1) % touchPoints.length];
                    if (touchPoints.length === 2 && idx === 1) return null;
                    const midX = (pt.x + nextPt.x) / 2;
                    const midY = (pt.y + nextPt.y) / 2;
                    return (
                      <button
                        key={`edge-${pt.id}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPromptModal({
                            title: `Nhập số đo kỹ thuật cạnh ${pt.label} → ${nextPt.label}`,
                            label: `Chiều dài thực tế từ điểm ${pt.label} đến điểm ${nextPt.label} (đơn vị: mét)`,
                            value: String(pt.edgeLengthM ?? paramForm.screenWidthM),
                            placeholder: 'VD: 4.8',
                            onConfirm: (val) => {
                              const num = Number(val.replace(',', '.'));
                              if (Number.isFinite(num) && num > 0) {
                                setTouchPoints((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, edgeLengthM: num } : item,
                                  ),
                                );
                                if (idx % 2 === 0) {
                                  setParamForm((pf) => ({ ...pf, screenWidthM: num }));
                                } else {
                                  setParamForm((pf) => ({ ...pf, screenHeightM: num }));
                                }
                              }
                            },
                          });
                        }}
                        style={{
                          left: `${midX}%`,
                          top: `${midY}%`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        className="pointer-events-auto absolute rounded-full bg-slate-900/90 px-2.5 py-0.5 text-[11px] font-bold text-cyan-200 shadow border border-cyan-400/50 hover:bg-cyan-950 hover:text-white whitespace-nowrap"
                        title={`Bấm để nhập số mét cho cạnh ${pt.label}${nextPt.label}`}
                      >
                        {pt.label}
                        {nextPt.label}
                        {pt.edgeLengthM ? `: ${pt.edgeLengthM}m` : ''}
                      </button>
                    );
                  })}

                {touchPoints.map((pt, idx) => (
                  <div
                    key={pt.id}
                    onMouseDown={onMouseDownTouchPoint(idx)}
                    onClick={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setTouchPoints((prev) => prev.filter((_, i) => i !== idx));
                    }}
                    style={{
                      left: `${pt.x}%`,
                      top: `${pt.y}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={`pointer-events-auto absolute flex h-6 w-6 cursor-move items-center justify-center rounded-full border-2 border-white bg-[#06B6D4] text-[10px] font-extrabold text-white shadow-md ring-2 ring-cyan-400/40 transition-transform hover:scale-110 ${
                      draggingPointIdx === idx ? 'scale-125 ring-4 ring-cyan-300' : ''
                    }`}
                    title={`Điểm chạm ${pt.label} (Kéo để di chuyển · Nhấp đúp để xoá điểm này)`}
                  >
                    {pt.label}
                  </div>
                ))}
              </div>
            )}

            <StudioVisualPinOverlay
              projectId={currentProject?.id ?? null}
              versionId={currentVersion?.id ?? null}
              pinModeActive={pinModeActive}
              user={user}
              onError={(msg) => setError(msg)}
            />

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!document.fullscreenElement) {
                  canvasContainerRef.current?.requestFullscreen?.();
                } else {
                  document.exitFullscreen?.();
                }
              }}
              className="absolute bottom-3 right-3 rounded-lg bg-slate-900/75 p-2 text-white backdrop-blur-xs hover:bg-slate-900"
              title="Toàn màn hình"
            >
              <Expand className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Active background job notice */}
      {currentProject?.activeJob?.status === 'running' && (
        <div className="mt-2.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs text-indigo-900 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600 shrink-0" />
            <span>
              Tiến trình đang chạy trên máy chủ ({currentProject.activeJob.action === 'GENERATE_BANNER' ? 'Tạo Banner' : 'Dựng Phối cảnh 3D'} ·{' '}
              {currentProject.activeJob.modelId}). Bạn có thể chuyển trang khác mà không mất tác vụ này.
            </span>
          </div>
          <span className="text-[11px] text-indigo-700 font-medium">Tự động cập nhật mỗi 2,5 giây</span>
        </div>
      )}
      {currentProject?.activeJob?.status === 'failed' && currentProject.activeJob.message && (
        <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Tiến trình AI gần nhất chưa thành công:</strong> {currentProject.activeJob.message}
          </span>
        </div>
      )}

      {/* Version lineage strip */}
      {currentVersion && (
        <div className="mt-1.5 shrink-0 rounded-lg border border-slate-200/90 bg-slate-50/95 px-2.5 py-1 text-[11px] text-slate-600 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 truncate">
            <span className="font-extrabold text-slate-800 shrink-0">
              Phiên bản v{currentVersion.versionNumber}
            </span>
            <span
              className={`px-1.5 py-0.2 rounded text-[10px] font-bold border shrink-0 ${
                currentVersion.sourceType === 'DESIGNER_FINAL_UPLOAD'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : currentVersion.generationOrigin === 'AI_PLUS_LAYOUT'
                    ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                    : 'bg-blue-50 text-[#1E3A8A] border-blue-200'
              }`}
            >
              {currentVersion.sourceType === 'DESIGNER_FINAL_UPLOAD'
                ? 'DESIGNER'
                : currentVersion.requestedModel || currentVersion.modelUsed || 'AI'}
            </span>
            {currentVersion.effectivePrompt && (
              <span className="truncate text-slate-500 text-[10px]" title={currentVersion.effectivePrompt}>
                Lệnh: {currentVersion.effectivePrompt}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowVersionDetails((s) => !s)}
            className="shrink-0 text-[10px] font-bold text-[#1553A2] hover:underline"
          >
            {showVersionDetails ? 'Ẩn thông số ▴' : 'Xem thông số ▾'}
          </button>
        </div>
      )}
      {currentVersion && showVersionDetails && (
        <div className="mt-1 rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px] text-slate-600 flex flex-wrap gap-2.5 animate-in fade-in duration-150">
          <span>
            <strong className="text-slate-800">Model:</strong>{' '}
            {currentVersion.requestedModel || currentVersion.modelUsed || '—'}
          </span>
          <span>
            <strong className="text-slate-800">Chi phí:</strong>{' '}
            {currentVersion.costState === 'actual'
              ? currentVersion.cost?.formattedDecimal || 'Thực tế'
              : currentVersion.costState === 'estimated'
                ? `Ước tính ${currentVersion.cost?.formattedDecimal || ''}`
                : 'Chưa trả từ gateway'}
          </span>
          <span>
            <strong className="text-slate-800">Ảnh tham chiếu:</strong>{' '}
            {currentVersion.referenceSitePhotoId || selectedPhoto?.name || 'Ảnh công trình hiện tại'}
          </span>
          <span>
            <strong className="text-slate-800">Tệp đầu ra:</strong>{' '}
            {currentVersion.fileAvailable === false
              ? 'Chưa có tệp trên kho lưu trữ'
              : 'Đã lưu trữ bảo mật'}
          </span>
        </div>
      )}
    </>
  );
}
