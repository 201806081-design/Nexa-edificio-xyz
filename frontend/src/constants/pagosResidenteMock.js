// ============================================================
//  PAGOS CON QR DEL RESIDENTE Y SOLICITUDES DE PLAN DE CUOTAS
//
//  El residente (copropietario o inquilino) paga desde "Mis pagos":
//    1) Genera el QR por el monto que debe y paga desde su banco.
//    2) Presiona "Ya pagué": el pago queda POR CONFIRMAR. Todavia no descuenta
//       la deuda (el dinero no se vio en el banco).
//    3) El administrador lo CONFIRMA en Pagos > Por confirmar (al ver el deposito
//       en el banco) y recien ahi se registra: se aplica a la deuda con la fecha
//       en que pago el residente (asi la mora se calcula a ese dia). O lo RECHAZA
//       con un motivo (no llego el deposito, monto distinto...).
//    Mientras tenga un pago por confirmar no puede generar otro.
//
//  Con deuda VENCIDA el residente paga el total (expensa + mora + multa) o
//  SOLICITA un plan de cuotas: elige cuantas cuotas y la frecuencia y el
//  administrador la aprueba (crea el plan en Crear plan de cuotas) o la rechaza.
//
//  PENDIENTE BACKEND: con la integracion del banco el QR sera dinamico y el
//  banco confirmara el pago solo (sin el paso del administrador).
// ============================================================

import { EXPENSAS_MOCK } from './expensasMock';
import { PAGOS_MOCK } from './pagosMock';
import { calcularDeudas, registrarAbono, round2, fechaDeTexto } from './deudasMock';
import { pagarCuota, planActivoDe, planIncumplidoDe, PLANES_CUOTAS } from './planesCuotasMock';
import { responsableDe, vincularResponsable } from './edificioMock';
import { pushNotificacion } from './notificacionesMock';

const dos = (n) => String(n).padStart(2, '0');
const fechaHoy = (d = new Date()) => `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()}`;
const horaHoy = (d = new Date()) => `${dos(d.getHours())}:${dos(d.getMinutes())}`;

const siguiente = (lista, prefijo) => {
    const nums = lista.map((x) => Number(String(x.id).replace(/\D/g, '')) || 0);
    return `${prefijo}-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, '0')}`;
};

// ------------------------------------------------------------
//  PAGOS POR CONFIRMAR
// ------------------------------------------------------------
// { id, fecha, hora, depto, pagadoPor, concepto: 'Expensas' | 'Cuota', planId, cuotaNumero,
//   periodos, monto, referencia, estado: 'Por confirmar' | 'Confirmado' | 'Rechazado',
//   motivo, pagoRef, revisadoPor, fechaRevision }
export const PAGOS_QR = [];

export const ESTADOS_PAGO_QR = ['Por confirmar', 'Confirmado', 'Rechazado'];

export const pagosQrDe = (depto) => PAGOS_QR.filter((p) => p.depto === String(depto));
export const pagoQrPendienteDe = (depto) => PAGOS_QR.find((p) => p.depto === String(depto) && p.estado === 'Por confirmar') ?? null;
export const pagosPorConfirmar = () => PAGOS_QR.filter((p) => p.estado === 'Por confirmar');

// Lo que el residente puede pagar hoy desde Mis pagos.
//   - Con un plan de cuotas activo: la siguiente cuota.
//   - Sin plan: sus deudas cobrables (con el agua registrada). Si alguna esta vencida
//     se paga el total; si ninguna vencio puede elegir que periodos pagar.
export const situacionResidente = (depto, hoy = new Date()) => {
    const deudas = calcularDeudas({ hoy }).filter((d) => d.depto === String(depto));
    const cobrables = deudas.filter((d) => d.cobrable);
    const plan = planActivoDe(depto, hoy);
    return {
        deudas,
        cobrables,
        total: round2(cobrables.reduce((s, d) => s + d.pendiente, 0)),
        hayVencida: cobrables.some((d) => d.vencida),
        plan,
        planIncumplido: planIncumplidoDe(depto, hoy),
        pendienteQr: pagoQrPendienteDe(depto),
        solicitud: solicitudPendienteDe(depto),
    };
};

// El residente avisa que pago con el QR. Devuelve el pago por confirmar.
export const registrarPagoQr = ({ depto, monto, referencia, concepto = 'Expensas', planId = null, cuotaNumero = null, periodos = [], pagadoPor = '' }) => {
    if (pagoQrPendienteDe(depto)) throw new Error('Ya tienes un pago por confirmar. Espera a que el administrador lo revise.');
    const valor = round2(monto);
    if (!(valor > 0)) throw new Error('El monto a pagar debe ser mayor a 0.');
    const ahora = new Date();
    const pago = {
        id: siguiente(PAGOS_QR, 'QR'),
        fecha: fechaHoy(ahora), hora: horaHoy(ahora),
        depto: String(depto),
        pagadoPor: pagadoPor || responsableDe(depto),
        concepto, planId, cuotaNumero, periodos,
        monto: valor, referencia,
        estado: 'Por confirmar', motivo: '', pagoRef: null,
    };
    PAGOS_QR.unshift(pago);
    pushNotificacion({
        titulo: `Pago QR por confirmar · Depto ${depto}`,
        mensaje: `${pago.pagadoPor} pagó Bs ${valor.toFixed(2)} (${concepto === 'Cuota' ? `cuota ${cuotaNumero} del plan ${planId}` : periodos.join(', ')}). Confirma el depósito en el banco.`,
        tipo: 'sistema', paraRoles: ['Administrador'], ruta: '/finanzas/pagos',
    });
    return pago;
};

// Aplica un pago de expensas a las deudas cobrables del depto, de la mas antigua a la mas
// reciente (o solo a los periodos elegidos), con la fecha en que pago el residente.
// Crea la fila del pago en PAGOS_MOCK (historial de Pagos, Caja y bancos, Estado de cuenta).
const aplicarPagoExpensas = (qr) => {
    const hoy = fechaDeTexto(qr.fecha) ?? new Date();
    let deudas = calcularDeudas({ hoy }).filter((d) => d.depto === qr.depto && d.cobrable);
    if (qr.periodos?.length) {
        const elegidas = deudas.filter((d) => qr.periodos.includes(d.periodo));
        if (elegidas.length) deudas = elegidas;
    }
    let restante = round2(qr.monto);
    const composicion = [];
    const aplicados = [];
    deudas.forEach((d) => {
        if (restante <= 0.005) return;
        const aplicar = round2(Math.min(d.pendiente, restante));
        if (aplicar <= 0) return;
        composicion.push({
            periodo: d.periodo, tipo: d.tipo, base: d.base, agua: d.agua,
            m3Agua: EXPENSAS_MOCK.find((e) => e.id === d.expensaId)?.m3 ?? null,
            mora: d.interes, mesesMora: d.meses, total: d.deudaActual, pagadoAntes: d.pagado,
        });
        aplicados.push({ expensaId: d.expensaId, aplicar, periodo: d.periodo });
        restante = round2(restante - aplicar);
    });
    aplicados.forEach((a) => {
        const exp = EXPENSAS_MOCK.find((e) => e.id === a.expensaId);
        if (exp) registrarAbono(exp, a.aplicar, qr.fecha);
    });
    const saldo = round2(calcularDeudas().filter((d) => d.depto === qr.depto && d.cobrable).reduce((s, d) => s + d.pendiente, 0));
    const pago = vincularResponsable({
        id: siguiente(PAGOS_MOCK, 'PG'),
        fecha: qr.fecha, depto: qr.depto, tipoDepto: deudas[0]?.tipo,
        pagadoPor: qr.pagadoPor, medio: 'QR', referencia: qr.referencia,
        periodoAplicado: aplicados.map((a) => a.periodo).join(' / '),
        monto: qr.monto, creditoAplicado: 0, total: qr.monto,
        saldoPosterior: saldo,
        estado: saldo > 0 ? 'Parcial' : 'Completo',
        composicion,
    });
    PAGOS_MOCK.unshift(pago);
    return pago;
};

// El administrador confirma que el deposito llego: se registra el pago.
export const confirmarPagoQr = (id, { por = 'Administrador' } = {}) => {
    const qr = PAGOS_QR.find((p) => p.id === id);
    if (!qr || qr.estado !== 'Por confirmar') throw new Error('El pago ya fue revisado.');
    let pago;
    if (qr.concepto === 'Cuota') {
        ({ pago } = pagarCuota(qr.planId, { medio: 'QR', referencia: qr.referencia, pagadoPor: qr.pagadoPor }, fechaDeTexto(qr.fecha) ?? new Date()));
    } else {
        pago = aplicarPagoExpensas(qr);
    }
    Object.assign(qr, { estado: 'Confirmado', pagoRef: pago.id, revisadoPor: por, fechaRevision: fechaHoy() });
    pushNotificacion({
        titulo: 'Tu pago fue confirmado',
        mensaje: `El administrador confirmó tu pago QR de Bs ${qr.monto.toFixed(2)} (recibo ${pago.id}).`,
        tipo: 'sistema', paraRoles: ['Residente'], paraDeptos: [qr.depto], ruta: '/finanzas/mis-pagos',
    });
    return pago;
};

// El administrador rechaza el pago (no llego el deposito, monto distinto...)
export const rechazarPagoQr = (id, motivo, { por = 'Administrador' } = {}) => {
    const qr = PAGOS_QR.find((p) => p.id === id);
    if (!qr || qr.estado !== 'Por confirmar') throw new Error('El pago ya fue revisado.');
    if (!String(motivo || '').trim()) throw new Error('Escribe el motivo del rechazo.');
    Object.assign(qr, { estado: 'Rechazado', motivo: motivo.trim(), revisadoPor: por, fechaRevision: fechaHoy() });
    pushNotificacion({
        titulo: 'Tu pago QR fue rechazado',
        mensaje: `Pago de Bs ${qr.monto.toFixed(2)}: ${qr.motivo}`,
        tipo: 'sistema', prioridad: 'Alta', paraRoles: ['Residente'], paraDeptos: [qr.depto], ruta: '/finanzas/mis-pagos',
    });
};

// ------------------------------------------------------------
//  SOLICITUDES DE PLAN DE CUOTAS
// ------------------------------------------------------------
// { id, fecha, depto, solicitante, frecuencia, nCuotas, observacion, deuda,
//   estado: 'Pendiente' | 'Aprobada' | 'Rechazada', motivo, planId, fechaRevision }
export const SOLICITUDES_PLAN = [];

export const solicitudesDe = (depto) => SOLICITUDES_PLAN.filter((s) => s.depto === String(depto));
export const solicitudPendienteDe = (depto) => SOLICITUDES_PLAN.find((s) => s.depto === String(depto) && s.estado === 'Pendiente') ?? null;
export const solicitudesPendientes = () => SOLICITUDES_PLAN.filter((s) => s.estado === 'Pendiente');

export const solicitarPlan = ({ depto, frecuencia, nCuotas, observacion = '', solicitante = '' }) => {
    if (solicitudPendienteDe(depto)) throw new Error('Ya tienes una solicitud de plan pendiente.');
    if (planActivoDe(depto)) throw new Error('Ya tienes un plan de cuotas activo.');
    if (planIncumplidoDe(depto)) throw new Error('Incumpliste un plan de cuotas: debes pagar el total de la deuda.');
    const deuda = situacionResidente(depto).total;
    if (!(deuda > 0)) throw new Error('No tienes deudas para un plan de cuotas.');
    const s = {
        id: siguiente(SOLICITUDES_PLAN, 'SP'),
        fecha: fechaHoy(), depto: String(depto),
        solicitante: solicitante || responsableDe(depto),
        frecuencia, nCuotas: Number(nCuotas), observacion: observacion.trim(), deuda,
        estado: 'Pendiente', motivo: '', planId: null,
    };
    SOLICITUDES_PLAN.unshift(s);
    pushNotificacion({
        titulo: `Solicitud de plan de cuotas · Depto ${depto}`,
        mensaje: `${s.solicitante} solicita ${s.nCuotas} cuotas (${frecuencia.toLowerCase()}) para su deuda de Bs ${deuda.toFixed(2)}.`,
        tipo: 'sistema', paraRoles: ['Administrador'], ruta: '/finanzas/pagos',
    });
    return s;
};

// Se llama al crear el plan desde una solicitud (Crear plan de cuotas)
export const aprobarSolicitud = (id, planId) => {
    const s = SOLICITUDES_PLAN.find((x) => x.id === id);
    if (!s) return;
    Object.assign(s, { estado: 'Aprobada', planId, fechaRevision: fechaHoy() });
    const plan = PLANES_CUOTAS.find((p) => p.id === planId);
    pushNotificacion({
        titulo: 'Tu plan de cuotas fue aprobado',
        mensaje: `Plan ${planId}: ${plan?.nCuotas ?? s.nCuotas} cuotas (${(plan?.frecuencia ?? s.frecuencia).toLowerCase()}). Paga cada cuota desde Mis pagos.`,
        tipo: 'sistema', paraRoles: ['Residente'], paraDeptos: [s.depto], ruta: '/finanzas/mis-pagos',
    });
};

export const rechazarSolicitud = (id, motivo) => {
    const s = SOLICITUDES_PLAN.find((x) => x.id === id);
    if (!s || s.estado !== 'Pendiente') throw new Error('La solicitud ya fue revisada.');
    if (!String(motivo || '').trim()) throw new Error('Escribe el motivo del rechazo.');
    Object.assign(s, { estado: 'Rechazada', motivo: motivo.trim(), fechaRevision: fechaHoy() });
    pushNotificacion({
        titulo: 'Tu solicitud de plan de cuotas fue rechazada',
        mensaje: s.motivo,
        tipo: 'sistema', prioridad: 'Alta', paraRoles: ['Residente'], paraDeptos: [s.depto], ruta: '/finanzas/mis-pagos',
    });
};
