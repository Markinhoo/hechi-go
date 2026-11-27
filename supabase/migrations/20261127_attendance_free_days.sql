-- A scheduled weekday with no marks becomes a free day after midnight in Mexico City.
-- Any mark for that date means the teacher did take attendance, so it is left alone.
create or replace function hechi.asistencia_estado(p_token text, p_alumno_id uuid default null, p_password text default null)
returns jsonb language plpgsql security definer set search_path = hechi, public, pg_catalog as $$
declare c hechi.clases%rowtype; maestro boolean;
begin
  select * into c from hechi.clases where token=upper(trim(p_token)) and estado='activa';
  if not found then raise exception 'Clase no encontrada'; end if;
  maestro := coalesce(p_alumno_id is null and auth.uid() is not null and c.created_by=auth.uid(),false);
  if not maestro and not exists(select 1 from hechi.alumnos a where a.id=p_alumno_id and a.clase_id=c.id and a.password=p_password)
  then raise exception 'Credenciales de alumno incorrectas'; end if;

  insert into hechi.asistencia_registros(clase_id, periodo, fecha, alumno_id, estado, nota)
  select d.clase_id, d.periodo, d.fecha, a.id, 'presente', 'Día libre: no se pasó lista'
  from hechi.asistencia_dias d
  join hechi.alumnos a on a.clase_id = d.clase_id
  where d.clase_id = c.id
    and d.periodo = c.asistencia_periodo
    and d.fecha < timezone('America/Mexico_City', now())::date
    and extract(isodow from d.fecha) between 1 and 5
    and not exists (
      select 1 from hechi.asistencia_registros r
      where r.clase_id = d.clase_id and r.periodo = d.periodo and r.fecha = d.fecha
    )
  on conflict (clase_id, periodo, fecha, alumno_id) do nothing;

  return jsonb_build_object(
    'periodo',c.asistencia_periodo,
    'fechas',coalesce((select jsonb_agg(d.fecha order by d.fecha) from hechi.asistencia_dias d
      where d.clase_id=c.id and d.periodo=c.asistencia_periodo),'[]'::jsonb),
    'registros',coalesce((select jsonb_agg(jsonb_build_object(
      'alumnoId',r.alumno_id,'fecha',r.fecha,'estado',r.estado,'nota',r.nota,'updatedAt',r.updated_at)
      order by r.fecha,r.alumno_id) from hechi.asistencia_registros r
      where r.clase_id=c.id and r.periodo=c.asistencia_periodo and (maestro or r.alumno_id=p_alumno_id)),'[]'::jsonb),
    'alumnos',case when maestro then coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'nombreReal',a.nombre_real,'usuario',a.nombre) order by a.nombre_real,a.id)
      from hechi.alumnos a where a.clase_id=c.id),'[]'::jsonb) else '[]'::jsonb end
  );
end; $$;
