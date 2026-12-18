import { useEffect, useRef, useState } from 'react';
import { FaClock, FaRotateRight } from 'react-icons/fa6';
import { POTIONS } from '../../data/potions.js';
import { collectPotion, isCompleteTube, potionScore, pourPotion, startPotionSort, TUBE_CAPACITY } from '../../utils/potionSort.js';
import '../../styles/potionSort.css';

const POTION_BY_ID = Object.fromEntries(POTIONS.map(potion => [potion.id, potion]));
const UNIT_HEIGHT = 100 / TUBE_CAPACITY;

function liquidGradient(tube) {
  if (!tube.length) return 'transparent';
  const stops = [`${POTION_BY_ID[tube[0]].color} 0%`];
  for (let index = 0; index < tube.length - 1; index++) {
    const lower = POTION_BY_ID[tube[index]].color;
    const upper = POTION_BY_ID[tube[index + 1]].color;
    const boundary = (index + 1) * 100 / tube.length;
    const spread = Math.min(10, 32 / tube.length);
    stops.push(`${lower} ${boundary - spread}%`,
      `color-mix(in srgb, ${lower} 50%, ${upper} 50%) ${boundary}%`,
      `${upper} ${boundary + spread}%`);
  }
  stops.push(`${POTION_BY_ID[tube.at(-1)].color} 100%`);
  return `linear-gradient(to top, ${stops.join(', ')})`;
}

export default function PotionSort({ onExit }) {
  const [game, setGame] = useState(() => startPotionSort(Date.now()));
  const [clock, setClock] = useState(Date.now);
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState('Toca un tubo y después otro para verter.');
  const [animation, setAnimation] = useState(null);
  const surfaceRef = useRef(null);
  const tubeRefs = useRef([]);
  const cauldronRefs = useRef({});
  const pendingTimers = useRef(new Set());
  const animationLock = useRef(false);

  useEffect(() => {
    const timers = pendingTimers.current;
    const timer = setInterval(() => setClock(Date.now()), 100);
    return () => {
      clearInterval(timer);
      for (const pending of timers) clearTimeout(pending);
    };
  }, []);

  const seconds = Math.max(0, Math.ceil((game.endsAt - clock) / 1000));
  const finished = game.finishedAt !== null;
  const expired = !finished && seconds === 0;
  const disabled = finished || expired || Boolean(animation);
  const showResult = finished || (expired && !animation);
  const elapsed = Math.min(60, Math.max(0, Math.ceil(((game.finishedAt ?? clock) - game.startedAt) / 1000)));
  const score = potionScore(game, clock);

  const schedule = (action, delay) => {
    const timer = setTimeout(() => { pendingTimers.current.delete(timer); action(); }, delay);
    pendingTimers.current.add(timer);
  };

  const pathBetween = (fromElement, toElement) => {
    if (!surfaceRef.current || !fromElement || !toElement) return null;
    const surface = surfaceRef.current.getBoundingClientRect();
    const source = fromElement.getBoundingClientRect();
    const target = toElement.getBoundingClientRect();
    const x = source.left + source.width / 2 - surface.left;
    const y = source.top + 12 - surface.top;
    const endX = target.left + target.width / 2 - surface.left;
    const endY = target.top + 12 - surface.top;
    return { x, y, dx: endX - x, dy: endY - y };
  };

  const move = (from, to) => {
    if (disabled || animationLock.current) return;
    const next = pourPotion(game, from, to);
    setSelected(null);
    if (next === game) { setMessage('Ese tubo está lleno o no tiene líquido para verter.'); return; }
    animationLock.current = true;
    const color = game.board.tubes[from].at(-1);
    const previousColor = game.board.tubes[to].at(-1) || color;
    const addedFrom = game.board.tubes[to].length;
    setAnimation({ kind: 'pour', from, to, color, previousColor, addedFrom, arrived: false,
      sourceRemaining: next.board.tubes[from].length, targetAfter: next.board.tubes[to],
      path: pathBetween(tubeRefs.current[from], tubeRefs.current[to]) });
    schedule(() => setAnimation(current => current?.kind === 'pour' ? { ...current, arrived: true } : current), 310);
    schedule(() => {
      setGame(next);
      setAnimation({ kind: 'mix', to, color, previousColor, addedFrom });
      schedule(() => {
        const completedTube = next.board.tubes[to];
        if (!isCompleteTube(completedTube)) {
          setAnimation(null);
          animationLock.current = false;
          setMessage('Poción vertida. Sigue ordenando los colores.');
          return;
        }
        const completedColor = completedTube[0];
        setAnimation({ kind: 'collect', from: to, color: completedColor, arrived: false,
          path: pathBetween(tubeRefs.current[to], cauldronRefs.current[completedColor]) });
        schedule(() => setAnimation(current => current?.kind === 'collect' ? { ...current, arrived: true } : current), 370);
        setMessage('¡Poción completa! Vaciando el tubo en su caldero…');
        schedule(() => {
          const collected = collectPotion(next, to, completedColor, Date.now());
          setGame(collected);
          setAnimation(null);
          animationLock.current = false;
          setMessage(collected.finishedAt !== null ? '¡Completaste todas las pociones!'
            : collected.stage !== next.stage ? '¡Primera tanda completa! Ya llegaron cuatro pociones nuevas.'
              : '¡Caldero lleno! Sigue con las demás pociones.');
        }, 750);
      }, 260);
    }, 620);
  };

  const chooseTube = index => {
    if (disabled || animationLock.current) return;
    if (selected === null) {
      if (game.board.tubes[index].length) { setSelected(index); setMessage('Elige cualquier tubo con espacio para verter.'); }
      return;
    }
    if (selected === index) { setSelected(null); return; }
    move(selected, index);
  };

  const restart = () => {
    for (const pending of pendingTimers.current) clearTimeout(pending);
    pendingTimers.current.clear();
    animationLock.current = false;
    setAnimation(null);
    setGame(startPotionSort(clock));
    setSelected(null);
    setMessage('Toca un tubo y después otro para verter.');
  };

  return <section ref={surfaceRef} className="mg-surface mg-sort-game" aria-label="Clase de pociones">
    <div className="mg-topline"><h3>Clase de pociones</h3><span>Práctica · 60 segundos</span></div>
    <div className="mg-metrics"><div><FaClock aria-hidden="true"/><strong>{seconds}s</strong><small>Tiempo</small></div>
      <div><strong>{game.completed}/8</strong><small>Calderos llenos</small></div>
      <div><strong>{game.moves}</strong><small>Vertidos</small></div>
      <div><strong>{score}</strong><small>Puntos</small></div></div>
    <progress className="mg-progress" value={seconds} max={60} aria-label="Tiempo restante" />
    {showResult ? <div className="mg-sort-result" role="status">
      <strong>{finished ? '¡Todas las pociones listas!' : 'Se acabó el tiempo'}</strong>
      <p>{game.completed} de 8 calderos · {elapsed} segundos · {score} puntos</p>
      <div><button type="button" onClick={restart}><FaRotateRight aria-hidden="true"/> Jugar otra vez</button>
        <button type="button" className="mg-secondary" onClick={onExit}>Volver a los juegos</button></div>
    </div> : <>
      <p className="mg-sort-directions">Toca un tubo y luego otro con espacio. Al juntar cuatro porciones del mismo color, la poción se vierte sola al caldero.</p>
      <div className="mg-sort-tubes" aria-label="Tubos de pociones">
        {game.board.tubes.map((tube, index) => {
          const draining = animation?.arrived && animation.kind === 'pour' && animation.from === index;
          const filling = animation?.arrived && animation.kind === 'pour' && animation.to === index;
          const emptying = animation?.arrived && animation.kind === 'collect' && animation.from === index;
          const visibleTube = filling ? animation.targetAfter : tube;
          const finalHeight = draining ? animation.sourceRemaining * UNIT_HEIGHT : filling ? animation.targetAfter.length * UNIT_HEIGHT : emptying ? 0 : tube.length * UNIT_HEIGHT;
          return <button key={index} type="button"
          ref={element => { tubeRefs.current[index] = element; }}
          className={'mg-sort-tube-button' + (selected === index ? ' is-selected' : '') + (isCompleteTube(tube) ? ' is-complete' : '')
            + (animation?.from === index && animation.kind !== 'mix' ? ' is-pouring' : '')
            + (animation?.to === index && animation.kind === 'pour' ? ' is-receiving' : '')}
          aria-label={'Tubo ' + (index + 1) + ': ' + (tube.length ? tube.slice().reverse().map(color => POTION_BY_ID[color].label).join(', ') : 'vacío')}
          aria-pressed={selected === index} onClick={() => chooseTube(index)} disabled={disabled}
          draggable={Boolean(tube.length) && !disabled} onDragStart={event => { event.dataTransfer.setData('text/plain', String(index)); setSelected(index); }}
          onDragEnd={() => setSelected(null)}
          onDragOver={event => event.preventDefault()}
          onDrop={event => { event.preventDefault(); const from = event.dataTransfer.getData('text/plain'); if (/^[0-5]$/.test(from)) move(Number(from), index); }}>
          <span className="mg-sort-tube" aria-hidden="true">
            <span className={'mg-sort-liquid-column' + (draining ? ' is-draining' : '') + (emptying ? ' is-emptying' : '') + (filling ? ' is-filling' : '')
              + (animation?.kind === 'mix' && animation.to === index ? ' is-mixing' : '')}
              style={{ height: `${tube.length * UNIT_HEIGHT}%`, '--end-height': `${finalHeight}%`,
                background: liquidGradient(visibleTube), '--previous-liquid': POTION_BY_ID[animation?.previousColor || visibleTube.at(-1) || POTIONS[0].id].color }} />
          </span><span className="mg-sort-tube-number">{index + 1}</span>
        </button>;})}
      </div>
      <p className="mg-sort-stage">Tanda {game.stage + 1} de 2 · {game.board.collected.length}/4 calderos llenos</p>
      <div className="mg-sort-cauldron-grid" aria-label="Calderos de pociones">
        {game.board.colors.map(color => {
          const potion = POTION_BY_ID[color];
          const filled = game.board.collected.includes(color);
          const filling = animation?.kind === 'collect' && animation.color === color;
          return <div key={color} ref={element => { cauldronRefs.current[color] = element; }} style={{ '--liquid': potion.color }}
            className={'mg-sort-cauldron-item' + (filled ? ' is-filled' : '') + (filling ? ' is-filling' : '')}
            aria-label={'Caldero de ' + potion.label + (filled ? ', lleno' : ', vacío')}>
            <span className="mg-sort-cauldron" aria-hidden="true"><span className="mg-sort-liquid" /></span>
            <strong>{potion.label}</strong>
            {filled && <span className="mg-sort-check" aria-hidden="true">✓</span>}
          </div>;
        })}
      </div>
      {animation?.path && <>
        <span className={'mg-sort-flying-tube is-' + animation.kind} aria-hidden="true"
          style={{ left: animation.path.x, top: animation.path.y - 12,
            '--travel-x': `${animation.path.dx}px`, '--travel-y': `${animation.path.dy}px`,
            '--waypoint-x': `${animation.path.dx * .28}px`, '--waypoint-y': `${animation.path.dy * .28}px` }}>
          <span className="mg-sort-tube">
            <span className={'mg-sort-liquid-column' + (animation.arrived ? ' is-draining' : '')}
              style={{ height: `${game.board.tubes[animation.from].length * UNIT_HEIGHT}%`,
                '--end-height': `${animation.kind === 'collect' ? 0 : animation.sourceRemaining * UNIT_HEIGHT}%`,
                background: liquidGradient(game.board.tubes[animation.from]) }} />
          </span>
        </span>
        <span className={'mg-sort-flow is-' + animation.kind} aria-hidden="true"
          style={{ left: animation.path.x + animation.path.dx, top: animation.path.y + animation.path.dy - 58,
            '--liquid': POTION_BY_ID[animation.color].color }}>
          {Array.from({ length: 6 }, (_, index) => <span key={index} className="mg-sort-droplet" />)}
        </span>
      </>}
      <p className="mg-feedback" aria-live="polite">{message}</p>
      <button type="button" className="mg-secondary" onClick={onExit}>Salir de la práctica</button>
    </>}
  </section>;
}
