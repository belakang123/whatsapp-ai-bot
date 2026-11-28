import { env } from '../config/env.js';
import { buildSystemInstruction, formatAIResponse } from './aiPrompt.js';

export async function generateGroqResponse(userMessage, businessInfo, companyInfo) {
  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.groqApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: env.groqModel,
      messages: [
        { role: 'system', content: buildSystemInstruction(businessInfo, companyInfo) },
        { role: 'user', content: userMessage },
      ],
      max_tokens: 2000,
      temperature: 0.3,
    }),
    signal: AbortSignal.timeout(30000),
  });

  const responseBody = await response.text();
  if (!response.ok) {
    throw new Error(`Groq API error (${response.status}): ${responseBody.slice(0, 500)}`);
  }

  const result = JSON.parse(responseBody);
  const text = result.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('Groq API returned an empty response.');
  }

  return formatAIResponse(text);
}
