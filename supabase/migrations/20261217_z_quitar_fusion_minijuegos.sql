-- Fusión maestra ya no forma parte de los retos diarios nuevos.
create or replace function hechi.juegos_del_dia(p_fecha date)
returns text language sql immutable set search_path=pg_catalog as $$
 select (array['captura','memoria','duelo','hechizos'])[1+mod(mod(p_fecha-date '2026-12-16',4)+4,4)]
$$;
