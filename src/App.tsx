import { useEffect, useRef, useState } from 'react';
import type * as XLSX from 'xlsx';
import { Header } from './components/Header';
import { UploadView } from './components/UploadView';
import { RecapTable } from './components/RecapTable';
import { SummaryView } from './components/SummaryView';
import { EditRowModal } from './components/EditRowModal';
import {
  expandRowsByDoctor,
  inspectWorkbookSheets,
  parseSelectedSheets,
  readExcelFile,
} from './lib/scheduleParser';
import { exportRecapToCsv, exportRecapToExcel } from './lib/exportExcel';
import { loadSampleSchedule } from './data/sampleData';
import type {
  ActiveTab,
  DateDisplayFormat,
  DisplayMode,
  ScheduleRow,
  SheetInfo,
  SheetParseSummary,
} from './types/schedule';

const STORAGE_KEY = 'rekap_mengajar_state_v1';

interface SavedState {
  rows: ScheduleRow[];
  summaries: SheetParseSummary[];
  fileName: string | null;
}

function loadSavedState(): SavedState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedState;
    if (!Array.isArray(parsed.rows)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export default function App() {
  const initialSaved = useRef<SavedState | null>(loadSavedState());
  const workbookRef = useRef<XLSX.WorkBook | null>(null);

  const [rows, setRows] = useState<ScheduleRow[]>(initialSaved.current?.rows ?? []);
  const [parseSummaries, setParseSummaries] = useState<SheetParseSummary[]>(
    initialSaved.current?.summaries ?? []
  );
  const [currentFileName, setCurrentFileName] = useState<string | null>(
    initialSaved.current?.fileName ?? null
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>(
    (initialSaved.current?.rows.length ?? 0) > 0 ? 'rekap' : 'sumber'
  );
  const [availableSheets, setAvailableSheets] = useState<SheetInfo[]>([]);
  const [selectedSheets, setSelectedSheets] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [displayMode, setDisplayMode] = useState<DisplayMode>('per_kegiatan');
  const [dateFormat, setDateFormat] = useState<DateDisplayFormat>('iso');
  const [editingRow, setEditingRow] = useState<ScheduleRow | null>(null);
  const [pendingSearch, setPendingSearch] = useState<string>('');

  // Persist rows, summaries, and filename in localStorage
  useEffect(() => {
    try {
      if (rows.length === 0 && !currentFileName) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        const payload: SavedState = {
          rows,
          summaries: parseSummaries,
          fileName: currentFileName,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      }
    } catch {
      // Ignore storage quota errors for very large spreadsheets
    }
  }, [rows, parseSummaries, currentFileName]);

  const handleFileSelected = async (file: File) => {
    setErrorMessage(null);
    setIsProcessing(true);
    try {
      const wb = await readExcelFile(file);
      workbookRef.current = wb;
      const infos = inspectWorkbookSheets(wb);
      setAvailableSheets(infos);
      setCurrentFileName(file.name);

      const recommended = infos.filter((s) => s.recommended).map((s) => s.name);
      const defaultSelected = recommended.length > 0 ? recommended : infos.slice(0, 3).map((s) => s.name);
      setSelectedSheets(defaultSelected);

      // Immediately parse the recommended tabs so user sees results in 1 step
      if (defaultSelected.length > 0) {
        const { rows: parsedRows, summaries } = parseSelectedSheets(wb, defaultSelected);
        setRows(parsedRows);
        setParseSummaries(summaries);
        if (parsedRows.length > 0) {
          setActiveTab('rekap');
        } else {
          setErrorMessage(
            'File berhasil dibaca, tetapi tidak ditemukan baris jadwal di tab terpilih. Coba pilih tab lain di bawah.'
          );
        }
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? `Gagal membaca file spreadsheet: ${err.message}`
          : 'Gagal membaca file spreadsheet. Pastikan format file valid (.xlsx, .xls, .ods, atau .csv).'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleSheet = (sheetName: string) => {
    setSelectedSheets((prev) =>
      prev.includes(sheetName)
        ? prev.filter((name) => name !== sheetName)
        : [...prev, sheetName]
    );
  };

  const handleSelectRecommended = () => {
    const rec = availableSheets.filter((s) => s.recommended).map((s) => s.name);
    if (rec.length > 0) {
      setSelectedSheets(rec);
    }
  };

  const handleProcessSelected = () => {
    const wb = workbookRef.current;
    if (!wb || selectedSheets.length === 0) return;
    setErrorMessage(null);
    setIsProcessing(true);
    try {
      const { rows: parsedRows, summaries } = parseSelectedSheets(wb, selectedSheets);
      setRows(parsedRows);
      setParseSummaries(summaries);
      if (parsedRows.length > 0) {
        setActiveTab('rekap');
      } else {
        setErrorMessage(
          'Tidak ditemukan jadwal dengan kolom "Angkatan 20XX" pada tab yang dipilih.'
        );
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLoadSample = () => {
    setErrorMessage(null);
    workbookRef.current = null;
    setAvailableSheets([]);
    setSelectedSheets([]);
    const sample = loadSampleSchedule();
    setRows(sample.rows);
    setParseSummaries(sample.summaries);
    setCurrentFileName(sample.fileName);
    setActiveTab('rekap');
  };

  const handleClearAll = () => {
    workbookRef.current = null;
    setRows([]);
    setParseSummaries([]);
    setAvailableSheets([]);
    setSelectedSheets([]);
    setCurrentFileName(null);
    setErrorMessage(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  const handleSaveEditedRow = (updated: ScheduleRow) => {
    setRows((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setEditingRow(null);
  };

  const handleDeleteRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
    setEditingRow(null);
  };

  const buildExportBaseName = (): string => {
    if (!currentFileName) return 'REKAP_MENGAJAR';
    return `REKAP_${currentFileName
      .replace(/\.[^/.]+$/, '')
      .replace(/[^A-Za-z0-9_-]+/g, '_')
      .slice(0, 40)}`;
  };

  const handleExportAllExcel = () => {
    const exportRows = displayMode === 'per_dokter' ? expandRowsByDoctor(rows) : rows;
    exportRecapToExcel(exportRows, {
      fileName: `${buildExportBaseName()}.xlsx`,
      dateFormat,
    });
  };

  const handleExportFilteredExcel = (filtered: ScheduleRow[]) => {
    exportRecapToExcel(filtered, {
      fileName: `${buildExportBaseName()}_FILTER.xlsx`,
      dateFormat,
    });
  };

  const handleExportCsv = (filtered: ScheduleRow[]) => {
    exportRecapToCsv(filtered, {
      fileName: `${buildExportBaseName()}.csv`,
      dateFormat,
    });
  };

  const handleFilterDoctorInRecap = (doctorName: string) => {
    setPendingSearch(doctorName);
    setActiveTab('rekap');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        hasData={rows.length > 0}
        onExportExcel={handleExportAllExcel}
      />

      <main className="flex-1">
        {activeTab === 'sumber' && (
          <UploadView
            currentFileName={currentFileName}
            availableSheets={availableSheets}
            selectedSheets={selectedSheets}
            parseSummaries={parseSummaries}
            isProcessing={isProcessing}
            errorMessage={errorMessage}
            hasRows={rows.length > 0}
            onFileSelected={handleFileSelected}
            onToggleSheet={handleToggleSheet}
            onSelectRecommended={handleSelectRecommended}
            onProcessSelected={handleProcessSelected}
            onLoadSample={handleLoadSample}
            onClearAll={handleClearAll}
          />
        )}

        {activeTab === 'rekap' && (
          <RecapTable
            rows={rows}
            fileName={currentFileName}
            displayMode={displayMode}
            onDisplayModeChange={setDisplayMode}
            dateFormat={dateFormat}
            onDateFormatChange={setDateFormat}
            initialSearch={pendingSearch}
            onSearchConsumed={() => setPendingSearch('')}
            onEditRow={setEditingRow}
            onExportCsv={handleExportCsv}
            onExportExcelFiltered={handleExportFilteredExcel}
            onGoToUpload={() => setActiveTab('sumber')}
          />
        )}

        {activeTab === 'ringkasan' && (
          <SummaryView
            rows={rows}
            onFilterDoctorInRecap={handleFilterDoctorInRecap}
            onGoToUpload={() => setActiveTab('sumber')}
          />
        )}
      </main>

      <EditRowModal
        row={editingRow}
        onClose={() => setEditingRow(null)}
        onSave={handleSaveEditedRow}
        onDelete={handleDeleteRow}
      />
    </div>
  );
}
