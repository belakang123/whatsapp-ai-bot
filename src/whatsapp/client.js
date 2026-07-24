import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from 'baileys';
import { Boom } from '@hapi/boom';
import qrcode from 'qrcode-terminal';
import pino from 'pino';
import { handleIncomingMessage } from './messageHandler.js';

// Set ke 'info' atau 'debug' kalau butuh log detail dari Baileys untuk troubleshooting.
const logger = pino({ level: 'silent' });

const AUTH_FOLDER = 'auth_info';

/**
 * Menginisialisasi koneksi ke WhatsApp menggunakan Baileys.
 * Fungsi ini akan otomatis reconnect selama sesi belum di-logout manual dari HP.
 */
export async function startWhatsAppClient() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_FOLDER);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger,
    // Baileys v7 tidak lagi auto-print QR, kita handle manual lewat event 'connection.update'
    printQRInTerminal: false,
  });

  // Wajib: simpan credential setiap kali diperbarui, agar tidak perlu scan ulang tiap restart
  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      console.log('\n📱 Scan QR Code berikut lewat WhatsApp > Perangkat Tertaut:\n');
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error instanceof Boom
        ? lastDisconnect.error.output?.statusCode
        : null;

      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

      console.log(
        `❌ Koneksi terputus (status: ${statusCode ?? 'unknown'}).`,
        shouldReconnect ? 'Mencoba reconnect...' : 'Sesi logout — hapus folder auth_info lalu scan ulang.'
      );

      if (shouldReconnect) {
        startWhatsAppClient();
      }
    } else if (connection === 'open') {
      console.log('✅ Bot WhatsApp berhasil terhubung dan siap menerima pesan!\n');
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    // 'notify' berarti pesan baru masuk secara real-time (bukan history sync)
    if (type !== 'notify') return;

    for (const msg of messages) {
      try {
        await handleIncomingMessage(sock, msg);
      } catch (err) {
        console.error('⚠️  Gagal memproses pesan masuk:', err);
      }
    }
  });

  return sock;
}
