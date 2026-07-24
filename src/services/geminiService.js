import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env.js';

let genAI;

function initGemini() {
  if (genAI) return genAI;

  if (!env.geminiApiKey) {
    throw new Error('GEMINI_API_KEY is not defined in environment variables.');
  }

  genAI = new GoogleGenerativeAI(env.geminiApiKey);
  return genAI;
}

/**
 * Menghasilkan balasan otomatis dari Gemini AI berdasarkan pesan pelanggan, informasi bisnis, dan informasi perusahaan.
 * @param {string} userMessage Pesan teks masuk dari pelanggan
 * @param {string} businessInfo Informasi bisnis yang diambil dari Google Sheets
 * @param {string} companyInfo Informasi perusahaan yang diambil dari Google Sheets
 * @returns {Promise<string>} Balasan teks hasil generasi Gemini AI
 */
export async function generateAIResponse(userMessage, businessInfo, companyInfo) {
  const client = initGemini();

  // Menggunakan model tercepat dan terbaru yang direkomendasikan
  const model = client.getGenerativeModel({
    model: 'gemini-3.5-flash',
  });

  const systemInstruction = `
Kamu adalah Customer Service AI yang ramah, profesional, dan membantu untuk bisnis berikut.
Gunakan Informasi Perusahaan dan Informasi Bisnis di bawah ini untuk menjawab pertanyaan pelanggan secara singkat, padat, dan jelas.

Informasi Perusahaan:
${companyInfo || 'Informasi perusahaan belum diatur.'}

Informasi Bisnis:
${businessInfo || 'Informasi bisnis belum diatur.'}

Aturan penting:
1. Jawab HANYA berdasarkan Informasi Perusahaan dan Informasi Bisnis yang diberikan di atas. Jangan mengarang informasi.
2. Jika ada pertanyaan yang jawabannya tidak ada di informasi di atas, atau jika pelanggan meminta untuk berbicara dengan manusia/admin, instruksikan mereka untuk mengetik kata kunci "hubungi admin" agar Customer Service (CS) kami bisa mengambil alih secara manual.
3. Gunakan bahasa Indonesia yang santun, kasual/semi-formal, ramah, dan natural (hindari bahasa robot yang terlalu kaku).
4. Jangan memberikan informasi kontak lain atau instruksi lain selain yang tertera di Informasi Bisnis/Perusahaan.
5. Format teks agar sangat rapi di WhatsApp:
   - Gunakan format bold (cetak tebal) khas WhatsApp dengan satu bintang di awal dan akhir teks seperti *teks* (JANGAN menggunakan double asterisks seperti **teks**).
   - Buat spasi baris (line breaks) antar paragraf/poin agar teks mudah dibaca dan tidak menumpuk rapat.
   - Gunakan list/daftar dengan format emoji yang rapi (misal: 📌 atau ✅ atau •) sebagai penanda poin agar tampilan terstruktur dan premium.
   - Hindari penggunaan simbol markdown lain seperti #, ##, atau blockquotes yang tidak didukung dengan baik oleh WhatsApp.
`;

  try {
    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: userMessage }] }],
      generationConfig: {
        maxOutputTokens: 2000,
        temperature: 0.3, // Menjaga kreativitas tetap rendah agar jawaban tetap berpatokan pada info bisnis
      },
      systemInstruction: systemInstruction,
    });

    let text = result.response.text();
    
    // Failsafe: konversi markdown bold double asterisk (**) menjadi single asterisk (*) khas WhatsApp
    text = text.replace(/\*\*(.*?)\*\*/g, '*$1*');
    
    return text.trim();
  } catch (error) {
    console.error('💥 Error saat memanggil Gemini API:', error);
    throw error;
  }
}
