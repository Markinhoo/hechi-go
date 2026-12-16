begin;

create table if not exists hechi.asistencia_pausas (
 id uuid primary key default gen_random_uuid(),
 clase_id uuid not null references hechi.clases(id) on delete cascade,
 periodo integer not null,
 desde date not null,
 hasta date,
 check (hasta is null or hasta >= desde)
);
create unique index if not exists asistencia_pausa_abierta on hechi.asistencia_pausas(clase_id,periodo) where hasta is null;
alter table hechi.asistencia_pausas enable row level security;
revoke all on hechi.asistencia_pausas from anon,authenticated;

create or replace function hechi.asistencia_estado(p_token text,p_alumno_id uuid default null,p_password text default null)
returns jsonb language plpgsql security definer set search_path=hechi,public,pg_catalog as $$
declare c hechi.clases%rowtype; maestro boolean;
begin
 select * into c from hechi.clases where token=upper(trim(p_token)) and estado='activa';
 if not found then raise exception 'Clase no encontrada'; end if;
 maestro := coalesce(p_alumno_id is null and auth.uid() is not null and c.created_by=auth.uid(),false);
 if not maestro and not exists(select 1 from hechi.alumnos a where a.id=p_alumno_id and a.clase_id=c.id and a.password=p_password)
 then raise exception 'Credenciales de alumno incorrectas'; end if;

 insert into hechi.asistencia_registros(clase_id,periodo,fecha,alumno_id,estado,nota)
 select d.clase_id,d.periodo,d.fecha,a.id,'presente','Día libre: no se pasó lista'
 from hechi.asistencia_dias d join hechi.alumnos a on a.clase_id=d.clase_id
 where d.clase_id=c.id and d.periodo=c.asistencia_periodo
   and d.fecha < timezone('America/Mexico_City',now())::date
   and extract(isodow from d.fecha) between 1 and 5
   and not exists(select 1 from hechi.asistencia_pausas p where p.clase_id=d.clase_id and p.periodo=d.periodo and d.fecha>=p.desde and (p.hasta is null or d.fecha<p.hasta))
   and not exists(select 1 from hechi.asistencia_registros r where r.clase_id=d.clase_id and r.periodo=d.periodo and r.fecha=d.fecha)
 on conflict (clase_id,periodo,fecha,alumno_id) do nothing;

 return jsonb_build_object(
  'periodo',c.asistencia_periodo,
  'pausado',exists(select 1 from hechi.asistencia_pausas p where p.clase_id=c.id and p.periodo=c.asistencia_periodo and p.hasta is null),
  'pausas',coalesce((select jsonb_agg(jsonb_build_object('desde',p.desde,'hasta',p.hasta) order by p.desde) from hechi.asistencia_pausas p where p.clase_id=c.id and p.periodo=c.asistencia_periodo),'[]'::jsonb),
  'fechas',coalesce((select jsonb_agg(d.fecha order by d.fecha) from hechi.asistencia_dias d
    where d.clase_id=c.id and d.periodo=c.asistencia_periodo
      and not exists(select 1 from hechi.asistencia_pausas p where p.clase_id=d.clase_id and p.periodo=d.periodo and d.fecha>=p.desde and (p.hasta is null or d.fecha<p.hasta))),'[]'::jsonb),
  'registros',coalesce((select jsonb_agg(jsonb_build_object('alumnoId',r.alumno_id,'fecha',r.fecha,'estado',r.estado,'nota',r.nota,'updatedAt',r.updated_at) order by r.fecha,r.alumno_id)
    from hechi.asistencia_registros r where r.clase_id=c.id and r.periodo=c.asistencia_periodo and (maestro or r.alumno_id=p_alumno_id)
      and not exists(select 1 from hechi.asistencia_pausas p where p.clase_id=r.clase_id and p.periodo=r.periodo and r.fecha>=p.desde and (p.hasta is null or r.fecha<p.hasta))),'[]'::jsonb),
  'alumnos',case when maestro then coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'nombreReal',a.nombre_real,'usuario',a.nombre) order by a.nombre_real,a.id)
    from hechi.alumnos a where a.clase_id=c.id),'[]'::jsonb) else '[]'::jsonb end
 );
end;$$;

create or replace function hechi.asistencia_pasar_lista(p_token text,p_presentes uuid[])
returns jsonb language plpgsql security definer set search_path=hechi,public,pg_catalog as $$
declare c hechi.clases%rowtype; dia date:=timezone('America/Mexico_City',now())::date;
begin
 select * into c from hechi.clases where token=upper(trim(p_token)) and estado='activa' and created_by=auth.uid() for update;
 if not found then raise exception 'Solo el maestro puede pasar lista'; end if;
 if exists(select 1 from hechi.asistencia_pausas where clase_id=c.id and periodo=c.asistencia_periodo and hasta is null)
 then raise exception 'Reanuda el parcial antes de pasar lista'; end if;
 if p_presentes is null or array_position(p_presentes,null) is not null or
   exists(select 1 from unnest(p_presentes) as selected(student_id) where not exists(
     select 1 from hechi.alumnos a where a.id=selected.student_id and a.clase_id=c.id))
 then raise exception 'La lista contiene un alumno inválido'; end if;
 insert into hechi.asistencia_dias(clase_id,periodo,fecha) values(c.id,c.asistencia_periodo,dia) on conflict do nothing;
 insert into hechi.asistencia_registros(clase_id,periodo,fecha,alumno_id,estado)
 select c.id,c.asistencia_periodo,dia,a.id,case when a.id=any(p_presentes) then 'presente' else 'falta' end
 from hechi.alumnos a where a.clase_id=c.id
 on conflict (clase_id,periodo,fecha,alumno_id) do update set
  estado=excluded.estado,nota=null,updated_at=now()
  where hechi.asistencia_registros.estado is distinct from 'justificada' or excluded.estado='presente';
 return hechi.asistencia_estado(p_token);
end;$$;

create or replace function hechi.asistencia_controlar_parcial(p_token text,p_activo boolean)
returns jsonb language plpgsql security definer set search_path=hechi,public,pg_catalog as $$
declare c hechi.clases%rowtype; dia date:=timezone('America/Mexico_City',now())::date; abierta uuid;
begin
 select * into c from hechi.clases where token=upper(trim(p_token)) and estado='activa' and created_by=auth.uid() for update;
 if not found then raise exception 'Solo el maestro puede pausar el parcial'; end if;
 select id into abierta from hechi.asistencia_pausas where clase_id=c.id and periodo=c.asistencia_periodo and hasta is null for update;
 if p_activo is true and abierta is not null then
  update hechi.asistencia_pausas set hasta=dia where id=abierta;
 elsif p_activo is false and abierta is null then
  insert into hechi.asistencia_pausas(clase_id,periodo,desde) values(c.id,c.asistencia_periodo,dia);
 elsif p_activo is null then raise exception 'Indica si el parcial está activo'; end if;
 return hechi.asistencia_estado(p_token);
end;$$;

revoke all on function hechi.asistencia_controlar_parcial(text,boolean) from public,anon;
grant execute on function hechi.asistencia_controlar_parcial(text,boolean) to authenticated;
notify pgrst,'reload schema';
commit;
