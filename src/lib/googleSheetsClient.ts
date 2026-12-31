import * as XLSX from 'xlsx';
import type { SheetInfo } from '../types/schedule';
import { isRecommendedScheduleSheet } from './scheduleParser';

interface GridRange {
  startRowIndex?: number;
  endRowIndex?: number;
  startColumnIndex?: number;
  endColumnIndex?: number;
}

interface CellData {
  formattedValue?: string;
}

interface RowData {
  values?: CellData[];
}

interface SheetGridData {
  startRow?: number;
  startColumn?: number;
  rowData?: RowData[];
}

interface GoogleSheet {
  properties?: {
    title?: string;
    sheetId?: number;
    gridProperties?: {
      rowCount?: number;
      columnCount?: number;
    };
  };
  merges?: GridRange[];
  data?: SheetGridData[];
}

interface GoogleSpreadsheetResponse {
  properties?: {
    title?: string;
  };
  sheets?: GoogleSheet[];
}

export class SheetsAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SheetsAuthError';
  }
}

export function extractSpreadsheetIdFromUrl(rawUrl: string): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'docs.google.com') {
      return null;
    }
    const match = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9-_]{15,120})(?:\/|$)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

function quoteA1SheetName(title: string): string {
  const escaped = title.replace(/'/g, "''");
  return `'${escaped}'`;
}

/**
 * Convert a Google Sheets API v4 Sheet object (with formatted values and merges)
 * into a SheetJS WorkSheet so the existing merged-cell schedule parser runs identically.
 */
function convertGoogleSheetToWorkSheet(sheet: GoogleSheet): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = {};
  let maxR = 0;
  let maxC = 0;
  let hasCell = false;

  const gridDataList = sheet.data ?? [];
  for (const grid of gridDataList) {
    const rowOffset = grid.startRow ?? 0;
    const colOffset = grid.startColumn ?? 0;
    const rows = grid.rowData ?? [];

    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const cells = rows[rIdx]?.values ?? [];
      const r = rowOffset + rIdx;
      for (let cIdx = 0; cIdx < cells.length; cIdx++) {
        const val = cells[cIdx]?.formattedValue;
        if (val === undefined || val === null || val === '') continue;
        const c = colOffset + cIdx;
        const addr = XLSX.utils.encode_cell({ r, c });
        ws[addr] = {
          t: 's',
          v: val,
          w: val,
        };
        hasCell = true;
        if (r > maxR) maxR = r;
        if (c > maxC) maxC = c;
      }
    }
  }

  const merges: XLSX.Range[] = [];
  for (const m of sheet.merges ?? []) {
    const sr = m.startRowIndex ?? 0;
    const er = Math.max(sr, (m.endRowIndex ?? sr + 1) - 1);
    const sc = m.startColumnIndex ?? 0;
    const ec = Math.max(sc, (m.endColumnIndex ?? sc + 1) - 1);
    merges.push({
      s: { r: sr, c: sc },
      e: { r: er, c: ec },
    });
    if (er > maxR) maxR = er;
    if (ec > maxC) maxC = ec;
  }

  if (merges.length > 0) {
    ws['!merges'] = merges;
  }

  if (hasCell || merges.length > 0) {
    ws['!ref'] = XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: maxR, c: maxC },
    });
  }

  return ws;
}

/**
 * Fetch spreadsheet title and all tab metadata, then load full grid data & merges
 * for the requested tabs (defaulting to JADWAL I, II, III when available).
 */
export async function fetchGoogleSheetWithToken(
  url: string,
  accessToken: string,
  preferredTabNames?: string[]
): Promise<{
  workbook: XLSX.WorkBook;
  title: string;
  spreadsheetId: string;
  fetchedTabNames: string[];
  sheetInfos: SheetInfo[];
}> {
  const spreadsheetId = extractSpreadsheetIdFromUrl(url);
  if (!spreadsheetId) {
    throw new Error(
      'Link tidak valid. Gunakan link Google Sheets lengkap (contoh: https://docs.google.com/spreadsheets/d/.../edit).'
    );
  }

  // Step 1: Fetch metadata (never hardcode tab names)
  const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=properties.title,sheets(properties(sheetId,title,gridProperties))`;

  const metaRes = await fetch(metaUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (metaRes.status === 401) {
    throw new SheetsAuthError('Sesi akses Google telah berakhir. Silakan masuk kembali.');
  }
  if (metaRes.status === 403) {
    throw new Error(
      'Akun Anda belum memiliki akses lihat ke spreadsheet ini, atau izin membaca Google Sheets belum diberikan.'
    );
  }
  if (metaRes.status === 404) {
    throw new Error('Spreadsheet tidak ditemukan. Periksa kembali link yang dimasukkan.');
  }
  if (!metaRes.ok) {
    throw new Error(`Gagal membaca metadata spreadsheet (status ${metaRes.status}).`);
  }

  const meta = (await metaRes.json()) as GoogleSpreadsheetResponse;
  const title = meta.properties?.title?.trim() || `Google Sheets (${spreadsheetId.slice(0, 10)}…)`;
  const allSheetMeta = meta.sheets ?? [];
  const allTitles = allSheetMeta
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));

  if (allTitles.length === 0) {
    throw new Error('Spreadsheet tidak memiliki tab yang dapat dibaca.');
  }

  // Decide which tabs to load grid data for immediately (recommended JADWAL I/II/III, or preferred)
  const validPreferred = (preferredTabNames ?? []).filter((t) => allTitles.includes(t));
  const recommended = allTitles.filter((t) => isRecommendedScheduleSheet(t));
  const tabsToLoad =
    validPreferred.length > 0
      ? validPreferred
      : recommended.length > 0
        ? recommended
        : allTitles.slice(0, 3);

  // Step 2: Fetch grid values + exact merge coordinates for target tabs
  const params = new URLSearchParams();
  for (const tabName of tabsToLoad) {
    params.append('ranges', quoteA1SheetName(tabName));
  }
  params.set(
    'fields',
    'properties.title,sheets(properties.title,merges,data(startRow,startColumn,rowData.values.formattedValue))'
  );

  const dataUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?${params.toString()}`;

  const dataRes = await fetch(dataUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (dataRes.status === 401) {
    throw new SheetsAuthError('Sesi akses Google telah berakhir. Silakan masuk kembali.');
  }
  if (!dataRes.ok) {
    throw new Error(`Gagal mengambil isi tab spreadsheet (status ${dataRes.status}).`);
  }

  const gridPayload = (await dataRes.json()) as GoogleSpreadsheetResponse;
  const loadedSheetsMap = new Map<string, XLSX.WorkSheet>();
  for (const s of gridPayload.sheets ?? []) {
    const sTitle = s.properties?.title;
    if (sTitle) {
      loadedSheetsMap.set(sTitle, convertGoogleSheetToWorkSheet(s));
    }
  }

  // Build full metadata list separately so long-named ignored tabs (>31 chars) never crash SheetJS
  const sheetInfos = allSheetMeta
    .map((s) => {
      const sTitle = s.properties?.title;
      if (!sTitle) return null;
      return {
        name: sTitle,
        recommended: isRecommendedScheduleSheet(sTitle),
        rowCount: s.properties?.gridProperties?.rowCount ?? 0,
        colCount: s.properties?.gridProperties?.columnCount ?? 0,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  // Assemble workbook ONLY with the fetched target tabs, bypassing XLSX 31-char error for safety
  const wb: XLSX.WorkBook = {
    SheetNames: [],
    Sheets: {},
  };
  for (const tabName of tabsToLoad) {
    const loadedWs = loadedSheetsMap.get(tabName);
    if (!loadedWs) continue;
    wb.SheetNames.push(tabName);
    wb.Sheets[tabName] = loadedWs;
  }

  return {
    workbook: wb,
    title,
    spreadsheetId,
    fetchedTabNames: tabsToLoad,
    sheetInfos,
  };
}
