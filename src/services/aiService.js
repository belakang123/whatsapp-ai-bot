import { env } from '../config/env.js';
import { generateGeminiResponse } from './geminiService.js';
import { generateGroqResponse } from './groqService.js';

export async function generateAIResponse(userMessage, businessInfo, companyInfo) {
  let geminiError;

  if (env.geminiApiKey) {
    try {
      return await generateGeminiResponse(userMessage, businessInfo, companyInfo);
    } catch (error) {
      geminiError = error;
      if (!env.groqApiKey) throw error;
      console.warn('⚠️ Gemini gagal; mencoba Groq sebagai cadangan:', error.message);
    }
  }

  if (env.groqApiKey) {
    try {
      const response = await generateGroqResponse(userMessage, businessInfo, companyInfo);
      if (!env.geminiApiKey) console.log('🤖 Balasan dibuat menggunakan Groq.');
      return response;
    } catch (error) {
      if (geminiError) {
        throw new AggregateError([geminiError, error], 'Gemini dan Groq sama-sama gagal.');
      }
      throw error;
    }
  }

  throw new Error('Atur minimal salah satu GEMINI_API_KEY atau GROQ_API_KEY di .env.');
}
