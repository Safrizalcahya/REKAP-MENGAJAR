import { useMemo, useState } from 'react';
import { Search, ArrowRight, Upload } from 'lucide-react';
import type { ScheduleRow } from '../types/schedule';
import { formatDateShortId, formatDuration } from '../lib/scheduleParser';
import { buildCategorySummaries, buildCohortSummaries, buildDoctorSummaries } from '../lib/summary';

interface SummaryViewProps {
  rows: ScheduleRow[];
  onFilterDoctorInRecap: (doctorName: string) => void;
  onGoToUpload: () => void;
}

export function SummaryView({
  rows,
  onFilterDoctorInRecap,
  onGoToUpload,
}: SummaryViewProps) {
  const [search, setSearch] = useState('');

  const doctorSummaries = useMemo(() => buildDoctorSummaries(rows), [rows]);
  const cohortSummaries = useMemo(() => buildCohortSummaries(rows), [rows]);
  const categorySummaries = useMemo(() => buildCategorySummaries(rows), [rows]);

  const filteredDoctors = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return doctorSummaries;
    return doctorSummaries.filter(
      (d) =>
        d.dokter.toLowerCase().includes(q) ||
        d.angkatanList.some((a) => a.toLowerCase().includes(q)) ||
        d.sumberTabList.some((t) => t.toLowerCase().includes(q))
    );
  }, [doctorSummaries, search]);

  if (rows.length === 0) {
    return (
      <div className="max-w-[900px] mx-auto px-6 py-20 text-center space-y-4">
        <h2 className="text-xl font-semibold text-slate-900">
          Ringkasan belum tersedia
        </h2>
        <p className="text-sm text-slate-600">
          Unggah file spreadsheet jadwal kuliah terlebih dahulu untuk melihat beban mengajar per
          dokter dan per angkatan.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={onGoToUpload}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            Unggah Spreadsheet
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-8 space-y-10">
      {/* Cohort breakdown */}
      <section className="space-y-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Ringkasan per Angkatan
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Distribusi jumlah sesi dan akumulasi jam mengajar dari semua tab yang diproses
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
              <tr>
                <th className="py-2.5 px-4">Angkatan</th>
                <th className="py-2.5 px-4 text-right">Jumlah Sesi</th>
                <th className="py-2.5 px-4 text-right">Dokter Terlibat</th>
                <th className="py-2.5 px-4 text-right">Total Durasi</th>
                <th className="py-2.5 px-4">Sumber Tab</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cohortSummaries.map((c) => (
                <tr key={c.angkatan} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                    {c.angkatan}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                    {c.jumlahSesi}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                    {c.jumlahDokter}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                    {formatDuration(c.totalMenit)}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-600">
                    {c.sumberTabList.join(' · ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Category breakdown */}
      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Ringkasan per Kategori
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Klasifikasi otomatis kegiatan seperti UTB, UAB, UPRAK, Kuliah Pakar, Pleno, dan MKDU
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
              <tr>
                <th className="py-2.5 px-4">Kategori</th>
                <th className="py-2.5 px-4 text-right">Jumlah Sesi</th>
                <th className="py-2.5 px-4 text-right">Proporsi</th>
                <th className="py-2.5 px-4 text-right">Total Durasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categorySummaries.map((cat) => (
                <tr key={cat.kategori} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                    {cat.kategori}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                    {cat.jumlahSesi}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600">
                    {cat.persentase}%
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                    {formatDuration(cat.totalMenit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Doctor breakdown */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Rekap Beban Mengajar per Dokter
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {doctorSummaries.length} dokter terdeteksi · klik baris untuk melihat rincian sesi di Data Rekap
            </p>
          </div>
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama dokter..."
              className="w-64 pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
              <tr>
                <th className="py-2.5 px-4">Dokter Pengajar</th>
                <th className="py-2.5 px-4 text-right">Sesi</th>
                <th className="py-2.5 px-4 text-right">Total Durasi</th>
                <th className="py-2.5 px-4">Angkatan</th>
                <th className="py-2.5 px-4">Rentang Tanggal</th>
                <th className="py-2.5 px-4 w-24 text-right">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDoctors.map((d) => {
                const canDrill = d.dokter !== '(Belum Terdeteksi)';
                return (
                  <tr
                    key={d.dokter}
                    onClick={() => canDrill && onFilterDoctorInRecap(d.dokter)}
                    className={`transition-colors ${
                      canDrill ? 'cursor-pointer hover:bg-slate-50' : ''
                    }`}
                  >
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {d.dokter}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {d.jumlahSesi}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {formatDuration(d.totalMenit)}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">
                      {d.angkatanList.join(' · ')}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {d.tanggalPertama
                        ? d.tanggalPertama === d.tanggalTerakhir
                          ? formatDateShortId(d.tanggalPertama)
                          : `${formatDateShortId(d.tanggalPertama)} – ${formatDateShortId(d.tanggalTerakhir)}`
                        : '-'}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {canDrill && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-800">
                          Lihat
                          <ArrowRight className="w-3 h-3" aria-hidden="true" />
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
