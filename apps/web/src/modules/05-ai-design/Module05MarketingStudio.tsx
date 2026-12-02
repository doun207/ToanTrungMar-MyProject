// @ts-nocheck
'use client';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  FileText,
  FolderOpen,
  GitBranch,
  HelpCircle,
  Image as ImageIcon,
  Info,
  Layers,
  Maximize2,
  MessageSquarePlus,
  Pin,
  Plus,
  RefreshCw,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  SplitSquareHorizontal,
  Trash2,
  Wifi,
  WifiOff,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

/**
 * Dữ liệu mẫu khởi tạo cho 2 chế độ:
 * 1. "preview": Bản xem trước bằng component với dữ liệu test đã gắn nhãn (Mục 3.1)
 * 2. "production": Dự án thực tế của đội ngũ Marketing
 */
const INITIAL_PROJECTS = {
  preview: {
    id: 'TEST-M05-001',
    isTestPreview: true,
    name: '[Dữ liệu mẫu] Phối cảnh LED Hội trường Trung tâm Hội nghị Quốc gia',
    brief: {
      objective:
        'Ghép màn hình LED P2.5 cong mềm mại vào sân khấu chính, làm nổi bật nhận diện thương hiệu sự kiện ra mắt sản phẩm cuối năm.',
      dimensions: '1920 × 1080 px (Tỷ lệ 16:9 chuẩn trình chiếu)',
      keyMessage: 'TOÀN TRUNG LED · GIẢI PHÁP HIỂN THỊ ĐỈNH CAO 2026',
    },
    versions: [
      {
        id: 'ver-1',
        versionNumber: 1,
        label: 'Phiên bản thứ 1',
        sourceLabel: 'Tạo từ Ảnh gốc',
        parentVersionNumber: null,
        createdAt: '09:15 · Hôm nay',
        summary: 'Ghép màn hình LED chính diện sân khấu, cân bằng ánh sáng hội trường.',
        approved: false,
        visualTheme: 'stage_blue',
        headline: 'HỘI NGHỊ KHÁCH HÀNG TOÀN QUỐC 2026',
        subline: 'CÔNG NGHỆ MÀN HÌNH LED P2.5 SIÊU NÉT',
        technicalMeta: {
          internalCode: 'R1-STAGE-01',
          modelRegistry: 'tt-vision-composite-v2.4',
          seed: '84920144',
          tokenUsage: '1,240 tokens',
        },
      },
      {
        id: 'ver-2',
        versionNumber: 2,
        label: 'Phiên bản thứ 2',
        sourceLabel: 'Chỉnh sửa từ Phiên bản thứ 1',
        parentVersionNumber: 1,
        createdAt: '09:42 · Hôm nay',
        summary: 'Tăng độ tương phản ánh sáng viền sân khấu và làm rõ logo thương hiệu ở góc phải.',
        approved: true,
        visualTheme: 'stage_gold',
        headline: 'TOÀN TRUNG LED · DẪN ĐẦU CÔNG NGHỆ HIỂN THỊ',
        subline: 'ĐỘ SÁNG 1,200 NITS · TẦN SỐ QUÉT 3840HZ',
        technicalMeta: {
          internalCode: 'R2-STAGE-02',
          modelRegistry: 'tt-vision-composite-v2.4',
          seed: '99104218',
          tokenUsage: '1,480 tokens',
        },
      },
    ],
    messages: [
      {
        id: 'm1',
        role: 'user',
        text: 'Ghép màn hình LED chính diện vào khung sân khấu trên ảnh gốc, giữ nguyên hàng ghế và ánh sáng trần.',
        time: '09:14',
      },
      {
        id: 'm2',
        role: 'assistant',
        text: 'Đã hoàn thành Phiên bản thứ 1 với tỷ lệ khung hình 16:9 khớp hoàn toàn với kết cấu sân khấu hiện trường.',
        versionNumber: 1,
        time: '09:15',
      },
      {
        id: 'm3',
        role: 'user',
        text: 'Giữ nguyên bố cục Phiên bản thứ 1, tăng độ nổi bật của nội dung trên màn LED sang tông vàng ánh kim sang trọng hơn.',
        time: '09:41',
      },
      {
        id: 'm4',
        role: 'assistant',
        text: 'Đã tạo Phiên bản thứ 2 với ánh sáng màn LED rực rỡ, sắc nét và cân đối phản chiếu xuống mặt sàn sân khấu.',
        versionNumber: 2,
        time: '09:42',
      },
    ],
    pins: [
      {
        id: 'pin-1',
        x: 50,
        y: 38,
        author: 'Minh Anh (Marketing)',
        note: 'Bố cục chữ trên màn LED rất rõ ràng, giữ nguyên tỷ lệ này.',
        resolved: true,
        targetVersion: 2,
      },
      {
        id: 'pin-2',
        x: 74,
        y: 66,
        author: 'Hoàng Nam (Thiết kế)',
        note: 'Kiểm tra thêm độ phản sáng nhẹ ở bậc thềm bên phải khi xuất file in ấn.',
        resolved: false,
        targetVersion: 2,
      },
    ],
  },
  production: {
    id: 'PRJ-2026-089',
    isTestPreview: false,
    name: 'Chiến dịch Showroom Flagship Quận 1 – Mặt tiền LED Ngoài trời',
    brief: {
      objective:
        'Mô phỏng bảng LED ngoài trời P4 lắp đặt tại mặt tiền tòa nhà showroom, đảm bảo hiển thị sắc nét dưới ánh nắng ban ngày.',
      dimensions: '2560 × 1440 px (Tỷ lệ 16:9 chuẩn 2K)',
      keyMessage: 'SHOWROOM TRẢI NGHIỆM CÔNG NGHỆ LED TOÀN TRUNG',
    },
    versions: [
      {
        id: 'prod-ver-1',
        versionNumber: 1,
        label: 'Phiên bản thứ 1',
        sourceLabel: 'Tạo từ Ảnh gốc',
        parentVersionNumber: null,
        createdAt: 'Hôm qua · 16:20',
        summary: 'Lắp đặt module LED mặt tiền tầng 2, giữ nguyên kiến trúc kính và cây xanh phía trước.',
        approved: false,
        visualTheme: 'outdoor_cyan',
        headline: 'KHAI TRƯƠNG SHOWROOM FLAGSHIP QUẬN 1',
        subline: 'TRẢI NGHIỆM MÀN HÌNH LED NGOÀI TRỜI THẾ HỆ MỚI',
        technicalMeta: {
          internalCode: 'R1-OUTDOOR-01',
          modelRegistry: 'tt-vision-composite-v2.4',
          seed: '51290431',
          tokenUsage: '1,390 tokens',
        },
      },
    ],
    messages: [
      {
        id: 'pm1',
        role: 'user',
        text: 'Phối cảnh bảng LED quảng cáo mặt tiền tầng 2 cho showroom, hiển thị banner khai trương nổi bật.',
        time: '16:19',
      },
      {
        id: 'pm2',
        role: 'assistant',
        text: 'Đã hoàn thành Phiên bản thứ 1. Bạn có thể bấm "Dùng làm ảnh chỉnh sửa" để tinh chỉnh màu sắc hoặc duyệt bản này để xuất file.',
        versionNumber: 1,
        time: '16:20',
      },
    ],
    pins: [
      {
        id: 'ppin-1',
        x: 52,
        y: 35,
        author: 'Thu Hà (Trưởng nhóm MKT)',
        note: 'Thử thêm một phiên bản chữ lớn hơn để người đi đường dễ đọc từ xa.',
        resolved: false,
        targetVersion: 1,
      },
    ],
  },
};

/**
 * Component dựng hình ảnh sân khấu / showroom sắc nét giữ đúng tỷ lệ gốc 16:9
 * Giúp người dùng quan sát rõ sự khác biệt giữa "Ảnh gốc" và từng "Phiên bản" đã ghép LED.
 */
function SceneArtwork({ mode, version, isTestPreview }) {
  const isOriginal = mode === 'original' || !version;
  const theme = version?.visualTheme || 'stage_blue';

  const palette = useMemo(() => {
    if (theme === 'stage_gold') {
      return {
        screenBg1: '#1E1B4B',
        screenBg2: '#78350F',
        accent: '#FBBF24',
        glow: 'rgba(251, 191, 36, 0.35)',
        badge: 'PHIÊN BẢN THỨ 2 · ÁNH KIM',
      };
    }
    if (theme === 'outdoor_cyan') {
      return {
        screenBg1: '#042F2E',
        screenBg2: '#0F766E',
        accent: '#2DD4BF',
        glow: 'rgba(45, 212, 191, 0.35)',
        badge: 'PHIÊN BẢN THỨ 1 · SHOWROOM',
      };
    }
    return {
      screenBg1: '#091E42',
      screenBg2: '#1D4ED8',
      accent: '#38BDF8',
      glow: 'rgba(56, 189, 248, 0.35)',
      badge: `PHIÊN BẢN THỨ ${version?.versionNumber || 1}`,
    };
  }, [theme, version]);

  return (
    <svg
      viewBox="0 0 1280 720"
      className="block h-full w-full select-none"
      role="img"
      aria-label={isOriginal ? 'Ảnh gốc hiện trường chưa lắp màn hình LED' : `${version.label} - ${version.headline}`}
    >
      <defs>
        <linearGradient id="hallWall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="65%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0B1120" />
        </linearGradient>
        <linearGradient id="stageFloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#020617" />
        </linearGradient>
        <linearGradient id={`ledGrad-${theme}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={palette.screenBg1} />
          <stop offset="55%" stopColor={palette.screenBg2} />
          <stop offset="100%" stopColor="#090D16" />
        </linearGradient>
        <radialGradient id="spotLight" cx="50%" cy="15%" r="65%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </radialGradient>
        <pattern id="ledGrid" width="8" height="8" patternUnits="userSpaceOnUse">
          <path d="M 8 0 L 0 0 0 8" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="0.7" />
        </pattern>
      </defs>

      {/* Nền kiến trúc hội trường / mặt tiền */}
      <rect width="1280" height="720" fill="url(#hallWall)" />
      <rect width="1280" height="520" fill="url(#spotLight)" />

      {/* Hệ thống đèn trần & dầm kiến trúc */}
      <g opacity="0.55">
        <rect x="80" y="36" width="1120" height="14" rx="4" fill="#334155" />
        {[180, 360, 540, 740, 920, 1100].map((cx) => (
          <g key={cx}>
            <rect x={cx - 18} y="50" width="36" height="10" rx="2" fill="#475569" />
            <ellipse cx={cx} cy="64" rx="14" ry="4" fill="#E2E8F0" opacity="0.8" />
          </g>
        ))}
      </g>

      {/* Cột kiến trúc hai bên */}
      <rect x="70" y="70" width="110" height="450" fill="#162033" stroke="#293548" strokeWidth="2" />
      <rect x="1100" y="70" width="110" height="450" fill="#162033" stroke="#293548" strokeWidth="2" />

      {/* Bục sân khấu */}
      <polygon points="140,515 1140,515 1230,635 50,635" fill="url(#stageFloor)" stroke="#334155" strokeWidth="2" />
      <rect x="50" y="635" width="1180" height="22" fill="#0F172A" />

      {/* Hàng ghế đại biểu phía trước */}
      <g opacity="0.75">
        {[120, 260, 400, 540, 740, 880, 1020, 1160].map((seatX, idx) => (
          <g key={idx}>
            <rect x={seatX - 48} y="662" width="96" height="46" rx="10" fill="#1E293B" stroke="#334155" />
            <rect x={seatX - 40} y="654" width="80" height="12" rx="6" fill="#334155" />
          </g>
        ))}
      </g>

      {/* KHUNG MÀN HÌNH TRUNG TÂM: Ảnh gốc vs Phiên bản đã ghép LED */}
      <g>
        {/* Khung thép đỡ màn hình */}
        <rect x="278" y="128" width="724" height="364" rx="10" fill="#090D16" stroke="#475569" strokeWidth="4" />

        {isOriginal ? (
          <>
            {/* Bức tường trống hiện trường chưa lắp màn LED */}
            <rect x="290" y="140" width="700" height="340" rx="4" fill="#1E293B" />
            <line x1="290" y1="253" x2="990" y2="253" stroke="#334155" strokeWidth="1.5" strokeDasharray="6 6" />
            <line x1="290" y1="366" x2="990" y2="366" stroke="#334155" strokeWidth="1.5" strokeDasharray="6 6" />
            <line x1="523" y1="140" x2="523" y2="480" stroke="#334155" strokeWidth="1.5" strokeDasharray="6 6" />
            <line x1="756" y1="140" x2="756" y2="480" stroke="#334155" strokeWidth="1.5" strokeDasharray="6 6" />

            <rect x="470" y="274" width="340" height="72" rx="12" fill="rgba(15, 23, 42, 0.85)" stroke="#475569" />
            <text x="640" y="305" textAnchor="middle" fill="#E2E8F0" fontSize="18" fontWeight="700" fontFamily="sans-serif">
              ẢNH GỐC HIỆN TRƯỜNG
            </text>
            <text x="640" y="330" textAnchor="middle" fill="#94A3B8" fontSize="13" fontFamily="sans-serif">
              Khu vực chờ lắp đặt màn hình LED (16:9)
            </text>
          </>
        ) : (
          <>
            {/* Ánh sáng hắt xuống mặt sàn từ màn LED */}
            <ellipse cx="640" cy="545" rx="340" ry="36" fill={palette.glow} />

            {/* Màn hình LED hiển thị nội dung Marketing */}
            <rect x="290" y="140" width="700" height="340" rx="4" fill={`url(#ledGrad-${theme})`} />
            <rect x="290" y="140" width="700" height="340" rx="4" fill="url(#ledGrid)" />

            {/* Đồ họa sóng ánh sáng bên trong màn LED */}
            <path
              d="M 290 410 Q 470 320 650 385 T 990 315 L 990 480 L 290 480 Z"
              fill={palette.accent}
              opacity="0.16"
            />
            <circle cx="910" cy="195" r="54" fill={palette.accent} opacity="0.14" />

            {/* Logo thương hiệu góc trên trái */}
            <rect x="322" y="168" width="178" height="32" rx="6" fill="rgba(255,255,255,0.12)" />
            <circle cx="340" cy="184" r="7" fill={palette.accent} />
            <text x="356" y="189" fill="#FFFFFF" fontSize="13" fontWeight="800" fontFamily="sans-serif" letterSpacing="0.8">
              TOÀN TRUNG LED
            </text>

            {/* Nhãn phiên bản góc trên phải */}
            <rect x="774" y="168" width="188" height="30" rx="15" fill="rgba(15,23,42,0.68)" stroke={palette.accent} strokeWidth="1" />
            <text x="868" y="187" textAnchor="middle" fill={palette.accent} fontSize="11" fontWeight="800" fontFamily="sans-serif">
              {palette.badge}
            </text>

            {/* Tiêu đề chính trên màn hình LED */}
            <text
              x="640"
              y="296"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="27"
              fontWeight="900"
              fontFamily="sans-serif"
              letterSpacing="0.6"
            >
              {version.headline}
            </text>

            {/* Dòng phụ đề */}
            <text
              x="640"
              y="336"
              textAnchor="middle"
              fill={palette.accent}
              fontSize="16"
              fontWeight="700"
              fontFamily="sans-serif"
              letterSpacing="1.2"
            >
              {version.subline}
            </text>

            {/* Thanh nhấn chân màn hình */}
            <rect x="440" y="366" width="400" height="4" rx="2" fill={palette.accent} opacity="0.85" />
            <text x="640" y="404" textAnchor="middle" fill="#CBD5E1" fontSize="13" fontFamily="sans-serif">
              Hiển thị chuẩn tỷ lệ gốc · Không cắt xén nội dung
            </text>
          </>
        )}
      </g>

      {/* Bục phát biểu bên trái sân khấu */}
      <g>
        <polygon points="215,455 268,455 260,545 223,545" fill="#334155" stroke="#475569" />
        <rect x="208" y="446" width="67" height="10" rx="3" fill="#64748B" />
      </g>

      {/* Watermark gắn nhãn dữ liệu thử nghiệm nếu đang ở Bản xem trước */}
      {/* Watermark gắn nhãn dữ liệu thử nghiệm nếu đang ở Bản xem trước */}
      {isTestPreview && (
        <g transform="translate(24, 24)">
          <rect width="246" height="30" rx="8" fill="#FBBF24" />
          <text
            x="123"
            y="15"
            textAnchor="middle"
            dominantBaseline="central"
            fill="#0F172A"
            fontSize="12"
            fontWeight="800"
            letterSpacing="0.5"
            fontFamily="system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
          >
            BẢN XEM TRƯỚC • DỮ LIỆU MẪU
          </text>
        </g>
      )}
    </svg>
  );
}

export default function App() {
  // Chế độ môi trường: Bản xem trước dữ liệu mẫu (Mục 3.1) vs Giao diện chính dự án thực tế
  const [workspaceMode, setWorkspaceMode] = useState('preview');
  const [projectsData, setProjectsData] = useState(INITIAL_PROJECTS);

  const activeProject = projectsData[workspaceMode];

  // Trạng thái lựa chọn phiên bản & chế độ hiển thị ảnh trung tâm
  const [selectedVersionId, setSelectedVersionId] = useState('ver-2');
  const [canvasViewMode, setCanvasViewMode] = useState('result'); // 'original' | 'result' | 'compare'
  const [compareSlider, setCompareSlider] = useState(50);
  const [zoomPercent, setZoomPercent] = useState(100);

  // Ghim nhận xét trực tiếp trên ảnh
  const [pinModeActive, setPinModeActive] = useState(false);
  const handleToggleResolvePin = (pinId: string) => {
    setProjectsData((prev) => ({
      ...prev,
      [workspaceMode]: {
        ...prev[workspaceMode],
        pins: prev[workspaceMode].pins.map((p) =>
          p.id === pinId ? { ...p, resolved: !p.resolved } : p
        ),
      },
    }));
  };

  const handleDeletePin = (pinId: string) => {
    setProjectsData((prev) => ({
      ...prev,
      [workspaceMode]: {
        ...prev[workspaceMode],
        pins: prev[workspaceMode].pins.filter((p) => p.id !== pinId),
      },
    }));
  };
  const [draftPinCoords, setDraftPinCoords] = useState(null);
  const [draftPinNote, setDraftPinNote] = useState('');
  const [showPinsOnImage, setShowPinsOnImage] = useState(true);

  // Trạng thái lưu dữ liệu & kết nối hệ thống (Mục 3.3)
  const [saveStatus, setSaveStatus] = useState('saved'); // 'saved' | 'saving' | 'error'
  const [lastSavedTime, setLastSavedTime] = useState('Vừa xong');
  const [connectionHealthy, setConnectionHealthy] = useState(true);

  // Dải phiên bản phía dưới: mặc định gọn, mở rộng khi cần (Mục 2.4)
  const [versionStripExpanded, setVersionStripExpanded] = useState(false);

  // Panel phải: Trợ lý & Xem trước yêu cầu thiết kế (Mục 2.3 & 3.5)
  const [promptInput, setPromptInput] = useState('');
  const [pendingProposal, setPendingProposal] = useState(null);
  const [renderProgress, setRenderProgress] = useState(null); // { stepText, percent }
  const [editingBrief, setEditingBrief] = useState(false);
  const [showTechnicalInVersionProps, setShowTechnicalInVersionProps] = useState(false);

  // Modal Cài đặt phân quyền theo vai trò & Modal Xuất file
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [userRole, setUserRole] = useState('marketing'); // 'marketing' | 'admin'
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState('PNG');
  const [exportProgress, setExportProgress] = useState(null);

  // Responsive mobile tab (Mục 3.7)
  const [mobileTab, setMobileTab] = useState('canvas'); // 'canvas' | 'assistant' | 'versions'

  // Thông báo Toast nhẹ trong ứng dụng
  const [toastMessage, setToastMessage] = useState(null);
  const canvasContainerRef = useRef(null);

  const showToast = (msg) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3600);
    return () => clearTimeout(t);
  }, [toastMessage]);

  // Đồng bộ phiên bản chọn khi chuyển qua lại giữa Bản xem trước & Dự án thực tế
  useEffect(() => {
    const list = projectsData[workspaceMode].versions;
    if (list.length > 0) {
      setSelectedVersionId(list[list.length - 1].id);
      setCanvasViewMode('result');
    } else {
      setSelectedVersionId('original');
      setCanvasViewMode('original');
    }
    setPendingProposal(null);
    setDraftPinCoords(null);
  }, [workspaceMode]);

  const currentVersion = useMemo(() => {
    if (selectedVersionId === 'original') return null;
    return activeProject.versions.find((v) => v.id === selectedVersionId) || activeProject.versions[0] || null;
  }, [activeProject.versions, selectedVersionId]);

  // Mô phỏng lưu tự động thực tế
  const triggerAutoSave = () => {
    if (!connectionHealthy) {
      setSaveStatus('error');
      return;
    }
    setSaveStatus('saving');
    setTimeout(() => {
      setSaveStatus('saved');
      const now = new Date();
      setLastSavedTime(
        `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      );
    }, 550);
  };

  // Phím tắt hỗ trợ thao tác nhanh (Mục 3.7)
  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        triggerAutoSave();
        showToast('Đã lưu trạng thái dự án.');
        return;
      }

      if (isTyping) return;

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoomPercent((z) => Math.min(200, z + 25));
      } else if (e.key === '-') {
        e.preventDefault();
        setZoomPercent((z) => Math.max(50, z - 25));
      } else if (e.key === '0') {
        e.preventDefault();
        setZoomPercent(100);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [connectionHealthy]);

  // Cập nhật dữ liệu dự án hiện tại
  const updateCurrentProject = (updater) => {
    setProjectsData((prev) => ({
      ...prev,
      [workspaceMode]: updater(prev[workspaceMode]),
    }));
    triggerAutoSave();
  };

  // Bước 1: Gửi yêu cầu cho Trợ lý -> Tạo thẻ xem trước yêu cầu rõ ràng (không hiển thị "$0" chưa xác minh)
  const handlePrepareDesignRequest = (e) => {
    if (e) e.preventDefault();
    const cleaned = promptInput.trim();
    if (!cleaned) return;

    if (!connectionHealthy) {
      showToast('Không thể kết nối Trợ lý thiết kế. Vui lòng kiểm tra trạng thái mạng hoặc bấm "Thử kết nối lại".');
      return;
    }

    const baseSource =
      canvasViewMode === 'result' && currentVersion
        ? `Chỉnh sửa tiếp từ ${currentVersion.label}`
        : 'Tạo mới từ Ảnh gốc hiện trường';

    setPendingProposal({
      rawText: cleaned,
      sourceLabel: baseSource,
      refinedInstruction: `${baseSource}: ${cleaned}. Giữ nguyên tỷ lệ khung hình gốc, cân đối ánh sáng tự nhiên và đảm bảo chữ hiển thị sắc nét.`,
    });
    setPromptInput('');
  };

  // Bước 2: Xác nhận "Tạo thiết kế" -> Chạy tiến trình thật từng bước (Mục 3.3)
  const handleExecuteCreateDesign = () => {
    if (!pendingProposal || renderProgress) return;
    if (!connectionHealthy) {
      showToast('Mất kết nối máy chủ xử lý. Vui lòng khôi phục kết nối trước khi tạo thiết kế.');
      return;
    }

    const instructionText = pendingProposal.refinedInstruction;
    const rawUserText = pendingProposal.rawText;
    const parentVer = canvasViewMode === 'result' && currentVersion ? currentVersion : null;

    setPendingProposal(null);

    const steps = [
      { percent: 25, stepText: 'Bước 1/4: Đang phân tích bố cục và tỷ lệ khung hình...' },
      { percent: 55, stepText: 'Bước 2/4: Đang ghép phối cảnh màn hình LED vào hiện trường...' },
      { percent: 85, stepText: 'Bước 3/4: Đang cân bằng ánh sáng và độ sắc nét...' },
      { percent: 100, stepText: 'Bước 4/4: Hoàn tất lưu phiên bản thiết kế mới!' },
    ];

    setRenderProgress(steps[0]);

    steps.slice(1).forEach((st, idx) => {
      setTimeout(() => {
        setRenderProgress(st);
      }, (idx + 1) * 650);
    });

    setTimeout(() => {
      const nextNum = activeProject.versions.length + 1;
      const themes = ['stage_blue', 'stage_gold', 'outdoor_cyan'];
      const chosenTheme = themes[(nextNum - 1) % themes.length];
      const newVersionId = `ver-${Date.now()}`;

      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      const newVersion = {
        id: newVersionId,
        versionNumber: nextNum,
        label: `Phiên bản thứ ${nextNum}`,
        sourceLabel: parentVer ? `Chỉnh sửa từ ${parentVer.label}` : 'Tạo từ Ảnh gốc',
        parentVersionNumber: parentVer ? parentVer.versionNumber : null,
        createdAt: `${timeStr} · Vừa tạo`,
        summary: rawUserText,
        approved: false,
        visualTheme: chosenTheme,
        headline: rawUserText.length > 42 ? rawUserText.slice(0, 42).toUpperCase() : rawUserText.toUpperCase(),
        subline: activeProject.brief.keyMessage,
        technicalMeta: {
          internalCode: `R${nextNum}-MKT-0${nextNum}`,
          modelRegistry: 'tt-vision-composite-v2.4',
          seed: String(Math.floor(10000000 + Math.random() * 89999999)),
          tokenUsage: '1,410 tokens',
        },
      };

      updateCurrentProject((proj) => ({
        ...proj,
        versions: [...proj.versions, newVersion],
        messages: [
          ...proj.messages,
          {
            id: `msg-u-${Date.now()}`,
            role: 'user',
            text: rawUserText,
            time: timeStr,
          },
          {
            id: `msg-a-${Date.now() + 1}`,
            role: 'assistant',
            text: `Đã hoàn thành ${newVersion.label}. Bạn có thể so sánh với Ảnh gốc hoặc bấm "Duyệt bản này" nếu đã đạt yêu cầu.`,
            versionNumber: nextNum,
            time: timeStr,
          },
        ],
      }));

      setSelectedVersionId(newVersionId);
      setCanvasViewMode('result');
      setRenderProgress(null);
      showToast(`Đã tạo thành công ${newVersion.label}.`);
    }, 2650);
  };

  // Thao tác "Duyệt bản này"
  const handleApproveVersion = (versionToApprove) => {
    if (!versionToApprove) return;
    updateCurrentProject((proj) => ({
      ...proj,
      versions: proj.versions.map((v) =>
        v.id === versionToApprove.id ? { ...v, approved: !v.approved } : v
      ),
    }));
    showToast(
      versionToApprove.approved
        ? `Đã bỏ trạng thái duyệt của ${versionToApprove.label}.`
        : `Đã duyệt ${versionToApprove.label} làm phương án chính thức.`
    );
  };

  // Thao tác "Dùng làm ảnh chỉnh sửa"
  const handleUseVersionForEditing = (ver) => {
    setSelectedVersionId(ver.id);
    setCanvasViewMode('result');
    showToast(`Đang chọn ${ver.label} làm ảnh nền để chỉnh sửa tiếp.`);
  };

  // Ghim nhận xét lên vùng ảnh trung tâm
  const handleCanvasImageClick = (e) => {
    if (!pinModeActive || !canvasContainerRef.current) return;
    const rect = canvasContainerRef.current.getBoundingClientRect();
    const xPct = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const yPct = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    setDraftPinCoords({ x: Math.max(4, Math.min(96, xPct)), y: Math.max(6, Math.min(94, yPct)) });
    setDraftPinNote('');
  };

  const handleSaveNewPin = (e) => {
    e.preventDefault();
    if (!draftPinCoords || !draftPinNote.trim()) return;
    const newPin = {
      id: `pin-${Date.now()}`,
      x: draftPinCoords.x,
      y: draftPinCoords.y,
      author: 'Bạn (Marketing)',
      note: draftPinNote.trim(),
      resolved: false,
      targetVersion: currentVersion?.versionNumber || 0,
    };
    updateCurrentProject((proj) => ({
      ...proj,
      pins: [...proj.pins, newPin],
    }));
    setDraftPinCoords(null);
    setDraftPinNote('');
    setPinModeActive(false);
    showToast('Đã ghim nhận xét lên vị trí đã chọn.');
  };

  // Xuất file kèm tiến trình thật (Mục 3.3)
  const handleStartExport = () => {
    if (exportProgress !== null) return;
    setExportProgress(15);
    const timer1 = setTimeout(() => setExportProgress(60), 400);
    const timer2 = setTimeout(() => setExportProgress(100), 900);
    const timer3 = setTimeout(() => {
      setExportProgress(null);
      setExportModalOpen(false);
      const targetName =
        canvasViewMode === 'original' || !currentVersion
          ? 'Anh_Goc'
          : `Phien_Ban_${currentVersion.versionNumber}`;
      showToast(`Đã xuất file ${targetName}.${exportFormat.toLowerCase()} chuẩn tỷ lệ gốc thành công!`);
    }, 1350);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  };

  const approvedCount = activeProject.versions.filter((v) => v.approved).length;
  const canApproveCurrent = canvasViewMode === 'result' && Boolean(currentVersion);

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900 font-sans antialiased">
      {/* Banner cảnh báo lỗi kết nối quan trọng dễ thấy + hướng xử lý (Mục 3.3) */}
      {!connectionHealthy && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-sm"
        >
          <div className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              Mất kết nối tới dịch vụ xử lý hình ảnh. Các thay đổi mới chưa thể đồng bộ và tính năng tạo thiết kế tạm khóa.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setConnectionHealthy(true);
              setSaveStatus('saved');
              showToast('Đã khôi phục kết nối hệ thống.');
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1 text-xs font-extrabold text-red-700 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Thử kết nối lại</span>
          </button>
        </div>
      )}

      {/* =====================================================================
          1. THANH ĐIỀU KHIỂN PHÍA TRÊN (Mục 2.1)
         ===================================================================== */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-3 py-2.5 shadow-2xs lg:px-5">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
          {/* Trái: Nhận diện Module + Chuyển đổi Bản xem trước dữ liệu mẫu / Dự án thực tế + Tên dự án */}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-950 text-white font-black text-xs shadow-xs">
                M05
              </div>
              <div className="hidden sm:block">
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                  Không gian thiết kế Marketing
                </div>
                <h1 className="max-w-[320px] lg:max-w-[430px] truncate text-sm font-extrabold text-slate-900" title={activeProject.name}>
                  {activeProject.name}
                </h1>
              </div>
            </div>

            {/* Bộ chuyển đổi Mục 3.1: Bản xem trước dữ liệu test gắn nhãn vs Giao diện chính */}
            <div
              role="group"
              aria-label="Chế độ dữ liệu hiển thị"
              className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs font-bold"
            >
              <button
                type="button"
                onClick={() => setWorkspaceMode('preview')}
                className={`rounded-lg px-2.5 py-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                  workspaceMode === 'preview'
                    ? 'bg-amber-500 text-slate-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bản xem trước (Dữ liệu mẫu)
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceMode('production')}
                className={`rounded-lg px-2.5 py-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                  workspaceMode === 'production'
                    ? 'bg-white text-indigo-950 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Giao diện chính (Dự án thực)
              </button>
            </div>

            {/* Trạng thái lưu dữ liệu rõ ràng (Mục 2.1 & 3.3) */}
            <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11.5px] font-semibold">
              {saveStatus === 'saving' ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                  <span className="text-indigo-700">Đang lưu thay đổi...</span>
                </>
              ) : saveStatus === 'error' || !connectionHealthy ? (
                <button
                  type="button"
                  onClick={triggerAutoSave}
                  className="inline-flex items-center gap-1 text-red-600 hover:underline"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Chưa lưu được · Bấm thử lại</span>
                </button>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-slate-700">Đã lưu ({lastSavedTime})</span>
                </>
              )}
            </div>
          </div>

          {/* Phải: 3 Hành động chính thống nhất thuật ngữ (Tạo thiết kế, Xuất file, Duyệt bản này) + Cài đặt kỹ thuật */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Nút Tạo thiết kế */}
            <button
              type="button"
              disabled={!connectionHealthy || Boolean(renderProgress)}
              onClick={() => {
                setMobileTab('assistant');
                const inputEl = document.getElementById('marketing-prompt-input');
                if (inputEl) inputEl.focus();
                if (!promptInput.trim()) {
                  setPromptInput(
                    'Tạo phương án phối cảnh màn hình LED nổi bật hơn, giữ nguyên bố cục kiến trúc hiện trường'
                  );
                }
              }}
              title={
                !connectionHealthy
                  ? 'Chưa khả dụng: Hệ thống đang mất kết nối mạng.'
                  : 'Bắt đầu nhập mô tả để tạo phiên bản thiết kế mới'
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Tạo thiết kế</span>
            </button>

            {/* Nút Xuất file */}
            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              title="Tải xuống ảnh đang chọn với độ phân giải chuẩn"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-extrabold text-slate-800 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1"
            >
              <Download className="h-3.5 w-3.5 text-slate-600" />
              <span>Xuất file</span>
            </button>

            {/* Nút Duyệt bản này (kèm lý do rõ ràng nếu đang chọn Ảnh gốc - Mục 3.5) */}
            <button
              type="button"
              disabled={!canApproveCurrent}
              onClick={() => handleApproveVersion(currentVersion)}
              title={
                !canApproveCurrent
                  ? 'Chưa khả dụng: Bạn đang xem Ảnh gốc. Hãy chọn một Phiên bản đã tạo để duyệt.'
                  : currentVersion?.approved
                  ? 'Bấm để bỏ trạng thái duyệt của phiên bản này'
                  : 'Xác nhận phiên bản đang chọn đạt yêu cầu Marketing'
              }
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold shadow-2xs transition disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 ${
                currentVersion?.approved && canApproveCurrent
                  ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              <Check className="h-3.5 w-3.5" />
              <span>
                {currentVersion?.approved && canApproveCurrent ? 'Đã duyệt bản này' : 'Duyệt bản này'}
              </span>
            </button>

            {/* Nút Cài đặt & Thông số kỹ thuật theo vai trò (Mục 3.2) */}
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              title="Cài đặt vai trò & thông số kỹ thuật hệ thống"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              <Settings className="h-3.5 w-3.5 text-slate-600" />
              <span className="hidden md:inline">Cài đặt</span>
            </button>
          </div>
        </div>

        {/* Thanh chuyển tab dành riêng cho màn hình nhỏ Mobile/Tablet (Mục 3.7) */}
        <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 lg:hidden">
          {[
            { id: 'canvas', label: 'Khu vực ảnh' },
            { id: 'assistant', label: 'Trợ lý & Yêu cầu' },
            { id: 'versions', label: `Phiên bản (${activeProject.versions.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileTab(tab.id)}
              className={`rounded-lg py-1.5 text-xs font-extrabold transition ${
                mobileTab === tab.id
                  ? 'bg-white text-indigo-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* =====================================================================
          THÂN TRANG CHÍNH: VÙNG TRUNG TÂM + DẢI PHIÊN BẢN (TRÁI) & PANEL PHẢI
         ===================================================================== */}
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-3 p-3 lg:flex-row lg:items-start lg:p-4">
        {/* CỘT TRÁI (70% Desktop): Khu vực làm việc trung tâm + Dải phiên bản phía dưới */}
        <div
          className={`flex min-w-0 flex-1 flex-col gap-3 ${
            mobileTab === 'assistant' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* -----------------------------------------------------------------
              2. KHU VỰC LÀM VIỆC TRUNG TÂM (Mục 2.2 & 3.6)
             ----------------------------------------------------------------- */}
          <section
            aria-label="Khu vực hiển thị và so sánh hình ảnh"
            className={`flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs ${
              mobileTab === 'versions' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            {/* Thanh công cụ ảnh: Chuyển Ảnh gốc / Kết quả / So sánh + Zoom + Vừa khung + Ghim nhận xét */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-3.5 py-2">
              {/* Chế độ xem ảnh */}
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setCanvasViewMode('original')}
                  className={`rounded-lg px-2.5 py-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                    canvasViewMode === 'original'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Ảnh gốc
                </button>
                <button
                  type="button"
                  disabled={activeProject.versions.length === 0}
                  onClick={() => {
                    if (!currentVersion && activeProject.versions.length > 0) {
                      setSelectedVersionId(activeProject.versions[activeProject.versions.length - 1].id);
                    }
                    setCanvasViewMode('result');
                  }}
                  title={
                    activeProject.versions.length === 0
                      ? 'Chưa khả dụng: Chưa có phiên bản thiết kế nào được tạo.'
                      : 'Xem kết quả phiên bản đang chọn'
                  }
                  className={`rounded-lg px-2.5 py-1 transition disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                    canvasViewMode === 'result'
                      ? 'bg-indigo-700 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {currentVersion ? currentVersion.label : 'Kết quả'}
                </button>
                <button
                  type="button"
                  disabled={activeProject.versions.length === 0}
                  onClick={() => {
                    if (!currentVersion && activeProject.versions.length > 0) {
                      setSelectedVersionId(activeProject.versions[activeProject.versions.length - 1].id);
                    }
                    setCanvasViewMode('compare');
                  }}
                  title={
                    activeProject.versions.length === 0
                      ? 'Chưa khả dụng: Cần có ít nhất 1 phiên bản để so sánh với Ảnh gốc.'
                      : 'Kéo thanh trượt để so sánh trực tiếp Ảnh gốc và Kết quả'
                  }
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                    canvasViewMode === 'compare'
                      ? 'bg-indigo-700 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <SplitSquareHorizontal className="h-3.5 w-3.5" />
                  <span>So sánh gốc / kết quả</span>
                </button>
              </div>

              {/* Cụm điều khiển Thu phóng & Vừa khung + Ghim nhận xét */}
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-1 py-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setZoomPercent((z) => Math.max(50, z - 25))}
                    disabled={zoomPercent <= 50}
                    title="Thu nhỏ (-)"
                    aria-label="Thu nhỏ ảnh"
                    className="rounded-lg p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[46px] text-center text-[11.5px] font-extrabold text-slate-800">
                    {zoomPercent}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoomPercent((z) => Math.min(200, z + 25))}
                    disabled={zoomPercent >= 200}
                    title="Phóng to (+)"
                    aria-label="Phóng to ảnh"
                    className="rounded-lg p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomPercent(100)}
                    title="Đưa về kích thước vừa khung (Phím 0)"
                    className="ml-0.5 rounded-lg border-l border-slate-200 px-2 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                  >
                    Vừa khung
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setPinModeActive((prev) => !prev);
                    setDraftPinCoords(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                    pinModeActive
                      ? 'border-amber-400 bg-amber-100 text-amber-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <MessageSquarePlus className="h-3.5 w-3.5 text-amber-600" />
                  <span>{pinModeActive ? 'Bấm lên ảnh để ghim...' : 'Ghim nhận xét'}</span>
                </button>
              </div>
            </div>

            {/* Chỉ báo ngữ cảnh rõ ràng: Người dùng luôn biết đang xem/sửa ảnh nào (Tiêu chí nghiệm thu #2) */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-white px-3.5 py-1.5 text-xs">
              <div className="flex items-center gap-2">
                <span className="inline-block h-2 w-2 rounded-full bg-indigo-600" />
                <span className="font-bold text-slate-800">
                  {canvasViewMode === 'original'
                    ? 'Đang xem: Ảnh gốc hiện trường'
                    : canvasViewMode === 'compare'
                    ? `Đang so sánh: Ảnh gốc ↔ ${currentVersion?.label || ''}`
                    : `Đang chỉnh sửa: ${currentVersion?.label || 'Ảnh gốc'}`}
                </span>
                {currentVersion?.approved && canvasViewMode !== 'original' && (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-800">
                    ✓ Đã duyệt
                  </span>
                )}
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                Tỷ lệ gốc 16:9 · {zoomPercent > 100 ? 'Đang phóng to (cuộn để xem toàn bộ)' : 'Hiển thị vừa khung'}
              </div>
            </div>

            {/* Vùng hiển thị ảnh chính (Giữ nguyên tỷ lệ 16:9, không bao giờ kéo giãn méo ảnh - Mục 3.6) */}
            <div className="relative flex min-h-[300px] sm:min-h-[420px] max-h-[560px] w-full items-center justify-center overflow-auto bg-slate-900 p-3 sm:p-5">
              <div
                ref={canvasContainerRef}
                onClick={handleCanvasImageClick}
                style={{
                  width: `${zoomPercent}%`,
                  maxWidth: zoomPercent === 100 ? '920px' : 'none',
                }}
                className={`relative aspect-video shrink-0 overflow-hidden rounded-xl border border-slate-700 bg-slate-950 shadow-2xl transition-all duration-150 ${
                  pinModeActive ? 'cursor-crosshair ring-2 ring-amber-400' : ''
                }`}
              >
                {canvasViewMode === 'compare' && currentVersion ? (
                  <div className="relative h-full w-full">
                    {/* Lớp nền: Phiên bản kết quả */}
                    <SceneArtwork
                      mode="result"
                      version={currentVersion}
                      isTestPreview={activeProject.isTestPreview}
                    />

                    {/* Lớp phủ cắt theo thanh trượt: Ảnh gốc */}
                    <div
                      style={{ clipPath: `inset(0 ${100 - compareSlider}% 0 0)` }}
                      className="absolute inset-0"
                    >
                      <SceneArtwork
                        mode="original"
                        version={null}
                        isTestPreview={activeProject.isTestPreview}
                      />
                    </div>

                    {/* Đường chia & tay nắm kéo so sánh */}
                    <div
                      style={{ left: `${compareSlider}%` }}
                      className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_10px_rgba(0,0,0,0.8)]"
                    >
                      <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-indigo-600 bg-white px-2 py-1 text-[10px] font-black text-indigo-950 shadow-md">
                        ↔
                      </div>
                    </div>

                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={compareSlider}
                      onChange={(e) => setCompareSlider(Number(e.target.value))}
                      aria-label="Thanh trượt so sánh Ảnh gốc và Kết quả"
                      className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                    />

                    <span className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-slate-950/80 px-2.5 py-1 text-[11px] font-bold text-white">
                      Ảnh gốc
                    </span>
                    <span className="pointer-events-none absolute bottom-3 right-3 rounded-lg bg-indigo-900/90 px-2.5 py-1 text-[11px] font-bold text-white">
                      {currentVersion.label}
                    </span>
                  </div>
                ) : (
                  <SceneArtwork
                    mode={canvasViewMode}
                    version={currentVersion}
                    isTestPreview={activeProject.isTestPreview}
                  />
                )}

                {/* Các điểm ghim nhận xét trên ảnh */}
                {showPinsOnImage &&
                  activeProject.pins.map((pin, idx) => (
                    <div
                      key={pin.id}
                      style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                      className="group absolute -translate-x-1/2 -translate-y-1/2 z-10"
                    >
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-[11px] font-black shadow-md ${
                          pin.resolved
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-500 text-slate-950'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="pointer-events-none absolute bottom-full left-1/2 mb-1.5 hidden w-52 -translate-x-1/2 rounded-xl border border-slate-200 bg-white p-2 text-[11px] text-slate-800 shadow-lg group-hover:block">
                        <div className="font-bold text-indigo-900">{pin.author}</div>
                        <div className="mt-0.5 leading-snug">{pin.note}</div>
                      </div>
                    </div>
                  ))}

                {/* Form nhập nhanh khi vừa chấm ghim mới lên ảnh */}
                {draftPinCoords && (
                  <form
                    onSubmit={handleSaveNewPin}
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      left: `${Math.min(68, Math.max(8, draftPinCoords.x))}%`,
                      top: `${Math.min(72, Math.max(12, draftPinCoords.y))}%`,
                    }}
                    className="absolute z-20 w-64 rounded-xl border border-amber-300 bg-white p-2.5 shadow-xl"
                  >
                    <div className="mb-1 text-[11px] font-extrabold text-slate-900">
                      Thêm nhận xét tại vị trí này
                    </div>
                    <input
                      type="text"
                      autoFocus
                      value={draftPinNote}
                      onChange={(e) => setDraftPinNote(e.target.value)}
                      placeholder="Ví dụ: Tăng độ sáng logo góc phải..."
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                    />
                    <div className="mt-2 flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDraftPinCoords(null)}
                        className="rounded-lg px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        className="rounded-lg bg-indigo-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-800"
                      >
                        Lưu ghim
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>

            {/* Khu vực nhận xét dưới ảnh (Mục 2.2) */}
            <div className="border-t border-slate-200 bg-slate-50/60 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                  <Pin className="h-3.5 w-3.5 text-amber-600" />
                  <span>Nhận xét đánh giá ({activeProject.pins.length})</span>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px] font-semibold text-slate-600">
                  <input
                    type="checkbox"
                    checked={showPinsOnImage}
                    onChange={(e) => setShowPinsOnImage(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Hiện điểm ghim trên ảnh</span>
                </label>
              </div>

              {activeProject.pins.length > 0 ? (
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {activeProject.pins.map((pin, index) => (
                    <div
                      key={pin.id}
                      className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                        pin.resolved
                          ? 'border-emerald-200 bg-emerald-50/50 text-slate-600'
                          : 'border-amber-200 bg-white text-slate-800'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-black ${
                            pin.resolved
                              ? 'bg-emerald-600 text-white'
                              : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <div>
                          <div className="font-bold text-slate-900">{pin.author}</div>
                          <p className="mt-0.5 leading-snug">{pin.note}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleResolvePin(pin.id)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {pin.resolved ? 'Mở lại' : 'Xong'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePin(pin.id)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-100"
                          title="Xóa nhận xét này"
                        >
                          Xóa
                        </button>
                      </div>

                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-xs text-slate-500">
                  Chưa có nhận xét nào. Bấm "Ghim nhận xét" ở thanh công cụ phía trên để đánh dấu điểm cần chỉnh sửa trực tiếp trên ảnh.
                </p>
              )}
            </div>
          </section>

          {/* -----------------------------------------------------------------
              4. KHU VỰC QUẢN LÝ PHIÊN BẢN PHÍA DƯỚI (Gọn mặc định, mở rộng khi cần - Mục 2.4)
             ----------------------------------------------------------------- */}
          <section
            aria-label="Dải quản lý các phiên bản thiết kế"
            className={`rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs ${
              mobileTab === 'versions' ? 'block' : 'block'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-indigo-700" />
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
                  Dải phiên bản ({activeProject.versions.length} phiên bản · {approvedCount} đã duyệt)
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setVersionStripExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11.5px] font-bold text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <span>{versionStripExpanded ? 'Thu gọn dải phiên bản' : 'Mở rộng chi tiết'}</span>
                {versionStripExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {/* Danh sách thẻ: Ảnh gốc + Các phiên bản */}
            <div className="mt-2.5 flex gap-2.5 overflow-x-auto pb-1">
              {/* Thẻ Ảnh gốc */}
              <div
                onClick={() => {
                  setSelectedVersionId('original');
                  setCanvasViewMode('original');
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedVersionId('original');
                    setCanvasViewMode('original');
                  }
                }}
                className={`group flex shrink-0 cursor-pointer flex-col justify-between rounded-xl border p-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                  versionStripExpanded ? 'w-56' : 'w-44'
                } ${
                  canvasViewMode === 'original'
                    ? 'border-slate-900 bg-slate-900/5 ring-2 ring-slate-900/15'
                    : 'border-slate-200 bg-slate-50/70 hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-900">
                    <SceneArtwork
                      mode="original"
                      version={null}
                      isTestPreview={activeProject.isTestPreview}
                    />
                    {canvasViewMode === 'original' && (
                      <span className="absolute left-1.5 top-1.5 rounded bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                        Đang chọn
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-900">Ảnh gốc</span>
                    <span className="text-[10.5px] font-semibold text-slate-500">Hiện trường</span>
                  </div>
                  {versionStripExpanded && (
                    <p className="mt-1 text-[11px] text-slate-600">
                      Ảnh hiện trường ban đầu làm chuẩn đối chiếu tỷ lệ và ánh sáng.
                    </p>
                  )}
                </div>
              </div>

              {/* Các thẻ Phiên bản đã tạo */}
              {activeProject.versions.map((ver) => {
                const isSelected = canvasViewMode !== 'original' && currentVersion?.id === ver.id;
                return (
                  <div
                    key={ver.id}
                    onClick={() => handleUseVersionForEditing(ver)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleUseVersionForEditing(ver);
                      }
                    }}
                    className={`flex shrink-0 cursor-pointer flex-col justify-between rounded-xl border p-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                      versionStripExpanded ? 'w-64' : 'w-48'
                    } ${
                      isSelected
                        ? 'border-indigo-600 bg-indigo-50/40 ring-2 ring-indigo-600/20'
                        : 'border-slate-200 bg-white hover:border-indigo-300'
                    }`}
                  >
                    <div>
                      <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-900">
                        <SceneArtwork
                          mode="result"
                          version={ver}
                          isTestPreview={activeProject.isTestPreview}
                        />
                        {isSelected && (
                          <span className="absolute left-1.5 top-1.5 rounded bg-indigo-700 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                            Đang chọn
                          </span>
                        )}
                        {ver.approved && (
                          <span className="absolute right-1.5 top-1.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                            ✓ Đã duyệt
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-1">
                        <span className="text-xs font-extrabold text-slate-900">{ver.label}</span>
                        <span className="text-[10.5px] font-medium text-slate-500">
                          {ver.createdAt}
                        </span>
                      </div>

                      {versionStripExpanded && (
                        <>
                          <div className="mt-0.5 text-[10.5px] font-semibold text-indigo-700">
                            {ver.sourceLabel}
                          </div>
                          <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-600">
                            {ver.summary}
                          </p>
                        </>
                      )}
                    </div>

                    {/* Nút thao tác nhanh thống nhất thuật ngữ (Mục 3.4) */}
                    {versionStripExpanded && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="mt-2 flex items-center gap-1.5 border-t border-slate-100 pt-2"
                      >
                        <button
                          type="button"
                          onClick={() => handleUseVersionForEditing(ver)}
                          className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10.5px] font-bold text-slate-800 hover:bg-indigo-50 hover:text-indigo-800"
                        >
                          Dùng làm ảnh chỉnh sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproveVersion(ver)}
                          className={`rounded-lg px-2 py-1 text-[10.5px] font-bold ${
                            ver.approved
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {ver.approved ? 'Đã duyệt' : 'Duyệt bản này'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* =====================================================================
            3. PANEL CHỨC NĂNG BÊN PHẢI (1 THANH CUỘN THỐNG NHẤT, KHÔNG LỒNG CUỘN)
            Chia rõ 3 nhóm nội dung theo Mục 2.3:
            a. Yêu cầu thiết kế
            b. Trợ lý
            c. Thuộc tính phiên bản
           ===================================================================== */}
        <aside
          aria-label="Panel Yêu cầu thiết kế, Trợ lý và Thuộc tính phiên bản"
          className={`w-full shrink-0 flex-col rounded-2xl border border-slate-200 bg-white shadow-2xs lg:sticky lg:top-[68px] lg:max-h-[calc(100vh-84px)] lg:w-[390px] xl:w-[420px] lg:overflow-y-auto ${
            mobileTab === 'assistant' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* NHÓM A: YÊU CẦU THIẾT KẾ (Mục 2.3.a) */}
          <div className="border-b border-slate-200 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <FileText className="h-4 w-4 text-indigo-700" />
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  1. Yêu cầu thiết kế
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingBrief((prev) => !prev)}
                className="text-[11px] font-bold text-indigo-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
              >
                {editingBrief ? 'Xong' : 'Chỉnh sửa'}
              </button>
            </div>

            {editingBrief ? (
              <div className="mt-2 space-y-2 text-xs">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700">Mục tiêu chiến dịch</label>
                  <textarea
                    rows={2}
                    value={activeProject.brief.objective}
                    onChange={(e) =>
                      updateCurrentProject((p) => ({
                        ...p,
                        brief: { ...p.brief, objective: e.target.value },
                      }))
                    }
                    className="mt-0.5 w-full rounded-lg border border-slate-300 p-2 text-xs focus:border-indigo-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700">Thông điệp hiển thị</label>
                  <input
                    type="text"
                    value={activeProject.brief.keyMessage}
                    onChange={(e) =>
                      updateCurrentProject((p) => ({
                        ...p,
                        brief: { ...p.brief, keyMessage: e.target.value },
                      }))
                    }
                    className="mt-0.5 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-indigo-600 focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <div className="mt-2 space-y-1.5 rounded-xl bg-slate-50 p-2.5 text-xs">
                <p className="leading-relaxed text-slate-700">{activeProject.brief.objective}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                  <span className="rounded-md bg-white px-2 py-0.5 font-bold text-slate-700 border border-slate-200">
                    {activeProject.brief.dimensions}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* NHÓM B: TRỢ LÝ THIẾT KẾ (Mục 2.3.b) */}
          <div className="border-b border-slate-200 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-indigo-700" />
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  2. Trợ lý thiết kế
                </h2>
              </div>
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10.5px] font-bold text-indigo-800">
                {canvasViewMode === 'result' && currentVersion
                  ? `Đang bám theo ${currentVersion.label}`
                  : 'Đang bám theo Ảnh gốc'}
              </span>
            </div>

            {/* Lịch sử trao đổi ngôn ngữ tự nhiên, không thuật ngữ R1/S0 */}
            <div className="space-y-2.5">
              {activeProject.messages.map((msg) =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-tr-xs border border-indigo-200 bg-indigo-50/90 px-3 py-2 text-xs leading-relaxed text-slate-900">
                      <div>{msg.text}</div>
                      <div className="mt-1 text-right text-[10px] font-medium text-slate-400">
                        {msg.time}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    key={msg.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs leading-relaxed text-slate-800"
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold text-indigo-900">
                      <span>Trợ lý Marketing</span>
                      <span className="text-[10px] font-normal text-slate-400">{msg.time}</span>
                    </div>
                    <p className="mt-1">{msg.text}</p>
                    {msg.versionNumber && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = activeProject.versions.find(
                            (v) => v.versionNumber === msg.versionNumber
                          );
                          if (target) handleUseVersionForEditing(target);
                        }}
                        className="mt-2 inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50"
                      >
                        <Eye className="h-3 w-3" />
                        <span>Dùng làm ảnh chỉnh sửa (Phiên bản thứ {msg.versionNumber})</span>
                      </button>
                    )}
                  </div>
                )
              )}
            </div>

            {/* Thẻ Xem trước yêu cầu trước khi tạo thiết kế (Minh bạch, không dùng "$0" chưa xác minh - Mục 3.5) */}
            {pendingProposal && (
              <div className="rounded-2xl border-2 border-indigo-400 bg-indigo-50/40 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-indigo-950">
                    Xem trước yêu cầu thiết kế
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-indigo-700 border border-indigo-200">
                    {pendingProposal.sourceLabel}
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={pendingProposal.refinedInstruction}
                  onChange={(e) =>
                    setPendingProposal((prev) => ({
                      ...prev,
                      refinedInstruction: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-indigo-200 bg-white p-2 text-xs leading-relaxed text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingProposal(null)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteCreateDesign}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Tạo thiết kế</span>
                  </button>
                </div>
              </div>
            )}

            {/* Thanh tiến trình tạo thiết kế thực tế từng bước (Mục 3.3) */}
            {renderProgress && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 space-y-2"
              >
                <div className="flex items-center justify-between text-xs font-extrabold text-emerald-950">
                  <span className="flex items-center gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                    <span>{renderProgress.stepText}</span>
                  </span>
                  <span>{renderProgress.percent}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-200">
                  <div
                    style={{ width: `${renderProgress.percent}%` }}
                    className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                  />
                </div>
              </div>
            )}

            {/* Gợi ý nhanh cho Marketing */}
            <div className="flex flex-wrap gap-1.5">
              {[
                'Tăng độ sáng màn LED thêm 15%',
                'Đổi nền màn LED sang xanh hiện đại',
                'Làm nổi bật chữ tiêu đề chính',
              ].map((quickText) => (
                <button
                  key={quickText}
                  type="button"
                  onClick={() => setPromptInput(quickText)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-900"
                >
                  + {quickText}
                </button>
              ))}
            </div>

            {/* Ô nhập yêu cầu thiết kế */}
            <form
              onSubmit={handlePrepareDesignRequest}
              className="rounded-2xl border border-slate-300 bg-slate-50/70 p-2 focus-within:border-indigo-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-600/15"
            >
              <label htmlFor="marketing-prompt-input" className="sr-only">
                Nhập yêu cầu chỉnh sửa hoặc tạo thiết kế mới
              </label>
              <textarea
                id="marketing-prompt-input"
                rows={2}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handlePrepareDesignRequest();
                  }
                }}
                placeholder="Mô tả điều bạn muốn chỉnh sửa trên ảnh (ví dụ: Đổi nội dung màn LED sang banner khuyến mãi)..."
                className="w-full resize-none bg-transparent px-1.5 py-1 text-xs text-slate-900 placeholder-slate-500 focus:outline-none"
              />
              <div className="mt-1 flex items-center justify-between border-t border-slate-200/80 pt-1.5">
                <span className="text-[10.5px] font-medium text-slate-500">
                  Nhấn Enter để xem trước yêu cầu
                </span>
                <button
                  type="submit"
                  disabled={!promptInput.trim() || !connectionHealthy || Boolean(renderProgress)}
                  title={
                    !connectionHealthy
                      ? 'Chưa khả dụng: Hệ thống đang mất kết nối.'
                      : !promptInput.trim()
                      ? 'Nhập mô tả yêu cầu trước khi gửi'
                      : 'Xem trước nội dung yêu cầu trước khi tạo thiết kế'
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-indigo-700 px-3 py-1.5 text-xs font-extrabold text-white transition hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span>Xem trước yêu cầu</span>
                  <Send className="h-3 w-3" />
                </button>
              </div>
            </form>
          </div>

          {/* NHÓM C: THUỘC TÍNH PHIÊN BẢN (Mục 2.3.c & Mục 3.4 cho phép xem mã kỹ thuật khi cần) */}
          <div className="p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Info className="h-4 w-4 text-indigo-700" />
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
                  3. Thuộc tính phiên bản
                </h2>
              </div>
              {currentVersion && canvasViewMode !== 'original' && (
                <button
                  type="button"
                  onClick={() => setShowTechnicalInVersionProps((prev) => !prev)}
                  className="text-[11px] font-bold text-slate-500 hover:text-indigo-700"
                >
                  {showTechnicalInVersionProps ? 'Ẩn mã kỹ thuật' : 'Xem mã kỹ thuật'}
                </button>
              )}
            </div>

            {canvasViewMode === 'original' || !currentVersion ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                <div className="font-extrabold text-slate-900">Ảnh gốc hiện trường</div>
                <div className="text-slate-600">Định dạng chuẩn 16:9 · Dùng làm mốc đối chiếu</div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Tên phiên bản:</span>
                  <span className="font-extrabold text-slate-900">{currentVersion.label}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Nguồn khởi tạo:</span>
                  <span className="font-bold text-indigo-800">{currentVersion.sourceLabel}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Thời gian tạo:</span>
                  <span className="font-semibold text-slate-800">{currentVersion.createdAt}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Trạng thái duyệt:</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                      currentVersion.approved
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {currentVersion.approved ? 'Đã duyệt sử dụng' : 'Chờ duyệt'}
                  </span>
                </div>

                {/* Chỉ hiện mã nội bộ R1/S0, Seed, Model khi người dùng chủ động bấm "Xem mã kỹ thuật" */}
                {showTechnicalInVersionProps && (
                  <div className="mt-2 rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] font-mono text-slate-600 space-y-1">
                    <div>Mã tham chiếu nội bộ: {currentVersion.technicalMeta.internalCode}</div>
                    <div>Model xử lý: {currentVersion.technicalMeta.modelRegistry}</div>
                    <div>Seed tái lập: {currentVersion.technicalMeta.seed}</div>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </main>

      {/* =====================================================================
          MODAL CÀI ĐẶT & PHÂN QUYỀN THÔNG TIN KỸ THUẬT THEO VAI TRÒ (Mục 3.2)
         ===================================================================== */}
      {settingsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="h-5 w-5 text-indigo-700" />
                <h2 id="settings-modal-title" className="text-base font-extrabold text-slate-900">
                  Cài đặt hệ thống & Phân quyền hiển thị
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                aria-label="Đóng cửa sổ cài đặt"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Chọn vai trò người dùng */}
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-slate-800">Vai trò làm việc hiện tại:</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setUserRole('marketing')}
                  className={`rounded-xl border p-3 text-left transition ${
                    userRole === 'marketing'
                      ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/20'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-extrabold text-slate-900">Nhân viên Marketing</div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    Ẩn Registry, API Key, Token để tập trung thiết kế & duyệt ảnh.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setUserRole('admin')}
                  className={`rounded-xl border p-3 text-left transition ${
                    userRole === 'admin'
                      ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-600/20'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-extrabold text-slate-900">Quản trị / Kỹ thuật</div>
                  <div className="mt-0.5 text-[11px] text-slate-600">
                    Hiển thị cấu hình Registry, khóa kết nối và kiểm thử hệ thống.
                  </div>
                </button>
              </div>
            </div>

            {/* Nội dung kỹ thuật chỉ mở khi chọn vai trò Quản trị / Kỹ thuật */}
            {userRole === 'admin' ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-2.5">
                <div className="font-extrabold text-slate-900">
                  Thông số kỹ thuật hệ thống (Chỉ dành cho Quản trị / Kỹ thuật)
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-white p-2">
                    <div className="text-[10.5px] font-bold text-slate-500">Model Registry</div>
                    <div className="mt-0.5 font-mono text-[11.5px] font-semibold text-slate-900">
                      tt-vision-composite-v2.4
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2">
                    <div className="text-[10.5px] font-bold text-slate-500">Khóa kết nối (API Key)</div>
                    <div className="mt-0.5 font-mono text-[11.5px] font-semibold text-emerald-700">
                      AIzaSy••••••••••••••9xQ (Đã xác thực)
                    </div>
                  </div>
                </div>

                {/* Công cụ mô phỏng lỗi kết nối để nghiệm thu Mục 3.3 */}
                <div className="flex items-center justify-between border-t border-slate-200 pt-2.5">
                  <div>
                    <div className="font-bold text-slate-800">Kiểm thử cảnh báo mất kết nối</div>
                    <div className="text-[11px] text-slate-500">
                      Mô phỏng tình huống rớt mạng để kiểm tra hướng dẫn xử lý
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConnectionHealthy((prev) => !prev)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                      connectionHealthy
                        ? 'bg-red-100 text-red-700 hover:bg-red-200'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    {connectionHealthy ? 'Giả lập mất kết nối' : 'Khôi phục kết nối'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                Bạn đang ở chế độ <strong>Nhân viên Marketing</strong>. Toàn bộ thông số kỹ thuật phức tạp (API Key, Token, Registry) đã được ẩn gọn để đảm bảo trải nghiệm làm việc trực quan nhất.
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setSettingsModalOpen(false)}
                className="rounded-xl bg-indigo-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-indigo-800"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL XUẤT FILE VỚI TIẾN TRÌNH THỰC TẾ (Mục 2.1 & 3.3)
         ===================================================================== */}
      {exportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Download className="h-5 w-5 text-indigo-700" />
                <h2 id="export-modal-title" className="text-base font-extrabold text-slate-900">
                  Xuất file thiết kế
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                aria-label="Đóng hộp thoại xuất file"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 p-3 text-xs space-y-1">
              <div className="text-slate-500">Đối tượng xuất file:</div>
              <div className="font-extrabold text-slate-900">
                {canvasViewMode === 'original' || !currentVersion
                  ? 'Ảnh gốc hiện trường (16:9)'
                  : `${currentVersion.label} · ${currentVersion.headline}`}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold text-slate-800">
                Chọn định dạng tệp tải xuống:
              </label>
              <div className="grid grid-cols-3 gap-2">
                {['PNG', 'JPG', 'PDF'].map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setExportFormat(fmt)}
                    className={`rounded-xl border py-2 text-xs font-extrabold transition ${
                      exportFormat === fmt
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-900 ring-2 ring-indigo-600/20'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            {exportProgress !== null && (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-indigo-900">
                  <span>Đang đóng gói tệp chuẩn tỷ lệ gốc...</span>
                  <span>{exportProgress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-indigo-100">
                  <div
                    style={{ width: `${exportProgress}%` }}
                    className="h-full rounded-full bg-indigo-700 transition-all duration-300"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={exportProgress !== null}
                onClick={handleStartExport}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-indigo-800 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Tải xuống {exportFormat}</span>
              </button>
            </div>
          </div>
        </div>
      )}

     
      {/* Toast thông báo phản hồi thao tác */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-xl"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}