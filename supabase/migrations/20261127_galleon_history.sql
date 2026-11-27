-- Backfill an approximate opening history from today's balance and owned beasts.
-- New balance changes are recorded at their real value from this point forward.
alter table hechi.alumnos
  add column if not exists galeones_acumulados bigint not null default 0,
  add column if not exists galeones_gastados bigint not null default 0,
  add column if not exists historial_galeones_iniciado boolean not null default false,
  add column if not exists historial_galeones_estimado boolean not null default false;

with costo_bestiario as (
  select a.id, coalesce(sum(case b.id
    when 'bowtruckle' then 100 when 'doxy' then 100 when 'duendecillo' then 100
    when 'elfo' then 100 when 'lechuza' then 100
    when 'acromantula' then 250 when 'centauro' then 250 when 'demiguise' then 250
    when 'dugbog' then 250 when 'escarbato' then 250 when 'fwooper' then 250
    when 'grindylow' then 250
    when 'basilisco' then 500 when 'cerbero' then 500 when 'dementor' then 500
    when 'gigante' then 500 when 'hipogrifo' then 500 when 'hombre-lobo' then 500
    when 'inferi' then 500 when 'thestral' then 500
    when 'dragon' then 1000 when 'fenix' then 1000 when 'troll' then 1000
    when 'unicornio' then 1000 else 0 end),0)::bigint as gastados
  from hechi.alumnos a
  left join lateral jsonb_array_elements_text(coalesce(a.bestiario,'[]'::jsonb)) as b(id) on true
  group by a.id
)
update hechi.alumnos a
set galeones_gastados=c.gastados,
    galeones_acumulados=greatest(0,a.galeones)::bigint+c.gastados,
    historial_galeones_iniciado=true,
    historial_galeones_estimado=true
from costo_bestiario c
where a.id=c.id and not a.historial_galeones_iniciado;

create or replace function hechi.galeones_seguir_movimientos()
returns trigger language plpgsql set search_path=hechi,public,pg_catalog as $$
declare diferencia bigint;
begin
  if tg_op='INSERT' then
    new.historial_galeones_iniciado:=true;
    new.galeones_acumulados:=greatest(0,new.galeones);
    return new;
  end if;
  diferencia:=new.galeones::bigint-old.galeones::bigint;
  if diferencia>0 then
    new.galeones_acumulados:=old.galeones_acumulados+diferencia;
  end if;
  if diferencia<0 and jsonb_array_length(coalesce(new.bestiario,'[]'::jsonb))
    > jsonb_array_length(coalesce(old.bestiario,'[]'::jsonb)) then
    new.galeones_gastados:=old.galeones_gastados-diferencia;
  end if;
  return new;
end; $$;
revoke all on function hechi.galeones_seguir_movimientos() from public,anon,authenticated;
drop trigger if exists galeones_seguir_movimientos on hechi.alumnos;
create trigger galeones_seguir_movimientos before insert or update of galeones,bestiario on hechi.alumnos
for each row execute function hechi.galeones_seguir_movimientos();

-- The duel payout includes returning the player's own stake. Remove that return
-- from "earned" and count only a genuinely lost stake as "spent".
create or replace function hechi.galeones_contabilizar_apuesta()
returns trigger language plpgsql set search_path=hechi,public,pg_catalog as $$
declare retorno_a bigint; retorno_b bigint;
begin
  if old.estado='activo' and new.estado in ('finalizado','cancelado')
    and old.apuesta_cobrada and not old.apuesta_liquidada and new.apuesta_liquidada
    and old.apuesta>0 then
    retorno_a:=least(old.apuesta::bigint,greatest(0,coalesce((new.partida->'retornosApuesta'->>'a')::bigint,0)));
    retorno_b:=least(old.apuesta::bigint,greatest(0,coalesce((new.partida->'retornosApuesta'->>'b')::bigint,0)));
    update hechi.alumnos set
      galeones_acumulados=greatest(0,galeones_acumulados-retorno_a),
      galeones_gastados=galeones_gastados+case when new.estado='finalizado' and new.ganador=new.jugador2 then old.apuesta else 0 end
    where id=new.jugador1 and clase_id=new.clase_id;
    update hechi.alumnos set
      galeones_acumulados=greatest(0,galeones_acumulados-retorno_b),
      galeones_gastados=galeones_gastados+case when new.estado='finalizado' and new.ganador=new.jugador1 then old.apuesta else 0 end
    where id=new.jugador2 and clase_id=new.clase_id;
  end if;
  return new;
end; $$;
revoke all on function hechi.galeones_contabilizar_apuesta() from public,anon,authenticated;
drop trigger if exists galeones_contabilizar_apuesta on hechi.duelos_arena;
create trigger galeones_contabilizar_apuesta after update of estado on hechi.duelos_arena
for each row execute function hechi.galeones_contabilizar_apuesta();

-- The teacher's testing reset also clears the historical counters.
create or replace function hechi.reiniciar_bestiario_galeones(p_token text)
returns jsonb language plpgsql security definer set search_path=hechi,public,pg_catalog as $$
declare v_clase uuid;
begin
  select id into v_clase from hechi.clases
  where token=upper(trim(p_token)) and estado='activa' and created_by=auth.uid();
  if not found then raise exception 'No autorizado como maestro'; end if;
  update hechi.alumnos set galeones=0,bestiario='[]'::jsonb,
    elecciones_legendarias=0,
    galeones_acumulados=0,galeones_gastados=0,
    historial_galeones_estimado=false,updated_at=now()
  where clase_id=v_clase;
  return hechi.estado_clase(v_clase);
end; $$;

create or replace function hechi.galeones_historial_maestro(p_token text)
returns jsonb language plpgsql stable security definer set search_path=hechi,public,pg_catalog as $$
declare v_clase_id uuid;
begin
  select id into v_clase_id from hechi.clases
  where token=upper(trim(p_token)) and estado='activa' and created_by=auth.uid();
  if not found then raise exception 'Solo el maestro puede ver este historial'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'id',a.id,'usuario',a.nombre,'nombreReal',a.nombre_real,
    'saldo',a.galeones,'ganados',a.galeones_acumulados,
    'gastados',a.galeones_gastados,
    'bestias',jsonb_array_length(coalesce(a.bestiario,'[]'::jsonb)),
    'estimado',a.historial_galeones_estimado)
    order by a.galeones_acumulados desc,a.nombre_real,a.id)
    from hechi.alumnos a where a.clase_id=v_clase_id),'[]'::jsonb);
end; $$;
revoke all on function hechi.galeones_historial_maestro(text) from public,anon;
grant execute on function hechi.galeones_historial_maestro(text) to authenticated;
