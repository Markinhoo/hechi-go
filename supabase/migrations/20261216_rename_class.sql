begin;

create or replace function hechi.renombrar_clase(p_clase uuid, p_nombre text)
returns jsonb language plpgsql security definer set search_path=hechi,public,pg_catalog as $$
declare v_nombre text; v_clase hechi.clases%rowtype;
begin
  v_nombre := trim(p_nombre);
  if v_nombre is null or char_length(v_nombre) not between 2 and 80 then
    raise exception 'El nombre debe tener entre 2 y 80 caracteres';
  end if;
  update hechi.clases
     set nombre=v_nombre, updated_at=now()
   where id=p_clase and created_by=auth.uid()
   returning * into v_clase;
  if not found then raise exception 'Clase no encontrada o sin permiso'; end if;
  return jsonb_build_object('id',v_clase.id,'nombre',v_clase.nombre);
end;$$;

revoke all on function hechi.renombrar_clase(uuid,text) from public,anon;
grant execute on function hechi.renombrar_clase(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
