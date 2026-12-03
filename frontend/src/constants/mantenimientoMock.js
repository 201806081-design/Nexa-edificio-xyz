// ============================================================
//  MANTENIMIENTO E INVENTARIO (US4.3)
//
//  INVENTARIO: bienes del edificio (equipos, seguridad, herramientas, mobiliario)
//  e insumos (limpieza). Cada item tiene estado de conservacion y cantidad; los
//  insumos tienen stock minimo y avisan cuando quedan pocos. Las entradas y
//  salidas quedan registradas.
//
//  MANTENIMIENTOS: plan de mantenimiento de los equipos (preventivo, con
//  frecuencia) y trabajos correctivos. Al registrar que se hizo:
//    - queda en el historial del mantenimiento,
//    - se calcula la proxima fecha segun la frecuencia,
//    - si tuvo costo, se registra el GASTO en Ingresos y gastos (categoria
//      Mantenimiento): asi aparece en Caja y bancos, Flujo de caja y reportes.
//  Si el trabajo afecta a los residentes (ej. corte de agua) se ve en su Agenda.
//
//  Datos de prueba coherentes con el sistema: la reparacion del ascensor
//  (03/10/2026, MOV-2026-10-003) y el mantenimiento de la bomba de agua
//  (11/10/2026, MOV-2026-10-012) ya estan en Ingresos y gastos.
//  PENDIENTE BACKEND: /inventario, /mantenimientos.
// ============================================================

import { MOVIMIENTOS_LISTA, cuentaPorMedio } from './movimientosMock';
import { EMPLEADOS_MOCK } from './personalMock';

const dos = (n) => String(n).padStart(2, '0');
const hoyTexto = (d = new Date()) => `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()}`;
export const isoATexto = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const isoADate = (iso) => { const [a, m, d] = String(iso).split('-').map(Number); return new Date(a, m - 1, d); };
const dateAIso = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
const siguiente = (lista, prefijo) => {
    const nums = lista.map((x) => Number(String(x.id).replace(/\D/g, '')) || 0);
    return `${prefijo}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, '0')}`;
};
const inicioDia = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// ------------------------------------------------------------
//  INVENTARIO
// ------------------------------------------------------------
export const CATEGORIAS_INVENTARIO = ['Equipos', 'Seguridad', 'Herramientas', 'Mobiliario', 'Insumos de limpieza'];
export const ESTADOS_BIEN = ['Bueno', 'Regular', 'Malo', 'Fuera de servicio'];
export const esInsumo = (item) => item?.categoria === 'Insumos de limpieza';

// movimientos: [{ fecha, tipo: 'Alta' | 'Entrada' | 'Salida' | 'Ajuste', cantidad, motivo, por }]
const item = (id, nombre, categoria, ubicacion, cantidad, unidad, estado, fechaAlta, valor, extra = {}) => ({
    id, nombre, categoria, ubicacion, cantidad, unidad, estado, fechaAlta, valor,
    stockMinimo: 0, notas: '', ...extra,
    movimientos: [{ fecha: fechaAlta, tipo: 'Alta', cantidad, motivo: 'Registro inicial', por: 'Administrador' }],
});

export const INVENTARIO = [
    item('IV-0001', 'Ascensor', 'Equipos', 'Hall principal', 1, 'unidad', 'Bueno', '01/10/2026', 85000, { notas: 'Reparado el 03/10/2026 (MOV-2026-10-003).' }),
    item('IV-0002', 'Bomba de agua', 'Equipos', 'Sótano - cuarto de máquinas', 1, 'unidad', 'Regular', '01/10/2026', 6500, { notas: 'Hace ruido al arrancar; revisar en el próximo mantenimiento.' }),
    item('IV-0003', 'Tanque de agua', 'Equipos', 'Azotea', 1, 'unidad', 'Bueno', '01/10/2026', 9000),
    item('IV-0004', 'Portón eléctrico', 'Equipos', 'Ingreso vehicular', 1, 'unidad', 'Bueno', '01/10/2026', 7200),
    item('IV-0005', 'Extintores PQS 6 kg', 'Seguridad', 'Un extintor por piso y sótano', 4, 'unidades', 'Bueno', '01/10/2026', 1600),
    item('IV-0006', 'Cámaras de seguridad', 'Seguridad', 'Ingresos, pasillos y parqueo', 8, 'unidades', 'Bueno', '01/10/2026', 5600),
    item('IV-0007', 'Escalera de aluminio', 'Herramientas', 'Depósito', 1, 'unidad', 'Bueno', '01/10/2026', 650),
    item('IV-0008', 'Caja de herramientas', 'Herramientas', 'Depósito', 1, 'unidad', 'Regular', '01/10/2026', 400),
    item('IV-0009', 'Mesas plegables', 'Mobiliario', 'Salón de eventos', 10, 'unidades', 'Bueno', '01/10/2026', 2500),
    item('IV-0010', 'Sillas', 'Mobiliario', 'Salón de eventos', 40, 'unidades', 'Bueno', '01/10/2026', 3200),
    item('IV-0011', 'Parrilla', 'Mobiliario', 'Parrillero (terraza)', 1, 'unidad', 'Bueno', '01/10/2026', 1800),
    item('IV-0012', 'Detergente', 'Insumos de limpieza', 'Depósito', 4, 'bidones', 'Bueno', '01/10/2026', 240, { stockMinimo: 3 }),
    item('IV-0013', 'Lavandina', 'Insumos de limpieza', 'Depósito', 2, 'bidones', 'Bueno', '01/10/2026', 90, { stockMinimo: 3 }),
    item('IV-0014', 'Bolsas de basura', 'Insumos de limpieza', 'Depósito', 18, 'paquetes', 'Bueno', '01/10/2026', 270, { stockMinimo: 10 }),
];

export const itemPorId = (id) => INVENTARIO.find((i) => i.id === id) ?? null;
export const stockBajo = (i) => esInsumo(i) && i.cantidad <= (i.stockMinimo || 0);
export const itemsConAlerta = () => INVENTARIO.filter((i) => stockBajo(i) || ['Malo', 'Fuera de servicio'].includes(i.estado));

// Guarda un bien (nuevo si no trae id). Devuelve un mensaje de error o null.
export const guardarItem = (datos, por = 'Administrador') => {
    const nombre = String(datos.nombre || '').trim();
    if (!nombre) return 'Escribe el nombre.';
    if (!CATEGORIAS_INVENTARIO.includes(datos.categoria)) return 'Elige la categoría.';
    if (!(Number(datos.cantidad) >= 0)) return 'La cantidad no puede ser negativa.';
    if (Number(datos.valor) < 0) return 'El valor no puede ser negativo.';
    const limpio = {
        nombre, categoria: datos.categoria, ubicacion: String(datos.ubicacion || '').trim(),
        unidad: String(datos.unidad || 'unidad').trim(), estado: datos.estado || 'Bueno',
        valor: Number(datos.valor) || 0, stockMinimo: Number(datos.stockMinimo) || 0, notas: String(datos.notas || '').trim(),
    };
    const existente = datos.id ? itemPorId(datos.id) : null;
    if (existente) {
        const dif = Number(datos.cantidad) - existente.cantidad;
        Object.assign(existente, limpio);
        if (dif !== 0) {
            existente.cantidad = Number(datos.cantidad);
            existente.movimientos.push({ fecha: hoyTexto(), tipo: 'Ajuste', cantidad: dif, motivo: 'Corrección de cantidad', por });
        }
        return null;
    }
    const fecha = hoyTexto();
    INVENTARIO.push({
        id: siguiente(INVENTARIO, 'IV'), ...limpio, cantidad: Number(datos.cantidad), fechaAlta: fecha,
        movimientos: [{ fecha, tipo: 'Alta', cantidad: Number(datos.cantidad), motivo: 'Registro inicial', por }],
    });
    return null;
};

// Entrada (compra/reposicion) o salida (uso, baja) de unidades
export const moverStock = (id, { tipo, cantidad, motivo, por = 'Administrador' }) => {
    const i = itemPorId(id);
    if (!i) return 'No se encontró el bien.';
    const n = Number(cantidad);
    if (!(n > 0)) return 'La cantidad debe ser mayor a 0.';
    if (!String(motivo || '').trim()) return 'Escribe el motivo.';
    if (tipo === 'Salida' && n > i.cantidad) return `Solo hay ${i.cantidad} ${i.unidad}.`;
    i.cantidad += tipo === 'Salida' ? -n : n;
    i.movimientos.push({ fecha: hoyTexto(), tipo, cantidad: tipo === 'Salida' ? -n : n, motivo: motivo.trim(), por });
    return null;
};

export const eliminarItem = (id) => {
    if (MANTENIMIENTOS.some((m) => m.equipoId === id && m.activo)) return 'Tiene un plan de mantenimiento activo: desactívalo primero.';
    const k = INVENTARIO.findIndex((i) => i.id === id);
    if (k >= 0) INVENTARIO.splice(k, 1);
    return null;
};

// ------------------------------------------------------------
//  MANTENIMIENTOS
// ------------------------------------------------------------
export const FRECUENCIAS_MANT = ['Única vez', 'Mensual', 'Trimestral', 'Semestral', 'Anual'];
const MESES_FREC = { Mensual: 1, Trimestral: 3, Semestral: 6, Anual: 12 };
export const TIPOS_MANT = ['Preventivo', 'Correctivo'];

// { id, titulo, equipoId, tipo, frecuencia, proximaFecha (ISO | null), responsable: { tipo: 'personal' | 'proveedor', empleadoId, nombre },
//   costoEstimado, afectaResidentes, aviso, activo, historial: [{ fecha, descripcion, costo, movimiento, por }] }
export const MANTENIMIENTOS = [
    {
        id: 'MT-0001', titulo: 'Mantenimiento del ascensor', equipoId: 'IV-0001', tipo: 'Preventivo', frecuencia: 'Mensual',
        proximaFecha: '2026-12-05', responsable: { tipo: 'proveedor', nombre: 'Ascensores Andinos SRL' }, costoEstimado: 350,
        afectaResidentes: true, aviso: 'El ascensor estará fuera de servicio de 08:00 a 12:00.', activo: true,
        historial: [
            { fecha: '03/10/2026', descripcion: 'Reparación del ascensor (correctivo)', costo: 3000, movimiento: 'MOV-2026-10-003', por: 'Administrador' },
            { fecha: '10/11/2026', descripcion: 'Mantenimiento preventivo mensual', costo: 0, movimiento: null, por: 'Administrador' },
        ],
    },
    {
        id: 'MT-0002', titulo: 'Mantenimiento de la bomba de agua', equipoId: 'IV-0002', tipo: 'Preventivo', frecuencia: 'Trimestral',
        proximaFecha: '2027-01-11', responsable: { tipo: 'personal', empleadoId: 'EM-004' }, costoEstimado: 450,
        afectaResidentes: false, aviso: '', activo: true,
        historial: [{ fecha: '11/10/2026', descripcion: 'Mantenimiento bomba de agua', costo: 450, movimiento: 'MOV-2026-10-012', por: 'Administrador' }],
    },
    {
        id: 'MT-0003', titulo: 'Limpieza del tanque de agua', equipoId: 'IV-0003', tipo: 'Preventivo', frecuencia: 'Semestral',
        proximaFecha: '2026-12-12', responsable: { tipo: 'proveedor', nombre: 'Aquaclean' }, costoEstimado: 600,
        afectaResidentes: true, aviso: 'Corte de agua de 08:00 a 14:00. Guarden agua con anticipación.', activo: true, historial: [],
    },
    {
        id: 'MT-0004', titulo: 'Revisión del portón eléctrico', equipoId: 'IV-0004', tipo: 'Preventivo', frecuencia: 'Mensual',
        proximaFecha: '2026-11-28', responsable: { tipo: 'personal', empleadoId: 'EM-004' }, costoEstimado: 0,
        afectaResidentes: false, aviso: '', activo: true, historial: [],
    },
    {
        id: 'MT-0005', titulo: 'Recarga de extintores', equipoId: 'IV-0005', tipo: 'Preventivo', frecuencia: 'Anual',
        proximaFecha: '2027-01-15', responsable: { tipo: 'proveedor', nombre: 'Extintores Cochabamba' }, costoEstimado: 480,
        afectaResidentes: false, aviso: '', activo: true, historial: [],
    },
    {
        id: 'MT-0006', titulo: 'Fumigación de áreas comunes', equipoId: null, tipo: 'Preventivo', frecuencia: 'Trimestral',
        proximaFecha: '2027-02-13', responsable: { tipo: 'proveedor', nombre: 'Fumigaciones del Valle' }, costoEstimado: 0,
        afectaResidentes: true, aviso: 'Fumigación de 08:00 a 10:00 con productos no tóxicos.', activo: true,
        historial: [{ fecha: '13/11/2026', descripcion: 'Fumigación de áreas comunes (comunicado CO-0001)', costo: 0, movimiento: null, por: 'Administrador' }],
    },
];

export const mantenimientoPorId = (id) => MANTENIMIENTOS.find((m) => m.id === id) ?? null;
export const responsableTexto = (m) => (m.responsable?.tipo === 'personal'
    ? (EMPLEADOS_MOCK.find((e) => e.id === m.responsable.empleadoId)?.nombre ?? 'Personal')
    : (m.responsable?.nombre || 'Sin responsable'));

// 'Vencido' (paso la fecha sin hacerse) | 'Próximo' (7 dias o menos) | 'Programado' | 'Completado' | 'Inactivo'
export const estadoMant = (m, hoy = new Date()) => {
    if (!m.activo) return 'Inactivo';
    if (!m.proximaFecha) return 'Completado';
    const dias = Math.round((isoADate(m.proximaFecha) - inicioDia(hoy)) / 86400000);
    if (dias < 0) return 'Vencido';
    if (dias <= 7) return 'Próximo';
    return 'Programado';
};
export const diasPara = (m, hoy = new Date()) => (m.proximaFecha ? Math.round((isoADate(m.proximaFecha) - inicioDia(hoy)) / 86400000) : null);

export const guardarMantenimiento = (datos) => {
    const titulo = String(datos.titulo || '').trim();
    if (!titulo) return 'Escribe qué mantenimiento es.';
    if (!FRECUENCIAS_MANT.includes(datos.frecuencia)) return 'Elige la frecuencia.';
    if (!datos.proximaFecha) return 'Elige la fecha.';
    if (datos.responsable?.tipo === 'personal' && !datos.responsable.empleadoId) return 'Elige a quién del personal.';
    if (datos.responsable?.tipo === 'proveedor' && !String(datos.responsable.nombre || '').trim()) return 'Escribe el nombre del proveedor.';
    if (Number(datos.costoEstimado) < 0) return 'El costo no puede ser negativo.';
    const limpio = {
        titulo, equipoId: datos.equipoId || null, tipo: datos.tipo || 'Preventivo', frecuencia: datos.frecuencia,
        proximaFecha: datos.proximaFecha, costoEstimado: Number(datos.costoEstimado) || 0,
        responsable: datos.responsable?.tipo === 'personal'
            ? { tipo: 'personal', empleadoId: datos.responsable.empleadoId }
            : { tipo: 'proveedor', nombre: String(datos.responsable?.nombre || '').trim() },
        afectaResidentes: !!datos.afectaResidentes, aviso: String(datos.aviso || '').trim(), activo: datos.activo !== false,
    };
    const existente = datos.id ? mantenimientoPorId(datos.id) : null;
    if (existente) Object.assign(existente, limpio);
    else MANTENIMIENTOS.unshift({ id: siguiente(MANTENIMIENTOS, 'MT'), ...limpio, historial: [] });
    return null;
};

const sumarMeses = (iso, meses) => {
    const d = isoADate(iso);
    return dateAIso(new Date(d.getFullYear(), d.getMonth() + meses, d.getDate()));
};

// Registra que el mantenimiento se hizo. Si tuvo costo y se pide, crea el gasto en
// Ingresos y gastos (categoria Mantenimiento). Devuelve { error } o { movimiento }.
export const registrarRealizado = (id, { fecha, descripcion, costo = 0, registrarGasto = true, medio = 'Efectivo', referencia = '', estadoEquipo = '', por = 'Administrador' }) => {
    const m = mantenimientoPorId(id);
    if (!m) return { error: 'Mantenimiento no encontrado.' };
    if (!fecha) return { error: 'Elige la fecha en que se hizo.' };
    if (isoADate(fecha) > inicioDia()) return { error: 'La fecha no puede ser futura.' };
    if (!String(descripcion || '').trim()) return { error: 'Describe qué se hizo.' };
    const monto = Math.round((Number(costo) || 0) * 100) / 100;
    if (monto < 0) return { error: 'El costo no puede ser negativo.' };
    if (registrarGasto && monto > 0 && medio !== 'Efectivo' && !String(referencia).trim()) return { error: 'Escribe la referencia del pago.' };

    let movimiento = null;
    if (registrarGasto && monto > 0) {
        const codigo = `MOV-${fecha.slice(0, 7)}-${String(MOVIMIENTOS_LISTA.length + 1).padStart(3, '0')}`;
        movimiento = {
            id: Date.now(), fecha: isoATexto(fecha), tipo: 'Gasto', categoria: 'Mantenimiento',
            descripcion: `${m.titulo}: ${descripcion.trim()}`, monto,
            medio, cuenta: cuentaPorMedio(medio), referencia: String(referencia).trim(),
            comprobante: 'Sin comprobante', codigo, origen: { tipo: 'mantenimiento', id: m.id },
        };
        MOVIMIENTOS_LISTA.unshift(movimiento);
    }
    m.historial.unshift({ fecha: isoATexto(fecha), descripcion: descripcion.trim(), costo: monto, movimiento: movimiento?.codigo ?? null, por });
    // Proxima fecha: la fecha en que se hizo + la frecuencia (una sola vez: queda completado)
    m.proximaFecha = MESES_FREC[m.frecuencia] ? sumarMeses(fecha, MESES_FREC[m.frecuencia]) : null;
    if (estadoEquipo && m.equipoId) {
        const eq = itemPorId(m.equipoId);
        if (eq) eq.estado = estadoEquipo;
    }
    return { movimiento };
};

// Mantenimientos que vencen en el rango (para la Agenda)
export const mantenimientosEnRango = (desde, hasta) => MANTENIMIENTOS
    .filter((m) => m.activo && m.proximaFecha)
    .filter((m) => { const d = isoADate(m.proximaFecha); return d >= desde && d <= hasta; });
