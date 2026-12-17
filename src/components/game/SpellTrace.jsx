import { useEffect, useMemo, useRef, useState } from 'react';
import { FaClock } from 'react-icons/fa6';
import { CARD_SCALE, CARD_TOP, SPELL_TRACES, cardPoint, tracePoints } from '../../data/spellTraces.js';
import { followSpellPath } from '../../utils/spellTracePath.js';
import '../../styles/spellTrace.css';

const distance = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by);
export default function SpellTrace({ onExit }) {
  const [spellIndex, setSpellIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [startedAt, setStartedAt] = useState(null);
  const [finishedAt, setFinishedAt] = useState(null);
  const [clock, setClock] = useState(Date.now);
  const [message, setMessage] = useState('Mantén presionado el círculo inicial y sigue la línea.');
  const [completed, setCompleted] = useState(false);
  const drawing = useRef(false);
  const progressRef = useRef(0);
  const lastPosition = useRef(null);
  const nextTimer = useRef(null);
  const svgRef = useRef(null);
  const spell = SPELL_TRACES[spellIndex];
  const points = useMemo(() => spell ? tracePoints(spell.points.map(point => cardPoint(point, spell)), 9, spell.curve) : [], [spell]);
  const elapsed = startedAt === null ? 0 : Math.max(0, ((finishedAt ?? clock) - startedAt) / 1000);

  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 100);
    return () => { clearInterval(timer); clearTimeout(nextTimer.current); };
  }, []);

  const position = event => {
    const rect = svgRef.current.getBoundingClientRect();
    return [(event.clientX - rect.left) * 320 / rect.width, (event.clientY - rect.top) * 320 / rect.height];
  };
  const begin = event => {
    if (finishedAt !== null || completed || distance(position(event), points[0]) > 30) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    lastPosition.current = position(event);
    progressRef.current = 0;
    setProgress(0);
    if (startedAt === null) setStartedAt(Date.now());
    setMessage('Sigue el rastro luminoso sin levantar el dedo.');
  };
  const move = event => {
    if (!drawing.current || completed) return;
    const here = position(event);
    const result = followSpellPath(points, progressRef.current, lastPosition.current, here);
    lastPosition.current = here;
    if (result.offRoute) {
      drawing.current = false;
      event.currentTarget.releasePointerCapture(event.pointerId);
      progressRef.current = 0;
      setProgress(0);
      setMessage('Saliste de la forma del hechizo. Empieza de nuevo en el círculo.');
      return;
    }
    const next = result.progress;
    if (next === progressRef.current) return;
    progressRef.current = next;
    setProgress(next);
    if (next !== points.length - 1) return;
    drawing.current = false;
    setCompleted(true);
    setMessage(`¡${spell.name} completado!`);
    nextTimer.current = setTimeout(() => {
      if (spellIndex === SPELL_TRACES.length - 1) setFinishedAt(Date.now());
      else { setSpellIndex(spellIndex + 1); setProgress(0); progressRef.current = 0; setCompleted(false); setMessage('Empieza en el círculo brillante.'); }
    }, 550);
  };
  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    progressRef.current = 0;
    setProgress(0);
    setMessage('Se interrumpió el trazo. Vuelve a empezar desde el círculo.');
  };
  const restart = () => {
    clearTimeout(nextTimer.current);
    drawing.current = false;
    progressRef.current = 0;
    setSpellIndex(0); setProgress(0); setStartedAt(null); setFinishedAt(null); setCompleted(false);
    setMessage('Mantén presionado el círculo inicial y sigue la línea.');
  };
  const route = points.map(([x, y]) => `${x},${y}`).join(' ');
  const traced = points.slice(0, progress + 1).map(([x, y]) => `${x},${y}`).join(' ');
  return <section className="mg-surface mg-trace-game" aria-label="Aprende hechizos">
    <div className="mg-topline"><h3>Aprende hechizos</h3><span>Mouse o dedo</span></div>
    <div className="mg-metrics"><div><FaClock aria-hidden="true"/><strong>{elapsed.toFixed(1)}s</strong><small>Tiempo</small></div>
      <div><strong>{finishedAt ? SPELL_TRACES.length : spellIndex + 1}/{SPELL_TRACES.length}</strong><small>Hechizos</small></div>
      <div><strong>{Math.round(progress / Math.max(1, points.length - 1) * 100)}%</strong><small>Trazo</small></div></div>
    {finishedAt !== null ? <div className="mg-trace-result"><h3>¡Dominaste los hechizos!</h3><p>Completaste {SPELL_TRACES.length} trazos en {elapsed.toFixed(1)} segundos.</p>
      <button type="button" onClick={restart}>Jugar otra vez</button></div> : <>
      <p className="mg-trace-counter">Hechizo {spellIndex + 1} de {SPELL_TRACES.length}</p>
      <svg ref={svgRef} className="mg-trace-canvas" viewBox="0 0 320 320" role="img"
        aria-label={`Sigue la forma luminosa de ${spell.name}`} onPointerDown={begin} onPointerMove={move}
        onPointerUp={end} onPointerCancel={end}>
        <image href={`/hechi/card-${spell.card}.png`}
          x={160 - (spell.contentWidth || spell.width) * (spell.scale || CARD_SCALE) / 2} y={spell.top ?? CARD_TOP}
          width={spell.width * (spell.scale || CARD_SCALE)} height={spell.height * (spell.scale || CARD_SCALE)}
          preserveAspectRatio="none" className="mg-trace-card-background" />
        <rect x="0" y="0" width="320" height="320" className="mg-trace-card-shade" />
        <polyline points={route} className="mg-trace-glow" />
        <polyline points={route} className="mg-trace-route" />
        <polyline points={traced} className="mg-trace-drawn" />
        <circle cx={points[0][0]} cy={points[0][1]} r="16" className="mg-trace-start-halo" />
        <circle cx={points[0][0]} cy={points[0][1]} r="8" className="mg-trace-start" />
        <circle cx={points.at(-1)[0]} cy={points.at(-1)[1]} r="10" className="mg-trace-end" />
        <circle cx={points[progress][0]} cy={points[progress][1]} r="9" className="mg-trace-cursor" />
      </svg>
      <p className="mg-feedback" aria-live="polite">{message}</p>
    </>}
    <button type="button" className="mg-secondary" onClick={onExit}>Volver a los juegos</button>
  </section>;
}
