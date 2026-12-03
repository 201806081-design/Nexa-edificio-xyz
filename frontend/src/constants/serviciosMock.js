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
//  INCIDENTES
//    - El residente reporta: categoria, ubicacion, descripcion y foto opcional.
//    - El administrador lo asigna a un empleado de Personal y cambia el estado
//      (Reportado -> En proceso -> Resuelto) dejando una nota. Cada cambio queda
//      en el historial y se le avisa al residente.
//
//  Datos en memoria (como los demas mocks). PENDIENTE BACKEND: /reservas, /incidentes.
// ============================================================

import { morosos } from './deudasMock';
import { responsableDe, numerosDepto } from './edificioMock';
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
export const AREAS_COMUNES = [
    { id: 'salon', nombre: 'Salón de eventos', capacidad: 40, costo: 150, abre: '08:00', cierra: '23:00', maxHoras: 6, descripcion: 'Mesas, sillas y cocina pequeña. Se entrega limpio.' },
    { id: 'parrillero', nombre: 'Parrillero (terraza)', capacidad: 15, costo: 50, abre: '10:00', cierra: '22:00', maxHoras: 5, descripcion: 'Parrilla, mesón y lavaplatos en la terraza.' },
    { id: 'gimnasio', nombre: 'Gimnasio', capacidad: 6, costo: 0, abre: '06:00', cierra: '22:00', maxHoras: 2, descripcion: 'Sin costo. Máximo 2 horas por reserva.' },
];
export const areaPorId = (id) => AREAS_COMUNES.find((a) => a.id === id) ?? null;

// ------------------------------------------------------------
//  RESERVAS
// ------------------------------------------------------------
// { id, area, fecha (ISO), desde, hasta, depto, solicitante, personas, motivo, costo,
//   estado: 'Pendiente' | 'Aprobada' | 'Rechazada' | 'Cancelada', motivoRechazo,
//   creada, revisada, cargoGrupo }
export const RESERVAS = [
    { id: 'RS-0001', area: 'salon', fecha: '2026-12-19', desde: '18:00', hasta: '23:00', depto: '201', solicitante: responsableDe('201'), personas: 30, motivo: 'Cumpleaños', costo: 150, estado: 'Aprobada', motivoRechazo: '', creada: '25/11/2026 10:12', revisada: '25/11/2026 15:40', cargoGrupo: null },
    { id: 'RS-0002', area: 'parrillero', fecha: '2026-12-13', desde: '12:00', hasta: '16:00', depto: '301', solicitante: responsableDe('301'), personas: 10, motivo: 'Almuerzo familiar', costo: 50, estado: 'Pendiente', motivoRechazo: '', creada: '01/12/2026 09:05', revisada: null, cargoGrupo: null },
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
//   estado, asignadoA (id de empleado), historial: [{ fecha, estado, nota, por }] }
export const INCIDENTES = [
    {
        id: 'IN-0001', fecha: '28/11/2026 19:30', depto: '102', reportadoPor: responsableDe('102'),
        categoria: 'Plomería', ubicacion: 'Baño del depto 102', descripcion: 'Filtración de agua desde el techo del baño, parece venir del depto de arriba.',
        prioridad: 'Alta', foto: null, estado: 'En proceso', asignadoA: 'EM-002',
        historial: [
            { fecha: '28/11/2026 19:30', estado: 'Reportado', nota: 'Reporte del residente', por: responsableDe('102') },
            { fecha: '29/11/2026 08:10', estado: 'En proceso', nota: 'Se revisará la cañería del 202 el lunes.', por: 'Administrador' },
        ],
    },
];

export const empleadosActivos = () => EMPLEADOS_MOCK.filter((e) => e.estado === 'Activo');
export const nombreEmpleado = (id) => EMPLEADOS_MOCK.find((e) => e.id === id)?.nombre ?? '';
export const incidentesDe = (depto) => INCIDENTES.filter((i) => i.depto === String(depto));

export const reportarIncidente = ({ depto, categoria, ubicacion, descripcion, prioridad = 'Media', foto = null, reportadoPor = '' }) => {
    if (!categoria) throw new Error('Elige la categoría.');
    if (!String(ubicacion || '').trim()) throw new Error('Indica dónde ocurre.');
    if (String(descripcion || '').trim().length < 10) throw new Error('Describe el problema (al menos 10 caracteres).');
    const fecha = ahoraTexto();
    const quien = reportadoPor || (depto ? responsableDe(depto) : 'Administrador');
    const inc = {
        id: siguiente(INCIDENTES, 'IN'), fecha, depto: depto ? String(depto) : '', reportadoPor: quien,
        categoria, ubicacion: ubicacion.trim(), descripcion: descripcion.trim(), prioridad,
        foto: foto ? { name: foto.name, url: URL.createObjectURL(foto) } : null,
        estado: 'Reportado', asignadoA: null,
        historial: [{ fecha, estado: 'Reportado', nota: 'Reporte inicial', por: quien }],
    };
    INCIDENTES.unshift(inc);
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
    if (inc.depto) {
        pushNotificacion({
            titulo: `Tu incidente ${inc.id}: ${inc.estado}`,
            mensaje: [...cambios, String(nota).trim()].filter(Boolean).join('. ') || `Estado: ${inc.estado}`,
            tipo: 'sistema', paraRoles: ['Residente'], paraDeptos: [inc.depto], ruta: '/incidentes',
        });
    }
};

// Para los filtros de la administracion
export const DEPTOS_FILTRO = () => ['Todos', ...numerosDepto()];
