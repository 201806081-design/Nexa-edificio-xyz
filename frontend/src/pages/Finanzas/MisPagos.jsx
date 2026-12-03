import { useState, useMemo } from 'react';
import {
    Box, Typography, Paper, Button, Chip, Checkbox, Table, TableHead, TableBody, TableRow, TableCell,
    Dialog, DialogTitle, DialogContent, DialogActions, TextField, Alert, Snackbar, Select, MenuItem,
    ToggleButton, ToggleButtonGroup, IconButton, Tooltip, useMediaQuery,
} from '@mui/material';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import { descargarComprobante } from '../../utils/comprobantePago';
import DashboardLayout from '../../layouts/DashboardLayout';
import QrPago from '../../components/QrPago';
import DetalleDeuda from '../../components/DetalleDeuda';
import { useAuth } from '../../hooks/useAuth';
import { deptoDeUsuario } from '../../constants/usuariosMock';
import {
    situacionResidente, registrarPagoQr, solicitarPlan, pagosQrDe, solicitudesDe,
} from '../../constants/pagosResidenteMock';
import { PAGOS_MOCK, totalPago } from '../../constants/pagosMock';
import { resumenPlan, FRECUENCIAS, LIMITES_CUOTAS } from '../../constants/planesCuotasMock';
import { cuentaPrincipal, etiquetaCuenta } from '../../constants/cajaBancosMock';
import { formatBs } from '../../constants/finanzasMock';
import { round2 } from '../../constants/deudasMock';

const generarRef = () => {
    const d = new Date();
    const stamp = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    return `QR-${stamp}-${String(Math.floor(Math.random() * 100000)).padStart(5, '0')}`;
};

const chipEstado = (estado) => {
    if (['Confirmado', 'Aprobada', 'Completo', 'Pagada'].includes(estado)) return { bgcolor: '#E4F4EE', color: '#2E9D78' };
    if (['Rechazado', 'Rechazada', 'Vencida'].includes(estado)) return { bgcolor: '#FBEAE9', color: '#D9534F' };
    if (estado === 'Parcial') return { bgcolor: '#E4EEF5', color: '#1F5F8B' };
    return { bgcolor: '#FDF0D5', color: '#B6802A' };
};

// Mis pagos (solo residentes: copropietarios e inquilinos).
// Ve lo que debe hoy y lo paga con QR (queda por confirmar hasta que el administrador
// vea el deposito), paga las cuotas de su plan y solicita un plan de cuotas.
export default function MisPagos() {
    const { user } = useAuth();
    // En el celular las tablas se muestran como tarjetas (los residentes usan sobre todo el movil)
    const movil = useMediaQuery((t) => t.breakpoints.down('sm'));
    const depto = user?.depto ?? deptoDeUsuario(user);
    const [tick, setTick] = useState(0);
    const [snack, setSnack] = useState(null);
    const [detalle, setDetalle] = useState(null); // expensaId
    const [qr, setQr] = useState(null); // { monto, concepto, periodos, planId, cuotaNumero, referencia }
    const [solicitud, setSolicitud] = useState(null); // { nCuotas, frecuencia, observacion }
    const [error, setError] = useState('');

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const sit = useMemo(() => situacionResidente(depto), [depto, tick]);
    const plan = sit.plan ? { ...sit.plan, ...resumenPlan(sit.plan) } : null;
    // Sin mora puede elegir que periodos pagar; con mora se paga el total
    const [elegidos, setElegidos] = useState(null);
    const seleccion = elegidos ?? sit.cobrables.map((d) => d.periodo);
    const montoElegido = sit.hayVencida
        ? sit.total
        : round2(sit.cobrables.filter((d) => seleccion.includes(d.periodo)).reduce((s, d) => s + d.pendiente, 0));

    const cuenta = cuentaPrincipal();
    const banco = cuenta ? etiquetaCuenta(cuenta) : '';
    const misQr = pagosQrDe(depto);
    const ultimoRechazo = misQr.find((p) => p.estado === 'Rechazado');
    const misSolicitudes = solicitudesDe(depto);
    const misPagos = PAGOS_MOCK.filter((p) => p.depto === depto).slice(0, 12);

    if (!depto) {
        return (
            <DashboardLayout>
                <Typography variant="h1" color="primary.main" sx={{ mb: 2 }}>Mis pagos</Typography>
                <Alert severity="info">Tu cuenta no está vinculada a un departamento. Consulta con la administración.</Alert>
            </DashboardLayout>
        );
    }

    const abrirQrExpensas = () => {
        const periodos = sit.hayVencida ? sit.cobrables.map((d) => d.periodo) : seleccion;
        setQr({ monto: montoElegido, concepto: 'Expensas', periodos, referencia: generarRef() });
        setError('');
    };
    const abrirQrCuota = () => {
        setQr({
            monto: plan.proxima.aPagar, concepto: 'Cuota', planId: plan.id, cuotaNumero: plan.proxima.numero,
            periodos: [], referencia: generarRef(),
        });
        setError('');
    };
    const yaPague = () => {
        try {
            registrarPagoQr({ depto, pagadoPor: user?.nombre, ...qr });
            setQr(null);
            setElegidos(null);
            setTick((t) => t + 1);
            setSnack('Listo: tu pago quedó por confirmar. Cuando el administrador vea el depósito en el banco, se descuenta de tu deuda.');
        } catch (e) {
            setError(e.message);
        }
    };
    const enviarSolicitud = () => {
        try {
            solicitarPlan({ depto, solicitante: user?.nombre, ...solicitud });
            setSolicitud(null);
            setTick((t) => t + 1);
            setSnack('Solicitud enviada. El administrador la revisará y te avisará.');
        } catch (e) {
            setError(e.message);
        }
    };

    const puedeSolicitar = sit.hayVencida && !sit.plan && !sit.planIncumplido && !sit.solicitud;

    return (
        <DashboardLayout>
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>Mis pagos</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Depto. {depto} · Paga tus expensas y cuotas con QR desde la app de tu banco
            </Typography>

            {sit.pendienteQr && (
                <Alert severity="info" sx={{ mb: 2 }}>
                    Tu pago <strong>{sit.pendienteQr.id}</strong> de {formatBs(sit.pendienteQr.monto)} ({sit.pendienteQr.fecha}) está
                    <strong> por confirmar</strong>. Cuando el administrador vea el depósito, se descuenta de tu deuda.
                </Alert>
            )}
            {!sit.pendienteQr && ultimoRechazo && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                    Tu pago {ultimoRechazo.id} de {formatBs(ultimoRechazo.monto)} fue rechazado: {ultimoRechazo.motivo}
                </Alert>
            )}
            {sit.solicitud && (
                <Alert severity="info" sx={{ mb: 2 }}>
                    Tu solicitud de plan <strong>{sit.solicitud.id}</strong> ({sit.solicitud.nCuotas} cuotas, {sit.solicitud.frecuencia.toLowerCase()}) está pendiente de aprobación.
                </Alert>
            )}

            {/* Plan de cuotas activo */}
            {plan && (
                <Paper sx={{ p: { xs: 2, md: 3 }, borderRadius: 3, mb: 2, borderLeft: '4px solid #1F5F8B' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                        <EventRepeatIcon sx={{ color: '#1F5F8B' }} />
                        <Typography variant="h3" sx={{ fontSize: '1.1rem', fontWeight: 700 }}>Plan de cuotas {plan.id}</Typography>
                        <Chip size="small" label={plan.estadoVisible} sx={chipEstado(plan.estadoVisible === 'Al dia' ? 'Completo' : 'Vencida')} />
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        {plan.pagadas} de {plan.nCuotas} cuotas pagadas · {plan.frecuencia} · Saldo del plan {formatBs(plan.saldo)}
                    </Typography>
                    {plan.proxima && (
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap', p: 2, bgcolor: '#F1F5FA', borderRadius: 2 }}>
                            <Box>
                                <Typography variant="caption" color="text.secondary">Cuota {plan.proxima.numero} · vence el {plan.proxima.vence}</Typography>
                                <Typography variant="h2" sx={{ fontWeight: 700, color: plan.proxima.estado === 'Vencida' ? '#D9534F' : '#1a2733' }}>{formatBs(plan.proxima.aPagar)}</Typography>
                                {plan.proxima.recargo > 0 && (
                                    <Typography variant="caption" color="error">Incluye {formatBs(plan.proxima.recargo)} de recargo por atraso</Typography>
                                )}
                            </Box>
                            <Button variant="contained" startIcon={<QrCode2Icon />} onClick={abrirQrCuota} disabled={!!sit.pendienteQr}>
                                Pagar cuota con QR
                            </Button>
                        </Box>
                    )}
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
                        Si una cuota no se paga hasta su fecha, el plan se cancela y la mora se recalcula completa.
                    </Typography>
                </Paper>
            )}

            {/* Lo que debe hoy */}
            <Paper sx={{ p: { xs: 2, md: 3 }, borderRadius: 3, mb: 2 }}>
                <Typography variant="h3" sx={{ fontSize: '1.1rem', fontWeight: 700, mb: 1 }}>Lo que debes hoy</Typography>
                {sit.cobrables.length === 0 ? (
                    <Alert severity="success">
                        {plan ? 'Tu deuda vencida está en el plan de cuotas. No tienes otras expensas pendientes.' : 'Estás al día. No tienes expensas pendientes.'}
                    </Alert>
                ) : (
                    <>
                        {sit.hayVencida && (
                            <Alert severity="warning" sx={{ mb: 2 }}>
                                Tienes deuda vencida: se paga el <strong>total</strong> (expensas, mora y multas)
                                {sit.planIncumplido ? '. Como incumpliste un plan de cuotas, no puedes solicitar otro.' : ' o puedes solicitar un plan de cuotas.'}
                            </Alert>
                        )}
                        {movil ? (
                            <Box sx={{ display: 'grid', gap: 1 }}>
                                {sit.cobrables.map((d) => (
                                    <Box key={d.expensaId} sx={{ border: '1px solid #E4E7EB', borderRadius: 2, p: 1.5 }}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                            {!sit.hayVencida && (
                                                <Checkbox size="small" sx={{ p: 0.5 }} checked={seleccion.includes(d.periodo)}
                                                    onChange={(e) => setElegidos(e.target.checked ? [...seleccion, d.periodo] : seleccion.filter((x) => x !== d.periodo))} />
                                            )}
                                            <Typography variant="body1" sx={{ fontWeight: 700, flex: 1 }}>{d.periodo}</Typography>
                                            {d.vencida && <Chip size="small" label="Vencida" sx={{ height: 20, ...chipEstado('Vencida') }} />}
                                        </Box>
                                        {[
                                            ['Expensa', formatBs(d.deudaOriginal)],
                                            d.interes > 0 && ['Mora', `+ ${formatBs(d.interes)}`, '#D9534F'],
                                            d.multa > 0 && ['Multa', `+ ${formatBs(d.multa)}`, '#B23B37'],
                                            d.pagado > 0 && ['Pagado', `− ${formatBs(d.pagado)}`, '#2E9D78'],
                                        ].filter(Boolean).map(([k, v, c]) => (
                                            <Box key={k} sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.5 }}>
                                                <Typography variant="body2" color="text.secondary">{k}</Typography>
                                                <Typography variant="body2" sx={{ fontWeight: 600, color: c }}>{v}</Typography>
                                            </Box>
                                        ))}
                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 0.75, pt: 0.75, borderTop: '1px dashed #CFDCEA' }}>
                                            <Typography variant="body2" sx={{ fontWeight: 700 }}>Debe {formatBs(d.pendiente)}</Typography>
                                            <Button size="small" startIcon={<VisibilityOutlinedIcon />} onClick={() => setDetalle(d.expensaId)}>Detalle</Button>
                                        </Box>
                                    </Box>
                                ))}
                            </Box>
                        ) : (
                        <Box sx={{ overflowX: 'auto' }}>
                            <Table size="small" sx={{ minWidth: 560, '& td': { whiteSpace: 'nowrap' } }}>
                                <TableHead>
                                    <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                        {!sit.hayVencida && <TableCell padding="checkbox" />}
                                        <TableCell><strong>Periodo</strong></TableCell>
                                        <TableCell align="right"><strong>Expensa</strong></TableCell>
                                        <TableCell align="right"><strong>Mora</strong></TableCell>
                                        <TableCell align="right"><strong>Multa</strong></TableCell>
                                        <TableCell align="right"><strong>Pagado</strong></TableCell>
                                        <TableCell align="right"><strong>Debe</strong></TableCell>
                                        <TableCell align="center"><strong>Detalle</strong></TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {sit.cobrables.map((d) => (
                                        <TableRow key={d.expensaId}>
                                            {!sit.hayVencida && (
                                                <TableCell padding="checkbox">
                                                    <Checkbox size="small" checked={seleccion.includes(d.periodo)}
                                                        onChange={(e) => setElegidos(e.target.checked
                                                            ? [...seleccion, d.periodo]
                                                            : seleccion.filter((x) => x !== d.periodo))} />
                                                </TableCell>
                                            )}
                                            <TableCell sx={{ fontWeight: 600 }}>
                                                {d.periodo}
                                                {d.vencida && <Chip size="small" label="Vencida" sx={{ ml: 1, height: 18, ...chipEstado('Vencida') }} />}
                                            </TableCell>
                                            <TableCell align="right">{formatBs(d.deudaOriginal)}</TableCell>
                                            <TableCell align="right" sx={{ color: d.interes > 0 ? '#D9534F' : 'text.secondary' }}>{d.interes > 0 ? `+ ${formatBs(d.interes)}` : '—'}</TableCell>
                                            <TableCell align="right" sx={{ color: d.multa > 0 ? '#B23B37' : 'text.secondary' }}>{d.multa > 0 ? `+ ${formatBs(d.multa)}` : '—'}</TableCell>
                                            <TableCell align="right" sx={{ color: d.pagado > 0 ? '#2E9D78' : 'text.secondary' }}>{d.pagado > 0 ? `− ${formatBs(d.pagado)}` : '—'}</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 700 }}>{formatBs(d.pendiente)}</TableCell>
                                            <TableCell align="center">
                                                <Tooltip title="Ver detalle">
                                                    <IconButton size="small" onClick={() => setDetalle(d.expensaId)}><VisibilityOutlinedIcon fontSize="small" /></IconButton>
                                                </Tooltip>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </Box>
                        )}
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap', mt: 2, p: 2, bgcolor: '#F1F5FA', borderRadius: 2 }}>
                            <Box>
                                <Typography variant="caption" color="text.secondary">{sit.hayVencida ? 'Total a pagar' : 'A pagar (periodos elegidos)'}</Typography>
                                <Typography variant="h2" sx={{ fontWeight: 700 }}>{formatBs(montoElegido)}</Typography>
                            </Box>
                            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                {puedeSolicitar && (
                                    <Button variant="outlined" startIcon={<EventRepeatIcon />}
                                        onClick={() => { setSolicitud({ nCuotas: 3, frecuencia: FRECUENCIAS.MENSUAL, observacion: '' }); setError(''); }}>
                                        Solicitar plan de cuotas
                                    </Button>
                                )}
                                <Button variant="contained" startIcon={<QrCode2Icon />} onClick={abrirQrExpensas}
                                    disabled={!!sit.pendienteQr || !(montoElegido > 0)}>
                                    Pagar con QR
                                </Button>
                            </Box>
                        </Box>
                    </>
                )}
            </Paper>

            {/* Historial */}
            <Paper sx={{ p: { xs: 2, md: 3 }, borderRadius: 3, mb: 2 }}>
                <Typography variant="h3" sx={{ fontSize: '1.1rem', fontWeight: 700, mb: 1 }}>Mis pagos con QR y solicitudes</Typography>
                {misQr.length === 0 && misSolicitudes.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">Todavía no enviaste pagos con QR ni solicitudes.</Typography>
                ) : movil ? (
                    <Box sx={{ display: 'grid', gap: 1 }}>
                        {[...misQr.map((p) => ({
                            id: p.id, fecha: p.fecha, monto: p.monto, estado: p.estado, motivo: p.motivo,
                            texto: p.concepto === 'Cuota' ? `Cuota ${p.cuotaNumero} del plan ${p.planId}` : `Expensas: ${(p.periodos || []).join(', ')}`,
                        })), ...misSolicitudes.map((x) => ({
                            id: x.id, fecha: x.fecha, monto: x.deuda, estado: x.estado, motivo: x.motivo,
                            texto: `Solicitud de plan: ${x.nCuotas} cuotas (${x.frecuencia.toLowerCase()})${x.planId ? ` · Plan ${x.planId}` : ''}`,
                        }))].map((r) => (
                            <Box key={r.id} sx={{ border: '1px solid #E4E7EB', borderRadius: 2, p: 1.5 }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{r.id} · {r.fecha}</Typography>
                                    <Chip size="small" label={r.estado} sx={{ height: 20, ...chipEstado(r.estado) }} />
                                </Box>
                                <Typography variant="body2" color="text.secondary">{r.texto}</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatBs(r.monto)}</Typography>
                                {r.motivo && <Typography variant="caption" color="error">{r.motivo}</Typography>}
                            </Box>
                        ))}
                    </Box>
                ) : (
                    <Box sx={{ overflowX: 'auto' }}>
                        <Table size="small" sx={{ minWidth: 560, '& td': { whiteSpace: 'nowrap' } }}>
                            <TableHead>
                                <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                    <TableCell><strong>N.º</strong></TableCell>
                                    <TableCell><strong>Fecha</strong></TableCell>
                                    <TableCell><strong>Concepto</strong></TableCell>
                                    <TableCell align="right"><strong>Monto</strong></TableCell>
                                    <TableCell><strong>Estado</strong></TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {misQr.map((p) => (
                                    <TableRow key={p.id}>
                                        <TableCell sx={{ fontWeight: 600 }}>{p.id}</TableCell>
                                        <TableCell>{p.fecha}</TableCell>
                                        <TableCell>{p.concepto === 'Cuota' ? `Cuota ${p.cuotaNumero} del plan ${p.planId}` : `Expensas: ${(p.periodos || []).join(', ')}`}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatBs(p.monto)}</TableCell>
                                        <TableCell>
                                            <Chip size="small" label={p.estado} sx={chipEstado(p.estado)} />
                                            {p.motivo && <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>{p.motivo}</Typography>}
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {misSolicitudes.map((s) => (
                                    <TableRow key={s.id}>
                                        <TableCell sx={{ fontWeight: 600 }}>{s.id}</TableCell>
                                        <TableCell>{s.fecha}</TableCell>
                                        <TableCell>Solicitud de plan: {s.nCuotas} cuotas ({s.frecuencia.toLowerCase()})</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatBs(s.deuda)}</TableCell>
                                        <TableCell>
                                            <Chip size="small" label={s.estado} sx={chipEstado(s.estado)} />
                                            {s.planId && <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>Plan {s.planId}</Typography>}
                                            {s.motivo && <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>{s.motivo}</Typography>}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Box>
                )}
            </Paper>

            <Paper sx={{ p: { xs: 2, md: 3 }, borderRadius: 3 }}>
                <Typography variant="h3" sx={{ fontSize: '1.1rem', fontWeight: 700, mb: 1 }}>Pagos registrados</Typography>
                {misPagos.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">Todavía no hay pagos registrados.</Typography>
                ) : movil ? (
                    <Box sx={{ display: 'grid', gap: 1 }}>
                        {misPagos.map((p) => (
                            <Box key={p.id} sx={{ border: '1px solid #E4E7EB', borderRadius: 2, p: 1.5 }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{p.id} · {p.fecha}</Typography>
                                    <Chip size="small" label={p.estado} sx={{ height: 20, ...chipEstado(p.estado) }} />
                                </Box>
                                <Typography variant="body2" color="text.secondary">{p.periodoAplicado} · {p.medio}</Typography>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 0.5 }}>
                                    <Typography variant="body1" sx={{ fontWeight: 700 }}>{formatBs(totalPago(p))}</Typography>
                                    <Button size="small" startIcon={<FileDownloadOutlinedIcon />} onClick={() => descargarComprobante(p)}>Comprobante</Button>
                                </Box>
                            </Box>
                        ))}
                    </Box>
                ) : (
                    <Box sx={{ overflowX: 'auto' }}>
                        <Table size="small" sx={{ minWidth: 560, '& td': { whiteSpace: 'nowrap' } }}>
                            <TableHead>
                                <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                    <TableCell><strong>Recibo</strong></TableCell>
                                    <TableCell><strong>Fecha</strong></TableCell>
                                    <TableCell><strong>Aplicado a</strong></TableCell>
                                    <TableCell><strong>Medio</strong></TableCell>
                                    <TableCell align="right"><strong>Monto</strong></TableCell>
                                    <TableCell><strong>Estado</strong></TableCell>
                                    <TableCell align="center"><strong>Comprobante</strong></TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {misPagos.map((p) => (
                                    <TableRow key={p.id}>
                                        <TableCell sx={{ fontWeight: 600 }}>{p.id}</TableCell>
                                        <TableCell>{p.fecha}</TableCell>
                                        <TableCell sx={{ whiteSpace: 'normal !important' }}>{p.periodoAplicado}</TableCell>
                                        <TableCell>{p.medio}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700 }}>{formatBs(totalPago(p))}</TableCell>
                                        <TableCell><Chip size="small" label={p.estado} sx={chipEstado(p.estado)} /></TableCell>
                                        <TableCell align="center">
                                            <Tooltip title="Descargar comprobante (PDF)">
                                                <IconButton size="small" onClick={() => descargarComprobante(p)} aria-label={`Descargar comprobante ${p.id}`}>
                                                    <FileDownloadOutlinedIcon fontSize="small" />
                                                </IconButton>
                                            </Tooltip>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Box>
                )}
            </Paper>

            {/* QR de pago */}
            <Dialog open={!!qr} onClose={() => setQr(null)} fullWidth maxWidth="xs">
                <DialogTitle>Pagar con QR</DialogTitle>
                <DialogContent>
                    {qr && (
                        <>
                            <QrPago
                                monto={qr.monto}
                                concepto={qr.concepto === 'Cuota' ? `Cuota ${qr.cuotaNumero} · Plan ${qr.planId} · Depto. ${depto}` : `Expensas ${qr.periodos.join(', ')} · Depto. ${depto}`}
                                referencia={qr.referencia}
                                banco={banco}
                                onRegenerar={() => setQr((q) => ({ ...q, referencia: generarRef() }))}
                            />
                            <Alert severity="info" icon={false} sx={{ mt: 2, bgcolor: '#E4EEF5', color: 'text.primary' }}>
                                1. Escanea el QR con la app de tu banco y paga <strong>{formatBs(qr.monto)}</strong>.<br />
                                2. Presiona <strong>Ya pagué</strong>. Tu pago queda por confirmar hasta que la administración vea el depósito.
                            </Alert>
                            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
                        </>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setQr(null)}>Cancelar</Button>
                    <Button variant="contained" onClick={yaPague}>Ya pagué</Button>
                </DialogActions>
            </Dialog>

            {/* Solicitud de plan de cuotas */}
            <Dialog open={!!solicitud} onClose={() => setSolicitud(null)} fullWidth maxWidth="xs">
                <DialogTitle>Solicitar plan de cuotas</DialogTitle>
                <DialogContent>
                    {solicitud && (
                        <>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                                Tu deuda de <strong>{formatBs(sit.total)}</strong> se pagaría en cuotas. La administración revisa la solicitud
                                y define las condiciones (interés y multa si no pagas una cuota a tiempo).
                            </Typography>
                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Frecuencia</Typography>
                            <ToggleButtonGroup exclusive size="small" value={solicitud.frecuencia} sx={{ mb: 2 }}
                                onChange={(e, v) => v && setSolicitud((s) => ({ ...s, frecuencia: v }))}>
                                <ToggleButton value={FRECUENCIAS.MENSUAL} sx={{ textTransform: 'none', px: 3 }}>Mensual</ToggleButton>
                                <ToggleButton value={FRECUENCIAS.SEMANAL} sx={{ textTransform: 'none', px: 3 }}>Semanal</ToggleButton>
                            </ToggleButtonGroup>
                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Número de cuotas</Typography>
                            <Select fullWidth size="small" value={solicitud.nCuotas} sx={{ mb: 1 }}
                                onChange={(e) => setSolicitud((s) => ({ ...s, nCuotas: e.target.value }))}>
                                {Array.from({ length: LIMITES_CUOTAS.max - LIMITES_CUOTAS.min + 1 }, (_, i) => LIMITES_CUOTAS.min + i).map((n) => (
                                    <MenuItem key={n} value={n}>{n} cuotas · aprox. {formatBs(round2(sit.total / n))} c/u</MenuItem>
                                ))}
                            </Select>
                            <TextField fullWidth multiline minRows={2} size="small" label="Motivo (opcional)" sx={{ mt: 1 }}
                                value={solicitud.observacion} onChange={(e) => setSolicitud((s) => ({ ...s, observacion: e.target.value }))} />
                            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
                        </>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setSolicitud(null)}>Cancelar</Button>
                    <Button variant="contained" onClick={enviarSolicitud}>Enviar solicitud</Button>
                </DialogActions>
            </Dialog>

            {/* Detalle de una deuda */}
            <Dialog open={!!detalle} onClose={() => setDetalle(null)} fullWidth maxWidth="sm">
                <DialogTitle>Detalle de la deuda</DialogTitle>
                <DialogContent>{detalle && <DetalleDeuda expensaId={detalle} />}</DialogContent>
                <DialogActions><Button onClick={() => setDetalle(null)}>Cerrar</Button></DialogActions>
            </Dialog>

            <Snackbar open={!!snack} autoHideDuration={5000} onClose={() => setSnack(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
                <Alert severity="success" onClose={() => setSnack(null)} sx={{ width: '100%' }}>{snack}</Alert>
            </Snackbar>
        </DashboardLayout>
    );
}
