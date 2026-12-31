export interface ScheduleRow {
  id: string;
  angkatan: string;
  angkatanFull: string;
  sumberTab: string;
  barisSumber: string;
  barisMulai: number;
  barisSelesai: number;
  topikKegiatan: string;
  tanggal: string; // YYYY-MM-DD or raw fallback
  tanggalLabel: string; // e.g., "Senin, 14 September 2026"
  jamMulai: string; // HH:mm
  jamSelesai: string; // HH:mm
  waktuMulai: string; // YYYY-MM-DD HH:mm
  waktuSelesai: string; // YYYY-MM-DD HH:mm
  durasiMenit: number;
  dokterPengajar: string;
  dokterList: string[];
  ruangan: string;
  teksAsli: string;
  catatan: string;
  needsReview: boolean;
  reviewReason?: string;
}

export interface SheetInfo {
  name: string;
  recommended: boolean;
  rowCount: number;
  colCount: number;
}

export interface SheetParseSummary {
  sheetName: string;
  rowsExtracted: number;
  reviewCount: number;
  detectedAngkatan: string[];
  warnings: string[];
}

export interface DoctorSummary {
  dokter: string;
  jumlahSesi: number;
  totalMenit: number;
  angkatanList: string[];
  sumberTabList: string[];
  tanggalPertama: string;
  tanggalTerakhir: string;
}

export interface CohortSummary {
  angkatan: string;
  jumlahSesi: number;
  totalMenit: number;
  jumlahDokter: number;
  sumberTabList: string[];
}

export type DisplayMode = 'per_kegiatan' | 'per_dokter';
export type DateDisplayFormat = 'iso' | 'id';
export type ActiveTab = 'rekap' | 'ringkasan' | 'sumber';

export const RECAP_COLUMN_HEADERS = [
  'ANGKATAN',
  'SUMBER TAB',
  'BARIS SUMBER',
  'TOPIK KEGIATAN',
  'TANGGAL',
  'JAM MULAI',
  'JAM SELESAI',
  'WAKTU MULAI',
  'WAKTU SELESAI',
  'DOKTER PENGAJAR',
  'RUANGAN',
  'TEKS ASLI',
] as const;
