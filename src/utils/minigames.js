export const GAMES = [
 {id:'captura',title:'Captura de bestias',description:'Encuentra la criatura indicada.', image:'/bestiary/dragon.png'},
 {id:'memoria',title:'Memoria del bestiario',description:'Observa y recuerda la criatura.',image:'/bestiary/fenix.png'},
 {id:'duelo',title:'Duelo relámpago',description:'Compara el ataque o defensa de cuatro criaturas.',image:'/bestiary/basilisco.png'},
 {id:'hechizos',title:'Hechizos fugaces',description:'Localiza la carta del hechizo solicitado.',image:'/hechi/card-7.png'},
 {id:'pociones',title:'Clase de pociones',description:'Ordena líquidos del mismo color y llena los calderos de las pociones en 60 segundos.',image:'/minigames/clase-pociones.png'},
 {id:'trazos',title:'Aprende hechizos',description:'Traza con el dedo o el mouse la forma de cada hechizo en el menor tiempo posible.',image:'/minigames/aprende-hechizos.svg'}
];
export function secondsRemaining(ends, now) {
 return Math.max(0,Math.ceil((new Date(ends).getTime()-now)/1000));
}
export function makePractice(bank, game, now, random=Math.random) {
 const questions=bank.filter(q=>q.game===game);
 if(questions.length<15) throw new Error('Banco de práctica incompleto');
 for(let i=questions.length-1;i>0;i--){let j=Math.floor(random()*(i+1));[questions[i],questions[j]]=[questions[j],questions[i]];}
 const chosen=questions.slice(0,15);
 return {questions:chosen,score:0,attempt:{id:'practice-'+now,juego:game,ronda:0,total:chosen.length,puntos:0,vence:new Date(now+60000).toISOString(),pregunta:chosen[0].question}};
}
export function advancePractice(session, option, now) {
 const a=session.attempt;
 if(!a || secondsRemaining(a.vence,now)<=0 || !Number.isInteger(option) || option<0 || option>3) return session;
 const correct=session.questions[a.ronda].answer===option;
 const score=a.puntos+(correct?10:0);const round=a.ronda+1;
 return {...session,score,correct,attempt:round===session.questions.length?null:{...a,ronda:round,puntos:score,pregunta:session.questions[round].question}};
}
