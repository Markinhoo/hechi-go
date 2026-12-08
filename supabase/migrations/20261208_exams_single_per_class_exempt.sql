begin;

-- Publishing an exam replaces every previous exam in that class, including its
-- attempts. Drafts stay available until the teacher publishes the replacement.
create or replace function hechi.examen_reemplazar_al_publicar()
returns trigger language plpgsql security definer set search_path=hechi,public,pg_catalog as $$
begin
 if new.publicado then
  delete from hechi.examenes where clase_id=new.clase_id and id<>new.id;
 end if;
 return new;
end;$$;
revoke all on function hechi.examen_reemplazar_al_publicar() from public,anon,authenticated;
drop trigger if exists examen_reemplazar_al_publicar on hechi.examenes;
create trigger examen_reemplazar_al_publicar
before insert or update of publicado on hechi.examenes
for each row execute function hechi.examen_reemplazar_al_publicar();

-- Keep the newest published exam in each class when applying the migration.
with publicados as (
 select id,row_number() over(partition by clase_id order by updated_at desc,created_at desc,id desc) as posicion
 from hechi.examenes where publicado
)
delete from hechi.examenes e using publicados p where e.id=p.id and p.posicion>1;
create unique index if not exists examenes_unico_publicado_clase
on hechi.examenes(clase_id) where publicado;

alter table hechi.intentos_examen drop constraint if exists intentos_examen_estado_check;
alter table hechi.intentos_examen add constraint intentos_examen_estado_check
check (estado in ('disponible','en_curso','bloqueado','finalizado','exento'));

-- Keep the existing teacher operations and add an explicit flag for students
-- who have never started this exam, even if an unused retry exists.
create or replace function hechi.examen_maestro(p_token text,p_titulo text default null,p_preguntas jsonb default null,p_id uuid default null,p_publicado boolean default null,p_autorizar uuid default null)
returns jsonb language plpgsql security definer set search_path=hechi,public,pg_catalog as $$
declare c hechi.clases%rowtype; e hechi.examenes%rowtype; item jsonb; ix integer;
begin
 select * into c from hechi.clases where token=upper(trim(p_token)) and estado='activa' for update;
 if not found or auth.uid() is distinct from c.created_by then raise exception 'Solo el maestro puede administrar exámenes'; end if;
 perform hechi.examen_revisar_inactivos(c.id);
 if p_preguntas is not null then
  if jsonb_typeof(p_preguntas)<>'array' or jsonb_array_length(p_preguntas) not between 1 and 100 then raise exception 'Se necesitan entre 1 y 100 preguntas'; end if;
  for item in select value from jsonb_array_elements(p_preguntas) loop
   if length(trim(coalesce(item->>'texto','')))<5 or jsonb_typeof(item->'opciones')<>'array' or jsonb_array_length(item->'opciones')<>4 or
      jsonb_typeof(item->'correcta')<>'number' or (item->>'correcta')::integer not between 0 and 3 then raise exception 'Cada pregunta necesita texto, cuatro opciones y respuesta correcta'; end if;
   for ix in 0..3 loop
    if trim(coalesce(item->'opciones'->>ix,''))='' then raise exception 'No puede haber opciones vacías'; end if;
   end loop;
  end loop;
  if trim(coalesce(p_titulo,''))='' then raise exception 'El examen necesita título'; end if;
  if p_id is null then
   insert into hechi.examenes(clase_id,periodo,titulo,preguntas,publicado) values(c.id,c.asistencia_periodo,trim(p_titulo),p_preguntas,coalesce(p_publicado,false)) returning * into e;
  else
   select * into e from hechi.examenes where id=p_id and clase_id=c.id and periodo=c.asistencia_periodo for update;
   if not found then raise exception 'Examen no encontrado'; end if;
   if exists(select 1 from hechi.intentos_examen where examen_id=e.id and estado<>'disponible') then raise exception 'No se pueden cambiar preguntas después de iniciar el examen'; end if;
   update hechi.examenes set titulo=trim(p_titulo),preguntas=p_preguntas,publicado=coalesce(p_publicado,e.publicado),updated_at=now() where id=e.id;
  end if;
 elsif p_id is not null and p_autorizar is not null then
  select * into e from hechi.examenes where id=p_id and clase_id=c.id and periodo=c.asistencia_periodo for update;
  if not found or not e.publicado or not exists(select 1 from hechi.alumnos where id=p_autorizar and clase_id=c.id) then raise exception 'Examen o alumno no válido'; end if;
  if exists(select 1 from hechi.intentos_examen where examen_id=e.id and alumno_id=p_autorizar and estado in('disponible','en_curso')) then raise exception 'El alumno ya tiene un intento disponible'; end if;
  insert into hechi.intentos_examen(examen_id,alumno_id) values(e.id,p_autorizar);
 elsif p_id is not null and p_publicado is not null then
  update hechi.examenes set publicado=p_publicado,updated_at=now() where id=p_id and clase_id=c.id and periodo=c.asistencia_periodo;
  if not found then raise exception 'Examen no encontrado'; end if;
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'titulo',x.titulo,'preguntas',x.preguntas,'publicado',x.publicado,
  'intentos',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'alumnoId',a.id,'nombre',a.nombre_real,'usuario',a.nombre,
   'estado',coalesce(i.estado,'disponible'),'aciertos',coalesce(i.aciertos,0),'total',jsonb_array_length(x.preguntas),
   'motivo',i.motivo,'fecha',i.created_at,
   'puedeExentar',not exists(select 1 from hechi.intentos_examen previo where previo.examen_id=x.id and previo.alumno_id=a.id and previo.estado<>'disponible'))
   order by a.nombre_real,a.id),'[]'::jsonb)
    from hechi.alumnos a left join lateral (select * from hechi.intentos_examen t where t.examen_id=x.id and t.alumno_id=a.id order by t.created_at desc,t.id desc limit 1) i on true where a.clase_id=c.id)) order by x.updated_at desc),'[]'::jsonb)
 from hechi.examenes x where x.clase_id=c.id and x.periodo=c.asistencia_periodo);
end;$$;

create or replace function hechi.examen_exentar(p_token text,p_examen uuid,p_alumno uuid)
returns jsonb language plpgsql security definer set search_path=hechi,public,pg_catalog as $$
declare c hechi.clases%rowtype; e hechi.examenes%rowtype; v_intento uuid;
begin
 select * into c from hechi.clases where token=upper(trim(p_token)) and estado='activa' for update;
 if not found or auth.uid() is distinct from c.created_by then raise exception 'Solo el maestro puede exentar alumnos'; end if;
 select * into e from hechi.examenes where id=p_examen and clase_id=c.id and periodo=c.asistencia_periodo and publicado for update;
 if not found or not exists(select 1 from hechi.alumnos where id=p_alumno and clase_id=c.id) then raise exception 'Examen o alumno no válido'; end if;
 perform hechi.examen_revisar_inactivos(c.id);
 if exists(select 1 from hechi.intentos_examen where examen_id=e.id and alumno_id=p_alumno and estado<>'disponible') then
  raise exception 'Solo se puede exentar a quien no ha presentado este examen';
 end if;
 select id into v_intento from hechi.intentos_examen where examen_id=e.id and alumno_id=p_alumno and estado='disponible'
 order by created_at desc,id desc limit 1 for update;
 if v_intento is null then
  insert into hechi.intentos_examen(examen_id,alumno_id,estado,aciertos,motivo,terminado_at)
  values(e.id,p_alumno,'exento',jsonb_array_length(e.preguntas),'Exento por el maestro',now());
 else
  update hechi.intentos_examen set estado='exento',aciertos=jsonb_array_length(e.preguntas),
   motivo='Exento por el maestro',terminado_at=now() where id=v_intento;
 end if;
 return hechi.examen_maestro(p_token);
end;$$;
revoke all on function hechi.examen_exentar(text,uuid,uuid) from public,anon;
grant execute on function hechi.examen_exentar(text,uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
