import { useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  Link2,
  CheckSquare,
  Square,
  RotateCcw,
  AlertCircle,
  Loader2,
  LogOut,
} from 'lucide-react';
import type { SheetInfo, SheetParseSummary } from '../types/schedule';
import { RECAP_COLUMN_HEADERS } from '../types/schedule';

interface UploadViewProps {
  userEmail: string | null;
  currentFileName: string | null;
  sheetUrl: string;
  availableSheets: SheetInfo[];
  selectedSheets: string[];
  parseSummaries: SheetParseSummary[];
  isProcessing: boolean;
  errorMessage: string | null;
  hasRows: boolean;
  onSheetUrlChange: (url: string) => void;
  onFetchFromUrl: (url: string) => void;
  onFileSelected: (file: File) => void;
  onToggleSheet: (sheetName: string) => void;
  onSelectRecommended: () => void;
  onProcessSelected: () => void;
  onLoadSample: () => void;
  onClearAll: () => void;
  onSignOut: () => void;
}

export function UploadView({
  userEmail,
  currentFileName,
  sheetUrl,
  availableSheets,
  selectedSheets,
  parseSummaries,
  isProcessing,
  errorMessage,
  hasRows,
  onSheetUrlChange,
  onFetchFromUrl,
  onFileSelected,
  onToggleSheet,
  onSelectRecommended,
  onProcessSelected,
  onLoadSample,
  onClearAll,
  onSignOut,
}: UploadViewProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFileSelected(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFileSelected(file);
    e.target.value = '';
  };

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetUrl.trim() || isProcessing) return;
    onFetchFromUrl(sheetUrl.trim());
  };

  return (
    <div className="max-w-[1160px] mx-auto px-6 py-10 space-y-8">
      {/* Intro heading */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
            Ekstrak Jadwal Kuliah Menjadi Rekap Mengajar
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            Tempelkan link Google Sheets atau unggah file spreadsheet. Sistem otomatis membaca tab{' '}
            <span className="font-medium text-slate-900">JADWAL I</span>,{' '}
            <span className="font-medium text-slate-900">JADWAL II</span>, dan{' '}
            <span className="font-medium text-slate-900">JADWAL III</span> beserta{' '}
            <em>merged cells</em>, lalu merincinya ke 13 kolom siap rekap.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {userEmail && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:text-slate-900 hover:border-slate-300 transition-colors whitespace-nowrap shrink-0"
              title={`Masuk sebagai ${userEmail}`}
            >
              <span className="font-mono">{userEmail}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLoadSample}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            Muat Contoh Jadwal
          </button>
          {hasRows && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Hapus Data
            </button>
          )}
        </div>
      </div>

      {/* Google Sheets Link Loader */}
      <form
        onSubmit={handleUrlSubmit}
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-3"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <label
            htmlFor="google-sheet-url"
            className="text-sm font-semibold text-slate-900"
          >
            Muat Langsung dari Link Google Sheets
          </label>
          <span className="text-xs text-slate-500">
            Mendukung spreadsheet internal Universitas Dian Nuswantoro (tanpa perlu diubah ke publik)
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Link2
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="google-sheet-url"
              type="url"
              value={sheetUrl}
              onChange={(e) => onSheetUrlChange(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="w-full pl-9 pr-3 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
            />
          </div>
          <button
            type="submit"
            disabled={!sheetUrl.trim() || isProcessing}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                Membaca...
              </>
            ) : (
              'Ambil Data Jadwal'
            )}
          </button>
        </div>
      </form>

      {/* Hairline divider between link and manual upload */}
      <div className="flex items-center gap-4 text-xs text-slate-400">
        <div className="h-px flex-1 bg-slate-200" />
        <span>atau unggah file secara manual</span>
        <div className="h-px flex-1 bg-slate-200" />
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`cursor-pointer border border-dashed rounded-lg px-8 py-10 text-center transition-colors ${
          isDragging
            ? 'border-teal-600 bg-teal-50/50'
            : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/60'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.ods,.csv"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Pilih file spreadsheet jadwal kuliah"
        />
        <div className="mx-auto w-10 h-10 rounded-md bg-slate-100 flex items-center justify-center text-slate-700 mb-3">
          <Upload className="w-5 h-5" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold text-slate-900">
          {isProcessing
            ? 'Sedang membaca spreadsheet...'
            : 'Tarik dan letakkan file spreadsheet di sini, atau klik untuk memilih'}
        </p>
        <p className="mt-1.5 text-xs text-slate-500">
          Mendukung file .xlsx, .xls, .ods, atau .csv jika spreadsheet bersifat privat
        </p>
        {currentFileName && (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-teal-800">
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            Sumber aktif: {currentFileName}
          </p>
        )}
      </div>

      {errorMessage && (
        <div className="flex items-start gap-2.5 p-4 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Workbook Sheet Selector */}
      {availableSheets.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Pilih Tab Jadwal yang Akan Dirinci
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {availableSheets.length} tab ditemukan · {selectedSheets.length} dipilih
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onSelectRecommended}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
              >
                Pilih JADWAL I–III saja
              </button>
              <button
                type="button"
                onClick={onProcessSelected}
                disabled={selectedSheets.length === 0 || isProcessing}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 transition-colors whitespace-nowrap"
              >
                Proses {selectedSheets.length} Tab
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {availableSheets.map((sheet) => {
              const checked = selectedSheets.includes(sheet.name);
              return (
                <button
                  key={sheet.name}
                  type="button"
                  onClick={() => onToggleSheet(sheet.name)}
                  className={`flex items-start gap-3 p-3.5 text-left border rounded-md transition-colors ${
                    checked
                      ? 'bg-teal-50/50 border-teal-700/40 text-slate-900'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span className="mt-0.5 shrink-0 text-teal-700">
                    {checked ? (
                      <CheckSquare className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {sheet.name}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
                      {sheet.rowCount} baris · {sheet.colCount} kolom
                      {sheet.recommended && ' · Utama'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Extraction Summary per Sheet */}
      {parseSummaries.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Hasil Ekstraksi per Tab
          </h2>
          <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4">Sumber Tab</th>
                  <th className="py-2.5 px-4 text-right">Baris Terbentuk</th>
                  <th className="py-2.5 px-4 text-right">Perlu Dicek</th>
                  <th className="py-2.5 px-4">Angkatan Terdeteksi</th>
                  <th className="py-2.5 px-4">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {parseSummaries.map((s) => (
                  <tr key={s.sheetName} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {s.sheetName}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {s.rowsExtracted}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                        s.reviewCount > 0 ? 'text-amber-700 font-medium' : 'text-slate-500'
                      }`}
                    >
                      {s.reviewCount}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">
                      {s.detectedAngkatan.length > 0 ? s.detectedAngkatan.join(' · ') : '-'}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-500">
                      {s.warnings.length > 0 ? s.warnings.join('; ') : 'Berhasil dirinci'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Output Schema Reference */}
      <section className="pt-4 border-t border-slate-200 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          Struktur 13 Kolom Output
        </h2>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs font-mono text-slate-600">
          {RECAP_COLUMN_HEADERS.map((col, idx) => (
            <span key={col} className="inline-flex items-center gap-2.5">
              <span>
                {idx + 1}. {col}
              </span>
              {idx < RECAP_COLUMN_HEADERS.length - 1 && (
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
              )}
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
