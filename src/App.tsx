import { useEffect, useRef, useState } from 'react';
import type * as XLSX from 'xlsx';
import type { User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { Header } from './components/Header';
import { UploadView } from './components/UploadView';
import { RecapTable } from './components/RecapTable';
import { SummaryView } from './components/SummaryView';
import { EditRowModal } from './components/EditRowModal';
import { SignInScreen } from './components/SignInScreen';
import {
  clearAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/auth';
import {
  fetchGoogleSheetWithToken,
  SheetsAuthError,
} from './lib/googleSheetsClient';
import {
  classifyActivityCategory,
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
  sheetUrl?: string;
  activeSourceUrl?: string | null;
}

function loadSavedState(): SavedState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedState;
    if (!Array.isArray(parsed.rows)) return null;
    return {
      ...parsed,
      rows: parsed.rows.map((r) => ({
        ...r,
        kategori: r.kategori || classifyActivityCategory(r.topikKegiatan ?? '', r.teksAsli ?? ''),
      })),
    };
  } catch {
    return null;
  }
}

export default function App() {
  const initialSaved = useRef<SavedState | null>(loadSavedState());
  const workbookRef = useRef<XLSX.WorkBook | null>(null);

  // Auth state (strictly gated, token strictly in memory)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // App data state
  const [rows, setRows] = useState<ScheduleRow[]>(initialSaved.current?.rows ?? []);
  const [parseSummaries, setParseSummaries] = useState<SheetParseSummary[]>(
    initialSaved.current?.summaries ?? []
  );
  const [currentFileName, setCurrentFileName] = useState<string | null>(
    initialSaved.current?.fileName ?? null
  );
  const [sheetUrl, setSheetUrl] = useState<string>(initialSaved.current?.sheetUrl ?? '');
  const [activeSourceUrl, setActiveSourceUrl] = useState<string | null>(
    initialSaved.current?.activeSourceUrl ?? null
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>(
    (initialSaved.current?.rows.length ?? 0) > 0 ? 'rekap' : 'sumber'
  );
  const [availableSheets, setAvailableSheets] = useState<SheetInfo[]>([]);
  const [selectedSheets, setSelectedSheets] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [displayMode, setDisplayMode] = useState<DisplayMode>('per_dokter');
  const [dateFormat, setDateFormat] = useState<DateDisplayFormat>('iso');
  const [editingRow, setEditingRow] = useState<ScheduleRow | null>(null);
  const [pendingSearch, setPendingSearch] = useState<string>('');

  // Initialize auth state listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      (reason) => {
        setUser(null);
        setAccessToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
        if (reason) setAuthNotice(reason);
      }
    );
    return unsubscribe;
  }, []);

  // Persist rows, summaries, and last URL in localStorage (never tokens!)
  useEffect(() => {
    try {
      if (rows.length === 0 && !currentFileName && !sheetUrl) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        const payload: SavedState = {
          rows,
          summaries: parseSummaries,
          fileName: currentFileName,
          sheetUrl,
          activeSourceUrl,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      }
    } catch {
      // Ignore storage quota errors for very large spreadsheets
    }
  }, [rows, parseSummaries, currentFileName, sheetUrl, activeSourceUrl]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setAccessToken(result.accessToken);
      setNeedsAuth(false);
    } catch (err) {
      if (err instanceof Error && err.message.includes('tidak terdaftar')) {
        setAuthNotice(err.message);
      } else {
        setAuthNotice(
          'Gagal masuk dengan Google. Pastikan pop-up diizinkan lalu coba lagi.'
        );
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setAccessToken(null);
    setNeedsAuth(true);
    setAuthNotice(null);
  };

  const handleAuthExpired = (message: string) => {
    clearAccessToken();
    setAccessToken(null);
    setNeedsAuth(true);
    setAuthNotice(message);
  };

  const applyLoadedWorkbook = (
    wb: XLSX.WorkBook,
    sourceLabel: string,
    sourceUrl: string | null,
    selectedToParse: string[],
    customSheetInfos?: SheetInfo[]
  ) => {
    workbookRef.current = wb;
    const infos = customSheetInfos ?? inspectWorkbookSheets(wb);
    setAvailableSheets(infos);
    setCurrentFileName(sourceLabel);
    setActiveSourceUrl(sourceUrl);
    setSelectedSheets(selectedToParse);

    if (selectedToParse.length > 0) {
      const { rows: parsedRows, summaries } = parseSelectedSheets(wb, selectedToParse);
      setRows(parsedRows);
      setParseSummaries(summaries);
      if (parsedRows.length > 0) {
        setActiveTab('rekap');
      } else {
        setErrorMessage(
          'Spreadsheet berhasil dibuka, tetapi tidak ditemukan baris jadwal di tab terpilih. Coba pilih tab lain di bawah.'
        );
      }
    }
  };

  const handleFetchFromUrl = async (urlToFetch: string, preferredTabs?: string[]) => {
    if (!accessToken) {
      handleAuthExpired('Sesi akses Google diperlukan. Silakan masuk kembali.');
      return;
    }

    setErrorMessage(null);
    setIsProcessing(true);
    try {
      const { workbook, title, fetchedTabNames, sheetInfos } =
        await fetchGoogleSheetWithToken(urlToFetch, accessToken, preferredTabs);
      setSheetUrl(urlToFetch);
      applyLoadedWorkbook(workbook, title, urlToFetch, fetchedTabNames, sheetInfos);
    } catch (err) {
      if (err instanceof SheetsAuthError) {
        handleAuthExpired(err.message);
        return;
      }
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Gagal mengambil spreadsheet dari Google Sheets.'
      );
      setActiveTab('sumber');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileSelected = async (file: File) => {
    setErrorMessage(null);
    setIsProcessing(true);
    try {
      const wb = await readExcelFile(file);
      const infos = inspectWorkbookSheets(wb);
      const recommended = infos.filter((s) => s.recommended).map((s) => s.name);
      const defaultSelected =
        recommended.length > 0 ? recommended : infos.slice(0, 3).map((s) => s.name);
      applyLoadedWorkbook(wb, file.name, null, defaultSelected);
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

  const handleProcessSelected = async () => {
    if (selectedSheets.length === 0) return;

    // If current source is a live Google Sheet, re-fetch exact selected tabs with token
    if (activeSourceUrl && accessToken) {
      await handleFetchFromUrl(activeSourceUrl, selectedSheets);
      return;
    }

    const wb = workbookRef.current;
    if (!wb) return;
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
    setActiveSourceUrl(null);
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
    setActiveSourceUrl(null);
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

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-teal-700" aria-hidden="true" />
          <span>Memeriksa sesi masuk...</span>
        </div>
      </div>
    );
  }

  if (needsAuth) {
    return (
      <SignInScreen
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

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
            userEmail={user?.email ?? null}
            currentFileName={currentFileName}
            sheetUrl={sheetUrl}
            availableSheets={availableSheets}
            selectedSheets={selectedSheets}
            parseSummaries={parseSummaries}
            isProcessing={isProcessing}
            errorMessage={errorMessage}
            hasRows={rows.length > 0}
            onSheetUrlChange={setSheetUrl}
            onFetchFromUrl={(url) => handleFetchFromUrl(url)}
            onFileSelected={handleFileSelected}
            onToggleSheet={handleToggleSheet}
            onSelectRecommended={handleSelectRecommended}
            onProcessSelected={handleProcessSelected}
            onLoadSample={handleLoadSample}
            onClearAll={handleClearAll}
            onSignOut={handleSignOut}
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
            canRefreshFromUrl={Boolean(activeSourceUrl)}
            isRefreshing={isProcessing}
            onRefreshFromUrl={() => {
              if (activeSourceUrl) handleFetchFromUrl(activeSourceUrl, selectedSheets);
            }}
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
