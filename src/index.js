import { startWhatsAppClient } from './whatsapp/client.js';
import { getPendingManualMessages, updateManualMessageStatus } from './services/sheetsService.js';
import { env } from './config/env.js';

console.log('🚀 Menjalankan WhatsApp AI Bot Gateway...\n');

/**
 * Polling antrean pesan manual dari Google Sheet tab "Pesan_Manual" setiap 2 detik.
 * @param {import('baileys').WASocket} sock Referensi soket Baileys yang aktif
 */
function startManualMessagePolling(sock) {
  if (
    !env.googleSheetId ||
    !env.googleServiceAccountEmail ||
    !env.googlePrivateKey
  ) {
    console.log('⚠️  Kredensial Google Sheets tidak lengkap. Polling pesan manual dinonaktifkan.');
    return;
  }

  console.log('⏳ Polling pesan manual diaktifkan (setiap 2 detik)...');

  setInterval(async () => {
    try {
      const pendingMessages = await getPendingManualMessages();
      if (pendingMessages.length === 0) return;

      console.log(`📦 Menemukan ${pendingMessages.length} pesan manual pending.`);

      for (const msg of pendingMessages) {
        const { rowIndex, id, jid, message } = msg;
        if (!jid || !message) {
          console.log(`⚠️  Data pesan manual di baris ${rowIndex} tidak lengkap (JID/Pesan kosong). Mengubah status ke FAILED.`);
          await updateManualMessageStatus(rowIndex, 'FAILED');
          continue;
        }

        console.log(`📤 Mengirim pesan manual ke ${jid}...`);
        try {
          await sock.sendMessage(jid, { text: message });
          await updateManualMessageStatus(rowIndex, 'SENT');
          console.log(`✅ Pesan manual baris ${rowIndex} (ID: ${id}) berhasil dikirim.`);
        } catch (sendErr) {
          console.error(`❌ Gagal mengirim pesan manual ke ${jid}:`, sendErr);
          await updateManualMessageStatus(rowIndex, 'FAILED');
        }
      }
    } catch (error) {
      console.error('⚠️  Gagal memproses polling pesan manual:', error);
    }
  }, 2000);
}

startWhatsAppClient()
  .then((sock) => {
    startManualMessagePolling(sock);
  })
  .catch((err) => {
    console.error('💥 Gagal menjalankan bot:', err);
    process.exit(1);
  });

