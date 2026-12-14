-- Apply after 20261213_mentoring.sql. Email is visitor tracking, not proof of identity.
-- Enable anonymous sign-ins in Supabase Auth separately; no email template is needed.
begin;

create table if not exists public.mentoring_visitors (
  user_id uuid primary key references auth.users(id),
  email text not null check(email=lower(trim(email)) and length(email)<=254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  created_at timestamptz not null default now()
);
create table if not exists public.mentoring_admin_accounts (
  user_id uuid primary key references auth.users(id), created_at timestamptz not null default now()
);
alter table public.mentoring_visitors enable row level security;
alter table public.mentoring_admin_accounts enable row level security;
revoke all on public.mentoring_visitors,public.mentoring_admin_accounts from public,anon,authenticated;

create or replace function public.mentoring_visitor_register(p_email text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); mail text:=lower(trim(p_email)); known text; guest boolean; confirmed timestamptz; begin
  if u is null then raise exception 'Sesi pengunjung belum tersedia.' using errcode='42501'; end if;
  select is_anonymous,email_confirmed_at,email into guest,confirmed,known from auth.users where id=u;
  if not found or (not coalesce(guest,false) and confirmed is null) then
    raise exception 'Sesi pengunjung tidak valid.' using errcode='42501';
  end if;
  if mail is null or length(mail)>254 or mail !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Format email tidak valid.'; end if;
  if not coalesce(guest,false) then
    if mail<>lower(trim(known)) then raise exception 'Email berbeda dari sesi yang sedang aktif.' using errcode='42501'; end if;
  else
    insert into public.mentoring_visitors(user_id,email) values(u,mail) on conflict(user_id) do nothing;
    select email into known from public.mentoring_visitors where user_id=u;
    if known<>mail then raise exception 'Email berbeda dari sesi pengunjung. Gunakan Ganti email.' using errcode='42501'; end if;
  end if;
  return jsonb_build_object('userId',u,'email',mail);
end $$;

create or replace function public.mentoring_actor() returns uuid language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); begin
  if u is null or not exists(select 1 from auth.users a where a.id=u and (
    (not coalesce(a.is_anonymous,false) and a.email_confirmed_at is not null)
    or (a.is_anonymous is true and exists(select 1 from public.mentoring_visitors v where v.user_id=u))
  )) then raise exception 'Lengkapi email pengunjung untuk melanjutkan.' using errcode='42501'; end if;
  return u;
end $$;

create or replace function public.mentoring_is_admin() returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.mentoring_admin_accounts a where a.user_id=auth.uid())
  or exists(select 1 from auth.users u join public.mentoring_admins a on a.email=lower(trim(u.email))
    where u.id=auth.uid() and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null);
$$;

create or replace function public.mentoring_email() returns text language sql stable security definer set search_path='' as $$
select case when a.is_anonymous is true then v.email else lower(trim(a.email)) end
from auth.users a left join public.mentoring_visitors v on v.user_id=a.id where a.id=auth.uid();
$$;

-- Guest sessions never claim an existing person's profile merely by typing its email.
create or replace function public.mentoring_claim_profile() returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=public.mentoring_actor(); mail text; n integer; begin
  if exists(select 1 from auth.users where id=u and is_anonymous is true) then return; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,0));
  if exists(select 1 from public.talent_pool where user_id=u) then return; end if;
  select lower(trim(email)) into mail from auth.users where id=u;
  select count(*) into n from public.talent_pool where lower(trim(email))=mail;
  if n>1 then raise exception 'Ada lebih dari satu profil dengan email ini. Hubungi pengelola untuk penyatuan data.'; end if;
  if exists(select 1 from public.talent_pool where lower(trim(email))=mail and user_id is not null and user_id<>u) then
    raise exception 'Profil ini sudah terhubung ke akun lain. Hubungi pengelola.'; end if;
  update public.talent_pool set user_id=u where lower(trim(email))=mail and user_id is null;
end $$;

-- Keep the previously tested workflow, changing only how a profile's contact email is read.
do $$ declare definition text; old_sql text:='select lower(trim(email)) into mail from auth.users where id=u;';
  new_sql text:='mail:=public.mentoring_email();'; begin
  definition:=pg_get_functiondef('public.mentoring_action(text,uuid,jsonb)'::regprocedure);
  if position(old_sql in definition)>0 then execute replace(definition,old_sql,new_sql);
  elsif position(new_sql in definition)=0 then raise exception 'Versi mentoring_action tidak dikenali; migrasi dibatalkan.'; end if;
end $$;

create or replace function public.mentoring_can_read_file(file_name text) returns boolean language sql stable security definer set search_path='' as $$
select auth.uid() is not null and exists(select 1 from auth.users a where a.id=auth.uid() and (
  (not coalesce(a.is_anonymous,false) and a.email_confirmed_at is not null)
  or (a.is_anonymous is true and exists(select 1 from public.mentoring_visitors v where v.user_id=a.id))
)) and (
  split_part(file_name,'/',1)=auth.uid()::text or public.mentoring_is_admin() or exists(
    select 1 from public.mentoring_submissions s join public.mentoring_milestones m on m.id=s.milestone_id
    join public.mentoring_projects pr on pr.id=m.project_id join public.mentoring_enrollments e on e.id=pr.enrollment_id
    join public.mentoring_programs p on p.id=e.program_id where s.file_path=file_name and p.mentor_id=auth.uid()
  )
);
$$;

revoke all on function public.mentoring_visitor_register(text),public.mentoring_email() from public,anon,authenticated;
grant execute on function public.mentoring_visitor_register(text) to authenticated;
drop policy if exists mentoring_storage_guard_insert on storage.objects;
create policy mentoring_storage_guard_insert on storage.objects as restrictive for insert to authenticated
with check(bucket_id not in ('mentoring-files','talent-media') or (
  (storage.foldername(name))[1]=auth.uid()::text and (select public.mentoring_actor()) is not null
));
drop policy if exists mentoring_storage_guard_anon_insert on storage.objects;
create policy mentoring_storage_guard_anon_insert on storage.objects as restrictive for insert to anon
with check(bucket_id not in ('mentoring-files','talent-media'));
notify pgrst,'reload schema';
commit;
