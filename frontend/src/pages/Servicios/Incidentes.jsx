import { useState, useMemo } from 'react';
import {
    Box, Typography, Paper, Button, Chip, Select, MenuItem, TextField, Alert, Snackbar,
    Table, TableHead, TableBody, TableRow, TableCell, Dialog, DialogTitle, DialogContent, DialogActions,
    ToggleButton, ToggleButtonGroup, IconButton, Tooltip, Divider,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined';
import DashboardLayout from '../../layouts/DashboardLayout';
import { useAuth } from '../../hooks/useAuth';
import { ROLES } from '../../constants/permisos';
import { deptoDeUsuario } from '../../constants/usuariosMock';
import {
    INCIDENTES, incidentesDe, reportarIncidente, actualizarIncidente, CATEGORIAS_INCIDENTE,
    ESTADOS_INCIDENTE, PRIORIDADES_INCIDENTE, empleadosActivos, nombreEmpleado,
} from '../../constants/serviciosMock';

const chipEstado = (estado) => {
    if (estado === 'Resuelto') return { bgcolor: '#E4F4EE', color: '#2E9D78' };
    if (estado === 'En proceso') return { bgcolor: '#E4EEF5', color: '#1F5F8B' };
    return { bgcolor: '#FDF0D5', color: '#B6802A' };
};
const chipPrioridad = (p) => {
    if (p === 'Alta') return { bgcolor: '#FBEAE9', color: '#D9534F' };
    if (p === 'Media') return { bgcolor: '#FDF0D5', color: '#B6802A' };
    return { bgcolor: '#EEF1F4', color: '#5B6B7A' };
};

// 12.5 Reporte de incidentes.
//   Residente: reporta (con foto opcional) y sigue el estado de sus reportes.
//   Administrador: también puede registrar, asigna a un empleado de Personal y
//   cambia el estado dejando una nota. Directorio y Consulta: solo ven.
export default function Incidentes() {
    const { user } = useAuth();
    const esResidente = user?.rol === ROLES.RESIDENTE;
    const esAdmin = user?.rol === ROLES.ADMINISTRADOR;
    const miDepto = esResidente ? (user?.depto ?? deptoDeUsuario(user)) : null;

    const [tick, setTick] = useState(0);
    const [filtro, setFiltro] = useState('Abiertos');
    const [form, setForm] = useState(null);
    const [sel, setSel] = useState(null);
    const [gestion, setGestion] = useState({ estado: '', asignadoA: '', nota: '' });
    const [error, setError] = useState('');
    const [snack, setSnack] = useState(null);

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const todos = useMemo(() => [...(esResidente ? incidentesDe(miDepto) : INCIDENTES)], [tick, esResidente, miDepto]);
    const lista = todos.filter((i) => filtro === 'Todos' || (filtro === 'Abiertos' ? i.estado !== 'Resuelto' : i.estado === filtro));
    const abiertos = todos.filter((i) => i.estado !== 'Resuelto').length;

    const aviso = (msg, sev = 'success') => { setSnack({ msg, sev }); setTick((t) => t + 1); };
    const nuevo = () => {
        setForm({ categoria: CATEGORIAS_INCIDENTE[0], ubicacion: miDepto ? `Depto ${miDepto}` : '', descripcion: '', prioridad: 'Media', foto: null });
        setError('');
    };
    const guardar = () => {
        try {
            const inc = reportarIncidente({ ...form, depto: miDepto, reportadoPor: user?.nombre });
            setForm(null);
            aviso(`Incidente ${inc.id} reportado. La administración te avisará cuando lo atienda.`);
        } catch (e) { setError(e.message); }
    };
    const abrir = (i) => { setSel(i); setGestion({ estado: i.estado, asignadoA: i.asignadoA || '', nota: '' }); setError(''); };
    const guardarGestion = () => {
        try {
            actualizarIncidente(sel.id, { ...gestion, por: user?.nombre || 'Administrador' });
            setGestion((g) => ({ ...g, nota: '' }));
            setError('');
            aviso(`Incidente ${sel.id} actualizado. Se le avisó al residente.`);
        } catch (e) { setError(e.message); }
    };

    return (
        <DashboardLayout>
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>{esResidente ? 'Mis incidentes' : 'Incidentes'}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {esResidente
                    ? 'Reporta problemas del edificio (fugas, luz, ascensor, seguridad...) y sigue cómo se atienden.'
                    : 'Reportes de los residentes: asígnalos al personal y actualiza su estado.'}
                {abiertos > 0 && <> · <strong>{abiertos} abierto{abiertos !== 1 ? 's' : ''}</strong></>}
            </Typography>

            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                <ToggleButtonGroup exclusive size="small" value={filtro} onChange={(e, v) => v && setFiltro(v)}>
                    {['Abiertos', ...ESTADOS_INCIDENTE, 'Todos'].map((f) => (
                        <ToggleButton key={f} value={f} sx={{ textTransform: 'none', px: 2 }}>{f}</ToggleButton>
                    ))}
                </ToggleButtonGroup>
                {(esResidente || esAdmin) && (
                    <Button variant="contained" startIcon={<AddIcon />} onClick={nuevo}>Reportar incidente</Button>
                )}
            </Box>

            <Paper sx={{ borderRadius: 2, overflowX: 'auto' }}>
                <Table size="small" sx={{ minWidth: 860, '& td': { whiteSpace: 'nowrap' } }}>
                    <TableHead>
                        <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                            <TableCell><strong>N.º</strong></TableCell>
                            <TableCell><strong>Fecha</strong></TableCell>
                            {!esResidente && <TableCell><strong>Reportado por</strong></TableCell>}
                            <TableCell><strong>Categoría</strong></TableCell>
                            <TableCell><strong>Ubicación</strong></TableCell>
                            <TableCell><strong>Prioridad</strong></TableCell>
                            <TableCell><strong>Asignado a</strong></TableCell>
                            <TableCell><strong>Estado</strong></TableCell>
                            <TableCell align="center"><strong>Ver</strong></TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {lista.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={9} align="center" sx={{ color: 'text.secondary', py: 3 }}>No hay incidentes con este filtro.</TableCell>
                            </TableRow>
                        ) : lista.map((i) => (
                            <TableRow key={i.id}>
                                <TableCell sx={{ fontWeight: 600, color: 'primary.main' }}>{i.id}</TableCell>
                                <TableCell>{i.fecha}</TableCell>
                                {!esResidente && <TableCell>{i.depto ? `${i.depto} · ` : ''}{i.reportadoPor}</TableCell>}
                                <TableCell>{i.categoria}</TableCell>
                                <TableCell sx={{ whiteSpace: 'normal !important', maxWidth: 200 }}>{i.ubicacion}</TableCell>
                                <TableCell><Chip size="small" label={i.prioridad} sx={chipPrioridad(i.prioridad)} /></TableCell>
                                <TableCell>{nombreEmpleado(i.asignadoA) || '—'}</TableCell>
                                <TableCell><Chip size="small" label={i.estado} sx={chipEstado(i.estado)} /></TableCell>
                                <TableCell align="center">
                                    <Tooltip title={esAdmin ? 'Ver y gestionar' : 'Ver detalle'}>
                                        <IconButton size="small" onClick={() => abrir(i)}><VisibilityOutlinedIcon fontSize="small" /></IconButton>
                                    </Tooltip>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Paper>

            {/* Reportar */}
            <Dialog open={!!form} onClose={() => setForm(null)} fullWidth maxWidth="sm">
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><ReportProblemOutlinedIcon color="warning" /> Reportar incidente</DialogTitle>
                <DialogContent dividers>
                    {form && (
                        <Box sx={{ display: 'grid', gap: 2 }}>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr' }, gap: 2 }}>
                                <Box>
                                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Categoría</Typography>
                                    <Select fullWidth size="small" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
                                        {CATEGORIAS_INCIDENTE.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                                    </Select>
                                </Box>
                                <Box>
                                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Urgencia</Typography>
                                    <Select fullWidth size="small" value={form.prioridad} onChange={(e) => setForm({ ...form, prioridad: e.target.value })}>
                                        {PRIORIDADES_INCIDENTE.map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
                                    </Select>
                                </Box>
                            </Box>
                            <TextField size="small" label="¿Dónde ocurre?" placeholder="Ej.: pasillo del 2.º piso" value={form.ubicacion}
                                onChange={(e) => setForm({ ...form, ubicacion: e.target.value })} />
                            <TextField multiline minRows={3} label="Descripción" placeholder="Cuenta qué pasa y desde cuándo"
                                value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} />
                            <Box>
                                <Button component="label" variant="outlined" startIcon={<PhotoCameraOutlinedIcon />} size="small">
                                    {form.foto ? 'Cambiar foto' : 'Adjuntar foto (opcional)'}
                                    <input hidden type="file" accept="image/*" onChange={(e) => setForm({ ...form, foto: e.target.files?.[0] || null })} />
                                </Button>
                                {form.foto && <Typography variant="caption" sx={{ ml: 1 }}>{form.foto.name}</Typography>}
                            </Box>
                            {error && <Alert severity="error">{error}</Alert>}
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setForm(null)}>Cancelar</Button>
                    <Button variant="contained" onClick={guardar}>Enviar reporte</Button>
                </DialogActions>
            </Dialog>

            {/* Detalle / gestion */}
            <Dialog open={!!sel} onClose={() => setSel(null)} fullWidth maxWidth="sm">
                {sel && (
                    <>
                        <DialogTitle>
                            {sel.id} · {sel.categoria}
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                {sel.fecha} · {sel.depto ? `Depto ${sel.depto} · ` : ''}{sel.reportadoPor}
                            </Typography>
                        </DialogTitle>
                        <DialogContent dividers>
                            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
                                <Chip size="small" label={sel.estado} sx={chipEstado(sel.estado)} />
                                <Chip size="small" label={`Urgencia ${sel.prioridad}`} sx={chipPrioridad(sel.prioridad)} />
                                {sel.asignadoA && <Chip size="small" label={`Asignado a ${nombreEmpleado(sel.asignadoA)}`} />}
                            </Box>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>{sel.ubicacion}</Typography>
                            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mb: 1.5 }}>{sel.descripcion}</Typography>
                            {sel.foto && (
                                <Box component="img" src={sel.foto.url} alt={`Foto del incidente ${sel.id}`}
                                    sx={{ maxWidth: '100%', maxHeight: 260, borderRadius: 2, border: '1px solid #CFDCEA', mb: 1.5 }} />
                            )}

                            <Divider sx={{ my: 1.5 }} />
                            <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>Seguimiento</Typography>
                            {sel.historial.map((h, k) => (
                                <Box key={k} sx={{ display: 'flex', gap: 1.5, mb: 1 }}>
                                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', mt: 0.8, flexShrink: 0, bgcolor: chipEstado(h.estado).color }} />
                                    <Box>
                                        <Typography variant="body2"><strong>{h.estado}</strong>{h.nota ? ` — ${h.nota}` : ''}</Typography>
                                        <Typography variant="caption" color="text.secondary">{h.fecha} · {h.por}</Typography>
                                    </Box>
                                </Box>
                            ))}

                            {esAdmin && (
                                <>
                                    <Divider sx={{ my: 1.5 }} />
                                    <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>Atender</Typography>
                                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mb: 2 }}>
                                        <Select size="small" value={gestion.estado} onChange={(e) => setGestion({ ...gestion, estado: e.target.value })}>
                                            {ESTADOS_INCIDENTE.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                                        </Select>
                                        <Select size="small" displayEmpty value={gestion.asignadoA} onChange={(e) => setGestion({ ...gestion, asignadoA: e.target.value })}>
                                            <MenuItem value="">Sin asignar</MenuItem>
                                            {empleadosActivos().map((e) => <MenuItem key={e.id} value={e.id}>{e.nombre} · {e.cargo}</MenuItem>)}
                                        </Select>
                                    </Box>
                                    <TextField fullWidth multiline minRows={2} size="small" label="Nota para el residente"
                                        placeholder={gestion.estado === 'Resuelto' ? 'Explica cómo se resolvió' : 'Ej.: el plomero irá mañana a las 9:00'}
                                        value={gestion.nota} onChange={(e) => { setGestion({ ...gestion, nota: e.target.value }); setError(''); }} />
                                    {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}
                                </>
                            )}
                        </DialogContent>
                        <DialogActions>
                            <Button onClick={() => setSel(null)}>Cerrar</Button>
                            {esAdmin && <Button variant="contained" onClick={guardarGestion}>Guardar</Button>}
                        </DialogActions>
                    </>
                )}
            </Dialog>

            <Snackbar open={!!snack} autoHideDuration={4500} onClose={() => setSnack(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
                <Alert severity={snack?.sev || 'success'} onClose={() => setSnack(null)} sx={{ width: '100%' }}>{snack?.msg}</Alert>
            </Snackbar>
        </DashboardLayout>
    );
}
