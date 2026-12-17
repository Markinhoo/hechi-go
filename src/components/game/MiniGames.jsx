import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FaTrophy, FaClock } from 'react-icons/fa6';
import { db } from '../../services/hechiApi';
import bank from '../../data/minigamesBank.json';
import { GAMES, makePractice, advancePractice, secondsRemaining } from '../../utils/minigames.js';
import PotionSort from './PotionSort.jsx';
import SpellTrace from './SpellTrace.jsx';
import '../../styles/minigames.css';

function Round({ attempt, onAnswer, busy, remaining }) {
  const q = attempt.pregunta;
  const [preview, setPreview] = useState(Boolean(q.preview));
  useEffect(() => {
    if (!q.preview) return;
    const id = setTimeout(() => setPreview(false), 1200);
    return () => clearTimeout(id);
  }, [q.preview]);
  return <div className="mg-round">
    {preview ? <div className="mg-preview"><h3>Memoriza esta criatura</h3><img src={q.preview} alt="Criatura que debes memorizar" /></div> : <>
      <h3>{q.prompt}</h3>
      {q.ingredients && <div className="mg-ingredients">{q.ingredients.map((item, i) => <div key={item.id}>
        {i > 0 && <strong aria-hidden="true">+</strong>}<img src={item.image} alt={item.label} /><span>{item.label}</span>
      </div>)}</div>}
      <div className="mg-options">{q.options.map((option, i) => <button key={option.id} type="button"
        disabled={busy || remaining <= 0} aria-label={option.label + (option.detail ? ' ' + option.detail : '')}
        onClick={() => onAnswer(i)}>
        <img src={option.image} alt={option.label} draggable="false" />
        {!q.hideLabels && <span>{option.label}</span>}{option.detail && <strong>{option.detail}</strong>}
      </button>)}</div>
    </>}
  </div>;
}

function Ranking({ ranking = [], ownId }) {
  return <section className="mg-ranking">
    <h3><FaTrophy aria-hidden="true" /> Clasificación de hoy</h3>
    {!ranking.length ? <p>Aún no hay partidas terminadas.</p> :
      <ol>{ranking.map(row => <li key={row.alumnoId} className={row.alumnoId === ownId ? 'mg-own' : undefined}>
        <span className="mg-position">{row.posicion}</span>
        {['gryffindor','slytherin','ravenclaw','hufflepuff'].includes(row.casaId) &&
          <img src={'/houses/' + row.casaId + '.png'} alt={row.casaId} />}
        <span>{row.nombre}</span><strong>{row.puntos} pts</strong>
      </li>)}</ol>}
  </section>;
}

export default function MiniGames({ sesion }) {
  const teacher = sesion.tipo === 'maestro';
  const credentials = useMemo(() => ({
    p_token: sesion.token,
    ...(teacher ? {} : { p_alumno_id: sesion.alumnoId, p_password: sesion.password })
  }), [teacher, sesion.token, sesion.alumnoId, sesion.password]);
  const [state, setState] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [practice, setPractice] = useState(null);
  const [potionGame, setPotionGame] = useState(false);
  const [spellGame, setSpellGame] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [clock, setClock] = useState(Date.now);
  const [offset, setOffset] = useState(0);
  const inFlight = useRef(false);
  const mounted = useRef(false);
  const apply = useCallback((data) => {
    if (!mounted.current) return;
    setOffset(new Date(data.serverNow).getTime() - Date.now());
    setState(data); setClock(Date.now()); setError('');
  }, []);
  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (mounted.current) setBusy(true);
    try {
      const { data, error: rpcError } = await db.rpc('estado_juegos', credentials);
      if (rpcError) throw rpcError;
      apply(data);
    } catch (e) {
      if (mounted.current) setError('No se pudo consultar el reto oficial. ' + (e?.message || 'Revisa la conexión.'));
    } finally {
      inFlight.current = false;
      if (mounted.current) { setBusy(false); setLoading(false); }
    }
  }, [credentials, apply]);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => { mounted.current = false; };
  }, [refresh]);
  useEffect(() => {
    const id = setInterval(() => setClock(Date.now()), 200);
    return () => clearInterval(id);
  }, []);
  const active = practice?.attempt || state?.activo;
  const remaining = active ? secondsRemaining(active.vence, clock + (practice ? 0 : offset)) : 0;
  const expiredOfficial = Boolean(!practice && state?.activo && remaining <= 0);
  useEffect(() => {
    if (!expiredOfficial || busy || error) return;
    const id = setTimeout(() => { void refresh(); }, 1000);
    return () => clearTimeout(id);
  }, [expiredOfficial, busy, error, refresh]);
  const call = async (name, args = {}) => {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError('');
    try {
      const { data, error: rpcError } = await db.rpc(name, { ...credentials, ...args });
      if (rpcError) throw rpcError;
      apply(data);
      if (typeof data.ultimoAcierto === 'boolean') setFeedback(data.ultimoAcierto ? '¡Correcto! +10' : 'Respuesta incorrecta');
      else setFeedback('');
    } catch (e) {
      if (mounted.current) setError((e?.message || 'No se pudo guardar.') + ' Actualiza antes de repetir.');
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const playPractice = (game) => {
    setFeedback('');
    if (game === 'pociones') { setPractice(null); setPotionGame(true); return; }
    if (game === 'trazos') { setPractice(null); setSpellGame(true); return; }
    setPractice(makePractice(bank, game, clock));
  };
  const answer = (i) => {
    if (!active || remaining <= 0 || busy) return;
    if (practice) {
      const result = advancePractice(practice, i, Date.now());
      setPractice(result);
      setFeedback(result.correct ? '¡Correcto! +10' : 'Respuesta incorrecta');
    } else {
      void call('juegos_responder', { p_intento: active.id, p_ronda: active.ronda, p_opcion: i });
    }
  };
  const officialGame = GAMES.find(g => g.id === state?.juego);
  const activeGame = GAMES.find(g => g.id === active?.juego);
  const practiceDone = practice && (!practice.attempt || remaining <= 0);
  const gameTitle = activeGame?.title || 'Minijuegos';
  return <section className="student-tab-panel mg-panel" aria-label="Minijuegos">
    {error && <p className="mg-error" role="alert">{error}</p>}
    {potionGame ? <PotionSort onExit={() => setPotionGame(false)} /> : spellGame ? <SpellTrace onExit={() => setSpellGame(false)} /> : active && !practiceDone ? <section className="mg-surface">
      <div className="mg-topline"><h3>{gameTitle}</h3><span>{practice ? 'Práctica' : 'Reto oficial'}</span></div>
      <div className="mg-metrics"><div><FaClock aria-hidden="true"/> <strong>{remaining}s</strong><small>Tiempo</small></div>
        <div><strong>{active.ronda + 1}/{active.total}</strong><small>Ronda</small></div>
        <div><strong>{active.puntos}</strong><small>Puntos</small></div></div>
      <progress className="mg-progress" value={remaining} max={60} aria-label="Tiempo restante"/>
      {remaining > 0 && active.pregunta && <Round key={active.id + '-' + active.ronda} attempt={active} onAnswer={answer} busy={busy} remaining={remaining}/>}
      <p className="mg-feedback" aria-live="polite">{remaining <= 0 ? 'Tiempo agotado. Actualizando resultado…' : feedback}</p>
      {practice && <button type="button" className="mg-secondary" onClick={() => setPractice(null)}>Salir de la práctica</button>}
    </section> : <>
      {practiceDone && <div className="mg-surface" role="status"><h3>Práctica terminada</h3><p>{practice.attempt?.puntos ?? practice.score} puntos. No modifica tu clasificación.</p><button type="button" onClick={() => setPractice(null)}>Volver a los juegos</button></div>}
      {state && <section className="mg-hero">
        <div className="mg-hero-content"><div className="mg-topline"><span>Reto de hoy · {state.fecha}</span><span>{state.habilitado ? 'Abierto' : 'Cerrado'}</span></div>
          <h3>{officialGame?.title}</h3><p>{officialGame?.description}</p>
          {teacher ? <><p>Permite los intentos oficiales para esta clase. Las prácticas están siempre disponibles.</p>
            <button type="button" disabled={busy} onClick={() => void call('juegos_habilitar', { p_habilitado: !state.habilitado })}>{state.habilitado ? 'Cerrar nuevos intentos' : 'Abrir retos diarios'}</button></> :
            <><div className="mg-metrics"><div><strong>{3-state.usados}/3</strong><small>Intentos disponibles</small></div><div><strong>{state.mejor}</strong><small>Mejor puntuación</small></div></div>
            {state.ultimo !== null && <p>Último resultado: {state.ultimo} puntos.</p>}
            <button type="button" disabled={busy || !state.habilitado || state.usados >= 3} onClick={() => void call('juegos_iniciar')}>
              {!state.habilitado ? 'Esperando al maestro' : state.usados >= 3 ? 'Intentos agotados' : 'Jugar desafío de hoy'}
            </button></>}
        </div>
        {officialGame && <img className="mg-hero-art" src={officialGame.image} alt="" />}
      </section>}
      {!state && loading && <p role="status">Cargando reto diario…</p>}
      {!state && !loading && <p>Los juegos de práctica siguen disponibles aunque el reto oficial esté desconectado.</p>}
      <Ranking ranking={state?.ranking} ownId={sesion.alumnoId}/>
      <section><h3>Juegos de práctica</h3><p className="mg-note">Sin límite de intentos ni cambios en los puntos de tu casa.</p>
        <div className="mg-library">{GAMES.map(game => <button type="button" key={game.id}
          className={['pociones','trazos'].includes(game.id) ? 'mg-library-wide-art' : undefined} onClick={() => playPractice(game.id)}>
          <img src={game.image} alt="" loading="lazy" /><div><strong>{game.title}</strong><small>{game.description}</small></div><span aria-hidden="true">›</span>
        </button>)}</div>
      </section>
    </>}
    <p className="mg-note">La clasificación de minijuegos es independiente de Arena, galeones y calificaciones.</p>
  </section>;
}
