import { useState } from 'react';
import {
    Box, Typography, Paper, Button, Chip, Table, TableHead, TableBody, TableRow, TableCell,
    Dialog, DialogTitle, DialogContent, DialogActions, TextField, Alert,
} from '@mui/material';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import { useNavigate } from 'react-router-dom';
import {
    PAGOS_QR, confirmarPagoQr, rechazarPagoQr,
    SOLICITUDES_PLAN, rechazarSolicitud,
} from '../../constants/pagosResidenteMock';
import { formatBs } from '../../constants/finanzasMock';

const chipEstado = (estado) => {
    if (estado === 'Confirmado' || estado === 'Aprobada') return { bgcolor: '#E4F4EE', color: '#2E9D78' };
    if (estado === 'Rechazado' || estado === 'Rechazada') return { bgcolor: '#FBEAE9', color: '#D9534F' };
    return { bgcolor: '#FDF0D5', color: '#B6802A' };
};

// Pagos > Por confirmar: lo que los residentes enviaron desde "Mis pagos".
//   - Pagos con QR: el administrador los confirma al ver el deposito en el banco
//     (recien ahi se descuenta la deuda) o los rechaza con un motivo.
//   - Solicitudes de plan de cuotas: se aprueban creando el plan (Crear plan de
//     cuotas, con lo que pidio el residente ya cargado) o se rechazan con un motivo.
// gestiona = nivel Gestionar de Pagos: sin el, solo se ven los pagos y solicitudes
export default function PorConfirmar({ onCambio, gestiona = true }) {
    const navigate = useNavigate();
    const [rechazo, setRechazo] = useState(null); // { tipo: 'pago' | 'solicitud', item }
    const [motivo, setMotivo] = useState('');
    const [error, setError] = useState('');

    const confirmar = (p) => {
        try {
            const pago = confirmarPagoQr(p.id);
            onCambio?.(`Pago ${p.id} confirmado: se registró como ${pago.id} y se descontó de la deuda del Depto. ${p.depto}.`, 'success');
        } catch (e) {
            onCambio?.(e.message || 'No se pudo confirmar el pago.', 'error');
        }
    };

    const abrirRechazo = (tipo, item) => { setRechazo({ tipo, item }); setMotivo(''); setError(''); };
    const enviarRechazo = () => {
        try {
            if (rechazo.tipo === 'pago') rechazarPagoQr(rechazo.item.id, motivo);
            else rechazarSolicitud(rechazo.item.id, motivo);
            onCambio?.(`${rechazo.tipo === 'pago' ? 'Pago' : 'Solicitud'} ${rechazo.item.id} rechazado. Se le avisó al residente.`, 'info');
            setRechazo(null);
        } catch (e) {
            setError(e.message);
        }
    };

    const pendientesQr = PAGOS_QR.filter((p) => p.estado === 'Por confirmar').length;
    const pendientesSol = SOLICITUDES_PLAN.filter((s) => s.estado === 'Pendiente').length;

    return (
        <>
            <Paper sx={{ p: { xs: 2, md: 3 }, borderRadius: 3, mb: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <QrCode2Icon sx={{ color: '#1F5F8B' }} />
                    <Typography variant="h3" sx={{ fontSize: '1.1rem', fontWeight: 700 }}>Pagos con QR de residentes</Typography>
                    {pendientesQr > 0 && <Chip size="small" label={`${pendientesQr} por confirmar`} sx={chipEstado('Por confirmar')} />}
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Confirma el pago cuando veas el depósito en el banco: recién ahí se descuenta de la deuda, con la fecha en que pagó el residente.
                </Typography>
                <Box sx={{ overflowX: 'auto' }}>
                    <Table size="small" sx={{ minWidth: 820, '& td': { whiteSpace: 'nowrap' } }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                <TableCell><strong>N.º</strong></TableCell>
                                <TableCell><strong>Fecha</strong></TableCell>
                                <TableCell><strong>Depto.</strong></TableCell>
                                <TableCell><strong>Pagado por</strong></TableCell>
                                <TableCell><strong>Concepto</strong></TableCell>
                                <TableCell><strong>Referencia</strong></TableCell>
                                <TableCell align="right"><strong>Monto</strong></TableCell>
                                <TableCell><strong>Estado</strong></TableCell>
                                <TableCell align="center"><strong>Acciones</strong></TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {PAGOS_QR.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={9} align="center" sx={{ color: 'text.secondary', py: 3 }}>
                                        Todavía no hay pagos con QR enviados por los residentes.
                                    </TableCell>
                                </TableRow>
                            ) : PAGOS_QR.map((p) => (
                                <TableRow key={p.id}>
                                    <TableCell sx={{ color: 'primary.main', fontWeight: 600 }}>{p.id}</TableCell>
                                    <TableCell>{p.fecha} {p.hora}</TableCell>
                                    <TableCell>{p.depto}</TableCell>
                                    <TableCell>{p.pagadoPor}</TableCell>
                                    <TableCell>{p.concepto === 'Cuota' ? `Cuota ${p.cuotaNumero} · ${p.planId}` : (p.periodos || []).join(' / ')}</TableCell>
                                    <TableCell>{p.referencia}</TableCell>
                                    <TableCell align="right" sx={{ fontWeight: 700 }}>{formatBs(p.monto)}</TableCell>
                                    <TableCell>
                                        <Chip size="small" label={p.estado} sx={chipEstado(p.estado)} />
                                        {p.pagoRef && <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>{p.pagoRef}</Typography>}
                                        {p.motivo && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{p.motivo}</Typography>}
                                    </TableCell>
                                    <TableCell align="center">
                                        {gestiona && p.estado === 'Por confirmar' ? (
                                            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
                                                <Button size="small" variant="contained" color="success" onClick={() => confirmar(p)}>Confirmar</Button>
                                                <Button size="small" variant="outlined" color="error" onClick={() => abrirRechazo('pago', p)}>Rechazar</Button>
                                            </Box>
                                        ) : '—'}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </Box>
            </Paper>

            <Paper sx={{ p: { xs: 2, md: 3 }, borderRadius: 3 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <EventRepeatIcon sx={{ color: '#1F5F8B' }} />
                    <Typography variant="h3" sx={{ fontSize: '1.1rem', fontWeight: 700 }}>Solicitudes de plan de cuotas</Typography>
                    {pendientesSol > 0 && <Chip size="small" label={`${pendientesSol} pendiente${pendientesSol !== 1 ? 's' : ''}`} sx={chipEstado('Pendiente')} />}
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Para aprobar, crea el plan: se abre Crear plan de cuotas con lo que pidió el residente y ahí defines la multa y el interés.
                </Typography>
                <Box sx={{ overflowX: 'auto' }}>
                    <Table size="small" sx={{ minWidth: 820, '& td': { whiteSpace: 'nowrap' } }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                <TableCell><strong>N.º</strong></TableCell>
                                <TableCell><strong>Fecha</strong></TableCell>
                                <TableCell><strong>Depto.</strong></TableCell>
                                <TableCell><strong>Solicitante</strong></TableCell>
                                <TableCell><strong>Pide</strong></TableCell>
                                <TableCell align="right"><strong>Deuda</strong></TableCell>
                                <TableCell><strong>Estado</strong></TableCell>
                                <TableCell align="center"><strong>Acciones</strong></TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {SOLICITUDES_PLAN.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={8} align="center" sx={{ color: 'text.secondary', py: 3 }}>
                                        No hay solicitudes de plan de cuotas.
                                    </TableCell>
                                </TableRow>
                            ) : SOLICITUDES_PLAN.map((s) => (
                                <TableRow key={s.id}>
                                    <TableCell sx={{ color: 'primary.main', fontWeight: 600 }}>{s.id}</TableCell>
                                    <TableCell>{s.fecha}</TableCell>
                                    <TableCell>{s.depto}</TableCell>
                                    <TableCell>{s.solicitante}</TableCell>
                                    <TableCell>
                                        {s.nCuotas} cuotas · {s.frecuencia}
                                        {s.observacion && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', whiteSpace: 'normal', maxWidth: 260 }}>“{s.observacion}”</Typography>}
                                    </TableCell>
                                    <TableCell align="right" sx={{ fontWeight: 700 }}>{formatBs(s.deuda)}</TableCell>
                                    <TableCell>
                                        <Chip size="small" label={s.estado} sx={chipEstado(s.estado)} />
                                        {s.planId && <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>{s.planId}</Typography>}
                                        {s.motivo && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{s.motivo}</Typography>}
                                    </TableCell>
                                    <TableCell align="center">
                                        {gestiona && s.estado === 'Pendiente' ? (
                                            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
                                                <Button size="small" variant="contained"
                                                    onClick={() => navigate('/finanzas/pagos/plan-cuotas', { state: { solicitudId: s.id, deptoSolicitud: s.depto } })}>
                                                    Crear plan
                                                </Button>
                                                <Button size="small" variant="outlined" color="error" onClick={() => abrirRechazo('solicitud', s)}>Rechazar</Button>
                                            </Box>
                                        ) : '—'}
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </Box>
            </Paper>

            <Dialog open={!!rechazo} onClose={() => setRechazo(null)} fullWidth maxWidth="xs">
                <DialogTitle>Rechazar {rechazo?.tipo === 'pago' ? 'pago' : 'solicitud'} {rechazo?.item.id}</DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        El residente del Depto. {rechazo?.item.depto} verá este motivo en Mis pagos.
                    </Typography>
                    <TextField fullWidth multiline minRows={2} label="Motivo" autoFocus
                        placeholder={rechazo?.tipo === 'pago' ? 'Ej.: el depósito no llegó al banco' : 'Ej.: el número de cuotas es muy alto'}
                        value={motivo} onChange={(e) => { setMotivo(e.target.value); setError(''); }} />
                    {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setRechazo(null)}>Cancelar</Button>
                    <Button variant="contained" color="error" onClick={enviarRechazo}>Rechazar</Button>
                </DialogActions>
            </Dialog>
        </>
    );
}
