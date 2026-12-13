# Talent Pool: pengembangan dan mentoring

Integrasi tahap pertama, 13 Desember 2026, dari arsip `Talent-Alumni-KATUA-Mentoring-Cohort-2026-12-12.zip`.

## Akses

- `/talent-pool`: direktori, pendaftaran, dan edit profil tetap memakai alur Supabase yang sudah ada.
- `/talent-pool/mentoring`: modul pengembangan, portofolio, mentor, program, cohort, proyek, dan contoh apresiasi. Halaman memakai email gate Talent Pool yang sama.
- Navigasi dua bagian memakai `components/TalentPoolNavigation.js`.

## Implementasi

Modul HTML/JavaScript asli disimpan dalam `public/talent-mentoring/` dan dimuat pada iframe lokal agar CSS, hash navigation, dan event handler tidak berbenturan dengan React Alumnova. Urutan script: `app.js`, `mentoring.js`, `programs.js`, `cohorts.js`. Branding dan tautan kembali disesuaikan dengan Alumnova; tema tambahan berada di `alumnova.css`.

Penyimpanan demo menggunakan key `alumnova-talent-mentoring-demo-v1`, terpisah dari demo KATUA. Tidak mengimpor profil atau mengirimkan dokumen ke Supabase. Akun mentor, mentee, dan pengelola adalah simulasi satu browser. Aset statis dapat dibuka langsung; email gate adalah alur antarmuka, bukan otorisasi server. Jangan menaruh data privat atau kredensial di modul ini.

Tidak ada migrasi database, paket baru, notifikasi, streaming webinar, atau penerbitan sertifikat resmi. Ekspor dan reset hanya memengaruhi data demo mentoring. Arsip sumber tetap utuh di Downloads.

## Pengembangan berikutnya

Hubungkan profil dengan ID alumni/talent yang tetap; gunakan autentikasi serta otorisasi server per peran; pindahkan program, pendaftaran, komitmen, milestone, bukti dan umpan balik ke database dengan RLS; simpan dokumen privat; terapkan kuota dan tenggat di server. Semua label simulasi baru dapat dilepas setelah proses tersebut berfungsi.

## Validasi integrasi

- Build produksi `npm run build` berhasil, termasuk route `/talent-pool/mentoring`.
- ESLint lulus untuk komponen navigasi dan halaman mentoring baru; sintaks empat script modul lulus `node --check`.
- Uji browser Chrome pada 1440 px dan 390 px: direktori/pendaftaran tetap ada, navigasi ke mentoring, tujuh bagian modul, menu mobile, dan tidak ada overflow horizontal.
- Uji cohort: pendaftaran, blokir kurasi sebelum penutupan, kurasi, komitmen, pembuatan proyek/jadwal, revisi dan penerimaan empat milestone, bukti terpisah, serta contoh apresiasi.
- Persistensi setelah reload berhasil; tidak ada exception JavaScript pada alur yang diuji.
- Panggilan Supabase di pengujian browser diganti respons kosong untuk menghindari perubahan atau pengambilan data alumni nyata. Integrasi database mentoring belum termasuk tahap ini.
