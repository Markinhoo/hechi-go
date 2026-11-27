import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('estimated opening totals become exact for purchases, rewards and wagers', async () => {
  const db = new PGlite();
  const teacher = '00000000-0000-0000-0000-000000000001';
  const classId = '00000000-0000-0000-0000-000000000002';
  const first = '00000000-0000-0000-0000-000000000003';
  const second = '00000000-0000-0000-0000-000000000004';
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema hechi; create schema auth;
      create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create table hechi.clases(id uuid primary key,token text,estado text,created_by uuid);
      create table hechi.alumnos(id uuid primary key,clase_id uuid,nombre text,nombre_real text,
        galeones integer,bestiario jsonb,elecciones_legendarias integer default 0,
        updated_at timestamptz default now());
      create table hechi.duelos_arena(id uuid primary key,clase_id uuid,jugador1 uuid,jugador2 uuid,
        estado text,apuesta integer,apuesta_cobrada boolean,apuesta_liquidada boolean,
        ganador uuid,partida jsonb);
      create function hechi.estado_clase(p_clase uuid) returns jsonb language sql as $$ select '{}'::jsonb $$;
      insert into hechi.clases values('${classId}','TEST','activa','${teacher}');
      insert into hechi.alumnos(id,clase_id,nombre,nombre_real,galeones,bestiario) values
        ('${first}','${classId}','ana','Ana',500,'["dragon","doxy"]'),
        ('${second}','${classId}','beto','Beto',200,'[]');
    `);
    await db.exec(await readFile(new URL('../migrations/20261127_galleon_history.sql', import.meta.url), 'utf8'));
    const row = async (sql, args=[]) => (await db.query(sql, args)).rows[0];
    let ana = await row('select galeones_acumulados, galeones_gastados, historial_galeones_estimado from hechi.alumnos where id=$1', [first]);
    assert.equal(Number(ana.galeones_acumulados), 1600);
    assert.equal(Number(ana.galeones_gastados), 1100);
    assert.equal(ana.historial_galeones_estimado, true);
    await db.exec(`update hechi.alumnos set galeones=galeones+80 where id='${first}';
      update hechi.alumnos set galeones=galeones-250,bestiario=bestiario||'["centauro"]'::jsonb where id='${first}';`);
    ana = await row('select galeones_acumulados, galeones_gastados from hechi.alumnos where id=$1', [first]);
    assert.equal(Number(ana.galeones_acumulados), 1680);
    assert.equal(Number(ana.galeones_gastados), 1350);

    await db.exec(`insert into hechi.duelos_arena values
      ('00000000-0000-0000-0000-000000000005','${classId}','${first}','${second}',
       'activo',20,true,false,null,'{}');
      update hechi.alumnos set galeones=galeones-20 where id in ('${first}','${second}');
      update hechi.alumnos set galeones=galeones+120 where id='${first}';
      update hechi.duelos_arena set estado='finalizado',apuesta_liquidada=true,ganador='${first}',
        partida='{"retornosApuesta":{"a":40,"b":0}}' where id='00000000-0000-0000-0000-000000000005';`);
    ana = await row('select galeones_acumulados, galeones_gastados from hechi.alumnos where id=$1', [first]);
    const beto = await row('select galeones_acumulados, galeones_gastados from hechi.alumnos where id=$1', [second]);
    assert.equal(Number(ana.galeones_acumulados), 1780);
    assert.equal(Number(ana.galeones_gastados), 1350);
    assert.equal(Number(beto.galeones_acumulados), 200);
    assert.equal(Number(beto.galeones_gastados), 20);

    await assert.rejects(row("select hechi.galeones_historial_maestro('TEST')"), /maestro/);
    await row('select set_config($1,$2,false)', ['request.jwt.claim.sub', teacher]);
    const history = (await row("select hechi.galeones_historial_maestro('TEST') as data")).data;
    assert.equal(history[0].nombreReal, 'Ana');
    assert.equal(history[0].bestias, 3);
    await db.exec(`insert into hechi.alumnos(id,clase_id,nombre,nombre_real,galeones,bestiario)
      values('00000000-0000-0000-0000-000000000006','${classId}','cora','Cora',30,'[]');`);
    const cora = await row("select galeones_acumulados,historial_galeones_estimado from hechi.alumnos where nombre='cora'");
    assert.equal(Number(cora.galeones_acumulados), 30);
    assert.equal(cora.historial_galeones_estimado, false);
    await row("select hechi.reiniciar_bestiario_galeones('TEST')");
    const reset = await row('select galeones,galeones_acumulados,galeones_gastados,bestiario,elecciones_legendarias from hechi.alumnos where id=$1', [first]);
    assert.equal(reset.galeones, 0);
    assert.equal(Number(reset.galeones_acumulados), 0);
    assert.equal(Number(reset.galeones_gastados), 0);
    assert.deepEqual(reset.bestiario, []);
    assert.equal(reset.elecciones_legendarias, 0);
  } finally { await db.close(); }
});
