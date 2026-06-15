import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Fungsi helper untuk memformat tanggal YYYY-MM-DD ke format Indonesia (misal: 15 Juni 2026)
const formatTanggalIndo = (tanggalStr) => {
  try {
    const bulanIndo = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const [tahun, bulan, hari] = tanggalStr.split('-');
    const namaBulan = bulanIndo[parseInt(bulan, 10) - 1];
    return `${parseInt(hari, 10)} ${namaBulan} ${tahun}`;
  } catch (e) {
    return tanggalStr; // Kembalikan string asli jika format gagal diproses
  }
};

export async function POST(request) {
  try {
    // 1. Ambil dan validasi data tanggal dari body request
    let body;
    try {
      body = await request.json();
    } catch (e) {
      return NextResponse.json(
        { success: false, error: 'JSON request body tidak valid.' },
        { status: 400 }
      );
    }

    const { tanggal } = body;

    // VALIDASI TANGGAL: Memastikan parameter terisi dan berformat YYYY-MM-DD yang valid
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!tanggal || !dateRegex.test(tanggal)) {
      return NextResponse.json(
        { success: false, error: 'Format tanggal wajib disertakan dan harus YYYY-MM-DD.' },
        { status: 400 }
      );
    }

    const parsedDate = new Date(tanggal);
    if (isNaN(parsedDate.getTime())) {
      return NextResponse.json(
        { success: false, error: 'Tanggal yang dimasukkan tidak valid (Invalid Date).' },
        { status: 400 }
      );
    }

    // 2. Inisialisasi Supabase Client menggunakan Service Role Key dengan proteksi
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json(
        { success: false, error: 'Konfigurasi environment variable Supabase di server tidak lengkap.' },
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
    } catch (dbInitError) {
      console.error('Supabase initialization crash:', dbInitError);
      return NextResponse.json(
        { success: false, error: 'Gagal menginisialisasi modul database.' },
        { status: 500 }
      );
    }

    // 3. Panggil fungsi RPC `generate_daily_summary` dari Supabase dengan proteksi jika DB Down
    let summaryData;
    try {
      const { data, error: rpcError } = await supabase.rpc(
        'generate_daily_summary',
        { target_date: tanggal }
      );

      if (rpcError) {
        throw new Error(rpcError.message);
      }
      summaryData = data;
    } catch (dbCallError) {
      console.error('Supabase DB is down or returned error:', dbCallError);
      return NextResponse.json(
        { success: false, error: 'Sistem database sedang sibuk atau down. Silakan coba beberapa saat lagi.' },
        { status: 500 }
      );
    }

    // Tangani jika Supabase mengembalikan data kosong (null/undefined)
    if (!summaryData) {
      return NextResponse.json(
        { success: false, error: `Data laporan untuk tanggal ${formatTanggalIndo(tanggal)} tidak ditemukan.` },
        { status: 404 }
      );
    }

    // 4. Susun pesan WhatsApp dengan proteksi nilai fallback jika properti bernilai null/undefined
    const totalHadir = summaryData.total_hadir ?? 0;
    const totalAnomali = summaryData.total_anomali ?? 0;
    const ringkasanTeks = summaryData.ringkasan_teks || 'Tidak ada catatan laporan khusus pada hari ini.';
    const linkPdf = summaryData.link_pdf_laporan || 'Belum diunggah';

    const tanggalFormat = formatTanggalIndo(tanggal);

    const pesanWhatsapp = 
`*LAPORAN HARIAN SPPG MBG* 🚀
----------------------------------------
📅 *Tanggal:* ${tanggalFormat}
👥 *Kehadiran:* ${totalHadir} Personel Melapor
⚠️ *Temuan Anomali:* ${totalAnomali} Temuan

📝 *RINCIAN LAPORAN:*
${ringkasanTeks}
📄 *Dokumen PDF Laporan:*
${linkPdf}

----------------------------------------
_Pesan dikirim otomatis via 1-Klik Dashboard SPPG MBG_`;

    // 5. Kirim HTTP POST ke API WhatsApp Gateway
    const waApiUrl = process.env.WHATSAPP_API_URL;
    const waToken = process.env.WHATSAPP_API_TOKEN;
    const waRecipientsStr = process.env.WHATSAPP_RECIPIENTS;

    if (!waApiUrl || !waToken || !waRecipientsStr) {
      return NextResponse.json(
        { success: false, error: 'Konfigurasi kredensial API WhatsApp Gateway belum lengkap di server.' },
        { status: 500 }
      );
    }

    const recipients = waRecipientsStr.split(',').map(num => num.trim()).filter(Boolean);

    if (recipients.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Daftar nomor penerima WhatsApp (WHATSAPP_RECIPIENTS) kosong.' },
        { status: 500 }
      );
    }

    // Menggunakan Promise.all dengan penanganan timeout & error individual agar tidak membatalkan seluruh proses kirim
    const sendPromises = recipients.map(async (number) => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000); // Timeout 12 detik per pengiriman

      try {
        const response = await fetch(waApiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${waToken}`
          },
          body: JSON.stringify({
            target: number,
            message: pesanWhatsapp
          }),
          signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errText = await response.text();
          return { 
            number, 
            success: false, 
            error: `API Gateway mengembalikan status ${response.status} - ${errText}` 
          };
        }

        const resJson = await response.json();
        return { number, success: true, data: resJson };

      } catch (err) {
        clearTimeout(timeoutId);
        return { 
          number, 
          success: false, 
          error: err.name === 'AbortError' ? 'Koneksi Gateway Timeout (12s)' : err.message 
        };
      }
    });

    const sendResults = await Promise.all(sendPromises);

    // Evaluasi hasil pengiriman
    const successSends = sendResults.filter(r => r.success);
    const failedSends = sendResults.filter(r => !r.success);

    // 6. Update status_terkirim menjadi TRUE pada tabel ringkasan_final jika semua tujuan terkirim dengan sukses
    if (successSends.length > 0 && failedSends.length === 0) {
      try {
        const { error: updateError } = await supabase
          .from('ringkasan_final')
          .update({ status_terkirim: true })
          .eq('tanggal', tanggal);

        if (updateError) {
          console.error('Update status terkirim database error:', updateError.message);
        }
      } catch (dbUpdateErr) {
        console.error('Gagal mengupdate database setelah kirim WA:', dbUpdateErr);
      }
    }

    // Mengembalikan status respons yang sangat informatif kepada dashboard
    return NextResponse.json({
      success: failedSends.length === 0, // Hanya true jika 100% terkirim
      message: failedSends.length === 0 
        ? 'Laporan harian berhasil dirangkum dan dikirim ke semua nomor WhatsApp.' 
        : `Laporan selesai dirangkum, namun gagal dikirim ke ${failedSends.length} nomor tujuan.`,
      summary: {
        tanggal: tanggal,
        total_hadir: totalHadir,
        total_anomali: totalAnomali
      },
      results: sendResults
    });

  } catch (error) {
    console.error('Global Serverless Exception:', error);
    return NextResponse.json(
      { success: false, error: 'Terjadi kesalahan tidak terduga pada server API.' },
      { status: 500 }
    );
  }
}
