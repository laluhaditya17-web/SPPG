import Link from 'next/link';

export default function Home() {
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

      {/* PORTAL CARDS */}
      <main className="flex-grow flex items-center justify-center py-12 px-4">
        <div className="max-w-3xl w-full grid md:grid-cols-2 gap-8">
          
          {/* Card 1: Halaman Pelaporan */}
          <div className="bg-slate-950 border border-slate-800 hover:border-blue-500 rounded-2xl p-8 flex flex-col justify-between transition group shadow-xl">
            <div>
              <span className="text-4xl block mb-4 group-hover:scale-110 transition duration-300">📝</span>
              <h2 className="text-xl font-bold text-white mb-2">Form Pelaporan</h2>
              <p className="text-sm text-slate-400 leading-relaxed mb-6">
                Laporkan kendala, kerusakan infrastruktur, atau masalah teknis dari lapangan secara cepat dilengkapi foto bukti dan lokasi GPS.
              </p>
            </div>
            <Link
              href="/lapor"
              className="block text-center bg-blue-700 hover:bg-blue-600 text-white text-sm font-bold py-3 px-4 rounded-xl transition"
            >
              Buat Laporan Baru
            </Link>
          </div>

          {/* Card 2: Halaman Admin */}
          <div className="bg-slate-950 border border-slate-800 hover:border-emerald-500 rounded-2xl p-8 flex flex-col justify-between transition group shadow-xl">
            <div>
              <span className="text-4xl block mb-4 group-hover:scale-110 transition duration-300">🖥️</span>
              <h2 className="text-xl font-bold text-white mb-2">Dashboard Control</h2>
              <p className="text-sm text-slate-400 leading-relaxed mb-6">
                Pantau seluruh pengaduan yang masuk secara real-time. Ubah status penanganan dari pending, diproses, hingga selesai.
              </p>
            </div>
            <Link
              href="/admin"
              className="block text-center bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-bold py-3 px-4 rounded-xl transition"
            >
              Masuk Dashboard Admin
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
