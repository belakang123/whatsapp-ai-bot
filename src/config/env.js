import dotenv from 'dotenv';
dotenv.config();

/**
 * Kumpulan environment variable terpusat.
 * Untuk langkah ini (WhatsApp Gateway dasar) belum ada yang wajib diisi.
 * Variabel Google Sheets & Gemini AI akan dipakai di langkah selanjutnya.
 */
export const env = {
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
  googleSheetId: process.env.GOOGLE_SHEET_ID || '',
  googleServiceAccountEmail: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '',
  // Private key dari Google biasanya mengandung karakter \n literal saat disimpan di .env
  googlePrivateKey: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
};
