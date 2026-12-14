# Akses email dan tracking Alumnova

Perubahan 14 Desember 2026 mengikuti alur yang diminta pemilik: masukkan email, catat di `email_gate_log`, lalu buka fitur. Tidak ada password, OTP, magic link, atau email keluar.

## Alur pengunjung

- Form bersama menyimpan email dan halaman ke tracking. Jika penyimpanan gagal, form menampilkan kesalahan dan tetap terbuka.
- Email lama di browser (`kati_gate_email` dan `kati_gate_ts`, hingga 30 hari) tetap diterima. Tidak wajib mengisi Google Form ulang.
- Direktori Talent Pool dan halaman akses lainnya langsung terbuka setelah tracking berhasil.
- Saat pertama membuka mentoring atau editor profil, aplikasi membuat sesi anonim Supabase secara otomatis dan mencatat email kontak di `mentoring_visitors`. Tidak mengirim email dan tidak meminta tindakan login tambahan.
- Profil, rencana, pendaftaran, bukti, dan unggahan pribadi dimiliki ID sesi, bukan alamat email yang diketik. Sesi yang sama tetap digunakan setelah berpindah halaman atau reload.
- Keluar, menghapus data browser, atau memakai perangkat lain tidak mengembalikan akses pribadi hanya dengan email. Pemilik proyek dapat membantu memulihkan atau memindahkan kepemilikan setelah memeriksa identitas. Profil lama milik orang lain tidak diambil alih otomatis.

## Aktivasi penyimpanan mentoring

1. Jalankan `supabase/migrations/20261214_visitor_mentoring.sql` di SQL Editor setelah migrasi mentoring sebelumnya. Skrip transaksional, dapat dijalankan ulang, dan mempertahankan data.
2. Di Supabase **Authentication → Sign In / Providers**, aktifkan **Allow anonymous sign-ins** dan simpan.

Tidak perlu mengatur template email, SMTP, konfirmasi email, atau URL redirect untuk alur ini. Jika sesi anonim belum diaktifkan, direktori tetap dapat dibuka dan email tetap tercatat; mentoring menampilkan status bahwa penyimpanannya belum diaktifkan.

## Pengelola

Email tracking tidak memberi hak admin. Akun admin terverifikasi lama tetap dikenali. Untuk menunjuk sesi pengunjung tertentu sebagai pengelola, pemilik database memasukkan ID sesi yang tepat ke `mentoring_admin_accounts(user_id)` melalui SQL Editor. Jangan memilih ID hanya berdasarkan email yang diisi, sebab email tersebut belum dibuktikan kepemilikannya.

Aturan lama untuk mentor, peserta, komitmen dua pihak, akses lampiran, dan keputusan pengelola tetap berlaku. Registrasi pengunjung tidak dapat mengubah email sesi yang sudah didaftarkan atau menaikkan perannya sendiri.

## Pengujian

- `npm run build`: build produksi.
- `npm run test:visitors`: aturan dasar mentoring ditambah isolasi data pengunjung, email yang sama pada sesi berbeda, penolakan admin palsu, izin lampiran, serta migrasi ulang.
- `npm run test:auth`: browser Chrome dengan respons Auth sintetis dan PostgreSQL terisolasi. Menguji tracking, tidak ada pengiriman email, perpindahan direktori/mentoring, profil, rencana, reload, keluar, registrasi lama, kegagalan tracking, dan provider belum aktif. Tidak menulis database produksi atau mengirim email nyata.

Referensi sesi anonim Supabase: https://supabase.com/docs/guides/auth/auth-anonymous
