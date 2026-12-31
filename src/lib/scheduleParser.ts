import * as XLSX from 'xlsx';
import type { ScheduleRow, SheetInfo, SheetParseSummary } from '../types/schedule';

const MONTH_MAP: Record<string, number> = {
  januari: 1, jan: 1, january: 1,
  februari: 2, feb: 2, february: 2, pebruari: 2,
  maret: 3, mar: 3, march: 3,
  april: 4, apr: 4,
  mei: 5, may: 5,
  juni: 6, jun: 6, june: 6,
  juli: 7, jul: 7, july: 7,
  agustus: 8, agu: 8, agt: 8, aug: 8, august: 8,
  september: 9, sep: 9, sept: 9,
  oktober: 10, okt: 10, oct: 10, october: 10,
  november: 11, nov: 11, nopember: 11,
  desember: 12, des: 12, dec: 12, december: 12,
};

const MONTH_NAMES_ID = [
  '',
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const WEEKDAYS_ID = [
  'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu',
];

const WEEKDAY_REGEX = /\b(senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu)\b/i;
const TIME_RANGE_REGEX = /(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})/;
const ANGKATAN_REGEX = /angkatan\s*(20\d{2})/i;

/**
 * Determine whether a sheet tab is one of the primary schedule tabs (JADWAL I, JADWAL II, JADWAL III)
 */
export function isRecommendedScheduleSheet(name: string): boolean {
  const cleaned = name.trim().toUpperCase().replace(/\s+/g, ' ');
  return /^JADWAL\s+(I|II|III)$/.test(cleaned);
}

/**
 * Inspect workbook sheet metadata so user can verify/toggle which tabs to process.
 */
export function inspectWorkbookSheets(workbook: XLSX.WorkBook): SheetInfo[] {
  return workbook.SheetNames.map((name) => {
    const ws = workbook.Sheets[name];
    const ref = ws?.['!ref'];
    let rowCount = 0;
    let colCount = 0;
    if (ref) {
      const range = XLSX.utils.decode_range(ref);
      rowCount = range.e.r - range.s.r + 1;
      colCount = range.e.c - range.s.c + 1;
    }
    return {
      name,
      recommended: isRecommendedScheduleSheet(name),
      rowCount,
      colCount,
    };
  });
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function formatTimeDot(hhmm: string): string {
  if (!hhmm) return '';
  return hhmm.replace(':', '.');
}

export function formatDateId(isoDate: string): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(year, month - 1, day);
  if (Number.isNaN(d.getTime())) return isoDate;
  return `${WEEKDAYS_ID[d.getDay()]}, ${pad2(day)} ${MONTH_NAMES_ID[month]} ${year}`;
}

export function formatDateShortId(isoDate: string): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return `${pad2(day)} ${MONTH_NAMES_ID[month]?.slice(0, 3) ?? match[2]} ${year}`;
}

function parseMinutes(hhmm: string): number | null {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function computeDurationMinutes(start: string, end: string): number {
  const s = parseMinutes(start);
  const e = parseMinutes(end);
  if (s === null || e === null || e <= s) return 0;
  return e - s;
}

export function formatDuration(minutes: number): string {
  if (minutes <= 0) return '-';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} mnt`;
  if (m === 0) return `${h} jam`;
  return `${h} j ${m} mnt`;
}

/**
 * Parse a date cell value (string like "Senin / 14 September 2026", Excel serial, or Date)
 */
export function parseIndonesianDate(raw: unknown): { iso: string; label: string } | null {
  if (raw === null || raw === undefined) return null;

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = raw.getMonth() + 1;
    const d = raw.getDate();
    const iso = `${y}-${pad2(m)}-${pad2(d)}`;
    return { iso, label: formatDateId(iso) };
  }

  if (typeof raw === 'number' && raw > 30000 && raw < 80000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const iso = `${parsed.y}-${pad2(parsed.m)}-${pad2(parsed.d)}`;
      return { iso, label: formatDateId(iso) };
    }
  }

  const text = String(raw).replace(/\s+/g, ' ').trim();
  if (!text) return null;

  // Pattern: "Senin / 14 September 2026" or "14 September 2026"
  const idMatch = text.match(/(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/);
  if (idMatch) {
    const day = Number(idMatch[1]);
    const monthKey = idMatch[2].toLowerCase();
    const month = MONTH_MAP[monthKey];
    const year = Number(idMatch[3]);
    if (month && day >= 1 && day <= 31) {
      const iso = `${year}-${pad2(month)}-${pad2(day)}`;
      return { iso, label: formatDateId(iso) };
    }
  }

  // Pattern: "14/09/2026" or "14-09-2026"
  const slashMatch = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
  if (slashMatch) {
    const day = Number(slashMatch[1]);
    const month = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const iso = `${year}-${pad2(month)}-${pad2(day)}`;
      return { iso, label: formatDateId(iso) };
    }
  }

  // Pattern: "2026-09-14"
  const isoMatch = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    const iso = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    return { iso, label: formatDateId(iso) };
  }

  return null;
}

/**
 * Normalize time token like "07.00" or "7:50" or typo "11.000" -> "07:00"
 */
function normalizeTimeToken(raw: string): string | null {
  const cleaned = raw.trim().replace(/,/g, '.');
  const m = cleaned.match(/^(\d{1,2})[:.](\d{2})\d?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return `${pad2(h)}:${pad2(min)}`;
}

export function parseTimeRange(raw: string): { start: string; end: string } | null {
  if (!raw) return null;
  const match = raw.match(TIME_RANGE_REGEX);
  if (!match) return null;
  const start = normalizeTimeToken(`${match[1]}:${match[2]}`);
  const end = normalizeTimeToken(`${match[3]}:${match[4]}`);
  if (!start || !end) return null;
  return { start, end };
}

/**
 * Extract clean Angkatan label from column header, e.g.
 * "KBE / Angkatan 2026 / IBD 1_minggu 3 / Angkatan 2026" -> "Angkatan 2026"
 */
export function extractAngkatanLabel(header: string): string {
  const match = header.match(ANGKATAN_REGEX);
  if (match) return `Angkatan ${match[1]}`;
  return header.replace(/\s+/g, ' ').trim();
}

const ROOM_PATTERN =
  /\b(ONLINE|OFFLINE|DARING|LURING|ZOOM|K\.\s?\d+(?:\.\d+)*|R\.?\s*(?:Skills?\s*Lab|Tutorial|KK|Kuliah|Kelas|Seminar|Sidang|CBT|OSCE|Diskusi|Pleno)(?:\s*\d+(?:\s*(?:[,&-]|dan)\s*\d+)*)?|Tutorial\s*\d+(?:\s*(?:[,&-]|dan)\s*\d+)*|KK\s*\d+(?:\s*(?:[,&-]|dan)\s*\d+)*|Lab\.?\s*[A-Za-z]+(?:\s+[A-Za-z]+)?|Teater\s*(?:Gd\.?|Gedung)?\s*[IVX\d]+(?:\s*Lt\.?\s*\d+)?|Gedung\s*[A-Za-z0-9.]+(?:\s*Lt\.?\s*\d+)?|Gd\.?\s*[A-Za-z0-9.]+(?:\s*Lt\.?\s*\d+)?|Auditorium(?:\s*[A-Za-z0-9.]+)?|Aula(?:\s*[A-Za-z0-9.]+)?|Sesuai\s+Kesepakatan(?:\s+dengan\s+Pembimbing)?)\b/i;

const NON_DOCTOR_NAME_PATTERN =
  /([A-Za-z][A-Za-z.'\s]{2,40},\s*(?:M\.?\s*Kom|S\.?\s*Kom|M\.?\s*Kes|S\.?\s*Ked|S\.?\s*KM|M\.?\s*KM|M\.?\s*Si|M\.?\s*Sc|M\.?\s*Pd|M\.?\s*Farm|Apt\.?|S\.?\s*Si|Ph\.?\s*D|M\.?\s*Psi|S\.?\s*Psi|M\.?\s*T|S\.?\s*T|M\.?\s*Kep|Ns\.?)(?:\s*,?\s*(?:M\.?\s*Kom|S\.?\s*Kom|M\.?\s*Kes|M\.?\s*Si|M\.?\s*Sc|Ph\.?\s*D|Apt\.?))*)/i;

const DOCTOR_TOKEN_REGEX =
  /(?:^|[\s(/,;\-:–—])\b((?:prof\.?\s*)?(?:dr\.|dr,|dr(?=\s+[A-Za-z]))\s*[A-Za-z][A-Za-z.'`-]+(?:\s+[A-Za-z][A-Za-z.'`-]+){0,3}(?:\s*,\s*(?:Sp\.?\s*[A-Za-z]{1,4}(?:\s*\([A-Z]\))?(?:\s*,?\s*[A-Z]{2,5})*|M\.?\s*(?:Kes|Si|Sc|Biomed|Ked|Pd|KM|Kom|H)|Ph\.?\s*D|S\.?\s*(?:H|Psi|KM|Ked)|FINASIM|FISR|FACS|MH|MM|MKM))?)/gi;

const NOISE_AFTER_DOCTOR_WORDS = new Set([
  'dan', 'atau', 'untuk', 'pada', 'dengan', 'di', 'ke', 'dari', 'yang',
  'tutorial', 'kk', 'kelompok', 'kel', 'sesi', 'kelas', 'ruang', 'online',
  'offline', 'k', 'utb', 'mulai', 'jam', 'digantikan', 'pleno', 'kuliah',
]);

function cleanDoctorName(raw: string): string {
  let s = raw
    .replace(/\s+/g, ' ')
    .replace(/^[\s(/,;\-:–—]+/, '')
    .replace(/[\s)/,;\-:–—]+$/, '')
    .trim();

  // Strip accidental trailing replacement phrases
  s = s.replace(/\s*[-–—]?\s*digantikan\b.*$/i, '').trim();

  // Fix typo "dr, Adelia" -> "dr. Adelia"
  s = s.replace(/^dr,\s*/i, 'dr. ');
  // Normalize "dr Reza" / "dr.Reza" -> "dr. Reza"
  s = s.replace(/^(prof\.?\s+)?(dr)\.?\s*/i, (_, prof, dr) => {
    const isUpper = dr === 'Dr';
    const prefix = prof ? `${prof.trim().replace(/\.?$/, '.')} ` : '';
    return `${prefix}${isUpper ? 'Dr.' : 'dr.'} `;
  });

  // Remove trailing room/time/status leakage (e.g. "Sp.A K.3.3 UTB", "dr. Wilson (Tutorial 3)")
  s = s.replace(/\s+(?:K\.\d+(?:\.\d+)*|UTB|ONLINE|OFFLINE|Tutorial\s*\d.*|KK\s*\d.*|R\.\s*.*)$/i, '').trim();
  s = s.replace(/\s*\([^)]*$/, '').trim();
  s = s.replace(/[\s,;:.\-–—]+$/, '').trim();

  // Trim dangling noise words after name (when no specialist comma)
  if (!/Sp\./i.test(s) && !/M\./i.test(s)) {
    const parts = s.split(' ');
    while (parts.length > 2) {
      const last = parts[parts.length - 1].toLowerCase().replace(/[^a-z]/g, '');
      if (NOISE_AFTER_DOCTOR_WORDS.has(last)) {
        parts.pop();
      } else {
        break;
      }
    }
    s = parts.join(' ');
  }

  return s.replace(/\s+/g, ' ').trim();
}

function splitAndExtractDoctors(segment: string): { doctors: string[]; replacementNote: string } {
  const doctors: string[] = [];
  let replacementNote = '';

  const pushDoctor = (name: string) => {
    const cleaned = cleanDoctorName(name);
    if (cleaned.length < 4) return;
    // Filter accidental non-names like "dr. dan"
    const body = cleaned.replace(/^(prof\.\s+)?dr\.\s*/i, '').trim();
    if (!body || body.length < 2) return;
    if (/digantikan/i.test(cleaned)) return;

    const key = cleaned.toLowerCase().replace(/\s+/g, ' ');
    const exactIdx = doctors.findIndex((d) => d.toLowerCase().replace(/\s+/g, ' ') === key);
    if (exactIdx >= 0) return;

    // If an existing entry is a shorter prefix of this one (e.g. "dr. X, Sp.P" vs "dr. X, Sp.P (K),FISR"), keep the longer
    const shorterIdx = doctors.findIndex((d) => key.startsWith(d.toLowerCase().replace(/\s+/g, ' ')));
    if (shorterIdx >= 0) {
      doctors[shorterIdx] = cleaned;
      return;
    }
    // If this new one is a shorter prefix of an existing entry, skip it
    const hasLonger = doctors.some((d) => d.toLowerCase().replace(/\s+/g, ' ').startsWith(key));
    if (hasLonger) return;

    doctors.push(cleaned);
  };

  // Detect replacement notes like "digantikan dr.wilson"
  const replaceMatch = segment.match(/(digantikan(?:\s+oleh)?\s+(?:dr\.?\s*[A-Za-z][A-Za-z.\s,'-]{1,35}?)(?=\s*\(|\/|$))/i);
  if (replaceMatch) {
    replacementNote = replaceMatch[1].replace(/\s+/g, ' ').trim();
  }

  // Normalize typos & spacing before tokenizing
  const normalized = segment
    .replace(/\bdr,\s*/gi, 'dr. ')
    .replace(/\b(dr)\s+([A-Z][a-z])/g, '$1. $2')
    .replace(/\b(Dr)\s+([A-Z][a-z])/g, '$1. $2')
    .replace(/\b(dr)\.(?=[A-Za-z])/gi, '$1. ')
    .replace(/\b(dr)\s*-\s*/gi, 'dr. ');

  // Primary split on word-boundary dr./Dr. markers (handles lists, parens, replacement phrases cleanly)
  const splitByDrBoundary = normalized.split(/(?=\b(?:prof\.?\s*)?(?:dr|Dr)\.\s+[A-Za-z])/);
  if (splitByDrBoundary.length > 1) {
    for (const chunk of splitByDrBoundary) {
      if (!/^(?:prof\.?\s*)?(?:dr|Dr)\.\s+[A-Za-z]/.test(chunk.trim())) continue;
      const head = chunk
        .trim()
        .replace(/\s*(?:\/{1,2}|;|–|—|\s-\s|-?\s*digantikan\b|UTB\b|K\.\d|R\.|Tutorial\s*\d|KK\s*\d|Lab\s+|Gedung\s+|Gd\.|Teater\s+|ONLINE|OFFLINE|mulai\s+jam).*$/i, '')
        .trim();

      // Remove unmatched trailing paren unless it's "(K)" for consultant specialist like "Sp.P (K)"
      let cleanedHead = head;
      const closeIdx = cleanedHead.indexOf(')');
      if (closeIdx >= 0) {
        const beforeClose = cleanedHead.slice(0, closeIdx + 1);
        if (!/\(K\)$/i.test(beforeClose)) {
          cleanedHead = cleanedHead.slice(0, closeIdx).trim();
        }
      }

      // Split on commas while preserving specialist suffixes like "Sp.P (K),FISR" or "Sp.MK"
      const commaParts = cleanedHead.split(',');
      let assembled = commaParts[0].trim();
      for (let i = 1; i < commaParts.length; i++) {
        const p = commaParts[i].trim().replace(/\)+$/, '').trim();
        if (/^(?:Sp\.?\s*[A-Za-z]|M\.?\s*[A-Za-z]|Ph\.?\s*D|FISR|FINASIM|FACS|S\.?\s*[A-Za-z]|MH\b|MM\b|MKM\b)/i.test(p)) {
          assembled += `, ${p}`;
        } else {
          break;
        }
      }
      pushDoctor(assembled);
    }
  }

  // Secondary regex pass in case something slipped through
  if (doctors.length === 0) {
    DOCTOR_TOKEN_REGEX.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = DOCTOR_TOKEN_REGEX.exec(normalized)) !== null) {
      pushDoctor(m[1]);
    }
  }

  // Fallback for non-medical lecturers like "WILDANIL GHOZI, M.Kom"
  if (doctors.length === 0) {
    const nonDocMatch = segment.match(NON_DOCTOR_NAME_PATTERN);
    if (nonDocMatch) {
      pushDoctor(nonDocMatch[1]);
    }
  }

  return { doctors, replacementNote };
}

function extractRoom(raw: string): string {
  const candidates: string[] = [];

  // 1. Check parentheses first (highest precision: "(K.3.7)", "(Tutorial 3,4,5,6,7)", "(ONLINE)", "(Lab Anatomi)", "(KK 5,6,7)")
  const parenMatches = raw.matchAll(/\(([^)]+)\)/g);
  for (const pm of parenMatches) {
    const inside = pm[1].trim();
    if (/^mulai\s+jam/i.test(inside)) continue;
    if (/^\d+\s*[×x]\s*\d+/i.test(inside)) continue;
    if (/^K$/i.test(inside)) continue;
    if (/\b(?:dr\.?|Dr\.?)\s+[A-Za-z]/i.test(inside)) continue;
    const m = inside.match(ROOM_PATTERN);
    if (m) {
      candidates.push(inside.length <= 32 ? inside.replace(/,\s*$/, '').trim() : m[0]);
    }
  }

  // 2. Check segments AFTER the first slash (`/` or `//`) or after a trailing ` - `
  const slashParts = raw.split(/\s*\/\/\s*|\s*\/\s*/);
  for (let i = 1; i < slashParts.length; i++) {
    const cleaned = slashParts[i].replace(/\s*\bUTB\b\s*/gi, ' ').trim();
    if (!cleaned) continue;
    if (/^(ONLINE|OFFLINE|DARING|LURING|ZOOM)$/i.test(cleaned)) {
      candidates.push(cleaned.toUpperCase() === 'ONLINE' ? 'ONLINE' : cleaned);
      continue;
    }
    if (/^Sesuai\s+Kesepakatan/i.test(cleaned)) {
      candidates.push(cleaned);
      continue;
    }
    const m = cleaned.match(ROOM_PATTERN);
    if (m) {
      candidates.push(m[0].replace(/,\s*$/, '').trim());
    }
  }

  // 3. Check trailing token after ` - ` on the full text (e.g. "... - Teater Gd I Lt 6", "... - K.3.7", "... - TUTORIAL 5")
  const dashParts = raw.split(/\s+-\s+/);
  if (dashParts.length > 1) {
    const tail = dashParts[dashParts.length - 1].replace(/\s*\bUTB\b\s*/gi, ' ').trim();
    if (tail && !/\b(?:dr\.?|Dr\.?)\s+[A-Za-z]/i.test(tail)) {
      const m = tail.match(ROOM_PATTERN);
      if (m) candidates.push(m[0].replace(/,\s*$/, '').trim());
    }
  }

  // 4. Fallback: explicit room code like K.3.3 / K.3.7 / Lab Anatomi / R.Skills Lab / R.KK 4,5,6 anywhere in text
  if (candidates.length === 0) {
    const strongRoomMatch = raw.match(
      /\b(ONLINE|OFFLINE|K\.\s?\d+(?:\.\d+)+|R\.?\s*(?:Skills?\s*Lab|Tutorial\s*\d+(?:\s*(?:[,&-]|dan)\s*\d+)*|KK\s*\d+(?:\s*(?:[,&-]|dan)\s*\d+)*)|Lab\.?\s*[A-Za-z]+|Teater\s*(?:Gd\.?|Gedung)?\s*[IVX\d]+(?:\s*Lt\.?\s*\d+)?|Gedung\s*[A-Za-z0-9.]+)\b/i
    );
    if (strongRoomMatch) {
      candidates.push(strongRoomMatch[0].trim());
    }
  }

  // Deduplicate keeping the longest / most specific match
  const uniq: string[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    const normalized = c.replace(/\s+/g, ' ').replace(/[.,;:]+$/, '').trim();
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    if ([...seen].some((existing) => existing.includes(key))) continue;
    const idxToReplace = uniq.findIndex((existing) => key.includes(existing.toLowerCase()));
    if (idxToReplace >= 0) {
      seen.delete(uniq[idxToReplace].toLowerCase());
      uniq[idxToReplace] = normalized;
      seen.add(key);
    } else {
      uniq.push(normalized);
      seen.add(key);
    }
  }

  return uniq.slice(0, 2).join(' / ');
}

function extractInlineTimeOverride(
  raw: string,
  baseStart: string,
  baseEnd: string
): { start: string; end: string; note: string } {
  // Pattern: "pk.12.00-12.15" or "pukul 12.00 - 12.15"
  const pkRange = raw.match(/(?:pk\.?|pukul)\s*(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})/i);
  if (pkRange) {
    const s = normalizeTimeToken(`${pkRange[1]}:${pkRange[2]}`);
    const e = normalizeTimeToken(`${pkRange[3]}:${pkRange[4]}`);
    if (s && e) {
      return { start: s, end: e, note: `Jam inline: ${s}-${e}` };
    }
  }

  // Pattern: "(Mulai jam 16.00)" or "(mulai jam 11.000)"
  const startOnly = raw.match(/mulai\s+jam\s*(\d{1,2})[:.](\d{2,3})/i);
  if (startOnly) {
    const s = normalizeTimeToken(`${startOnly[1]}:${startOnly[2]}`);
    if (s) {
      return { start: s, end: baseEnd, note: `Mulai jam ${s}` };
    }
  }

  return { start: baseStart, end: baseEnd, note: '' };
}

function cleanTopicText(raw: string, doctors: string[], room: string): string {
  // Collapse newlines into " - " for code lines like "KBE-KP-01\nKuliah Interaktif..."
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let text = lines.join(' - ');

  // Remove inline UTB tag glued directly to "Kuliah" like "UTBKuliah Pakar:"
  text = text.replace(/^UTB(?=[A-Z])/g, '').replace(/\s+\bUTB\b\s*$/gi, '');

  // If the cell uses `//`, the topic is before the first `//`
  if (text.includes('//')) {
    const beforeDoubleSlash = text.split('//')[0].trim();
    if (beforeDoubleSlash.length >= 4) {
      text = beforeDoubleSlash;
    }
  } else if (text.includes('/')) {
    // Keep parts that are NOT purely a doctor list, room, or schedule replacement note
    const parts = text.split('/').map((p) => p.trim()).filter(Boolean);
    const topicParts: string[] = [];
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (i === 0) {
        topicParts.push(part);
        continue;
      }
      const hasDoctor =
        /\b(?:prof\.?\s*)?(?:dr\.?|dr,)\s*[A-Za-z]/i.test(part) ||
        NON_DOCTOR_NAME_PATTERN.test(part);
      const isRoomOnly =
        /^(ONLINE|OFFLINE|DARING|LURING|ZOOM|K\.\d+(?:\.\d+)*|R\.?\s*[\w\s\d,&-]+|Tutorial\s*[\d,\s&-]+|KK\s*[\d,\s&-]+|Lab\.?\s*[\w\s]+|Gedung\s*[\w.\s]+|Gd\.?\s*[\w.\s]+|Teater\s*[\w.\s]+|Sesuai\s+Kesepakatan.*)$/i.test(
          part
        );
      if (!hasDoctor && !isRoomOnly) {
        topicParts.push(part);
      }
    }
    text = topicParts.join(' / ');
  }

  // Strip parenthesized doctor lists, rooms, and "mulai jam" hints from topic
  text = text.replace(/\(([^)]+)\)/g, (full, inside: string) => {
    const trimmed = inside.trim();
    if (/\b(?:dr\.?|Dr\.?)\s+[A-Za-z]/i.test(trimmed)) return '';
    if (/^mulai\s+jam/i.test(trimmed)) return '';
    if (
      /^(ONLINE|OFFLINE|DARING|LURING|K\.\d+(?:\.\d+)*|R\.?\s*[\w\s\d,&-]+|Tutorial\s*[\d,\s&-]+|KK\s*[\d,\s&-]+|Lab\.?\s*[\w\s]+)$/i.test(
        trimmed
      )
    ) {
      return '';
    }
    return full;
  });

  // Strip trailing "- dr. Reza" or "-dr. Rahel" or "- K.3.7" or "- TUTORIAL 5"
  text = text.replace(/\s*[-–—]\s*(?:prof\.?\s*)?\b(?:dr\.?|Dr\.?)\s*.*$/i, '');
  text = text.replace(/\s*[-–—]\s*(?:K\.\d+(?:\.\d+)*|TUTORIAL\s*\d+|ONLINE|OFFLINE|Teater\s+.*|Gedung\s+.*|R\.?\s*[\w\s\d]+)$/i, '');

  // If doctors were embedded directly inside the topic without a slash, cut at word-boundary "dr."
  if (doctors.length > 0 && /\b(?:dr\.?|Dr\.?)\s*[A-Za-z]/i.test(text)) {
    text = text.replace(/[:\s,-]*(?:prof\.?\s*)?\b(?:dr\.?|dr,)\s*[A-Za-z].*$/i, '');
  }

  if (room) {
    const escapedRoom = room.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(`\\s*[-–—/]?\\s*${escapedRoom}\\s*$`, 'i'), '');
  }

  // Strip trailing inline time like pk.12.00-12.15
  text = text.replace(/\s*(?:pk\.?|pukul)\s*\d{1,2}[:.]\d{2}\s*[-–—]\s*\d{1,2}[:.]\d{2}\s*$/i, '');

  // Final cleanup
  text = text
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—:/,]+/, '')
    .replace(/[\s\-–—:/,]+$/, '')
    .trim();

  return text || raw.replace(/\s+/g, ' ').trim();
}

/**
 * Automatically classify a schedule activity into its teaching category.
 * Handles FK Dinus conventions carefully (e.g. UTB/UAB exam tags vs "UTBKuliah Pakar" syllabus markers,
 * UPRAK for anatomy/physiology/PA/PK/histology practical exams, MKDU for general non-FK courses).
 */
export function classifyActivityCategory(topik: string, rawText: string): string {
  const t = topik.replace(/\s+/g, ' ').trim();
  const r = rawText.replace(/\s+/g, ' ').trim();
  const combined = `${t} | ${r}`;

  // 1. MKDU — Non-FK general university courses (check early for PTI, Bahasa, Agama, Kewirausahaan, Pancasila, etc.)
  const mkduRegex =
    /\b(bahasa\s+inggris|b\.?\s*inggris|english|bahasa\s+indonesia|b\.?\s*indonesia|bindo|kewirausahaan|entrepreneur(?:ship)?|technopreneur(?:ship)?|agama(?:\s+(?:islam|kristen|katolik|hindu|buddha|budha|konghucu))?|pendidikan\s+agama|\bpai\b|pancasila|kewarganegaraan|\bpkn\b|\bppkn\b|wawasan\s+kebangsaan|bela\s+negara|\bmkdu\b|character\s+building|pengembangan\s+karakter|pengantar\s+teknologi\s+informasi|\bpti\b|olahraga)\b/i;

  // 2. UTB — Ujian Tengah Blok (avoid false positive on syllabus markers like "UTBKuliah Pakar" or trailing "K.3.3 UTB")
  const isUtbMarkerOnLecture =
    /^UTB\s*Kuliah/i.test(r) ||
    (/\b(kuliah\s+pakar|pleno|tutorial)\b/i.test(t) && !/\b(ujian\s+tengah\s+blok|remidi\s+utb|remedial\s+utb|uts\s+blok)\b/i.test(combined));
  if (
    /\b(ujian\s+tengah\s+blok|remidi\s+utb|remedial\s+utb|uts\s+blok)\b/i.test(combined) ||
    (!isUtbMarkerOnLecture && /\bUTB\b/i.test(t))
  ) {
    return 'UTB';
  }

  // 3. UAB — Ujian Akhir Blok (avoid false positive on syllabus markers attached to lectures)
  const isUabMarkerOnLecture =
    /^UAB\s*Kuliah/i.test(r) ||
    (/\b(kuliah\s+pakar|pleno|tutorial)\b/i.test(t) && !/\b(ujian\s+akhir\s+blok|remidi\s+uab|remedial\s+uab|uas\s+blok)\b/i.test(combined));
  if (
    /\b(ujian\s+akhir\s+blok|remidi\s+uab|remedial\s+uab|uas\s+blok)\b/i.test(combined) ||
    (!isUabMarkerOnLecture && /\bUAB\b/i.test(t))
  ) {
    return 'UAB';
  }

  // 4. UPRAK — Ujian Praktikum (anatomi, fisiologi, PA, PK, histo, mikro, farmako, biokim, parasito, etc.)
  if (
    /\b(uprak|ujian\s+(?:remidi\s+|remedial\s+)?praktikum|remidi\s+(?:ujian\s+)?praktikum|remedial\s+(?:ujian\s+)?praktikum|ujian\s+(?:anatomi|fisiologi|histologi|histo|patologi|pa|pk|mikrobiologi|farmakologi|farmako|biokimia|parasitologi))\b/i.test(
      combined
    )
  ) {
    return 'UPRAK';
  }

  // 5. OSCE (ujian/remidi/briefing OSCE)
  if (/\b(osce)\b/i.test(combined)) {
    return 'OSCE';
  }

  // 6. MKDU check (runs BEFORE generic UTS/UAS/Kuliah so "PTI-KP-01 Pengantar Teknologi Informasi" & "UTS PTI" become MKDU)
  if (mkduRegex.test(combined)) {
    return 'MKDU';
  }

  // 7. Generic exams (UTS / UAS / Ujian)
  if (/\b(uts|uas|ujian|remidi|remedial)\b/i.test(t)) {
    return 'UJIAN';
  }

  // 8. PLENO (check before Kuliah Pakar / Tutorial)
  if (/\b(pleno)\b/i.test(t) || /-PL-\d+/i.test(r)) {
    return 'PLENO';
  }

  // 9. KULIAH PAKAR (match even when syllabus tag like "UTB" is glued directly before "Kuliah Pakar")
  if (/kuliah\s+pakar/i.test(combined)) {
    return 'KULIAH PAKAR';
  }

  // 10. KULIAH PENGANTAR / Pengantar Blok
  if (/\b(kuliah\s+pengantar|pengantar\s+blok)\b/i.test(combined) || /-KP-00\b/i.test(r)) {
    return 'KULIAH PENGANTAR';
  }

  // 11. TUTORIAL
  if (/\b(tutorial|tutor)\b/i.test(t) || /-TUT-\d+/i.test(r)) {
    return 'TUTORIAL';
  }

  // 12. PRAKTIKUM (after UPRAK!)
  if (/\b(praktikum)\b/i.test(t) || /-PR-/i.test(r)) {
    return 'PRAKTIKUM';
  }

  // 13. KK — Keterampilan Klinik / Skills Lab
  if (
    /\b(keterampilan\s+klinik|skills?\s*lab)\b/i.test(combined) ||
    /-KK-\d+/i.test(r) ||
    /^KK\s*[\dIVX]+[:\s-]/i.test(t)
  ) {
    return 'KK';
  }

  // 14. PENUGASAN TERSTRUKTUR
  if (/\b(penugasan\s+terstruktur|tugas\s+terstruktur)\b/i.test(combined) || /-PT-\d+/i.test(r)) {
    return 'PENUGASAN TERSTRUKTUR';
  }

  // 15. BELAJAR MANDIRI
  if (/\b(belajar\s+mandiri)\b/i.test(combined) || /-BM-\d+/i.test(r)) {
    return 'BELAJAR MANDIRI';
  }

  // 16. SKRIPSI / PENULISAN ILMIAH
  if (/\b(skripsi|penulisan\s+ilmiah|semhas|seminar\s+hasil|sidang|bimbingan)\b/i.test(combined)) {
    return 'SKRIPSI / PENULISAN ILMIAH';
  }

  // 17. Remaining KP (Kuliah Pakar / Kuliah interaktif codes)
  if (/\b(kuliah)\b/i.test(t) || /-KP-?\d+/i.test(r)) {
    return 'KULIAH PAKAR';
  }

  return 'LAINNYA';
}

export function parseActivityCell(params: {
  rawText: string;
  angkatanFull: string;
  sumberTab: string;
  startRow1Based: number;
  endRow1Based: number;
  dateInfo: { iso: string; label: string } | null;
  baseStart: string;
  baseEnd: string;
  idPrefix: string;
}): ScheduleRow {
  const {
    rawText,
    angkatanFull,
    sumberTab,
    startRow1Based,
    endRow1Based,
    dateInfo,
    baseStart,
    baseEnd,
    idPrefix,
  } = params;

  const trimmedRaw = rawText.trim();
  const angkatan = extractAngkatanLabel(angkatanFull);
  const { doctors, replacementNote } = splitAndExtractDoctors(trimmedRaw);
  const room = extractRoom(trimmedRaw);
  const timeOverride = extractInlineTimeOverride(trimmedRaw, baseStart, baseEnd);
  const topic = cleanTopicText(trimmedRaw, doctors, room);
  const kategori = classifyActivityCategory(topic, trimmedRaw);

  const tanggal = dateInfo?.iso ?? '';
  const tanggalLabel = dateInfo?.label ?? '';
  const jamMulai = timeOverride.start;
  const jamSelesai = timeOverride.end;
  const waktuMulai = tanggal && jamMulai ? `${tanggal} ${jamMulai}` : tanggal || jamMulai;
  const waktuSelesai = tanggal && jamSelesai ? `${tanggal} ${jamSelesai}` : tanggal || jamSelesai;
  const durasiMenit = computeDurationMinutes(jamMulai, jamSelesai);

  const notes = [timeOverride.note, replacementNote].filter(Boolean);
  const reviewReasons: string[] = [];
  if (!tanggal) reviewReasons.push('Tanggal tidak terdeteksi');
  if (!jamMulai || !jamSelesai) reviewReasons.push('Jam tidak terdeteksi');
  if (doctors.length === 0 && !/^(UTS|UAS|UJIAN|REMIDI|SEMHAS|PENGAMBILAN DATA|LIBUR|ISTIRAHAT)/i.test(topic)) {
    reviewReasons.push('Dokter pengajar belum terdeteksi');
  }
  if (!room && !/^(UTS|UAS|UJIAN|REMIDI|PENGAMBILAN DATA|LIBUR|ISTIRAHAT)/i.test(topic)) {
    reviewReasons.push('Ruangan belum terdeteksi');
  }

  return {
    id: `${idPrefix}-r${startRow1Based}`,
    angkatan,
    angkatanFull: angkatanFull.replace(/\s+/g, ' ').trim(),
    sumberTab,
    barisSumber: startRow1Based === endRow1Based ? `${startRow1Based}` : `${startRow1Based}-${endRow1Based}`,
    barisMulai: startRow1Based,
    barisSelesai: endRow1Based,
    topikKegiatan: topic,
    kategori,
    tanggal,
    tanggalLabel,
    jamMulai,
    jamSelesai,
    waktuMulai,
    waktuSelesai,
    durasiMenit,
    dokterPengajar: doctors.join(', '),
    dokterList: doctors,
    ruangan: room,
    teksAsli: trimmedRaw,
    catatan: notes.join(' · '),
    needsReview: reviewReasons.length > 0,
    reviewReason: reviewReasons.join('; '),
  };
}

/**
 * Parse a single worksheet from SheetJS into structured ScheduleRow[].
 * Automatically handles:
 *  - Different column offsets (JADWAL I: date A / time B / data C..F vs JADWAL II/III: date B / time C / data D..G)
 *  - Multiple week blocks stacked vertically in the same sheet
 *  - Merged cells (emitting each activity once with the full spanned start/end times)
 */
export function parseWorksheet(
  ws: XLSX.WorkSheet,
  sheetName: string
): { rows: ScheduleRow[]; summary: SheetParseSummary } {
  const ref = ws['!ref'];
  if (!ref) {
    return {
      rows: [],
      summary: {
        sheetName,
        rowsExtracted: 0,
        reviewCount: 0,
        detectedAngkatan: [],
        warnings: ['Sheet kosong'],
      },
    };
  }

  const range = XLSX.utils.decode_range(ref);
  const merges = ws['!merges'] ?? [];

  // Map top-left coordinate "r,c" -> merge range, and covered non-origin cells -> origin "r,c"
  const mergeByOrigin = new Map<string, XLSX.Range>();
  const coveredByMerge = new Map<string, { originR: number; originC: number; endR: number; endC: number }>();
  for (const m of merges) {
    const key = `${m.s.r},${m.s.c}`;
    mergeByOrigin.set(key, m);
    for (let r = m.s.r; r <= m.e.r; r++) {
      for (let c = m.s.c; c <= m.e.c; c++) {
        if (r === m.s.r && c === m.s.c) continue;
        coveredByMerge.set(`${r},${c}`, {
          originR: m.s.r,
          originC: m.s.c,
          endR: m.e.r,
          endC: m.e.c,
        });
      }
    }
  }

  const getCellText = (r: number, c: number): string => {
    const addr = XLSX.utils.encode_cell({ r, c });
    const cell = ws[addr];
    if (!cell || cell.v === undefined || cell.v === null) return '';
    if (cell.t === 'n' && cell.v > 30000 && cell.v < 80000 && cell.w && /\d/.test(cell.w)) {
      return cell.w.trim();
    }
    if (cell.w && typeof cell.w === 'string') return cell.w.trim();
    return String(cell.v).trim();
  };

  const getCellRaw = (r: number, c: number): unknown => {
    const addr = XLSX.utils.encode_cell({ r, c });
    const cell = ws[addr];
    if (!cell) return null;
    if (cell.w && typeof cell.w === 'string' && /[A-Za-z]/.test(cell.w)) return cell.w;
    return cell.v ?? null;
  };

  // Detect all header rows containing "Angkatan 202x" in >= 2 columns
  interface BlockConfig {
    headerRow: number;
    cohortCols: { col: number; headerText: string }[];
    dateCol: number;
    timeCol: number;
  }

  const detectDateAndTimeCols = (headerRow: number, firstCohortCol: number): { dateCol: number; timeCol: number } => {
    let timeCol = Math.max(0, firstCohortCol - 1);
    let dateCol = Math.max(0, timeCol - 1);

    // Scan up to 40 rows below header to find which column contains time ranges and Indonesian dates
    const timeHits = new Map<number, number>();
    const dateHits = new Map<number, number>();
    const maxScanR = Math.min(range.e.r, headerRow + 45);
    const maxScanC = Math.min(range.e.c, Math.max(firstCohortCol, 3));

    for (let r = headerRow + 1; r <= maxScanR; r++) {
      for (let c = range.s.c; c < maxScanC; c++) {
        const txt = getCellText(r, c);
        if (!txt) continue;
        if (TIME_RANGE_REGEX.test(txt)) {
          timeHits.set(c, (timeHits.get(c) ?? 0) + 1);
        } else if (WEEKDAY_REGEX.test(txt) || parseIndonesianDate(getCellRaw(r, c))) {
          dateHits.set(c, (dateHits.get(c) ?? 0) + 1);
        }
      }
    }

    let bestTimeScore = 0;
    for (const [c, score] of timeHits.entries()) {
      if (score > bestTimeScore) {
        bestTimeScore = score;
        timeCol = c;
      }
    }

    let bestDateScore = 0;
    for (const [c, score] of dateHits.entries()) {
      if (c === timeCol) continue;
      if (score > bestDateScore) {
        bestDateScore = score;
        dateCol = c;
      }
    }

    return { dateCol, timeCol };
  };

  const blocks: BlockConfig[] = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    const cohorts: { col: number; headerText: string }[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      const text = getCellText(r, c);
      if (text && ANGKATAN_REGEX.test(text)) {
        cohorts.push({ col: c, headerText: text });
      }
    }
    if (cohorts.length >= 2) {
      const firstCol = cohorts[0].col;
      const { dateCol, timeCol } = detectDateAndTimeCols(r, firstCol);
      blocks.push({
        headerRow: r,
        cohortCols: cohorts,
        dateCol,
        timeCol,
      });
    }
  }

  if (blocks.length === 0) {
    return {
      rows: [],
      summary: {
        sheetName,
        rowsExtracted: 0,
        reviewCount: 0,
        detectedAngkatan: [],
        warnings: ['Tidak ditemukan baris header dengan kolom "Angkatan 20XX". Pastikan format sheet sesuai jadwal kuliah.'],
      },
    };
  }

  // Build row-level time slot lookup per block
  const extractedRows: ScheduleRow[] = [];
  const detectedAngkatanSet = new Set<string>();
  const warnings: string[] = [];

  for (let b = 0; b < blocks.length; b++) {
    const block = blocks[b];
    const endRow = b + 1 < blocks.length ? blocks[b + 1].headerRow - 1 : range.e.r;

    for (const cc of block.cohortCols) {
      detectedAngkatanSet.add(extractAngkatanLabel(cc.headerText));
    }

    // Track current date as we walk downward through the block
    let currentDate: { iso: string; label: string } | null = null;
    const rowTimeMap = new Map<number, { start: string; end: string }>();

    for (let r = block.headerRow + 1; r <= endRow; r++) {
      const timeText = getCellText(r, block.timeCol);
      const parsedTime = parseTimeRange(timeText);
      if (parsedTime) {
        rowTimeMap.set(r, parsedTime);
      }
    }

    for (let r = block.headerRow + 1; r <= endRow; r++) {
      // Resolve date cell (including merged origin)
      const dateOrigin = coveredByMerge.get(`${r},${block.dateCol}`);
      const dateRowToRead = dateOrigin ? dateOrigin.originR : r;
      const rawDate = getCellRaw(dateRowToRead, block.dateCol);
      const parsedDate = parseIndonesianDate(rawDate);
      if (parsedDate) {
        currentDate = parsedDate;
      }

      for (const cc of block.cohortCols) {
        const c = cc.col;
        const key = `${r},${c}`;
        if (coveredByMerge.has(key)) {
          continue; // Already emitted from its merge origin cell
        }

        const rawText = getCellText(r, c);
        if (!rawText) continue;

        // Skip pure punctuation / dashes / lone weekday headers
        if (/^[-–—.:\s]+$/.test(rawText)) continue;
        if (ANGKATAN_REGEX.test(rawText) && rawText.length < 60 && !/(?:dr\.?|kuliah|tutorial|praktikum|ujian|kk|pleno)/i.test(rawText)) {
          continue;
        }

        const merge = mergeByOrigin.get(key);
        const spanEndR = merge ? Math.min(merge.e.r, endRow) : r;

        const startTimeObj = rowTimeMap.get(r);
        const endTimeObj = rowTimeMap.get(spanEndR);

        // Use start time from top row, end time from bottom spanned row
        const baseStart = startTimeObj?.start ?? '';
        const baseEnd = endTimeObj?.end ?? startTimeObj?.end ?? '';

        const rowObj = parseActivityCell({
          rawText,
          angkatanFull: cc.headerText,
          sumberTab: sheetName,
          startRow1Based: r + 1,
          endRow1Based: spanEndR + 1,
          dateInfo: currentDate,
          baseStart,
          baseEnd,
          idPrefix: `${sheetName.replace(/\s+/g, '_')}-b${b}-c${c}`,
        });

        extractedRows.push(rowObj);
      }
    }
  }

  // Sort chronologically, then by Angkatan, then source row
  extractedRows.sort((a, b) => {
    if (a.tanggal !== b.tanggal) return a.tanggal.localeCompare(b.tanggal);
    if (a.jamMulai !== b.jamMulai) return a.jamMulai.localeCompare(b.jamMulai);
    if (a.sumberTab !== b.sumberTab) return a.sumberTab.localeCompare(b.sumberTab);
    return a.barisMulai - b.barisMulai;
  });

  const reviewCount = extractedRows.filter((row) => row.needsReview).length;

  return {
    rows: extractedRows,
    summary: {
      sheetName,
      rowsExtracted: extractedRows.length,
      reviewCount,
      detectedAngkatan: [...detectedAngkatanSet].sort((a, b) => b.localeCompare(a)),
      warnings,
    },
  };
}

export function readExcelBuffer(buffer: ArrayBuffer): XLSX.WorkBook {
  return XLSX.read(buffer, { type: 'array', cellDates: false });
}

export async function readExcelFile(file: File): Promise<XLSX.WorkBook> {
  const buffer = await file.arrayBuffer();
  return readExcelBuffer(buffer);
}

export async function fetchGoogleSheetWorkbook(
  url: string
): Promise<{ workbook: XLSX.WorkBook; spreadsheetId: string }> {
  const res = await fetch('/api/fetch-sheet', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });

  if (!res.ok) {
    let message = 'Gagal memuat spreadsheet dari link Google Sheets.';
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload?.error) message = payload.error;
    } catch {
      // Fallback to default message
    }
    throw new Error(message);
  }

  const spreadsheetId = res.headers.get('X-Spreadsheet-Id') ?? 'google-sheet';
  const buffer = await res.arrayBuffer();
  return {
    workbook: readExcelBuffer(buffer),
    spreadsheetId,
  };
}

export function parseSelectedSheets(
  workbook: XLSX.WorkBook,
  selectedSheetNames: string[]
): { rows: ScheduleRow[]; summaries: SheetParseSummary[] } {
  const allRows: ScheduleRow[] = [];
  const summaries: SheetParseSummary[] = [];

  for (const name of selectedSheetNames) {
    const ws = workbook.Sheets[name];
    if (!ws) continue;
    const { rows, summary } = parseWorksheet(ws, name);
    allRows.push(...rows);
    summaries.push(summary);
  }

  return { rows: allRows, summaries };
}

/**
 * Expand a combined room notation into individual room labels preserving written order.
 * Examples:
 *  - "R.KK 4,5,6"            -> ["R.KK 4", "R.KK 5", "R.KK 6"]
 *  - "Tutorial 3,8,5,6,7"    -> ["Tutorial 3", "Tutorial 8", "Tutorial 5", "Tutorial 6", "Tutorial 7"]
 *  - "KK 5,6,7,8,9"          -> ["KK 5", "KK 6", "KK 7", "KK 8", "KK 9"]
 *  - "Tutorial 3-5"          -> ["Tutorial 3", "Tutorial 4", "Tutorial 5"]
 *  - "R.KK 4, 5 & 6"         -> ["R.KK 4", "R.KK 5", "R.KK 6"]
 *  - "K.3.7" / "ONLINE"      -> ["K.3.7"] / ["ONLINE"] (shared single room)
 */
export function expandRoomsList(rawRoom: string): { rooms: string[]; isMultiList: boolean } {
  const cleaned = rawRoom.replace(/\s+/g, ' ').trim();
  if (!cleaned) return { rooms: [], isMultiList: false };

  // Pattern: "<Prefix> <numbers separated by comma, &, dan, or range dash>"
  // Example: "R.KK 4,5,6", "Tutorial 3,8,5,6,7", "KK 5-8"
  const multiMatch = cleaned.match(
    /^([A-Za-z][A-Za-z.\s]{0,20}?)\s*(\d+(?:\s*(?:,|-|&|\bdan\b)\s*\d+)+)$/i
  );
  if (multiMatch) {
    const prefix = multiMatch[1].replace(/\s+/g, ' ').trim();
    const spec = multiMatch[2].replace(/\s*\bdan\b\s*/gi, ',').replace(/\s*&\s*/g, ',');
    const tokens = spec.split(',').map((t) => t.trim()).filter(Boolean);
    const expanded: string[] = [];

    for (const token of tokens) {
      const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
      if (rangeMatch) {
        const start = Number(rangeMatch[1]);
        const end = Number(rangeMatch[2]);
        if (end >= start && end - start <= 20) {
          for (let n = start; n <= end; n++) {
            expanded.push(`${prefix} ${n}`);
          }
          continue;
        }
      }
      if (/^\d+$/.test(token)) {
        expanded.push(`${prefix} ${token}`);
      }
    }

    if (expanded.length >= 2) {
      return { rooms: expanded, isMultiList: true };
    }
  }

  // Fallback: explicit slash-separated rooms when different (e.g. "K.3.3 / K.3.7")
  if (cleaned.includes(' / ')) {
    const parts = cleaned.split(/\s*\/\s*/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return { rooms: parts, isMultiList: true };
    }
  }

  return { rooms: [cleaned], isMultiList: false };
}

/**
 * Expand rows into "1 row per doctor" mode, pairing each doctor 1-to-1 with their room.
 * Rules:
 *  - Number of output rows ALWAYS follows the number of doctors (when >= 1 doctor).
 *  - If room is a multi-room list (e.g. "R.KK 4,5,6", "Tutorial 3,4,5,6,7", "KK 5,6,7"),
 *    pair by index; any extra doctor without a room gets "-".
 *  - If room is a single shared room (e.g. "K.3.7", "ONLINE", "R.Skills Lab"),
 *    every doctor receives that same shared room.
 *  - If no room is present, every doctor gets "-".
 */
export function expandRowsByDoctor(rows: ScheduleRow[]): ScheduleRow[] {
  const result: ScheduleRow[] = [];
  for (const row of rows) {
    if (row.dokterList.length <= 1) {
      result.push(row);
      continue;
    }

    const { rooms, isMultiList } = expandRoomsList(row.ruangan);
    row.dokterList.forEach((doc, idx) => {
      let assignedRoom = '-';
      if (rooms.length === 0) {
        assignedRoom = '-';
      } else if (isMultiList) {
        assignedRoom = rooms[idx] ?? '-';
      } else {
        // Single shared room (e.g., K.3.7, ONLINE, R.Skills Lab)
        assignedRoom = rooms[0] || '-';
      }

      result.push({
        ...row,
        id: `${row.id}-d${idx}`,
        dokterPengajar: doc,
        dokterList: [doc],
        ruangan: assignedRoom,
      });
    });
  }
  return result;
}
