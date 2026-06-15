/**
 * Script Pengujian Webhook WhatsApp (SPPG MBG)
 * 
 * Skrip ini menyimulasikan pengiriman payload JSON dari WhatsApp Gateway
 * ke local serverless API route (/api/whatsapp/webhook).
 * 
 * Cara Menjalankan:
 * 1. Pastikan server lokal Next.js Anda berjalan (biasanya di http://localhost:3000).
 *    Jalankan: npm run dev
 * 2. Jalankan skrip ini menggunakan Node.js:
 *    node test-webhook.js
 */

// Konfigurasi URL Webhook lokal Anda
const WEBHOOK_URL = 'http://localhost:3000/api/whatsapp/webhook';

// KONFIGURASI PENGIRIM:
// Silakan ganti nomor ini dengan nomor WhatsApp yang sudah Anda daftarkan di tabel `personel` Supabase Anda.
// Format nomor disarankan menggunakan kode negara (misalnya: 6281234567890) atau sesuai isi tabel personel.
const MOCK_SENDER = '6281234567890'; 

// Format Laporan: #LAPORAN#Shift#Area Patroli#Status Keamanan#Catatan
const MOCK_MESSAGE = '#LAPORAN#Shift Pagi#Area Gudang A#Aman#Semua gerbang terkunci aman dan cctv menyala.';

async function runTest() {
  console.log('==================================================');
  console.log('🚀 MEMULAI PENGUJIAN WEBHOOK WHATSAPP...');
  console.log('==================================================');
  console.log(`📡 URL Target   : ${WEBHOOK_URL}`);
  console.log(`📱 Pengirim     : ${MOCK_SENDER}`);
  console.log(`💬 Pesan Teks   : ${MOCK_MESSAGE}`);
  console.log('--------------------------------------------------');

  const payload = {
    sender: MOCK_SENDER,
    message: MOCK_MESSAGE
  };

  try {
    const response = await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload)
    });

    console.log(`🔴 Status Respon: ${response.status} ${response.statusText}`);
    
    const data = await response.json();
    console.log('🟢 Data Respon dari Webhook:');
    console.log(JSON.stringify(data, null, 2));

    if (data.reply) {
      console.log('\n💬 [Simulasi Tampilan Chat WhatsApp]:');
      console.log('--------------------------------------------------');
      console.log(data.reply);
      console.log('--------------------------------------------------');
    }

  } catch (error) {
    console.error('❌ Terjadi kesalahan koneksi saat memanggil webhook:');
    console.error(error.message);
    console.log('\n💡 Pastikan server lokal Next.js Anda sedang berjalan di http://localhost:3000 (npm run dev)');
  }
  console.log('==================================================');
}

runTest();
