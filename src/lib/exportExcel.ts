import * as XLSX from 'xlsx';
import {
  RECAP_COLUMN_HEADERS,
  type DateDisplayFormat,
  type ScheduleRow,
} from '../types/schedule';
import { formatDateShortId, formatDuration, formatTimeDot } from './scheduleParser';
import { buildCategorySummaries, buildCohortSummaries, buildDoctorSummaries } from './summary';

function formatRowForExport(row: ScheduleRow, dateFormat: DateDisplayFormat): (string | number)[] {
  const tanggalValue = dateFormat === 'id' ? formatDateShortId(row.tanggal) : row.tanggal;
  return [
    row.angkatan,
    row.sumberTab,
    row.barisSumber,
    row.topikKegiatan,
    row.kategori || 'LAINNYA',
    tanggalValue,
    formatTimeDot(row.jamMulai),
    formatTimeDot(row.jamSelesai),
    row.waktuMulai,
    row.waktuSelesai,
    row.dokterPengajar,
    row.ruangan,
    row.teksAsli,
  ];
}

export function exportRecapToExcel(
  rows: ScheduleRow[],
  options: {
    fileName?: string;
    dateFormat?: DateDisplayFormat;
  } = {}
): void {
  const { fileName = 'REKAP_MENGAJAR.xlsx', dateFormat = 'iso' } = options;
  const wb = XLSX.utils.book_new();

  // Sheet 1: Exact 12-column recap table
  const recapData: (string | number)[][] = [
    [...RECAP_COLUMN_HEADERS],
    ...rows.map((r) => formatRowForExport(r, dateFormat)),
  ];
  const wsRecap = XLSX.utils.aoa_to_sheet(recapData);
  wsRecap['!cols'] = [
    { wch: 16 }, // ANGKATAN
    { wch: 14 }, // SUMBER TAB
    { wch: 13 }, // BARIS SUMBER
    { wch: 46 }, // TOPIK KEGIATAN
    { wch: 22 }, // KATEGORI
    { wch: 14 }, // TANGGAL
    { wch: 11 }, // JAM MULAI
    { wch: 12 }, // JAM SELESAI
    { wch: 18 }, // WAKTU MULAI
    { wch: 18 }, // WAKTU SELESAI
    { wch: 36 }, // DOKTER PENGAJAR
    { wch: 22 }, // RUANGAN
    { wch: 52 }, // TEKS ASLI
  ];
  wsRecap['!autofilter'] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: Math.max(0, rows.length), c: RECAP_COLUMN_HEADERS.length - 1 },
    }),
  };
  XLSX.utils.book_append_sheet(wb, wsRecap, 'REKAP MENGAJAR');

  // Sheet 2: Summary per Doctor
  const docSummaries = buildDoctorSummaries(rows);
  const docData: (string | number)[][] = [
    [
      'DOKTER PENGAJAR',
      'JUMLAH SESI',
      'TOTAL MENIT',
      'TOTAL DURASI',
      'ANGKATAN',
      'SUMBER TAB',
      'TANGGAL AWAL',
      'TANGGAL AKHIR',
    ],
    ...docSummaries.map((d) => [
      d.dokter,
      d.jumlahSesi,
      d.totalMenit,
      formatDuration(d.totalMenit),
      d.angkatanList.join(', '),
      d.sumberTabList.join(', '),
      d.tanggalPertama,
      d.tanggalTerakhir,
    ]),
  ];
  const wsDoc = XLSX.utils.aoa_to_sheet(docData);
  wsDoc['!cols'] = [
    { wch: 32 },
    { wch: 13 },
    { wch: 13 },
    { wch: 14 },
    { wch: 30 },
    { wch: 24 },
    { wch: 14 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDoc, 'RINGKASAN DOKTER');

  // Sheet 3: Summary per Cohort
  const cohortSummaries = buildCohortSummaries(rows);
  const cohortData: (string | number)[][] = [
    ['ANGKATAN', 'JUMLAH SESI', 'TOTAL MENIT', 'TOTAL DURASI', 'JUMLAH DOKTER', 'SUMBER TAB'],
    ...cohortSummaries.map((c) => [
      c.angkatan,
      c.jumlahSesi,
      c.totalMenit,
      formatDuration(c.totalMenit),
      c.jumlahDokter,
      c.sumberTabList.join(', '),
    ]),
  ];
  const wsCohort = XLSX.utils.aoa_to_sheet(cohortData);
  wsCohort['!cols'] = [
    { wch: 20 },
    { wch: 13 },
    { wch: 13 },
    { wch: 14 },
    { wch: 15 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsCohort, 'RINGKASAN ANGKATAN');

  // Sheet 4: Summary per Category
  const categorySummaries = buildCategorySummaries(rows);
  const categoryData: (string | number)[][] = [
    ['KATEGORI', 'JUMLAH SESI', 'PERSENTASE (%)', 'TOTAL MENIT', 'TOTAL DURASI'],
    ...categorySummaries.map((c) => [
      c.kategori,
      c.jumlahSesi,
      c.persentase,
      c.totalMenit,
      formatDuration(c.totalMenit),
    ]),
  ];
  const wsCat = XLSX.utils.aoa_to_sheet(categoryData);
  wsCat['!cols'] = [
    { wch: 26 },
    { wch: 13 },
    { wch: 15 },
    { wch: 13 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsCat, 'RINGKASAN KATEGORI');

  XLSX.writeFile(wb, fileName);
}

export function exportRecapToCsv(
  rows: ScheduleRow[],
  options: {
    fileName?: string;
    dateFormat?: DateDisplayFormat;
  } = {}
): void {
  const { fileName = 'REKAP_MENGAJAR.csv', dateFormat = 'iso' } = options;
  const escapeCsv = (val: string | number): string => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    RECAP_COLUMN_HEADERS.map(escapeCsv).join(','),
    ...rows.map((r) => formatRowForExport(r, dateFormat).map(escapeCsv).join(',')),
  ];

  // Add UTF-8 BOM so Microsoft Excel reads Indonesian characters cleanly
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildTsvString(rows: ScheduleRow[], dateFormat: DateDisplayFormat = 'iso'): string {
  const sanitize = (val: string | number): string =>
    String(val ?? '').replace(/\t/g, ' ').replace(/\r?\n/g, ' | ');

  const lines = [
    RECAP_COLUMN_HEADERS.join('\t'),
    ...rows.map((r) => formatRowForExport(r, dateFormat).map(sanitize).join('\t')),
  ];
  return lines.join('\n');
}
