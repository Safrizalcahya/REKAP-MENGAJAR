import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Copy,
  Check,
  FileDown,
  ArrowUpDown,
  AlertTriangle,
  Pencil,
  Upload,
  RefreshCw,
} from 'lucide-react';
import {
  RECAP_COLUMN_HEADERS,
  type DateDisplayFormat,
  type DisplayMode,
  type ScheduleRow,
} from '../types/schedule';
import {
  expandRowsByDoctor,
  formatDateShortId,
  formatDuration,
  formatTimeDot,
} from '../lib/scheduleParser';
import { buildTsvString } from '../lib/exportExcel';

interface RecapTableProps {
  rows: ScheduleRow[];
  fileName: string | null;
  displayMode: DisplayMode;
  onDisplayModeChange: (mode: DisplayMode) => void;
  dateFormat: DateDisplayFormat;
  onDateFormatChange: (fmt: DateDisplayFormat) => void;
  initialSearch?: string;
  onSearchConsumed?: () => void;
  onEditRow: (row: ScheduleRow) => void;
  onExportCsv: (filteredRows: ScheduleRow[]) => void;
  onExportExcelFiltered: (filteredRows: ScheduleRow[]) => void;
  onGoToUpload: () => void;
  canRefreshFromUrl?: boolean;
  isRefreshing?: boolean;
  onRefreshFromUrl?: () => void;
}

type SortKey = 'tanggal' | 'barisMulai' | 'angkatan' | 'dokterPengajar' | 'sumberTab' | 'kategori';

export function RecapTable({
  rows,
  fileName,
  displayMode,
  onDisplayModeChange,
  dateFormat,
  onDateFormatChange,
  initialSearch,
  onSearchConsumed,
  onEditRow,
  onExportCsv,
  onExportExcelFiltered,
  onGoToUpload,
  canRefreshFromUrl,
  isRefreshing,
  onRefreshFromUrl,
}: RecapTableProps) {
  const [searchQuery, setSearchQuery] = useState(initialSearch ?? '');
  const [selectedTab, setSelectedTab] = useState<string>('ALL');
  const [selectedAngkatan, setSelectedAngkatan] = useState<string>('ALL');
  const [selectedKategori, setSelectedKategori] = useState<string>('ALL');
  const [onlyReview, setOnlyReview] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('tanggal');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [pageSize, setPageSize] = useState<number>(100);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [copiedTsv, setCopiedTsv] = useState(false);

  // Sync external search (e.g. clicking a doctor from Ringkasan Dokter)
  useEffect(() => {
    if (initialSearch) {
      setSearchQuery(initialSearch);
      setCurrentPage(1);
      onSearchConsumed?.();
    }
  }, [initialSearch, onSearchConsumed]);

  const expandedRows = useMemo(
    () => (displayMode === 'per_dokter' ? expandRowsByDoctor(rows) : rows),
    [rows, displayMode]
  );

  const uniqueTabs = useMemo(
    () => [...new Set(rows.map((r) => r.sumberTab))].sort(),
    [rows]
  );

  const uniqueAngkatan = useMemo(
    () => [...new Set(rows.map((r) => r.angkatan))].sort((a, b) => b.localeCompare(a)),
    [rows]
  );

  const uniqueKategori = useMemo(
    () => [...new Set(rows.map((r) => r.kategori || 'LAINNYA'))].sort(),
    [rows]
  );

  const reviewCount = useMemo(
    () => rows.filter((r) => r.needsReview).length,
    [rows]
  );

  const totalDoctors = useMemo(() => {
    const set = new Set<string>();
    for (const r of rows) {
      r.dokterList.forEach((d) => set.add(d.toLowerCase()));
    }
    return set.size;
  }, [rows]);

  const totalMinutes = useMemo(
    () => rows.reduce((sum, r) => sum + r.durasiMenit, 0),
    [rows]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = expandedRows.filter((row) => {
      if (selectedTab !== 'ALL' && row.sumberTab !== selectedTab) return false;
      if (selectedAngkatan !== 'ALL' && row.angkatan !== selectedAngkatan) return false;
      if (selectedKategori !== 'ALL' && (row.kategori || 'LAINNYA') !== selectedKategori) return false;
      if (onlyReview && !row.needsReview) return false;
      if (!q) return true;
      return (
        row.topikKegiatan.toLowerCase().includes(q) ||
        (row.kategori || '').toLowerCase().includes(q) ||
        row.dokterPengajar.toLowerCase().includes(q) ||
        row.ruangan.toLowerCase().includes(q) ||
        row.teksAsli.toLowerCase().includes(q) ||
        row.angkatan.toLowerCase().includes(q) ||
        row.sumberTab.toLowerCase().includes(q) ||
        row.barisSumber.toLowerCase().includes(q) ||
        row.tanggal.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'barisMulai') {
        cmp = a.barisMulai - b.barisMulai;
      } else if (sortKey === 'tanggal') {
        cmp = a.tanggal.localeCompare(b.tanggal);
        if (cmp === 0) cmp = a.jamMulai.localeCompare(b.jamMulai);
        if (cmp === 0) cmp = a.sumberTab.localeCompare(b.sumberTab);
        if (cmp === 0) cmp = a.barisMulai - b.barisMulai;
      } else {
        cmp = a[sortKey].localeCompare(b[sortKey]);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [expandedRows, searchQuery, selectedTab, selectedAngkatan, selectedKategori, onlyReview, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const visibleRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, safePage, pageSize]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleCopyTsv = async () => {
    const tsv = buildTsvString(filteredRows, dateFormat);
    try {
      await navigator.clipboard.writeText(tsv);
      setCopiedTsv(true);
      setTimeout(() => setCopiedTsv(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = tsv;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedTsv(true);
      setTimeout(() => setCopiedTsv(false), 2000);
    }
  };

  // Resolve original (un-expanded) row for editing
  const handleRowClick = (displayRow: ScheduleRow) => {
    const baseId = displayRow.id.replace(/-d\d+$/, '');
    const original = rows.find((r) => r.id === baseId) ?? displayRow;
    onEditRow(original);
  };

  if (rows.length === 0) {
    return (
      <div className="max-w-[900px] mx-auto px-6 py-20 text-center space-y-4">
        <h2 className="text-xl font-semibold text-slate-900">
          Belum ada data jadwal yang dirinci
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Unggah file spreadsheet jadwal kuliah (<span className="font-mono">JADWAL I</span>,{' '}
          <span className="font-mono">II</span>, <span className="font-mono">III</span>) untuk
          melihat tabel rekap mengajar 12 kolom di sini.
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
    <div className="max-w-[1440px] mx-auto px-6 py-6 space-y-5">
      {/* Compact stats summary row */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3 border-b border-slate-200 pb-4">
        <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2">
          <div>
            <div className="text-xs text-slate-500">Total Kegiatan</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {rows.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Baris Ditampilkan</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {filteredRows.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Dokter Terdeteksi</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {totalDoctors}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Akumulasi Jam</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900">
              {formatDuration(totalMinutes)}
            </div>
          </div>
          {reviewCount > 0 && (
            <div>
              <div className="text-xs text-amber-700">Perlu Dicek</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-amber-700">
                {reviewCount}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          {fileName && (
            <div className="text-xs text-slate-500 truncate max-w-sm">
              Sumber: <span className="font-medium text-slate-700">{fileName}</span>
            </div>
          )}
          {canRefreshFromUrl && onRefreshFromUrl && (
            <button
              type="button"
              onClick={onRefreshFromUrl}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {isRefreshing ? 'Memperbarui...' : 'Perbarui'}
            </button>
          )}
        </div>
      </div>

      {/* Filter & action toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search input */}
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari topik, dokter, ruangan, baris..."
              className="w-72 pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
            />
          </div>

          {/* Sumber Tab selector */}
          <select
            value={selectedTab}
            onChange={(e) => {
              setSelectedTab(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter Sumber Tab"
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            <option value="ALL">Semua Tab ({uniqueTabs.length})</option>
            {uniqueTabs.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          {/* Angkatan selector */}
          <select
            value={selectedAngkatan}
            onChange={(e) => {
              setSelectedAngkatan(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter Angkatan"
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            <option value="ALL">Semua Angkatan ({uniqueAngkatan.length})</option>
            {uniqueAngkatan.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          {/* Kategori selector */}
          <select
            value={selectedKategori}
            onChange={(e) => {
              setSelectedKategori(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter Kategori"
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            <option value="ALL">Semua Kategori ({uniqueKategori.length})</option>
            {uniqueKategori.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>

          {/* Review toggle */}
          {reviewCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setOnlyReview((prev) => !prev);
                setCurrentPage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                onlyReview
                  ? 'bg-amber-50 border-amber-400 text-amber-900'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              Perlu Dicek ({reviewCount})
            </button>
          )}
        </div>

        {/* Right controls: row granularity, date format, copy TSV, CSV */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 bg-slate-200/70 rounded-md">
            <button
              type="button"
              onClick={() => {
                onDisplayModeChange('per_kegiatan');
                setCurrentPage(1);
              }}
              className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                displayMode === 'per_kegiatan'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              1 Baris / Kegiatan
            </button>
            <button
              type="button"
              onClick={() => {
                onDisplayModeChange('per_dokter');
                setCurrentPage(1);
              }}
              className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                displayMode === 'per_dokter'
                  ? 'bg-white text-slate-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pecah per Dokter
            </button>
          </div>

          <button
            type="button"
            onClick={() => onDateFormatChange(dateFormat === 'iso' ? 'id' : 'iso')}
            className="px-2.5 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            title="Ubah format tanggal"
          >
            {dateFormat === 'iso' ? 'YYYY-MM-DD' : '14 Sep 2026'}
          </button>

          <button
            type="button"
            onClick={handleCopyTsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            {copiedTsv ? (
              <>
                <Check className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                Tersalin
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                Salin TSV
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onExportCsv(filteredRows)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
            CSV
          </button>

          {(selectedTab !== 'ALL' || selectedAngkatan !== 'ALL' || selectedKategori !== 'ALL' || searchQuery || onlyReview) && (
            <button
              type="button"
              onClick={() => onExportExcelFiltered(filteredRows)}
              className="px-3 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
            >
              Excel Hasil Filter
            </button>
          )}
        </div>
      </div>

      {/* Main 12-column Spreadsheet Grid */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="overflow-x-auto sheet-scroll max-h-[68vh]">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-200 text-left text-[11px] font-semibold text-slate-700 tracking-wide">
              <tr>
                {RECAP_COLUMN_HEADERS.map((col) => {
                  const sortableMap: Partial<Record<(typeof RECAP_COLUMN_HEADERS)[number], SortKey>> = {
                    ANGKATAN: 'angkatan',
                    'SUMBER TAB': 'sumberTab',
                    'BARIS SUMBER': 'barisMulai',
                    KATEGORI: 'kategori',
                    TANGGAL: 'tanggal',
                    'DOKTER PENGAJAR': 'dokterPengajar',
                  };
                  const key = sortableMap[col];
                  return (
                    <th
                      key={col}
                      className={`py-2.5 px-3 whitespace-nowrap border-r border-slate-200/70 last:border-r-0 ${
                        col === 'TOPIK KEGIATAN' ? 'min-w-[260px]' : ''
                      } ${col === 'KATEGORI' ? 'min-w-[140px]' : ''} ${
                        col === 'TEKS ASLI' ? 'min-w-[280px]' : ''
                      } ${col === 'DOKTER PENGAJAR' ? 'min-w-[210px]' : ''}`}
                    >
                      {key ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(key)}
                          className="inline-flex items-center gap-1 hover:text-teal-800 transition-colors"
                        >
                          {col}
                          <ArrowUpDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
                        </button>
                      ) : (
                        col
                      )}
                    </th>
                  );
                })}
                <th className="py-2.5 px-2.5 w-10 text-center">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={14} className="py-12 text-center text-sm text-slate-500">
                    Tidak ada baris yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                  const tanggalCell =
                    dateFormat === 'id' ? formatDateShortId(row.tanggal) : row.tanggal;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => handleRowClick(row)}
                      className={`group cursor-pointer align-top transition-colors ${
                        row.needsReview
                          ? 'bg-amber-50/40 hover:bg-amber-50/80'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 px-3 whitespace-nowrap font-medium text-slate-900 border-r border-slate-100">
                        {row.angkatan || '-'}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-mono text-slate-700 border-r border-slate-100">
                        {row.sumberTab}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-mono tabular-nums text-right text-slate-600 border-r border-slate-100">
                        {row.barisSumber}
                      </td>
                      <td className="py-2 px-3 text-slate-900 leading-snug border-r border-slate-100 max-w-[340px]">
                        <div className="line-clamp-3">{row.topikKegiatan}</div>
                        {row.catatan && (
                          <div className="mt-1 text-[11px] text-teal-800">{row.catatan}</div>
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-[11px] font-medium text-slate-800 border-r border-slate-100">
                        {row.kategori || 'LAINNYA'}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-mono tabular-nums text-slate-700 border-r border-slate-100">
                        {tanggalCell || (
                          <span className="text-amber-700">Kosong</span>
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-mono tabular-nums text-slate-800 border-r border-slate-100">
                        {formatTimeDot(row.jamMulai) || '-'}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-mono tabular-nums text-slate-800 border-r border-slate-100">
                        {formatTimeDot(row.jamSelesai) || '-'}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-mono tabular-nums text-slate-600 border-r border-slate-100">
                        {row.waktuMulai || '-'}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-mono tabular-nums text-slate-600 border-r border-slate-100">
                        {row.waktuSelesai || '-'}
                      </td>
                      <td className="py-2 px-3 text-slate-900 leading-snug border-r border-slate-100 max-w-[260px]">
                        {row.dokterPengajar || (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-700 border-r border-slate-100">
                        {row.ruangan || (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-[11px] font-mono text-slate-500 leading-snug max-w-[360px] border-r border-slate-100">
                        <div className="line-clamp-3 whitespace-pre-wrap">{row.teksAsli}</div>
                      </td>
                      <td className="py-2 px-2 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRowClick(row);
                          }}
                          aria-label={`Edit baris ${row.barisSumber}`}
                          className="p-1 text-slate-400 group-hover:text-teal-700 rounded hover:bg-teal-50 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-600">
          <div className="font-mono tabular-nums">
            Menampilkan {filteredRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, filteredRows.length)} dari {filteredRows.length} baris
            {displayMode === 'per_dokter' ? ' (mode pecah per dokter)' : ''}
          </div>
          <div className="flex items-center gap-3">
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              aria-label="Baris per halaman"
              className="px-2 py-1 text-xs bg-white border border-slate-300 rounded"
            >
              <option value={50}>50 / hal</option>
              <option value={100}>100 / hal</option>
              <option value={250}>250 / hal</option>
              <option value={1000}>1000 / hal</option>
            </select>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 bg-white border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Sebelumnya
              </button>
              <span className="px-2 font-mono tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 bg-white border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Berikutnya
              </button>
            </div>
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Klik baris mana pun untuk memeriksa <span className="font-mono">TEKS ASLI</span> dan
        mengoreksi hasil perincian secara manual. Perubahan otomatis tersimpan di browser ini.
      </p>
    </div>
  );
}
