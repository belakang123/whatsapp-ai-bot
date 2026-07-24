import { google } from 'googleapis';
import { env } from '../config/env.js';

let sheets;

// Caching configuration (1 minute TTL)
const CACHE_TTL_MS = 60000;
let businessInfoCache = null;
let businessInfoCacheTime = 0;
let companyInfoCache = null;
let companyInfoCacheTime = 0;
let isCompanyTabChecked = false;

function getSheetsClient() {
  if (sheets) return sheets;

  if (!env.googleSheetId || !env.googleServiceAccountEmail || !env.googlePrivateKey) {
    throw new Error('Google Sheets credentials are not fully configured in .env');
  }

  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: env.googleServiceAccountEmail,
      private_key: env.googlePrivateKey,
    },
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  sheets = google.sheets({ version: 'v4', auth });
  return sheets;
}

/**
 * Mendapatkan sesi chat pelanggan dari tab 'Sesi_Chat' berdasarkan JID.
 */
export async function getChatSession(jid) {
  const client = getSheetsClient();
  const response = await client.spreadsheets.values.get({
    spreadsheetId: env.googleSheetId,
    range: 'Sesi_Chat!A:D',
  });

  const rows = response.data.values || [];
  const rowIndex = rows.findIndex((row) => row[0] === jid);

  if (rowIndex !== -1) {
    return {
      jid: rows[rowIndex][0],
      name: rows[rowIndex][1],
      status: rows[rowIndex][2],
      lastChat: rows[rowIndex][3],
    };
  }

  return null;
}

/**
 * Menyimpan atau memperbarui sesi chat pelanggan di tab 'Sesi_Chat'.
 */
export async function upsertChatSession(jid, name, status) {
  const client = getSheetsClient();
  const response = await client.spreadsheets.values.get({
    spreadsheetId: env.googleSheetId,
    range: 'Sesi_Chat!A:D',
  });

  const rows = response.data.values || [];
  const now = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });

  // Jika sheet kosong, tulis header terlebih dahulu
  if (rows.length === 0) {
    const header = ['JID', 'Nama', 'Status', 'Terakhir_Chat'];
    await client.spreadsheets.values.update({
      spreadsheetId: env.googleSheetId,
      range: 'Sesi_Chat!A1:D1',
      valueInputOption: 'RAW',
      resource: { values: [header] },
    });
    rows.push(header);
  }

  const rowIndex = rows.findIndex((row) => row[0] === jid);

  if (rowIndex !== -1) {
    // Update baris yang sudah ada (1-indexed)
    await client.spreadsheets.values.update({
      spreadsheetId: env.googleSheetId,
      range: `Sesi_Chat!A${rowIndex + 1}:D${rowIndex + 1}`,
      valueInputOption: 'RAW',
      resource: {
        values: [[jid, name, status, now]],
      },
    });
  } else {
    // Tambahkan baris baru
    await client.spreadsheets.values.append({
      spreadsheetId: env.googleSheetId,
      range: 'Sesi_Chat!A:D',
      valueInputOption: 'RAW',
      resource: {
        values: [[jid, name, status, now]],
      },
    });
  }
}

/**
 * Membaca seluruh data Informasi_Bisnis sebagai teks utuh untuk konteks Gemini.
 */
export async function getBusinessInfo() {
  const now = Date.now();
  if (businessInfoCache && (now - businessInfoCacheTime < CACHE_TTL_MS)) {
    return businessInfoCache;
  }

  const client = getSheetsClient();
  const response = await client.spreadsheets.values.get({
    spreadsheetId: env.googleSheetId,
    range: 'Informasi_Bisnis!A:Z',
  });

  const rows = response.data.values || [];
  if (rows.length <= 1) {
    businessInfoCache = '';
    businessInfoCacheTime = now;
    return '';
  }

  const headers = rows[0] || [];
  const infoLines = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    const mainCategory = row[0]; // Kolom A (selalu kolom utama)
    if (!mainCategory) continue;

    const details = [];
    // Loop untuk kolom B, C, D, dan seterusnya jika ada
    for (let j = 1; j < headers.length; j++) {
      const headerName = headers[j];
      const cellValue = row[j];
      if (headerName && cellValue !== undefined && cellValue.trim() !== '') {
        details.push(`${headerName}: ${cellValue.trim()}`);
      }
    }

    if (details.length > 0) {
      infoLines.push(`- ${mainCategory.trim()}: ${details.join(' | ')}`);
    } else {
      infoLines.push(`- ${mainCategory.trim()}`);
    }
  }

  const result = infoLines.join('\n');
  businessInfoCache = result;
  businessInfoCacheTime = now;
  return result;
}

/**
 * Mengambil semua pesan manual yang berstatus 'PENDING'.
 */
export async function getPendingManualMessages() {
  const client = getSheetsClient();
  const response = await client.spreadsheets.values.get({
    spreadsheetId: env.googleSheetId,
    range: 'Pesan_Manual!A:E',
  });

  const rows = response.data.values || [];
  const pendingMessages = [];

  // Baris pertama adalah header: ID, No_WhatsApp, Pesan, Status_Kirim, Tanggal_Kirim
  for (let i = 1; i < rows.length; i++) {
    const [id, noWhatsapp, message, statusKirim] = rows[i];
    if (statusKirim === 'PENDING') {
      pendingMessages.push({
        rowIndex: i + 1, // Simpan indeks baris 1-indexed untuk update status nanti
        id: id || '',
        jid: noWhatsapp || '',
        message: message || '',
      });
    }
  }

  return pendingMessages;
}

/**
 * Memperbarui status pengiriman pesan manual di tab 'Pesan_Manual'.
 */
export async function updateManualMessageStatus(rowIndex, status) {
  const client = getSheetsClient();
  const now = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });

  await client.spreadsheets.values.update({
    spreadsheetId: env.googleSheetId,
    range: `Pesan_Manual!D${rowIndex}:E${rowIndex}`,
    valueInputOption: 'RAW',
    resource: {
      values: [[status, now]],
    },
  });
}

/**
 * Memastikan tab/sheet dengan nama tertentu ada. Jika tidak ada, buat secara otomatis.
 */
async function ensureSheetTabExists(tabName) {
  const client = getSheetsClient();
  try {
    const spreadsheet = await client.spreadsheets.get({
      spreadsheetId: env.googleSheetId,
    });
    const sheetsList = spreadsheet.data.sheets || [];
    const exists = sheetsList.some((s) => s.properties.title === tabName);

    if (!exists) {
      console.log(`📂 Membuat tab baru "${tabName}" di Google Sheet...`);
      await client.spreadsheets.batchUpdate({
        spreadsheetId: env.googleSheetId,
        resource: {
          requests: [
            {
              addSheet: {
                properties: {
                  title: tabName,
                },
              },
            },
          ],
        },
      });
      console.log(`✅ Tab "${tabName}" berhasil dibuat.`);

      // Jika tab yang dibuat adalah Informasi_Perusahaan, tulis petunjuk default
      if (tabName === 'Informasi_Perusahaan') {
        await client.spreadsheets.values.update({
          spreadsheetId: env.googleSheetId,
          range: 'Informasi_Perusahaan!A1',
          valueInputOption: 'RAW',
          resource: {
            values: [
              ['[Tulis Informasi Perusahaan secara bebas di sini]'],
              ['Contoh: PT. Teknologi Utama didirikan pada tahun 2021.'],
              ['Kami menyediakan solusi perpesanan instan otomatis menggunakan kecerdasan buatan.'],
            ],
          },
        });
        console.log(`📝 Template isi default berhasil ditulis di tab "${tabName}".`);
      }
    }
  } catch (error) {
    console.error(`⚠️  Gagal memeriksa atau membuat tab "${tabName}":`, error.message);
  }
}

/**
 * Membaca seluruh konten tab 'Informasi_Perusahaan' secara langsung tanpa memetakan baris.
 */
export async function getCompanyInfo() {
  if (!isCompanyTabChecked) {
    await ensureSheetTabExists('Informasi_Perusahaan');
    isCompanyTabChecked = true;
  }

  const now = Date.now();
  if (companyInfoCache && (now - companyInfoCacheTime < CACHE_TTL_MS)) {
    return companyInfoCache;
  }

  try {
    const client = getSheetsClient();
    const response = await client.spreadsheets.values.get({
      spreadsheetId: env.googleSheetId,
      range: 'Informasi_Perusahaan!A:Z', // Membaca seluruh data
    });

    const rows = response.data.values || [];
    if (rows.length === 0) {
      companyInfoCache = '';
      companyInfoCacheTime = now;
      return '';
    }

    // Gabungkan seluruh baris dan kolom yang terisi menjadi teks paragraf utuh
    const textLines = rows
      .map((row) =>
        row
          .filter((cell) => cell !== undefined && cell.trim() !== '')
          .map((cell) => cell.trim())
          .join(' ')
      )
      .filter((line) => line.length > 0);

    const result = textLines.join('\n');
    companyInfoCache = result;
    companyInfoCacheTime = now;
    return result;
  } catch (err) {
    console.error('⚠️  Gagal membaca data Informasi_Perusahaan:', err.message);
    return companyInfoCache || ''; // Kembalikan cache jika ada error
  }
}
