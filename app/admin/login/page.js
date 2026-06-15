'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '../../../lib/supabaseClient';
import Link from 'next/link';

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Cek apakah user sudah login, jika sudah langsung redirect ke /admin
  useEffect(() => {
    const checkActiveSession = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        router.push('/admin');
      }
    };
    checkActiveSession();
  }, [router]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (signInError) throw signInError;

      // Berhasil login, arahkan ke dashboard admin
      router.push('/admin');
      router.refresh();
    } catch (err) {
      setError(err.message || 'Terjadi kesalahan saat masuk. Silakan periksa kembali email dan password Anda.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between">
      {/* HEADER */}
      <header className="bg-slate-950 border-b border-slate-800 shadow-md py-6">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <span className="text-4xl block mb-2">📢</span>
          <h1 className="text-3xl font-extrabold text-white tracking-wider uppercase">LAPOR PAK!</h1>
          <p className="text-sm text-slate-400 mt-1">Sistem Pelaporan Kendala Lapangan Terpadu</p>
        </div>
      </header>

      {/* LOGIN CARD */}
      <main className="flex-grow flex items-center justify-center py-12 px-4">
        <div className="max-w-md w-full bg-slate-950 border border-slate-800 rounded-2xl p-8 shadow-2xl relative overflow-hidden">
          {/* Decorative background glow */}
          <div className="absolute -top-16 -right-16 w-32 h-32 bg-blue-600/10 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute -bottom-16 -left-16 w-32 h-32 bg-emerald-600/10 rounded-full blur-3xl pointer-events-none"></div>

          <div className="text-center mb-8">
            <span className="text-3xl block mb-2">🔒</span>
            <h2 className="text-2xl font-bold text-white">Login Admin</h2>
            <p className="text-xs text-slate-400 mt-1">Masukkan email dan password admin Anda</p>
          </div>

          {error && (
            <div className="bg-rose-950/50 border border-rose-800/80 text-rose-300 text-xs rounded-xl p-4 mb-6 flex items-start space-x-2">
              <span className="text-base leading-none">⚠️</span>
              <span className="flex-1 font-medium">{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@laporpak.com"
                className="w-full bg-slate-900 border border-slate-800 hover:border-slate-700 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-slate-900 border border-slate-800 hover:border-slate-700 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-600 outline-none transition"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-700 hover:bg-blue-600 disabled:bg-blue-800 disabled:opacity-55 text-white text-sm font-bold py-3.5 px-4 rounded-xl transition flex items-center justify-center space-x-2 shadow-lg shadow-blue-900/20"
            >
              {loading ? (
                <>
                  <span className="inline-block animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full"></span>
                  <span>Memverifikasi...</span>
                </>
              ) : (
                <span>Masuk Ke Dashboard</span>
              )}
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-slate-900 text-center">
            <Link
              href="/"
              className="inline-flex items-center space-x-1.5 text-xs text-slate-400 hover:text-white transition font-medium"
            >
              <span>←</span>
              <span>Kembali ke Beranda</span>
            </Link>
          </div>
        </div>
      </main>

      {/* FOOTER */}
      <footer className="bg-slate-950 text-slate-600 text-xs py-6 border-t border-slate-900 text-center">
        <p>© {new Date().getFullYear()} LAPOR PAK!. Hak Cipta Dilindungi.</p>
      </footer>
    </div>
  );
}
