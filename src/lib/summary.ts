import type { CategorySummary, CohortSummary, DoctorSummary, ScheduleRow } from '../types/schedule';

export function buildDoctorSummaries(rows: ScheduleRow[]): DoctorSummary[] {
  const map = new Map<
    string,
    {
      displayName: string;
      jumlahSesi: number;
      totalMenit: number;
      angkatanSet: Set<string>;
      sumberSet: Set<string>;
      dates: string[];
    }
  >();

  for (const row of rows) {
    const docs = row.dokterList.length > 0 ? row.dokterList : row.dokterPengajar ? [row.dokterPengajar] : ['(Belum Terdeteksi)'];
    for (const rawDoc of docs) {
      const displayName = rawDoc.trim() || '(Belum Terdeteksi)';
      const key = displayName.toLowerCase().replace(/\s+/g, ' ');
      let entry = map.get(key);
      if (!entry) {
        entry = {
          displayName,
          jumlahSesi: 0,
          totalMenit: 0,
          angkatanSet: new Set(),
          sumberSet: new Set(),
          dates: [],
        };
        map.set(key, entry);
      }
      entry.jumlahSesi += 1;
      entry.totalMenit += row.durasiMenit;
      if (row.angkatan) entry.angkatanSet.add(row.angkatan);
      if (row.sumberTab) entry.sumberSet.add(row.sumberTab);
      if (row.tanggal) entry.dates.push(row.tanggal);
    }
  }

  return [...map.values()]
    .map((entry) => {
      const sortedDates = [...entry.dates].sort();
      return {
        dokter: entry.displayName,
        jumlahSesi: entry.jumlahSesi,
        totalMenit: entry.totalMenit,
        angkatanList: [...entry.angkatanSet].sort((a, b) => b.localeCompare(a)),
        sumberTabList: [...entry.sumberSet].sort(),
        tanggalPertama: sortedDates[0] ?? '',
        tanggalTerakhir: sortedDates[sortedDates.length - 1] ?? '',
      };
    })
    .sort((a, b) => {
      if (a.dokter === '(Belum Terdeteksi)') return 1;
      if (b.dokter === '(Belum Terdeteksi)') return -1;
      if (b.jumlahSesi !== a.jumlahSesi) return b.jumlahSesi - a.jumlahSesi;
      return b.totalMenit - a.totalMenit;
    });
}

export function buildCohortSummaries(rows: ScheduleRow[]): CohortSummary[] {
  const map = new Map<
    string,
    {
      angkatan: string;
      jumlahSesi: number;
      totalMenit: number;
      docSet: Set<string>;
      tabSet: Set<string>;
    }
  >();

  for (const row of rows) {
    const key = row.angkatan || 'Lainnya';
    let entry = map.get(key);
    if (!entry) {
      entry = {
        angkatan: key,
        jumlahSesi: 0,
        totalMenit: 0,
        docSet: new Set(),
        tabSet: new Set(),
      };
      map.set(key, entry);
    }
    entry.jumlahSesi += 1;
    entry.totalMenit += row.durasiMenit;
    row.dokterList.forEach((d) => entry!.docSet.add(d.toLowerCase()));
    if (row.sumberTab) entry.tabSet.add(row.sumberTab);
  }

  return [...map.values()]
    .map((entry) => ({
      angkatan: entry.angkatan,
      jumlahSesi: entry.jumlahSesi,
      totalMenit: entry.totalMenit,
      jumlahDokter: entry.docSet.size,
      sumberTabList: [...entry.tabSet].sort(),
    }))
    .sort((a, b) => b.angkatan.localeCompare(a.angkatan));
}

export function buildCategorySummaries(rows: ScheduleRow[]): CategorySummary[] {
  const map = new Map<string, { kategori: string; jumlahSesi: number; totalMenit: number }>();
  const total = rows.length || 1;

  for (const row of rows) {
    const key = row.kategori || 'LAINNYA';
    const entry = map.get(key) ?? { kategori: key, jumlahSesi: 0, totalMenit: 0 };
    entry.jumlahSesi += 1;
    entry.totalMenit += row.durasiMenit;
    map.set(key, entry);
  }

  return [...map.values()]
    .map((e) => ({
      kategori: e.kategori,
      jumlahSesi: e.jumlahSesi,
      totalMenit: e.totalMenit,
      persentase: Math.round((e.jumlahSesi / total) * 1000) / 10,
    }))
    .sort((a, b) => b.jumlahSesi - a.jumlahSesi);
}
