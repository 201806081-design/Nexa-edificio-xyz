import {
    Box, Typography, Divider, Alert, Table, TableHead, TableBody, TableRow, TableCell, Chip,
} from '@mui/material';
import OpacityIcon from '@mui/icons-material/Opacity';
import { EXPENSAS_MOCK, explicacionAgua } from '../constants/expensasMock';
import { situacionExpensa, round2 } from '../constants/deudasMock';
import { CONFIG_MORA, esMontoFijo, valorMora, textoMora } from '../constants/moraMock';
import { formatBs } from '../constants/finanzasMock';
import { pagoQrPendienteDe } from '../constants/pagosResidenteMock';

const fecha = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

const Linea = ({ etiqueta, valor, color, fuerte, borde }) => (
    <Box sx={{
        display: 'flex', justifyContent: 'space-between', gap: 2, py: 0.5,
        ...(borde ? { borderTop: '1px dashed #CFDCEA', mt: 0.5, pt: 0.75 } : {}),
    }}>
        <Typography variant="body2" color={fuerte ? 'text.primary' : 'text.secondary'} sx={{ fontWeight: fuerte ? 700 : 400 }}>{etiqueta}</Typography>
        <Typography variant="body2" sx={{ fontWeight: fuerte ? 700 : 600, color, whiteSpace: 'nowrap' }}>{valor}</Typography>
    </Box>
);

// Detalle completo de la deuda de UNA expensa, en una sola vista:
//   1) Composicion (de Expensas): base + agua (con su explicacion) + gastos extras
//   2) Mora mes a mes (de Mora): base, tasa, interes y acumulado
//   3) Pagos y cuotas, multa por incumplir un plan
//   4) Deuda total = lo que se debe hoy
// Se usa en Estado de cuenta (administracion y residente) y en Mis pagos.
export default function DetalleDeuda({ expensaId }) {
    const exp = EXPENSAS_MOCK.find((e) => e.id === expensaId);
    if (!exp) return <Typography variant="body2" color="text.secondary">No se encontró la expensa.</Typography>;
    const d = situacionExpensa(exp);
    const config = CONFIG_MORA;
    const extras = exp.extras || [];
    const agua = explicacionAgua(exp);
    const deudaConInteres = round2(d.deudaOriginal + d.interes);
    const pagosNormales = round2(d.pagado - d.pagadoCuotas);

    if (d.aguaPendiente) {
        return (
            <Alert severity="warning">
                Falta registrar el agua de {exp.periodo}: la expensa todavía no está completa, no se puede pagar y no genera mora.
            </Alert>
        );
    }

    return (
        <Box>
            <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Composición de la expensa</Typography>
            <Linea etiqueta={`Expensa base${exp.tipo ? ` (Tipo ${exp.tipo})` : ''}`} valor={formatBs(d.base)} />
            <Linea etiqueta={`Agua${exp.m3 != null ? ` (${exp.m3} m³)` : ''}`} valor={formatBs(d.agua)} color="#2E9D78" />
            {agua && (
                <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'flex-start', mb: 0.5, color: 'text.secondary' }}>
                    <OpacityIcon sx={{ fontSize: 15, mt: 0.25 }} />
                    <Typography variant="caption"><strong>{agua.titulo}:</strong> {agua.texto}</Typography>
                </Box>
            )}
            {extras.map((ex) => (
                <Linea key={ex.id} etiqueta={`Extra: ${ex.descripcion}`} valor={`+ ${formatBs(ex.monto)}`} color="#B6802A" />
            ))}
            <Linea etiqueta="Total de la expensa" valor={formatBs(d.deudaOriginal)} fuerte borde />

            <Divider sx={{ my: 1.5 }} />
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>Mora</Typography>
                {d.meses > 0
                    ? <Chip size="small" label={`${d.meses} ${d.meses === 1 ? 'mes' : 'meses'} de atraso`} sx={{ height: 20, bgcolor: '#FBEAE9', color: '#D9534F', fontWeight: 600 }} />
                    : <Chip size="small" label="Sin mora" sx={{ height: 20, bgcolor: '#E4F4EE', color: '#2E9D78', fontWeight: 600 }} />}
            </Box>
            {d.aguaTardia && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                    El agua se registró tarde ({d.fechaAgua}): los meses anteriores al registro no cobran mora.
                </Typography>
            )}
            {d.interesCongelado && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                    Interés congelado por el plan de cuotas {d.planId}.
                </Typography>
            )}
            {d.tramosMora.length > 0 && (
                <>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Regla: {textoMora(config)}</Typography>
                    <Box sx={{ border: '1px solid #E4EEF5', borderRadius: 1.5, overflowX: 'auto', my: 1 }}>
                        <Table size="small" sx={{ '& td, & th': { px: 1, whiteSpace: 'nowrap' } }}>
                            <TableHead>
                                <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                    <TableCell><strong>Mes</strong></TableCell>
                                    <TableCell><strong>Fecha</strong></TableCell>
                                    <TableCell align="right"><strong>Base</strong></TableCell>
                                    <TableCell align="center"><strong>Tasa</strong></TableCell>
                                    <TableCell align="right"><strong>Interés</strong></TableCell>
                                    <TableCell align="right"><strong>Acumulado</strong></TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {d.tramosMora.map((t, i) => (
                                    <TableRow key={t.fecha.getTime()}>
                                        <TableCell>{i + 1}</TableCell>
                                        <TableCell>{fecha(t.fecha)}</TableCell>
                                        <TableCell align="right">{formatBs(t.base)}</TableCell>
                                        <TableCell align="center">{esMontoFijo(config) ? 'fijo' : valorMora(config)}</TableCell>
                                        <TableCell align="right" sx={{ color: '#D9534F' }}>+ {formatBs(t.recargo)}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatBs(t.saldo)}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Box>
                </>
            )}
            <Linea etiqueta="Interés acumulado" valor={d.interes > 0 ? `+ ${formatBs(d.interes)}` : '—'} color="#D9534F" />
            <Linea etiqueta="Deuda con intereses" valor={formatBs(deudaConInteres)} fuerte borde />

            <Divider sx={{ my: 1.5 }} />
            <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Pagado</Typography>
            <Linea etiqueta="Pagos y anticipos" valor={pagosNormales > 0 ? `− ${formatBs(pagosNormales)}` : '—'} color="#2E9D78" />
            {(d.planId || d.pagadoCuotas > 0) && (
                <Linea etiqueta={`Cuotas del plan${d.planId ? ` ${d.planId}` : ''}`} valor={d.pagadoCuotas > 0 ? `− ${formatBs(d.pagadoCuotas)}` : '—'} color="#2E9D78" />
            )}
            {(() => {
                const qr = pagoQrPendienteDe(exp.depto);
                const incluye = qr && (qr.concepto === 'Cuota' ? !!d.planId : (!qr.periodos?.length || qr.periodos.includes(exp.periodo)));
                return incluye && d.pendiente > 0 ? (
                    <Typography variant="caption" sx={{ display: 'block', color: '#1F5F8B', mb: 0.5 }}>
                        Pago con QR {qr.id} de {formatBs(qr.monto)} por confirmar: se descuenta cuando la administración vea el depósito.
                    </Typography>
                ) : null;
            })()}
            {d.multa > 0 && (
                <Linea etiqueta={`Multa por incumplir el plan ${d.planTerminado?.id ?? ''} (no genera intereses)`} valor={`+ ${formatBs(d.multa)}`} color="#B23B37" />
            )}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 1, p: 1.5, borderRadius: 2, bgcolor: d.pendiente > 0 ? '#FBEAE9' : '#E4F4EE' }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{d.pendiente > 0 ? 'Deuda total hoy' : 'Pagada'}</Typography>
                <Typography variant="h3" sx={{ fontWeight: 700, color: d.pendiente > 0 ? '#D9534F' : '#2E9D78' }}>{formatBs(d.pendiente)}</Typography>
            </Box>
            {d.vencida && !d.planId && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                    Con mora se paga el total de la deuda o se solicita un plan de cuotas.
                </Typography>
            )}
        </Box>
    );
}
