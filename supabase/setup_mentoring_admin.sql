-- Jalankan setelah migrasi. Tidak membuat akun atau melewati konfirmasi email.
-- Ganti nilai berikut dengan email pengelola yang memang diberi kewenangan.
do $$
declare admin_email text := 'GANTI_DENGAN_EMAIL_PENGELOLA';
begin
  admin_email := lower(trim(admin_email));
  if admin_email = 'ganti_dengan_email_pengelola' or admin_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Ganti placeholder dengan email pengelola yang benar sebelum menjalankan skrip.';
  end if;
  insert into public.mentoring_admins(email) values(admin_email) on conflict(email) do nothing;
end $$;
