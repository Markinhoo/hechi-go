import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {PGlite,schema,teacher,classId} from './score_fixture.mjs';

test('teacher renames only owned class without changing its partial or records',async()=>{
 const db=new PGlite();
 try{
  await db.exec(schema);
  await db.exec('alter table hechi.clases add column asistencia_periodo integer not null default 3');
  await db.exec(await readFile(new URL('../migrations/20261216_rename_class.sql',import.meta.url),'utf8'));
  const rename=(id,name)=>db.query('select hechi.renombrar_clase($1,$2) as data',[id,name]);
  await assert.rejects(rename(classId,'10A Bis'),/sin permiso/);
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[teacher]);
  await assert.rejects(rename(classId,' '),/entre 2 y 80/);
  const changed=(await rename(classId,' 10A Bis ')).rows[0].data;
  assert.deepEqual(changed,{id:classId,nombre:'10A Bis'});
  const row=(await db.query('select nombre,token,asistencia_periodo from hechi.clases where id=$1',[classId])).rows[0];
  assert.deepEqual(row,{nombre:'10A Bis',token:'TEST',asistencia_periodo:3});
  assert.equal((await db.query('select count(*)::integer n from hechi.alumnos where clase_id=$1',[classId])).rows[0].n,2);
  assert.equal((await db.query('select count(*)::integer n from hechi.participaciones where clase_id=$1',[classId])).rows[0].n,4);
  await assert.rejects(rename('00000000-0000-0000-0000-000000000099','Otra'),/sin permiso/);
 }finally{await db.close();}
});
