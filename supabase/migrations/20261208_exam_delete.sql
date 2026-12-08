begin;

-- Only the teacher who owns the active class may remove an exam. Deleting it
-- also removes its attempts through the existing foreign key cascade.
create or replace function hechi.examen_eliminar(p_token text,p_examen uuid)
returns jsonb language plpgsql security definer set search_path=hechi,public,pg_catalog as $$
declare c hechi.clases%rowtype;
begin
 select * into c from hechi.clases where token=upper(trim(p_token)) and estado='activa' for update;
 if not found or auth.uid() is distinct from c.created_by then
  raise exception 'Solo el maestro puede eliminar exámenes';
 end if;
 delete from hechi.examenes where id=p_examen and clase_id=c.id and periodo=c.asistencia_periodo;
 if not found then raise exception 'Examen no encontrado en el parcial actual'; end if;
 return hechi.examen_maestro(p_token);
end;$$;

revoke all on function hechi.examen_eliminar(text,uuid) from public,anon;
grant execute on function hechi.examen_eliminar(text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
