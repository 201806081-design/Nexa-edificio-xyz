import { exportarPDF, nombreArchivo } from './exportarReporte';
import { totalPago } from '../constants/pagosMock';

// 12.2 Descarga de comprobantes: el recibo de un pago en PDF (mismo formato que
// los reportes). Lo usan el administrador (Pagos) y el residente (Mis pagos).
export const descargarComprobante = (pago) => {
    const total = totalPago(pago);
    const resumen = [
        { etiqueta: 'Departamento', valor: `Depto. ${pago.depto}` },
        { etiqueta: 'Pagado por', valor: pago.pagadoPor || pago.responsable || '' },
        { etiqueta: 'Fecha', valor: pago.fecha },
        { etiqueta: 'Medio', valor: `${pago.medio}${pago.referencia ? ` · Ref. ${pago.referencia}` : ''}` },
        { etiqueta: 'Aplicado a', valor: pago.periodoAplicado || '' },
    ];
    if (Number(pago.creditoAplicado) > 0) {
        resumen.push({ etiqueta: 'Efectivo / transferencia', valor: Number(pago.monto) || 0, tipo: 'monto' });
        resumen.push({ etiqueta: 'Saldo a favor aplicado', valor: Number(pago.creditoAplicado), tipo: 'monto' });
    }
    resumen.push({ etiqueta: 'Total pagado', valor: total, tipo: 'monto' });
    resumen.push({ etiqueta: 'Saldo pendiente despues del pago', valor: Number(pago.saldoPosterior) || 0, tipo: 'monto' });

    const filas = (pago.composicion || []).map((c) => [
        c.periodo, c.base, c.agua, c.mora || 0, c.total, c.pagadoAntes || 0,
    ]);
    return exportarPDF({
        titulo: `Comprobante de pago ${pago.id}`,
        subtitulo: `Estado: ${pago.estado}`,
        resumen,
        secciones: [{
            titulo: 'Detalle de lo pagado',
            columnas: [
                { titulo: 'Periodo' }, { titulo: 'Expensa base', tipo: 'monto' }, { titulo: 'Agua', tipo: 'monto' },
                { titulo: 'Mora', tipo: 'monto' }, { titulo: 'Deuda al pagar', tipo: 'monto' }, { titulo: 'Pagado antes', tipo: 'monto' },
            ],
            filas,
            vacio: pago.planId ? `Cuota ${pago.cuotaNumero} del plan de cuotas ${pago.planId}` : 'Sin detalle',
        }],
        notas: ['Comprobante emitido por el sistema de administracion del edificio. Conserve este documento como respaldo de su pago.'],
        archivo: nombreArchivo('comprobante', pago.id),
    });
};
