import { useCallback, useEffect, useState } from 'react';
import { bestiario } from '../../data/bestiaryData';
import { db } from '../../services/hechiApi';

const numero = value => Number(value || 0).toLocaleString('es-MX');

export default function TeacherGalleonHistory({ token, refreshKey }) {
  const [alumnos, setAlumnos] = useState(null);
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

  return <section className='teacher-galleon-history' aria-label='Historial de galeones y bestias'>
    <header><div><h3>Quién reunió más galeones</h3><p>Acumulado aunque ya se hayan usado para comprar bestias o en duelos.</p></div>
      <button type='button' disabled={cargando} onClick={() => void cargar(true)}>{cargando ? 'Actualizando…' : 'Actualizar'}</button></header>
    <p className='teacher-galleon-estimate'>El punto de partida es una estimación: saldo al activar esta tabla + valor de las bestias compradas a precios actuales. Los movimientos posteriores se registran por su importe real.</p>
    {error && <p role='alert' className='teacher-galleon-error'>{error}</p>}
    {!alumnos && !error && <p>Cargando historial…</p>}
    {alumnos?.length === 0 && <p>Aún no hay alumnos en la clase.</p>}
    {alumnos?.length > 0 && <ol>
      {alumnos.map((alumno, index) => <li key={alumno.id}>
        <strong className='teacher-galleon-rank'>{index + 1}.</strong>
        <div className='teacher-galleon-identity'><strong>{alumno.nombreReal || alumno.usuario}</strong><small>Usuario: {alumno.usuario}</small></div>
        <div className='teacher-galleon-stats'>
          <span><strong>{alumno.estimado ? '≈ ' : ''}{numero(alumno.ganados)}</strong><small>Total reunido</small></span>
          <span><strong>{alumno.estimado ? '≈ ' : ''}{numero(alumno.gastados)}</strong><small>Total gastado</small></span>
          <span><strong>{numero(alumno.saldo)}</strong><small>Saldo actual</small></span>
          <span><strong>{alumno.bestias}/{bestiario.length}</strong><small>Bestias compradas</small></span>
        </div>
      </li>)}
    </ol>}
  </section>;
}
