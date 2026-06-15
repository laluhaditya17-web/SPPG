'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../lib/supabaseClient';

export default function AdminDashboard() {
  const router = useRouter();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState({});
  const [filterStatus, setFilterStatus] = useState('All');
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState(null);

  // 1. Pengecekan Autentikasi
  useEffect(() => {
    const checkUser = async () => {
      try {
        const { data: { user }, error } = await supabase.auth.getUser();
        if (error || !user) {
          router.push('/admin/login');
        } else {
          setUser(user);
          setCheckingAuth(false);
        }
      } catch (err) {
        router.push('/admin/login');
      }
    };
    checkUser();
  }, [router]);

  // 2. Ambil data & realtime subscription (hanya setelah login dikonfirmasi)
  useEffect(() => {
    if (checkingAuth || !user) return;

    // Ambil data awal laporan dari Supabase
    const fetchReports = async () => {
      try {
        const { data, error } = await supabase
          .from('laporan_kendala')
          .select('*')
          .order('created_at', { ascending: false });

        if (error) throw error;
        setReports(data || []);
      } catch (err) {
        console.error('Error fetching reports:', err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchReports();

    // Langganan Realtime Supabase (INSERT, UPDATE, DELETE)
    const channel = supabase
      .channel('schema-db-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'laporan_kendala'
        },
        (payload) => {
          console.log('Realtime change received:', payload);
          
          if (payload.eventType === 'INSERT') {
            setReports((prev) => [payload.new, ...prev]);
          } else if (payload.eventType === 'UPDATE') {
            setReports((prev) =>
              prev.map((item) => (item.id === payload.new.id ? payload.new : item))
            );
          } else if (payload.eventType === 'DELETE') {
            setReports((prev) => prev.filter((item) => item.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    // Membersihkan subskripsi saat komponen unmount
    return () => {
      supabase.removeChannel(channel);
    };
  }, [checkingAuth, user]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/admin/login');
    router.refresh();
  };

  // Mengubah status kendala di Supabase
  const handleUpdateStatus = async (id, newStatus) => {
    setActionLoading((prev) => ({ ...prev, [id]: true }));
    try {
      const { error } = await supabase
        .from('laporan_kendala')
        .update({ status: newStatus })
        .eq('id', id);

      if (error) throw error;
    } catch (err) {
      alert(`Gagal memperbarui status: ${err.message}`);
    } finally {
      setActionLoading((prev) => ({ ...prev, [id]: false }));
    }
  };

  // Menghitung statistik jumlah laporan
  const stats = {
    total: reports.length,
    pending: reports.filter((r) => r.status === 'Pending').length,
    diproses: reports.filter((r) => r.status === 'Diproses').length,
    selesai: reports.filter((r) => r.status === 'Selesai').length
  };

  // Menyaring laporan berdasarkan filter status
  const filteredReports = reports.filter((r) => {
    if (filterStatus === 'All') return true;
    return r.status === filterStatus;
  });

  // Helper untuk formatting tanggal Indonesia
  const formatDate = (dateString) => {
    const options = {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    };
    return new Date(dateString).toLocaleDateString('id-ID', options);
  };

  // Helper warna badge kategori
  const getKategoriBadgeColor = (kat) => {
    switch (kat) {
      case 'Infrastruktur': return 'bg-sky-50 text-sky-700 border-sky-200';
      case 'IT': return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'Logistik': return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'Keamanan': return 'bg-rose-50 text-rose-700 border-rose-200';
      default: return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  // Helper warna status
  const getStatusBadgeColor = (status) => {
    switch (status) {
      case 'Pending': return 'bg-red-50 text-red-700 border-red-200';
      case 'Diproses': return 'bg-yellow-50 text-yellow-700 border-yellow-200';
      case 'Selesai': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      default: return 'bg-slate-50 text-slate-700 border-slate-200';
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between">
        <header className="bg-slate-950 border-b border-slate-800 shadow-md py-6 text-center">
          <span className="text-4xl block mb-2">📢</span>
          <h1 className="text-3xl font-extrabold text-white tracking-wider uppercase">LAPOR PAK!</h1>
          <p className="text-sm text-slate-400 mt-1">Sistem Pelaporan Kendala Lapangan Terpadu</p>
        </header>
        <main className="flex-grow flex items-center justify-center">
          <div className="text-center">
            <span className="inline-block animate-spin h-10 w-10 border-4 border-blue-500 border-t-transparent rounded-full mb-4"></span>
            <h2 className="text-xl font-semibold text-white">Memverifikasi Sesi Admin</h2>
            <p className="text-xs text-slate-400 mt-1">Mohon tunggu sebentar...</p>
          </div>
        </main>
        <footer className="bg-slate-950 text-slate-600 text-xs py-6 border-t border-slate-900 text-center">
          <p>© {new Date().getFullYear()} LAPOR PAK!. Hak Cipta Dilindungi.</p>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between">
      {/* HEADER UTAMA */}
      <header className="bg-slate-950 border-b border-slate-800 shadow-lg sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <span className="text-2xl">📊</span>
            <div>
              <h1 className="text-lg md:text-xl font-bold tracking-tight text-white uppercase">LAPOR PAK!</h1>
              <p className="text-xs text-slate-400">Dashboard Control Panel Admin</p>
            </div>
          </div>
          
          <div className="flex items-center space-x-4">
            {/* Realtime Status Indicator */}
            <div className="hidden md:flex items-center space-x-2 bg-slate-900 border border-slate-800 rounded-full px-3 py-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="text-xs font-semibold text-emerald-400">Realtime Aktif</span>
            </div>

            {/* Tombol Logout */}
            <button
              onClick={handleLogout}
              className="bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-800/80 hover:border-rose-700 rounded-xl px-4 py-2 text-xs font-bold transition shadow-lg shadow-rose-950/20"
            >
              Keluar (Logout)
            </button>
          </div>
        </div>
      </header>

      {/* STATISTIK & KARTU UTAMA */}
      <main className="flex-grow max-w-7xl w-full mx-auto px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        
        {/* CARDS STATS */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 shadow-sm">
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">Total Laporan</p>
            <p className="text-3xl font-extrabold text-white mt-2">{loading ? '...' : stats.total}</p>
          </div>
          <div className="bg-slate-950 border border-slate-800 border-l-4 border-l-red-600 rounded-xl p-5 shadow-sm">
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">Laporan Pending</p>
            <p className="text-3xl font-extrabold text-red-500 mt-2">{loading ? '...' : stats.pending}</p>
          </div>
          <div className="bg-slate-950 border border-slate-800 border-l-4 border-l-yellow-500 rounded-xl p-5 shadow-sm">
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">Sedang Diproses</p>
            <p className="text-3xl font-extrabold text-yellow-500 mt-2">{loading ? '...' : stats.diproses}</p>
          </div>
          <div className="bg-slate-950 border border-slate-800 border-l-4 border-l-emerald-500 rounded-xl p-5 shadow-sm">
            <p className="text-xs text-slate-400 font-medium uppercase tracking-wider">Laporan Selesai</p>
            <p className="text-3xl font-extrabold text-emerald-400 mt-2">{loading ? '...' : stats.selesai}</p>
          </div>
        </div>

        {/* CONTAINER UTAMA TABEL */}
        <div className="bg-slate-950 border border-slate-800 rounded-xl shadow-md overflow-hidden">
          
          {/* HEADER TABEL / FILTER */}
          <div className="px-6 py-5 border-b border-slate-800 flex flex-col md:flex-row md:items-center md:justify-between space-y-3 md:space-y-0">
            <div>
              <h2 className="text-lg font-bold text-white">Daftar Pengaduan Masuk</h2>
              <p className="text-xs text-slate-400 mt-1">Laporan dari lapangan yang disinkronisasi secara otomatis</p>
            </div>
            
            {/* Filter Buttons */}
            <div className="flex flex-wrap gap-2">
              {['All', 'Pending', 'Diproses', 'Selesai'].map((status) => (
                <button
                  key={status}
                  onClick={() => setFilterStatus(status)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    filterStatus === status
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-900 text-slate-300 hover:bg-slate-800 border border-slate-800'
                  }`}
                >
                  {status === 'All' ? 'Semua' : status}
                </button>
              ))}
            </div>
          </div>

          {/* LIST LAPORAN */}
          {loading ? (
            <div className="p-12 text-center text-slate-400">
              <span className="inline-block animate-spin h-8 w-8 border-4 border-blue-500 border-t-transparent rounded-full mb-3"></span>
              <p className="text-sm font-medium">Memuat data pengaduan...</p>
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="p-12 text-center text-slate-500">
              <span className="text-4xl block mb-2">📁</span>
              <p className="text-sm">Tidak ada laporan kendala untuk status ini.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-900/50 border-b border-slate-800 text-slate-400 text-xs font-semibold uppercase">
                    <th className="py-4 px-6">Laporan & Detail</th>
                    <th className="py-4 px-6">Kategori</th>
                    <th className="py-4 px-6">Bukti Foto</th>
                    <th className="py-4 px-6">Lokasi (GPS)</th>
                    <th className="py-4 px-6 text-center">Status & Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-sm">
                  {filteredReports.map((report) => (
                    <tr key={report.id} className="hover:bg-slate-900/30 transition-colors">
                      
                      {/* DETAIL LAPORAN */}
                      <td className="py-4 px-6 max-w-md">
                        <div className="space-y-1">
                          <span className="text-xs text-slate-500 font-mono">
                            {formatDate(report.created_at)}
                          </span>
                          <h3 className="font-bold text-white text-base leading-snug">
                            {report.judul_kendala}
                          </h3>
                          <p className="text-xs text-slate-400 line-clamp-3 leading-relaxed">
                            {report.deskripsi || '-'}
                          </p>
                        </div>
                      </td>

                      {/* KATEGORI BADGE */}
                      <td className="py-4 px-6 whitespace-nowrap">
                        <span className={`px-2.5 py-1 text-xs font-bold rounded-full border ${getKategoriBadgeColor(report.kategori)}`}>
                          {report.kategori}
                        </span>
                      </td>

                      {/* BUKTI FOTO */}
                      <td className="py-4 px-6">
                        {report.foto_url ? (
                          <a
                            href={report.foto_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group block relative w-16 h-16 rounded-lg overflow-hidden border border-slate-800 shadow hover:border-blue-500 transition"
                            title="Buka gambar penuh"
                          >
                            <img
                              src={report.foto_url}
                              alt="Bukti"
                              className="w-full h-full object-cover group-hover:scale-110 transition duration-300"
                            />
                            <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[10px] text-white font-semibold transition">
                              Buka 🔗
                            </span>
                          </a>
                        ) : (
                          <span className="text-xs text-slate-600 font-mono italic">No Photo</span>
                        )}
                      </td>

                      {/* LOKASI GPS (Google Maps Link) */}
                      <td className="py-4 px-6 whitespace-nowrap">
                        {report.latitude && report.longitude ? (
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${report.latitude},${report.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center space-x-1.5 bg-slate-900 border border-slate-800 text-blue-400 hover:text-blue-300 hover:border-blue-900 rounded-lg px-2.5 py-1.5 text-xs font-mono transition"
                            title="Buka di Google Maps"
                          >
                            <span>📍</span>
                            <span>{report.latitude.toFixed(4)}, {report.longitude.toFixed(4)}</span>
                          </a>
                        ) : (
                          <span className="text-xs text-slate-600 font-mono italic">No GPS</span>
                        )}
                      </td>

                      {/* STATUS & UPDATE ACTION */}
                      <td className="py-4 px-6">
                        <div className="flex flex-col items-center space-y-2">
                          <span className={`px-3 py-1 text-xs font-bold rounded-full border ${getStatusBadgeColor(report.status)}`}>
                            {report.status}
                          </span>
                          
                          {/* Quick Action Buttons */}
                          <div className="flex items-center space-x-1 bg-slate-900 border border-slate-800 p-1 rounded-lg">
                            {['Pending', 'Diproses', 'Selesai'].map((st) => (
                              <button
                                key={st}
                                onClick={() => handleUpdateStatus(report.id, st)}
                                disabled={actionLoading[report.id] || report.status === st}
                                className={`px-2 py-1 text-[10px] font-bold rounded transition-all ${
                                  report.status === st
                                    ? 'bg-slate-800 text-slate-400 cursor-default'
                                    : 'bg-slate-950 text-slate-300 hover:bg-slate-800 hover:text-white'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                          
                          {actionLoading[report.id] && (
                            <span className="text-[10px] text-blue-400 animate-pulse font-medium">Updating...</span>
                          )}
                        </div>
                      </td>

                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* FOOTER */}
      <footer className="bg-slate-950 text-slate-500 text-xs py-4 border-t border-slate-900 mt-12">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <p>© {new Date().getFullYear()} LAPOR PAK! Admin Control Room. Seluruh aktivitas tercatat dalam sistem log keamanan.</p>
        </div>
      </footer>
    </div>
  );
}
