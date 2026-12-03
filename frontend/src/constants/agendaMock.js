// ============================================================
//  AGENDA / CALENDARIO DEL EDIFICIO
//
//  Junta en un solo calendario las fechas que YA existen en el sistema (no se
//  copian: se leen en vivo de cada modulo) mas los eventos que registra la
//  administracion (asambleas, reuniones de directorio, eventos):
//    - Vencimiento de expensas      (dia de vencimiento configurado)
//    - Generar expensas del mes     (dia 1, solo administracion)
//    - Cuotas de planes de cuotas   (fecha de cada cuota sin pagar)
//    - Reservas de areas comunes    (pendientes y aprobadas)
//    - Mantenimientos programados   (los que afectan a residentes se les muestran)
//    - Comunicados programados      (solo administracion)
//
//  El residente ve: eventos para todos, vencimientos, SUS cuotas, SUS reservas
//  y los mantenimientos que le afectan. Nada de otros departamentos.
// ============================================================

import { diaVencimiento } from './deudasMock';
import { PLANES_CUOTAS, estadoDe } from './planesCuotasMock';
import { RESERVAS, areaPorId } from './serviciosMock';
import { MANTENIMIENTOS, responsableTexto } from './mantenimientoMock';
import { COMUNICADOS_MOCK } from './comunicadosMock';
import { pushNotificacion } from './notificacionesMock';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const dos = (n) => String(n).padStart(2, '0');
const isoDe = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
const textoAIso = (t) => { const [d, m, a] = String(t || '').split('/'); return a ? `${a}-${dos(m)}-${dos(d)}` : ''; };
export const isoATexto = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

export const TIPOS_EVENTO = {
    vencimiento: { nombre: 'Vencimiento de expensas', color: '#D9534F' },
    expensas: { nombre: 'Generar expensas', color: '#8E6DD1' },
    cuota: { nombre: 'Cuota de plan', color: '#B6802A' },
    reserva: { nombre: 'Reserva', color: '#2E9D78' },
    mantenimiento: { nombre: 'Mantenimiento', color: '#5B6B7A' },
    comunicado: { nombre: 'Comunicado programado', color: '#338FC4' },
    evento: { nombre: 'Evento / reunión', color: '#1F5F8B' },
};

// ------------------------------------------------------------
//  EVENTOS PROPIOS (los registra la administracion)
// ------------------------------------------------------------
export const CATEGORIAS_EVENTO = ['Asamblea', 'Reunión de directorio', 'Evento del edificio', 'Otro'];
// visibilidad: 'Todos' (residentes incluidos) | 'Administración' (personal, directorio)
export const EVENTOS_AGENDA = [
    { id: 'EV-0001', titulo: 'Reunión de directorio', categoria: 'Reunión de directorio', fecha: '2026-12-10', hora: '18:30', lugar: 'Administración', descripcion: 'Revisión de morosidad y presupuesto 2027.', visibilidad: 'Administración' },
    { id: 'EV-0002', titulo: 'Asamblea ordinaria de copropietarios', categoria: 'Asamblea', fecha: '2026-12-18', hora: '19:00', lugar: 'Salón de eventos', descripcion: 'Rendición de cuentas del año y elección del directorio 2027.', visibilidad: 'Todos' },
];

export const guardarEvento = (datos, { avisar = false } = {}) => {
    const titulo = String(datos.titulo || '').trim();
    if (!titulo) return 'Escribe el título.';
    if (!datos.fecha) return 'Elige la fecha.';
    const limpio = {
        titulo, categoria: datos.categoria || 'Otro', fecha: datos.fecha, hora: datos.hora || '',
        lugar: String(datos.lugar || '').trim(), descripcion: String(datos.descripcion || '').trim(),
        visibilidad: datos.visibilidad === 'Administración' ? 'Administración' : 'Todos',
    };
    const existente = datos.id ? EVENTOS_AGENDA.find((e) => e.id === datos.id) : null;
    if (existente) Object.assign(existente, limpio);
    else {
        const nums = EVENTOS_AGENDA.map((e) => Number(e.id.replace(/\D/g, '')) || 0);
        EVENTOS_AGENDA.push({ id: `EV-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, '0')}`, ...limpio });
    }
    if (avisar) {
        pushNotificacion({
            titulo: `${limpio.categoria}: ${titulo}`,
            mensaje: `${isoATexto(limpio.fecha)}${limpio.hora ? ` a las ${limpio.hora}` : ''}${limpio.lugar ? ` · ${limpio.lugar}` : ''}. ${limpio.descripcion}`.trim(),
            tipo: 'sistema',
            paraRoles: limpio.visibilidad === 'Todos' ? ['Administrador', 'Directorio', 'Consulta', 'Residente'] : ['Administrador', 'Directorio', 'Consulta'],
            ruta: '/agenda',
        });
    }
    return null;
};

export const eliminarEvento = (id) => {
    const i = EVENTOS_AGENDA.findIndex((e) => e.id === id);
    if (i >= 0) EVENTOS_AGENDA.splice(i, 1);
};

// ------------------------------------------------------------
//  EVENTOS DE UN MES (o rango)
//  ev = { id, fecha (ISO), hora, tipo, titulo, detalle, editable, ruta }
// ------------------------------------------------------------
export const eventosEnRango = (desdeIso, hastaIso, { rol, depto } = {}) => {
    const esResidente = rol === 'Residente';
    const esAdmin = rol === 'Administrador';
    const dentro = (iso) => iso && iso >= desdeIso && iso <= hastaIso;
    const lista = [];

    // Eventos propios
    EVENTOS_AGENDA.filter((e) => dentro(e.fecha) && (!esResidente || e.visibilidad === 'Todos')).forEach((e) => lista.push({
        id: e.id, fecha: e.fecha, hora: e.hora, tipo: 'evento', titulo: e.titulo,
        detalle: [e.categoria, e.lugar, e.descripcion].filter(Boolean).join(' · '),
        visibilidad: e.visibilidad, editable: esAdmin, original: e,
    }));

    // Vencimiento de expensas y generacion (por cada mes del rango)
    const d = new Date(Number(desdeIso.slice(0, 4)), Number(desdeIso.slice(5, 7)) - 1, 1);
    const fin = new Date(Number(hastaIso.slice(0, 4)), Number(hastaIso.slice(5, 7)) - 1, 1);
    const dia = diaVencimiento();
    while (d <= fin) {
        const anterior = new Date(d.getFullYear(), d.getMonth() - 1, 1);
        const periodo = `${MESES[anterior.getMonth()]} ${anterior.getFullYear()}`;
        const venc = dia === 'ultimo' ? new Date(d.getFullYear(), d.getMonth() + 1, 0) : new Date(d.getFullYear(), d.getMonth(), dia);
        if (dentro(isoDe(venc)) && anterior >= new Date(2026, 9, 1)) {
            lista.push({ id: `VE-${isoDe(venc)}`, fecha: isoDe(venc), tipo: 'vencimiento', titulo: `Vencen las expensas de ${periodo}`, detalle: 'Desde el día siguiente corre la mora.', ruta: esResidente ? '/finanzas/mis-pagos' : '/finanzas/mora' });
        }
        if (!esResidente && dentro(isoDe(d)) && anterior >= new Date(2026, 9, 1)) {
            lista.push({ id: `GE-${isoDe(d)}`, fecha: isoDe(d), tipo: 'expensas', titulo: `Generar expensas de ${periodo}`, detalle: 'Y registrar el agua de cada departamento.', ruta: '/finanzas/expensas' });
        }
        d.setMonth(d.getMonth() + 1);
    }

    // Cuotas de planes activos
    PLANES_CUOTAS.filter((p) => estadoDe(p) === 'Activo' && (!esResidente || p.depto === String(depto))).forEach((p) => {
        p.cuotas.filter((c) => !c.fechaPago && dentro(textoAIso(c.vence))).forEach((c) => lista.push({
            id: `CU-${p.id}-${c.numero}`, fecha: textoAIso(c.vence), tipo: 'cuota',
            titulo: esResidente ? `Cuota ${c.numero} de tu plan ${p.id}` : `Cuota ${c.numero}/${p.nCuotas} · Depto ${p.depto}`,
            detalle: `Plan ${p.id}`, ruta: esResidente ? '/finanzas/mis-pagos' : '/finanzas/pagos',
        }));
    });

    // Reservas
    RESERVAS.filter((r) => ['Pendiente', 'Aprobada'].includes(r.estado) && dentro(r.fecha) && (!esResidente || r.depto === String(depto))).forEach((r) => lista.push({
        id: r.id, fecha: r.fecha, hora: r.desde, tipo: 'reserva',
        titulo: `${areaPorId(r.area)?.nombre ?? 'Área'}${esResidente ? '' : ` · Depto ${r.depto}`}`,
        detalle: `${r.desde} a ${r.hasta} · ${r.estado}${r.motivo ? ` · ${r.motivo}` : ''}`, ruta: '/reservas',
    }));

    // Mantenimientos (al residente solo los que le afectan)
    MANTENIMIENTOS.filter((m) => m.activo && dentro(m.proximaFecha) && (!esResidente || m.afectaResidentes)).forEach((m) => lista.push({
        id: m.id, fecha: m.proximaFecha, tipo: 'mantenimiento', titulo: m.titulo,
        detalle: esResidente ? (m.aviso || 'Trabajo de mantenimiento en el edificio.') : `${responsableTexto(m)}${m.aviso ? ` · ${m.aviso}` : ''}`,
        ruta: esResidente ? null : '/mantenimiento',
    }));

    // Comunicados programados (administracion)
    if (!esResidente) {
        COMUNICADOS_MOCK.filter((c) => c.estado === 'Programado' && c.fechaProgramada).forEach((c) => {
            const f = new Date(c.fechaProgramada);
            if (!dentro(isoDe(f))) return;
            lista.push({ id: c.id, fecha: isoDe(f), hora: `${dos(f.getHours())}:${dos(f.getMinutes())}`, tipo: 'comunicado', titulo: c.titulo, detalle: 'Se envía automáticamente.', ruta: '/comunicados/enviados' });
        });
    }

    return lista.sort((a, b) => (a.fecha + (a.hora || '00:00')).localeCompare(b.fecha + (b.hora || '00:00')));
};

export const eventosDelMes = (anio, mes, opts) => {
    const desde = `${anio}-${dos(mes + 1)}-01`;
    const hasta = isoDe(new Date(anio, mes + 1, 0));
    return eventosEnRango(desde, hasta, opts);
};
