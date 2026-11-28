import { env } from '../config/env.js';
import { getChatSession, upsertChatSession, getBusinessInfo, getCompanyInfo } from '../services/sheetsService.js';
import { generateAIResponse } from '../services/aiService.js';

/**
 * Mengekstrak teks polos dari berbagai tipe pesan WhatsApp.
 * (Baileys membungkus isi pesan berbeda-beda tergantung jenisnya)
 */
function extractTextFromMessage(message) {
  return (
    message?.conversation ||
    message?.extendedTextMessage?.text ||
    message?.imageMessage?.caption ||
    message?.videoMessage?.caption ||
    ''
  );
}

/**
 * Handler utama saat ada pesan masuk dari klien.
 * Mengintegrasikan Google Sheets (Sesi_Chat, Informasi_Bisnis) dan Gemini AI.
 */
export async function handleIncomingMessage(sock, msg) {
  // Abaikan pesan tanpa konten (mis. notifikasi reaksi/pesan dihapus) atau pesan dari bot sendiri
  if (!msg.message || msg.key.fromMe) return;

  const fromJid = msg.key.remoteJid;
  const isGroupChat = fromJid?.endsWith('@g.us');

  // Sesuai blueprint: bot ini untuk CS 1-on-1, bukan grup
  if (isGroupChat) return;

  const senderName = msg.pushName || 'Tanpa Nama';
  const text = extractTextFromMessage(msg.message);

  console.log('──────────────────────────────');
  console.log(`📩 Pesan masuk`);
  console.log(`   Dari      : ${senderName} (${fromJid})`);
  console.log(`   Isi Pesan : ${text || '[tipe pesan tidak didukung / media tanpa caption]'}`);
  console.log('──────────────────────────────');

  // Pastikan kredensial diisi terlebih dahulu
  if (
    !env.googleSheetId ||
    !env.googleServiceAccountEmail ||
    !env.googlePrivateKey ||
    (!env.geminiApiKey && !env.groqApiKey)
  ) {
    console.log('⚠️  Kredensial Google Sheets atau API AI belum lengkap di .env. AI membutuhkan Google Sheets dan minimal salah satu GEMINI_API_KEY/GROQ_API_KEY.');
    return;
  }

  try {
    // 1. Baca status nomor ini dari Sheet "Sesi_Chat" (AI / HUMAN)
    const session = await getChatSession(fromJid);
    const currentStatus = session ? session.status : 'AI';

    // 2. Jika status saat ini adalah HUMAN -> CS membalas manual
    if (currentStatus === 'HUMAN') {
      console.log(`ℹ️  Nomor ${fromJid} sedang dalam sesi HUMAN. Melewati auto-reply AI.`);
      // Tetap perbarui timestamp interaksi terakhir pelanggan di sheet
      await upsertChatSession(fromJid, senderName, 'HUMAN');
      return;
    }

    // 3. Cek apakah mengandung kata kunci pemicu ke HUMAN (CS)
    const triggerWords = [
      'hubungi admin',
      'bicara dengan admin',
      'hubungi cs',
      'tanya admin',
      'bicara cs',
      'bicara admin',
      'panggil admin',
      'bicara manusia'
    ];
    const messageLower = text.toLowerCase();
    const isTriggered = triggerWords.some((word) => messageLower.includes(word));

    if (isTriggered) {
      console.log(`🔀 Pelanggan meminta dialihkan ke CS. Mengubah status ${fromJid} menjadi HUMAN.`);
      // Ubah status jadi HUMAN di Google Sheets
      await upsertChatSession(fromJid, senderName, 'HUMAN');

      // Kirim pesan konfirmasi pengalihan
      const csTemplateMessage = 
        'Permintaan Anda telah kami teruskan ke Customer Service (CS) kami. Sesi chat otomatis dinonaktifkan sementara dan CS kami akan segera membalas pesan Anda secara manual. Mohon ditunggu ya! 🙏';
      
      await sock.sendPresenceUpdate('composing', fromJid);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await sock.sendPresenceUpdate('paused', fromJid);
      await sock.sendMessage(fromJid, { text: csTemplateMessage });
      return;
    }

    // 4. Jika status AI -> Ambil data bisnis, panggil Gemini AI, dan kirim balasan
    console.log(`🤖 Menghasilkan balasan otomatis untuk ${fromJid}...`);
    const businessInfo = await getBusinessInfo();
    const companyInfo = await getCompanyInfo();
    const aiResponse = await generateAIResponse(text, businessInfo, companyInfo);

    // Human-like delay: Kirim status mengetik selama 2-5 detik sebelum membalas
    const delayMs = Math.floor(Math.random() * 3000) + 2000;
    await sock.sendPresenceUpdate('composing', fromJid);
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    await sock.sendPresenceUpdate('paused', fromJid);

    // Kirim balasan AI
    await sock.sendMessage(fromJid, { text: aiResponse });
    console.log(`📤 Balasan AI terkirim ke ${fromJid}`);

    // Perbarui sesi dengan status AI
    await upsertChatSession(fromJid, senderName, 'AI');
  } catch (error) {
    console.error(`⚠️  Gagal memproses AI/Sheets untuk ${fromJid}:`, error);
  }
}

