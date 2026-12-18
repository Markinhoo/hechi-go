import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GAMES, makePractice, advancePractice, secondsRemaining} from '../../src/utils/minigames.js';
const bank=JSON.parse(readFileSync(new URL('../../src/data/minigamesBank.json',import.meta.url),'utf8'));
const sql=readFileSync(new URL('../../supabase/migrations/20261216_z_minijuegos_diarios.sql',import.meta.url),'utf8');
test('four question games and two interactive games are available',()=>{
 assert.equal(GAMES.length,6);
 assert.equal(GAMES.at(-1).id,'trazos');
 assert.equal(new Set(bank.map(q=>q.id)).size,bank.length);
 for(const g of GAMES.filter(g=>!['pociones','trazos'].includes(g.id))){
  assert.ok(bank.filter(q=>q.game===g.id).length>=15);
  for(const q of bank.filter(q=>q.game===g.id)){
   assert.equal(q.question.options.length,4);
   assert.equal(new Set(q.question.options.map(x=>x.id)).size,4);
   assert.ok(q.answer>=0&&q.answer<4);
  }
 }
});
test('practice scoring, rounds, 60-second cutoff and maximum',()=>{
 for(const g of GAMES.filter(g=>!['pociones','trazos'].includes(g.id))){
  let s=makePractice(bank,g.id,1000,()=>0.5);
  assert.equal(secondsRemaining(s.attempt.vence,1000),60);
  assert.equal(advancePractice(s,0,61000),s);
  assert.equal(advancePractice(s,-1,2000),s);
  for(let i=0;i<15;i++)s=advancePractice(s,s.questions[i].answer,2000+i);
  assert.equal(s.attempt,null);assert.equal(s.score,150);
  assert.equal(advancePractice(s,0,3000),s);
 }
});
test('wrong answer advances without points',()=>{
 let s=makePractice(bank,'duelo',1000,()=>0.5);
 const wrong=(s.questions[0].answer+1)%4;
 s=advancePractice(s,wrong,2000);assert.equal(s.attempt.ronda,1);assert.equal(s.score,0);
});
test('SQL embeds the same question bank as practice',()=>{
 const match=sql.match(/\$banco\$([\s\S]+?)\$banco\$/);
 assert.ok(match);assert.deepEqual(JSON.parse(match[1]),bank);
});
