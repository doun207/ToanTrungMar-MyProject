import { buildStandardXlsxBuffer, ZipArchive } from '../../core/export/xlsx-builder';
import type { SeoAiReportRecord } from './seo-report.service';

const formatDeltaArrow = (label: string): string => {
  const trimmed = String(label || '').trim();
  if (trimmed.startsWith('+')) return `▲ ${trimmed}`;
  if (trimmed.startsWith('-')) return `▼ ${trimmed}`;
  return trimmed;
};

export function exportSeoReportXlsxBuffer(report: SeoAiReportRecord): Buffer {
  const s = report.snapshot;
  const contentLines = (report.editedContent || '').split(/\r?\n/).map((line, i) => ({
    lineNo: i + 1,
    content: line,
  }));

  return buildStandardXlsxBuffer([
    {
      name: 'Tong_Quan_SEO',
      title: `BÁO CÁO SEO SNAPSHOT — ${report.website}`,
      subtitle: `Nguồn: ${s.sourcePlatform} · Kỳ hiện tại: ${s.current.startDate} → ${s.current.endDate}`,
      tabColor: '1B365D',
      metadata: [
        { label: 'Mã báo cáo', value: report.id },
        { label: 'Website', value: report.website },
        { label: 'Nguồn dữ liệu', value: s.sourcePlatform },
        { label: 'Chế độ sinh', value: report.generationMode === 'LIVE_AI' ? `AI Thật (${report.modelUsed})` : `Đối chứng tự động (${report.fallbackReason || 'N/A'})` },
        { label: 'Kỳ hiện tại', value: `${s.current.startDate} → ${s.current.endDate} (${s.current.daysWithData}/${s.periodDays} ngày)` },
        { label: 'Kỳ trước', value: `${s.previous.startDate} → ${s.previous.endDate} (${s.previous.daysWithData}/${s.periodDays} ngày)` },
      ],
      columns: [
        { header: 'Chỉ số', key: 'metric', width: 34, type: 'string' },
        { header: 'Kỳ hiện tại', key: 'currentVal', width: 20, type: 'string', align: 'center' },
        { header: 'Kỳ trước', key: 'prevVal', width: 20, type: 'string', align: 'center' },
        { header: 'Biến động', key: 'deltaLabel', width: 26, type: 'string', align: 'center' },
      ],
      rows: [
        {
          metric: 'Lượt nhấp (Clicks)',
          currentVal: s.current.totalClicks.toLocaleString('vi-VN'),
          prevVal: s.previous.totalClicks.toLocaleString('vi-VN'),
          deltaLabel: formatDeltaArrow(s.comparison.clicksDeltaLabel),
        },
        {
          metric: 'Lượt hiển thị (Impressions)',
          currentVal: s.current.totalImpressions.toLocaleString('vi-VN'),
          prevVal: s.previous.totalImpressions.toLocaleString('vi-VN'),
          deltaLabel: formatDeltaArrow(s.comparison.impressionsDeltaLabel),
        },
        {
          metric: 'CTR tổng hợp (%)',
          currentVal: `${s.current.overallCtrPct}%`,
          prevVal: `${s.previous.overallCtrPct}%`,
          deltaLabel: `${s.comparison.ctrDeltaPctPoints >= 0 ? '▲ +' : '▼ '}${s.comparison.ctrDeltaPctPoints} điểm %`,
        },
        {
          metric: 'Vị trí trung bình có trọng số',
          currentVal: s.current.weightedAvgPosition != null ? String(s.current.weightedAvgPosition) : '—',
          prevVal: s.previous.weightedAvgPosition != null ? String(s.previous.weightedAvgPosition) : '—',
          deltaLabel: 'Theo Impressions',
        },
        {
          metric: 'Lead ghi nhận từ Website',
          currentVal: String(s.leadsFromWebsiteCount),
          prevVal: '—',
          deltaLabel: 'Trong kỳ hiện tại',
        },
      ],
      footerNotes: s.dataCompleteness.warnings,
    },
    {
      name: 'Top_Tu_Khoa',
      title: `TỪ KHÓA SEARCH CONSOLE — ${report.website}`,
      subtitle: `Top ${s.topKeywords.length} từ khóa tìm kiếm tự nhiên đối chiếu 2 kỳ`,
      tabColor: '2563EB',
      columns: [
        { header: 'Từ khóa', key: 'keyword', width: 36, type: 'string' },
        { header: 'Clicks', key: 'clicks', width: 12, type: 'number', summaryAgg: 'sum' },
        { header: 'Impressions', key: 'impressions', width: 14, type: 'number', summaryAgg: 'sum' },
        { header: 'CTR (%)', key: 'ctrPct', width: 12, type: 'percent' },
        { header: 'Vị trí TB', key: 'avgPosition', width: 12, type: 'string', align: 'center' },
        { header: 'Clicks kỳ trước', key: 'prevClicks', width: 16, type: 'number', summaryAgg: 'sum' },
        { header: 'Chênh lệch Clicks', key: 'clicksDelta', width: 16, type: 'number', summaryAgg: 'sum' },
      ],
      rows: s.topKeywords.map((k) => ({
        keyword: k.keyword,
        clicks: k.clicks,
        impressions: k.impressions,
        ctrPct: Number((k.ctrPct / 100).toFixed(4)),
        avgPosition: k.avgPosition != null ? String(k.avgPosition) : '—',
        prevClicks: k.prevClicks,
        clicksDelta: k.clicksDelta,
      })),
    },
    {
      name: 'Top_Trang_Dich',
      title: `TRANG ĐÍCH SEO — ${report.website}`,
      subtitle: `Top ${s.topPages.length} URL nhận lượt truy cập từ Google Search`,
      tabColor: '0F766E',
      columns: [
        { header: 'URL Trang đích', key: 'pageUrl', width: 48, type: 'string' },
        { header: 'Clicks', key: 'clicks', width: 12, type: 'number', summaryAgg: 'sum' },
        { header: 'Impressions', key: 'impressions', width: 14, type: 'number', summaryAgg: 'sum' },
        { header: 'CTR (%)', key: 'ctrPct', width: 12, type: 'percent' },
        { header: 'Vị trí TB', key: 'avgPosition', width: 12, type: 'string', align: 'center' },
      ],
      rows: s.topPages.map((p) => ({
        pageUrl: p.pageUrl,
        clicks: p.clicks,
        impressions: p.impressions,
        ctrPct: Number((p.ctrPct / 100).toFixed(4)),
        avgPosition: p.avgPosition != null ? String(p.avgPosition) : '—',
      })),
    },
    {
      name: 'Noi_Dung_Bao_Cao',
      title: `NỘI DUNG PHÂN TÍCH SEO (${report.website})`,
      subtitle: `Bản thảo hoàn chỉnh bởi ${report.createdByName}`,
      tabColor: '4F46E5',
      columns: [
        { header: 'Dòng', key: 'lineNo', width: 8, type: 'number', align: 'center' },
        { header: 'Nội dung báo cáo', key: 'content', width: 90, type: 'string' },
      ],
      rows: contentLines,
    },
  ]);
}

function escXml(val: unknown): string {
  if (val == null) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildDocxTableXml(headers: string[], rows: string[][]): string {
  const headerCells = headers
    .map(
      (h) =>
        `<w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="1B365D"/><w:tcMar><w:top w:w="90" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:left w:w="130" w:type="dxa"/><w:right w:w="130" w:type="dxa"/></w:tcMar><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="30" w:after="30"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI"/><w:b/><w:color w:val="FFFFFF"/><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${escXml(h)}</w:t></w:r></w:p></w:tc>`,
    )
    .join('');

  const bodyRows = rows
    .map((r, rowIdx) => {
      const fill = rowIdx % 2 === 1 ? 'F8FAFC' : 'FFFFFF';
      const cells = r
        .map((c, colIdx) => {
          const trimmed = String(c ?? '').trim();
          const isNumeric = colIdx > 0 && trimmed.length > 0 && /^[\d.,\s%+\-–—/]+$/.test(trimmed);
          return `<w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="${fill}"/><w:tcMar><w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:left w:w="130" w:type="dxa"/><w:right w:w="130" w:type="dxa"/></w:tcMar><w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr><w:spacing w:before="25" w:after="25"/><w:jc w:val="${isNumeric ? 'right' : 'left'}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI"/><w:sz w:val="20"/><w:color w:val="1E293B"/></w:rPr><w:t xml:space="preserve">${escXml(c)}</w:t></w:r></w:p></w:tc>`;
        })
        .join('');
      return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cells}</w:tr>`;
    })
    .join('');

  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="1B365D"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="6" w:space="0" w:color="1B365D"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="EDF2F7"/></w:tblBorders></w:tblPr><w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${headerCells}</w:tr>${bodyRows}</w:tbl>`;
}

export function exportSeoReportDocxBuffer(report: SeoAiReportRecord): Buffer {
  const s = report.snapshot;
  const modeLabel =
    report.generationMode === 'LIVE_AI'
      ? `AI Thật (${report.modelUsed})`
      : `Đối chứng tự động từ Snapshot (Fallback: ${report.fallbackReason || 'N/A'})`;

  const headerLines = [
    `BÁO CÁO PHÂN TÍCH SEO — ${report.website}`,
    `Mã báo cáo: ${report.id} | Chế độ: ${modeLabel}`,
    `Nguồn: ${s.sourcePlatform} | Kỳ hiện tại: ${s.current.startDate} → ${s.current.endDate} (${s.current.daysWithData}/${s.periodDays} ngày) | Kỳ trước: ${s.previous.startDate} → ${s.previous.endDate} (${s.previous.daysWithData}/${s.periodDays} ngày)`,
    `Thời điểm snapshot: ${s.generatedAt} | Người tạo: ${report.createdByName}`,
  ];

  const kpiTableXml = buildDocxTableXml(
    ['Chỉ số', 'Kỳ hiện tại', 'Kỳ trước', 'Biến động'],
    [
      ['Lượt nhấp (Clicks)', String(s.current.totalClicks), String(s.previous.totalClicks), s.comparison.clicksDeltaLabel],
      ['Lượt hiển thị (Impressions)', String(s.current.totalImpressions), String(s.previous.totalImpressions), s.comparison.impressionsDeltaLabel],
      ['CTR tổng hợp (%)', `${s.current.overallCtrPct}%`, `${s.previous.overallCtrPct}%`, `${s.comparison.ctrDeltaPctPoints >= 0 ? '+' : ''}${s.comparison.ctrDeltaPctPoints} điểm %`],
      ['Vị trí TB có trọng số', s.current.weightedAvgPosition != null ? String(s.current.weightedAvgPosition) : '—', s.previous.weightedAvgPosition != null ? String(s.previous.weightedAvgPosition) : '—', 'Theo Impressions'],
      ['Lead ghi nhận từ Website', String(s.leadsFromWebsiteCount), '—', 'Trong kỳ hiện tại'],
    ],
  );

  const kwTableXml =
    s.topKeywords.length > 0
      ? buildDocxTableXml(
          ['Từ khóa', 'Clicks', 'Impressions', 'CTR (%)', 'Vị trí TB', 'Clicks kỳ trước'],
          s.topKeywords.map((k) => [
            k.keyword,
            String(k.clicks),
            String(k.impressions),
            `${k.ctrPct}%`,
            k.avgPosition != null ? String(k.avgPosition) : '—',
            String(k.prevClicks),
          ]),
        )
      : '';

  const pageTableXml =
    s.topPages.length > 0
      ? buildDocxTableXml(
          ['URL Trang đích', 'Clicks', 'Impressions', 'CTR (%)', 'Vị trí TB'],
          s.topPages.map((p) => [
            p.pageUrl,
            String(p.clicks),
            String(p.impressions),
            `${p.ctrPct}%`,
            p.avgPosition != null ? String(p.avgPosition) : '—',
          ]),
        )
      : '';

  const toParagraph = (line: string, isTitle = false) => {
    const isHeading = isTitle || /^#+\s/.test(line);
    const cleanLine = line.replace(/^#+\s*/, '');
    if (isHeading && !isTitle) {
      return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="none"/><w:right w:val="none"/><w:bottom w:val="single" w:sz="8" w:space="0" w:color="1E3A8A"/><w:left w:val="single" w:sz="20" w:space="0" w:color="1553A2"/></w:tblBorders></w:tblPr><w:tr><w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="EFF6FF"/><w:tcMar><w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar></w:tcPr><w:p><w:pPr><w:spacing w:before="20" w:after="20"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI"/><w:b/><w:color w:val="0F275C"/><w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${escXml(cleanLine)}</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="70"/></w:pPr></w:p>`;
    }
    return `<w:p><w:pPr><w:spacing w:before="60" w:after="90"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI"/>${
      isHeading ? '<w:b/><w:color w:val="0B1D48"/>' : '<w:color w:val="1E293B"/>'
    }<w:sz w:val="${isTitle ? 30 : 21}"/></w:rPr><w:t xml:space="preserve">${escXml(cleanLine)}</w:t></w:r></w:p>`;
  };

  const seoBannerXml = `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:right w:val="none"/><w:bottom w:val="single" w:sz="20" w:space="0" w:color="38BDF8"/></w:tblBorders></w:tblPr><w:tr><w:tc><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="0B1D48"/><w:tcMar><w:top w:w="160" w:type="dxa"/><w:bottom w:w="160" w:type="dxa"/><w:left w:w="200" w:type="dxa"/><w:right w:w="200" w:type="dxa"/></w:tcMar></w:tcPr><w:p><w:pPr><w:spacing w:before="10" w:after="40"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI"/><w:b/><w:sz w:val="19"/><w:color w:val="93C5FD"/></w:rPr><w:t xml:space="preserve">CÔNG TY TNHH ĐIỆN TỬ VIỄN THÔNG TOÀN TRUNG · BÁO CÁO SEO SNAPSHOT</w:t></w:r></w:p><w:p><w:pPr><w:spacing w:before="10" w:after="20"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Segoe UI" w:hAnsi="Segoe UI" w:cs="Segoe UI"/><w:b/><w:sz w:val="30"/><w:color w:val="FFFFFF"/></w:rPr><w:t xml:space="preserve">${escXml(headerLines[0])}</w:t></w:r></w:p></w:tc></w:tr></w:tbl>`;

  const bodyXmlParts = [
    seoBannerXml,
    ...headerLines.slice(1).map((l) => toParagraph(l, false)),
    toParagraph('## Bảng đối chứng KPI từ Snapshot'),
    kpiTableXml,
    ...(kwTableXml ? [toParagraph('## Bảng Top Từ khóa từ Snapshot'), kwTableXml] : []),
    ...(pageTableXml ? [toParagraph('## Bảng Top Trang đích từ Snapshot'), pageTableXml] : []),
    toParagraph('## Nội dung Báo cáo Phân tích'),
    ...report.editedContent.split(/\r?\n/).map((l) => toParagraph(l, false)),
  ];

  const zip = new ZipArchive();
  zip.addFile(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
  );
  zip.addFile(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );
  zip.addFile(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${bodyXmlParts.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1418" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body>
</w:document>`,
  );

  return zip.toBuffer();
}

function escapeHtmlReport(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderReportMarkdownToSafeHtml(rawText: string): string {
  const lines = String(rawText || '').split(/\r?\n/);
  const blocks: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      blocks.push('</ul>');
      inList = false;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      closeList();
      continue;
    }
    if (trimmed.startsWith('### ')) {
      closeList();
      blocks.push(`<h3>${escapeHtmlReport(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith('## ')) {
      closeList();
      blocks.push(`<h2>${escapeHtmlReport(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith('# ')) {
      closeList();
      blocks.push(`<h2>${escapeHtmlReport(trimmed.slice(2))}</h2>`);
    } else if (/^[-*•]\s+/.test(trimmed)) {
      if (!inList) {
        blocks.push('<ul>');
        inList = true;
      }
      blocks.push(`<li>${escapeHtmlReport(trimmed.replace(/^[-*•]\s+/, ''))}</li>`);
    } else {
      closeList();
      blocks.push(`<p>${escapeHtmlReport(trimmed)}</p>`);
    }
  }
  closeList();
  return blocks.join('\n');
}

export function exportSeoReportPrintableHtml(report: SeoAiReportRecord): string {
  const s = report.snapshot;
  const modeLabel =
    report.generationMode === 'LIVE_AI'
      ? `AI Thật (${report.modelUsed})`
      : `Đối chứng Snapshot (${report.fallbackReason || 'Tự động'})`;

  const deltaClass = (label: string) =>
    label.startsWith('+') ? 'delta-up' : label.startsWith('-') ? 'delta-down' : 'delta-flat';

  const kpiRows = [
    {
      name: 'Lượt nhấp (Clicks)',
      cur: s.current.totalClicks.toLocaleString('vi-VN'),
      prev: s.previous.totalClicks.toLocaleString('vi-VN'),
      delta: s.comparison.clicksDeltaLabel,
    },
    {
      name: 'Lượt hiển thị (Impressions)',
      cur: s.current.totalImpressions.toLocaleString('vi-VN'),
      prev: s.previous.totalImpressions.toLocaleString('vi-VN'),
      delta: s.comparison.impressionsDeltaLabel,
    },
    {
      name: 'CTR tổng hợp (%)',
      cur: `${s.current.overallCtrPct}%`,
      prev: `${s.previous.overallCtrPct}%`,
      delta: `${s.comparison.ctrDeltaPctPoints >= 0 ? '+' : ''}${s.comparison.ctrDeltaPctPoints} điểm %`,
    },
    {
      name: 'Vị trí TB có trọng số',
      cur: s.current.weightedAvgPosition != null ? String(s.current.weightedAvgPosition) : '—',
      prev: s.previous.weightedAvgPosition != null ? String(s.previous.weightedAvgPosition) : '—',
      delta: 'Theo Impressions',
    },
    {
      name: 'Lead ghi nhận từ Website',
      cur: s.leadsFromWebsiteCount.toLocaleString('vi-VN'),
      prev: '—',
      delta: 'Trong kỳ hiện tại',
    },
  ];

  const kwRowsHtml =
    s.topKeywords.length > 0
      ? `<h2>Top Từ khóa SEO nổi bật (So sánh 2 kỳ)</h2>
<table>
  <thead>
    <tr>
      <th>Từ khóa</th>
      <th class="num">Clicks</th>
      <th class="num">Kỳ trước</th>
      <th class="num">Impressions</th>
      <th class="num">CTR</th>
      <th class="num">Vị trí TB</th>
    </tr>
  </thead>
  <tbody>
    ${s.topKeywords
      .slice(0, 20)
      .map(
        (k) => `<tr>
      <td>${escapeHtmlReport(k.keyword)}</td>
      <td class="num"><strong>${k.clicks.toLocaleString('vi-VN')}</strong></td>
      <td class="num">${k.prevClicks.toLocaleString('vi-VN')}</td>
      <td class="num">${k.impressions.toLocaleString('vi-VN')}</td>
      <td class="num">${escapeHtmlReport(String(k.ctrPct))}%</td>
      <td class="num">${k.avgPosition != null ? escapeHtmlReport(String(k.avgPosition)) : '—'}</td>
    </tr>`,
      )
      .join('')}
  </tbody>
</table>`
      : '';

  const pageRowsHtml =
    s.topPages.length > 0
      ? `<h2>Top Trang đích SEO</h2>
<table>
  <thead>
    <tr>
      <th>URL Trang đích</th>
      <th class="num">Clicks</th>
      <th class="num">Impressions</th>
      <th class="num">CTR</th>
      <th class="num">Vị trí TB</th>
    </tr>
  </thead>
  <tbody>
    ${s.topPages
      .slice(0, 15)
      .map(
        (p) => `<tr>
      <td class="url">${escapeHtmlReport(p.pageUrl)}</td>
      <td class="num"><strong>${p.clicks.toLocaleString('vi-VN')}</strong></td>
      <td class="num">${p.impressions.toLocaleString('vi-VN')}</td>
      <td class="num">${escapeHtmlReport(String(p.ctrPct))}%</td>
      <td class="num">${p.avgPosition != null ? escapeHtmlReport(String(p.avgPosition)) : '—'}</td>
    </tr>`,
      )
      .join('')}
  </tbody>
</table>`
      : '';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Báo cáo SEO — ${escapeHtmlReport(report.website)} (${escapeHtmlReport(s.current.startDate)} → ${escapeHtmlReport(s.current.endDate)})</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: "Segoe UI", system-ui, -apple-system, sans-serif; color: #0F172A; background: #F8FAFC; margin: 0; padding: 20px; line-height: 1.55; font-size: 13px; }
    .toolbar { max-width: 820px; margin: 0 auto 14px; display: flex; justify-content: space-between; align-items: center; background: #FFFFFF; border: 1px solid #CBD5E1; border-radius: 10px; padding: 10px 14px; }
    .toolbar-title { font-weight: 700; color: #1E3A8A; font-size: 13px; }
    .btn-print { background: #1E3A8A; color: #FFFFFF; border: 0; border-radius: 8px; padding: 8px 16px; font-weight: 700; font-size: 13px; cursor: pointer; }
    .btn-print:hover { background: #172D6E; }
    .sheet { max-width: 820px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 12px; padding: 28px 32px; box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05); }
    .header { border-bottom: 2px solid #1E3A8A; padding-bottom: 14px; margin-bottom: 18px; }
    .brand { font-size: 11px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: #1E3A8A; }
    h1 { margin: 4px 0 6px; font-size: 20px; color: #0F172A; }
    .meta { font-size: 12px; color: #475569; display: flex; flex-wrap: wrap; gap: 6px 16px; }
    h2 { font-size: 14px; color: #1E3A8A; margin: 20px 0 8px; border-left: 3px solid #1E3A8A; padding-left: 8px; }
    h3 { font-size: 13px; color: #1E293B; margin: 14px 0 6px; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0 14px; font-size: 12px; }
    th, td { border: 1px solid #CBD5E1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #EFF6FF; color: #1E3A8A; font-weight: 700; }
    td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    td.url { word-break: break-all; font-size: 11px; color: #334155; }
    .delta-up { color: #047857; font-weight: 700; }
    .delta-down { color: #BE123C; font-weight: 700; }
    .delta-flat { color: #475569; font-weight: 600; }
    .narrative p { margin: 6px 0; }
    .narrative ul { margin: 6px 0 10px 20px; padding: 0; }
    .narrative li { margin: 3px 0; }
    .footer { margin-top: 24px; padding-top: 10px; border-top: 1px solid #E2E8F0; font-size: 11px; color: #64748B; display: flex; justify-content: space-between; }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { border: 0; box-shadow: none; padding: 0; max-width: none; }
      table { page-break-inside: auto; }
      tr { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span class="toolbar-title">Bản in chuẩn A4 — Chọn "Save as PDF / Lưu dưới dạng PDF" để tải file PDF</span>
    <button type="button" class="btn-print" onclick="window.print()">In / Lưu PDF</button>
  </div>
  <main class="sheet">
    <header class="header">
      <div class="brand">TOÀN TRUNG CRM · BÁO CÁO PHÂN TÍCH HIỆU SUẤT SEO</div>
      <h1>Website: ${escapeHtmlReport(report.website)}</h1>
      <div class="meta">
        <span><strong>Kỳ hiện tại:</strong> ${escapeHtmlReport(s.current.startDate)} → ${escapeHtmlReport(s.current.endDate)} (${s.current.daysWithData}/${s.periodDays} ngày)</span>
        <span><strong>Kỳ so sánh:</strong> ${escapeHtmlReport(s.previous.startDate)} → ${escapeHtmlReport(s.previous.endDate)}</span>
        <span><strong>Nguồn:</strong> ${escapeHtmlReport(s.sourcePlatform)}</span>
        <span><strong>Chế độ:</strong> ${escapeHtmlReport(modeLabel)}</span>
        <span><strong>Người lập:</strong> ${escapeHtmlReport(report.createdByName)}</span>
      </div>
    </header>

    <h2>Bảng đối chứng KPI So sánh 2 kỳ</h2>
    <table>
      <thead>
        <tr>
          <th>Chỉ số KPI</th>
          <th class="num">Kỳ hiện tại</th>
          <th class="num">Kỳ trước</th>
          <th class="num">Biến động</th>
        </tr>
      </thead>
      <tbody>
        ${kpiRows
          .map(
            (r) => `<tr>
          <td>${escapeHtmlReport(r.name)}</td>
          <td class="num"><strong>${escapeHtmlReport(r.cur)}</strong></td>
          <td class="num">${escapeHtmlReport(r.prev)}</td>
          <td class="num ${deltaClass(r.delta)}">${escapeHtmlReport(r.delta)}</td>
        </tr>`,
          )
          .join('')}
      </tbody>
    </table>

    ${kwRowsHtml}
    ${pageRowsHtml}

    <h2>Nội dung Phân tích &amp; Đề xuất Triển khai</h2>
    <section class="narrative">
      ${renderReportMarkdownToSafeHtml(report.editedContent)}
    </section>

    <footer class="footer">
      <span>Mã báo cáo: ${escapeHtmlReport(report.id)}</span>
      <span>Snapshot: ${escapeHtmlReport(s.generatedAt)}</span>
    </footer>
  </main>
</body>
</html>`;
}

