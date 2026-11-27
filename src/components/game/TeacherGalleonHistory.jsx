import { useCallback, useEffect, useState } from 'react';
import { bestiario } from '../../data/bestiaryData';
import { db } from '../../services/hechiApi';

const numero = value => Number(value || 0).toLocaleString('es-MX');
const ALUMNOS_POR_PAGINA = 5;

export default function TeacherGalleonHistory({ token, refreshKey }) {
  const [alumnos, setAlumnos] = useState(null);
  const [pagina, setPagina] = useState(0);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const cargar = useCallback(async (mostrarCarga = false) => {
    if (mostrarCarga) setCargando(true);
    const { data, error: fallo } = await db.rpc('galeones_historial_maestro', { p_token: token });
    if (mostrarCarga) setCargando(false);
    if (fallo) return setError(fallo.message);
    setAlumnos(data || []);
    setError('');
  }, [token]);

  useEffect(() => {
    const primero = window.setTimeout(() => void cargar(), 0);
    const timer = window.setInterval(() => void cargar(), 20000);
    return () => { window.clearTimeout(primero); window.clearInterval(timer); };
  }, [cargar, refreshKey]);

  const totalPaginas = Math.ceil((alumnos?.length || 0) / ALUMNOS_POR_PAGINA);
  const paginaActual = Math.min(pagina, Math.max(0, totalPaginas - 1));
  const inicio = paginaActual * ALUMNOS_POR_PAGINA;

  return <section className='teacher-galleon-history' aria-label='Historial de galeones y bestias'>
    <header><div><h3>Quién reunió más galeones</h3><p>Acumulado aunque ya se hayan usado para comprar bestias o en duelos.</p></div>
      <button type='button' disabled={cargando} onClick={() => void cargar(true)}>{cargando ? 'Actualizando…' : 'Actualizar'}</button></header>
    <p className='teacher-galleon-estimate'>El punto de partida es una estimación: saldo al activar esta tabla + valor de las bestias compradas a precios actuales. Los movimientos posteriores se registran por su importe real.</p>
    {error && <p role='alert' className='teacher-galleon-error'>{error}</p>}
    {!alumnos && !error && <p>Cargando historial…</p>}
    {alumnos?.length === 0 && <p>Aún no hay alumnos en la clase.</p>}
    {alumnos?.length > 0 && <ol start={inicio + 1}>
      {alumnos.slice(inicio, inicio + ALUMNOS_POR_PAGINA).map((alumno, index) => <li key={alumno.id} className={inicio + index === 0 ? 'is-leader' : undefined}>
        <strong className='teacher-galleon-rank'>{inicio + index + 1}.</strong>
        <div className='teacher-galleon-identity'><strong>{alumno.nombreReal || alumno.usuario}</strong><small>Usuario: {alumno.usuario}</small></div>
        <div className='teacher-galleon-stats'>
          <span><strong>{alumno.estimado ? '≈ ' : ''}{numero(alumno.ganados)}</strong><small>Total reunido</small></span>
          <span><strong>{alumno.estimado ? '≈ ' : ''}{numero(alumno.gastados)}</strong><small>Total gastado</small></span>
          <span><strong>{numero(alumno.saldo)}</strong><small>Saldo actual</small></span>
          <span><strong>{alumno.bestias}/{bestiario.length}</strong><small>Bestias compradas</small></span>
        </div>
      </li>)}
    </ol>}
    {totalPaginas > 1 && <nav className='teacher-galleon-pages' aria-label='Páginas del historial de galeones'>
      <button type='button' disabled={paginaActual === 0} onClick={() => setPagina(paginaActual - 1)}>Anterior</button>
      <span aria-live='polite'>Página {paginaActual + 1} de {totalPaginas} · {inicio + 1}–{Math.min(inicio + ALUMNOS_POR_PAGINA, alumnos.length)} de {alumnos.length}</span>
      <button type='button' disabled={paginaActual === totalPaginas - 1} onClick={() => setPagina(paginaActual + 1)}>Siguiente</button>
    </nav>}
  </section>;
}
