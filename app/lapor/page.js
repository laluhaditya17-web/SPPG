'use client';

import React, { useState } from 'react';
import { supabase } from '../../lib/supabaseClient';

// Fungsi kompresi gambar menggunakan Canvas HTML5 di sisi klien
const compressImage = (file, maxWidth = 1024, maxHeight = 1024, quality = 0.7) => {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      resolve(file); // Kembalikan file asli jika bukan gambar
      return;
    }

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        // Pertahankan rasio aspek dan ubah ukuran jika melebihi batas
        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Gagal mengompresi gambar.'));
              return;
            }
            const compressedFile = new File([blob], file.name, {
              type: file.type || 'image/jpeg',
              lastModified: Date.now()
            });
            resolve(compressedFile);
          },
          file.type || 'image/jpeg',
          quality
        );
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
};

export default function LaporPage() {
  const [judul, setJudul] = useState('');
  const [kategori, setKategori] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [foto, setFoto] = useState(null);
  const [fotoPreview, setFotoPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [notification, setNotification] = useState(null);
  
  // State untuk Geolocation (GPS)
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState(null);

  // Fungsi mendapatkan GPS pengguna
  const getGeolocation = () => {
    setGpsLoading(true);
    setGpsError(null);

    if (!navigator.geolocation) {
      setGpsError('Browser Anda tidak mendukung deteksi lokasi (Geolocation API).');
      setGpsLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude);
        setLongitude(position.coords.longitude);
        setGpsLoading(false);
      },
      (error) => {
        let errorMsg = 'Gagal mendeteksi lokasi.';
        if (error.code === error.PERMISSION_DENIED) {
          errorMsg = 'Akses lokasi ditolak oleh pengguna. Izinkan akses GPS untuk melapor.';
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          errorMsg = 'Informasi lokasi tidak tersedia di perangkat Anda.';
        } else if (error.code === error.TIMEOUT) {
          errorMsg = 'Permintaan waktu lokasi habis. Coba lagi.';
        }
        setGpsError(errorMsg);
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  // Mengubah preview foto ketika dipilih
  const handleFotoChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setFoto(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setFotoPreview(reader.result);
      };
      reader.readAsDataURL(file);
    } else {
      setFoto(null);
      setFotoPreview(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setNotification(null);

    try {
      if (!judul || !kategori || !deskripsi) {
        throw new Error('Mohon isi semua field yang wajib (Judul, Kategori, dan Deskripsi).');
      }

      let publicUrl = null;

      // 1. Unggah foto ke Supabase Storage jika ada (Kompresi di sisi klien terlebih dahulu)
      if (foto) {
        let fileToUpload = foto;
        try {
          fileToUpload = await compressImage(foto);
        } catch (compressError) {
          console.warn('Gagal kompresi, menggunakan file asli:', compressError);
        }

        const fileExt = fileToUpload.name.split('.').pop();
        const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${fileExt}`;
        const filePath = `laporan/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('bukti-kendala')
          .upload(filePath, fileToUpload, {
            cacheControl: '3600',
            upsert: false
          });

        if (uploadError) {
          throw new Error(`Gagal mengunggah foto: ${uploadError.message}`);
        }

        // Dapatkan URL Publik foto yang diunggah
        const { data: urlData } = supabase.storage
          .from('bukti-kendala')
          .getPublicUrl(filePath);

        publicUrl = urlData.publicUrl;
      }

      // 2. Simpan data ke tabel laporan_kendala
      const { error: insertError } = await supabase
        .from('laporan_kendala')
        .insert([
          {
            judul_kendala: judul,
            deskripsi: deskripsi,
            kategori: kategori,
            foto_url: publicUrl,
            latitude: latitude,
            longitude: longitude,
            status: 'Pending'
          }
        ]);

      if (insertError) {
        throw new Error(`Gagal menyimpan laporan: ${insertError.message}`);
      }

      // 3. Reset form setelah berhasil
      setNotification({
        type: 'success',
        message: 'Laporan Anda berhasil dikirim! Terima kasih atas laporan Anda.'
      });
      setJudul('');
      setKategori('');
      setDeskripsi('');
      setFoto(null);
      setFotoPreview(null);
      setLatitude(null);
      setLongitude(null);

    } catch (error) {
      setNotification({
        type: 'error',
        message: error.message || 'Terjadi kesalahan sistem.'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      {/* HEADER INSTANSI RESMI */}
      <header className="bg-blue-900 text-white shadow-md border-b-4 border-red-600">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            {/* Logo Megaphone / Garuda Style */}
            <div className="bg-red-600 p-2 rounded-lg text-white font-bold flex items-center justify-center">
              📢
            </div>
            <div>
              <h1 className="text-lg md:text-xl font-black tracking-wider uppercase">LAPOR PAK!</h1>
              <p className="text-xs text-blue-200">Sistem Pelaporan Kendala Lapangan Terpadu</p>
            </div>
          </div>
          <span className="hidden md:inline-block px-3 py-1 bg-blue-800 text-xs font-semibold rounded-full border border-blue-700">
            Respon Cepat 24/7
          </span>
        </div>
      </header>

      {/* FORM KONTEN UTAMA */}
      <main className="flex-grow max-w-lg w-full mx-auto px-4 py-8">
        <div className="bg-white rounded-xl shadow-xl border border-slate-200 overflow-hidden">
          <div className="bg-gradient-to-r from-blue-900 to-blue-800 px-6 py-4 text-white">
            <h2 className="text-lg font-bold">Formulir Pengaduan Baru</h2>
            <p className="text-xs text-blue-100">Laporkan kendala di lapangan dengan data yang akurat dan jelas</p>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            {/* NOTIFIKASI STATE */}
            {notification && (
              <div
                className={`p-4 rounded-lg text-sm font-medium transition-all ${
                  notification.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                <div className="flex items-start space-x-2">
                  <span className="text-lg">{notification.type === 'success' ? '✅' : '⚠️'}</span>
                  <span>{notification.message}</span>
                </div>
              </div>
            )}

            {/* INPUT JUDUL */}
            <div>
              <label htmlFor="judul" className="block text-sm font-semibold text-slate-700 mb-1">
                Judul Kendala <span className="text-red-500">*</span>
              </label>
              <input
                id="judul"
                type="text"
                required
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
                placeholder="Contoh: Lampu Jalan Padam di RT 03"
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent text-slate-800 text-sm"
              />
            </div>

            {/* INPUT KATEGORI (DROPDOWN) */}
            <div>
              <label htmlFor="kategori" className="block text-sm font-semibold text-slate-700 mb-1">
                Kategori Kendala <span className="text-red-500">*</span>
              </label>
              <select
                id="kategori"
                required
                value={kategori}
                onChange={(e) => setKategori(e.target.value)}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent text-slate-800 text-sm bg-white"
              >
                <option value="" disabled>-- Pilih Kategori --</option>
                <option value="Infrastruktur">Infrastruktur</option>
                <option value="IT">IT</option>
                <option value="Logistik">Logistik</option>
                <option value="Keamanan">Keamanan</option>
              </select>
            </div>

            {/* INPUT DESKRIPSI */}
            <div>
              <label htmlFor="deskripsi" className="block text-sm font-semibold text-slate-700 mb-1">
                Deskripsi Kendala <span className="text-red-500">*</span>
              </label>
              <textarea
                id="deskripsi"
                required
                rows={4}
                value={deskripsi}
                onChange={(e) => setDeskripsi(e.target.value)}
                placeholder="Deskripsikan kendala yang terjadi secara lengkap, sertakan lokasi detail atau nomor aset jika ada..."
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent text-slate-800 text-sm resize-none"
              />
            </div>

            {/* FITUR GEOLOCATION (GPS) */}
            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Koordinat Lokasi GPS <span className="text-red-500">*</span>
              </label>
              <p className="text-xs text-slate-500 mb-3">Sertakan titik koordinat presisi dari lokasi kendala.</p>
              
              <div className="flex flex-col sm:flex-row sm:items-center space-y-2 sm:space-y-0 sm:space-x-3">
                <button
                  type="button"
                  onClick={getGeolocation}
                  disabled={gpsLoading}
                  className={`flex items-center justify-center space-x-2 py-2 px-4 rounded-lg text-sm font-bold border transition ${
                    gpsLoading
                      ? 'bg-slate-200 text-slate-400 border-slate-300 cursor-not-allowed'
                      : 'bg-white text-blue-900 border-blue-900 hover:bg-blue-50 focus:ring-2 focus:ring-blue-500'
                  }`}
                >
                  <span>📍</span>
                  <span>{gpsLoading ? 'Mendeteksi...' : 'Deteksi Lokasi Saya'}</span>
                </button>

                {latitude && longitude ? (
                  <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-2 rounded border border-emerald-200 flex-grow">
                    🟢 Lokasi Terdeteksi: <span className="font-mono">{latitude.toFixed(6)}, {longitude.toFixed(6)}</span>
                  </div>
                ) : gpsError ? (
                  <div className="text-xs font-semibold text-rose-700 bg-rose-50 px-3 py-2 rounded border border-rose-200 flex-grow">
                    🔴 {gpsError}
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 italic flex-grow">
                    Belum ada koordinat terdeteksi. Silakan klik tombol deteksi.
                  </div>
                )}
              </div>
            </div>

            {/* INPUT FOTO BUKTI (DENGAN KAMERA HP) */}
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">
                Foto Bukti Lapangan <span className="text-slate-400 font-normal">(Opsional)</span>
              </label>
              <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-slate-300 border-dashed rounded-lg hover:border-blue-500 transition-colors">
                <div className="space-y-1 text-center w-full">
                  {fotoPreview ? (
                    <div className="relative max-w-xs mx-auto overflow-hidden rounded-lg mb-3 shadow-md border border-slate-200">
                      <img src={fotoPreview} alt="Preview Bukti" className="w-full h-auto object-cover max-h-56 mx-auto" />
                      <button
                        type="button"
                        onClick={() => { setFoto(null); setFotoPreview(null); }}
                        className="absolute top-2 right-2 bg-red-600 hover:bg-red-700 text-white rounded-full h-6 w-6 flex items-center justify-center text-xs font-bold transition shadow-lg"
                        title="Hapus foto"
                      >
                        ✕
                      </button>
                    </div>
                  ) : (
                    <span className="mx-auto text-3xl block mb-2 text-slate-400">📸</span>
                  )}
                  <div className="flex text-sm text-slate-600 justify-center">
                    <label
                      htmlFor="foto"
                      className="relative cursor-pointer bg-white hover:bg-slate-50 border border-slate-300 px-3 py-1.5 rounded-md font-semibold text-blue-900 hover:text-blue-800 focus-within:outline-none transition shadow-sm"
                    >
                      <span>{foto ? 'Ganti Foto' : 'Ambil Foto / Upload'}</span>
                      <input
                        id="foto"
                        name="foto"
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="sr-only"
                        onChange={handleFotoChange}
                      />
                    </label>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">Menggunakan kamera belakang HP (capture="environment")</p>
                </div>
              </div>
            </div>

            {/* SUBMIT BUTTON */}
            <button
              type="submit"
              disabled={loading}
              className={`w-full py-3 px-4 rounded-lg font-bold text-sm tracking-wide text-white uppercase transition-colors shadow-md ${
                loading
                  ? 'bg-slate-400 cursor-not-allowed'
                  : 'bg-blue-900 hover:bg-blue-800 focus:outline-none focus:ring-4 focus:ring-blue-300 active:scale-[0.98]'
              }`}
            >
              {loading ? (
                <span className="flex items-center justify-center space-x-2">
                  <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full"></span>
                  <span>Mengirim Laporan...</span>
                </span>
              ) : (
                'KIRIM LAPORAN KENDALA'
              )}
            </button>
          </form>
        </div>
      </main>

      {/* FOOTER */}
      <footer className="bg-slate-900 text-slate-400 text-xs py-4 border-t border-slate-800">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <p>© {new Date().getFullYear()} LAPOR PAK!. Hak Cipta Dilindungi Undang-Undang.</p>
          <p className="text-slate-600 mt-1">Dikembangkan demi pelayanan publik yang transparan dan akuntabel.</p>
        </div>
      </footer>
    </div>
  );
}
