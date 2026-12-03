// Mock de comunicados del edificio (HU-CO-01).
// Los destinatarios se derivan de otros mocks (DEPARTAMENTOS_ACTIVOS, EXPENSAS_MOCK,
// EMPLEADOS_MOCK) para que no haya datos inventados ni inconsistencias con el resto
// del sistema: "Morosos" es el conteo real de deptos con expensas no pagadas,
// "Personal del edificio" es el conteo real de empleados activos, etc.

import { DEPARTAMENTOS_ACTIVOS } from './expensasMock';
import { EMPLEADOS_MOCK } from './personalMock';
// Morosos = calculo unico de deudas (deudasMock), el mismo de "Mora e intereses".
// Si alguien paga su deuda vencida, sale del grupo; si vence otra expensa, entra sola.
import { morosos } from './deudasMock';
import { deptoPorNumero } from './edificioMock';
import { pushNotificacion } from './notificacionesMock';

// Helper: IDs unicos de deptos con mora vigente (reconsulta el array cada vez).
const deptosConMora = () => morosos();

// Deptos agrupados por piso, segun el piso registrado en Unidades: { '1': [...], '2': [...] }
const deptosPorPiso = () => {
    const grupos = {};
    DEPARTAMENTOS_ACTIVOS.forEach((d) => {
        const piso = String(deptoPorNumero(d.id)?.piso ?? String(d.id).charAt(0));
        (grupos[piso] = grupos[piso] || []).push(d);
    });
    return Object.fromEntries(Object.entries(grupos).sort(([a], [b]) => Number(a) - Number(b)));
};

export const PRIORIDADES = ['Normal', 'Importante', 'Urgente'];

export const ESTADOS_COMUNICADO = ['Todos', 'Enviado', 'Programado', 'Fallido'];

// Canales de envio (app, correo y WhatsApp) y su estado tecnico.
// 'disponible'       -> seleccionable Y funcional en el mock (solo 'app' por ahora).
// 'pendiente-backend' -> seleccionable pero no envia nada real; el backend lo integrara.
// 'no configurado'   -> deshabilitado.
export const CANALES = [
    { id: 'app', nombre: 'Notificacion en la aplicacion', estado: 'disponible', etiqueta: 'App' },
    { id: 'correo', nombre: 'Correo electronico', estado: 'pendiente-backend', etiqueta: 'Correo' },
    { id: 'whatsapp', nombre: 'WhatsApp', estado: 'pendiente-backend', etiqueta: 'WhatsApp' },
];
export const canalPorId = (id) => CANALES.find((c) => c.id === id);
// Solo 'disponible' es seleccionable (hoy = app). Correo y WhatsApp quedan deshabilitados
// visualmente hasta que el backend los integre.
export const canalEstaDisponible = (id) => canalPorId(id)?.estado === 'disponible';

// Usuarios del sistema (los que se loguean y reciben notificaciones in-app).
// Hoy solo esta el usuario 1; cuando el backend este integrado esto vendra de la API.
export const USUARIOS_SISTEMA = [
    { id: 'U-01', nombre: 'Usuario 1', rol: 'Administrador', depto: null },
];

// Grupos de destinatarios DERIVADOS de los mocks compartidos. Cada vez que se llama
// reconsulta los arrays actuales, asi los conteos reflejan los cambios reales
// (ej. si se pagan todas las moras, el grupo "Morosos" baja a 0).
export const gruposDestinatarios = () => {
    const porPiso = deptosPorPiso();
    const morososIds = deptosConMora();
    const morososDeptos = DEPARTAMENTOS_ACTIVOS.filter((d) => morososIds.includes(d.id));

    return [
        { id: 'todos', etiqueta: 'Todos los copropietarios', count: DEPARTAMENTOS_ACTIVOS.length, descripcion: `Envia a los ${DEPARTAMENTOS_ACTIVOS.length} departamentos del edificio` },
        // Un grupo por cada piso que exista en el edificio (si se agrega el piso 4, aparece solo)
        ...Object.entries(porPiso).map(([piso, deptos]) => ({
            id: `piso-${piso}`, etiqueta: `Piso ${piso}`, count: deptos.length, descripcion: `Deptos ${deptos.map((d) => d.id).join(', ')}`,
        })),
        { id: 'morosos', etiqueta: 'Morosos', count: morososDeptos.length, descripcion: morososDeptos.length ? `Deptos ${morososDeptos.map((d) => d.id).join(', ')}` : 'Sin morosos este periodo' },
        { id: 'personal', etiqueta: 'Personal del edificio', count: EMPLEADOS_MOCK.filter((e) => e.estado === 'Activo').length, descripcion: 'Empleados activos del edificio' },
        { id: 'directorio', etiqueta: 'Directorio', count: 1, descripcion: 'Miembros del directorio' },
        { id: 'admins', etiqueta: 'Administradores del sistema', count: USUARIOS_SISTEMA.filter((u) => u.rol === 'Administrador').length, descripcion: 'Usuarios con rol Administrador del sistema' },
    ];
};
export const grupoPorId = (id) => gruposDestinatarios().find((g) => g.id === id);

// Personas del grupo (para el selector granular con checkboxes).
// Devuelve {id, nombre, detalle} de cada persona del grupo.
export const personasDeGrupo = (grupoId) => {
    const copropietariosMap = (d) => ({ id: d.id, nombre: `Depto ${d.id} - ${d.responsable}`, detalle: `Tipo ${d.tipo}` });
    switch (grupoId) {
        case 'todos': return DEPARTAMENTOS_ACTIVOS.map(copropietariosMap);
        case 'morosos': {
            const morososIds = deptosConMora();
            return DEPARTAMENTOS_ACTIVOS.filter((d) => morososIds.includes(d.id)).map(copropietariosMap);
        }
        case 'personal':
            return EMPLEADOS_MOCK.filter((e) => e.estado === 'Activo').map((e) => ({
                id: e.id, nombre: e.nombre, detalle: e.cargo,
            }));
        case 'directorio':
            return [{ id: 'DIR-01', nombre: 'Presidente del directorio', detalle: 'Directorio' }];
        case 'admins':
            return USUARIOS_SISTEMA.filter((u) => u.rol === 'Administrador').map((u) => ({
                id: u.id, nombre: u.nombre, detalle: 'Administrador',
            }));
        default:
            if (String(grupoId).startsWith('piso-')) {
                return (deptosPorPiso()[String(grupoId).slice(5)] || []).map(copropietariosMap);
            }
            return [];
    }
};

// Mapa grupo -> criterio de notificacion (roles / deptos del usuario logueado).
// Si matchea, la notificacion aparece en la campanita de ese usuario.
export const criterioNotificacionDelGrupo = (grupoId, destinatariosEspecificos = []) => {
    const esPersonalizado = destinatariosEspecificos.length > 0;
    switch (grupoId) {
        case 'todos':
            return { roles: ['Administrador', 'Directorio', 'Consulta', 'Residente'], deptos: esPersonalizado ? destinatariosEspecificos : null };
        case 'morosos': {
            const personas = personasDeGrupo(grupoId);
            const deptos = esPersonalizado ? destinatariosEspecificos : personas.map((p) => p.id);
            return { roles: ['Residente'], deptos };
        }
        case 'personal': return { roles: [] }; // empleados no se loguean -> no reciben campanita
        case 'directorio': return { roles: ['Directorio'] };
        case 'admins': return { roles: ['Administrador'] };
        default:
            if (String(grupoId).startsWith('piso-')) {
                const deptos = esPersonalizado ? destinatariosEspecificos : personasDeGrupo(grupoId).map((p) => p.id);
                return { roles: ['Residente'], deptos };
            }
            return { roles: [] };
    }
};

// ------------------------------------------------------------
//  RECEPCION (residentes, requisito 12.3)
// ------------------------------------------------------------
// Grupos que llegan a copropietarios e inquilinos
const esGrupoDeResidentes = (id) => id === 'todos' || id === 'morosos' || String(id).startsWith('piso-');

// Deptos que reciben un comunicado: null = todos los deptos, [] = ninguno
export const deptosDelComunicado = (c) => {
    if (!esGrupoDeResidentes(c.destinatarioId)) return [];
    if (Array.isArray(c.deptosDestino) || c.deptosDestino === null) return c.deptosDestino;
    if (c.destinatariosEspecificos?.length) return c.destinatariosEspecificos.map(String);
    if (c.destinatarioId === 'todos') return null;
    return personasDeGrupo(c.destinatarioId).map((p) => String(p.id));
};

// Comunicados enviados que le llegaron a un depto, del mas reciente al mas antiguo
export const comunicadosDeDepto = (depto) => COMUNICADOS_MOCK.filter((c) => {
    if (c.estado !== 'Enviado') return false;
    const deptos = deptosDelComunicado(c);
    return deptos === null || deptos.includes(String(depto));
});

// Leidos por usuario (en este navegador, mientras no hay backend)
const CLAVE_LEIDOS = 'nexa.comunicadosLeidos';
const leidos = () => {
    try { return JSON.parse(localStorage.getItem(CLAVE_LEIDOS) || '{}') || {}; } catch { return {}; }
};
export const comunicadoLeido = (comunicadoId, usuarioId) => (leidos()[usuarioId] || []).includes(comunicadoId);
export const marcarComunicadoLeido = (comunicadoId, usuarioId) => {
    const mapa = leidos();
    const lista = new Set(mapa[usuarioId] || []);
    lista.add(comunicadoId);
    try { localStorage.setItem(CLAVE_LEIDOS, JSON.stringify({ ...mapa, [usuarioId]: [...lista] })); } catch { /* sin almacenamiento */ }
};

// Comunicados del mes (3 semillas base; las pruebas las agrega el equipo via UI).
// Orden: primero el mas reciente, el programado al final.
export const COMUNICADOS_MOCK = [
    {
        id: 'CO-0003', fecha: '03/11/2026 09:15', titulo: 'Mantenimiento del ascensor',
        mensaje: 'Estimados copropietarios, el ascensor estara fuera de servicio el 10 de noviembre de 08:00 a 12:00 por mantenimiento preventivo. Gracias por su comprension.',
        destinatarioId: 'todos', destinatariosEspecificos: [], canalesIds: ['app'],
        prioridad: 'Importante', entregados: 9, totalDestinatarios: 9,
        estado: 'Enviado', adjunto: null, autor: 'Administrador',
    },
    {
        id: 'CO-0002', fecha: '01/11/2026 12:00', titulo: 'Expensas de octubre disponibles',
        mensaje: 'Estimados copropietarios, ya estan generadas las expensas de octubre. Vencen el 10 de noviembre; despues de esa fecha se aplicara el interes por mora.',
        destinatarioId: 'todos', destinatariosEspecificos: [], canalesIds: ['app'],
        prioridad: 'Importante', entregados: 9, totalDestinatarios: 9,
        estado: 'Enviado', adjunto: null, autor: 'Administrador',
    },
    {
        id: 'CO-0001', fecha: '12/11/2026 08:00', titulo: 'Fumigacion de areas comunes',
        mensaje: 'Se realizara fumigacion de areas comunes el 13 de noviembre de 08:00 a 10:00. No se preocupen, se usan productos no toxicos.',
        destinatarioId: 'todos', destinatariosEspecificos: [], canalesIds: ['app'],
        prioridad: 'Normal', entregados: null, totalDestinatarios: 9,
        estado: 'Programado', adjunto: null, autor: 'Administrador',
        fechaProgramada: new Date('2026-11-12T08:00:00').toISOString(),
    },
];

// Borradores (funcionalidad "Guardar borrador" real).
export const BORRADORES_MOCK = [];

// ----- Helpers de mutacion -----

const siguienteCodigo = () => {
    const nums = COMUNICADOS_MOCK
        .map((c) => Number(String(c.id).replace(/\D/g, '')) || 0);
    const next = (nums.length ? Math.max(...nums) : 0) + 1;
    return `CO-${String(next).padStart(4, '0')}`;
};

const fechaBonitaDesde = (d = new Date()) => {
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

// Guarda el adjunto como objeto {name, type, file} si vino un File, o null.
// El File vive en memoria mientras la pagina este abierta (se pierde si recargan),
// lo cual es suficiente para la demo; con backend el file se sube a storage.
const empaquetarAdjunto = (adjunto) => {
    if (!adjunto) return null;
    if (typeof adjunto === 'string') return { name: adjunto, type: null, file: null };
    if ('file' in adjunto && !(adjunto instanceof Blob)) return adjunto; // ya empaquetado
    return { name: adjunto.name, type: adjunto.type || null, file: adjunto };
};

// Envia un comunicado: lo agrega al historial y dispara notificaciones in-app.
export const enviarComunicado = ({ titulo, mensaje, destinatarioId, destinatariosEspecificos, canalesIds, prioridad, adjunto, autor = 'Administrador' }) => {
    const id = siguienteCodigo();
    const grupo = grupoPorId(destinatarioId);
    const total = destinatariosEspecificos?.length > 0 ? destinatariosEspecificos.length : (grupo?.count ?? 0);

    const comunicado = {
        id, fecha: fechaBonitaDesde(), titulo, mensaje,
        destinatarioId, destinatariosEspecificos: destinatariosEspecificos || [],
        canalesIds, prioridad,
        entregados: total, totalDestinatarios: total,
        estado: 'Enviado', adjunto: empaquetarAdjunto(adjunto), autor,
    };
    // Deptos que lo reciben, fijados al enviar (los morosos de HOY, no los de mañana)
    comunicado.deptosDestino = deptosDelComunicado(comunicado);
    COMUNICADOS_MOCK.unshift(comunicado);

    // Si el canal 'app' esta elegido, pusheamos notificacion para los destinatarios.
    if (canalesIds.includes('app')) {
        const criterio = criterioNotificacionDelGrupo(destinatarioId, destinatariosEspecificos);
        pushNotificacion({
            titulo: `Nuevo comunicado: ${titulo}`,
            mensaje: mensaje.slice(0, 120) + (mensaje.length > 120 ? '...' : ''),
            prioridad, comunicadoId: id,
            paraRoles: criterio.roles, paraDeptos: criterio.deptos,
            ruta: '/comunicados',
        });
    }
    return comunicado;
};

// Programa un comunicado para enviarse en fechaProgramada (ISO string).
export const programarComunicado = (data) => {
    const id = siguienteCodigo();
    const grupo = grupoPorId(data.destinatarioId);
    const total = data.destinatariosEspecificos?.length > 0 ? data.destinatariosEspecificos.length : (grupo?.count ?? 0);
    const comunicado = {
        id,
        fecha: fechaBonitaDesde(new Date(data.fechaProgramada)),
        titulo: data.titulo, mensaje: data.mensaje,
        destinatarioId: data.destinatarioId,
        destinatariosEspecificos: data.destinatariosEspecificos || [],
        canalesIds: data.canalesIds, prioridad: data.prioridad,
        entregados: null, totalDestinatarios: total,
        estado: 'Programado', adjunto: empaquetarAdjunto(data.adjunto), autor: data.autor ?? 'Administrador',
        fechaProgramada: data.fechaProgramada,
    };
    COMUNICADOS_MOCK.unshift(comunicado);
    return comunicado;
};

// Busca comunicados programados cuya fecha ya paso y los dispara.
// Se llama desde el hook useNotificaciones cada ~10s.
export const procesarProgramadosVencidos = () => {
    const ahora = Date.now();
    let disparados = 0;
    COMUNICADOS_MOCK.forEach((c) => {
        if (c.estado === 'Programado' && c.fechaProgramada) {
            const t = new Date(c.fechaProgramada).getTime();
            if (t <= ahora) {
                c.estado = 'Enviado';
                c.entregados = c.totalDestinatarios;
                c.fecha = fechaBonitaDesde();
                c.deptosDestino = deptosDelComunicado(c);
                if (c.canalesIds.includes('app')) {
                    const criterio = criterioNotificacionDelGrupo(c.destinatarioId, c.destinatariosEspecificos);
                    pushNotificacion({
                        titulo: `Comunicado programado enviado: ${c.titulo}`,
                        mensaje: c.mensaje.slice(0, 120) + (c.mensaje.length > 120 ? '...' : ''),
                        prioridad: c.prioridad, comunicadoId: c.id,
                        paraRoles: criterio.roles, paraDeptos: criterio.deptos,
                        ruta: '/comunicados',
                    });
                }
                disparados++;
            }
        }
    });
    return disparados;
};

// ----- Borradores -----

// Codigo del siguiente borrador: el mayor + 1 (no la cantidad, para que al borrar
// uno no se repita un codigo y se sobrescriba otro borrador).
const siguienteCodigoBorrador = () => {
    const nums = BORRADORES_MOCK.map((b) => Number(String(b.id).replace(/\D/g, '')) || 0);
    return `BR-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, '0')}`;
};

// Guarda TODO lo que tiene el formulario (incluidos el QR, el adjunto y la
// programacion), para que al retomar el borrador quede exactamente igual.
export const guardarBorrador = ({
    id, titulo, mensaje, destinatarioId, destinatariosEspecificos, canalesIds, prioridad, adjunto,
    qrData = '', qrTitulo = '', programarAhora = 'ahora', fechaProgramada = '',
}) => {
    const data = {
        id: id ?? siguienteCodigoBorrador(),
        titulo, mensaje, destinatarioId,
        destinatariosEspecificos: destinatariosEspecificos || [],
        canalesIds, prioridad, adjunto: empaquetarAdjunto(adjunto),
        qrData, qrTitulo, programarAhora, fechaProgramada,
        fechaGuardado: fechaBonitaDesde(),
    };
    const idx = BORRADORES_MOCK.findIndex((b) => b.id === data.id);
    if (idx >= 0) BORRADORES_MOCK[idx] = data;
    else BORRADORES_MOCK.unshift(data);
    return data;
};
export const eliminarBorrador = (id) => {
    const idx = BORRADORES_MOCK.findIndex((b) => b.id === id);
    if (idx >= 0) BORRADORES_MOCK.splice(idx, 1);
};

// Resumen reactivo: se calcula desde el array para que si se agregan comunicados
// desde la UI, los numeros de arriba se actualicen al toque.
export const calcularResumenComunicados = () => {
    const enviadosOParciales = COMUNICADOS_MOCK.filter((c) => c.entregados != null);
    const totalEntregados = enviadosOParciales.reduce((s, c) => s + (c.entregados || 0), 0);
    const totalDestin = enviadosOParciales.reduce((s, c) => s + (c.totalDestinatarios || 0), 0);
    return {
        enviados: COMUNICADOS_MOCK.filter((c) => c.estado === 'Enviado').length,
        programados: COMUNICADOS_MOCK.filter((c) => c.estado === 'Programado').length,
        fallidos: COMUNICADOS_MOCK.filter((c) => c.estado === 'Fallido').length,
        // Compatibilidad con llamadas anteriores
        porcentajeEntrega: totalDestin > 0 ? Math.round((totalEntregados / totalDestin) * 100) : 0,
        pendientesOFallidos: COMUNICADOS_MOCK.filter((c) => c.estado === 'Fallido').length,
        destinatariosAlcanzados: totalEntregados,
    };
};