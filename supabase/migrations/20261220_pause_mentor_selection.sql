-- Apply after 20261219_professional_mentor_registration.sql.
-- Pause only NEW direct mentor requests. Existing requests and sessions remain usable.
begin;
create or replace function public.mentoring_selection_open() returns boolean
language sql stable set search_path='' as $$ select false $$;
revoke all on function public.mentoring_selection_open() from public;
grant execute on function public.mentoring_selection_open() to anon,authenticated;

do $$
declare signature text; definition text;
  anchor text := '  if p_data is null or jsonb_typeof(p_data)';
  guard_sql text := E'  -- direct-mentor-selection-gate\n  if p_action in (''expert_request'',''mentor_request'') and not public.mentoring_selection_open() then\n    raise exception ''Pemilihan mentor oleh mentee belum dibuka untuk saat ini.'' using errcode=''42501'';\n  end if;\n';
begin
  foreach signature in array array['public.mentoring_expert_action(text,uuid,jsonb)','public.mentoring_match_action(text,uuid,jsonb)'] loop
    definition:=pg_get_functiondef(signature::regprocedure);
    if position('-- direct-mentor-selection-gate' in definition)=0 then
      if position(anchor in definition)=0 then raise exception 'Versi fungsi mentoring tidak dikenali: %',signature; end if;
      execute replace(definition,anchor,guard_sql||anchor);
    end if;
  end loop;
end $$;
notify pgrst,'reload schema';
commit;

-- To reopen later, change mentoring_selection_open() to SELECT true and
-- MENTOR_SELECTION_OPEN in lib/mentoringAvailability.mjs to true, then redeploy.
