# WhatsApp AI Bot Gateway — Langkah 1

Fondasi WhatsApp Gateway menggunakan **Baileys v7** (murni WebSocket, tanpa browser/Puppeteer — ringan dan paling banyak dipakai untuk kebutuhan custom & production saat ini dibanding `whatsapp-web.js`).

## 📁 Struktur Folder

```
whatsapp-ai-bot/
├── auth_info/              # Sesi login WA (auto-generated saat scan QR). JANGAN commit ke git.
├── src/
│   ├── config/
│   │   └── env.js          # Loader environment variable (untuk langkah Sheets & Gemini nanti)
│   ├── services/           # 🔜 Langkah berikutnya: sheetsService.js, geminiService.js
│   ├── whatsapp/
│   │   ├── client.js       # Koneksi Baileys: QR, reconnect, event listener
│   │   └── messageHandler.js  # Logika saat pesan masuk
│   └── index.js            # Entry point
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

## 🚀 Cara Menjalankan

```bash
# 1. Masuk ke folder project
cd whatsapp-ai-bot

# 2. Install dependency
npm install

# 3. Jalankan bot
npm start
```

Setelah dijalankan:
1. QR Code akan muncul langsung di terminal.
2. Buka WhatsApp di HP kamu → **Perangkat Tertaut** → **Tautkan Perangkat** → scan QR tersebut.
3. Setelah terhubung, kirim pesan dari nomor lain ke nomor bot — pesan yang masuk akan otomatis ter-log di terminal (pengirim, JID, dan isi pesan).

Sesi login tersimpan di folder `auth_info/`, jadi kamu **tidak perlu scan ulang** setiap restart, kecuali kamu logout manual dari HP atau menghapus folder tersebut.

## ⚠️ Catatan Penting

- **Baileys v7 masih berstatus release candidate** (`7.0.0-rc13`, tapi ini adalah tag `latest` resmi di npm dan versi yang direferensikan dokumentasi terbaru). Sudah diuji: install bersih dan koneksi berjalan sampai tahap `connecting`. Kalau nanti ada masalah kompatibilitas, versi `6.7.23` (tag `legacy`) adalah fallback yang lebih matang/stabil.
- Jalankan project ini di **laptop atau VPS dengan akses internet penuh** ke server WhatsApp — bukan di lingkungan sandbox/CI yang membatasi domain keluar.
- Nomor yang dipakai untuk bot sebaiknya nomor sekunder (bukan nomor utama sehari-hari), untuk jaga-jaga risiko pemblokiran karena ini menggunakan protokol tidak resmi (unofficial WhatsApp Web API), bukan WhatsApp Business API resmi dari Meta.
- Bot ini sengaja hanya merespons **chat pribadi 1-on-1**, bukan grup — sesuai desain awal (fokus CS, bukan broadcast/spam).

## 🔜 Langkah Berikutnya

1. **Google Sheets Service** — baca/tulis ke sheet `Sesi_Chat`, `Informasi_Bisnis`, `Pesan_Manual` via `@googleapis/sheets`.
2. **Gemini AI Service** — kirim pesan masuk + konteks dari `Informasi_Bisnis` ke Gemini, dengan Human Delay 2-5 detik sebelum membalas.
3. **Polling Pesan Manual** — cek sheet `Pesan_Manual` tiap 2 detik untuk pesan CS yang perlu dikirim.
4. **Dashboard GAS** — Web App + Tailwind untuk monitoring & toggle status AI/HUMAN.

Kabarin aja kalau mau lanjut ke bagian Google Sheets — itu logis jadi langkah berikutnya karena baik AI maupun dashboard sama-sama bergantung ke situ.

## Provider AI Cadangan

Bot dapat menggunakan Gemini dan Groq. Isi `GROQ_API_KEY` di `.env` dari dashboard Groq. Jika kedua API key tersedia, Gemini dicoba terlebih dahulu dan Groq otomatis menjadi cadangan ketika Gemini gagal. Jika hanya satu key yang diisi, bot memakai provider tersebut.

```env
GEMINI_API_KEY=...
GROQ_API_KEY=...
```

Google Sheets tetap harus dikonfigurasi karena bot mengambil konteks bisnis serta status sesi dari sana. Setelah mengubah `.env`, restart bot agar konfigurasi baru terbaca.
