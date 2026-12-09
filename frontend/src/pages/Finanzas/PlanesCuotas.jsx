import { useMemo, useState } from 'react';
import {
    Box, Typography, Paper, Button, Chip, Table, TableHead, TableBody, TableRow, TableCell,
    Dialog, DialogTitle, DialogContent, DialogActions, Select, MenuItem, TextField, Alert, IconButton, Divider, LinearProgress,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import { MEDIOS_PAGO } from '../../constants/pagosMock';
import { useAuth } from '../../hooks/useAuth';
import QrPago from '../../components/QrPago';
import { cuentaPrincipal, etiquetaCuenta } from '../../constants/cajaBancosMock';

// Referencia QR de prueba: QR-AAMMDD-NNNNN
const generarRefQR = () => {
    const d = new Date();
    const stamp = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    return `QR-${stamp}-${String(Math.floor(Math.random() * 100000)).padStart(5, '0')}`;
};
import { formatBs } from '../../constants/finanzasMock';
import {
    PLANES_CUOTAS, TEXTO_MODO_INTERES, MODOS_INTERES, resumenPlan, pagarCuota, anularPlan, transferirCuotas,
} from '../../constants/planesCuotasMock';

const COLORES_ESTADO = {
    'Al dia': { bg: '#E4F4EE', color: '#2E7D5B' },
    'Con atraso': { bg: '#FBEAE9', color: '#D9534F' },
    Completado: { bg: '#E4EEF5', color: '#1F5F8B' },
    Anulado: { bg: '#EEF1F4', color: '#5B6B7A' },
    Cancelado: { bg: '#FBEAE9', color: '#B23B37' },
    'No pagada': { bg: '#FBEAE9', color: '#B23B37' },
    Pagada: { bg: '#E4F4EE', color: '#2E7D5B' },
    Pendiente: { bg: '#E4EEF5', color: '#1F5F8B' },
    Vencida: { bg: '#FBEAE9', color: '#D9534F' },
    Anulada: { bg: '#EEF1F4', color: '#5B6B7A' },
};
const ChipEstado = ({ estado }) => (
    <Chip size="small" label={estado === 'Al dia' ? 'Al día' : estado}
        sx={{ bgcolor: COLORES_ESTADO[estado]?.bg, color: COLORES_ESTADO[estado]?.color, fontWeight: 600 }} />
);

// Pestaña "Planes de cuotas" de la pantalla Pagos (requisito 5.2)
// gestiona = nivel Gestionar de Pagos: sin el, los planes solo se consultan
export default function PlanesCuotas({ onCrear, onAviso, planInicial = null, gestiona = true }) {
    const [tick, setTick] = useState(0);
    // Se puede abrir con un plan ya abierto (ej. desde Mora e intereses)
    const [verId, setVerId] = useState(() => (PLANES_CUOTAS.some((p) => p.id === planInicial) ? planInicial : null));
    const [pagarId, setPagarId] = useState(null);
    const [anularId, setAnularId] = useState(null);
    const [pago, setPago] = useState({ medio: 'Transferencia', referencia: '', pagadoPor: '' });
    // Transferencia de cuotas de un plan cancelado a "Pagos y anticipos" (la hace el administrador)
    const { user } = useAuth();
    const motivoSugerido = (id) => {
        const p = PLANES_CUOTAS.find((x) => x.id === id);
        const r = p ? resumenPlan(p) : null;
        return r?.incumplida ? `Plan incumplido: la cuota ${r.incumplida.numero} vencia el ${r.limite} y no se pago` : '';
    };
    const [motivoTraspaso, setMotivoTraspaso] = useState(() => motivoSugerido(planInicial));
    const [errorTraspaso, setErrorTraspaso] = useState('');
    const [error, setError] = useState('');

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const filas = useMemo(() => PLANES_CUOTAS.map((p) => ({ plan: p, ...resumenPlan(p) })), [tick]);
    const activos = filas.filter((f) => f.estado === 'Activo');
    const kpis = [
        { label: 'Planes activos', valor: activos.length, color: '#1F5F8B', bg: '#E4EEF5', icon: <EventRepeatIcon /> },
        { label: 'Saldo en planes', valor: formatBs(activos.reduce((s, f) => s + f.saldo, 0)), color: '#B6802A', bg: '#FDF0D5', icon: <AccountBalanceWalletIcon /> },
        { label: 'Planes cancelados', valor: filas.filter((f) => f.estado === 'Cancelado').length, color: '#D9534F', bg: '#FBEAE9', icon: <WarningAmberIcon /> },
    ];

    const ver = filas.find((f) => f.plan.id === verId) ?? null;
    const aPagar = filas.find((f) => f.plan.id === pagarId) ?? null;

    const abrirPago = (f) => {
        setError('');
        setPago({ medio: 'Transferencia', referencia: '', pagadoPor: f.plan.responsable || '' });
        setPagarId(f.plan.id);
    };

    const confirmarPago = () => {
        if (pago.medio !== 'Efectivo' && !pago.referencia.trim()) { setError('Ingrese el N.º de referencia del pago.'); return; }
        try {
            const { pago: fila, cuota, plan } = pagarCuota(pagarId, pago);
            setPagarId(null);
            setTick((t) => t + 1);
            onAviso?.({
                msg: plan.estado === 'Completado'
                    ? `Cuota ${cuota.numero}/${plan.nCuotas} pagada (${fila.id}). El plan ${plan.id} quedo completado.`
                    : `Cuota ${cuota.numero}/${plan.nCuotas} pagada (${fila.id}) por ${formatBs(fila.monto)}.`,
                sev: 'success',
            });
        } catch (e) {
            setError(e.message || 'No se pudo registrar el pago.');
        }
    };

    const confirmarAnulacion = () => {
        const plan = anularPlan(anularId, { por: user?.nombre });
        setAnularId(null);
        setVerId(null);
        setTick((t) => t + 1);
        if (plan) onAviso?.({ msg: `Plan ${plan.id} anulado. La deuda que falta vuelve a ser normal y los intereses vuelven a correr.`, sev: 'info' });
    };

    const abrirDetalle = (id) => {
        setMotivoTraspaso(motivoSugerido(id));
        setErrorTraspaso('');
        setVerId(id);
    };

    const confirmarTraspaso = () => {
        try {
            const plan = transferirCuotas(verId, { por: user?.nombre, motivo: motivoTraspaso });
            setTick((t) => t + 1);
            setErrorTraspaso('');
            onAviso?.({ msg: `Cuotas del plan ${plan.id} (${formatBs(plan.traspaso.monto)}) transferidas a Pagos y anticipos.`, sev: 'success' });
        } catch (e) {
            setErrorTraspaso(e.message);
        }
    };

    return (
        <Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 2, mb: 2 }}>
                {kpis.map((k) => (
                    <Paper key={k.label} sx={{ p: 2.5, borderRadius: 2, display: 'flex', alignItems: 'center', gap: 2 }}>
                        <Box sx={{ flexShrink: 0, width: 44, height: 44, borderRadius: '50%', bgcolor: k.bg, color: k.color, display: 'grid', placeItems: 'center' }}>
                            {k.icon}
                        </Box>
                        <Box>
                            <Typography variant="body2" color="text.secondary">{k.label}</Typography>
                            <Typography variant="h3" sx={{ fontWeight: 700, color: k.color }}>{k.valor}</Typography>
                        </Box>
                    </Paper>
                ))}
            </Box>

            <Paper sx={{ p: 3, borderRadius: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Planes de cuotas</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                    La deuda acumulada se paga en cuotas. Las expensas nuevas de cada mes se pagan aparte en "Pagos de expensas".
                </Typography>
                <Box sx={{ overflowX: 'auto' }}>
                    <Table size="small" sx={{ minWidth: 940, '& td': { whiteSpace: 'nowrap', px: 1.5 }, '& th': { px: 1.5, lineHeight: 1.25 } }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                <TableCell><strong>Plan</strong></TableCell>
                                <TableCell><strong>Dpto.</strong></TableCell>
                                <TableCell align="right"><strong>Deuda en plan</strong></TableCell>
                                <TableCell><strong>Cuotas</strong></TableCell>
                                <TableCell><strong>Interes</strong></TableCell>
                                <TableCell><strong>Proxima cuota</strong></TableCell>
                                <TableCell align="right"><strong>Total pagado</strong></TableCell>
                                <TableCell align="right"><strong>Monto a pagar</strong></TableCell>
                                <TableCell><strong>Estado</strong></TableCell>
                                <TableCell align="center"><strong>Accion</strong></TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {filas.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={10} align="center" sx={{ py: 4 }}>
                                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Todavia no hay planes de cuotas.</Typography>
                                        {gestiona && (<>
                                        <Button variant="outlined" onClick={onCrear}>Crear plan de cuotas</Button>
                                        </>)}
                                    </TableCell>
                                </TableRow>
                            ) : filas.map((f) => (
                                <TableRow key={f.plan.id} hover>
                                    <TableCell sx={{ fontWeight: 600 }}>{f.plan.id}</TableCell>
                                    <TableCell>{f.plan.depto}<Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{f.plan.responsable}</Typography></TableCell>
                                    <TableCell align="right">{formatBs(f.plan.montoInicial)}</TableCell>
                                    <TableCell sx={{ minWidth: 110 }}>
                                        <strong>{f.pagadas} de {f.plan.nCuotas}</strong>
                                        <Typography variant="caption" color="text.secondary"> · {f.plan.frecuencia.toLowerCase()}</Typography>
                                        <LinearProgress variant="determinate" value={(f.pagadas / f.plan.nCuotas) * 100}
                                            sx={{ mt: 0.5, height: 5, borderRadius: 3, bgcolor: '#E4EEF5', '& .MuiLinearProgress-bar': { bgcolor: f.estado === 'Cancelado' ? '#D9534F' : '#2E9D78' } }} />
                                    </TableCell>
                                    <TableCell>{f.plan.modoInteres === MODOS_INTERES.CONGELADO ? 'Congelado' : 'Corre'}</TableCell>
                                    <TableCell>
                                        {f.estado === 'Cancelado' ? (
                                            <Typography variant="caption" sx={{ color: '#B23B37', fontWeight: 600 }}>Cuota {f.incumplida?.numero} no pagada<br />vencia el {f.limite}</Typography>
                                        ) : f.proxima ? (
                                            <>
                                                <strong>Cuota {f.proxima.numero}</strong>
                                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>vence el {f.proxima.vence}</Typography>
                                            </>
                                        ) : <Typography variant="caption" sx={{ color: '#2E9D78', fontWeight: 600 }}>Todas pagadas</Typography>}
                                    </TableCell>
                                    <TableCell align="right" sx={{ fontWeight: 700, color: f.pagadoTotal > 0 ? '#2E9D78' : 'text.secondary' }}>{formatBs(f.pagadoTotal)}</TableCell>
                                    <TableCell align="right" sx={{ fontWeight: 700, color: f.estado === 'Activo' ? '#1F5F8B' : 'text.secondary' }}>
                                        {formatBs(f.estado === 'Activo' && f.proxima ? f.proxima.aPagar : (f.plan.cuotas[0]?.monto ?? 0))}
                                    </TableCell>
                                    <TableCell>
                                        <ChipEstado estado={f.estadoVisible} />
                                        {f.estado === 'Cancelado' && f.pagadoTotal > 0 && (
                                            <Typography variant="caption" sx={{ display: 'block', mt: 0.25, fontWeight: 600, color: f.traspaso ? '#2E9D78' : '#B6802A' }}>
                                                {f.traspaso ? 'Cuotas transferidas' : 'Cuotas por transferir'}
                                            </Typography>
                                        )}
                                    </TableCell>
                                    <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                                        <Button size="small" onClick={() => abrirDetalle(f.plan.id)}>Ver</Button>
                                        {gestiona && f.estado === 'Activo' && (
                                            <Button size="small" variant="contained" onClick={() => abrirPago(f)} sx={{ ml: 0.5 }}>Pagar cuota</Button>
                                        )}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </Box>
            </Paper>

            {/* Detalle del plan: calendario */}
            <Dialog open={!!ver} onClose={() => setVerId(null)} maxWidth="md" fullWidth>
                {ver && (
                    <>
                        <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
                            Plan {ver.plan.id} · Depto. {ver.plan.depto}
                            <ChipEstado estado={ver.estadoVisible} />
                            <Box sx={{ flex: 1 }} />
                            <IconButton onClick={() => setVerId(null)}><CloseIcon /></IconButton>
                        </DialogTitle>
                        <DialogContent dividers>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(5, 1fr)' }, gap: 2, mb: 2 }}>
                                <Dato etiqueta="Creado" valor={ver.plan.fechaCreacion} />
                                <Dato etiqueta="Deuda en plan" valor={formatBs(ver.plan.montoInicial)} />
                                <Dato etiqueta="Periodos" valor={ver.plan.periodos.join(', ')} />
                                <Dato etiqueta="Interes" valor={TEXTO_MODO_INTERES[ver.plan.modoInteres]} />
                                <Dato etiqueta="Multa si incumple" valor={ver.plan.multa > 0 ? formatBs(ver.plan.multa) : 'Sin multa'} />
                            </Box>
                            {ver.plan.observacion && (
                                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Observacion: {ver.plan.observacion}</Typography>
                            )}
                            <Box sx={{ overflowX: 'auto' }}>
                                <Table size="small" sx={{ minWidth: 620 }}>
                                    <TableHead>
                                        <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                            <TableCell><strong>Cuota</strong></TableCell>
                                            <TableCell><strong>Vence</strong></TableCell>
                                            <TableCell align="right"><strong>Monto</strong></TableCell>
                                            <TableCell><strong>Estado</strong></TableCell>
                                            <TableCell><strong>Pago</strong></TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {ver.cuotas.map((c) => (
                                            <TableRow key={c.numero} sx={ver.estado === 'Activo' && ver.proxima?.numero === c.numero ? { bgcolor: '#F1F7FC' } : undefined}>
                                                <TableCell>
                                                    {c.numero} de {ver.plan.nCuotas}
                                                    {ver.estado === 'Activo' && ver.proxima?.numero === c.numero && (
                                                        <Typography variant="caption" sx={{ display: 'block', color: '#1F5F8B', fontWeight: 700 }}>Toca pagar</Typography>
                                                    )}
                                                </TableCell>
                                                <TableCell>{c.vence}</TableCell>
                                                <TableCell align="right" sx={{ fontWeight: 700 }}>{formatBs(c.estado === 'Pagada' ? c.pagado : c.monto)}</TableCell>
                                                <TableCell><ChipEstado estado={c.estado} /></TableCell>
                                                <TableCell>{c.fechaPago ? `${c.fechaPago} · ${c.pagoRef}` : '—'}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </Box>
                            <Divider sx={{ my: 1.5 }} />
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                                <Typography variant="body2">Pagado: <strong style={{ color: '#2E9D78' }}>{formatBs(ver.pagadoTotal)}</strong></Typography>
                                {ver.estado === 'Cancelado' || ver.estado === 'Anulado'
                                    ? <Typography variant="body2" color="text.secondary">Lo que falta ahora es deuda normal (ver Mora e intereses)</Typography>
                                    : <Typography variant="body2">Saldo: <strong style={{ color: '#D9534F' }}>{formatBs(ver.saldo)}</strong></Typography>}
                            </Box>
                            {ver.estado === 'Cancelado' && (
                                <Alert severity="error" sx={{ mt: 1.5 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 700 }}>Plan incumplido: cancelado automaticamente</Typography>
                                    <Typography variant="body2">
                                        La cuota {ver.incumplida?.numero} vencia el {ver.limite} y no se pago. Lo que falta volvio a ser deuda normal
                                        (se cobra en Registrar pago) y los intereses volvieron a correr
                                        {ver.plan.modoInteres === MODOS_INTERES.CONGELADO ? ': se recalculan completos, tambien los meses que estuvieron congelados.' : '.'}
                                        {ver.plan.multa > 0 ? ` Se sumo la multa de ${formatBs(ver.plan.multa)} a la deuda.` : ''}
                                        {' '}No puede sacar otro plan hasta pagar su deuda.
                                    </Typography>
                                </Alert>
                            )}
                            {(ver.estado === 'Cancelado' || ver.estado === 'Anulado') && ver.pagadoTotal > 0 && (
                                ver.traspaso ? (
                                    <Box sx={{ mt: 1.5, p: 1.5, borderRadius: 2, bgcolor: '#E4F4EE', border: '1px solid #CDEBDD' }}>
                                        <Typography variant="body2" sx={{ fontWeight: 700, color: '#2E7D5B' }}>
                                            Cuotas transferidas a Pagos y anticipos · {formatBs(ver.traspaso.monto)}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            El {ver.traspaso.fecha} por {ver.traspaso.por}. Motivo: {ver.traspaso.motivo}.
                                        </Typography>
                                    </Box>
                                ) : (
                                    <Box sx={{ mt: 1.5, p: 1.5, borderRadius: 2, bgcolor: '#FDF0D5', border: '1px solid #F3DDB0' }}>
                                        <Typography variant="body2" sx={{ fontWeight: 700, color: '#8A5A00' }}>
                                            Cuotas pagadas por transferir: {formatBs(ver.pagadoTotal)}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                            Siguen descontando la deuda. Al transferirlas pasan a la columna "Pagos y anticipos" de Mora e intereses
                                            y queda registrado quien lo hizo, cuando y por que.
                                        </Typography>
                                        {gestiona && (<>
                                        <TextField fullWidth size="small" label="Motivo" value={motivoTraspaso}
                                            onChange={(e) => { setMotivoTraspaso(e.target.value); setErrorTraspaso(''); }} sx={{ mb: 1, bgcolor: '#fff' }} />
                                        {errorTraspaso && <Alert severity="error" sx={{ mb: 1 }}>{errorTraspaso}</Alert>}
                                        <Button variant="contained" color="warning" onClick={confirmarTraspaso}>
                                            Transferir a pagos y anticipos
                                        </Button>
                                        </>)}
                                    </Box>
                                )
                            )}
                            {ver.plan.modoInteres === MODOS_INTERES.CONTINUA && ver.estado === 'Activo' && (
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                                    El interes sigue corriendo: las cuotas incluyen el interes estimado ({formatBs(ver.plan.interesEstimado || 0)}). Si se paga antes o despues de las fechas, la ultima cuota ajusta la diferencia.
                                </Typography>
                            )}
                        </DialogContent>
                        <DialogActions>
                            {gestiona && ver.estado === 'Activo' && (
                                <Button color="error" onClick={() => setAnularId(ver.plan.id)}>Anular plan</Button>
                            )}
                            <Box sx={{ flex: 1 }} />
                            <Button onClick={() => setVerId(null)}>Cerrar</Button>
                            {gestiona && ver.estado === 'Activo' && (
                                <Button variant="contained" onClick={() => { setVerId(null); abrirPago(ver); }}>Pagar cuota</Button>
                            )}
                        </DialogActions>
                    </>
                )}
            </Dialog>

            {/* Pagar la siguiente cuota */}
            <Dialog open={!!aPagar} onClose={() => setPagarId(null)} maxWidth="xs" fullWidth>
                {aPagar && aPagar.proxima && (
                    <>
                        <DialogTitle sx={{ fontWeight: 700 }}>
                            Pagar cuota {aPagar.proxima.numero} de {aPagar.plan.nCuotas}
                            <Typography variant="body2" color="text.secondary">Plan {aPagar.plan.id} · Depto. {aPagar.plan.depto}</Typography>
                        </DialogTitle>
                        <DialogContent dividers>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">Vence</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>{aPagar.proxima.vence}</Typography>
                            </Box>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">Monto a pagar</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatBs(aPagar.proxima.monto)}</Typography>
                            </Box>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.5, borderTop: '1px dashed #CFDCEA', mt: 0.5, pt: 1, mb: 2 }}>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>Total a pagar hoy</Typography>
                                <Typography variant="h3" sx={{ fontWeight: 700, color: '#1F5F8B' }}>{formatBs(aPagar.proxima.aPagar)}</Typography>
                            </Box>

                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Medio de pago</Typography>
                            <Select fullWidth value={pago.medio} sx={{ mb: 2 }}
                                onChange={(e) => setPago((p) => ({ ...p, medio: e.target.value, referencia: e.target.value === 'QR' ? generarRefQR() : '' }))}>
                                {MEDIOS_PAGO.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
                            </Select>
                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                                N.º de referencia{pago.medio === 'Efectivo' ? ' (opcional)' : ''}
                            </Typography>
                            <TextField fullWidth value={pago.referencia} onChange={(e) => setPago((p) => ({ ...p, referencia: e.target.value }))}
                                placeholder={pago.medio === 'Efectivo' ? 'REC-00000' : '1234567890'} sx={{ mb: 2 }} />
                            {pago.medio === 'QR' && (
                                <Box sx={{ mb: 2 }}>
                                    <QrPago
                                        monto={aPagar.proxima.aPagar}
                                        concepto={`Cuota ${aPagar.proxima.numero} de ${aPagar.plan.nCuotas} · Plan ${aPagar.plan.id} · Depto. ${aPagar.plan.depto}`}
                                        referencia={pago.referencia}
                                        banco={cuentaPrincipal() ? etiquetaCuenta(cuentaPrincipal()) : ''}
                                        onRegenerar={() => setPago((p) => ({ ...p, referencia: generarRefQR() }))}
                                    />
                                </Box>
                            )}
                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Pagado por</Typography>
                            <TextField fullWidth value={pago.pagadoPor} onChange={(e) => setPago((p) => ({ ...p, pagadoPor: e.target.value }))} />
                            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
                        </DialogContent>
                        <DialogActions>
                            <Button onClick={() => setPagarId(null)}>Cancelar</Button>
                            <Button variant="contained" onClick={confirmarPago}>Registrar pago</Button>
                        </DialogActions>
                    </>
                )}
            </Dialog>

            {/* Confirmar anulacion */}
            <Dialog open={!!anularId} onClose={() => setAnularId(null)} maxWidth="xs" fullWidth>
                <DialogTitle sx={{ fontWeight: 700 }}>Anular plan {anularId}</DialogTitle>
                <DialogContent dividers>
                    <Typography variant="body2">
                        No se cobra multa. La deuda que falta vuelve a cobrarse de forma normal y los intereses vuelven
                        a correr (se recalculan completos con la regla de Configurar mora). Las cuotas ya pagadas pasan a
                        Pagos y anticipos.
                    </Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setAnularId(null)}>Cancelar</Button>
                    <Button color="error" variant="contained" onClick={confirmarAnulacion}>Anular plan</Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}

function Dato({ etiqueta, valor }) {
    return (
        <Box sx={{ minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary">{etiqueta}</Typography>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{valor}</Typography>
        </Box>
    );
}
