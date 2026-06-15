-- ==========================================
-- DATABASE SCHEMA FOR MBG SPPG MANAGEMENT
-- Concept: 1-Click Automation for SPPG Head
-- Platform: Supabase (PostgreSQL)
-- ==========================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. TABEL: personel
-- Menyimpan data seluruh personel Satuan Pengamanan (SPPG)
CREATE TABLE IF NOT EXISTS personel (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nama VARCHAR(255) NOT NULL,
    jabatan VARCHAR(100) NOT NULL,
    nomor_whatsapp VARCHAR(20) NOT NULL,
    status VARCHAR(10) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'nonaktif')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. TABEL: laporan_harian
-- Menyimpan laporan harian patroli dari setiap personel
CREATE TABLE IF NOT EXISTS laporan_harian (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
    personel_id UUID NOT NULL REFERENCES personel(id) ON DELETE CASCADE,
    shift VARCHAR(50) NOT NULL, -- Contoh: 'Shift 1 (Pagi)', 'Shift 2 (Siang)', 'Shift 3 (Malam)'
    area_patroli VARCHAR(100) NOT NULL,
    status_keamanan VARCHAR(10) NOT NULL DEFAULT 'Aman' CHECK (status_keamanan IN ('Aman', 'Anomali')),
    catatan TEXT,
    link_foto TEXT, -- Menyimpan URL foto bukti yang diunggah ke Supabase Storage
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. TABEL: ringkasan_final
-- Menyimpan rekapitulasi harian final yang siap dikirim/diekspor oleh Kepala SPPG
CREATE TABLE IF NOT EXISTS ringkasan_final (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tanggal DATE UNIQUE NOT NULL DEFAULT CURRENT_DATE,
    total_hadir INTEGER NOT NULL DEFAULT 0,
    total_anomali INTEGER NOT NULL DEFAULT 0,
    ringkasan_teks TEXT,
    status_terkirim BOOLEAN NOT NULL DEFAULT false,
    link_pdf_laporan TEXT, -- Menyimpan URL dokumen PDF laporan harian
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ==========================================
-- INDEXING UNTUK OPTIMALISASI PENCARIAN
-- ==========================================

-- Index pencarian tanggal pada laporan harian karena sering difilter per hari
CREATE INDEX IF NOT EXISTS idx_laporan_harian_tanggal ON laporan_harian(tanggal);

-- Index foreign key untuk mempercepat join tabel personel dan laporan harian
CREATE INDEX IF NOT EXISTS idx_laporan_harian_personel_id ON laporan_harian(personel_id);

-- Index pencarian tanggal ringkasan final
CREATE INDEX IF NOT EXISTS idx_ringkasan_final_tanggal ON ringkasan_final(tanggal);


-- ==========================================
-- FUNGSI SQL (RPC): generate_daily_summary
-- ==========================================
-- Fungsi ini menghitung rekapitulasi harian untuk target_date tertentu,
-- menggabungkan semua catatan, dan melakukan upsert ke ringkasan_final.
-- Mengembalikan baris ringkasan_final yang berhasil dibuat atau diperbarui.

CREATE OR REPLACE FUNCTION generate_daily_summary(target_date DATE)
RETURNS ringkasan_final AS $$
DECLARE
    v_total_hadir INTEGER;
    v_total_anomali INTEGER;
    v_ringkasan_teks TEXT;
    v_result ringkasan_final;
BEGIN
    -- 1. Hitung total personel unik yang hadir/melapor pada tanggal tersebut
    SELECT COUNT(DISTINCT personel_id) INTO v_total_hadir
    FROM laporan_harian
    WHERE tanggal = target_date;

    -- 2. Hitung jumlah laporan dengan status keamanan 'Anomali'
    SELECT COUNT(*) INTO v_total_anomali
    FROM laporan_harian
    WHERE tanggal = target_date AND status_keamanan = 'Anomali';

    -- 3. Gabungkan seluruh catatan laporan harian menjadi satu teks terstruktur
    SELECT COALESCE(
        string_agg(
            '📌 [' || lh.area_patroli || ' - ' || lh.shift || '] ' || p.nama || E'\n' ||
            '   Status: ' || lh.status_keamanan || E'\n' ||
            '   Catatan: ' || COALESCE(lh.catatan, 'Tidak ada catatan khusus') || E'\n',
            E'\n'
        ),
        'Tidak ada aktivitas laporan harian untuk tanggal ini.'
    ) INTO v_ringkasan_teks
    FROM laporan_harian lh
    JOIN personel p ON lh.personel_id = p.id
    WHERE lh.tanggal = target_date;

    -- 4. Lakukan UPSERT (Insert atau Update jika konflik pada kolom tanggal) ke ringkasan_final
    INSERT INTO ringkasan_final (tanggal, total_hadir, total_anomali, ringkasan_teks, status_terkirim)
    VALUES (target_date, v_total_hadir, v_total_anomali, v_ringkasan_teks, false)
    ON CONFLICT (tanggal) 
    DO UPDATE SET
        total_hadir = EXCLUDED.total_hadir,
        total_anomali = EXCLUDED.total_anomali,
        ringkasan_teks = EXCLUDED.ringkasan_teks,
        -- Status terkirim di-reset ke false jika rekapitulasi diperbarui agar bisa dikirim ulang
        status_terkirim = false 
    RETURNING * INTO v_result;

    -- Mengembalikan baris ringkasan_final yang baru dibuat/diperbarui
    RETURN v_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ==========================================
-- ROW LEVEL SECURITY (RLS) DI SUPABASE (OPSIONAL)
-- ==========================================
-- Secara default, Anda bisa mengaktifkan RLS demi keamanan data:
-- ALTER TABLE personel ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE laporan_harian ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE ringkasan_final ENABLE ROW LEVEL SECURITY;
