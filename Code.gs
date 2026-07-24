/**
 * ============================================================
 * DASHBOARD CS — BOT WHATSAPP AI
 * Backend Google Apps Script
 * ============================================================
 * Cara pakai singkat (detail lengkap ada di README.md):
 * 1. Buka Spreadsheet database (hasil import Database_Bot_WhatsApp_Template.xlsx)
 * 2. Extensions > Apps Script
 * 3. Timpa isi Code.gs bawaan dengan file ini
 * 4. Buat file HTML baru bernama "Index" (File > New > HTML), isi dengan Index.html
 * 5. Deploy > New deployment > Web app
 * ============================================================
 */

const SHEET_SESI_CHAT = 'Sesi_Chat';
const SHEET_PESAN_MANUAL = 'Pesan_Manual';

// Kolom di Sesi_Chat (1-indexed, sesuai urutan di template)
const COL_NOMOR_WA = 1;
const COL_NAMA_KLIEN = 2;
const COL_STATUS = 3;
const COL_LAST_CHAT = 4;

/**
 * Entry point web app. Dipanggil otomatis saat URL deployment dibuka.
 */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Dashboard CS - Bot WhatsApp AI')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Script ini sengaja dibuat BOUND ke Spreadsheet (dijalankan dari dalam file
 * Sheets-nya langsung lewat Extensions > Apps Script), jadi cukup pakai
 * getActiveSpreadsheet(). Kalau kamu prefer script berdiri sendiri (standalone),
 * ganti baris di dalam fungsi ini dengan:
 *   return SpreadsheetApp.openById('ID_SPREADSHEET_KAMU');
 */
function getSpreadsheet_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getSheet_(name) {
  const sheet = getSpreadsheet_().getSheetByName(name);
  if (!sheet) {
    throw new Error('Sheet "' + name + '" tidak ditemukan. Pastikan nama sheet persis sama.');
  }
  return sheet;
}

/**
 * Mengambil seluruh daftar chat dari Sesi_Chat untuk ditampilkan di sidebar dashboard.
 * Diurutkan dari yang paling baru chat.
 */
function getLiveChats() {
  const sheet = getSheet_(SHEET_SESI_CHAT);
  const lastRow = sheet.getLastRow();

  if (lastRow < 2) return []; // hanya ada header, belum ada chat masuk

  const values = sheet.getRange(2, 1, lastRow - 1, 4).getValues();

  const chats = values
    .filter(function (row) { return row[COL_NOMOR_WA - 1]; }) // skip baris kosong
    .map(function (row) {
      const lastChatRaw = row[COL_LAST_CHAT - 1];
      return {
        nomorWa: String(row[COL_NOMOR_WA - 1]).trim(),
        namaKlien: row[COL_NAMA_KLIEN - 1] || '(Tanpa Nama)',
        status: (row[COL_STATUS - 1] || 'AI').toString().trim().toUpperCase(),
        lastChat: lastChatRaw instanceof Date ? lastChatRaw.getTime() : null,
      };
    });

  chats.sort(function (a, b) { return (b.lastChat || 0) - (a.lastChat || 0); });
  return chats;
}

/**
 * Mengubah status bot untuk satu nomor WA: 'AI' <-> 'HUMAN'.
 * Dipanggil dari tombol toggle di dashboard.
 */
function toggleBotStatus(nomorWa, statusBaru) {
  statusBaru = String(statusBaru).toUpperCase();
  if (statusBaru !== 'AI' && statusBaru !== 'HUMAN') {
    throw new Error('Status tidak valid. Harus "AI" atau "HUMAN".');
  }

  const sheet = getSheet_(SHEET_SESI_CHAT);
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    throw new Error('Belum ada data chat di Sesi_Chat.');
  }
  const nomorWaColumn = sheet.getRange(2, COL_NOMOR_WA, lastRow - 1, 1).getValues();

  for (let i = 0; i < nomorWaColumn.length; i++) {
    if (String(nomorWaColumn[i][0]).trim() === String(nomorWa).trim()) {
      const rowIndex = i + 2; // +2 karena data mulai dari row 2, array 0-indexed
      sheet.getRange(rowIndex, COL_STATUS).setValue(statusBaru);
      return { success: true, nomorWa: nomorWa, status: statusBaru };
    }
  }

  throw new Error('Nomor WA tidak ditemukan di Sesi_Chat: ' + nomorWa);
}

/**
 * Menulis pesan balasan manual dari CS ke antrean Pesan_Manual dengan status PENDING.
 * Node.js yang akan polling & benar-benar mengirim pesannya ke WhatsApp.
 */
function kirimPesanDariCS(nomorWa, teks) {
  if (!nomorWa || !teks || !teks.toString().trim()) {
    throw new Error('Nomor WA dan teks pesan wajib diisi.');
  }

  const sheet = getSheet_(SHEET_PESAN_MANUAL);
  sheet.appendRow([String(nomorWa).trim(), teks.toString().trim(), 'PENDING']);

  return { success: true };
}
