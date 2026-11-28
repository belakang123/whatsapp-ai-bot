import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env.js';
import { buildSystemInstruction, formatAIResponse } from './aiPrompt.js';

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
 * Menghasilkan balasan otomatis dari Gemini berdasarkan konteks bisnis.
 * @param {string} userMessage Pesan teks masuk dari pelanggan
 * @param {string} businessInfo Informasi bisnis yang diambil dari Google Sheets
 * @param {string} companyInfo Informasi perusahaan yang diambil dari Google Sheets
 * @returns {Promise<string>} Balasan teks hasil generasi Gemini AI
 */
export async function generateGeminiResponse(userMessage, businessInfo, companyInfo) {
  const client = initGemini();

  // Menggunakan model tercepat dan terbaru yang direkomendasikan
  const model = client.getGenerativeModel({
    model: 'gemini-3.5-flash',
  });

  const systemInstruction = buildSystemInstruction(businessInfo, companyInfo);

  try {
    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: userMessage }] }],
      generationConfig: {
        maxOutputTokens: 2000,
        temperature: 0.3, // Menjaga kreativitas tetap rendah agar jawaban tetap berpatokan pada info bisnis
      },
      systemInstruction: systemInstruction,
    });

    return formatAIResponse(result.response.text());
  } catch (error) {
    console.error('💥 Error saat memanggil Gemini API:', error);
    throw error;
  }
}
