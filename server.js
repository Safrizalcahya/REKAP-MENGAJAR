// server.ts
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var app = express();
var PORT = Number(process.env.PORT) || 3e3;
var MAX_XLSX_BYTES = 25 * 1024 * 1024;
var FETCH_TIMEOUT_MS = 2e4;
var MAX_REDIRECTS = 5;
app.use(express.json({ limit: "64kb" }));
function extractGoogleSpreadsheetId(rawUrl) {
  if (typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1e3) return null;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.hostname.toLowerCase() !== "docs.google.com") return null;
  const match = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9-_]{15,120})(?:\/|$)/);
  return match ? match[1] : null;
}
function isAllowedGoogleDownloadHost(hostname) {
  const h = hostname.toLowerCase();
  if (h === "docs.google.com") return true;
  if (h === "drive.google.com") return true;
  if (h === "drive.usercontent.google.com") return true;
  if (h.endsWith(".googleusercontent.com")) return true;
  return false;
}
async function fetchGoogleSheetXlsx(spreadsheetId) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    let currentUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/export?format=xlsx`;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const parsed = new URL(currentUrl);
      if (parsed.protocol !== "https:") {
        return {
          ok: false,
          status: 400,
          message: "Alamat unduhan tidak valid."
        };
      }
      if (parsed.hostname.toLowerCase() === "accounts.google.com") {
        return {
          ok: false,
          status: 403,
          message: 'Spreadsheet ini masih bersifat privat / terbatas. Ubah akses berbagi menjadi "Siapa saja yang memiliki link dapat melihat", atau unduh sebagai .xlsx lalu unggah manual.'
        };
      }
      if (!isAllowedGoogleDownloadHost(parsed.hostname)) {
        return {
          ok: false,
          status: 403,
          message: "Pengalihan unduhan ke domain di luar Google Sheets ditolak."
        };
      }
      const res = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "RekapMengajar/1.0",
          Accept: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/octet-stream,*/*"
        }
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location) {
          return {
            ok: false,
            status: 502,
            message: "Gagal mengikuti pengalihan dari Google Sheets."
          };
        }
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          status: 403,
          message: 'Akses ditolak oleh Google Sheets. Pastikan pengaturan berbagi adalah "Siapa saja yang memiliki link dapat melihat" (Viewer), atau unduh file .xlsx secara manual.'
        };
      }
      if (res.status === 404) {
        return {
          ok: false,
          status: 404,
          message: "Spreadsheet tidak ditemukan. Periksa kembali link yang Anda masukkan."
        };
      }
      if (!res.ok) {
        return {
          ok: false,
          status: 502,
          message: `Google Sheets mengembalikan status ${res.status}. Coba lagi atau unggah file .xlsx manual.`
        };
      }
      const contentLength = Number(res.headers.get("content-length") || 0);
      if (contentLength > MAX_XLSX_BYTES) {
        return {
          ok: false,
          status: 413,
          message: "Ukuran file spreadsheet melebihi batas 25 MB."
        };
      }
      const arrayBuffer = await res.arrayBuffer();
      if (arrayBuffer.byteLength > MAX_XLSX_BYTES) {
        return {
          ok: false,
          status: 413,
          message: "Ukuran file spreadsheet melebihi batas 25 MB."
        };
      }
      const buffer = Buffer.from(arrayBuffer);
      if (buffer.length < 4 || buffer[0] !== 80 || buffer[1] !== 75) {
        return {
          ok: false,
          status: 403,
          message: 'File yang diterima bukan format spreadsheet (.xlsx). Biasanya ini terjadi karena spreadsheet masih memerlukan login. Ubah akses berbagi menjadi "Siapa saja yang memiliki link dapat melihat", atau unggah file .xlsx manual.'
        };
      }
      return { ok: true, buffer };
    }
    return {
      ok: false,
      status: 502,
      message: "Terlalu banyak pengalihan saat mengunduh spreadsheet."
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return {
        ok: false,
        status: 504,
        message: "Waktu unduh dari Google Sheets habis. Silakan coba lagi."
      };
    }
    return {
      ok: false,
      status: 502,
      message: "Tidak dapat menghubungi Google Sheets. Periksa koneksi internet lalu coba lagi."
    };
  } finally {
    clearTimeout(timeout);
  }
}
app.post("/api/fetch-sheet", async (req, res) => {
  const rawUrl = req.body?.url;
  const spreadsheetId = extractGoogleSpreadsheetId(rawUrl);
  if (!spreadsheetId) {
    res.status(400).json({
      error: "Link tidak valid. Gunakan link Google Sheets lengkap (contoh: https://docs.google.com/spreadsheets/d/.../edit)."
    });
    return;
  }
  const result = await fetchGoogleSheetXlsx(spreadsheetId);
  if (!result.ok) {
    res.status(result.status).json({ error: result.message });
    return;
  }
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Spreadsheet-Id", spreadsheetId);
  res.status(200).send(result.buffer);
});
async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
