import { useState, useMemo } from 'react';
import {
    Box, Typography, Paper, Button, Chip, Select, MenuItem, TextField, Alert, Snackbar,
    Table, TableHead, TableBody, TableRow, TableCell, Dialog, DialogTitle, DialogContent, DialogActions,
    ToggleButton, ToggleButtonGroup, useMediaQuery,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import { usePermisos } from '../../hooks/usePermisos';
import DashboardLayout from '../../layouts/DashboardLayout';
import { useAuth } from '../../hooks/useAuth';
import { ROLES } from '../../constants/permisos';
import { deptoDeUsuario } from '../../constants/usuariosMock';
import {
    AREAS_COMUNES, areasActivas, areaPorId, guardarArea, eliminarArea, RESERVAS, reservasDe, ocupadosDelDia, validarReserva, crearReserva,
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
    // Quien tiene el nivel Gestionar de esta pantalla (por defecto, solo el Administrador)
    const { puedeGestionar } = usePermisos();
    const esAdmin = puedeGestionar('reservas');
    const movil = useMediaQuery((t) => t.breakpoints.down('sm'));
    const miDepto = esResidente ? (user?.depto ?? deptoDeUsuario(user)) : null;

    const [tick, setTick] = useState(0);
    const [filtro, setFiltro] = useState(esAdmin ? 'Pendiente' : 'Todas');
    const [form, setForm] = useState(null);
    const [rechazo, setRechazo] = useState(null);
    const [motivo, setMotivo] = useState('');
    const [error, setError] = useState('');
    const [snack, setSnack] = useState(null);
    // Areas comunes (las registra el administrador)
    const [areaForm, setAreaForm] = useState(null);
    const [errorArea, setErrorArea] = useState('');
    const AREA_NUEVA = { nombre: '', descripcion: '', costo: 0, capacidad: 10, abre: '08:00', cierra: '22:00', maxHoras: 4, activa: true };
    const guardarAreaForm = () => {
        const err = guardarArea(areaForm);
        if (err) { setErrorArea(err); return; }
        setAreaForm(null);
        aviso(areaForm.id ? 'Área actualizada.' : 'Área agregada: los residentes ya pueden reservarla.');
    };
    const quitarArea = (a) => {
        const err = eliminarArea(a.id);
        aviso(err || `${a.nombre} se quitó.`, err ? 'warning' : 'success');
    };
    const areasVisibles = esAdmin ? AREAS_COMUNES : areasActivas();

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const todas = useMemo(() => [...(esResidente ? reservasDe(miDepto) : RESERVAS)].sort(ordenar), [tick, esResidente, miDepto]);
    const lista = todas.filter((r) => filtro === 'Todas' || r.estado === filtro);
    const pendientes = RESERVAS.filter((r) => r.estado === 'Pendiente').length;

    const aviso = (msg, sev = 'success') => { setSnack({ msg, sev }); setTick((t) => t + 1); };
    const nuevo = () => {
        setForm({ area: areasActivas()[0]?.id ?? '', fecha: hoyIso(), desde: '18:00', hasta: '21:00', personas: 10, motivo: '' });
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

    // Botones de cada reserva (tabla en escritorio, tarjeta en el celular)
    const acciones = (r) => {
        const vigente = ['Pendiente', 'Aprobada'].includes(r.estado) && r.fecha >= hoyIso();
        return (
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
        );
    };

    const areaSel = form ? areaPorId(form.area) : null;
    const ocupados = form ? ocupadosDelDia(form.area, form.fecha) : [];

    return (
        <DashboardLayout>
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>{esResidente ? 'Mis reservas' : 'Reservas de áreas comunes'}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {esResidente
                    ? `Reserva un área común del edificio para el Depto. ${miDepto ?? '—'}.`
                    : 'Registra las áreas comunes que tiene el edificio y revisa las reservas de los residentes.'}
            </Typography>

            <Alert severity="info" icon={false} sx={{ bgcolor: '#E4EEF5', color: 'text.primary', mb: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>¿Cómo funciona?</Typography>
                <Typography variant="body2">
                    1. {esResidente ? 'Eliges el área, la fecha y el horario.' : 'El residente elige el área, la fecha y el horario.'} La reserva queda <strong>Pendiente</strong>.<br />
                    2. La administración la <strong>aprueba</strong> o la <strong>rechaza</strong> con un motivo{esResidente ? ', y te avisa' : ''}.<br />
                    3. Si el área tiene costo, se cobra junto con la <strong>expensa del mes</strong> de la reserva (como gasto extra).<br />
                    No se puede reservar un horario ocupado ni con deuda vencida. {esResidente ? 'Puedes cancelar hasta el día de la reserva.' : ''}
                </Typography>
            </Alert>

            {/* Areas */}
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                <Typography variant="body1" sx={{ fontWeight: 700 }}>Áreas comunes</Typography>
                {esAdmin && (
                    <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => { setAreaForm({ ...AREA_NUEVA }); setErrorArea(''); }}>
                        Agregar área
                    </Button>
                )}
            </Box>
            {areasVisibles.length === 0 && (
                <Alert severity="info" sx={{ mb: 2 }}>
                    {esAdmin
                        ? 'Todavía no registraste áreas comunes. Agrega las que tenga el edificio (salón, parrillero, gimnasio...).'
                        : 'El edificio todavía no tiene áreas comunes habilitadas para reservar.'}
                </Alert>
            )}
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 2, mb: 2 }}>
                {areasVisibles.map((a) => (
                    <Paper key={a.id} sx={{ p: 2, borderRadius: 2, opacity: a.activa ? 1 : 0.6 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Typography variant="body1" sx={{ fontWeight: 700, flex: 1 }}>{a.nombre}</Typography>
                            {!a.activa && <Chip size="small" label="Desactivada" />}
                            {esAdmin && (
                                <>
                                    <Button size="small" sx={{ minWidth: 0 }} aria-label={`Editar ${a.nombre}`}
                                        onClick={() => { setAreaForm({ ...a }); setErrorArea(''); }}><EditOutlinedIcon fontSize="small" /></Button>
                                    <Button size="small" color="error" sx={{ minWidth: 0 }} aria-label={`Quitar ${a.nombre}`}
                                        onClick={() => quitarArea(a)}><DeleteOutlineIcon fontSize="small" /></Button>
                                </>
                            )}
                        </Box>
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
                <ToggleButtonGroup exclusive size="small" value={filtro} onChange={(e, v) => v && setFiltro(v)} sx={{ maxWidth: '100%', overflowX: 'auto', '& .MuiToggleButton-root': { whiteSpace: 'nowrap' } }}>
                    {['Todas', 'Pendiente', 'Aprobada', 'Rechazada', 'Cancelada'].map((f) => (
                        <ToggleButton key={f} value={f} sx={{ textTransform: 'none', px: 2 }}>
                            {f}{f === 'Pendiente' && !esResidente && pendientes > 0 ? ` (${pendientes})` : ''}
                        </ToggleButton>
                    ))}
                </ToggleButtonGroup>
                {esResidente && (
                    <Button variant="contained" startIcon={<AddIcon />} onClick={nuevo} disabled={!miDepto || areasActivas().length === 0}>Nueva reserva</Button>
                )}
            </Box>

            {movil ? (
                <Box sx={{ display: 'grid', gap: 1.5 }}>
                    {lista.length === 0 && (
                        <Paper sx={{ p: 3, borderRadius: 2, textAlign: 'center', color: 'text.secondary' }}>
                            {esResidente ? 'No tienes reservas con este filtro.' : 'No hay reservas con este filtro.'}
                        </Paper>
                    )}
                    {lista.map((r) => (
                        <Paper key={r.id} sx={{ p: 2, borderRadius: 2 }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, alignItems: 'center' }}>
                                <Typography variant="body1" sx={{ fontWeight: 700 }}>{areaPorId(r.area)?.nombre}</Typography>
                                <Chip size="small" label={r.estado} sx={chipEstado(r.estado)} />
                            </Box>
                            <Typography variant="body2">{isoATexto(r.fecha)} · {r.desde} a {r.hasta}</Typography>
                            <Typography variant="body2" color="text.secondary">
                                {!esResidente && `Depto ${r.depto} · `}{r.motivo || 'Sin motivo'} · {r.personas} pers.{r.costo > 0 ? ` · ${formatBs(r.costo)}` : ''}
                            </Typography>
                            {r.motivoRechazo && <Typography variant="caption" color="text.secondary">{r.motivoRechazo}</Typography>}
                            <Box sx={{ mt: 1, '& > div': { justifyContent: 'flex-end' } }}>{acciones(r)}</Box>
                        </Paper>
                    ))}
                </Box>
            ) : (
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
                                        {acciones(r)}
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            </Paper>
            )}

            {/* Nueva reserva (residente) */}
            <Dialog open={!!form} onClose={() => setForm(null)} fullWidth maxWidth="sm">
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><EventAvailableIcon color="primary" /> Nueva reserva</DialogTitle>
                <DialogContent dividers>
                    {form && (
                        <Box sx={{ display: 'grid', gap: 2 }}>
                            <Box>
                                <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Área</Typography>
                                <Select fullWidth size="small" value={form.area} onChange={(e) => upd({ area: e.target.value })}>
                                    {areasActivas().map((a) => <MenuItem key={a.id} value={a.id}>{a.nombre} · {a.costo > 0 ? formatBs(a.costo) : 'sin costo'}</MenuItem>)}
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

            {/* Area comun (administrador) */}
            <Dialog open={!!areaForm} onClose={() => setAreaForm(null)} fullWidth maxWidth="sm">
                <DialogTitle>{areaForm?.id ? `Editar ${areaForm.nombre}` : 'Agregar área común'}</DialogTitle>
                <DialogContent dividers>
                    {areaForm && (
                        <Box sx={{ display: 'grid', gap: 2 }}>
                            <TextField size="small" label="Nombre" placeholder="Ej.: Salón de eventos" value={areaForm.nombre}
                                onChange={(e) => { setAreaForm({ ...areaForm, nombre: e.target.value }); setErrorArea(''); }} />
                            <TextField size="small" label="Descripción (opcional)" placeholder="Qué incluye, reglas de uso" value={areaForm.descripcion}
                                onChange={(e) => setAreaForm({ ...areaForm, descripcion: e.target.value })} />
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' }, gap: 2 }}>
                                <TextField size="small" type="number" label="Costo (Bs)" value={areaForm.costo} helperText="0 = sin costo"
                                    onChange={(e) => { setAreaForm({ ...areaForm, costo: e.target.value }); setErrorArea(''); }} />
                                <TextField size="small" type="number" label="Capacidad" value={areaForm.capacidad}
                                    onChange={(e) => { setAreaForm({ ...areaForm, capacidad: e.target.value }); setErrorArea(''); }} />
                                <TextField size="small" type="time" label="Abre" value={areaForm.abre} slotProps={{ inputLabel: { shrink: true } }}
                                    onChange={(e) => { setAreaForm({ ...areaForm, abre: e.target.value }); setErrorArea(''); }} />
                                <TextField size="small" type="time" label="Cierra" value={areaForm.cierra} slotProps={{ inputLabel: { shrink: true } }}
                                    onChange={(e) => { setAreaForm({ ...areaForm, cierra: e.target.value }); setErrorArea(''); }} />
                            </Box>
                            <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                                <TextField size="small" type="number" label="Máx. horas por reserva" value={areaForm.maxHoras} sx={{ width: 200 }}
                                    onChange={(e) => { setAreaForm({ ...areaForm, maxHoras: e.target.value }); setErrorArea(''); }} />
                                <FormControlLabel control={<Switch checked={areaForm.activa !== false} onChange={(e) => setAreaForm({ ...areaForm, activa: e.target.checked })} />}
                                    label={areaForm.activa !== false ? 'Disponible para reservar' : 'Desactivada'} />
                            </Box>
                            {errorArea && <Alert severity="error">{errorArea}</Alert>}
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setAreaForm(null)}>Cancelar</Button>
                    <Button variant="contained" onClick={guardarAreaForm}>Guardar</Button>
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
