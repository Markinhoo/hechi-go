import { useCallback, useEffect, useRef, useState } from 'react';
import { FaArrowLeft, FaArrowRight, FaBookOpen, FaCalendarDays, FaCamera, FaClipboardList, FaDoorOpen, FaGamepad, FaHouse, FaPlus, FaScroll, FaTrophy, FaWandMagicSparkles, FaXmark } from 'react-icons/fa6';
import { bestiario, textoBeneficioBestia, precioBestia, RAREZAS_BESTIARIO } from '../../data/bestiaryData';
import { CARTAS_ACTIVAS, casas, PLAYER_KEY } from '../../data/gameData';
import { db } from '../../services/hechiApi';
import { efectoCarta, elegirCartaAleatoria, guardarLocal, obtenerCasa } from '../../utils/gameUtils';
import { calcularPuntajeCasa, penalizacionCasa } from '../../utils/houseScores';
import ActionModal from '../ui/ActionModal';
import CardModal from './CardModal';
import CardRoulette from './CardRoulette';
import KahootPanel from './KahootPanel';
import ExamPanel from './ExamPanel';
import AttendancePanel from './AttendancePanel';
import DuelArena from './DuelArena';
import MiniGames from './MiniGames';
import TeacherPointsControl from './TeacherPointsControl';
import HouseScoresTable from './HouseScoresTable';
import TeacherGalleonHistory from './TeacherGalleonHistory';
import ScoreHistory from './ScoreHistory';
import PeriodBackups from './PeriodBackups';
import ConnectionStatus from '../ui/ConnectionStatus';
import { leerConexion } from '../../services/connectionStore';
import { descargarRespaldo } from '../../utils/periodBackup';
import { moveProfilePhoto, saveProfilePhoto } from '../../utils/profilePhotoCache';
import { esDuplicadoDeMochila, tieneCartaGuardada } from '../../utils/backpackCards';

function GameView({ sesion, setSesion, estado, setEstado, setModo, mensaje, setMensaje, onCameraFlash, onVolverClases }) {
  const [arrastre, setArrastre] = useState({ activo: false, inicio: 0, inicioY: 0, startPos: 0, lastX: 0, lastTime: 0, velocity: 0 });
  const [posicionCarrusel, setPosicionCarrusel] = useState(estado.sobreActivo || 0);
  const [cartaAbierta, setCartaAbierta] = useState(null);
  const [ruleta, setRuleta] = useState(null);
  const finalizarRuleta = useCallback(() => setRuleta(null), []);
  const [casaDetalleId, setCasaDetalleId] = useState(null);
  const tablaPuntajesRef = useRef(null);
  const reinicioSolicitud = useRef(null);
  const [mostrarRespaldos,setMostrarRespaldos] = useState(false);
  const [mostrarAsistencias,setMostrarAsistencias] = useState(false);
  const protegerSalidaTabla = (continuar) => {
    if (tablaPuntajesRef.current) tablaPuntajesRef.current.requestClose(continuar);
    else continuar();
  };
  const [mostrarPerfil, setMostrarPerfil] = useState(false);
  const [fotoPerfil, setFotoPerfil] = useState(null);
  const [identidadPerfil, setIdentidadPerfil] = useState(null);
  const [nombrePerfil, setNombrePerfil] = useState('');
  const [perfilGuardando, setPerfilGuardando] = useState(false);
  const [perfilError, setPerfilError] = useState('');
  const [passwordNuevaAlumno, setPasswordNuevaAlumno] = useState('');
  const [passwordConfirmacionAlumno, setPasswordConfirmacionAlumno] = useState('');
  const [busquedaAlumno, setBusquedaAlumno] = useState('');
  const [indiceAlumno, setIndiceAlumno] = useState(0);
  const [bestiaDetalleId, setBestiaDetalleId] = useState(null);
  const [mostrarSelectorCarta, setMostrarSelectorCarta] = useState(false);
  const [selectorCartaProcesando, setSelectorCartaProcesando] = useState(false);
  const [studentTab, setStudentTab] = useState('inicio');
  const [testsTab, setTestsTab] = useState('kahoot');
  const [esperandoDecisionChiste, setEsperandoDecisionChiste] = useState(false);
  const [chistesPendientes, setChistesPendientes] = useState([]);
  const [errorChistes, setErrorChistes] = useState('');
  const [chisteProcesando, setChisteProcesando] = useState(null);
  const chisteEnCurso = useRef(false);
  const [teacherTab, setTeacherTab] = useState('inicio');
  const [teacherMenuOpen, setTeacherMenuOpen] = useState(false);
  const [arenaMobile, setArenaMobile] = useState(() => window.matchMedia('(max-width: 760px)').matches);
  useEffect(() => {
    const screen = window.matchMedia('(max-width: 760px)');
    const update = () => {
      setArenaMobile(screen.matches);
      if (screen.matches) setTeacherMenuOpen(false);
    };
    screen.addEventListener('change', update);
    return () => screen.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!teacherMenuOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setTeacherMenuOpen(false);
        if (document.activeElement?.closest?.('#teacher-desktop-menu')) document.activeElement.blur();
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [teacherMenuOpen]);
  const [accionMaestro, setAccionMaestro] = useState(null);
  const [deshaciendo, setDeshaciendo] = useState(false);
  const deshacerEnCurso = useRef(false);
  const [accionError, setAccionError] = useState('');
  const [accionProcesando, setAccionProcesando] = useState(false);
  const aperturaEnCurso = useRef(false);
  const arrastreDesplazado = useRef(false);
  const autorizacionesEnCurso = useRef(new Set());
  const autoAbrirRef = useRef(false);
  const abrirCartaRef = useRef(null);
  const [selectorBestia, setSelectorBestia] = useState(null);
  const [bestiaBusy, setBestiaBusy] = useState(false);
  const [bestiaError, setBestiaError] = useState('');
  const flashSignalRef = useRef(null);
  const sobres = Array.from({ length: 7 }, (_, index) => index);

  const autorizar = async (alumnoId) => {
    if (autorizacionesEnCurso.current.has(alumnoId)) return;
    autorizacionesEnCurso.current.add(alumnoId);
    try {
    const { data, error } = await db.rpc('autorizar_participacion', { p_token: sesion.token, p_alumno_id: alumnoId });
    if (error) return setMensaje(error.message);
    setEstado(data);
    setMensaje('Participacion autorizada.');
    } finally {
      autorizacionesEnCurso.current.delete(alumnoId);
    }
  };

  const rechazar = async (alumnoId) => {
    const { data, error } = await db.rpc('rechazar_participacion', { p_token: sesion.token, p_alumno_id: alumnoId });
    if (error) return setMensaje(error.message);
    setEstado(data);
    setMensaje('Solicitud cancelada.');
  };

  const solicitarCarta = async (abrirCuandoAutoricen = false, saldoVerificado = false) => {
    if (sesion.tipo !== 'alumno') return;
    const alumno = estado.alumnos.find((item) => item.id === sesion.alumnoId);
    if (!alumno) return setMensaje('No encuentro tu usuario en esta clase.');
    if (!saldoVerificado && alumno.oportunidades > 0) {
      if (abrirCuandoAutoricen) abrirCarta();
      return setMensaje('Ya tienes una oportunidad autorizada. Ahora abre una carta.');
    }
    if (abrirCuandoAutoricen) autoAbrirRef.current = true;
    const { data, error } = await db.rpc('solicitar_carta', { p_token: sesion.token, p_alumno_id: sesion.alumnoId, p_password: sesion.password });
    if (error) { autoAbrirRef.current = false; return setMensaje(error.message); }
    setEstado(data);
    setMensaje('Solicitud enviada al maestro. La carta se abrirá cuando autorice.');
  };

  const abrirAccionMaestro = (accion) => {
    if (sesion.tipo !== 'maestro') return;
    protegerSalidaTabla(() => {
      setAccionError('');
      setAccionMaestro(accion);
    });
  };

  const cerrarAccionMaestro = () => {
    if (accionProcesando) return;
    setAccionMaestro(null);
    setAccionError('');
  };

  const confirmarAccionMaestro = async (valores = {}) => {
    if (!accionMaestro || accionProcesando) return;
    setAccionError('');
    setAccionProcesando(true);

    try {
      if (accionMaestro.tipo === 'password') {
        const passwordNueva = (valores.password || '').trim();
        if (passwordNueva.length < 3) {
          setAccionError('La nueva contraseña debe tener al menos 3 caracteres.');
          return;
        }
        setMensaje('Restableciendo contraseña de ' + accionMaestro.alumno.nombre + '...');
        const { data, error } = await db.rpc('cambiar_password_alumno', { p_token: sesion.token, p_alumno_id: accionMaestro.alumno.id, p_password: passwordNueva });
        if (error) {
          setAccionError(error.message);
          return;
        }
        setEstado(data);
        setMensaje('Contraseña restablecida para ' + accionMaestro.alumno.nombre + '.');
      }

      if (accionMaestro.tipo === 'eliminar-alumno') {
        const { data, error } = await db.rpc('eliminar_alumno', { p_token: sesion.token, p_alumno_id: accionMaestro.alumno.id });
        if (error) {
          setAccionError(error.message);
          return;
        }
        setEstado(data);
        setMensaje(accionMaestro.alumno.nombre + ' fue eliminado de la clase.');
      }

      if (accionMaestro.tipo === 'nuevo-parcial') {
        reinicioSolicitud.current ??= crypto.randomUUID();
        const { data,error } = await db.rpc('reiniciar_clase_con_respaldo', {
          p_token:sesion.token,p_solicitud:reinicioSolicitud.current
        });
        if (error) { setAccionError(error.message); return; }
        setEstado(data.estado);
        reinicioSolicitud.current = null;
        try { await descargarRespaldo(data.respaldo); } catch { /* Durable copy remains in Respaldos. */ }
        setMensaje('Nuevo parcial listo. Respaldo guardado; puedes volver a descargarlo desde Respaldos.');
      }
      if (accionMaestro.tipo === 'reiniciar-bestiario') {
        const { data, error } = await db.rpc('reiniciar_bestiario_galeones', { p_token: sesion.token });
        if (error) {
          setAccionError(error.message);
          return;
        }
        setEstado(data);
        setMensaje('Bestiario y galeones reiniciados para hacer pruebas.');
      }

      if (accionMaestro.tipo === 'eliminar-clase') {
        const { error } = await db.rpc('eliminar_clase', { p_token: sesion.token });
        if (error) {
          setAccionError(error.message);
          return;
        }
        onVolverClases();
        setMensaje('Clase eliminada.');
      }

      setAccionMaestro(null);
    } catch (error) {
      setAccionError(error.message || 'No se pudo completar la acción.');
    } finally {
      setAccionProcesando(false);
    }
  };

  const deshacerAjuste = async (operacionId) => {
    if (sesion.tipo !== 'maestro' || deshacerEnCurso.current) return;
    deshacerEnCurso.current = true;
    setDeshaciendo(true);
    try {
      const { data,error } = await db.rpc('deshacer_ultimo_ajuste', {
        p_token:sesion.token,p_operacion_id:operacionId
      });
      if (error) throw new Error(error.message);
      setEstado(data);
      setMensaje('Ajuste deshecho. La reversión quedó registrada en el historial.');
    } catch (error) {
      setMensaje(error.message || 'No se pudo deshacer el ajuste.');
    } finally {
      deshacerEnCurso.current = false;
      setDeshaciendo(false);
    }
  };
  const editarGaleonesAlumno = async (alumno, galeones, anterior) => {
    if (sesion.tipo !== 'maestro') throw new Error('Solo el maestro puede editar galeones.');
    const { data, error } = await db.rpc('editar_galeones_alumno', {
      p_token: sesion.token, p_alumno_id: alumno.id, p_galeones: galeones, p_saldo_anterior: anterior
    });
    if (error) throw new Error(error.message);
    setEstado(data);
  };
  const ajustarPuntosAlumno = async (alumno, puntos) => {
    if (sesion.tipo !== 'maestro') throw new Error('Solo el maestro puede ajustar puntos.');
    const { data, error } = await db.rpc('ajustar_puntos_alumno', {
      p_token: sesion.token, p_alumno_id: alumno.id, p_puntos: puntos
    });
    if (error) throw new Error(error.message);
    setEstado(data);
    setMensaje((puntos > 0 ? '+' : '') + puntos + ' puntos para ' + alumno.nombre + ' y su casa.');
  };

  const cambiarPasswordPropia = async (event) => {
    event?.preventDefault?.();
    if (sesion.tipo !== 'alumno') return;
    const passwordNueva = passwordNuevaAlumno.trim();
    const passwordConfirmacion = passwordConfirmacionAlumno.trim();
    if (!passwordNueva) return setPerfilError('Escribe tu nueva contraseña.');
    if (passwordNueva.length < 3) return setPerfilError('La nueva contraseña debe tener al menos 3 caracteres.');
    if (passwordNueva !== passwordConfirmacion) return setPerfilError('La confirmación no coincide.');
    setPerfilError('');
    const { data, error } = await db.rpc('cambiar_password_propia', {
      p_token: sesion.token,
      p_alumno_id: sesion.alumnoId,
      p_password_actual: sesion.password,
      p_password_nueva: passwordNueva
    });
    if (error) return setPerfilError(error.message);
    const sesionActualizada = { ...sesion, password: passwordNueva };
    setSesion(sesionActualizada);
    guardarLocal(PLAYER_KEY, sesionActualizada);
    setEstado(data);
    setMostrarPerfil(false);
    setPasswordNuevaAlumno('');
    setPasswordConfirmacionAlumno('');
    setMensaje('Tu contraseña fue actualizada.');
  };

  useEffect(() => {
    if (sesion.tipo !== 'alumno') return;
    let activo = true;
    db.rpc('perfil_obtener_foto', { p_token: sesion.token, p_alumno_id: sesion.alumnoId, p_password: sesion.password })
      .then(({ data, error }) => {
        if (activo && !error) {
          setFotoPerfil(data || null);
          if (data) saveProfilePhoto(sesion.token, sesion.nombre, data);
        }
      });
    return () => { activo = false; };
  }, [sesion.tipo, sesion.token, sesion.alumnoId, sesion.password, sesion.nombre]);

  const abrirPerfil = () => {
    setNombrePerfil(estado.alumnos.find((item) => item.id === sesion.alumnoId)?.nombre || sesion.nombre || '');
    setPerfilError('');
    setMostrarPerfil(true);
    if (!identidadPerfil) {
      db.rpc('perfil_obtener_identidad', { p_token: sesion.token, p_alumno_id: sesion.alumnoId, p_password: sesion.password })
        .then(({ data, error }) => { if (error) setPerfilError(error.message); else setIdentidadPerfil(data); });
    }
  };

  const guardarNombrePerfil = async (event) => {
    event.preventDefault();
    if (perfilGuardando) return;
    setPerfilGuardando(true);
    setPerfilError('');
    const { data, error } = await db.rpc('perfil_cambiar_nombre', {
      p_token: sesion.token, p_alumno_id: sesion.alumnoId, p_password: sesion.password, p_nombre: nombrePerfil.trim()
    });
    setPerfilGuardando(false);
    if (error) return setPerfilError(error.message);
    const sesionActualizada = { ...sesion, nombre: nombrePerfil.trim() };
    moveProfilePhoto(sesion.token, sesion.nombre, nombrePerfil.trim());
    setSesion(sesionActualizada);
    guardarLocal(PLAYER_KEY, sesionActualizada);
    setEstado(data);
    setIdentidadPerfil(actual => actual ? {...actual,usuario:nombrePerfil.trim()} : actual);
    setMensaje('Nombre de usuario actualizado.');
  };

  const guardarFotoPerfil = async (event) => {
    const archivo = event.target.files?.[0];
    if (!archivo || perfilGuardando) return;
    event.target.value = '';
    setPerfilGuardando(true);
    setPerfilError('');
    try {
      if (!archivo.type.startsWith('image/') || archivo.size > 5_000_000) throw new Error('Elige una imagen de hasta 5 MB.');
      const bitmap = await createImageBitmap(archivo);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 160;
      const ctx = canvas.getContext('2d');
      const lado = Math.min(bitmap.width, bitmap.height);
      ctx.drawImage(bitmap, (bitmap.width - lado) / 2, (bitmap.height - lado) / 2, lado, lado, 0, 0, 160, 160);
      bitmap.close();
      const foto = canvas.toDataURL('image/jpeg', 0.75);
      const { error } = await db.rpc('perfil_guardar_foto', {
        p_token: sesion.token, p_alumno_id: sesion.alumnoId, p_password: sesion.password, p_foto: foto
      });
      if (error) throw error;
      setFotoPerfil(foto);
      saveProfilePhoto(sesion.token, sesion.nombre, foto);
      setMensaje('Foto de perfil actualizada.');
    } catch (error) { setPerfilError(error.message); }
    finally { setPerfilGuardando(false); }
  };


  const moverSobre = (direccion, event) => {
    event?.preventDefault?.();
    event?.stopPropagation?.();
    setPosicionCarrusel((actual) => Math.round(actual + direccion));
  };

  const registrarCarta = async ({ numero, efecto, casaObjetivo = null }) => {
    const { data, error } = await db.rpc('abrir_carta', {
      p_token: sesion.token,
      p_alumno_id: sesion.alumnoId,
      p_password: sesion.password,
      p_numero: numero,
      p_puntos: efecto.puntos,
      p_titulo: efecto.titulo,
      p_descripcion: efecto.descripcion,
      p_casa_objetivo: casaObjetivo
    });
    if (esDuplicadoDeMochila(error, efecto.tipo)) {
      throw Object.assign(new Error(error.message), { code: 'BACKPACK_DUPLICATE', numero });
    }
    if (error) {
      setMensaje(error.message);
      return null;
    }
    setEstado(data);
    return data;
  };

  const marcarFlashAlumnos = async (objetivoIds = []) => {
    const ids = [...new Set(objetivoIds.filter(Boolean))];
    if (sesion.tipo !== 'alumno' || ids.length === 0) return null;
    const { data, error } = await db.rpc('marcar_flash_alumnos_elegidos', {
      p_token: sesion.token,
      p_alumno_id: sesion.alumnoId,
      p_password: sesion.password,
      p_objetivo_ids: ids
    });
    if (!error && data) setEstado(data);
    return data;
  };

  const alumnosConfundoDisponibles = (alumnoBase) => {
    if (!alumnoBase) return [];
    const puntosBase = Number(alumnoBase.puntos || 0);
    return estado.alumnos.filter((item) => item.id !== alumnoBase.id && item.casaId !== estado.casaProtegida && Number(item.puntos || 0) > puntosBase);
  };

  const cartaPuedeSalir = (numero, alumnoBase) => {
    const efecto = efectoCarta(numero);
    if (numero !== 18 && efecto.tipo === 'guardable' && tieneCartaGuardada(alumnoBase, numero)) return false;
    if (efecto.tipo === 'puntosIntercambio') return alumnosConfundoDisponibles(alumnoBase).length > 0;
    if (efecto.tipo === 'limpiaNegativos') {
      const casaId = alumnoBase?.casaId;
      return Boolean(casaId && penalizacionCasa(estado, casaId) > 0);
    }
    return true;
  };

  const elegirCartaLegendaria = async (numero) => {
    if (selectorCartaProcesando) return null;
    const alumno = estado.alumnos.find((item) => item.id === sesion.alumnoId);
    if (!cartaPuedeSalir(numero, alumno) && efectoCarta(numero).tipo !== 'guardable') {
      const efecto = efectoCarta(numero);
      const mensajeCartaInvalida = efecto.tipo === 'guardable'
        ? 'Ya tienes ' + efecto.titulo + ' en la mochila. Úsala antes de obtener otra.'
        : efecto.tipo === 'limpiaNegativos'
        ? 'Elixir de Vida no puede salir porque tu casa no tiene puntos negativos.'
        : 'Confundo no tiene alumnos con mas puntos disponibles. Elige otra carta.';
      setMensaje(mensajeCartaInvalida);
      return null;
    }
    setSelectorCartaProcesando(true);
    try { return await abrirCarta(numero, true); }
    finally { setSelectorCartaProcesando(false); }
  };

  const seleccionarBeneficio = async (id) => {
    if (bestiaBusy) return;
    setBestiaBusy(true); setBestiaError('');
    try {
      const {data,error} = await db.rpc('elegir_beneficio_bestia', {p_token:sesion.token,p_alumno_id:sesion.alumnoId,p_password:sesion.password,p_bestia:id});
      if(error) throw error;
      setEstado(data);setSelectorBestia(null);
      await abrirCarta(null, true);
    } catch(error) { setBestiaError(error.message); }
    finally { setBestiaBusy(false); }
  };
  const gestionarExencion = async (alumnoId, autorizar = false) => {
    if(bestiaBusy) return;
    setBestiaBusy(true);
    try {
      const {data,error} = await db.rpc(autorizar ? 'autorizar_exencion_bestiario' : 'solicitar_exencion_bestiario', {
        p_token:sesion.token,p_alumno_id:alumnoId,...(autorizar ? {} : {p_password:sesion.password})
      });
      if(error) throw error;
      setEstado(data);setMensaje(autorizar ? 'Exención del parcial autorizada.' : 'Muestra la solicitud de tu bestiario al maestro para que la autorice.');
    } catch(error) { setMensaje(error.message); }
    finally { setBestiaBusy(false); }
  };

  const abrirCarta = async (numeroElegido = null, beneficioElegido = false) => {
    if (sesion.tipo !== 'alumno') return setMensaje('Solo el alumno puede abrir su carta.');
    if (aperturaEnCurso.current || cartaAbierta || ruleta) return null;
    aperturaEnCurso.current = true;
    const descartadas = new Set();
    try {
      // A rejected duplicate rolls back in the database. Refresh and draw again,
      // excluding it before any roulette or result is shown.
      for (let intento = 0; intento <= CARTAS_ACTIVAS.length; intento += 1) {
        const { data: vigente, error } = await db.rpc('cargar_clase_vista', {
          p_token: sesion.token, p_alumno_id: sesion.alumnoId, p_password: sesion.password
        });
        if (error) throw error;
        const alumno = vigente?.alumnos?.find((item) => item.id === sesion.alumnoId);
        if (!alumno) return setMensaje('No encuentro tu usuario en esta clase.');
        setEstado(vigente);
        if (!(Number(alumno.oportunidades) > 0)) return await solicitarCarta(true, true);
        if (!beneficioElegido && bestiario.some(b => alumno.bestiario?.includes(b.id) && !alumno.bestiasUsadas?.includes(b.id))) {
          setSelectorBestia(alumno);setBestiaError('');return null;
        }
        try {
          return await abrirCartaAutorizada(numeroElegido, alumno, descartadas);
        } catch (error) {
          if (error.code !== 'BACKPACK_DUPLICATE') throw error;
          descartadas.add(error.numero);
          numeroElegido = null;
        }
      }
      setMensaje('No se pudo completar la apertura. Intenta de nuevo.');
    } catch (error) {
      setMensaje(error.message || 'No se pudo verificar la autorización. Intenta de nuevo.');
      return null;
    } finally {
      aperturaEnCurso.current = false;
    }
  };

  const abrirCartaAutorizada = async (numeroElegido, alumno, descartadas = new Set()) => {
    if (!numeroElegido && ['dragon','fenix','troll','unicornio'].includes(alumno.beneficioBestia) && descartadas.size === 0) {
      setMostrarSelectorCarta(true);
      setMensaje('Tu bestia legendaria te permite escoger cualquier carta.');
      return null;
    }
    setMostrarSelectorCarta(false);
    const cartasDisponibles = CARTAS_ACTIVAS.filter((numeroCarta) => !descartadas.has(numeroCarta) && cartaPuedeSalir(numeroCarta, alumno));
    if (!cartasDisponibles.length) return setMensaje('No hay cartas disponibles en este momento.');
    const numero = numeroElegido && cartasDisponibles.includes(numeroElegido)
      ? numeroElegido : elegirCartaAleatoria(cartasDisponibles, alumno.cartas ?? []);
    const efecto = efectoCarta(numero);
    if (!cartaPuedeSalir(numero, alumno)) {
      const mensajeCartaInvalida = efecto.tipo === 'guardable'
        ? 'Ya tienes ' + efecto.titulo + ' en la mochila. Úsala antes de obtener otra.'
        : efecto.tipo === 'limpiaNegativos'
        ? 'Elixir de Vida no puede salir porque tu casa no tiene puntos negativos.'
        : efecto.titulo + ' no tiene objetivos validos ahora. Intenta con otra carta.';
      setMensaje(mensajeCartaInvalida);
      return null;
    }
    const revelarCarta = (carta) => {
      setStudentTab('inicio');
      setCartaAbierta({ ...carta, revelada: true });
      setRuleta({ numero, disponibles: cartasDisponibles, elegida: numero === numeroElegido });
    };
    if (numero === 18) {
      revelarCarta({numero,...efecto,casaId:alumno.casaId,alumnoId:alumno.id,pendienteCrecehuesos:true});
      setMensaje('Crecehuesos: elige sumar un punto o guardar para justificar una falta.');return null;
    }
    if (efecto.tipo === 'rival') {
      revelarCarta({ numero, ...efecto, casaId: alumno.casaId, alumnoId: alumno.id, pendienteRival: true });
      setMensaje(efecto.titulo + ': elige una casa rival.');
      return null;
    }
    if (efecto.tipo === 'puntosIntercambio') {
      const objetivosConfundo = alumnosConfundoDisponibles(alumno);
      if (objetivosConfundo.length === 0) {
        setMensaje('Confundo se omitio porque no hay alumnos con mas puntos. Vuelve a tocar una carta.');
        return null;
      }
      revelarCarta({ numero, ...efecto, casaId: alumno.casaId, alumnoId: alumno.id, pendientePuntosIntercambio: true });
      setMensaje('Confundo: elige un alumno con mas puntos que tu.');
      return null;
    }
    if (efecto.tipo === 'companeroBonus') {
      const hayCompaneroDisponible = estado.alumnos.some((item) => item.id !== alumno.id);
      if (!hayCompaneroDisponible) {
        const data = await registrarCarta({ numero, efecto });
        if (!data) return null;
        revelarCarta({ numero, ...efecto, casaId: alumno.casaId, alumnoId: alumno.id });
        setMensaje('Amortentia no encontró otro compañero disponible.');
        return data;
      }
      revelarCarta({ numero, ...efecto, casaId: alumno.casaId, alumnoId: alumno.id, pendienteCompaneroBonus: true });
      setMensaje('Amortentia: elige un compañero para sumar puntos a ambos.');
      return null;
    }
    if (efecto.tipo === 'replicaPuntos') {
      const hayObjetivoDisponible = estado.alumnos.some((item) => item.id !== alumno.id && item.casaId !== estado.casaProtegida);
      if (!hayObjetivoDisponible) {
        const data = await registrarCarta({ numero, efecto });
        if (!data) return null;
        revelarCarta({ numero, ...efecto, casaId: alumno.casaId, alumnoId: alumno.id });
        setMensaje('Multijugos no encontro un alumno disponible para replicar.');
        return data;
      }
      revelarCarta({ numero, ...efecto, casaId: alumno.casaId, alumnoId: alumno.id, pendienteReplicaPuntos: true });
      setMensaje('Multijugos: elige el alumno cuyos puntos quieres replicar.');
      return null;
    }
    if (efecto.tipo === 'roboMultiple') {
      const objetivosDisponibles = estado.alumnos.filter((item) => item.id !== alumno.id && item.casaId !== estado.casaProtegida);
      if (objetivosDisponibles.length < 5) {
        const data = await registrarCarta({ numero, efecto });
        if (!data) return null;
        revelarCarta({ numero, ...efecto, casaId: alumno.casaId, alumnoId: alumno.id });
        setMensaje('Morsmordre no encontro 5 alumnos disponibles.');
        return data;
      }
      revelarCarta({ numero, ...efecto, casaId: alumno.casaId, alumnoId: alumno.id, pendienteRoboMultiple: true });
      setMensaje('Morsmordre: elige 5 alumnos para quitarles 1 punto.');
      return null;
    }
    if (efecto.tipo === 'decisionChiste') {
      const { data, error } = await db.rpc('riddikulus_solicitar', {
        p_token: sesion.token, p_alumno_id: sesion.alumnoId, p_password: sesion.password
      });
      if (error) return setMensaje(error.message);
      setEstado(data);
      setEsperandoDecisionChiste(true);
      revelarCarta({ numero, ...efecto, casaId: alumno.casaId, alumnoId: alumno.id, pendienteDecisionChiste: true });
      setMensaje('Riddikulus: cuenta tu chiste. El maestro decidirá si corresponde sumar o restar puntos.');
      return null;
    }
    if (efecto.tipo === 'otrasCasas') {
      const { data, error } = await db.rpc('restar_puntos_otras_casas', {
        p_token: sesion.token,
        p_alumno_id: sesion.alumnoId,
        p_password: sesion.password,
        p_numero: numero,
        p_puntos: Math.abs(efecto.puntos),
        p_titulo: efecto.titulo,
        p_descripcion: efecto.descripcion
      });
      if (error) return setMensaje(error.message);
      setEstado(data);
      revelarCarta({ numero, ...efecto, casaId: alumno.casaId, alumnoId: alumno.id });
      setMensaje('Sectumsempra quitó 2 puntos a las otras casas disponibles.');
      return data;
    }
    if (efecto.tipo === 'intercambio') {
      const hayRivalDisponible = estado.alumnos.some((item) => item.casaId !== alumno.casaId && item.casaId !== estado.casaProtegida);
      if (alumno.casaId === estado.casaProtegida || !hayRivalDisponible) {
        const data = await registrarCarta({ numero, efecto });
        if (!data) return null;
        revelarCarta({ numero, ...efecto, casaId: alumno.casaId, alumnoId: alumno.id });
        setMensaje('Imperio no encontro intercambio valido por la proteccion activa.');
        return data;
      }
      revelarCarta({ numero, ...efecto, casaId: alumno.casaId, alumnoId: alumno.id, pendienteIntercambio: true });
      setMensaje('Imperio: elige alumnos para intercambiar casas.');
      return null;
    }
    const data = await registrarCarta({ numero, efecto });
    if (!data) return null;
    const puntosFinales = data?.historial?.[0]?.puntos ?? efecto.puntos;
    revelarCarta({ numero, ...efecto, puntos: puntosFinales, casaId: alumno.casaId, alumnoId: alumno.id });
    if (efecto.tipo === 'proteccion') {
      setMensaje(obtenerCasa(alumno.casaId).nombre + ' queda protegida y activa x2 para su siguiente acción.');
    } else {
      setMensaje(obtenerCasa(alumno.casaId).nombre + ' gana ' + puntosFinales + ' puntos.');
    }
    return data;
  };

  const resolverCrecehuesos = async (opcion) => {
    const {data,error}=await db.rpc('resolver_crecehuesos',{p_token:sesion.token,p_alumno_id:sesion.alumnoId,p_password:sesion.password,p_opcion:opcion});
    if(error) throw new Error(error.message);
    setEstado(data);
    setCartaAbierta(prev=>({...prev,pendienteCrecehuesos:false,puntos:opcion==='punto' ? (data.historial?.[0]?.puntos ?? 1) : 0,descripcion:opcion==='punto'?'Elegiste sumar puntos.':'Guardada en tu mochila para justificar una falta. Sin puntos.'}));
    setMensaje(opcion==='punto'?'Crecehuesos sumó puntos.':'Crecehuesos se guardó para justificar una falta, sin sumar puntos.');
  };
  const seleccionarCasaRival = async (casaObjetivo) => {
    if (!cartaAbierta || cartaAbierta.tipo !== 'rival' || !cartaAbierta.pendienteRival) return;
    const alumno = estado.alumnos.find((item) => item.id === sesion.alumnoId);
    if (!alumno) return setMensaje('No encuentro tu usuario en esta clase.');
    if (casaObjetivo === alumno.casaId) return setMensaje('Debes elegir una casa rival.');
    const efecto = { puntos: cartaAbierta.puntos, titulo: cartaAbierta.titulo, descripcion: cartaAbierta.descripcion, tipo: cartaAbierta.tipo };
    const data = await registrarCarta({ numero: cartaAbierta.numero, efecto, casaObjetivo });
    if (!data) return;
    const rival = obtenerCasa(casaObjetivo);
    const puntosFinales = Math.abs(data?.historial?.[0]?.puntos || cartaAbierta.puntos);
    setCartaAbierta(null);
    setMensaje(rival.nombre + ' pierde ' + puntosFinales + ' puntos por Crucio.');
  };

  const seleccionarIntercambio = async ({ origenId, destinoId }) => {
    if (!cartaAbierta || cartaAbierta.tipo !== 'intercambio' || !cartaAbierta.pendienteIntercambio) return;
    if (!origenId || !destinoId || origenId === destinoId) return setMensaje('Elige dos alumnos diferentes para el intercambio.');
    const { data, error } = await db.rpc('intercambiar_alumnos', {
      p_token: sesion.token,
      p_alumno_id: sesion.alumnoId,
      p_password: sesion.password,
      p_numero: cartaAbierta.numero,
      p_titulo: cartaAbierta.titulo,
      p_descripcion: cartaAbierta.descripcion,
      p_origen_id: origenId,
      p_destino_id: destinoId
    });
    if (error) return setMensaje(error.message);
    const origen = estado.alumnos.find((alumno) => alumno.id === origenId);
    const destino = estado.alumnos.find((alumno) => alumno.id === destinoId);
    setEstado(data);
    marcarFlashAlumnos([origenId, destinoId]);
    setCartaAbierta(null);
    setMensaje('Imperio intercambio a ' + (origen?.nombre || 'un alumno') + ' con ' + (destino?.nombre || 'otro alumno') + '.');
  };

  const seleccionarIntercambioPuntos = async (objetivoId) => {
    if (!cartaAbierta || cartaAbierta.tipo !== 'puntosIntercambio' || !cartaAbierta.pendientePuntosIntercambio) return;
    if (!objetivoId || objetivoId === sesion.alumnoId) return setMensaje('Elige otro alumno para intercambiar puntos.');
    const { data, error } = await db.rpc('intercambiar_puntos_alumnos', {
      p_token: sesion.token,
      p_alumno_id: sesion.alumnoId,
      p_password: sesion.password,
      p_numero: cartaAbierta.numero,
      p_titulo: cartaAbierta.titulo,
      p_descripcion: cartaAbierta.descripcion,
      p_objetivo_id: objetivoId
    });
    if (error) return setMensaje(error.message);
    const objetivo = estado.alumnos.find((alumno) => alumno.id === objetivoId);
    setEstado(data);
    marcarFlashAlumnos([objetivoId]);
    setCartaAbierta(null);
    setMensaje('Confundo aplico intercambio de puntos con ' + (objetivo?.nombre || 'otro alumno') + '.');
  };

  const seleccionarCompaneroBonus = async (companeroId) => {
    if (!cartaAbierta || cartaAbierta.tipo !== 'companeroBonus' || !cartaAbierta.pendienteCompaneroBonus) return;
    if (!companeroId || companeroId === sesion.alumnoId) return setMensaje('Elige otro compañero.');
    const { data, error } = await db.rpc('sumar_puntos_companero', {
      p_token: sesion.token,
      p_alumno_id: sesion.alumnoId,
      p_password: sesion.password,
      p_numero: cartaAbierta.numero,
      p_titulo: cartaAbierta.titulo,
      p_descripcion: cartaAbierta.descripcion,
      p_companero_id: companeroId
    });
    if (error) throw new Error(error.message);
    const companero = estado.alumnos.find((alumno) => alumno.id === companeroId);
    const puntos = data?.historial?.[0]?.puntos || 2;
    setEstado(data);
    marcarFlashAlumnos([companeroId]);
    setCartaAbierta(null);
    setMensaje('Amortentia sumó +' + puntos + ' a ti y a ' + (companero?.nombre || 'otro compañero') + '.');
  };

  const seleccionarReplicaPuntos = async (objetivoId) => {
    if (!cartaAbierta || cartaAbierta.tipo !== 'replicaPuntos' || !cartaAbierta.pendienteReplicaPuntos) return;
    if (!objetivoId || objetivoId === sesion.alumnoId) return setMensaje('Elige otro alumno para replicar sus puntos.');
    const { data, error } = await db.rpc('replicar_puntos_alumno', {
      p_token: sesion.token,
      p_alumno_id: sesion.alumnoId,
      p_password: sesion.password,
      p_numero: cartaAbierta.numero,
      p_titulo: cartaAbierta.titulo,
      p_descripcion: cartaAbierta.descripcion,
      p_objetivo_id: objetivoId
    });
    if (error) return setMensaje(error.message);
    const objetivo = estado.alumnos.find((alumno) => alumno.id === objetivoId);
    const puntos = data?.alumnos?.find((alumno) => alumno.id === sesion.alumnoId)?.puntos ?? objetivo?.puntos ?? 0;
    setEstado(data);
    marcarFlashAlumnos([objetivoId]);
    setCartaAbierta(null);
    setMensaje('Multijugos: ahora tienes ' + puntos + ' puntos, igual que ' + (objetivo?.nombre || 'el alumno elegido') + '.');
  };

  const seleccionarRoboMultiple = async (objetivoIds) => {
    if (!cartaAbierta || cartaAbierta.tipo !== 'roboMultiple' || !cartaAbierta.pendienteRoboMultiple) return false;
    if (!Array.isArray(objetivoIds) || objetivoIds.length !== 5) {
      setMensaje('Elige exactamente 5 alumnos.');
      throw new Error('Elige exactamente 5 alumnos.');
    }
    const { data, error } = await db.rpc('morsmordre_robar_puntos', {
      p_token: sesion.token,
      p_alumno_id: sesion.alumnoId,
      p_password: sesion.password,
      p_numero: cartaAbierta.numero,
      p_titulo: cartaAbierta.titulo,
      p_descripcion: cartaAbierta.descripcion,
      p_objetivo_ids: objetivoIds
    });
    if (error) {
      setMensaje(error.message);
      throw new Error(error.message);
    }
    setEstado(data);
    marcarFlashAlumnos(objetivoIds);
    setCartaAbierta(null);
    setMensaje('Morsmordre quitó 1 punto a 5 alumnos y sumó +5 a tu casa.');
    return true;
  };

  const seleccionarDecisionChiste = async (alumnoId, acepta) => {
    if (sesion.tipo !== 'maestro' || chisteEnCurso.current) return;
    chisteEnCurso.current = true;
    setChisteProcesando(alumnoId);
    try {
      const { data, error } = await db.rpc('riddikulus_decision_chiste', {
        p_token: sesion.token, p_alumno_id: alumnoId, p_password: null,
        p_numero: 15, p_titulo: 'Riddikulus', p_descripcion: '', p_acepta: acepta
      });
      if (error) throw error;
      setEstado(data);
      setChistesPendientes((actuales) => actuales.filter((item) => item.alumnoId !== alumnoId));
      setErrorChistes('');
      setMensaje(acepta ? 'Chiste confirmado: +2 puntos.' : 'Chiste no contado: -2 puntos.');
    } catch (error) {
      setErrorChistes(error.message || 'No se pudo guardar la decisión.');
    } finally {
      chisteEnCurso.current = false;
      setChisteProcesando(null);
    }
  };

  useEffect(() => {
    if (sesion.tipo !== 'maestro') return;
    let cancelado = false;
    let temporizador;
    const actualizar = async () => {
      try {
        const { data, error } = await db.rpc('riddikulus_pendientes', { p_token: sesion.token });
        if (cancelado) return;
        if (error) setErrorChistes('No se pudieron cargar los chistes pendientes. Verifica la migración de Riddikulus en Supabase.');
        else if (!chisteEnCurso.current) { setChistesPendientes(data || []); }
      } catch {
        if (!cancelado) setErrorChistes('No se pudieron cargar los chistes pendientes.');
      } finally {
        if (!cancelado) temporizador = window.setTimeout(actualizar, 1500);
      }
    };
    actualizar();
    return () => { cancelado = true; window.clearTimeout(temporizador); };
  }, [sesion.tipo, sesion.token]);

  useEffect(() => {
    if (sesion.tipo !== 'alumno' || !esperandoDecisionChiste) return;
    let cancelado = false;
    let temporizador;
    const revisarDecision = async () => {
      try {
        const { data, error } = await db.rpc('riddikulus_sigue_pendiente', {
          p_token: sesion.token, p_alumno_id: sesion.alumnoId, p_password: sesion.password
        });
        if (cancelado) return;
        if (!error && data === false) {
          setEsperandoDecisionChiste(false);
          setCartaAbierta((actual) => actual?.pendienteDecisionChiste ? null : actual);
          setMensaje((actual) => actual?.startsWith('Riddikulus: cuenta tu chiste.') ? '' : actual);
          return;
        }
      } catch {
        // Keep the notice until the server confirms that the teacher decided.
      }
      if (!cancelado) temporizador = window.setTimeout(revisarDecision, 900);
    };
    revisarDecision();
    return () => { cancelado = true; window.clearTimeout(temporizador); };
  }, [esperandoDecisionChiste, sesion.tipo, sesion.token, sesion.alumnoId, sesion.password, setMensaje]);

  const usarCartaGuardada = async (carta) => {
    if (sesion.tipo !== 'alumno') return;
    if (!window.confirm('Usar ' + carta.titulo + '? Se eliminara de tus cartas guardadas.')) return;
    const { data, error } = await db.rpc('usar_carta_guardada', {
      p_token: sesion.token,
      p_alumno_id: sesion.alumnoId,
      p_password: sesion.password,
      p_carta_id: carta.id
    });
    if (error) return setMensaje(error.message);
    setEstado(data);
    setMensaje(carta.titulo + ' usada como justificante.');
  };

  const comprarBestia = async (bestia) => {
    if (sesion.tipo !== 'alumno') return;
    const { data, error } = await db.rpc('comprar_bestia', {
      p_token: sesion.token,
      p_alumno_id: sesion.alumnoId,
      p_password: sesion.password,
      p_bestia_id: bestia.id
    });
    if (error) return setMensaje(error.message);
    setEstado(data);
    const alumnoActualizado = data.alumnos?.find((alumno) => alumno.id === sesion.alumnoId);
    const bestiarioCompleto = bestiario.every(b => alumnoActualizado?.bestiario?.includes(b.id));
    if (bestiarioCompleto) {
      setMensaje('¡Completaste las 24 bestias! Solicita la exención del parcial en tu bestiario y muestra la pantalla a tu maestro para que la autorice.');
      return;
    }
    setMensaje('Compraste ' + bestia.nombre + ' para tu Bestiario Mágico.' + (bestia.rareza === 'legendaria' ? ' Ganaste 1 elección legendaria para tu siguiente carta.' : ''));
  };

  useEffect(() => {
    abrirCartaRef.current = abrirCarta;
  });

  const iniciarArrastre = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    arrastreDesplazado.current = false;
    const ahora = performance.now();
    setArrastre({ activo: true, inicio: event.clientX, inicioY: event.clientY, startPos: posicionCarrusel, lastX: event.clientX, lastTime: ahora, velocity: 0 });
  };

  const moverArrastre = (event) => {
    if (!arrastre.activo) return;
    const ahora = performance.now();
    const delta = event.clientX - arrastre.inicio;
    const deltaY = event.clientY - arrastre.inicioY;
    if (event.pointerType !== 'mouse' && Math.abs(delta) < Math.abs(deltaY) * 0.75) return;
    if (!arrastreDesplazado.current && Math.abs(delta) < 8) return;
    arrastreDesplazado.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    event.preventDefault?.();
    const siguiente = arrastre.startPos - delta / 118;
    const dt = Math.max(1, ahora - arrastre.lastTime);
    const velocity = (event.clientX - arrastre.lastX) / dt;
    setPosicionCarrusel(siguiente);
    setArrastre((actual) => ({ ...actual, lastX: event.clientX, lastTime: ahora, velocity }));
  };

  const cerrarArrastre = () => {
    if (!arrastre.activo) return;
    const impulso = -arrastre.velocity * 1.65;
    setPosicionCarrusel((actual) => Math.round(actual + impulso));
    setArrastre({ activo: false, inicio: 0, inicioY: 0, startPos: 0, lastX: 0, lastTime: 0, velocity: 0 });
  };

  useEffect(() => {
    if (!sesion?.token || !estado?.token) return undefined;
    let activo=true;
    let cargando=false;
    const sincronizar=async()=>{
      if(cargando || !navigator.onLine || leerConexion().pendientes) return;
      cargando=true;
      const revision=leerConexion().revision;
      try {
        const {data,error}=await db.rpc('cargar_clase_vista',{
          p_token:sesion.token,
          p_alumno_id:sesion.tipo==='alumno'?sesion.alumnoId:null,
          p_password:sesion.tipo==='alumno'?sesion.password:null
        });
        if(activo && !error && data && revision===leerConexion().revision && !leerConexion().pendientes) {
          let vigente=data;
          const kahoot=data.kahoot;
          if(kahoot?.estado==='activa') {
            const pregunta=kahoot.preguntas?.[kahoot.preguntaActual];
            const vencida=!pregunta || Date.now()-new Date(kahoot.iniciadaAt).getTime()>=20000;
            const respondieronTodos=pregunta && data.alumnos?.length>0 && (pregunta.respuestas?.length || 0)>=data.alumnos.length;
            if(vencida || respondieronTodos) {
              const avance=await db.rpc('kahoot_avanzar_si_listo',{
                p_token:sesion.token,
                p_alumno_id:sesion.tipo==='alumno'?sesion.alumnoId:null,
                p_password:sesion.tipo==='alumno'?sesion.password:null
              });
              if(!avance.error && avance.data) vigente=avance.data;
            }
          }
          if(activo) setEstado(vigente);
        }
      } finally {cargando=false;}
    };
    const id=window.setInterval(sincronizar,900);
    window.addEventListener('online',sincronizar);
    sincronizar();
    return ()=>{activo=false;window.clearInterval(id);window.removeEventListener('online',sincronizar);};
  }, [sesion?.alumnoId, sesion?.password, sesion?.tipo, sesion?.token, estado?.token, setEstado]);

  useEffect(() => {
    if (sesion.tipo !== 'alumno' || !autoAbrirRef.current) return;
    const alumno = estado.alumnos.find((item) => item.id === sesion.alumnoId);
    if (!alumno || alumno.oportunidades <= 0) return;
    autoAbrirRef.current = false;
    abrirCartaRef.current?.();
  }, [estado.alumnos, sesion.alumnoId, sesion.tipo]);

  useEffect(() => {
    if (sesion.tipo !== 'alumno') return;
    const alumno = estado.alumnos.find((item) => item.id === sesion.alumnoId);
    const signal = alumno?.flashSignal || 0;
    if (flashSignalRef.current === null) {
      flashSignalRef.current = signal;
      return;
    }
    if (signal > flashSignalRef.current) onCameraFlash?.();
    flashSignalRef.current = signal;
  }, [estado.alumnos, onCameraFlash, sesion.alumnoId, sesion.tipo]);

  const salir = () => protegerSalidaTabla(() => { if (sesion.tipo === 'maestro') onVolverClases(); else { setSesion(null); setEstado(null); setModo('inicio'); setCartaAbierta(null); setMensaje(''); } });
  const alumnoActual = sesion.tipo === 'alumno' ? estado.alumnos.find((alumno) => alumno.id === sesion.alumnoId) : null;
  const casaActual = obtenerCasa(alumnoActual?.casaId);
  const puntajeCasa = (casaId) => calcularPuntajeCasa(estado, casaId);
  const puntajesCasas = casas.map((casa) => ({ ...casa, puntos: puntajeCasa(casa.id) }));
  const maxPuntos = Math.max(...puntajesCasas.map((casa) => casa.puntos));
  const ganadoras = puntajesCasas.filter((casa) => casa.puntos === maxPuntos);
  const casaGanadora = maxPuntos > 0 && ganadoras.length === 1 ? ganadoras[0] : null;
  const heroStyle = { '--winner-house': casaGanadora?.color || '#2f4f3d', '--winner-metal': casaGanadora?.metal || '#ffd66d' };
  const tituloClase = 'Copa de las Casas - ' + (estado.nombre || 'Clase');
  const casaDetalle = casas.find((casa) => casa.id === casaDetalleId);
  const alumnosCasaDetalle = casaDetalle ? estado.alumnos.filter((alumno) => alumno.casaId === casaDetalle.id) : [];
  const alumnosOrdenados = [...estado.alumnos].sort((a, b) => b.puntos - a.puntos);
  const busquedaNormalizada = busquedaAlumno.trim().toLowerCase();
  const alumnosFiltrados = busquedaNormalizada ? alumnosOrdenados.filter((alumno) => alumno.nombre.toLowerCase().includes(busquedaNormalizada)) : alumnosOrdenados;
  const indiceAlumnoSeguro = alumnosFiltrados.length ? Math.min(indiceAlumno, alumnosFiltrados.length - 1) : 0;
  const alumnoCarrusel = alumnosFiltrados[indiceAlumnoSeguro] || null;
  const casaCarrusel = obtenerCasa(alumnoCarrusel?.casaId);
  const rankingAlumno = alumnoCarrusel ? alumnosOrdenados.findIndex((alumno) => alumno.id === alumnoCarrusel.id) + 1 : 0;
  const bestiasAlumno = alumnoActual?.bestiario || [];
  const bestiasCompradas = new Set(bestiasAlumno);
  const eleccionesLegendarias = alumnoActual?.eleccionesLegendarias || 0;
  const bestiasUsadas = new Set(alumnoActual?.bestiasUsadas || []);
  const coleccionCompleta = bestiario.every(b => bestiasCompradas.has(b.id));
  const cartasActivasDisponibles = CARTAS_ACTIVAS.filter((numero) => cartaPuedeSalir(numero, alumnoActual));
  const alumnosPuntosConfundo = alumnosConfundoDisponibles(alumnoActual);
  const bestiaDetalle = bestiario.find((bestia) => bestia.id === bestiaDetalleId);

  const moverAlumno = (direccion) => {
    if (!alumnosFiltrados.length) return;
    setIndiceAlumno((actual) => (Math.min(actual, alumnosFiltrados.length - 1) + direccion + alumnosFiltrados.length) % alumnosFiltrados.length);
  };
  const textoInicioAlumno = 'Bienvenido al gran salón. Espera autorización para abrir carta; toca la carta central y, cuando el maestro autorice, se abrirá automáticamente.';
  const cartasGuardadasAlumno = (
    <div className='stored-cards-panel'>
        <div>
          <strong>Cartas guardadas</strong>
          <small>Presentalas al maestro cuando quieras usarlas.</small>
        </div>
        {(!alumnoActual?.cartasGuardadas || alumnoActual.cartasGuardadas.length === 0) && <p>No tienes cartas guardadas todavia.</p>}
        <div className='stored-cards-list'>
          {(alumnoActual?.cartasGuardadas || []).map((carta) => (
            <article className='stored-card' key={carta.id}>
              <img src={'/hechi/card-' + carta.numero + '.png'} alt={carta.titulo} />
              <span><b>{carta.titulo}</b><small>{carta.descripcion}</small></span>
              {Number(carta.numero) === 18
                ? <small>Preséntala al maestro para justificar una falta.</small>
                : <button type='button' onClick={() => usarCartaGuardada(carta)}>Usar</button>}
            </article>
          ))}
        </div>
      </div>
  );
  const panelAlumno = (
    <aside className='panel student-help-panel'>
      <AttendancePanel sesion={sesion} />
      {(alumnoActual?.cartasGuardadas?.length || 0) > 0 && cartasGuardadasAlumno}
      {(estado.historial?.length || 0) > 0 && <details className='student-spell-history'>
        <summary>Ver hechizos que han salido ({estado.historial?.length || 0})</summary>
        {(estado.historial || []).map((item) => <article key={item.id}>
          <strong>{item.alumno} · {item.titulo || 'Carta'}</strong>
          <p>{item.descripcion}</p>
        </article>)}
      </details>}
    </aside>
  );
  const bestiaryPanel = (
    <section className='panel bestiary-panel student-tab-panel'>
      <div className='bestiary-heading'>
        <span>
          <strong>Bestiario Mágico</strong>
          <small>{bestiasAlumno.length}/{bestiario.length} criaturas descubiertas</small>
          <small>Cada bestia tiene un beneficio de un solo uso por participación.</small>
          {eleccionesLegendarias > 0 && <small>{eleccionesLegendarias} elección legendaria pendiente</small>}
        </span>
        <b>{alumnoActual?.galeones || 0} galeones</b>
      </div>
      {coleccionCompleta && <div className='duel-invite' role='status'>
        <h3>¡Completaste las 24 bestias!</h3>
        <p>{alumnoActual.exencionBestiario === 'autorizada' ? 'Exención del parcial autorizada por tu maestro.' : alumnoActual.exencionBestiario === 'pendiente' ? 'Solicitud de exención pendiente. Muestra esta pantalla a tu maestro para que la autorice.' : 'Puedes solicitar la exención del parcial. Requiere autorización del maestro.'}</p>
        {alumnoActual.exencionBestiario !== 'autorizada' && <button disabled={bestiaBusy || alumnoActual.exencionBestiario === 'pendiente'} onClick={() => gestionarExencion(alumnoActual.id)}>Solicitar exención</button>}
      </div>}
      <div className='bestiary-market'>
        {bestiario.map((bestia) => {
          const comprada = bestiasCompradas.has(bestia.id);
          const precio = precioBestia(bestia);
          const puedeComprar = !comprada && (alumnoActual?.galeones || 0) >= precio;
          const rareza = RAREZAS_BESTIARIO[bestia.rareza];
          return (
            <article className={'beast-card ' + (comprada ? 'owned' : 'locked')} key={bestia.id}>
              <button type='button' className='beast-preview' onClick={() => setBestiaDetalleId(bestia.id)}>
                <img src={bestia.imagen} alt={bestia.nombre} />
                <span>{comprada ? 'Descubierta' : rareza.nombre}</span>
              </button>
              <div>
                <strong>{bestia.nombre}</strong>
                <small>{rareza.nombre} - {precio} galeones</small>
                <small>{textoBeneficioBestia(bestia)}</small>
                {comprada && <small>{bestiasUsadas.has(bestia.id) ? 'Beneficio utilizado · Colección' : 'Beneficio disponible'}</small>}
                {bestia.rareza === 'legendaria' && <small>Incluye una elección de hechizo con autorización del maestro.</small>}
              </div>
              <button type='button' disabled={comprada || !puedeComprar} onClick={() => comprarBestia(bestia)}>
                {comprada ? 'Tuya' : 'Comprar'}
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
  const kahootPanel = <KahootPanel sesion={sesion} estado={estado} setEstado={setEstado} setMensaje={setMensaje} />;
  const testsPanel = <section className='tests-panel student-tab-panel' aria-label='Tests'>
    <header className='tests-header'>
      <h2>Tests</h2>
      <div className='tests-tab-bar' role='tablist' aria-label='Tipo de test'>
        <button type='button' role='tab' aria-selected={testsTab === 'kahoot'} className={testsTab === 'kahoot' ? 'active' : ''} onClick={() => setTestsTab('kahoot')}><FaGamepad /> Kahoot</button>
        <button type='button' role='tab' aria-selected={testsTab === 'examen'} className={testsTab === 'examen' ? 'active' : ''} onClick={() => setTestsTab('examen')}><FaScroll /> Examen</button>
      </div>
    </header>
    <div className='tests-content' role='tabpanel' aria-label={testsTab === 'kahoot' ? 'Kahoot' : 'Examen'}>
      {testsTab === 'kahoot' ? kahootPanel : <ExamPanel sesion={sesion} />}
    </div>
  </section>;
  const studentTabs = [
    { id: 'inicio', label: 'Inicio', icon: <FaHouse /> },
    { id: 'puntaje', label: 'Puntaje', icon: <FaTrophy /> },
    { id: 'bestiario', label: 'Bestiario', icon: <FaBookOpen /> },
    { id: 'tests', label: 'Tests', icon: <FaClipboardList /> },
    { id: 'arena', label: 'Arena', icon: <FaWandMagicSparkles /> },
    { id: 'minijuegos', label: 'Juegos', icon: <FaGamepad /> }
  ];
  const teacherTabs = [
    { id: 'inicio', label: 'Inicio', icon: <FaWandMagicSparkles /> },
    { id: 'puntajes', label: 'Puntajes', icon: <FaTrophy /> },
    { id: 'hechizos', label: 'Hechizos', icon: <FaScroll /> },
    { id: 'tests', label: 'Tests', icon: <FaClipboardList /> },
    { id: 'arena', label: 'Arena', icon: <FaWandMagicSparkles /> },
    { id: 'minijuegos', label: 'Juegos', icon: <FaGamepad /> }
  ];
  const houseBoard = (
    <section className='house-board student-score-view'>
      {casas.map((casa) => (
        <button key={casa.id} type='button' className='house-card' style={{ '--house': casa.color, '--metal': casa.metal }} onClick={() => protegerSalidaTabla(() => setCasaDetalleId(casa.id))}>
          <img className='house-crest' src={casa.escudo} alt='' />
          <span>{estado.conteos[casa.id]}/{estado.objetivos[casa.id]} aprendices</span>
          <div className='house-card-heading'>
            <h2>{casa.nombre}</h2>
            <strong>{puntajeCasa(casa.id)} pts</strong>
          </div>
          <dl className='house-score-breakdown'>
            <div><dt>+</dt><dd>{estado.puntajesPositivos?.[casa.id] ?? estado.puntajes[casa.id]}</dd></div>
            <div><dt>-</dt><dd>{penalizacionCasa(estado, casa.id)}</dd></div>
            <div><dt>Total</dt><dd>{puntajeCasa(casa.id)}</dd></div>
          </dl>
          {estado.casaProtegida === casa.id && <em className='house-status protected'>Protegida</em>}
          {estado.casaMultiplicador === casa.id && <em className='house-status multiplier'>x2 pendiente</em>}
        </button>
      ))}
    </section>
  );
  const teacherScoresPanel = <div className='teacher-scores-combined'>
    <h2>Puntajes y galeones</h2>
    {houseBoard}
    <TeacherGalleonHistory token={sesion.token} refreshKey={estado.alumnos.map(a => `${a.id}:${a.galeones}:${a.bestiario?.length || 0}`).join('|')} />
    <details className='teacher-exemptions'>
      <summary>Exenciones del bestiario ({estado.alumnos.filter(a => a.exencionBestiario === 'pendiente').length} pendientes)</summary>
      {estado.alumnos.filter(a => ['pendiente','autorizada'].includes(a.exencionBestiario)).map(a =>
        <p key={a.id}>{a.nombre} · {a.exencionBestiario === 'autorizada' ? 'Exención autorizada' :
          <button type='button' disabled={bestiaBusy} onClick={() => gestionarExencion(a.id,true)}>Autorizar exención</button>}</p>)}
      {!estado.alumnos.some(a => ['pendiente','autorizada'].includes(a.exencionBestiario)) && <p>Sin solicitudes de exención.</p>}
    </details>
  </div>;
  const rosterPanel = (
    <aside className='panel roster hall-panel'>
      <div className='roster-heading'>
        <h2>Gran salón</h2>
        <span>{alumnosFiltrados.length}/{estado.alumnos.length}</span>
      </div>
      <button type='button' className='authorize attendance-open' onClick={() => setMostrarAsistencias(true)}><FaCalendarDays /> Pasar lista y ver asistencias</button>
      {estado.historialPuntajes?.find((op) => op.puedeDeshacer) && (
        <button type='button' className='authorize' disabled={deshaciendo}
          onClick={() => deshacerAjuste(estado.historialPuntajes.find((op) => op.puedeDeshacer).id)}>
          {deshaciendo ? 'Deshaciendo…' : 'Deshacer último ajuste'}
        </button>
      )}
      <label className='student-search'>
        <span>Buscar alumno</span>
        <input
          value={busquedaAlumno}
          onChange={(event) => {
            setBusquedaAlumno(event.target.value);
            setIndiceAlumno(0);
          }}
          placeholder='Nombre del alumno'
        />
      </label>
      {alumnoCarrusel ? (
        <div className='student-carousel' style={{ '--house': casaCarrusel.color, '--metal': casaCarrusel.metal }}>
          <div className='student-carousel-card'>
            <span className='rank'>{rankingAlumno}</span>
            <div>
              <strong>{alumnoCarrusel.nombre}</strong>
              <small>{casaCarrusel.nombre} - {alumnoCarrusel.cartas.length} cartas - {alumnoCarrusel.oportunidades} oportunidades</small>
            </div>
            <b>{alumnoCarrusel.puntos} pts</b>
            <div className='student-actions'>
              <button type='button' className='authorize password' onClick={() => abrirAccionMaestro({ tipo: 'password', alumno: alumnoCarrusel })}>Cambiar contraseña</button>
              <TeacherPointsControl key={alumnoCarrusel.id} alumno={alumnoCarrusel} onApply={ajustarPuntosAlumno} />
              <button type='button' className='authorize delete-student' onClick={() => abrirAccionMaestro({ tipo: 'eliminar-alumno', alumno: alumnoCarrusel })}>Eliminar</button>
            </div>
          </div>
          <div className='student-carousel-nav'>
            <button type='button' className='authorize carousel-control arrow-control' onClick={() => moverAlumno(-1)} aria-label='Alumno anterior'><FaArrowLeft /></button>
            <span>{indiceAlumnoSeguro + 1} de {alumnosFiltrados.length}</span>
            <button type='button' className='authorize carousel-control arrow-control' onClick={() => moverAlumno(1)} aria-label='Alumno siguiente'><FaArrowRight /></button>
          </div>
        </div>
      ) : (
        <p className='empty'>No hay alumnos con esa busqueda.</p>
      )}
    </aside>
  );
  const requestsPanel = (
    <section className='pack-stage teacher-requests-stage'>
      <div className='teacher-joke-board'>
        <h2>Chistes pendientes · Riddikulus</h2>
        {errorChistes && <p role='alert'>{errorChistes}</p>}
        {!chistesPendientes.length && !errorChistes && <p>No hay chistes pendientes.</p>}
        {chistesPendientes.map((item) => <article className='teacher-joke-row' key={item.alumnoId}>
          <strong>{item.alumno} · {obtenerCasa(item.casaId).nombre}</strong>
          <div>
            <button type='button' disabled={chisteProcesando !== null} onClick={() => seleccionarDecisionChiste(item.alumnoId, true)}>Sí contó el chiste (+2)</button>
            <button type='button' disabled={chisteProcesando !== null} onClick={() => seleccionarDecisionChiste(item.alumnoId, false)}>No contó el chiste (-2)</button>
          </div>
        </article>)}
      </div>
      <div className='request-board'>
        <span className='eyebrow'><FaWandMagicSparkles /> Solicitudes de carta</span>
        <h2>Permisos pendientes</h2>
        {(!estado.solicitudes || estado.solicitudes.length === 0) && <p className='empty light'>Cuando un alumno participe y pida carta, aparecerá aquí para autorizarlo.</p>}
        <div className='request-list'>
          {(estado.solicitudes || []).map((solicitud) => {
            const casa = obtenerCasa(solicitud.casaId);
            return (
              <article className='request-row' key={solicitud.id} style={{ '--house': casa.color, '--metal': casa.metal }}>
                <img src={casa.escudo} alt='' />
                <div><strong>{solicitud.alumno}</strong><span>{casa.nombre} solicita abrir carta</span></div>
                <div className='request-actions'>
                  <button type='button' onClick={() => autorizar(solicitud.alumnoId)}>Autorizar</button>
                  <button type='button' className='reject-request' onClick={() => rechazar(solicitud.alumnoId)}>No autorizar</button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
      <p className='message'>{mensaje}</p>
    </section>
  );
  const historyPanel = <ScoreHistory estado={estado} maestro={sesion.tipo==='maestro'}
    onUndo={deshacerAjuste} deshaciendo={deshaciendo} />;
  const accionMaestroModal = (() => {
    if (!accionMaestro) return null;
    if (accionMaestro.tipo === 'password') {
      return {
        title: 'Cambiar contraseña',
        eyebrow: accionMaestro.alumno.nombre,
        description: 'Restablece la contraseña de acceso de este alumno.',
        confirmText: 'Guardar contraseña',
        fields: [{ name: 'password', label: 'Nueva contraseña', type: 'password', defaultValue: '12345', minLength: '3', autoFocus: true, autoComplete: 'new-password' }]
      };
    }
    if (accionMaestro.tipo === 'eliminar-alumno') {
      return {
        title: 'Eliminar alumno',
        eyebrow: accionMaestro.alumno.nombre,
        description: 'Se borrarán sus cartas, puntos y solicitudes de esta clase.',
        confirmText: 'Eliminar alumno',
        variant: 'danger'
      };
    }
    if (accionMaestro.tipo === 'nuevo-parcial') {
      return {
        title: 'Nuevo parcial',
        eyebrow: estado.nombre || 'Clase',
        description: 'Primero se guardará un respaldo descargable. Después se reiniciarán puntos, cartas y solicitudes del parcial. Se conservan alumnos, casas, galeones y bestiario.',
        confirmText: 'Respaldar e iniciar parcial',
        variant: 'warning'
      };
    }
    if (accionMaestro.tipo === 'reiniciar-bestiario') {
      return {
        title: 'Reiniciar pruebas',
        eyebrow: estado.nombre || 'Clase',
        description: 'Se borrarán el bestiario, los galeones y su historial acumulado de todos los alumnos. Las casas, puntos y usuarios se conservan.',
        confirmText: 'Reiniciar bestiario',
        variant: 'warning'
      };
    }
    if (accionMaestro.tipo === 'eliminar-clase') {
      return {
        title: 'Eliminar clase',
        eyebrow: estado.nombre || 'Clase',
        description: 'Esta acción borrará definitivamente grupo, alumnos, bestiarios, puntos y token.',
        confirmText: 'Eliminar clase',
        variant: 'danger'
      };
    }
    return null;
  })();

  return (
    <main className={'game-shell app-fixed mobile-scroll-page ' + (sesion.tipo === 'alumno' ? 'student-view' : 'teacher-view') + ((sesion.tipo === 'alumno' ? studentTab : teacherTab) === 'arena' ? ' arena-focus' : '') + ((sesion.tipo === 'alumno' ? studentTab : teacherTab) === 'tests' && testsTab === 'kahoot' ? ' kahoot-focus' : '')}>
      {((sesion.tipo === 'alumno' ? studentTab : teacherTab) !== 'arena' || (sesion.tipo === 'maestro' && !arenaMobile)) && <header className='hero compact-hero house-cup-hero' style={heroStyle}>
        <div>
          {sesion.tipo === 'maestro' && <span className='eyebrow'><FaWandMagicSparkles /> Vista maestro</span>}
          <h1>{tituloClase}</h1>
          <ConnectionStatus showSaved={sesion.tipo !== 'alumno'} />
          <p className={sesion.tipo === 'alumno' ? 'student-token-hint' : ''}>{sesion.tipo === 'maestro' ? ('Token de clase: ' + estado.token + (casaGanadora ? ' - Va ganando ' + casaGanadora.nombre : '')) : ('Token ' + estado.token + ' - espera autorización para abrir carta.')}</p>
        </div>
        <div className='hero-actions'>
          {sesion.tipo === 'alumno' && <button type='button' className='student-profile-id' style={{ '--house': casaActual.color, '--metal': casaActual.metal }} onClick={abrirPerfil} aria-label={`Abrir perfil de ${alumnoActual?.nombre || 'alumno'} y editar foto, usuario o contraseña`}>
            <span className='student-profile-avatar'>{fotoPerfil ? <img src={fotoPerfil} alt='' /> : <span>{alumnoActual?.nombre?.charAt(0) || '?'}</span>}</span>
            <span className='student-profile-info'><strong>{alumnoActual?.nombre}</strong><small>{casaActual.nombre} · {alumnoActual?.oportunidades || 0} oportunidades</small></span>
          </button>}
          {sesion.tipo === 'alumno' && <div className='student-mobile-identity'>
            <strong>{alumnoActual?.nombre || 'Alumno'}</strong>
            <span>{alumnoActual?.puntos ?? 0} puntos en total</span>
          </div>}
          {sesion.tipo === 'maestro' && <button type='button' className='ghost teacher-mobile-action' onClick={() => abrirAccionMaestro({ tipo: 'nuevo-parcial' })}>Nuevo parcial</button>}
          {sesion.tipo === 'maestro' && <button type='button' className='ghost teacher-mobile-action' onClick={() => setMostrarRespaldos(true)}>Respaldos</button>}
          {sesion.tipo === 'maestro' && <button type='button' className='ghost teacher-mobile-action' onClick={() => abrirAccionMaestro({ tipo: 'reiniciar-bestiario' })}>Reiniciar bestiario</button>}
          {sesion.tipo === 'maestro' && <button type='button' className='ghost danger-soft teacher-mobile-action' onClick={() => abrirAccionMaestro({ tipo: 'eliminar-clase' })}>Eliminar clase</button>}
          <button type='button' className={'ghost' + (sesion.tipo === 'maestro' ? ' teacher-mobile-action' : '')} onClick={salir}>{sesion.tipo === 'maestro' ? 'Salir de clase' : 'Salir'}</button>
        </div>
      </header>}

      {sesion.tipo === 'maestro' && !arenaMobile &&
        <aside id='teacher-desktop-menu' className={'teacher-desktop-menu' + (teacherMenuOpen ? ' is-expanded' : '')} aria-label='Menú del maestro'>
          <div className='teacher-menu-heading'>
            <button type='button' className='teacher-menu-trigger' onClick={(event) => { setTeacherMenuOpen((open) => !open); if (teacherMenuOpen) event.currentTarget.blur(); }} aria-expanded={teacherMenuOpen} aria-controls='teacher-desktop-menu' aria-label={teacherMenuOpen ? 'Contraer menú' : 'Expandir menú'} data-tooltip={teacherMenuOpen ? 'Contraer menú' : 'Expandir menú'}>
              {teacherMenuOpen ? <FaXmark /> : <FaPlus />}<span className='teacher-menu-label'>Menú</span>
            </button>
          </div>
          <nav aria-label='Secciones del maestro'>
            {teacherTabs.filter((tab) => tab.id !== 'hechizos').map((tab) => (
              <button key={tab.id} type='button' className={teacherTab === tab.id ? 'active' : ''} onClick={() => { setTeacherTab(tab.id); setTeacherMenuOpen(false); }} aria-label={tab.label} data-tooltip={tab.label} aria-current={teacherTab === tab.id ? 'page' : undefined}>
                {tab.icon}<span className='teacher-menu-label'>{tab.label}</span>
              </button>
            ))}
          </nav>
          <div className='teacher-menu-actions'>
            <span className='teacher-menu-label'>Administración</span>
            <button type='button' onClick={() => { setTeacherMenuOpen(false); abrirAccionMaestro({ tipo: 'nuevo-parcial' }); }} aria-label='Nuevo parcial' data-tooltip='Nuevo parcial'><FaCalendarDays /><span className='teacher-menu-label'>Nuevo parcial</span></button>
            <button type='button' onClick={() => { setTeacherMenuOpen(false); setMostrarRespaldos(true); }} aria-label='Respaldos' data-tooltip='Respaldos'><FaBookOpen /><span className='teacher-menu-label'>Respaldos</span></button>
            <button type='button' onClick={() => { setTeacherMenuOpen(false); abrirAccionMaestro({ tipo: 'reiniciar-bestiario' }); }} aria-label='Reiniciar bestiario' data-tooltip='Reiniciar bestiario'><FaWandMagicSparkles /><span className='teacher-menu-label'>Reiniciar bestiario</span></button>
            <button type='button' className='danger-soft' onClick={() => { setTeacherMenuOpen(false); abrirAccionMaestro({ tipo: 'eliminar-clase' }); }} aria-label='Eliminar clase' data-tooltip='Eliminar clase'><FaXmark /><span className='teacher-menu-label'>Eliminar clase</span></button>
            <button type='button' onClick={() => { setTeacherMenuOpen(false); salir(); }} aria-label='Salir de clase' data-tooltip='Salir de clase'><FaDoorOpen /><span className='teacher-menu-label'>Salir de clase</span></button>
          </div>
        </aside>
      }

      {sesion.tipo === 'alumno' ? (
        <section className='student-tabs-area'>
          <div className='student-tab-switcher'>
            {studentTabs.map((tab) => (
              <button key={tab.id} type='button' className={studentTab === tab.id ? 'active' : ''} disabled={Boolean(ruleta)} onClick={() => setStudentTab(tab.id)}>
                {tab.icon}<span>{tab.label}</span>
              </button>
            ))}
          </div>

          {studentTab === 'inicio' && (
            <section className='student-home-tab'>
              <section className='pack-stage'>
                {ruleta ? <CardRoulette {...ruleta} onComplete={finalizarRuleta} /> : <>
                <div className='carousel-shell'>
                  <button className='carousel-nav' type='button' onClick={(event) => moverSobre(-1, event)} aria-label='Carta anterior'><FaArrowLeft /></button>
                  <div
                    className={'pack-carousel ' + (arrastre.activo ? 'dragging' : '')}
                    onPointerDown={iniciarArrastre}
                    onPointerMove={moverArrastre}
                    onPointerUp={cerrarArrastre}
                    onPointerCancel={cerrarArrastre}
                    onPointerLeave={cerrarArrastre}
                  >
                    {Array.from({ length: 13 }, (_, item) => item - 6).map((offset) => {
                      const centro = Math.round(posicionCarrusel);
                      const progreso = posicionCarrusel - centro;
                      const visualOffset = offset - progreso;
                      const cartaId = ((centro + offset) % sobres.length + sobres.length) % sobres.length;
                      const distancia = Math.min(3.4, Math.abs(visualOffset));
                      return (
                        <button type='button' key={centro + '-' + offset} className={'pack-card ' + (Math.abs(visualOffset) < 0.45 ? 'active' : '')} style={{ '--offset': visualOffset, '--distance': distancia }} onClick={() => {
                          if (arrastreDesplazado.current) return;
                          if (Math.abs(visualOffset) < 0.45) abrirCarta();
                          else setPosicionCarrusel(centro + offset);
                        }}>
                          <img src='/hechi/card-back.png' alt={'Carta ' + (cartaId + 1)} draggable='false' />
                        </button>
                      );
                    })}
                  </div>
                  <button className='carousel-nav' type='button' onClick={(event) => moverSobre(1, event)} aria-label='Carta siguiente'><FaArrowRight /></button>
                </div>
                <p className={'message' + (mensaje ? '' : ' is-default')}>{mensaje || textoInicioAlumno}</p>
                </>}
              </section>
              {panelAlumno}
            </section>
          )}

          {studentTab === 'bestiario' && bestiaryPanel}

          {studentTab === 'puntaje' && houseBoard}


          {studentTab === 'tests' && testsPanel}
          {studentTab === 'arena' && <DuelArena sesion={sesion} />}
          {studentTab === 'minijuegos' && <MiniGames sesion={sesion} />}

          <nav className='student-bottom-nav' aria-label='Navegacion de alumno'>
            {studentTabs.map((tab) => (
              <button key={tab.id} type='button' className={studentTab === tab.id ? 'active' : ''} disabled={Boolean(ruleta)} onClick={() => setStudentTab(tab.id)} aria-label={tab.label}>
                {tab.icon}<span>{tab.label}</span>
              </button>
            ))}
          </nav>
        </section>
      ) : (
        <>
          <section className='teacher-desktop-tabs-area'>
            {teacherTab === 'inicio' && (
              <section className='teacher-desktop-class-layout'>
                {houseBoard}
                <section className='pocket-layout no-scroll-grid'>
                  {rosterPanel}
                  {requestsPanel}
                  {historyPanel}
                </section>
              </section>
            )}
            {teacherTab === 'puntajes' && teacherScoresPanel}
            {teacherTab === 'hechizos' && historyPanel}
            {teacherTab === 'tests' && !arenaMobile && testsPanel}
            {teacherTab === 'arena' && !arenaMobile && <DuelArena sesion={sesion} />}
            {teacherTab === 'minijuegos' && !arenaMobile && <MiniGames sesion={sesion} />}

          </section>

          <section className='teacher-mobile-tabs-area'>
            <div className='student-tab-switcher teacher-tab-switcher'>
              {teacherTabs.map((tab) => (
                <button key={tab.id} type='button' className={teacherTab === tab.id ? 'active' : ''} onClick={() => setTeacherTab(tab.id)}>
                  {tab.icon}<span>{tab.label}</span>
                </button>
              ))}
            </div>
            {teacherTab === 'inicio' && <div className='teacher-mobile-home-content'>{requestsPanel}{rosterPanel}</div>}
            {teacherTab === 'puntajes' && teacherScoresPanel}
            {teacherTab === 'hechizos' && historyPanel}
            {teacherTab === 'tests' && arenaMobile && testsPanel}
            {teacherTab === 'arena' && arenaMobile && <DuelArena sesion={sesion} />}
            {teacherTab === 'minijuegos' && arenaMobile && <MiniGames sesion={sesion} />}

          </section>

        </>
      )}

      {mostrarRespaldos && <PeriodBackups token={sesion.token} onClose={() => setMostrarRespaldos(false)} />}
      {mostrarAsistencias && <AttendancePanel sesion={sesion} alumnos={estado.alumnos} onClose={() => setMostrarAsistencias(false)} />}

      {casaDetalle && (
        <div className='house-detail-modal' role='dialog' aria-modal='true' aria-labelledby='house-detail-title'>
          <div className='house-detail-card' style={{ '--house': casaDetalle.color, '--metal': casaDetalle.metal }}>
            <button type='button' className='house-detail-close' onClick={() => protegerSalidaTabla(() => setCasaDetalleId(null))} aria-label='Cerrar detalle'>x</button>
            <header>
              <img src={casaDetalle.escudo} alt='' />
              <div>
                <span>Casa</span>
                <h2 id='house-detail-title'>{casaDetalle.nombre}</h2>
                <p>{alumnosCasaDetalle.length} alumnos - {puntajeCasa(casaDetalle.id)} pts</p>
              </div>
            </header>
            <HouseScoresTable ref={tablaPuntajesRef} key={casaDetalle.id} estado={estado} casaId={casaDetalle.id}
              editable={sesion.tipo === 'maestro'} onSaveGalleons={editarGaleonesAlumno} onSave={async (tabla, original) => {
                const { data, error } = await db.rpc('actualizar_tabla_puntajes', {
                  p_token: sesion.token, p_casa_id: casaDetalle.id, p_alumnos: tabla.alumnos,
                  p_original: original, p_general_negativo: tabla.generalNegativo,
                  p_general_positivo: tabla.generalPositivo
                });
                if (error) throw new Error(error.message);
                setEstado(data);
              }} />
          </div>
        </div>
      )}

      {mostrarPerfil && (
        <div className='password-modal' role='dialog' aria-modal='true' aria-labelledby='profile-modal-title'>
          <div className='password-card student-profile-editor' style={{ '--house': casaActual.color, '--metal': casaActual.metal }}>
            <button type='button' className='house-detail-close' onClick={() => setMostrarPerfil(false)} aria-label='Cerrar perfil'>×</button>
            <h2 id='profile-modal-title'>Mi perfil</h2>
            <label className='student-profile-photo-picker' aria-label='Cambiar foto de perfil'>
              <span className='student-profile-avatar'>{fotoPerfil ? <img src={fotoPerfil} alt='Tu foto actual' /> : <span>{alumnoActual?.nombre?.charAt(0) || '?'}</span>}</span>
              <span className='student-profile-camera'><FaCamera aria-hidden='true' /></span>
              <input className='student-profile-photo-input' type='file' accept='image/*' disabled={perfilGuardando} onChange={guardarFotoPerfil} />
            </label>
            {perfilError && <p className='student-profile-error' role='alert'>{perfilError}</p>}
            <div className='student-profile-real-name'><span>Nombre</span><strong>{identidadPerfil?.nombreReal || 'Cargando nombre…'}</strong><small>Vinculado a la lista de clase</small></div>
            <form onSubmit={guardarNombrePerfil}>
              <label><span>Nombre de usuario</span><input value={nombrePerfil} onChange={(event) => setNombrePerfil(event.target.value)} minLength='2' maxLength='70' required /></label>
              <button type='submit' className='authorize password' disabled={perfilGuardando}>Guardar usuario</button>
            </form>
            <form onSubmit={cambiarPasswordPropia}>
              <label><span>Nueva contraseña</span><input type='password' value={passwordNuevaAlumno} onChange={(event) => setPasswordNuevaAlumno(event.target.value)} minLength='3' autoComplete='new-password' required /></label>
              <label><span>Confirmar contraseña</span><input type='password' value={passwordConfirmacionAlumno} onChange={(event) => setPasswordConfirmacionAlumno(event.target.value)} minLength='3' autoComplete='new-password' required /></label>
              <button type='submit' className='authorize password' disabled={perfilGuardando}>Guardar contraseña</button>
            </form>
          </div>
        </div>
      )}

      {bestiaDetalle && (
        <div className='beast-detail-modal' role='dialog' aria-modal='true' aria-labelledby='beast-detail-title'>
          <article className='beast-detail-card'>
            <button type='button' className='house-detail-close' onClick={() => setBestiaDetalleId(null)} aria-label='Cerrar detalle'>x</button>
            <img src={bestiaDetalle.imagen} alt={bestiaDetalle.nombre} />
            <span>{RAREZAS_BESTIARIO[bestiaDetalle.rareza].nombre} - {precioBestia(bestiaDetalle)} galeones</span>
            <h2 id='beast-detail-title'>{bestiaDetalle.nombre}</h2>
            <p>{bestiaDetalle.descripcion}</p>
            <p>{textoBeneficioBestia(bestiaDetalle)}</p>
            <strong>{bestiasCompradas.has(bestiaDetalle.id) ? 'Ya vive en tu Bestiario Mágico.' : 'Aún no la has comprado.'}</strong>
          </article>
        </div>
      )}

      {selectorBestia && <div className='beast-detail-modal' role='dialog' aria-modal='true' aria-label='Elegir beneficio de bestia'><article className='beast-detail-card card-choice-card'>
        <h2>Elige una bestia para esta participación</h2><p>Se consumirá un solo beneficio al aplicar la carta. La bestia permanece en tu colección.</p>
        {bestiaError && <p role='alert'>{bestiaError}</p>}
        <div className='card-choice-grid'>{bestiario.filter(b => selectorBestia.bestiario?.includes(b.id) && !selectorBestia.bestiasUsadas?.includes(b.id)).map(b => <button key={b.id} disabled={bestiaBusy} onClick={() => seleccionarBeneficio(b.id)}><strong>{b.nombre}</strong><small>{textoBeneficioBestia(b)}</small></button>)}</div>
        <button disabled={bestiaBusy} onClick={() => seleccionarBeneficio(null)}>Participar sin usar bestia</button>
        <button disabled={bestiaBusy} onClick={() => setSelectorBestia(null)}>Cancelar</button>
      </article></div>}
      {mostrarSelectorCarta && (
        <div className='beast-detail-modal' role='dialog' aria-modal='true' aria-labelledby='card-choice-title'>
          <article className='beast-detail-card card-choice-card'>
            <button type='button' className='house-detail-close' onClick={() => setMostrarSelectorCarta(false)} aria-label='Cerrar selector de carta'>x</button>
            <span>Beneficio legendario</span>
            <h2 id='card-choice-title'>Escoge cualquier carta</h2>
            <p>Tienes {eleccionesLegendarias} elección legendaria pendiente. Elige una carta para usar una oportunidad.</p>
            <div className='card-choice-grid'>
              {cartasActivasDisponibles.map((numero) => {
                const efecto = efectoCarta(numero);
                return (
                  <button key={numero} type='button' className='card-choice-option' disabled={selectorCartaProcesando} onClick={() => elegirCartaLegendaria(numero)}>
                    <img src={'/hechi/card-' + numero + '.png'} alt={'Carta ' + numero} />
                    <span>
                      <strong>{efecto.titulo}</strong>
                      <small>{efecto.descripcion}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </article>
        </div>
      )}

      <ActionModal
        open={Boolean(accionMaestroModal)}
        {...(accionMaestroModal || {})}
        loading={accionProcesando}
        error={accionError}
        onClose={cerrarAccionMaestro}
        onConfirm={confirmarAccionMaestro}
      />


      {cartaAbierta && !ruleta && <CardModal
        carta={cartaAbierta}
        onSelectCrecehuesos={resolverCrecehuesos}
        casasRivales={casas.filter((casa) => casa.id !== alumnoActual?.casaId && casa.id !== estado.casaProtegida)}
        alumnosIntercambio={estado.alumnos}
        casaProtegida={estado.casaProtegida}
        alumnosPuntos={alumnosPuntosConfundo}
        alumnosCompanero={estado.alumnos}
        alumnosReplica={estado.alumnos.filter((alumno) => alumno.casaId !== estado.casaProtegida)}
        alumnosRobo={estado.alumnos.filter((alumno) => alumno.casaId !== estado.casaProtegida)}
        onSelectRival={seleccionarCasaRival}
        onSelectExchange={seleccionarIntercambio}
        onSelectPointSwap={seleccionarIntercambioPuntos}
        onSelectCompanionBonus={seleccionarCompaneroBonus}
        onSelectReplica={seleccionarReplicaPuntos}
        onSelectRobbery={seleccionarRoboMultiple}
        onClose={() => {
          if (cartaAbierta?.pendienteRival) return setMensaje('Primero elige la casa rival para aplicar la carta.');
          if (cartaAbierta?.pendienteIntercambio) return setMensaje('Primero completa el intercambio de Imperio.');
          if (cartaAbierta?.pendientePuntosIntercambio) return setMensaje('Primero completa el intercambio de puntos de Confundo.');
          if (cartaAbierta?.pendienteCompaneroBonus) return setMensaje('Primero elige el compañero para Amortentia.');
          if (cartaAbierta?.pendienteReplicaPuntos) return setMensaje('Primero elige el alumno para Multijugos.');
          if (cartaAbierta?.pendienteRoboMultiple) return setMensaje('Primero elige 5 alumnos para Morsmordre.');

          return setCartaAbierta(null);
        }}
      />}
    </main>
  );
}

export default GameView;
