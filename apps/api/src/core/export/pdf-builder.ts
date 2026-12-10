import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';

export interface ExecutivePdfKpi {
  label: string;
  value: string;
  sub?: string;
  accent?: string;
}

export interface ExecutivePdfTable {
  headers: string[];
  rows: string[][];
  rightCols?: number[];
  colWeights?: number[];
  footerRow?: string[];
}

export interface ExecutivePdfSection {
  title: string;
  badge?: string;
  paragraphs?: string[];
  bullets?: string[];
  kpis?: ExecutivePdfKpi[];
  table?: ExecutivePdfTable;
}

export interface ExecutivePdfSignature {
  role: string;
  hint: string;
  name?: string;
}

export interface ExecutivePdfDocument {
  title: string;
  subtitle?: string;
  docCode?: string;
  metadata?: Array<{ label: string; value: string }>;
  kpis?: ExecutivePdfKpi[];
  sections: ExecutivePdfSection[];
  signatures?: ExecutivePdfSignature[];
  orientation?: 'portrait' | 'landscape';
}

const FONT_REG_CANDIDATES = [
  path.join('node_modules', 'dejavu-fonts-ttf', 'ttf', 'DejaVuSans.ttf'),
  path.join('..', 'node_modules', 'dejavu-fonts-ttf', 'ttf', 'DejaVuSans.ttf'),
  path.join('..', '..', 'node_modules', 'dejavu-fonts-ttf', 'ttf', 'DejaVuSans.ttf'),
];

const FONT_BOLD_CANDIDATES = [
  path.join('node_modules', 'dejavu-fonts-ttf', 'ttf', 'DejaVuSans-Bold.ttf'),
  path.join('..', 'node_modules', 'dejavu-fonts-ttf', 'ttf', 'DejaVuSans-Bold.ttf'),
  path.join('..', '..', 'node_modules', 'dejavu-fonts-ttf', 'ttf', 'DejaVuSans-Bold.ttf'),
];

function resolveFontFile(candidates: string[]): string | null {
  const cwd = process.cwd();
  for (const rel of candidates) {
    const abs = path.resolve(cwd, rel);
    if (fs.existsSync(abs)) return abs;
  }
  if (typeof __dirname === 'string') {
    for (const rel of candidates) {
      const abs = path.resolve(__dirname, rel);
      if (fs.existsSync(abs)) return abs;
    }
    const upFive = path.resolve(__dirname, '../../../../..', 'node_modules', 'dejavu-fonts-ttf', 'ttf', path.basename(candidates[0]));
    if (fs.existsSync(upFive)) return upFive;
  }
  return null;
}

function safePdfText(val: unknown): string {
  if (val == null) return '';
  return String(val)
    .replace(/\u200B|\uFEFF/g, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

export async function buildExecutivePdfBuffer(
  spec: ExecutivePdfDocument,
): Promise<Buffer> {
  const orientation = spec.orientation || 'portrait';
  const doc = new PDFDocument({
    size: 'A4',
    layout: orientation,
    margin: 34,
    bufferPages: true,
    info: {
      Title: safePdfText(spec.title),
      Author: 'Toan Trung CRM',
      Creator: 'Toan Trung V2 Executive PDF Engine',
    },
  });

  const chunks: Buffer[] = [];
  const resultPromise = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err: Error) => reject(err));
  });

  const regFontPath = resolveFontFile(FONT_REG_CANDIDATES);
  const boldFontPath = resolveFontFile(FONT_BOLD_CANDIDATES);
  if (regFontPath) doc.registerFont('VN', regFontPath);
  if (boldFontPath) doc.registerFont('VN-Bold', boldFontPath);

  const fontRegular = regFontPath ? 'VN' : 'Helvetica';
  const fontBold = boldFontPath ? 'VN-Bold' : 'Helvetica-Bold';

  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;
  const marginX = 34;
  const marginTop = 30;
  const footerReserved = 32;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - footerReserved;

  let cursorY = marginTop;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY + neededHeight > bottomLimit) {
      doc.addPage();
      cursorY = marginTop;
    }
  };

  // 1. Midnight Navy Header Banner
  const titleText = safePdfText(spec.title).toUpperCase();
  const subText = safePdfText(spec.subtitle);
  doc.font(fontBold).fontSize(13.5);
  const titleH = doc.heightOfString(titleText, { width: contentWidth - 28 });
  doc.font(fontRegular).fontSize(8.5);
  const subH = subText ? doc.heightOfString(subText, { width: contentWidth - 28 }) : 0;
  const bannerHeight = Math.max(58, 28 + titleH + (subH > 0 ? subH + 4 : 0));

  doc.save();
  doc.roundedRect(marginX, cursorY, contentWidth, bannerHeight, 6).fill('#0B1D48');
  doc.rect(marginX, cursorY + bannerHeight - 3, contentWidth, 3).fill('#38BDF8');

  doc
    .font(fontBold)
    .fontSize(7.5)
    .fillColor('#93C5FD')
    .text('CÔNG TY TNHH ĐIỆN TỬ VIỄN THÔNG TOÀN TRUNG · HỆ THỐNG CRM NỘI BỘ', marginX + 14, cursorY + 10, {
      width: contentWidth - 28,
    });

  doc
    .font(fontBold)
    .fontSize(13)
    .fillColor('#FFFFFF')
    .text(titleText, marginX + 14, cursorY + 22, {
      width: contentWidth - 28,
    });

  if (subText) {
    doc
      .font(fontRegular)
      .fontSize(8.5)
      .fillColor('#E2E8F0')
      .text(subText, marginX + 14, cursorY + 24 + titleH + 2, {
        width: contentWidth - 28,
      });
  }
  doc.restore();
  cursorY += bannerHeight + 10;

  // 2. Two-column Metadata Box
  if (spec.metadata && spec.metadata.length > 0) {
    const colW = (contentWidth - 24) / 2;
    const rowsCount = Math.ceil(spec.metadata.length / 2);
    const metaBoxH = Math.max(28, rowsCount * 16 + 12);
    ensureSpace(metaBoxH + 8);

    doc.save();
    doc
      .roundedRect(marginX, cursorY, contentWidth, metaBoxH, 4)
      .fillAndStroke('#F8FAFC', '#CBD5E1');
    doc.rect(marginX, cursorY, 3.5, metaBoxH).fill('#1E3A8A');

    for (let i = 0; i < spec.metadata.length; i += 1) {
      const m = spec.metadata[i];
      const colIdx = i % 2;
      const rowIdx = Math.floor(i / 2);
      const x = marginX + 12 + colIdx * (colW + 8);
      const y = cursorY + 8 + rowIdx * 16;
      doc
        .font(fontBold)
        .fontSize(8.2)
        .fillColor('#0F172A')
        .text(`${safePdfText(m.label)}: `, x, y, { continued: true, width: colW });
      doc
        .font(fontRegular)
        .fontSize(8.2)
        .fillColor('#334155')
        .text(safePdfText(m.value), { width: colW });
    }
    doc.restore();
    cursorY += metaBoxH + 10;
  }

  // Shared KPI Row Renderer (max 4 cards per row)
  const renderKpiRow = (cards: ExecutivePdfKpi[]) => {
    if (cards.length === 0) return;
    const perRow = Math.min(4, cards.length);
    for (let start = 0; start < cards.length; start += perRow) {
      const slice = cards.slice(start, start + perRow);
      const gap = 8;
      const cardW = (contentWidth - gap * (slice.length - 1)) / slice.length;
      const cardH = 54;
      ensureSpace(cardH + 10);

      slice.forEach((card, idx) => {
        const x = marginX + idx * (cardW + gap);
        const accent = card.accent || '#1E3A8A';
        doc.save();
        doc
          .roundedRect(x, cursorY, cardW, cardH, 5)
          .fillAndStroke('#F8FAFC', '#CBD5E1');
        doc.rect(x, cursorY, cardW, 2.5).fill(accent);
        doc
          .font(fontBold)
          .fontSize(7.2)
          .fillColor('#475569')
          .text(safePdfText(card.label).toUpperCase(), x + 9, cursorY + 8, {
            width: cardW - 18,
            ellipsis: true,
            lineBreak: false,
          });
        doc
          .font(fontBold)
          .fontSize(11.5)
          .fillColor('#0B1D48')
          .text(safePdfText(card.value), x + 9, cursorY + 21, {
            width: cardW - 18,
            ellipsis: true,
            lineBreak: false,
          });
        if (card.sub) {
          doc
            .font(fontRegular)
            .fontSize(7.2)
            .fillColor('#64748B')
            .text(safePdfText(card.sub), x + 9, cursorY + 38, {
              width: cardW - 18,
              ellipsis: true,
              lineBreak: false,
            });
        }
        doc.restore();
      });

      cursorY += cardH + 10;
    }
  };

  if (spec.kpis && spec.kpis.length > 0) {
    renderKpiRow(spec.kpis);
  }

  // Table Renderer with auto height wrapping & clean pagination
  const renderTableBlock = (table: ExecutivePdfTable) => {
    const colCount = table.headers.length;
    if (colCount === 0) return;

    const rawWeights =
      table.colWeights && table.colWeights.length === colCount
        ? table.colWeights
        : Array.from({ length: colCount }, (_, idx) => (idx === 0 ? 1.8 : 1));
    const weightSum = rawWeights.reduce((acc, w) => acc + Math.max(0.4, w), 0);
    const colWidths = rawWeights.map(
      (w) => (Math.max(0.4, w) / weightSum) * contentWidth,
    );
    const rightSet = new Set(table.rightCols || []);
    const cellPadX = 6;
    const cellPadY = 5;

    const computeRowHeight = (cells: string[], fontSize: number, fontName: string): number => {
      doc.font(fontName).fontSize(fontSize);
      let maxH = 12;
      for (let c = 0; c < colCount; c += 1) {
        const text = safePdfText(cells[c] ?? '');
        const w = Math.max(16, colWidths[c] - cellPadX * 2);
        const h = doc.heightOfString(text || '—', { width: w });
        if (h > maxH) maxH = h;
      }
      return maxH + cellPadY * 2;
    };

    const drawHeaderRow = () => {
      const hdrH = Math.max(22, computeRowHeight(table.headers, 7.8, fontBold));
      ensureSpace(hdrH + 18);
      let x = marginX;
      doc.save();
      for (let c = 0; c < colCount; c += 1) {
        const w = colWidths[c];
        doc.rect(x, cursorY, w, hdrH).fillAndStroke('#1B365D', '#1B365D');
        doc
          .font(fontBold)
          .fontSize(7.8)
          .fillColor('#FFFFFF')
          .text(safePdfText(table.headers[c]), x + cellPadX, cursorY + cellPadY, {
            width: Math.max(12, w - cellPadX * 2),
            align: rightSet.has(c) ? 'right' : 'left',
          });
        x += w;
      }
      doc.restore();
      cursorY += hdrH;
    };

    if (table.rows.length === 0) {
      ensureSpace(22);
      doc
        .font(fontRegular)
        .fontSize(8.5)
        .fillColor('#64748B')
        .text('Chưa có dữ liệu phát sinh trong kỳ báo cáo này.', marginX, cursorY);
      cursorY += 18;
      return;
    }

    drawHeaderRow();

    for (let r = 0; r < table.rows.length; r += 1) {
      const row = table.rows[r];
      const rowH = Math.max(19, computeRowHeight(row, 7.8, fontRegular));
      if (cursorY + rowH > bottomLimit) {
        doc.addPage();
        cursorY = marginTop;
        drawHeaderRow();
      }

      const bgColor = r % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
      let x = marginX;
      doc.save();
      for (let c = 0; c < colCount; c += 1) {
        const w = colWidths[c];
        doc.rect(x, cursorY, w, rowH).fillAndStroke(bgColor, '#CBD5E1');
        doc
          .font(fontRegular)
          .fontSize(7.8)
          .fillColor('#1E293B')
          .text(safePdfText(row[c] ?? ''), x + cellPadX, cursorY + cellPadY, {
            width: Math.max(12, w - cellPadX * 2),
            align: rightSet.has(c) ? 'right' : 'left',
          });
        x += w;
      }
      doc.restore();
      cursorY += rowH;
    }

    if (table.footerRow && table.footerRow.length > 0) {
      const footH = Math.max(21, computeRowHeight(table.footerRow, 8, fontBold));
      if (cursorY + footH > bottomLimit) {
        doc.addPage();
        cursorY = marginTop;
        drawHeaderRow();
      }
      let x = marginX;
      doc.save();
      for (let c = 0; c < colCount; c += 1) {
        const w = colWidths[c];
        doc.rect(x, cursorY, w, footH).fillAndStroke('#EFF6FF', '#CBD5E1');
        doc
          .font(fontBold)
          .fontSize(8)
          .fillColor('#0B1D48')
          .text(safePdfText(table.footerRow[c] ?? ''), x + cellPadX, cursorY + cellPadY, {
            width: Math.max(12, w - cellPadX * 2),
            align: rightSet.has(c) ? 'right' : 'left',
          });
        x += w;
      }
      doc.restore();
      cursorY += footH;
    }

    cursorY += 10;
  };

  // 3. Render Sections
  for (const section of spec.sections) {
    ensureSpace(44);
    const barH = 22;
    doc.save();
    doc.rect(marginX, cursorY, contentWidth, barH).fill('#EFF6FF');
    doc.rect(marginX, cursorY, 3.5, barH).fill('#1553A2');
    doc
      .moveTo(marginX, cursorY + barH)
      .lineTo(marginX + contentWidth, cursorY + barH)
      .strokeColor('#1E3A8A')
      .lineWidth(1)
      .stroke();

    doc
      .font(fontBold)
      .fontSize(9.5)
      .fillColor('#0F275C')
      .text(safePdfText(section.title).toUpperCase(), marginX + 10, cursorY + 6, {
        width: contentWidth - (section.badge ? 90 : 18),
        ellipsis: true,
        lineBreak: false,
      });

    if (section.badge) {
      doc
        .font(fontBold)
        .fontSize(7.5)
        .fillColor('#1E3A8A')
        .text(safePdfText(section.badge), marginX + contentWidth - 82, cursorY + 7, {
          width: 74,
          align: 'right',
          lineBreak: false,
        });
    }
    doc.restore();
    cursorY += barH + 8;

    if (section.kpis && section.kpis.length > 0) {
      renderKpiRow(section.kpis);
    }

    if (section.paragraphs && section.paragraphs.length > 0) {
      for (const p of section.paragraphs) {
        const clean = safePdfText(p);
        if (!clean) continue;
        doc.font(fontRegular).fontSize(8.8);
        const h = doc.heightOfString(clean, { width: contentWidth - 4 });
        ensureSpace(h + 6);
        doc.fillColor('#1E293B').text(clean, marginX + 2, cursorY, {
          width: contentWidth - 4,
          lineGap: 2,
        });
        cursorY += h + 6;
      }
    }

    if (section.bullets && section.bullets.length > 0) {
      for (const b of section.bullets) {
        const clean = safePdfText(b);
        if (!clean) continue;
        doc.font(fontRegular).fontSize(8.6);
        const h = doc.heightOfString(clean, { width: contentWidth - 18 });
        ensureSpace(h + 5);
        doc.fillColor('#1553A2').text('•', marginX + 6, cursorY);
        doc.fillColor('#1E293B').text(clean, marginX + 16, cursorY, {
          width: contentWidth - 18,
          lineGap: 1.5,
        });
        cursorY += h + 4;
      }
      cursorY += 4;
    }

    if (section.table) {
      renderTableBlock(section.table);
    }
  }

  // 4. Signatures Block
  if (spec.signatures && spec.signatures.length > 0) {
    ensureSpace(88);
    cursorY += 6;
    doc.save();
    doc
      .moveTo(marginX, cursorY)
      .lineTo(marginX + contentWidth, cursorY)
      .strokeColor('#CBD5E1')
      .lineWidth(0.8)
      .stroke();
    cursorY += 12;

    const colW = contentWidth / spec.signatures.length;
    spec.signatures.forEach((sig, idx) => {
      const x = marginX + idx * colW;
      doc
        .font(fontBold)
        .fontSize(8.8)
        .fillColor('#0F275C')
        .text(safePdfText(sig.role).toUpperCase(), x + 6, cursorY, {
          width: colW - 12,
          align: 'center',
        });
      doc
        .font(fontRegular)
        .fontSize(8)
        .fillColor('#64748B')
        .text(safePdfText(sig.hint), x + 6, cursorY + 13, {
          width: colW - 12,
          align: 'center',
        });
      const lineY = cursorY + 52;
      doc
        .moveTo(x + colW * 0.2, lineY)
        .lineTo(x + colW * 0.8, lineY)
        .dash(2, { space: 2 })
        .strokeColor('#94A3B8')
        .stroke();
      doc.undash();
      if (sig.name) {
        doc
          .font(fontBold)
          .fontSize(8.5)
          .fillColor('#1E293B')
          .text(safePdfText(sig.name), x + 6, lineY + 5, {
            width: colW - 12,
            align: 'center',
          });
      }
    });
    doc.restore();
  }

  // 5. Stamp footers across all pages
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    const footerY = doc.page.height - 22;
    doc
      .font(fontRegular)
      .fontSize(7.5)
      .fillColor('#64748B')
      .text(
        `Toàn Trung CRM · Tài liệu lưu hành nội bộ${spec.docCode ? ` · Mã: ${safePdfText(spec.docCode)}` : ''}`,
        marginX,
        footerY,
        { width: contentWidth - 90, align: 'left', lineBreak: false },
      );
    doc
      .font(fontRegular)
      .fontSize(7.5)
      .fillColor('#64748B')
      .text(`Trang ${i - range.start + 1} / ${range.count}`, marginX + contentWidth - 84, footerY, {
        width: 84,
        align: 'right',
        lineBreak: false,
      });
  }

  doc.end();
  return resultPromise;
}
