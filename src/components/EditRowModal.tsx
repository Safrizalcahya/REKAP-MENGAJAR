import { useEffect, useState } from 'react';
import { X, Save, Trash2 } from 'lucide-react';
import { CATEGORY_OPTIONS, type ScheduleRow } from '../types/schedule';
import { computeDurationMinutes, formatDateId } from '../lib/scheduleParser';

interface EditRowModalProps {
  row: ScheduleRow | null;
  onClose: () => void;
  onSave: (updated: ScheduleRow) => void;
  onDelete: (id: string) => void;
}

export function EditRowModal({ row, onClose, onSave, onDelete }: EditRowModalProps) {
  const [angkatan, setAngkatan] = useState('');
  const [topikKegiatan, setTopikKegiatan] = useState('');
  const [kategori, setKategori] = useState('');
  const [tanggal, setTanggal] = useState('');
  const [jamMulai, setJamMulai] = useState('');
  const [jamSelesai, setJamSelesai] = useState('');
  const [dokterPengajar, setDokterPengajar] = useState('');
  const [ruangan, setRuangan] = useState('');

  useEffect(() => {
    if (!row) return;
    setAngkatan(row.angkatan);
    setTopikKegiatan(row.topikKegiatan);
    setKategori(row.kategori || 'LAINNYA');
    setTanggal(row.tanggal);
    setJamMulai(row.jamMulai);
    setJamSelesai(row.jamSelesai);
    setDokterPengajar(row.dokterPengajar);
    setRuangan(row.ruangan);
  }, [row]);

  useEffect(() => {
    if (!row) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [row, onClose]);

  if (!row) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normStart = jamMulai.replace('.', ':').trim();
    const normEnd = jamSelesai.replace('.', ':').trim();
    const docs = dokterPengajar
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean);

    const cleanTanggal = tanggal.trim();
    const waktuMulai = cleanTanggal && normStart ? `${cleanTanggal} ${normStart}` : cleanTanggal || normStart;
    const waktuSelesai = cleanTanggal && normEnd ? `${cleanTanggal} ${normEnd}` : cleanTanggal || normEnd;

    const updated: ScheduleRow = {
      ...row,
      angkatan: angkatan.trim(),
      topikKegiatan: topikKegiatan.trim(),
      kategori: kategori.trim().toUpperCase() || 'LAINNYA',
      tanggal: cleanTanggal,
      tanggalLabel: cleanTanggal ? formatDateId(cleanTanggal) : '',
      jamMulai: normStart,
      jamSelesai: normEnd,
      waktuMulai,
      waktuSelesai,
      durasiMenit: computeDurationMinutes(normStart, normEnd),
      dokterPengajar: docs.join(', '),
      dokterList: docs,
      ruangan: ruangan.trim(),
      needsReview: false,
      reviewReason: '',
    };
    onSave(updated);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-lg max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-row-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="edit-row-title" className="text-base font-semibold text-slate-900">
              Koreksi Rincian Kegiatan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {row.sumberTab} · Baris {row.barisSumber}
              {row.reviewReason ? ` · ${row.reviewReason}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup editor"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5">
          {/* Source text reference */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1">
            <div className="text-xs font-medium text-slate-500">
              Teks Asli dari Sel ({row.sumberTab} · Baris {row.barisSumber})
            </div>
            <p className="text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed">
              {row.teksAsli}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="field-angkatan" className="block text-xs font-medium text-slate-700">
                Angkatan
              </label>
              <input
                id="field-angkatan"
                type="text"
                value={angkatan}
                onChange={(e) => setAngkatan(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="field-tanggal" className="block text-xs font-medium text-slate-700">
                Tanggal (YYYY-MM-DD)
              </label>
              <input
                id="field-tanggal"
                type="text"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
                placeholder="2026-09-14"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="field-mulai" className="block text-xs font-medium text-slate-700">
                Jam Mulai (HH:MM)
              </label>
              <input
                id="field-mulai"
                type="text"
                value={jamMulai}
                onChange={(e) => setJamMulai(e.target.value)}
                placeholder="07:50"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="field-selesai" className="block text-xs font-medium text-slate-700">
                Jam Selesai (HH:MM)
              </label>
              <input
                id="field-selesai"
                type="text"
                value={jamSelesai}
                onChange={(e) => setJamSelesai(e.target.value)}
                placeholder="10:20"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="field-kategori" className="block text-xs font-medium text-slate-700">
              Kategori Kegiatan
            </label>
            <input
              id="field-kategori"
              list="kategori-options"
              type="text"
              value={kategori}
              onChange={(e) => setKategori(e.target.value)}
              placeholder="UTB / UAB / UPRAK / KULIAH PAKAR / PLENO / MKDU"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
            />
            <datalist id="kategori-options">
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt} value={opt} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="field-topik" className="block text-xs font-medium text-slate-700">
              Topik Kegiatan
            </label>
            <textarea
              id="field-topik"
              rows={3}
              value={topikKegiatan}
              onChange={(e) => setTopikKegiatan(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="field-dokter" className="block text-xs font-medium text-slate-700">
                Dokter Pengajar (pisahkan dengan koma)
              </label>
              <input
                id="field-dokter"
                type="text"
                value={dokterPengajar}
                onChange={(e) => setDokterPengajar(e.target.value)}
                placeholder="dr. Shandy, dr. Monica"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="field-ruangan" className="block text-xs font-medium text-slate-700">
                Ruangan
              </label>
              <input
                id="field-ruangan"
                type="text"
                value={ruangan}
                onChange={(e) => setRuangan(e.target.value)}
                placeholder="K.3.3 / ONLINE / Tutorial 1"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onDelete(row.id)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Hapus Baris
            </button>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                Simpan Perubahan
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
