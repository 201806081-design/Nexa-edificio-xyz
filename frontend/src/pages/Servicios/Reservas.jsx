import { useState, useMemo } from 'react';
import {
    Box, Typography, Paper, Button, Chip, Select, MenuItem, TextField, Alert, Snackbar,
    Table, TableHead, TableBody, TableRow, TableCell, Dialog, DialogTitle, DialogContent, DialogActions,
    ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import DashboardLayout from '../../layouts/DashboardLayout';
import { useAuth } from '../../hooks/useAuth';
import { ROLES } from '../../constants/permisos';
import { deptoDeUsuario } from '../../constants/usuariosMock';
import {
    AREAS_COMUNES, areaPorId, RESERVAS, reservasDe, ocupadosDelDia, validarReserva, crearReserva,
    aprobarReserva, rechazarReserva, cancelarReserva, isoATexto,
} from '../../constants/serviciosMock';
import { formatBs } from '../../constants/finanzasMock';

const chipEstado = (estado) => {
    if (estado === 'Aprobada') return { bgcolor: '#E4F4EE', color: '#2E9D78' };
    if (estado === 'Rechazada') return { bgcolor: '#FBEAE9', color: '#D9534F' };
    if (estado === 'Cancelada') return { bgcolor: '#EEF1F4', color: '#5B6B7A' };
    return { bgcolor: '#FDF0D5', color: '#B6802A' };
};
const hoyIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const ordenar = (a, b) => (b.fecha + b.desde).localeCompare(a.fecha + a.desde);

// 12.4 Reserva de areas comunes.
//   Residente: reserva para su depto y ve/cancela sus reservas.
//   Administrador: aprueba o rechaza (con costo se cobra en la expensa) y cancela.
//   Directorio y Consulta: solo ven.
export default function Reservas() {
    const { user } = useAuth();
    const esResidente = user?.rol === ROLES.RESIDENTE;
    const esAdmin = user?.rol === ROLES.ADMINISTRADOR;
    const miDepto = esResidente ? (user?.depto ?? deptoDeUsuario(user)) : null;

    const [tick, setTick] = useState(0);
    const [filtro, setFiltro] = useState(esAdmin ? 'Pendiente' : 'Todas');
    const [form, setForm] = useState(null);
    const [rechazo, setRechazo] = useState(null);
    const [motivo, setMotivo] = useState('');
    const [error, setError] = useState('');
    const [snack, setSnack] = useState(null);

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const todas = useMemo(() => [...(esResidente ? reservasDe(miDepto) : RESERVAS)].sort(ordenar), [tick, esResidente, miDepto]);
    const lista = todas.filter((r) => filtro === 'Todas' || r.estado === filtro);
    const pendientes = RESERVAS.filter((r) => r.estado === 'Pendiente').length;

    const aviso = (msg, sev = 'success') => { setSnack({ msg, sev }); setTick((t) => t + 1); };
    const nuevo = () => {
        setForm({ area: AREAS_COMUNES[0].id, fecha: hoyIso(), desde: '18:00', hasta: '21:00', personas: 10, motivo: '' });
        setError('');
    };
    const upd = (cambios) => { setForm((f) => ({ ...f, ...cambios })); setError(''); };
    const errorForm = form ? validarReserva({ ...form, depto: miDepto }) : '';
    const guardar = () => {
        try {
            crearReserva({ ...form, depto: miDepto, solicitante: user?.nombre });
            setForm(null);
            aviso('Reserva enviada. La administración la revisará y te avisará.');
        } catch (e) { setError(e.message); }
    };
    const accion = (fn, okMsg) => {
        try { const extra = fn(); aviso(okMsg + (typeof extra === 'string' ? extra : '')); } catch (e) { aviso(e.message, 'error'); }
    };
    const enviarRechazo = () => {
        try { rechazarReserva(rechazo.id, motivo); setRechazo(null); aviso(`Reserva ${rechazo.id} rechazada. Se le avisó al residente.`, 'info'); } catch (e) { setError(e.message); }
    };

    const areaSel = form ? areaPorId(form.area) : null;
    const ocupados = form ? ocupadosDelDia(form.area, form.fecha) : [];

    return (
        <DashboardLayout>
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>{esResidente ? 'Mis reservas' : 'Reservas de áreas comunes'}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {esResidente
                    ? `Reserva el salón, el parrillero o el gimnasio para el Depto. ${miDepto ?? '—'}. Las áreas con costo se cobran en tu expensa del mes.`
                    : 'Aprueba o rechaza las reservas de los residentes. Las áreas con costo se cargan como gasto extra en la expensa del mes de la reserva.'}
            </Typography>

            {/* Areas */}
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 2, mb: 2 }}>
                {AREAS_COMUNES.map((a) => (
                    <Paper key={a.id} sx={{ p: 2, borderRadius: 2 }}>
                        <Typography variant="body1" sx={{ fontWeight: 700 }}>{a.nombre}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{a.descripcion}</Typography>
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 1 }}>
                            <Chip size="small" label={a.costo > 0 ? formatBs(a.costo) : 'Sin costo'} sx={{ bgcolor: '#E4EEF5', color: '#1F5F8B', fontWeight: 600 }} />
                            <Chip size="small" label={`${a.abre} a ${a.cierra}`} />
                            <Chip size="small" label={`Hasta ${a.capacidad} personas`} />
                        </Box>
                    </Paper>
                ))}
            </Box>

            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                <ToggleButtonGroup exclusive size="small" value={filtro} onChange={(e, v) => v && setFiltro(v)}>
                    {['Todas', 'Pendiente', 'Aprobada', 'Rechazada', 'Cancelada'].map((f) => (
                        <ToggleButton key={f} value={f} sx={{ textTransform: 'none', px: 2 }}>
                            {f}{f === 'Pendiente' && !esResidente && pendientes > 0 ? ` (${pendientes})` : ''}
                        </ToggleButton>
                    ))}
                </ToggleButtonGroup>
                {esResidente && (
                    <Button variant="contained" startIcon={<AddIcon />} onClick={nuevo} disabled={!miDepto}>Nueva reserva</Button>
                )}
            </Box>

            <Paper sx={{ borderRadius: 2, overflowX: 'auto' }}>
                <Table size="small" sx={{ minWidth: 860, '& td': { whiteSpace: 'nowrap' } }}>
                    <TableHead>
                        <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                            <TableCell><strong>N.º</strong></TableCell>
                            <TableCell><strong>Área</strong></TableCell>
                            <TableCell><strong>Fecha y horario</strong></TableCell>
                            {!esResidente && <TableCell><strong>Depto.</strong></TableCell>}
                            <TableCell><strong>Motivo</strong></TableCell>
                            <TableCell align="right"><strong>Costo</strong></TableCell>
                            <TableCell><strong>Estado</strong></TableCell>
                            <TableCell align="center"><strong>Acciones</strong></TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {lista.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={8} align="center" sx={{ color: 'text.secondary', py: 3 }}>
                                    {esResidente ? 'No tienes reservas con este filtro.' : 'No hay reservas con este filtro.'}
                                </TableCell>
                            </TableRow>
                        ) : lista.map((r) => {
                            const vigente = ['Pendiente', 'Aprobada'].includes(r.estado) && r.fecha >= hoyIso();
                            return (
                                <TableRow key={r.id}>
                                    <TableCell sx={{ fontWeight: 600, color: 'primary.main' }}>{r.id}</TableCell>
                                    <TableCell>{areaPorId(r.area)?.nombre}</TableCell>
                                    <TableCell>{isoATexto(r.fecha)} · {r.desde} a {r.hasta}</TableCell>
                                    {!esResidente && <TableCell>{r.depto} · {r.solicitante}</TableCell>}
                                    <TableCell sx={{ whiteSpace: 'normal !important', maxWidth: 200 }}>{r.motivo || '—'} · {r.personas} pers.</TableCell>
                                    <TableCell align="right">{r.costo > 0 ? formatBs(r.costo) : '—'}</TableCell>
                                    <TableCell>
                                        <Chip size="small" label={r.estado} sx={chipEstado(r.estado)} />
                                        {r.motivoRechazo && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', whiteSpace: 'normal' }}>{r.motivoRechazo}</Typography>}
                                    </TableCell>
                                    <TableCell align="center">
                                        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
                                            {esAdmin && r.estado === 'Pendiente' && (
                                                <>
                                                    <Button size="small" variant="contained" color="success"
                                                        onClick={() => accion(() => aprobarReserva(r.id), `Reserva ${r.id} aprobada${r.costo > 0 ? ': el costo se cargó a la expensa del mes.' : '.'}`)}>
                                                        Aprobar
                                                    </Button>
                                                    <Button size="small" variant="outlined" color="error" onClick={() => { setRechazo(r); setMotivo(''); setError(''); }}>Rechazar</Button>
                                                </>
                                            )}
                                            {(esResidente || (esAdmin && r.estado === 'Aprobada')) && vigente && (
                                                <Button size="small" color="error"
                                                    onClick={() => accion(() => cancelarReserva(r.id, { por: esResidente ? 'Residente' : 'Administrador' }), `Reserva ${r.id} cancelada.`)}>
                                                    Cancelar
                                                </Button>
                                            )}
                                            {!vigente && r.estado !== 'Pendiente' && '—'}
                                        </Box>
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            </Paper>

            {/* Nueva reserva (residente) */}
            <Dialog open={!!form} onClose={() => setForm(null)} fullWidth maxWidth="sm">
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><EventAvailableIcon color="primary" /> Nueva reserva</DialogTitle>
                <DialogContent dividers>
                    {form && (
                        <Box sx={{ display: 'grid', gap: 2 }}>
                            <Box>
                                <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Área</Typography>
                                <Select fullWidth size="small" value={form.area} onChange={(e) => upd({ area: e.target.value })}>
                                    {AREAS_COMUNES.map((a) => <MenuItem key={a.id} value={a.id}>{a.nombre} · {a.costo > 0 ? formatBs(a.costo) : 'sin costo'}</MenuItem>)}
                                </Select>
                                {areaSel && (
                                    <Typography variant="caption" color="text.secondary">
                                        De {areaSel.abre} a {areaSel.cierra} · máximo {areaSel.maxHoras} h · hasta {areaSel.capacidad} personas
                                    </Typography>
                                )}
                            </Box>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr 1fr' }, gap: 2 }}>
                                <TextField size="small" type="date" label="Fecha" value={form.fecha} onChange={(e) => upd({ fecha: e.target.value })}
                                    slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: hoyIso() } }} />
                                <TextField size="small" type="time" label="Desde" value={form.desde} onChange={(e) => upd({ desde: e.target.value })}
                                    slotProps={{ inputLabel: { shrink: true } }} />
                                <TextField size="small" type="time" label="Hasta" value={form.hasta} onChange={(e) => upd({ hasta: e.target.value })}
                                    slotProps={{ inputLabel: { shrink: true } }} />
                            </Box>
                            {ocupados.length > 0 && (
                                <Alert severity="info" icon={false} sx={{ py: 0 }}>
                                    Ocupado ese día: {ocupados.map((o) => `${o.desde} a ${o.hasta}`).join(' · ')}
                                </Alert>
                            )}
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 2fr' }, gap: 2 }}>
                                <TextField size="small" type="number" label="Personas" value={form.personas}
                                    onChange={(e) => upd({ personas: e.target.value })} slotProps={{ htmlInput: { min: 1 } }} />
                                <TextField size="small" label="Motivo (opcional)" value={form.motivo} onChange={(e) => upd({ motivo: e.target.value })} />
                            </Box>
                            {(error || errorForm) && <Alert severity={error ? 'error' : 'warning'}>{error || errorForm}</Alert>}
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setForm(null)}>Cancelar</Button>
                    <Button variant="contained" onClick={guardar} disabled={!!errorForm}>Enviar reserva</Button>
                </DialogActions>
            </Dialog>

            <Dialog open={!!rechazo} onClose={() => setRechazo(null)} fullWidth maxWidth="xs">
                <DialogTitle>Rechazar reserva {rechazo?.id}</DialogTitle>
                <DialogContent>
                    <TextField fullWidth multiline minRows={2} label="Motivo" autoFocus sx={{ mt: 1 }}
                        placeholder="Ej.: el salón está en mantenimiento ese día"
                        value={motivo} onChange={(e) => { setMotivo(e.target.value); setError(''); }} />
                    {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setRechazo(null)}>Cancelar</Button>
                    <Button variant="contained" color="error" onClick={enviarRechazo}>Rechazar</Button>
                </DialogActions>
            </Dialog>

            <Snackbar open={!!snack} autoHideDuration={4500} onClose={() => setSnack(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
                <Alert severity={snack?.sev || 'success'} onClose={() => setSnack(null)} sx={{ width: '100%' }}>{snack?.msg}</Alert>
            </Snackbar>
        </DashboardLayout>
    );
}
