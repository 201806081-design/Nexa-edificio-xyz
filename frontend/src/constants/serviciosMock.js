// ============================================================
//  SERVICIOS A RESIDENTES: RESERVAS DE AREAS COMUNES (12.4)
//  E INCIDENTES (12.5)
//
//  RESERVAS
//    - El residente elige area, fecha y horario. Queda "Pendiente".
//    - No se puede reservar un horario que choca con otra reserva pendiente o
//      aprobada de la misma area, ni fuera del horario del area, ni en el pasado.
//    - Un depto con deuda vencida (moroso) no puede reservar (regla del edificio).
//    - El administrador la APRUEBA o la RECHAZA con un motivo. Si el area tiene
//      costo, al aprobar se carga como gasto extra en la expensa del mes de la
//      reserva (Cargos extra del mes): asi se cobra junto con la expensa.
//    - El residente puede cancelar mientras no haya pasado la fecha; si ya estaba
//      aprobada y tenia costo, el cargo se quita (si la expensa aun no se genero).
//
//    - Las areas las registra el administrador (las que tenga el edificio): nombre,
//      costo, horario, capacidad. Se pueden desactivar o quitar.
//
//  INCIDENTES
//    - El residente (o el administrador) reporta: categoria, ubicacion, descripcion,
//      urgencia, foto opcional y A QUIEN AVISAR:
//        Solo administracion (defecto, privado) | Todo el edificio | Un piso | Deptos elegidos
//      Los deptos avisados lo ven (solo lectura) y reciben cada actualizacion; los
//      demas no lo ven.
//    - Estados: Reportado (nuevo, nadie lo atiende) -> En proceso (asignado a un
//      empleado de Personal que lo esta atendiendo) -> Resuelto (con una nota de como
//      se soluciono). Cada cambio queda en el historial y se avisa a quien reporto y
//      a los deptos avisados.
//
//  Datos en memoria (como los demas mocks). PENDIENTE BACKEND: /reservas, /incidentes.
// ============================================================

import { morosos } from './deudasMock';
import { responsableDe, numerosDepto, deptoPorNumero } from './edificioMock';
import { EMPLEADOS_MOCK } from './personalMock';
import { registrarCargoExtra, CARGOS_EXTRA_PENDIENTES, EXPENSAS_MOCK } from './expensasMock';
import { pushNotificacion } from './notificacionesMock';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const dos = (n) => String(n).padStart(2, '0');
const hoyTexto = (d = new Date()) => `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()}`;
const ahoraTexto = (d = new Date()) => `${hoyTexto(d)} ${dos(d.getHours())}:${dos(d.getMinutes())}`;
const siguiente = (lista, prefijo) => {
    const nums = lista.map((x) => Number(String(x.id).replace(/\D/g, '')) || 0);
    return `${prefijo}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, '0')}`;
};
// 'AAAA-MM-DD' -> 'DD/MM/AAAA'
export const isoATexto = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const isoADate = (iso) => { const [a, m, d] = String(iso).split('-').map(Number); return new Date(a, m - 1, d); };
const aMin = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0); };
// Periodo de expensa en el que se cobra una reserva: el mes de la reserva
const periodoDeIso = (iso) => { const d = isoADate(iso); return `${MESES[d.getMonth()]} ${d.getFullYear()}`; };

// ------------------------------------------------------------
//  AREAS COMUNES
// ------------------------------------------------------------
// Ejemplos de prueba: el administrador las edita, desactiva o quita segun lo que
// tenga el edificio (Reservas > Áreas comunes).
export const AREAS_COMUNES = [
    { id: 'AR-0001', nombre: 'Salón de eventos', capacidad: 40, costo: 150, abre: '08:00', cierra: '23:00', maxHoras: 6, descripcion: 'Mesas, sillas y cocina pequeña. Se entrega limpio.', activa: true },
    { id: 'AR-0002', nombre: 'Parrillero (terraza)', capacidad: 15, costo: 50, abre: '10:00', cierra: '22:00', maxHoras: 5, descripcion: 'Parrilla, mesón y lavaplatos en la terraza.', activa: true },
    { id: 'AR-0003', nombre: 'Gimnasio', capacidad: 6, costo: 0, abre: '06:00', cierra: '22:00', maxHoras: 2, descripcion: 'Sin costo.', activa: true },
];
export const areaPorId = (id) => AREAS_COMUNES.find((a) => a.id === id) ?? null;
export const areasActivas = () => AREAS_COMUNES.filter((a) => a.activa);

// Guarda un area (nueva si no trae id). Devuelve un mensaje de error o null.
export const guardarArea = (datos) => {
    const nombre = String(datos.nombre || '').trim();
    if (!nombre) return 'Escribe el nombre del área.';
    if (AREAS_COMUNES.some((a) => a.id !== datos.id && a.nombre.toLowerCase() === nombre.toLowerCase())) return 'Ya existe un área con ese nombre.';
    if (!(Number(datos.capacidad) > 0)) return 'La capacidad debe ser mayor a 0.';
    if (Number(datos.costo) < 0) return 'El costo no puede ser negativo.';
    if (!datos.abre || !datos.cierra || aMin(datos.cierra) <= aMin(datos.abre)) return 'Revisa el horario: la hora de cierre debe ser después de la apertura.';
    if (!(Number(datos.maxHoras) > 0)) return 'Las horas máximas por reserva deben ser mayores a 0.';
    const limpio = {
        nombre, descripcion: String(datos.descripcion || '').trim(), capacidad: Number(datos.capacidad),
        costo: Math.round((Number(datos.costo) || 0) * 100) / 100, abre: datos.abre, cierra: datos.cierra,
        maxHoras: Number(datos.maxHoras), activa: datos.activa !== false,
    };
    const existente = datos.id ? areaPorId(datos.id) : null;
    if (existente) Object.assign(existente, limpio);
    else AREAS_COMUNES.push({ id: siguiente(AREAS_COMUNES, 'AR'), ...limpio });
    return null;
};

// Quita un area. Si tiene reservas pendientes o aprobadas a futuro, no se puede: se desactiva.
export const eliminarArea = (id, hoy = new Date()) => {
    const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    const futuras = RESERVAS.filter((r) => r.area === id && ['Pendiente', 'Aprobada'].includes(r.estado) && isoADate(r.fecha) >= inicioHoy);
    if (futuras.length) return `Tiene ${futuras.length} reserva(s) por venir: cancélalas o desactiva el área.`;
    const i = AREAS_COMUNES.findIndex((a) => a.id === id);
    if (i >= 0) AREAS_COMUNES.splice(i, 1);
    return null;
};

// ------------------------------------------------------------
//  RESERVAS
// ------------------------------------------------------------
// { id, area, fecha (ISO), desde, hasta, depto, solicitante, personas, motivo, costo,
//   estado: 'Pendiente' | 'Aprobada' | 'Rechazada' | 'Cancelada', motivoRechazo,
//   creada, revisada, cargoGrupo }
export const RESERVAS = [
    { id: 'RS-0001', area: 'AR-0001', fecha: '2026-12-19', desde: '18:00', hasta: '23:00', depto: '201', solicitante: responsableDe('201'), personas: 30, motivo: 'Cumpleaños', costo: 150, estado: 'Aprobada', motivoRechazo: '', creada: '25/11/2026 10:12', revisada: '25/11/2026 15:40', cargoGrupo: null },
    { id: 'RS-0002', area: 'AR-0002', fecha: '2026-12-13', desde: '12:00', hasta: '16:00', depto: '301', solicitante: responsableDe('301'), personas: 10, motivo: 'Almuerzo familiar', costo: 50, estado: 'Pendiente', motivoRechazo: '', creada: '01/12/2026 09:05', revisada: null, cargoGrupo: null },
];

export const ESTADOS_RESERVA = ['Pendiente', 'Aprobada', 'Rechazada', 'Cancelada'];

const choca = (r, area, fecha, desde, hasta, ignorarId) => r.id !== ignorarId && r.area === area && r.fecha === fecha
    && ['Pendiente', 'Aprobada'].includes(r.estado) && aMin(desde) < aMin(r.hasta) && aMin(r.desde) < aMin(hasta);

// Reservas activas de un area en un dia (para mostrar los horarios ocupados)
export const ocupadosDelDia = (area, fecha) => RESERVAS
    .filter((r) => r.area === area && r.fecha === fecha && ['Pendiente', 'Aprobada'].includes(r.estado))
    .sort((a, b) => aMin(a.desde) - aMin(b.desde));

// Valida una reserva nueva. Devuelve '' si esta bien.
export const validarReserva = ({ area, fecha, desde, hasta, depto, personas }, hoy = new Date()) => {
    const a = areaPorId(area);
    if (!a) return 'Elige un área.';
    if (!a.activa) return `${a.nombre} no está disponible para reservas.`;
    if (!fecha) return 'Elige la fecha.';
    const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    if (isoADate(fecha) < inicioHoy) return 'La fecha no puede ser anterior a hoy.';
    if (!desde || !hasta) return 'Elige el horario.';
    if (aMin(hasta) <= aMin(desde)) return 'La hora de fin debe ser después de la hora de inicio.';
    if (aMin(desde) < aMin(a.abre) || aMin(hasta) > aMin(a.cierra)) return `${a.nombre} se puede reservar de ${a.abre} a ${a.cierra}.`;
    if (aMin(hasta) - aMin(desde) > a.maxHoras * 60) return `Máximo ${a.maxHoras} horas por reserva en ${a.nombre}.`;
    if (Number(personas) > a.capacidad) return `La capacidad de ${a.nombre} es de ${a.capacidad} personas.`;
    if (depto && morosos().includes(String(depto))) return 'Tienes deuda vencida: regulariza tus pagos para poder reservar áreas comunes.';
    const conflicto = RESERVAS.find((r) => choca(r, area, fecha, desde, hasta));
    if (conflicto) return `Ese horario ya está reservado (${conflicto.desde} a ${conflicto.hasta}).`;
    return '';
};

export const reservasDe = (depto) => RESERVAS.filter((r) => r.depto === String(depto));

export const crearReserva = ({ area, fecha, desde, hasta, depto, personas = 1, motivo = '', solicitante = '' }) => {
    const error = validarReserva({ area, fecha, desde, hasta, depto, personas });
    if (error) throw new Error(error);
    const a = areaPorId(area);
    const r = {
        id: siguiente(RESERVAS, 'RS'), area, fecha, desde, hasta, depto: String(depto),
        solicitante: solicitante || responsableDe(depto), personas: Number(personas) || 1, motivo: motivo.trim(),
        costo: a.costo, estado: 'Pendiente', motivoRechazo: '', creada: ahoraTexto(), revisada: null, cargoGrupo: null,
    };
    RESERVAS.unshift(r);
    pushNotificacion({
        titulo: `Reserva por aprobar · Depto ${r.depto}`,
        mensaje: `${a.nombre} el ${isoATexto(fecha)} de ${desde} a ${hasta}${r.motivo ? ` (${r.motivo})` : ''}.`,
        tipo: 'sistema', paraRoles: ['Administrador'], ruta: '/reservas',
    });
    return r;
};

const avisarResidente = (depto, titulo, mensaje, ruta, prioridad = 'Normal') => pushNotificacion({
    titulo, mensaje, tipo: 'sistema', prioridad, paraRoles: ['Residente'], paraDeptos: [String(depto)], ruta,
});

export const aprobarReserva = (id) => {
    const r = RESERVAS.find((x) => x.id === id);
    if (!r || r.estado !== 'Pendiente') throw new Error('La reserva ya fue revisada.');
    const otra = RESERVAS.find((x) => x.id !== id && x.estado === 'Aprobada' && choca(x, r.area, r.fecha, r.desde, r.hasta));
    if (otra) throw new Error(`Choca con la reserva aprobada ${otra.id}.`);
    const a = areaPorId(r.area);
    // Con costo: se cobra en la expensa del mes de la reserva como gasto extra
    if (r.costo > 0) {
        const antes = CARGOS_EXTRA_PENDIENTES.reduce((mx, c) => Math.max(mx, c.grupo), 0);
        const error = registrarCargoExtra({
            periodo: periodoDeIso(r.fecha), deptos: [r.depto],
            descripcion: `Reserva ${a.nombre} ${isoATexto(r.fecha)} (${r.id})`, monto: r.costo,
        });
        if (error) throw new Error(error);
        r.cargoGrupo = antes + 1;
    }
    Object.assign(r, { estado: 'Aprobada', revisada: ahoraTexto() });
    avisarResidente(r.depto, 'Tu reserva fue aprobada',
        `${a.nombre} el ${isoATexto(r.fecha)} de ${r.desde} a ${r.hasta}${r.costo > 0 ? `. Se cobrará Bs ${r.costo} en tu expensa de ${periodoDeIso(r.fecha)}.` : '.'}`,
        '/reservas');
};

export const rechazarReserva = (id, motivo) => {
    const r = RESERVAS.find((x) => x.id === id);
    if (!r || r.estado !== 'Pendiente') throw new Error('La reserva ya fue revisada.');
    if (!String(motivo || '').trim()) throw new Error('Escribe el motivo del rechazo.');
    Object.assign(r, { estado: 'Rechazada', motivoRechazo: motivo.trim(), revisada: ahoraTexto() });
    avisarResidente(r.depto, 'Tu reserva fue rechazada', `${areaPorId(r.area)?.nombre} el ${isoATexto(r.fecha)}: ${r.motivoRechazo}`, '/reservas', 'Alta');
};

// Cancela una reserva pendiente o aprobada (el residente o el administrador).
// Si estaba aprobada con costo y la expensa de ese mes aun no se genero, quita el cargo.
export const cancelarReserva = (id, { por = 'Residente' } = {}, hoy = new Date()) => {
    const r = RESERVAS.find((x) => x.id === id);
    if (!r || !['Pendiente', 'Aprobada'].includes(r.estado)) throw new Error('La reserva no se puede cancelar.');
    const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    if (isoADate(r.fecha) < inicioHoy) throw new Error('La fecha de la reserva ya pasó.');
    let avisoCargo = '';
    if (r.cargoGrupo) {
        const idx = CARGOS_EXTRA_PENDIENTES.findIndex((c) => c.grupo === r.cargoGrupo);
        if (idx >= 0) CARGOS_EXTRA_PENDIENTES.splice(idx, 1);
        else if (EXPENSAS_MOCK.some((e) => e.depto === r.depto && e.periodo === periodoDeIso(r.fecha))) {
            avisoCargo = ' El cargo ya está en la expensa: la administración debe quitarlo de los gastos extras.';
        }
    }
    Object.assign(r, { estado: 'Cancelada', motivoRechazo: `Cancelada por ${por.toLowerCase()}`, revisada: ahoraTexto() });
    if (por !== 'Residente') avisarResidente(r.depto, 'Tu reserva fue cancelada', `${areaPorId(r.area)?.nombre} el ${isoATexto(r.fecha)}.`, '/reservas', 'Alta');
    return avisoCargo;
};

// ------------------------------------------------------------
//  INCIDENTES
// ------------------------------------------------------------
export const CATEGORIAS_INCIDENTE = ['Plomería', 'Electricidad', 'Ascensor', 'Seguridad', 'Limpieza', 'Ruido o convivencia', 'Áreas comunes', 'Otro'];
export const ESTADOS_INCIDENTE = ['Reportado', 'En proceso', 'Resuelto'];
export const PRIORIDADES_INCIDENTE = ['Baja', 'Media', 'Alta'];

// { id, fecha, depto, reportadoPor, categoria, ubicacion, descripcion, prioridad, foto: { name, url } | null,
//   avisar: { tipo: 'admin' | 'todos' | 'piso' | 'deptos', piso, deptos }, deptosAvisados: null (todos) | ['101', ...],
//   estado, asignadoA (id de empleado), historial: [{ fecha, estado, nota, por }] }

// A quien se avisa de un incidente
export const OPCIONES_AVISO = [
    { id: 'admin', nombre: 'Solo a la administración', ayuda: 'Privado: solo lo ven la administración y quien lo reporta.' },
    { id: 'todos', nombre: 'A todo el edificio', ayuda: 'Todos los departamentos lo ven y reciben las actualizaciones.' },
    { id: 'piso', nombre: 'A un piso', ayuda: 'Solo los departamentos de ese piso.' },
    { id: 'deptos', nombre: 'A departamentos elegidos', ayuda: 'Solo los departamentos que marques.' },
];
export const PISOS = () => [...new Set(numerosDepto().map((n) => String(deptoPorNumero(n)?.piso ?? String(n).charAt(0))))].sort();
const deptosDelPiso = (piso) => numerosDepto().filter((n) => String(deptoPorNumero(n)?.piso ?? String(n).charAt(0)) === String(piso));

// null = todo el edificio; [] = nadie mas que quien reporta
const resolverAviso = (avisar = { tipo: 'admin' }) => {
    if (avisar.tipo === 'todos') return null;
    if (avisar.tipo === 'piso') return deptosDelPiso(avisar.piso);
    if (avisar.tipo === 'deptos') return (avisar.deptos || []).map(String);
    return [];
};
export const textoAviso = (inc) => {
    const a = inc.avisar || { tipo: 'admin' };
    if (a.tipo === 'todos') return 'Todo el edificio';
    if (a.tipo === 'piso') return `Piso ${a.piso}`;
    if (a.tipo === 'deptos') return `Deptos ${(a.deptos || []).join(', ')}`;
    return 'Solo administración';
};
// ¿Este depto puede ver el incidente? (lo reporto o se le aviso)
export const incidenteVisiblePara = (inc, depto) => inc.depto === String(depto)
    || inc.deptosAvisados === null || (inc.deptosAvisados || []).includes(String(depto));
// Deptos a notificar: quien reporto + los avisados
const deptosANotificar = (inc) => {
    if (inc.deptosAvisados === null) return null;
    return [...new Set([inc.depto, ...(inc.deptosAvisados || [])].filter(Boolean))];
};
export const INCIDENTES = [
    {
        id: 'IN-0001', fecha: '28/11/2026 19:30', depto: '102', reportadoPor: responsableDe('102'),
        categoria: 'Plomería', ubicacion: 'Baño del depto 102', descripcion: 'Filtración de agua desde el techo del baño, parece venir del depto de arriba.',
        prioridad: 'Alta', foto: null, avisar: { tipo: 'deptos', deptos: ['202'] }, deptosAvisados: ['202'],
        estado: 'En proceso', asignadoA: 'EM-002',
        historial: [
            { fecha: '28/11/2026 19:30', estado: 'Reportado', nota: 'Reporte del residente', por: responsableDe('102') },
            { fecha: '29/11/2026 08:10', estado: 'En proceso', nota: 'Se revisará la cañería del 202 el lunes.', por: 'Administrador' },
        ],
    },
];

export const empleadosActivos = () => EMPLEADOS_MOCK.filter((e) => e.estado === 'Activo');
export const nombreEmpleado = (id) => EMPLEADOS_MOCK.find((e) => e.id === id)?.nombre ?? '';
export const incidentesDe = (depto) => INCIDENTES.filter((i) => incidenteVisiblePara(i, depto));

export const reportarIncidente = ({ depto, categoria, ubicacion, descripcion, prioridad = 'Media', foto = null, reportadoPor = '', avisar = { tipo: 'admin' } }) => {
    if (!categoria) throw new Error('Elige la categoría.');
    if (avisar.tipo === 'piso' && !avisar.piso) throw new Error('Elige el piso al que avisar.');
    if (avisar.tipo === 'deptos' && !(avisar.deptos || []).length) throw new Error('Marca al menos un departamento.');
    if (!String(ubicacion || '').trim()) throw new Error('Indica dónde ocurre.');
    if (String(descripcion || '').trim().length < 10) throw new Error('Describe el problema (al menos 10 caracteres).');
    const fecha = ahoraTexto();
    const quien = reportadoPor || (depto ? responsableDe(depto) : 'Administrador');
    const inc = {
        id: siguiente(INCIDENTES, 'IN'), fecha, depto: depto ? String(depto) : '', reportadoPor: quien,
        categoria, ubicacion: ubicacion.trim(), descripcion: descripcion.trim(), prioridad,
        foto: foto ? { name: foto.name, url: URL.createObjectURL(foto) } : null,
        avisar, deptosAvisados: resolverAviso(avisar),
        estado: 'Reportado', asignadoA: null,
        historial: [{ fecha, estado: 'Reportado', nota: 'Reporte inicial', por: quien }],
    };
    INCIDENTES.unshift(inc);
    // Los deptos avisados (sin contar a quien reporto) reciben el aviso
    const otros = deptosANotificar(inc);
    const avisados = otros === null ? null : otros.filter((d) => d !== inc.depto);
    if (avisados === null || avisados.length) {
        pushNotificacion({
            titulo: `Aviso de incidente: ${categoria}`,
            mensaje: `${inc.ubicacion}: ${inc.descripcion.slice(0, 100)}`,
            tipo: 'sistema', paraRoles: ['Residente'], paraDeptos: avisados, ruta: '/incidentes',
        });
    }
    pushNotificacion({
        titulo: `Incidente nuevo${depto ? ` · Depto ${depto}` : ''}: ${categoria}`,
        mensaje: `${inc.ubicacion}: ${inc.descripcion.slice(0, 100)}`,
        tipo: 'sistema', prioridad: prioridad === 'Alta' ? 'Alta' : 'Normal', paraRoles: ['Administrador'], ruta: '/incidentes',
    });
    return inc;
};

// El administrador asigna, cambia el estado y deja una nota (queda en el historial)
export const actualizarIncidente = (id, { estado, asignadoA, nota = '', por = 'Administrador' }) => {
    const inc = INCIDENTES.find((x) => x.id === id);
    if (!inc) throw new Error('Incidente no encontrado.');
    if (estado === 'Resuelto' && !String(nota).trim()) throw new Error('Explica cómo se resolvió.');
    const cambios = [];
    if (asignadoA !== undefined && asignadoA !== inc.asignadoA) {
        inc.asignadoA = asignadoA || null;
        cambios.push(asignadoA ? `Asignado a ${nombreEmpleado(asignadoA)}` : 'Sin asignar');
    }
    const cambioEstado = estado && estado !== inc.estado;
    if (cambioEstado) inc.estado = estado;
    if (!cambioEstado && cambios.length === 0 && !String(nota).trim()) throw new Error('No hay cambios para guardar.');
    inc.historial.push({ fecha: ahoraTexto(), estado: inc.estado, nota: [...cambios, String(nota).trim()].filter(Boolean).join('. '), por });
    // Se avisa a quien reporto y a los deptos avisados
    const deptos = deptosANotificar(inc);
    if (deptos === null || deptos.length) {
        pushNotificacion({
            titulo: `Incidente ${inc.id} (${inc.categoria}): ${inc.estado}`,
            mensaje: [...cambios, String(nota).trim()].filter(Boolean).join('. ') || `Estado: ${inc.estado}`,
            tipo: 'sistema', paraRoles: ['Residente'], paraDeptos: deptos, ruta: '/incidentes',
        });
    }
};

// Para los filtros de la administracion
export const DEPTOS_FILTRO = () => ['Todos', ...numerosDepto()];
