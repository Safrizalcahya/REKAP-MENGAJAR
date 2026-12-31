import { formatDateId, parseActivityCell } from '../lib/scheduleParser';
import type { ScheduleRow, SheetParseSummary } from '../types/schedule';

interface RawSampleCell {
  sumberTab: string;
  angkatanFull: string;
  startRow: number;
  endRow: number;
  isoDate: string;
  start: string;
  end: string;
  rawText: string;
}

/**
 * Real sample rows transcribed directly from the uploaded JADWAL I, JADWAL II,
 * and JADWAL III screenshots so users can immediately preview the exact detailing.
 */
const SAMPLE_CELLS: RawSampleCell[] = [
  // JADWAL I — Senin, 14 September 2026
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'KARDIOVASKULER / Angkatan 2024',
    startRow: 2,
    endRow: 2,
    isoDate: '2026-09-14',
    start: '07:00',
    end: '07:50',
    rawText: 'COR-KP-00\nKuliah Pengantar - dr Dhuhita',
  },
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'KBE / Angkatan 2026 / IBD 1_minggu 3 / Angkatan 2026',
    startRow: 3,
    endRow: 5,
    isoDate: '2026-09-14',
    start: '07:50',
    end: '10:20',
    rawText:
      'KBE-KP-01\nKuliah Interaktif (2 × 50 menit)\nOrientasi mata kuliah, kontrak belajar, pengenalan RPS, Prinsip Adult Learning, Self-Directed Learning, Sistem pembelajaran di Fakultas Kedokteran.\ndr. Shandy / K.3.3',
  },
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'MDP-DDT / Angkatan 2025',
    startRow: 3,
    endRow: 3,
    isoDate: '2026-09-14',
    start: '07:50',
    end: '08:40',
    rawText: 'MDP-KP-00\nPengantar Blok / dr. Maria Ulfah (ONLINE)',
  },
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'MDP-DDT / Angkatan 2025',
    startRow: 4,
    endRow: 5,
    isoDate: '2026-09-14',
    start: '08:40',
    end: '10:20',
    rawText:
      'MDP-TUT-01\nTutorial 2: Bakteriologi Dasar / dr. Lely, dr. Cynthia, dr. Arief, dr. Femilia, dr. Monica (Tutorial 3,4,5,6,7)',
  },
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'KARDIOVASKULER / Angkatan 2024',
    startRow: 4,
    endRow: 5,
    isoDate: '2026-09-14',
    start: '08:40',
    end: '10:20',
    rawText: 'COR-KP-ANAT-01\nKuliah pakar: anatomi & embriologi sistem kardiovaskular/ dr. Dhuhita/ K.3.7',
  },
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'PSIKATRI - SISTEM INDRA / Angkatan 2023',
    startRow: 4,
    endRow: 5,
    isoDate: '2026-09-14',
    start: '08:40',
    end: '10:20',
    rawText: 'PSY-KP-00 Kuliah Pengantar Blok Psikiatri / dr. Rahel (online)',
  },
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'KBE / Angkatan 2026 / IBD 1_minggu 3 / Angkatan 2026',
    startRow: 6,
    endRow: 7,
    isoDate: '2026-09-14',
    start: '10:20',
    end: '12:00',
    rawText: 'PTI-KP-01\nPengantar Teknologi Informasi / WILDANIL GHOZI, M.Kom (K.3.7)',
  },
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'MDP-DDT / Angkatan 2025',
    startRow: 6,
    endRow: 7,
    isoDate: '2026-09-14',
    start: '10:20',
    end: '12:00',
    rawText: 'PIKM-KP-01 Kuliah Pengantar / dr. Rahel (Online)',
  },
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'KARDIOVASKULER / Angkatan 2024',
    startRow: 6,
    endRow: 7,
    isoDate: '2026-09-14',
    start: '10:20',
    end: '12:00',
    rawText: 'COR-TUT-01\nTutorial 1.1: Hipertensi / dr. Ayu (R. Tutorial 1)',
  },
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'KARDIOVASKULER / Angkatan 2024',
    startRow: 9,
    endRow: 10,
    isoDate: '2026-09-14',
    start: '13:00',
    end: '14:40',
    rawText: 'COR-KP-INT-02\nKuliah pakar: Hipertensi & penyakit jantung hipertensi/ dr. Hakam, Sp.PD / K.3.3',
  },
  // JADWAL I — Selasa, 15 September 2026
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'MDP-DDT / Angkatan 2025',
    startRow: 15,
    endRow: 16,
    isoDate: '2026-09-15',
    start: '07:00',
    end: '08:40',
    rawText: 'MDP-KP-MK-04\nKuliah Pencegahan dan Pengendalian Infeksi / dr. Benny Lumban Radja, Sp.MK (K.3.3)',
  },
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'KBE / Angkatan 2026 / IBD 1_minggu 3 / Angkatan 2026',
    startRow: 17,
    endRow: 18,
    isoDate: '2026-09-15',
    start: '08:40',
    end: '10:20',
    rawText:
      'KBE-PT-01\nPenugasan Terstruktur I (2 × 60 menit)\nMenelusuri 10 artikel menggunakan Google Scholar/PubMed, Menyusun sitasi Vancouver, Mengunggah hasil penelusuran melalui LMS / dr. Rahel (K.3.7)',
  },
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'KARDIOVASKULER / Angkatan 2024',
    startRow: 17,
    endRow: 18,
    isoDate: '2026-09-15',
    start: '08:40',
    end: '10:20',
    rawText: 'COR-TUT-01\nTutorial 1.1: Hipertensi / dr. Pujo (Tutorial 5)',
  },
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'PSIKATRI - SISTEM INDRA / Angkatan 2023',
    startRow: 18,
    endRow: 20,
    isoDate: '2026-09-15',
    start: '09:30',
    end: '12:00',
    rawText:
      'PSY-KP-01 Kuliah Pakar: Gangguan tingkah laku (conduct disorder); Speech disorder, tic disorder, eureisis/encopresis, Tourette syndrome / dr. Endang Septiningsih, Sp.KJ (ONLINE)',
  },
  {
    sumberTab: 'JADWAL I',
    angkatanFull: 'KARDIOVASKULER / Angkatan 2024',
    startRow: 25,
    endRow: 26,
    isoDate: '2026-09-15',
    start: '15:30',
    end: '17:10',
    rawText: 'COR-TUT-01 (Mulai jam 16.00)\nTutorial 1.1: Hipertensi / dr. Rikha, (Tutorial 3)',
  },

  // JADWAL II — Senin, 02 November 2026
  {
    sumberTab: 'JADWAL II',
    angkatanFull: 'IBD 1_mgg 4 / IBD 2 / Angkatan 2026',
    startRow: 2,
    endRow: 3,
    isoDate: '2026-11-02',
    start: '07:00',
    end: '08:40',
    rawText: 'IBD1-KP18\nKuliah Fisiologi - Struktur dan Kontraksi Otot / dr.Reza (Online)',
  },
  {
    sumberTab: 'JADWAL II',
    angkatanFull: 'SISTEM INDRA_mgg 6 / SISTEM TRAUMATOLOGI / Angkatan 2023',
    startRow: 2,
    endRow: 3,
    isoDate: '2026-11-02',
    start: '07:00',
    end: '08:40',
    rawText: 'SINDRA-PL-03 PLENO // dr. Pujo, Sp. THT (K.3.7)',
  },
  {
    sumberTab: 'JADWAL II',
    angkatanFull: 'IBD 1_mgg 4 / IBD 2 / Angkatan 2026',
    startRow: 4,
    endRow: 7,
    isoDate: '2026-11-02',
    start: '08:40',
    end: '12:00',
    rawText:
      'IBD1-KK-04\nKK: 1. Inspeksi gait; 2. PF vertebra (cervicalis, thoracalis, lumbalis); 3. ROM pergelangan tangan-bahu-siku-panggul-lutut-pergelangan kaki / dr.Vanessa, dr. Syafinda, dr.Hasna, dr.Fiki, dr.Febriani (KK 5,6,7,8,9)',
  },
  {
    sumberTab: 'JADWAL II',
    angkatanFull: 'SISTEM INDRA_mgg 6 / SISTEM TRAUMATOLOGI / Angkatan 2023',
    startRow: 6,
    endRow: 7,
    isoDate: '2026-11-02',
    start: '10:20',
    end: '12:00',
    rawText: 'SINDRA-TUT-07 Tutorial 1 // dr. Femilia, dr, Adelia (mulai jam 11.000) (Tutorial 3,4)',
  },
  {
    sumberTab: 'JADWAL II',
    angkatanFull: 'RESPIRASI_mgg 2 / SISTEM ENDOKRIN / Angkatan 2024',
    startRow: 11,
    endRow: 12,
    isoDate: '2026-11-02',
    start: '14:40',
    end: '16:20',
    rawText: 'KULIAH PENULISAN ILMIAH - K.3.7 (Dr. Eni Mahawati,dr. Arief, dr. Monica)',
  },
  // JADWAL II — Selasa, 03 November 2026
  {
    sumberTab: 'JADWAL II',
    angkatanFull: 'RESPIRASI_mgg 2 / SISTEM ENDOKRIN / Angkatan 2024',
    startRow: 15,
    endRow: 16,
    isoDate: '2026-11-03',
    start: '07:00',
    end: '08:40',
    rawText:
      'UTBKuliah Pakar: Bronkitis akut, Bronkiolitis akut, Bronkopneumonia, pneumonia aspirasi, Pertusis, Difteri pada dewasa (dr. Sofyan Budi Raharjo, Sp.P (K),FISR) - Teater Gd I Lt 6',
  },
  {
    sumberTab: 'JADWAL II',
    angkatanFull: 'RESPIRASI_mgg 2 / SISTEM ENDOKRIN / Angkatan 2024',
    startRow: 21,
    endRow: 21,
    isoDate: '2026-11-03',
    start: '12:00',
    end: '13:00',
    rawText: 'PENGAMBILAN DATA KUESIONER pk.12.00-12.15',
  },
  {
    sumberTab: 'JADWAL II',
    angkatanFull: 'IBD 1_mgg 4 / IBD 2 / Angkatan 2026',
    startRow: 22,
    endRow: 24,
    isoDate: '2026-11-03',
    start: '13:00',
    end: '15:30',
    rawText: 'IBD1-PR-ANAT-10\nPraktikum Anatomi 3 klp A : osteologi myologi cranium dan truncus / dr. Dhuhita (Lab Anatomi)',
  },
  {
    sumberTab: 'JADWAL II',
    angkatanFull: 'RESPIRASI_mgg 2 / SISTEM ENDOKRIN / Angkatan 2024',
    startRow: 22,
    endRow: 24,
    isoDate: '2026-11-03',
    start: '13:00',
    end: '15:30',
    rawText: 'KK II : Penulisan resep Obat Respirasi, cara menggunakan nebulizer dan inhaler (dr.Shandy, dr.Monica, dr.Maria, dr. Rahel)',
  },

  // JADWAL III — Senin, 21 Desember 2026
  {
    sumberTab: 'JADWAL III',
    angkatanFull: 'TRAUMATOLOGI & KEGAWATDARURATAN MEDIS_mgg 5 / Angkatan 2023',
    startRow: 2,
    endRow: 3,
    isoDate: '2026-12-21',
    start: '07:00',
    end: '08:40',
    rawText: 'KGD-TUT-10\nPertemuan2: Benarkah Hanya Terjatuh? / dr. Rahel- digantikan dr.wilson (Tutorial 3)',
  },
  {
    sumberTab: 'JADWAL III',
    angkatanFull: 'ENDO-METAB-NUTRISI_mgg2 / Angkatan 2024',
    startRow: 2,
    endRow: 3,
    isoDate: '2026-12-21',
    start: '07:00',
    end: '08:40',
    rawText: 'Abses diabetik dan Gangren diabetik / dr. Teguh, Sp.B / Gedung I.6',
  },
  {
    sumberTab: 'JADWAL III',
    angkatanFull: 'ENDO-METAB-NUTRISI_mgg2 / Angkatan 2024',
    startRow: 4,
    endRow: 5,
    isoDate: '2026-12-21',
    start: '08:40',
    end: '10:20',
    rawText: 'Tutorial Skenario 4 Pertemuan 2 dr. Syafinda, dr. Febri, dr. Hasna, dr. Fiki,dr. Vanessa, / Tutorial 3,8,5,6,7',
  },
  {
    sumberTab: 'JADWAL III',
    angkatanFull: 'TRAUMATOLOGI & KEGAWATDARURATAN MEDIS_mgg 5 / Angkatan 2023',
    startRow: 4,
    endRow: 5,
    isoDate: '2026-12-21',
    start: '08:40',
    end: '10:20',
    rawText:
      'KGD-KP-17\nAspek Medikolegal dalam Penanganan Pasien Trauma, Traumatologi Forensik: Luka Akibat Kekerasan Mekanik / dr. Setyo, Sp.KF (K.3.7)',
  },
  {
    sumberTab: 'JADWAL III',
    angkatanFull: 'IBD 2_mgg5 / Angkatan 2026',
    startRow: 9,
    endRow: 10,
    isoDate: '2026-12-21',
    start: '13:00',
    end: '14:40',
    rawText: 'KK 5: Anamnesis dan Pemeriksaan Fisik Mata: dr. Syafinda, dr. Hasna, dr. Fiki, dr. Febri / R.Skills Lab',
  },
  {
    sumberTab: 'JADWAL III',
    angkatanFull: 'DERMATO-MUSKULOSKELETAL_mgg2 / Angkatan 2025',
    startRow: 11,
    endRow: 12,
    isoDate: '2026-12-21',
    start: '14:40',
    end: '16:20',
    rawText: 'Pleno PBL I: Kasus dermatologi / dr. Putri, Sp.DVE / ONLINE',
  },
  // JADWAL III — Selasa, 22 Desember 2026
  {
    sumberTab: 'JADWAL III',
    angkatanFull: 'IBD 2_mgg5 / Angkatan 2026',
    startRow: 15,
    endRow: 18,
    isoDate: '2026-12-22',
    start: '07:00',
    end: '10:20',
    rawText: 'UJIAN PRAKTIKUM FISIOLOGI- dr. REZA',
  },
  {
    sumberTab: 'JADWAL III',
    angkatanFull: 'TRAUMATOLOGI & KEGAWATDARURATAN MEDIS_mgg 5 / Angkatan 2023',
    startRow: 18,
    endRow: 20,
    isoDate: '2026-12-22',
    start: '09:30',
    end: '12:00',
    rawText: 'KGD-KK-05\nPemeriksaan dan Deskripsi Objektif Luka Forensik Klinis / dr. Vanessa, dr. Fiki, dr. Febri (KK 5,6,7)',
  },
  {
    sumberTab: 'JADWAL III',
    angkatanFull: 'ENDO-METAB-NUTRISI_mgg2 / Angkatan 2024',
    startRow: 26,
    endRow: 27,
    isoDate: '2026-12-22',
    start: '16:20',
    end: '18:00',
    rawText: 'PENULISAN ILMIAH BAB I-II / Bimbingan dengan Pembimbing Masing-Masing / Sesuai Kesepakatan dengan Pembimbing',
  },
  // JADWAL III — Rabu, 23 Desember 2026
  {
    sumberTab: 'JADWAL III',
    angkatanFull: 'DERMATO-MUSKULOSKELETAL_mgg2 / Angkatan 2025',
    startRow: 31,
    endRow: 33,
    isoDate: '2026-12-23',
    start: '10:20',
    end: '13:00',
    rawText: 'PRAKTIKUM: Mikrobiologi dermatofitosis dan kandidiasis sesi I / dr. Benny, Sp.MK',
  },
  {
    sumberTab: 'JADWAL III',
    angkatanFull: 'TRAUMATOLOGI & KEGAWATDARURATAN MEDIS_mgg 5 / Angkatan 2023',
    startRow: 32,
    endRow: 33,
    isoDate: '2026-12-23',
    start: '11:10',
    end: '12:00',
    rawText: 'BRIEFING OSCE-dr. Rahel / K.3.7',
  },
];

export function loadSampleSchedule(): {
  rows: ScheduleRow[];
  summaries: SheetParseSummary[];
  fileName: string;
} {
  const rows = SAMPLE_CELLS.map((item, idx) =>
    parseActivityCell({
      rawText: item.rawText,
      angkatanFull: item.angkatanFull,
      sumberTab: item.sumberTab,
      startRow1Based: item.startRow,
      endRow1Based: item.endRow,
      dateInfo: {
        iso: item.isoDate,
        label: formatDateId(item.isoDate),
      },
      baseStart: item.start,
      baseEnd: item.end,
      idPrefix: `sample-${idx}`,
    })
  );

  const byTab = new Map<string, ScheduleRow[]>();
  for (const r of rows) {
    const list = byTab.get(r.sumberTab) ?? [];
    list.push(r);
    byTab.set(r.sumberTab, list);
  }

  const summaries: SheetParseSummary[] = ['JADWAL I', 'JADWAL II', 'JADWAL III'].map((sheetName) => {
    const tabRows = byTab.get(sheetName) ?? [];
    return {
      sheetName,
      rowsExtracted: tabRows.length,
      reviewCount: tabRows.filter((r) => r.needsReview).length,
      detectedAngkatan: [...new Set(tabRows.map((r) => r.angkatan))].sort((a, b) => b.localeCompare(a)),
      warnings: [],
    };
  });

  return {
    rows,
    summaries,
    fileName: 'Contoh — 20261_JADWAL KULIAH (dari screenshot)',
  };
}
