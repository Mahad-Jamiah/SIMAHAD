import ExcelJS from 'exceljs';

export interface ExcelColumnSpec {
  header: string;
  key: string;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  align?: 'left' | 'center' | 'right';
  wrapText?: boolean;
  numFmt?: string;
  highlightImprovement?: boolean;
  highlightPassStatus?: boolean;
}

export interface ExcelSheetSpec {
  name: string;
  title: string;
  subtitle?: string;
  institutionHeader?: string;
  columns: ExcelColumnSpec[];
  rows: Record<string, string | number | null | undefined>[];
  summaryRow?: Record<string, string | number | null | undefined>;
  landscape?: boolean;
}

export interface StyledWorkbookOptions {
  fileName: string;
  sheets: ExcelSheetSpec[];
}

const DEFAULT_INSTITUTION_HEADER = 'UPT. MA’HAD AL-JAMI’AH — UNIVERSITAS ISLAM NEGERI KENDARI';

function sanitizeSheetName(raw: string): string {
  const cleaned = raw.replace(/[\\/*?:[\]]/g, ' ').replace(/\s{2,}/g, ' ').trim();
  return (cleaned || 'Data').slice(0, 31);
}

function estimateColumnWidth(col: ExcelColumnSpec, rows: Record<string, unknown>[]): number {
  if (typeof col.width === 'number') return col.width;
  const headerLen = col.header.length + 4;
  let maxLen = headerLen;
  for (const r of rows) {
    const val = r[col.key];
    if (val === null || val === undefined) continue;
    const lines = String(val).split('\n');
    for (const line of lines) {
      if (line.length + 3 > maxLen) maxLen = line.length + 3;
    }
  }
  const minW = col.minWidth ?? 10;
  const maxW = col.maxWidth ?? 44;
  return Math.max(minW, Math.min(maxW, maxLen));
}

function estimateRowHeight(
  row: Record<string, unknown>,
  columns: ExcelColumnSpec[],
  widths: number[]
): number {
  let maxLines = 1;
  columns.forEach((col, idx) => {
    const raw = row[col.key];
    if (raw === null || raw === undefined) return;
    const text = String(raw);
    const colW = Math.max(8, widths[idx] - 2);
    const explicitLines = text.split('\n');
    let lineCount = 0;
    for (const part of explicitLines) {
      lineCount += Math.max(1, Math.ceil(part.length / colW));
    }
    if (lineCount > maxLines) maxLines = lineCount;
  });
  return Math.min(96, Math.max(21, maxLines * 15 + 6));
}

export async function buildStyledExcelWorkbook(sheets: ExcelSheetSpec[]): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIMA’HAD UPT. Ma’had Al-Jami’ah UIN Kendari';
  wb.created = new Date();
  wb.modified = new Date();

  const usedNames = new Set<string>();

  for (const spec of sheets) {
    let sheetName = sanitizeSheetName(spec.name);
    let suffix = 2;
    while (usedNames.has(sheetName)) {
      sheetName = sanitizeSheetName(`${spec.name.slice(0, 27)} ${suffix++}`);
    }
    usedNames.add(sheetName);

    const ws = wb.addWorksheet(sheetName, {
      views: [{ state: 'frozen', ySplit: 5, showGridLines: true }],
      pageSetup: {
        paperSize: 9, // A4
        orientation: spec.landscape === false ? 'portrait' : 'landscape',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.25, footer: 0.25 },
      },
    });

    const colCount = Math.max(1, spec.columns.length);
    const widths = spec.columns.map((c) => estimateColumnWidth(c, spec.rows));
    ws.columns = spec.columns.map((c, idx) => ({
      key: c.key,
      width: widths[idx],
    }));

    // Row 1: Kop Institusi
    ws.mergeCells(1, 1, 1, colCount);
    const r1 = ws.getRow(1);
    r1.height = 26;
    const c1 = ws.getCell(1, 1);
    c1.value = spec.institutionHeader || DEFAULT_INSTITUTION_HEADER;
    c1.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF093F69' } };
    c1.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEBF5FB' } };

    // Row 2: Judul Laporan / Database
    ws.mergeCells(2, 1, 2, colCount);
    const r2 = ws.getRow(2);
    r2.height = 22;
    const c2 = ws.getCell(2, 1);
    c2.value = spec.title.toUpperCase();
    c2.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF005F99' } };
    c2.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    c2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };

    // Row 3: Metadata / Tanggal Unduhan
    ws.mergeCells(3, 1, 3, colCount);
    const r3 = ws.getRow(3);
    r3.height = 20;
    const nowText = new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Makassar',
    }).format(new Date());
    const c3 = ws.getCell(3, 1);
    c3.value =
      spec.subtitle ||
      `Diekspor melalui SIMA’HAD · ${nowText} WITA · Total Baris: ${spec.rows.length}`;
    c3.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } };
    c3.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    for (let i = 1; i <= colCount; i++) {
      ws.getCell(3, i).border = {
        bottom: { style: 'medium', color: { argb: 'FF093F69' } },
      };
    }

    // Row 4: Pemisah tipis
    ws.getRow(4).height = 8;

    // Row 5: Header Tabel (Navy Bold Putih)
    const headerRow = ws.getRow(5);
    headerRow.height = 28;
    spec.columns.forEach((col, idx) => {
      const cell = headerRow.getCell(idx + 1);
      cell.value = col.header;
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF093F69' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: col.align === 'right' ? 'right' : col.align === 'center' ? 'center' : 'left',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF093F69' } },
        bottom: { style: 'medium', color: { argb: 'FF062C4A' } },
        left: { style: 'thin', color: { argb: 'FF1E5680' } },
        right: { style: 'thin', color: { argb: 'FF1E5680' } },
      };
    });

    // Baris Data (Row 6+)
    const dataRows = spec.rows.length > 0 ? spec.rows : [];
    dataRows.forEach((rowObj, rIdx) => {
      const excelRow = ws.getRow(6 + rIdx);
      excelRow.height = estimateRowHeight(rowObj, spec.columns, widths);
      const isStriped = rIdx % 2 === 1;

      spec.columns.forEach((col, cIdx) => {
        const cell = excelRow.getCell(cIdx + 1);
        const val = rowObj[col.key];
        cell.value = val === undefined || val === null || val === '' ? '-' : val;
        cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
        cell.alignment = {
          vertical: 'middle',
          horizontal: col.align ?? 'left',
          wrapText: col.wrapText !== false,
        };
        if (col.numFmt) {
          cell.numFmt = col.numFmt;
        }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };

        const textVal = String(val ?? '').trim();
        if (col.highlightPassStatus && /^lulus$/i.test(textVal)) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF166534' } };
        } else if (col.highlightPassStatus && /^tidak lulus$/i.test(textVal)) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } };
        } else if (col.highlightImprovement && /meningkat|\+/i.test(textVal)) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF166534' } };
        } else if (isStriped) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        } else {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
        }
      });
    });

    if (dataRows.length === 0) {
      ws.mergeCells(6, 1, 6, colCount);
      const emptyRow = ws.getRow(6);
      emptyRow.height = 24;
      const cell = emptyRow.getCell(1);
      cell.value = 'Belum ada data untuk ditampilkan pada kriteria filter ini.';
      cell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    }

    // Optional Summary Row
    if (spec.summaryRow) {
      const sumIdx = 6 + Math.max(1, dataRows.length);
      const sumRow = ws.getRow(sumIdx);
      sumRow.height = 24;
      spec.columns.forEach((col, cIdx) => {
        const cell = sumRow.getCell(cIdx + 1);
        const val = spec.summaryRow?.[col.key];
        cell.value = val ?? '';
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF093F69' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
        cell.alignment = {
          vertical: 'middle',
          horizontal: col.align ?? 'left',
          wrapText: true,
        };
        cell.border = {
          top: { style: 'medium', color: { argb: 'FF093F69' } },
          bottom: { style: 'double', color: { argb: 'FF093F69' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
      });
    }

    // Aktifkan AutoFilter pada header tabel
    if (dataRows.length > 0) {
      ws.autoFilter = {
        from: { row: 5, column: 1 },
        to: { row: 5 + dataRows.length, column: colCount },
      };
    }

    // Ulangi kop & header tabel saat dicetak multi-halaman
    ws.pageSetup.printTitlesRow = '1:5';
  }

  return wb;
}

export async function exportStyledExcelWorkbook(options: StyledWorkbookOptions): Promise<void> {
  const wb = await buildStyledExcelWorkbook(options.sheets);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = options.fileName.endsWith('.xlsx') ? options.fileName : `${options.fileName}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Ekspor template import Excel yang rapi (baris 1 tetap header kolom langsung agar kompatibel
 * saat diunggah ulang pada fitur Import Massal).
 */
export async function exportStyledTemplateExcel(options: {
  fileName: string;
  sheetName: string;
  columns: ExcelColumnSpec[];
  rows: Record<string, string | number | null | undefined>[];
}): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIMA’HAD UPT. Ma’had Al-Jami’ah UIN Kendari';
  const ws = wb.addWorksheet(sanitizeSheetName(options.sheetName), {
    views: [{ state: 'frozen', ySplit: 1, showGridLines: true }],
  });
  const widths = options.columns.map((c) => estimateColumnWidth(c, options.rows));
  ws.columns = options.columns.map((c, idx) => ({
    header: c.header,
    key: c.key,
    width: widths[idx],
  }));

  const headerRow = ws.getRow(1);
  headerRow.height = 24;
  options.columns.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF093F69' } };
    cell.alignment = { vertical: 'middle', horizontal: col.align ?? 'left' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF093F69' } },
      bottom: { style: 'medium', color: { argb: 'FF062C4A' } },
      left: { style: 'thin', color: { argb: 'FF1E5680' } },
      right: { style: 'thin', color: { argb: 'FF1E5680' } },
    };
  });

  options.rows.forEach((rowObj, rIdx) => {
    const row = ws.addRow(rowObj);
    row.height = 21;
    options.columns.forEach((col, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
      cell.alignment = { vertical: 'middle', horizontal: col.align ?? 'left' };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: rIdx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF' },
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = options.fileName.endsWith('.xlsx') ? options.fileName : `${options.fileName}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function escapeCsvCell(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportCleanCsvFile(
  fileName: string,
  columns: Pick<ExcelColumnSpec, 'header' | 'key'>[],
  rows: Record<string, string | number | null | undefined>[]
): void {
  const headerLine = columns.map((c) => escapeCsvCell(c.header)).join(',');
  const bodyLines = rows.map((r) =>
    columns.map((c) => escapeCsvCell(r[c.key] ?? '')).join(',')
  );
  // UTF-8 BOM agar Microsoft Excel Indonesia langsung membaca karakter Arab/kutip dengan rapi
  const content = '\uFEFF' + [headerLine, ...bodyLines].join('\r\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
