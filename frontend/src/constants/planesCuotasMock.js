// ============================================================
//  PLANES DE CUOTAS (requisito 5.2: pagos parciales en cuotas)
//
//  Un depto con deuda acumulada (ej. Bs 1.000) la paga en n cuotas
//  (configurable), mensuales o semanales, aparte de las expensas que
//  se siguen generando cada mes (esas se pagan normal en Registrar pago).
//
//  Al crear el plan se toman TODAS las deudas cobrables del depto
//  (con su mora hasta hoy) y se marcan con e.plan = { id, congeladaHasta, limite }.
//
//  Cada cuota tiene su fecha: si pasa la fecha de una cuota sin pagarla, el plan
//  se CANCELA SOLO (se calcula con la fecha del sistema). Lo que falta vuelve a
//  ser deuda normal y la mora se recalcula completa (ver deudasMock). Las cuotas ya
//  pagadas siguen descontando la deuda; el administrador las transfiere a
//  "Pagos y anticipos" (transferirCuotas) y queda registrado quien, cuando y por que.
//
//  Interes durante el plan (lo elige el administrador):
//    - Congelado (por defecto): la deuda queda fija el dia del plan.
//      Cuotas iguales. Si una cuota se paga tarde, esa cuota lleva un
//      recargo con la regla de mora vigente (porcentaje o monto fijo).
//    - Sigue corriendo: la mora sigue calculandose con la regla de
//      siempre (porcentaje o monto fijo, simple o compuesto, sobre la
//      deuda total o solo sobre lo que falta, dia de vencimiento). Al
//      crear el plan se SIMULA esa mora hasta la ultima cuota y se fijan
//      cuotas iguales con el interes incluido. Si paga antes o despues de
//      las fechas, la ultima cuota ajusta la diferencia.
//
//  Pagar una cuota crea una fila en PAGOS_MOCK (entra al flujo de caja,
//  Caja y bancos, Estado de cuenta) y abona a las expensas del plan,
//  de la mas antigua a la mas reciente.
//  PENDIENTE BACKEND: /api/financiero/planes-cuotas
// ============================================================

import { EXPENSAS_MOCK } from './expensasMock';
import { PAGOS_MOCK } from './pagosMock';
import { calcularDeudas, situacionExpensa, registrarAbono, round2, periodoKey, fechaDeTexto } from './deudasMock';
import { CONFIG_MORA, montoConMora } from './moraMock';
export { CONFIG_MORA };
import { responsableDe, vincularResponsable } from './edificioMock';

export const FRECUENCIAS = { MENSUAL: 'Mensual', SEMANAL: 'Semanal' };
export const MODOS_INTERES = { CONGELADO: 'congelado', CONTINUA: 'continua' };
export const TEXTO_MODO_INTERES = {
    [MODOS_INTERES.CONGELADO]: 'Interes congelado',
    [MODOS_INTERES.CONTINUA]: 'Interes sigue corriendo',
};
export const AYUDA_MODO_INTERES = {
    [MODOS_INTERES.CONGELADO]: 'La deuda queda fija hoy y las cuotas son iguales. Si una cuota no se paga hasta su fecha, el plan se cancela y los intereses vuelven a correr (se recalculan completos).',
    [MODOS_INTERES.CONTINUA]: 'La mora sigue con la regla de Configurar mora. Se calcula el interes hasta la ultima cuota y las cuotas quedan iguales con ese interes incluido. Si una cuota no se paga hasta su fecha, el plan se cancela.',
};
export const LIMITES_CUOTAS = { min: 2, max: 24 };

export const PLANES_CUOTAS = [];

// ------------------------------------------------------------
//  Fechas
// ------------------------------------------------------------
const dos = (n) => String(n).padStart(2, '0');
export const fechaTexto = (d) => `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()}`;
const inicioDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// Fecha de la cuota k (0 = primera). Mensual: mismo dia de cada mes (o el ultimo si no existe).
export const fechaCuota = (primera, frecuencia, k) => {
    if (frecuencia === FRECUENCIAS.SEMANAL) {
        return new Date(primera.getFullYear(), primera.getMonth(), primera.getDate() + 7 * k);
    }
    const ultimoDia = new Date(primera.getFullYear(), primera.getMonth() + k + 1, 0).getDate();
    return new Date(primera.getFullYear(), primera.getMonth() + k, Math.min(primera.getDate(), ultimoDia));
};

// Primera cuota sugerida: dentro de un mes o de una semana
export const primeraCuotaSugerida = (frecuencia, hoy = new Date()) => fechaCuota(inicioDia(hoy), frecuencia, 1);

// Meses de atraso de una cuota: desde el dia siguiente a su vencimiento, uno por cada mes o fraccion
const mesesDeAtraso = (vence, hoy) => {
    const dias = Math.floor((inicioDia(hoy) - inicioDia(vence)) / 86400000);
    return dias > 0 ? Math.floor((dias - 1) / 30) + 1 : 0;
};

// Reparte un total en n montos iguales; la ultima cuota ajusta los centavos
export const repartir = (total, n) => {
    const cantidad = Math.max(1, Number(n) || 1);
    const cuota = Math.floor((total / cantidad) * 100) / 100;
    return Array.from({ length: cantidad }, (_, i) => (i === cantidad - 1 ? round2(total - cuota * (cantidad - 1)) : cuota));
};

// Calendario para la vista previa al crear el plan
export const calendarioCuotas = ({ total, nCuotas, primera, frecuencia }) => repartir(total, nCuotas)
    .map((monto, k) => ({ numero: k + 1, vence: fechaTexto(fechaCuota(primera, frecuencia, k)), monto }));

// ------------------------------------------------------------
//  Proyeccion del interes (plan con interes que sigue corriendo)
// ------------------------------------------------------------
const clonar = (e) => ({ ...e, abonos: [...(e.abonos || [])], plan: undefined });
const pendienteDe = (exps, hoy) => round2(exps.reduce((s, e) => s + situacionExpensa(e, { hoy }).pendiente, 0));

// Abona un monto a las expensas, de la mas antigua a la mas reciente
const abonar = (exps, monto, fecha, alAplicar) => {
    let restante = round2(monto);
    exps.forEach((e) => {
        if (restante <= 0.005) return;
        const pend = situacionExpensa(e, { hoy: fechaDeTexto(fecha) }).pendiente;
        if (pend <= 0) return;
        const aplicar = round2(Math.min(pend, restante));
        alAplicar?.(e, aplicar);
        registrarAbono(e, aplicar, fecha);
        restante = round2(restante - aplicar);
    });
};

// Simula el plan pagando "cuota" en cada fecha (la ultima paga todo lo que quede)
const simular = (expensas, fechas, cuota, hoy) => {
    const clones = expensas.map(clonar);
    let saldoPrevio = pendienteDe(clones, hoy);
    return fechas.map((d, k) => {
        const saldo = pendienteDe(clones, d);
        const interes = round2(Math.max(0, saldo - saldoPrevio));
        const monto = k === fechas.length - 1 ? saldo : round2(Math.min(cuota, saldo));
        abonar(clones, monto, fechaTexto(d));
        saldoPrevio = round2(saldo - monto);
        return { numero: k + 1, vence: fechaTexto(d), interes, monto, saldoDespues: saldoPrevio };
    });
};

const expensasParaPlan = (depto, hoy) => deudasParaPlan(depto, hoy)
    .map((d) => EXPENSAS_MOCK.find((e) => e.id === d.expensaId))
    .filter(Boolean);

// Calendario de un plan nuevo. Con interes congelado: deuda / n.
// Con interes corriendo: cuotas iguales que cubren la deuda mas la mora que se generaria
// pagando cada cuota en su fecha (se busca la cuota con biseccion sobre la simulacion).
// Devuelve { filas: [{ numero, vence, interes, monto, saldoDespues }], deuda, interes, total }
export const proyectarPlan = ({ depto, nCuotas, primera, frecuencia, modoInteres }, hoy = new Date()) => {
    const expensas = expensasParaPlan(depto, hoy);
    const deuda = pendienteDe(expensas, hoy);
    const n = Math.max(1, Number(nCuotas) || 1);
    const fechas = Array.from({ length: n }, (_, k) => fechaCuota(primera, frecuencia, k));
    let filas;
    if (modoInteres === MODOS_INTERES.CONTINUA) {
        let lo = deuda / n;
        let hi = Math.max(lo, simular(expensas, fechas, 0, hoy).at(-1).monto);
        for (let i = 0; i < 40 && hi - lo > 0.001; i++) {
            const mid = (lo + hi) / 2;
            if (simular(expensas, fechas, mid, hoy).at(-1).monto > mid) lo = mid; else hi = mid;
        }
        filas = simular(expensas, fechas, Math.ceil(hi * 100) / 100, hoy);
    } else {
        let saldo = deuda;
        filas = repartir(deuda, n).map((monto, k) => {
            saldo = round2(saldo - monto);
            return { numero: k + 1, vence: fechaTexto(fechas[k]), interes: 0, monto, saldoDespues: saldo };
        });
    }
    const interes = round2(filas.reduce((s, f) => s + f.interes, 0));
    return { filas, deuda, interes, total: round2(deuda + interes) };
};

// ------------------------------------------------------------
//  Consultas
// ------------------------------------------------------------
// Estado de hoy: un plan activo con una cuota que paso su fecha sin pagarse esta Cancelado
const finDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
// Proxima cuota que falta pagar (la que "toca")
export const proximaCuotaDe = (plan) => plan.cuotas.find((c) => !c.fechaPago) ?? null;
// Cuota que no se pago a tiempo (cancela el plan) o null
export const cuotaIncumplida = (plan, hoy = new Date()) => {
    const c = proximaCuotaDe(plan);
    const vence = c ? fechaDeTexto(c.vence) : null;
    return c && vence && hoy > finDia(vence) ? c : null;
};
export const estadoDe = (plan, hoy = new Date()) => {
    if (plan.estado !== 'Activo') return plan.estado;
    return cuotaIncumplida(plan, hoy) ? 'Cancelado' : 'Activo';
};
// Las expensas del plan guardan la fecha de la proxima cuota (asi la deuda sabe cuando se cancela)
const marcarProximaCuota = (plan) => {
    const vence = proximaCuotaDe(plan)?.vence ?? null;
    EXPENSAS_MOCK.forEach((e) => { if (e.plan?.id === plan.id) e.plan.limite = vence; });
};

export const planActivoDe = (depto, hoy = new Date()) => PLANES_CUOTAS
    .find((p) => p.depto === String(depto) && estadoDe(p, hoy) === 'Activo') ?? null;

// Plan que el depto incumplio y cuya deuda todavia no pago: mientras exista, no puede sacar otro plan
export const planIncumplidoDe = (depto, hoy = new Date()) => PLANES_CUOTAS.find((p) => p.depto === String(depto)
    && estadoDe(p, hoy) === 'Cancelado'
    && p.expensaIds.some((id) => {
        const e = EXPENSAS_MOCK.find((x) => x.id === id);
        return e && situacionExpensa(e, { hoy }).pendiente >= 0.01;
    })) ?? null;

// Deudas que pueden entrar a un plan: cobrables (con el agua registrada) y que no esten en otro plan
export const deudasParaPlan = (depto, hoy = new Date()) => calcularDeudas({ hoy })
    .filter((d) => d.depto === String(depto) && d.cobrable)
    .sort((a, b) => periodoKey(a.periodo) - periodoKey(b.periodo));

const expensasDe = (plan) => plan.expensaIds
    .map((id) => EXPENSAS_MOCK.find((e) => e.id === id))
    .filter(Boolean)
    .sort((a, b) => periodoKey(a.periodo) - periodoKey(b.periodo));

// Lo que falta pagar del plan hoy (sin recargos de cuotas atrasadas)
export const saldoPlan = (plan, hoy = new Date()) => round2(expensasDe(plan)
    .reduce((s, e) => s + situacionExpensa(e, { hoy }).pendiente, 0));

// Cuotas con su estado de hoy: { numero, vence, monto, recargo, aPagar, estado, mesesAtraso, pagado, fechaPago, pagoRef }
export const cuotasDelPlan = (plan, hoy = new Date(), config = CONFIG_MORA) => {
    const pendientes = plan.cuotas.filter((c) => !c.fechaPago);
    const estadoPlan = estadoDe(plan, hoy);
    const saldo = estadoPlan === 'Activo' ? saldoPlan(plan, hoy) : 0;
    // Montos de las cuotas que faltan: suman exactamente el saldo del plan
    // Interes corriendo: las cuotas quedaron fijas con el interes estimado; la ultima paga lo que quede hoy.
    // Interes congelado: la ultima ajusta los centavos para cerrar el saldo exacto.
    const montosPendientes = plan.modoInteres === MODOS_INTERES.CONTINUA
        ? pendientes.map((c, i) => (i === pendientes.length - 1 ? (pendientes.length === 1 ? saldo : c.monto) : Math.min(c.monto, saldo)))
        : pendientes.map((c, i) => (i === pendientes.length - 1
            ? round2(saldo - pendientes.slice(0, -1).reduce((s, x) => s + x.monto, 0))
            : c.monto));

    let iPend = 0;
    return plan.cuotas.map((c) => {
        if (c.fechaPago) {
            return { ...c, aPagar: 0, estado: 'Pagada', mesesAtraso: 0 };
        }
        const monto = Math.max(0, montosPendientes[iPend++] ?? 0);
        const vence = fechaDeTexto(c.vence);
        const meses = estadoPlan === 'Activo' ? mesesDeAtraso(vence, hoy) : 0;
        // Recargo por atraso solo con interes congelado (si el interes sigue corriendo ya esta en el saldo)
        const recargo = plan.modoInteres === MODOS_INTERES.CONGELADO && meses > 0
            ? round2(montoConMora(monto, meses, config) - monto)
            : 0;
        let estado = 'Pendiente';
        if (estadoPlan === 'Anulado') estado = 'Anulada';
        else if (estadoPlan === 'Cancelado') estado = 'No pagada';
        else if (meses > 0) estado = 'Vencida';
        const vigente = estadoPlan === 'Activo';
        return { ...c, monto: vigente ? monto : c.monto, recargo: vigente ? recargo : 0, aPagar: vigente ? round2(monto + recargo) : 0, estado, mesesAtraso: meses };
    });
};

// Resumen para la lista de planes
export const resumenPlan = (plan, hoy = new Date()) => {
    const cuotas = cuotasDelPlan(plan, hoy);
    const pagadas = cuotas.filter((c) => c.estado === 'Pagada').length;
    const vencidas = cuotas.filter((c) => c.estado === 'Vencida');
    const proxima = cuotas.find((c) => c.estado === 'Pendiente' || c.estado === 'Vencida') ?? null;
    const estado = estadoDe(plan, hoy);
    let estadoVisible = estado;
    if (estado === 'Activo') estadoVisible = vencidas.length > 0 ? 'Con atraso' : 'Al dia';
    const incumplida = estado === 'Cancelado' ? cuotaIncumplida(plan, hoy) : null;
    return {
        estado, incumplida, limite: incumplida?.vence ?? null,
        cuotas, pagadas, vencidas: vencidas.length, proxima: estado === 'Activo' ? proxima : null,
        saldo: estado === 'Activo' ? round2(cuotas.reduce((s, c) => s + c.aPagar, 0)) : 0,
        pagadoTotal: round2(plan.cuotas.reduce((s, c) => s + (c.pagado || 0) + (c.recargoPagado || 0), 0)),
        traspaso: plan.traspaso ?? null,
        estadoVisible,
    };
};

// ------------------------------------------------------------
//  Acciones
// ------------------------------------------------------------
const siguienteCodigoPlan = () => {
    const nums = PLANES_CUOTAS.map((p) => Number(String(p.id).replace(/\D/g, '')) || 0);
    return `PC-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, '0')}`;
};
const siguienteCodigoPago = () => {
    const nums = PAGOS_MOCK.map((p) => Number(String(p.id).replace(/\D/g, '')) || 0);
    return `PG-${String((nums.length ? Math.max(...nums) : 0) + 1).padStart(4, '0')}`;
};

// Valida los datos del formulario. Devuelve '' si todo esta bien.
export const validarPlan = ({ depto, nCuotas, primera, total, multa = 0 }, hoy = new Date()) => {
    if (multa !== 0 && !(Number(multa) > 0)) return 'Ingrese el monto de la multa (mayor a Bs 0) o desactivela.';
    if (!depto) return 'Seleccione un departamento.';
    if (planActivoDe(depto, hoy)) return 'Este departamento ya tiene un plan de cuotas activo.';
    const incumplido = planIncumplidoDe(depto, hoy);
    if (incumplido) return `Este departamento incumplio el plan ${incumplido.id}: debe pagar su deuda antes de obtener otro plan.`;
    if (!(total > 0)) return 'El departamento no tiene deudas para pagar en cuotas.';
    const n = Number(nCuotas);
    if (!Number.isInteger(n) || n < LIMITES_CUOTAS.min || n > LIMITES_CUOTAS.max) {
        return `El numero de cuotas debe ser entre ${LIMITES_CUOTAS.min} y ${LIMITES_CUOTAS.max}.`;
    }
    if (!primera || Number.isNaN(primera.getTime())) return 'Elija la fecha de la primera cuota.';
    if (inicioDia(primera) < inicioDia(hoy)) return 'La primera cuota no puede ser antes de hoy.';
    return '';
};

// Crea el plan con las deudas cobrables del depto. Devuelve el plan.
export const crearPlan = ({ depto, frecuencia, nCuotas, primera, modoInteres, observacion = '', multa = 0 }, hoy = new Date()) => {
    const deudas = deudasParaPlan(depto, hoy);
    const total = round2(deudas.reduce((s, d) => s + d.pendiente, 0));
    const error = validarPlan({ depto, nCuotas, primera, total, multa }, hoy);
    const montoMulta = Math.round((Number(multa) || 0) * 100) / 100;
    if (error) throw new Error(error);

    const proyeccion = proyectarPlan({ depto, nCuotas, primera, frecuencia, modoInteres }, hoy);
    const id = siguienteCodigoPlan();
    const hoyTexto = fechaTexto(hoy);
    // limite = fecha de la primera cuota (se actualiza con cada pago)
    const limite = proyeccion.filas[0]?.vence ?? null;
    deudas.forEach((d, i) => {
        const exp = EXPENSAS_MOCK.find((e) => e.id === d.expensaId);
        if (!exp) return;
        // Si venia de un plan cancelado con multa, la multa se queda en la deuda
        if (exp.plan?.multa > 0 && exp.plan.limite) {
            exp.multas = [...(exp.multas || []), { monto: exp.plan.multa, fecha: exp.plan.limite, planId: exp.plan.id }];
        }
        // Cuotas de un plan anterior ya transferidas: desde ahora son pagos normales de la deuda
        if (exp.cuotasTransferidas) { exp.pagadoCuotas = 0; exp.cuotasTransferidas = false; }
        delete exp.planAnulado;
        // La multa por incumplimiento se carga una sola vez (en la deuda mas antigua del plan)
        exp.plan = { id, congeladaHasta: modoInteres === MODOS_INTERES.CONGELADO ? hoyTexto : null, limite, multa: i === 0 ? montoMulta : 0 };
    });

    const plan = {
        id, depto: String(depto), fechaCreacion: hoyTexto,
        frecuencia, nCuotas: Number(nCuotas), modoInteres,
        expensaIds: deudas.map((d) => d.expensaId),
        periodos: deudas.map((d) => d.periodo),
        montoInicial: total,
        observacion: observacion.trim(),
        multa: montoMulta,
        // Interes estimado del plan (0 si esta congelado)
        interesEstimado: 0,
        cuotas: [],
        estado: 'Activo',
    };
    // El calendario se calcula antes de marcar las expensas con el plan (la simulacion usa copias)
    plan.cuotas = proyeccion.filas.map((c) => ({
        numero: c.numero, vence: c.vence, monto: c.monto, interesEstimado: c.interes,
        pagado: 0, recargoPagado: 0, fechaPago: null, pagoRef: null,
    }));
    plan.interesEstimado = proyeccion.interes;
    PLANES_CUOTAS.unshift(vincularResponsable(plan));
    return plan;
};

// Paga la siguiente cuota pendiente (la mas antigua). Devuelve { pago, cuota, plan }.
export const pagarCuota = (planId, { medio, referencia = '', pagadoPor = '' }, hoy = new Date()) => {
    const plan = PLANES_CUOTAS.find((p) => p.id === planId);
    if (!plan || estadoDe(plan, hoy) !== 'Activo') {
        throw new Error(plan && estadoDe(plan, hoy) === 'Cancelado'
            ? `El plan se cancelo: la cuota ${cuotaIncumplida(plan, hoy)?.numero} vencia el ${cuotaIncumplida(plan, hoy)?.vence} y no se pago.`
            : 'El plan no esta activo.');
    }
    const cuota = cuotasDelPlan(plan, hoy).find((c) => c.estado === 'Pendiente' || c.estado === 'Vencida');
    if (!cuota) throw new Error('El plan no tiene cuotas pendientes.');

    const fecha = fechaTexto(hoy);
    const codigo = siguienteCodigoPago();

    // 1) La cuota abona a las expensas del plan, de la mas antigua a la mas reciente
    const composicion = [];
    abonar(expensasDe(plan), cuota.monto, fecha, (exp, aplicar) => {
        const sit = situacionExpensa(exp, { hoy });
        composicion.push({
            periodo: exp.periodo, tipo: exp.tipo, base: sit.base, agua: sit.agua, m3Agua: exp.m3 ?? null,
            mora: sit.interes, mesesMora: sit.meses, total: sit.deudaActual, pagadoAntes: sit.pagado,
        });
        exp.pagadoCuotas = round2((Number(exp.pagadoCuotas) || 0) + aplicar);
    });

    // 2) Se marca la cuota (el monto se guarda: en "interes sigue corriendo" puede cambiar dia a dia)
    const original = plan.cuotas.find((c) => c.numero === cuota.numero);
    Object.assign(original, { monto: cuota.monto, pagado: cuota.monto, recargoPagado: cuota.recargo, fechaPago: fecha, pagoRef: codigo });

    // Si pago antes de las fechas y ya no debe nada, las cuotas que faltan no se necesitan
    if (plan.cuotas.some((c) => !c.fechaPago) && saldoPlan(plan, hoy) < 0.01) {
        plan.cuotas.filter((c) => !c.fechaPago).forEach((c) => Object.assign(c, { monto: 0, pagado: 0, fechaPago: fecha, pagoRef: 'No necesaria' }));
    }
    const quedan = plan.cuotas.filter((c) => !c.fechaPago).length;
    marcarProximaCuota(plan);
    if (quedan === 0) {
        plan.estado = 'Completado';
        // Por seguridad: si quedara algun centavo, la expensa vuelve a cobrarse de forma normal
        expensasDe(plan).forEach((e) => { if (e.estado !== 'Pagada' && e.plan?.id === plan.id) delete e.plan; });
    }
    const saldoDespues = quedan === 0 ? 0 : saldoPlan(plan, hoy);

    // 3) Fila del pago: entra al historial de Pagos, flujo de caja, Caja y bancos y Estado de cuenta
    const pago = vincularResponsable({
        id: codigo, fecha, depto: plan.depto, tipoDepto: EXPENSAS_MOCK.find((e) => e.id === plan.expensaIds[0])?.tipo,
        pagadoPor: pagadoPor || responsableDe(plan.depto),
        medio, referencia,
        periodoAplicado: `Cuota ${cuota.numero}/${plan.nCuotas} del plan ${plan.id}`,
        monto: cuota.aPagar, total: cuota.aPagar,
        recargoCuota: cuota.recargo,
        planId: plan.id, cuotaNumero: cuota.numero,
        saldoPosterior: saldoDespues,
        estado: quedan === 0 ? 'Completo' : 'Parcial',
        composicion,
    });
    PAGOS_MOCK.unshift(pago);
    return { pago, cuota: { ...cuota }, plan };
};

// Transfiere lo pagado en cuotas de un plan cancelado a "Pagos y anticipos" (lo hace el administrador).
// No entra dinero nuevo: esas cuotas ya descontaban la deuda; solo cambian de columna y queda el registro.
export const transferirCuotas = (planId, { por, motivo }, hoy = new Date()) => {
    const plan = PLANES_CUOTAS.find((p) => p.id === planId);
    if (!plan || estadoDe(plan, hoy) !== 'Cancelado') throw new Error('Solo se transfieren las cuotas de un plan cancelado.');
    if (plan.traspaso) throw new Error('Las cuotas de este plan ya se transfirieron.');
    const monto = round2(plan.cuotas.reduce((s, c) => s + (c.pagado || 0), 0));
    if (!(monto > 0)) throw new Error('El plan no tiene cuotas pagadas para transferir.');
    if (!String(motivo || '').trim()) throw new Error('Escriba el motivo de la transferencia.');
    plan.traspaso = { fecha: fechaTexto(hoy), por: por || 'Administrador', motivo: motivo.trim(), monto };
    expensasDe(plan).forEach((e) => { if (e.plan?.id === plan.id) e.cuotasTransferidas = true; });
    return plan;
};

// Anula el plan (decision del administrador, sin multa): la deuda que falta vuelve a ser normal y la
// mora se recalcula completa. Las cuotas pagadas pasan a "Pagos y anticipos" en el mismo momento.
export const anularPlan = (planId, { por = 'Administrador' } = {}, hoy = new Date()) => {
    const plan = PLANES_CUOTAS.find((p) => p.id === planId);
    if (!plan || estadoDe(plan, hoy) !== 'Activo') return null;
    plan.estado = 'Anulado';
    plan.fechaAnulacion = fechaTexto(hoy);
    const monto = round2(plan.cuotas.reduce((s, c) => s + (c.pagado || 0), 0));
    if (monto > 0) plan.traspaso = { fecha: plan.fechaAnulacion, por, motivo: 'Plan anulado por el administrador', monto };
    expensasDe(plan).forEach((e) => {
        if (e.plan?.id !== plan.id) return;
        e.planAnulado = { id: plan.id, fecha: plan.fechaAnulacion, congelado: !!e.plan.congeladaHasta };
        if (monto > 0) e.cuotasTransferidas = true;
        delete e.plan;
    });
    return plan;
};
