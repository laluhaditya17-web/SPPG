import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Fungsi helper untuk menormalisasi nomor HP (hanya menyisakan angka saja)
const normalizePhoneNumber = (phone) => {
  if (!phone) return '';
  return phone.replace(/\D/g, '');
};

// Fungsi helper untuk memeriksa kesocokan nomor WA
const isPhoneMatch = (dbPhone, senderPhone) => {
  const dbClean = normalizePhoneNumber(dbPhone);
  const senderClean = normalizePhoneNumber(senderPhone);

  if (!dbClean || !senderClean) return false;

  // Cek apakah sama persis, atau ada kecocokan format Indonesia (08xxx vs 628xxx)
  return dbClean === senderClean || 
         dbClean.endsWith(senderClean.substring(2)) || 
         senderClean.endsWith(dbClean.substring(1));
};

// Mendapatkan tanggal harian dalam Waktu Indonesia Barat (WIB / Asia/Jakarta)
// Ini mencegah pergeseran tanggal jika server Vercel dijalankan pada UTC time
const getJakartaDate = () => {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
    return formatter.format(new Date()); // Mengembalikan format YYYY-MM-DD
  } catch (e) {
    // Fallback jika terjadi error pada formatter regional
    return new Date().toISOString().split('T')[0];
  }
};

export async function POST(request) {
  try {
    let body;
    try {
      body = await request.json();
    } catch (e) {
      return NextResponse.json(
        { success: false, error: 'JSON payload webhook tidak valid.' },
        { status: 400 }
      );
    }
    
    // Logging request body untuk mempermudah debugging integrasi dengan gateway
    console.log('Incoming WhatsApp Webhook Payload:', body);

    const rawMessage = body.message || body.text || body.msg;
    const senderNumber = body.sender || body.from || body.phone;

    if (!rawMessage || !senderNumber) {
      return NextResponse.json(
        { success: false, error: 'Payload tidak lengkap (membutuhkan data message dan sender).' },
        { status: 400 }
      );
    }

    const trimmedMessage = rawMessage.trim();

    // 1. Cek apakah pesan diawali dengan kata kunci #LAPORAN (case-insensitive)
    if (!trimmedMessage.toUpperCase().startsWith('#LAPORAN')) {
      // Jika pesan tidak diawali #LAPORAN, abaikan secara senyap dengan status 200 
      // agar WhatsApp Gateway tidak terus mengulangi (retry) pengiriman webhook.
      return NextResponse.json({ success: true, message: 'Pesan diabaikan (bukan format laporan).' });
    }

    // 2. Pecah pesan berdasarkan karakter pagar (#)
    // Format: #LAPORAN#Shift#Area Patroli#Status Keamanan#Catatan
    const parts = trimmedMessage.split('#');

    // Karena pesan diawali dengan '#', parts[0] akan bernilai string kosong ""
    // Jadi parts[1] = "LAPORAN", parts[2] = Shift, dst.
    if (parts.length < 6) {
      const formatErrorMsg = 
        `❌ *FORMAT LAPORAN SALAH*\n\n` +
        `Gunakan format berikut:\n` +
        `*#LAPORAN#Shift#Area Patroli#Status Keamanan#Catatan*\n\n` +
        `Contoh:\n` +
        `#LAPORAN#Shift Pagi#Area Gudang A#Aman#Semua gerbang terkunci aman.`;
      
      return NextResponse.json({ reply: formatErrorMsg });
    }

    const shift = parts[2]?.trim();
    const areaPatroli = parts[3]?.trim();
    const statusKeamananRaw = parts[4]?.trim();
    const catatan = parts[5]?.trim();

    // Validasi input wajib dari hasil pemecahan
    if (!shift || !areaPatroli || !statusKeamananRaw) {
      return NextResponse.json({ 
        reply: '❌ *LAPORAN DITOLAK*\n\nData Shift, Area Patroli, dan Status Keamanan wajib diisi.' 
      });
    }

    // Normalisasi status keamanan agar sesuai CHECK constraint di database ('Aman' / 'Anomali')
    let statusKeamanan = 'Aman';
    if (statusKeamananRaw.toLowerCase() === 'anomali') {
      statusKeamanan = 'Anomali';
    }

    // 3. Koneksi ke Supabase menggunakan Service Role Key dengan penanganan error inisialisasi
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json(
        { success: false, error: 'Kredensial database Supabase belum dikonfigurasi di server.' },
        { status: 500 }
      );
    }

    let supabase;
    try {
      supabase = createClient(supabaseUrl, supabaseServiceKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false
        }
      });
    } catch (dbInitErr) {
      console.error('Supabase initialization failed in webhook:', dbInitErr);
      return NextResponse.json({ 
        reply: '❌ Sistem database sedang sibuk. Silakan kirim ulang laporan Anda dalam beberapa saat.' 
      });
    }

    // 4. Cari personel aktif berdasarkan kecocokan nomor WhatsApp pengirim (Proteksi jika DB Down)
    let personelList = null;
    try {
      const { data, error: dbError } = await supabase
        .from('personel')
        .select('id, nama, nomor_whatsapp')
        .eq('status', 'aktif');

      if (dbError) {
        throw dbError;
      }
      personelList = data;
    } catch (dbCallErr) {
      console.error('Supabase query error during webhook check:', dbCallErr);
      return NextResponse.json({ 
        reply: '❌ Koneksi database gagal. Laporan Anda belum dapat diproses. Coba lagi nanti.' 
      });
    }

    // Proteksi jika data personel kosong atau bernilai null
    if (!personelList || personelList.length === 0) {
      return NextResponse.json({
        reply: '❌ Laporan ditolak: Belum ada personel aktif yang terdaftar di database.'
      });
    }

    const senderClean = normalizePhoneNumber(senderNumber);
    const matchedPersonel = personelList.find(p => isPhoneMatch(p.nomor_whatsapp, senderClean));

    if (!matchedPersonel) {
      return NextResponse.json({
        reply: `❌ *LAPORAN DITOLAK*\n\nNomor WhatsApp Anda (${senderNumber}) belum terdaftar sebagai personel aktif di sistem SPPG MBG. Hubungi Kepala SPPG.`
      });
    }

    // 5. Masukkan data laporan harian ke tabel laporan_harian di Supabase dengan proteksi jika DB Down
    const targetDate = getJakartaDate();
    
    try {
      const { error: insertError } = await supabase
        .from('laporan_harian')
        .insert([
          {
            tanggal: targetDate,
            personel_id: matchedPersonel.id,
            shift: shift,
            area_patroli: areaPatroli,
            status_keamanan: statusKeamanan,
            catatan: catatan || null
          }
        ]);

      if (insertError) {
        throw insertError;
      }
    } catch (dbInsertErr) {
      console.error('Gagal memasukkan laporan harian ke database:', dbInsertErr);
      return NextResponse.json({ 
        reply: '❌ Gagal menyimpan data laporan Anda ke database. Silakan laporkan manual ke Kepala SPPG.' 
      });
    }

    // 6. Kirim respon balasan berhasil
    const successMsg = 
      `✅ *LAPORAN BERHASIL DISIMPAN*\n` +
      `----------------------------------\n` +
      `📅 *Tanggal:* ${getJakartaDate().split('-').reverse().join('/')}\n` +
      `👤 *Personel:* ${matchedPersonel.nama}\n` +
      `🕒 *Shift:* ${shift}\n` +
      `📍 *Area:* ${areaPatroli}\n` +
      `🚨 *Status:* ${statusKeamanan === 'Anomali' ? '⚠️ Anomali' : '🟢 Aman'}\n` +
      `📝 *Catatan:* ${catatan || '-'}\n\n` +
      `Terima kasih atas laporan Anda. Tetap waspada dan jaga keselamatan! 🫡`;

    return NextResponse.json({ reply: successMsg });

  } catch (error) {
    console.error('Webhook Global Exception:', error);
    // Abaikan error tak terduga secara anggun agar API gateway tidak melakukan retry bertubi-tubi
    return NextResponse.json(
      { success: false, error: 'Terjadi kesalahan sistem internal.' },
      { status: 500 }
    );
  }
}
