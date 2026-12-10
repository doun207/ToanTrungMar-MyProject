/**
 * Standardized Executive OpenXML (.xlsx) Workbook Generator
 * Pure Node.js implementation using built-in zlib (zero external dependencies).
 * Generates genuine binary PKZip .xlsx files compliant with Microsoft Excel, LibreOffice & Google Sheets.
 *
 * Executive Design System Features:
 * - Full-width Midnight Navy brand banner (#0B1D48) with merged cells & sky-blue accent divider
 * - Structured metadata strip + executive KPI summary cards
 * - Crisp Navy Blue table headers (#1E3A8A), bold white text, frozen header panes & AutoFilter
 * - Native Excel live formulas (<f>...</f>) for both data rows & summary rows (SUM / AVERAGE / IFERROR)
 * - Semantic status cell styling (Success emerald, Warning amber, Danger rose)
 * - Alternating zebra striping, VND currency formatting (#,##0" ₫"), percent (0.00%) & integer (#,##0)
 * - Landscape print page setup (fit-to-1-page-wide) for clean PDF/print output
 * - Safe string escaping (preventing spreadsheet formula injection on user text)
 * - Explicit string type for phone numbers & codes (preserves leading zeros like 0903123456)
 */

import zlib from 'node:zlib';

export interface XlsxFormulaCell {
  formula: string;
  value?: number | string | null;
}

export interface XlsxFormulaContext {
  rowNum: number;
  colLetters: Record<string, string>;
}

export interface XlsxSummaryFormulaContext {
  firstDataRow: number;
  lastDataRow: number;
  summaryRowNum: number;
  colLetters: Record<string, string>;
}

export interface XlsxColumn {
  header: string;
  key: string;
  width?: number;
  type?: 'string' | 'number' | 'currency' | 'percent' | 'date';
  align?: 'left' | 'center' | 'right';
  /** Optional native Excel formula generator for each data row (e.g. CTR, CPC, CPL) */
  rowFormula?: (ctx: XlsxFormulaContext) => string | null;
  /** Optional native Excel aggregation for the summaryRow: 'sum', 'avg', 'none', or custom formula builder */
  summaryAgg?: 'sum' | 'avg' | 'none' | ((ctx: XlsxSummaryFormulaContext) => string | null);
}

export interface XlsxSheet {
  name: string;
  title?: string;
  subtitle?: string;
  tabColor?: string;
  metadata?: Array<{ label: string; value: string }>;
  kpiSummary?: Array<{ label: string; value: string | number }>;
  columns: XlsxColumn[];
  rows: Array<Record<string, unknown>>;
  summaryRow?: Record<string, unknown>;
  footerNotes?: string[];
}

function isFormulaCell(val: unknown): val is XlsxFormulaCell {
  return (
    typeof val === 'object' &&
    val !== null &&
    'formula' in val &&
    typeof (val as { formula?: unknown }).formula === 'string'
  );
}

function escapeXml(str: unknown): string {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function sanitizeForFormulaInjection(val: string): string {
  if (!val) return '';
  // Prepend single quote if string begins with formula trigger chars (=, +, -, @, or leading tab/CR/LF before formula)
  if (/^[=+\-@\t\r\n]/.test(val) || /^[\s]*[=+\-@]/.test(val)) {
    return `'${val}`;
  }
  return val;
}

/**
 * Formats a phone number with spaces (e.g. 0988 123 456) so Excel/CSV never
 * strips leading zeros or turns it into scientific notation (9.88E+08).
 */
export function formatSpreadsheetSafePhone(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = String(raw).trim();
  if (!trimmed || trimmed.includes('*')) return trimmed;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('0')) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8)}`;
  }
  if (/^\d{7,15}$/.test(trimmed)) {
    return trimmed.replace(/(\d{4})(\d{3})(\d+)/, '$1 $2 $3');
  }
  return trimmed;
}

/**
 * Formats an ISO timestamp or date string as plain text (DD/MM/YYYY · HH:mm)
 * so Excel never displays ######## in narrow default CSV columns.
 */
export function formatSpreadsheetSafeDateTime(raw?: string | Date | null): string {
  if (!raw) return '';
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    const ymdHm = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/);
    if (ymdHm && !trimmed.endsWith('Z') && !/[+-]\d{2}:?\d{2}$/.test(trimmed)) {
      const [, y, m, d, hh, mm] = ymdHm;
      return hh && mm ? `${d}/${m}/${y} · ${hh}:${mm}` : `${d}/${m}/${y}`;
    }
  }
  const d = raw instanceof Date ? raw : new Date(raw);
  if (Number.isNaN(d.getTime())) return String(raw);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  return `${map.day}/${map.month}/${map.year} · ${map.hour}:${map.minute}`;
}

export function sanitizeXlsxSheetName(rawName: string, usedNames: Set<string>): string {
  const cleaned =
    (rawName || 'Sheet')
      .replace(/[:\\/?*\[\]\0]/g, '_')
      .replace(/^'+|'+$/g, '')
      .trim() || 'Sheet';
  let candidate = cleaned.slice(0, 31);
  let suffix = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const tag = `_${suffix}`;
    candidate = `${cleaned.slice(0, Math.max(1, 31 - tag.length))}${tag}`;
    suffix++;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

// Convert 0-indexed column number to Excel column letters (0 -> A, 27 -> AB)
function colToLetter(colIndex: number): string {
  let temp = colIndex;
  let letter = '';
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
}

const DEFAULT_TAB_COLORS = ['1B365D', '2563EB', '0F766E', '4F46E5', '0369A1', '475569'];

const CENTER_ALIGNED_KEYS = new Set([
  'stt',
  'lineno',
  'phone',
  'leadcode',
  'projectcode',
  'execid',
  'unit',
  'dvt',
  'aspectratio',
  'producttags',
  'createdat',
  'receivedat',
  'bucketstart',
  'bucketend',
  'reconciledate',
  'publisheddate',
  'startedat',
  'date',
  'ma_san_pham',
  'productcode',
  'code',
]);

function shouldCenterColumn(col: XlsxColumn): boolean {
  if (col.align === 'center') return true;
  if (col.align === 'left' || col.align === 'right') return false;
  if (col.type === 'date') return true;
  return CENTER_ALIGNED_KEYS.has(col.key.toLowerCase());
}

function detectSemanticStatusStyle(colKey: string, rawText: string): number | null {
  const keyLower = colKey.toLowerCase();
  if (
    !keyLower.includes('status') &&
    !keyLower.includes('badge') &&
    !keyLower.includes('trend') &&
    !keyLower.includes('optimization') &&
    !keyLower.includes('attribution') &&
    !keyLower.includes('duplicate')
  ) {
    return null;
  }
  const lower = rawText.toLowerCase();
  if (
    lower.includes('thành công') ||
    lower.includes('won') ||
    lower.includes('đang chạy') ||
    lower.includes('khớp 100%') ||
    lower.includes('đã chốt') ||
    lower.includes('hợp lệ (mới)') ||
    lower.includes('tăng trưởng') ||
    lower.includes('đạt kiểm tra') ||
    lower.includes('đã đăng') ||
    lower.includes('hoàn thành') ||
    lower.includes('đã duyệt') ||
    lower.includes('chuẩn') ||
    lower.includes('đã xử lý')
  ) {
    return 16; // Emerald success badge
  }
  if (
    lower.includes('thất bại') ||
    lower.includes('lost') ||
    lower.includes('spam') ||
    lower.includes('lỗi') ||
    lower.includes('cảnh báo') ||
    lower.includes('trùng lead') ||
    lower.includes('quá hạn') ||
    lower.includes('thiếu') ||
    lower.includes('dài >60') ||
    lower.includes('giảm')
  ) {
    return 18; // Rose danger badge
  }
  if (
    lower.includes('tạm dừng') ||
    lower.includes('chờ') ||
    lower.includes('quay lại') ||
    lower.includes('nháp') ||
    lower.includes('cần tối ưu') ||
    lower.includes('đang soạn') ||
    lower.includes('báo giá') ||
    lower.includes('đang dựng') ||
    lower.includes('đa website') ||
    lower.includes('đang xử lý') ||
    lower.includes('bản designer')
  ) {
    return 17; // Amber warning badge
  }
  if (
    lower.includes('vừa nhận') ||
    lower.includes('đang chọn') ||
    lower.includes('đã lưu kho') ||
    lower.includes('riêng 1 website')
  ) {
    return 20; // Info blue badge
  }
  return null;
}

/**
 * Lightweight ZIP (PKZip) packager using standard Node.js zlib
 */
export class ZipArchive {
  private files: Array<{
    name: string;
    data: Buffer;
    crc32: number;
    compressed: Buffer;
  }> = [];

  addFile(name: string, content: string | Buffer): void {
    const data = typeof content === 'string' ? Buffer.from(content, 'utf8') : content;
    const crc = this.computeCrc32(data);
    const compressed = zlib.deflateRawSync(data);
    this.files.push({ name, data, crc32: crc, compressed });
  }

  toBuffer(): Buffer {
    const localHeaders: Buffer[] = [];
    const centralDirs: Buffer[] = [];
    let offset = 0;

    for (const file of this.files) {
      const nameBuf = Buffer.from(file.name, 'utf8');

      const lfh = Buffer.alloc(30 + nameBuf.length);
      lfh.writeUInt32LE(0x04034b50, 0);
      lfh.writeUInt16LE(20, 4);
      lfh.writeUInt16LE(0, 6);
      lfh.writeUInt16LE(8, 8);
      lfh.writeUInt16LE(0, 10);
      lfh.writeUInt16LE(0, 12);
      lfh.writeUInt32LE(file.crc32, 14);
      lfh.writeUInt32LE(file.compressed.length, 18);
      lfh.writeUInt32LE(file.data.length, 22);
      lfh.writeUInt16LE(nameBuf.length, 26);
      lfh.writeUInt16LE(0, 28);
      nameBuf.copy(lfh, 30);

      localHeaders.push(lfh, file.compressed);

      const cdh = Buffer.alloc(46 + nameBuf.length);
      cdh.writeUInt32LE(0x02014b50, 0);
      cdh.writeUInt16LE(20, 4);
      cdh.writeUInt16LE(20, 6);
      cdh.writeUInt16LE(0, 8);
      cdh.writeUInt16LE(8, 10);
      cdh.writeUInt16LE(0, 12);
      cdh.writeUInt16LE(0, 14);
      cdh.writeUInt32LE(file.crc32, 16);
      cdh.writeUInt32LE(file.compressed.length, 20);
      cdh.writeUInt32LE(file.data.length, 24);
      cdh.writeUInt16LE(nameBuf.length, 28);
      cdh.writeUInt16LE(0, 30);
      cdh.writeUInt16LE(0, 32);
      cdh.writeUInt16LE(0, 34);
      cdh.writeUInt16LE(0, 36);
      cdh.writeUInt32LE(0, 38);
      cdh.writeUInt32LE(offset, 42);
      nameBuf.copy(cdh, 46);

      centralDirs.push(cdh);
      offset += lfh.length + file.compressed.length;
    }

    const centralDirBuffer = Buffer.concat(centralDirs);
    const centralDirSize = centralDirBuffer.length;
    const centralDirOffset = offset;

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(this.files.length, 8);
    eocd.writeUInt16LE(this.files.length, 10);
    eocd.writeUInt32LE(centralDirSize, 12);
    eocd.writeUInt32LE(centralDirOffset, 16);
    eocd.writeUInt16LE(0, 20);

    return Buffer.concat([...localHeaders, centralDirBuffer, eocd]);
  }

  private computeCrc32(buf: Buffer): number {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      const byte = buf[i];
      crc ^= byte;
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }
}

/**
 * Executive Corporate Stylesheet (xl/styles.xml)
 * Style IDs:
 *  0: Normal (10pt #1E293B)
 *  1: Executive Title Banner (Bold 13pt White on Deep Navy #0F275C, Accent Blue Bottom Border)
 *  2: Table Header (Bold 10pt White on Corporate Navy #1B365D, Center/Wrap)
 *  3: Zebra Text Left (#F8FAFC fill, subtle border, indent)
 *  4: Plain Text Left (White fill, subtle border, indent)
 *  5: Plain Number (#,##0, Right align, indent)
 *  6: Plain Percent (0.00%, Right align, indent)
 *  7: Summary Text Left (Bold 10pt Navy #0F275C on #EFF6FF, Top Medium / Bottom Double Navy Border)
 *  8: Plain Currency (#,##0" ₫", SemiBold, Right align, indent)
 *  9: Zebra Number (#,##0, #F8FAFC fill, Right align, indent)
 * 10: Zebra Currency (#,##0" ₫", #F8FAFC fill, SemiBold, Right align, indent)
 * 11: Zebra Percent (0.00%, #F8FAFC fill, Right align, indent)
 * 12: Summary Number (Bold #,##0, #EFF6FF fill, Top/Bottom Navy Border)
 * 13: Summary Currency (Bold #,##0" ₫", #EFF6FF fill, Top/Bottom Navy Border)
 * 14: Summary Percent (Bold 0.00%, #EFF6FF fill, Top/Bottom Navy Border)
 * 15: Metadata Strip (9.5pt Slate #475569, Soft #F8FAFC fill)
 * 16: Status Success Badge (Bold Emerald #047857 on #ECFDF5)
 * 17: Status Warning Badge (Bold Amber #B45309 on #FFFBEB)
 * 18: Status Danger Badge (Bold Rose #B91C1C on #FEF2F2)
 * 19: Footer Note (Italic 9pt #64748B on #F8FAFC)
 * 20: Status Info Badge (Bold Blue #1D4ED8 on #EFF6FF)
 * 21: Plain Text Center (10pt #1E293B, White fill, Center)
 * 22: Zebra Text Center (10pt #1E293B, #F8FAFC fill, Center)
 * 23: Plain Decimal Number (#,##0.0, Right align, indent)
 * 24: Zebra Decimal Number (#,##0.0, #F8FAFC fill, Right align, indent)
 * 25: KPI Card Top Label (Bold 8.5pt #475569 on #F0F6FF, Accent Top Border)
 * 26: KPI Card Bottom Value (Bold 12pt #0F275C on #F0F6FF, Soft Bottom Border)
 * 27: Subtitle Strip (Italic 9.5pt #334155 on #EFF6FF)
 * 28: Summary Decimal Number (Bold #,##0.0, #EFF6FF fill, Top/Bottom Navy Border)
 */
function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="4">
    <numFmt numFmtId="164" formatCode="#,##0"/>
    <numFmt numFmtId="165" formatCode="0.00%"/>
    <numFmt numFmtId="166" formatCode="#,##0&quot; ₫&quot;"/>
    <numFmt numFmtId="167" formatCode="#,##0.0"/>
  </numFmts>
  <fonts count="14">
    <font><sz val="10"/><name val="Segoe UI"/><color rgb="FF1E293B"/></font>
    <font><b/><sz val="13"/><name val="Segoe UI"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="10"/><name val="Segoe UI"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="10"/><name val="Segoe UI"/><color rgb="FF0F275C"/></font>
    <font><sz val="9.5"/><name val="Segoe UI"/><color rgb="FF475569"/></font>
    <font><b/><sz val="9.5"/><name val="Segoe UI"/><color rgb="FF047857"/></font>
    <font><b/><sz val="9.5"/><name val="Segoe UI"/><color rgb="FFB45309"/></font>
    <font><b/><sz val="9.5"/><name val="Segoe UI"/><color rgb="FFB91C1C"/></font>
    <font><i/><sz val="9"/><name val="Segoe UI"/><color rgb="FF64748B"/></font>
    <font><b/><sz val="10"/><name val="Segoe UI"/><color rgb="FF0F172A"/></font>
    <font><b/><sz val="9.5"/><name val="Segoe UI"/><color rgb="FF1D4ED8"/></font>
    <font><b/><sz val="8.5"/><name val="Segoe UI"/><color rgb="FF475569"/></font>
    <font><b/><sz val="12"/><name val="Segoe UI"/><color rgb="FF0F275C"/></font>
    <font><i/><sz val="9.5"/><name val="Segoe UI"/><color rgb="FF334155"/></font>
  </fonts>
  <fills count="11">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1B365D"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEFF6FF"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F275C"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFBEB"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF2F2"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF0F6FF"/></patternFill></fill>
  </fills>
  <borders count="8">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFEDF2F7"/></left>
      <right style="thin"><color rgb="FFEDF2F7"/></right>
      <top style="thin"><color rgb="FFE2E8F0"/></top>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="medium"><color rgb="FF1B365D"/></top>
      <bottom style="double"><color rgb="FF1B365D"/></bottom>
    </border>
    <border>
      <bottom style="medium"><color rgb="FF3B82F6"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FF335C99"/></left>
      <right style="thin"><color rgb="FF335C99"/></right>
      <top style="thin"><color rgb="FF1B365D"/></top>
      <bottom style="medium"><color rgb="FF0F275C"/></bottom>
    </border>
    <border>
      <top style="thin"><color rgb="FFE2E8F0"/></top>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
    </border>
    <border>
      <left style="thin"><color rgb="FFBFDBFE"/></left>
      <right style="thin"><color rgb="FFBFDBFE"/></right>
      <top style="medium"><color rgb="FF1D4ED8"/></top>
    </border>
    <border>
      <left style="thin"><color rgb="FFBFDBFE"/></left>
      <right style="thin"><color rgb="FFBFDBFE"/></right>
      <bottom style="thin"><color rgb="FF93C5FD"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="29">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="5" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" indent="1"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" indent="1" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" indent="1" wrapText="1"/>
    </xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" indent="1"/>
    </xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" indent="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" indent="1" wrapText="1"/>
    </xf>
    <xf numFmtId="166" fontId="9" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" indent="1"/>
    </xf>
    <xf numFmtId="164" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" indent="1"/>
    </xf>
    <xf numFmtId="166" fontId="9" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" indent="1"/>
    </xf>
    <xf numFmtId="165" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" indent="1"/>
    </xf>
    <xf numFmtId="164" fontId="3" fillId="4" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" indent="1"/>
    </xf>
    <xf numFmtId="166" fontId="3" fillId="4" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" indent="1"/>
    </xf>
    <xf numFmtId="165" fontId="3" fillId="4" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" indent="1"/>
    </xf>
    <xf numFmtId="0" fontId="4" fillId="3" borderId="5" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" indent="1" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="5" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="6" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="7" fillId="9" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="8" fillId="3" borderId="5" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" indent="1" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="10" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" indent="1"/>
    </xf>
    <xf numFmtId="167" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" indent="1"/>
    </xf>
    <xf numFmtId="0" fontId="11" fillId="10" borderId="6" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="12" fillId="10" borderId="7" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="13" fillId="4" borderId="5" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" indent="1" wrapText="1"/>
    </xf>
    <xf numFmtId="167" fontId="3" fillId="4" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" indent="1"/>
    </xf>
  </cellXfs>
</styleSheet>`;
}

function resolveDataCellStyle(col: XlsxColumn, isZebra: boolean, numericValue?: number): number {
  if (col.type === 'currency') return isZebra ? 10 : 8;
  if (col.type === 'percent') return isZebra ? 11 : 6;
  if (col.type === 'number') {
    if (shouldCenterColumn(col)) return isZebra ? 22 : 21;
    if (typeof numericValue === 'number' && !Number.isInteger(numericValue)) {
      return isZebra ? 24 : 23;
    }
    return isZebra ? 9 : 5;
  }
  if (shouldCenterColumn(col)) return isZebra ? 22 : 21;
  return isZebra ? 3 : 4;
}

function resolveSummaryCellStyle(col: XlsxColumn, numericValue?: number): number {
  if (col.type === 'currency') return 13;
  if (col.type === 'percent') return 14;
  if (col.type === 'number') {
    if (typeof numericValue === 'number' && !Number.isInteger(numericValue)) {
      return 28;
    }
    return 12;
  }
  return 7;
}

function estimateWrappedLines(text: string, colWidthChars: number): number {
  if (!text) return 1;
  const usableChars = Math.max(8, Math.floor(colWidthChars * 0.92) - 2);
  return text
    .split(/\r?\n/)
    .reduce((sum, seg) => sum + Math.max(1, Math.ceil(seg.length / usableChars)), 0);
}

function groupMetadataLines(metadata: Array<{ label: string; value: string }>): string[] {
  const lines: string[] = [];
  let currentGroup: string[] = [];
  for (const m of metadata) {
    const entry = `${m.label}: ${m.value}`;
    if (entry.length > 75) {
      if (currentGroup.length > 0) {
        lines.push(currentGroup.join('   ·   '));
        currentGroup = [];
      }
      lines.push(entry);
      continue;
    }
    currentGroup.push(entry);
    const joinedLen = currentGroup.join('   ·   ').length;
    if (currentGroup.length >= 3 || joinedLen > 125) {
      lines.push(currentGroup.join('   ·   '));
      currentGroup = [];
    }
  }
  if (currentGroup.length > 0) {
    lines.push(currentGroup.join('   ·   '));
  }
  return lines;
}

function renderFormulaCellXml(
  cellRef: string,
  styleId: number,
  formula: string,
  cachedValue?: number | string | null,
): string {
  const cleanFormula = formula.replace(/^=/, '');
  if (typeof cachedValue === 'number' && Number.isFinite(cachedValue)) {
    return `<c r="${cellRef}" s="${styleId}"><f>${escapeXml(cleanFormula)}</f><v>${cachedValue}</v></c>`;
  }
  return `<c r="${cellRef}" s="${styleId}"><f>${escapeXml(cleanFormula)}</f></c>`;
}

function buildSheetXml(
  sheet: XlsxSheet,
  sheetIndex: number,
): { xml: string; headerRowIndex: number } {
  let currentRow = 1;
  const rowsXml: string[] = [];
  const mergeRefs: string[] = [];

  const colCount = Math.max(1, sheet.columns.length);
  const lastColLetter = colToLetter(colCount - 1);
  const colLetters: Record<string, string> = {};
  sheet.columns.forEach((col, idx) => {
    colLetters[col.key] = colToLetter(idx);
  });

  // Pre-compute column widths so dynamic row heights know exact text wrapping boundaries
  const colWidths = sheet.columns.map((col) => {
    let maxLen = col.header.length;
    for (let r = 0; r < Math.min(sheet.rows.length, 250); r++) {
      const rawVal = sheet.rows[r]?.[col.key];
      const val = isFormulaCell(rawVal) ? rawVal.value : rawVal;
      if (val != null) {
        const strLen =
          col.type === 'currency' && typeof val === 'number'
            ? `${Math.round(val).toLocaleString('en-US')} ₫`.length
            : String(val).length;
        if (strLen > maxLen) maxLen = strLen;
      }
    }
    const minW = col.type === 'currency' ? 18 : col.type === 'percent' ? 13 : 9;
    return Math.min(58, Math.max(col.width || minW, Math.min(maxLen + 4, 48)));
  });
  const totalTableChars = colWidths.reduce((sum, w) => sum + w, 0);

  const colsXml = [
    '<cols>',
    ...colWidths.map(
      (autoWidth, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${autoWidth}" customWidth="1"/>`,
    ),
    '</cols>',
  ];

  // 1. Executive Deep-Navy Title Banner (merged full table width)
  if (sheet.title) {
    const bannerCells = sheet.columns
      .map((_, idx) => {
        const ref = `${colToLetter(idx)}${currentRow}`;
        if (idx === 0) {
          return `<c r="${ref}" s="1" t="inlineStr"><is><t>${escapeXml(sheet.title)}</t></is></c>`;
        }
        return `<c r="${ref}" s="1"/>`;
      })
      .join('');
    rowsXml.push(`<row r="${currentRow}" ht="34" customHeight="1">${bannerCells}</row>`);
    if (colCount > 1) {
      mergeRefs.push(`A${currentRow}:${lastColLetter}${currentRow}`);
    }
    currentRow++;
  }

  // 1b. Executive Subtitle Strip (merged cleanly if provided)
  if (sheet.subtitle) {
    const subCells = sheet.columns
      .map((_, idx) => {
        const ref = `${colToLetter(idx)}${currentRow}`;
        if (idx === 0) {
          return `<c r="${ref}" s="27" t="inlineStr"><is><t>${escapeXml(sheet.subtitle)}</t></is></c>`;
        }
        return `<c r="${ref}" s="27"/>`;
      })
      .join('');
    const subLines = estimateWrappedLines(sheet.subtitle, Math.max(40, totalTableChars));
    const subHt = Math.min(46, Math.max(21, subLines * 14 + 7));
    rowsXml.push(`<row r="${currentRow}" ht="${subHt}" customHeight="1">${subCells}</row>`);
    if (colCount > 1) {
      mergeRefs.push(`A${currentRow}:${lastColLetter}${currentRow}`);
    }
    currentRow++;
  }

  // 2. Metadata Strip (compact horizontal grouping so header stays uncluttered)
  if (sheet.metadata && sheet.metadata.length > 0) {
    const groupedLines = groupMetadataLines(sheet.metadata);
    for (const metaText of groupedLines) {
      const metaCells = sheet.columns
        .map((_, idx) => {
          const ref = `${colToLetter(idx)}${currentRow}`;
          if (idx === 0) {
            return `<c r="${ref}" s="15" t="inlineStr"><is><t>${escapeXml(metaText)}</t></is></c>`;
          }
          return `<c r="${ref}" s="15"/>`;
        })
        .join('');
      const metaLines = estimateWrappedLines(metaText, Math.max(40, totalTableChars));
      const metaHt = Math.min(48, Math.max(20, metaLines * 14 + 6));
      rowsXml.push(`<row r="${currentRow}" ht="${metaHt}" customHeight="1">${metaCells}</row>`);
      if (colCount > 1) {
        mergeRefs.push(`A${currentRow}:${lastColLetter}${currentRow}`);
      }
      currentRow++;
    }
  }

  // 3. Executive KPI Summary Strip (2-tier Card layout: subtle uppercase label top + prominent value bottom)
  if (sheet.kpiSummary && sheet.kpiSummary.length > 0) {
    rowsXml.push(`<row r="${currentRow}" ht="6" customHeight="1"/>`);
    currentRow++;

    const kpiCount = Math.min(sheet.kpiSummary.length, colCount);
    const spanPerKpi = Math.max(1, Math.floor(colCount / kpiCount));
    const kpiLabelRowNum = currentRow;
    const kpiValRowNum = currentRow + 1;
    const kpiLabelCells: string[] = [];
    const kpiValCells: string[] = [];

    for (let k = 0; k < kpiCount; k++) {
      const startCol = k * spanPerKpi;
      if (startCol >= colCount) break;
      const endCol = k === kpiCount - 1 ? colCount - 1 : Math.min(colCount - 1, startCol + spanPerKpi - 1);
      const kpi = sheet.kpiSummary[k];
      const labelText = kpi.label.toUpperCase();
      const valText =
        typeof kpi.value === 'number' && Number.isFinite(kpi.value)
          ? kpi.value.toLocaleString('vi-VN')
          : String(kpi.value ?? '—');

      for (let c = startCol; c <= endCol; c++) {
        const lblRef = `${colToLetter(c)}${kpiLabelRowNum}`;
        const valRef = `${colToLetter(c)}${kpiValRowNum}`;
        if (c === startCol) {
          kpiLabelCells.push(`<c r="${lblRef}" s="25" t="inlineStr"><is><t>${escapeXml(labelText)}</t></is></c>`);
          kpiValCells.push(`<c r="${valRef}" s="26" t="inlineStr"><is><t>${escapeXml(valText)}</t></is></c>`);
        } else {
          kpiLabelCells.push(`<c r="${lblRef}" s="25"/>`);
          kpiValCells.push(`<c r="${valRef}" s="26"/>`);
        }
      }
      if (endCol > startCol) {
        mergeRefs.push(`${colToLetter(startCol)}${kpiLabelRowNum}:${colToLetter(endCol)}${kpiLabelRowNum}`);
        mergeRefs.push(`${colToLetter(startCol)}${kpiValRowNum}:${colToLetter(endCol)}${kpiValRowNum}`);
      }
    }
    rowsXml.push(`<row r="${kpiLabelRowNum}" ht="18" customHeight="1">${kpiLabelCells.join('')}</row>`);
    rowsXml.push(`<row r="${kpiValRowNum}" ht="25" customHeight="1">${kpiValCells.join('')}</row>`);
    currentRow += 2;
  }

  // Compact breathing row before main table
  rowsXml.push(`<row r="${currentRow}" ht="8" customHeight="1"/>`);
  currentRow++;

  const headerRowIndex = currentRow;

  // 4. Table Header Row (#1B365D, Bold White, auto-height for wrapped labels)
  let maxHeaderLines = 1;
  const headerCells = sheet.columns
    .map((col, idx) => {
      const colLetter = colToLetter(idx);
      const headerLines = estimateWrappedLines(col.header, colWidths[idx]);
      if (headerLines > maxHeaderLines) maxHeaderLines = headerLines;
      return `<c r="${colLetter}${headerRowIndex}" s="2" t="inlineStr"><is><t>${escapeXml(col.header)}</t></is></c>`;
    })
    .join('');

  const headerHt = Math.min(44, Math.max(28, maxHeaderLines * 14 + 10));
  rowsXml.push(`<row r="${headerRowIndex}" ht="${headerHt}" customHeight="1">${headerCells}</row>`);
  currentRow++;

  const firstDataRow = currentRow;

  // 5. Data Rows (dynamic height, subtle zebra striping, currency/percent/decimal formatting, semantic badges & live formulas)
  sheet.rows.forEach((row, rowIdx) => {
    const isZebra = rowIdx % 2 === 1;
    const rowNum = currentRow;
    let maxRowLines = 1;

    const cells = sheet.columns
      .map((col, colIdx) => {
        const colLetter = colToLetter(colIdx);
        const cellRef = `${colLetter}${rowNum}`;
        const rawVal = row[col.key];
        const baseStyle = resolveDataCellStyle(col, isZebra);

        // Explicit formula object in cell data
        if (isFormulaCell(rawVal)) {
          return renderFormulaCellXml(cellRef, baseStyle, rawVal.formula, rawVal.value);
        }

        // Column-level formula generator (e.g. CTR, CPC, CPL, Win Rate)
        if (col.rowFormula) {
          const generatedFormula = col.rowFormula({ rowNum, colLetters });
          if (generatedFormula) {
            const cachedNum =
              typeof rawVal === 'number' && Number.isFinite(rawVal)
                ? rawVal
                : rawVal != null && rawVal !== '' && !Number.isNaN(Number(rawVal))
                  ? Number(rawVal)
                  : undefined;
            const formulaStyle = resolveDataCellStyle(col, isZebra, cachedNum);
            return renderFormulaCellXml(cellRef, formulaStyle, generatedFormula, cachedNum);
          }
        }

        if (rawVal == null || rawVal === '') {
          return `<c r="${cellRef}" s="${shouldCenterColumn(col) ? (isZebra ? 22 : 21) : isZebra ? 3 : 4}"/>`;
        }

        if (col.type === 'number' || col.type === 'currency' || col.type === 'percent') {
          const num = typeof rawVal === 'number' ? rawVal : Number(rawVal);
          if (!Number.isNaN(num) && Number.isFinite(num)) {
            const numStyle = resolveDataCellStyle(col, isZebra, num);
            return `<c r="${cellRef}" s="${numStyle}"><v>${num}</v></c>`;
          }
        }

        const strVal = String(rawVal);
        const cellLines = estimateWrappedLines(strVal, colWidths[colIdx]);
        if (cellLines > maxRowLines) maxRowLines = cellLines;

        const semanticStyle = detectSemanticStatusStyle(col.key, strVal);
        const textStyle =
          semanticStyle ?? (shouldCenterColumn(col) ? (isZebra ? 22 : 21) : isZebra ? 3 : 4);
        const sanitized = sanitizeForFormulaInjection(strVal);
        return `<c r="${cellRef}" s="${textStyle}" t="inlineStr"><is><t>${escapeXml(sanitized)}</t></is></c>`;
      })
      .join('');

    const rowHt = Math.min(84, Math.max(22, maxRowLines * 15 + 8));
    rowsXml.push(`<row r="${rowNum}" ht="${rowHt}" customHeight="1">${cells}</row>`);
    currentRow++;
  });

  const lastDataRow = sheet.rows.length > 0 ? currentRow - 1 : headerRowIndex;
  const hasDataRows = sheet.rows.length > 0;

  // 6. Executive Summary / Totals Footer Row (double bottom accounting border + live native Excel SUM / AVG / IFERROR formulas)
  if (sheet.summaryRow) {
    const summaryRowNum = currentRow;
    let maxSummaryLines = 1;
    const summaryCells = sheet.columns
      .map((col, colIdx) => {
        const colLetter = colToLetter(colIdx);
        const cellRef = `${colLetter}${summaryRowNum}`;
        const rawVal = sheet.summaryRow?.[col.key];
        const sumStyle = resolveSummaryCellStyle(col);

        if (isFormulaCell(rawVal)) {
          return renderFormulaCellXml(cellRef, sumStyle, rawVal.formula, rawVal.value);
        }

        // Column-configured summary aggregation formula
        if (hasDataRows && col.summaryAgg && col.summaryAgg !== 'none') {
          let sumFormula: string | null = null;
          if (typeof col.summaryAgg === 'function') {
            sumFormula = col.summaryAgg({
              firstDataRow,
              lastDataRow,
              summaryRowNum,
              colLetters,
            });
          } else if (col.summaryAgg === 'sum') {
            sumFormula = `SUM(${colLetter}${firstDataRow}:${colLetter}${lastDataRow})`;
          } else if (col.summaryAgg === 'avg') {
            sumFormula = `IFERROR(AVERAGE(${colLetter}${firstDataRow}:${colLetter}${lastDataRow}),0)`;
          }
          if (sumFormula) {
            const cachedNum =
              typeof rawVal === 'number' && Number.isFinite(rawVal)
                ? rawVal
                : rawVal != null && rawVal !== '' && !Number.isNaN(Number(rawVal))
                  ? Number(rawVal)
                  : undefined;
            const resolvedSumStyle = resolveSummaryCellStyle(col, cachedNum);
            return renderFormulaCellXml(cellRef, resolvedSumStyle, sumFormula, cachedNum);
          }
        }

        if (rawVal == null || rawVal === '') {
          return `<c r="${cellRef}" s="7"/>`;
        }

        if (col.type === 'number' || col.type === 'currency' || col.type === 'percent') {
          const num = typeof rawVal === 'number' ? rawVal : Number(rawVal);
          if (!Number.isNaN(num) && Number.isFinite(num)) {
            const resolvedSumStyle = resolveSummaryCellStyle(col, num);
            return `<c r="${cellRef}" s="${resolvedSumStyle}"><v>${num}</v></c>`;
          }
        }

        const strVal = String(rawVal);
        const lines = estimateWrappedLines(strVal, colWidths[colIdx]);
        if (lines > maxSummaryLines) maxSummaryLines = lines;
        const sanitized = sanitizeForFormulaInjection(strVal);
        return `<c r="${cellRef}" s="7" t="inlineStr"><is><t>${escapeXml(sanitized)}</t></is></c>`;
      })
      .join('');

    const sumHt = Math.min(48, Math.max(26, maxSummaryLines * 15 + 10));
    rowsXml.push(`<row r="${summaryRowNum}" ht="${sumHt}" customHeight="1">${summaryCells}</row>`);
    currentRow++;
  }

  // 7. Executive Footer Notes (merged cleanly with dynamic height)
  if (sheet.footerNotes && sheet.footerNotes.length > 0) {
    rowsXml.push(`<row r="${currentRow}" ht="8" customHeight="1"/>`);
    currentRow++;
    for (const note of sheet.footerNotes) {
      const noteText = sanitizeForFormulaInjection(note);
      const noteCells = sheet.columns
        .map((_, idx) => {
          const ref = `${colToLetter(idx)}${currentRow}`;
          if (idx === 0) {
            return `<c r="${ref}" s="19" t="inlineStr"><is><t>${escapeXml(noteText)}</t></is></c>`;
          }
          return `<c r="${ref}" s="19"/>`;
        })
        .join('');
      const noteLines = estimateWrappedLines(noteText, Math.max(40, totalTableChars));
      const noteHt = Math.min(60, Math.max(21, noteLines * 14 + 8));
      rowsXml.push(`<row r="${currentRow}" ht="${noteHt}" customHeight="1">${noteCells}</row>`);
      if (colCount > 1) {
        mergeRefs.push(`A${currentRow}:${lastColLetter}${currentRow}`);
      }
      currentRow++;
    }
  }

  const autoFilterXml = `<autoFilter ref="A${headerRowIndex}:${lastColLetter}${lastDataRow}"/>`;
  const mergeCellsXml =
    mergeRefs.length > 0
      ? `<mergeCells count="${mergeRefs.length}">${mergeRefs.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
      : '';

  const rawTabColor = (sheet.tabColor || DEFAULT_TAB_COLORS[sheetIndex % DEFAULT_TAB_COLORS.length])
    .replace(/^#/, '')
    .toUpperCase();
  const tabColorHex = /^[0-9A-F]{6}$/.test(rawTabColor) ? `FF${rawTabColor}` : 'FF1B365D';

  const viewsXml = `
  <sheetViews>
    <sheetView tabSelected="${sheetIndex === 0 ? '1' : '0'}" showGridLines="1" workbookViewId="0">
      <pane ySplit="${headerRowIndex}" topLeftCell="A${firstDataRow}" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>`;

  const pageSetupXml = `
  <pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.25" footer="0.25"/>
  <pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
  <headerFooter>
    <oddFooter>&amp;LToàn Trung CRM&amp;RTrang &amp;P / &amp;N</oddFooter>
  </headerFooter>`;

  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><tabColor rgb="${tabColorHex}"/><pageSetUpPr fitToPage="1"/></sheetPr>
  ${viewsXml}
  ${colsXml.join('')}
  <sheetData>
    ${rowsXml.join('\n    ')}
  </sheetData>
  ${autoFilterXml}
  ${mergeCellsXml}
  ${pageSetupXml}
</worksheet>`;

  return { xml, headerRowIndex };
}

export function buildStandardXlsxBuffer(sheets: XlsxSheet[]): Buffer {
  const zip = new ZipArchive();

  const sheetTypes = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  zip.addFile(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheetTypes}
</Types>`
  );

  zip.addFile(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
  );

  const sheetRels = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('');
  const stylesRelId = `rId${sheets.length + 1}`;

  zip.addFile(
    'xl/_rels/workbook.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheetRels}
  <Relationship Id="${stylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
  );

  const builtSheets = sheets.map((sheet, idx) => buildSheetXml(sheet, idx));

  const usedSheetNames = new Set<string>();
  const safeSheetNames: string[] = [];
  const sheetsTag = sheets
    .map((s, i) => {
      const safeName = sanitizeXlsxSheetName(s.name, usedSheetNames);
      safeSheetNames.push(safeName);
      return `<sheet name="${escapeXml(safeName)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`;
    })
    .join('');

  const printTitleDefs = safeSheetNames
    .map((safeName, i) => {
      const headerRow = builtSheets[i].headerRowIndex;
      const formulaSheetRef = safeName.replace(/'/g, "''");
      return `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${escapeXml(formulaSheetRef)}'!$${headerRow}:$${headerRow}</definedName>`;
    })
    .join('');

  const definedNamesXml = printTitleDefs
    ? `\n  <definedNames>\n    ${printTitleDefs}\n  </definedNames>`
    : '';

  zip.addFile(
    'xl/workbook.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${sheetsTag}
  </sheets>${definedNamesXml}
  <calcPr calcId="191029" fullCalcOnLoad="1"/>
</workbook>`
  );

  zip.addFile('xl/styles.xml', buildStylesXml());

  builtSheets.forEach((built, idx) => {
    zip.addFile(`xl/worksheets/sheet${idx + 1}.xml`, built.xml);
  });

  return zip.toBuffer();
}
