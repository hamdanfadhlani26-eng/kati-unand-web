-- Apply after 20261217_mentor_auto_publication.sql. Administrator grants are unchanged.
begin;
do $$ declare signature text; definition text; old_sql text := 'public.mentoring_url(public.mentoring_text(p_data,''evidence_url'',2000))'; begin
  foreach signature in array array['public.mentoring_action(text,uuid,jsonb)','public.mentoring_match_action(text,uuid,jsonb)'] loop
    definition:=pg_get_functiondef(signature::regprocedure);
    if position(old_sql in definition)>0 then execute replace(definition,old_sql,'public.mentoring_url(p_data->>''evidence_url'')');
    elsif position('public.mentoring_url(p_data->>''evidence_url'')' in definition)=0 then raise exception 'Versi pendaftaran mentor tidak dikenali: %',signature; end if;
  end loop;
end $$;

create or replace function public.mentoring_register_professional(p_data jsonb,p_target uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=public.mentoring_actor(); target uuid:=coalesce(p_target,u); profile public.talent_pool%rowtype;
  fullname text; job text; company text; bio text; ref_url text; fields text[]; expertise text; jobs jsonb; result jsonb;
begin
  if p_data is null or jsonb_typeof(p_data)<>'object' or length(p_data::text)>30000 then raise exception 'Data pendaftaran tidak valid.'; end if;
  if p_target is not null and not public.mentoring_is_admin() then raise exception 'Hanya pengelola dapat mendaftarkan mentor lain.' using errcode='42501'; end if;
  if coalesce((p_data->>'consent')::boolean,false) is not true then raise exception 'Setujui pendaftaran dan penayangan profil profesional setelah persetujuan.'; end if;
  fullname:=public.mentoring_text(p_data,'nama',150);
  job:=public.mentoring_text(p_data,'jabatan',200); company:=public.mentoring_text(p_data,'perusahaan',200);
  fields:=public.mentoring_specialties(p_data); expertise:=left(array_to_string(fields,', '),300);
  bio:=trim(coalesce(p_data->>'experience',''));
  if length(bio)>1000 then raise exception 'Ringkasan pengalaman maksimal 1.000 karakter.'; end if;
  if bio='' then bio:=job||' di '||company; end if;
  ref_url:=public.mentoring_url(p_data->>'linkedin_url');
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target::text,0));
  if target=u then perform public.mentoring_claim_profile(); end if;
  select * into profile from public.talent_pool where user_id=target for update;
  if not found then
    if target<>u then raise exception 'Pilih calon mentor yang sudah memiliki akun dan profil.'; end if;
    insert into public.talent_pool(user_id,nama,email,no_hp,consent) values(target,fullname,public.mentoring_email(),'',false) returning * into profile;
  end if;
  jobs:=jsonb_build_array(jsonb_build_object('role',job,'tempat',company));
  if jsonb_typeof(profile.experience)='array' then
    jobs:=jobs||coalesce((select jsonb_agg(item order by ordinal) from (
      select item,ordinal from jsonb_array_elements(profile.experience) with ordinality as e(item,ordinal)
      where item->>'role' is distinct from job or item->>'tempat' is distinct from company order by ordinal limit 3
    ) previous_jobs),'[]'::jsonb);
  end if;
  -- Preserve private contacts, files, portfolio, interests and existing directory consent.
  update public.talent_pool set nama=fullname,experience=jobs,career_stage='Profesional',
    email=case when target=u then public.mentoring_email() else email end,
    linkedin_url=case when p_data ? 'linkedin_url' then ref_url else linkedin_url end,updated_at=now() where user_id=target;
  result:=public.mentoring_match_action(case when p_target is null then 'mentor_apply' else 'mentor_register' end,target,
    jsonb_build_object('expertise',expertise,'experience',bio,'evidence_url',ref_url,'specialties',to_jsonb(fields),'consent',true,
      'capacity',coalesce((p_data->>'capacity')::integer,3),'availability',coalesce(nullif(trim(p_data->>'availability'),''),'Disepakati bersama mentee')));
  return result;
end $$;
revoke all on function public.mentoring_register_professional(jsonb,uuid) from public,anon,authenticated;
grant execute on function public.mentoring_register_professional(jsonb,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
