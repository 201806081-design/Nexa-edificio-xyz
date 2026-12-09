import { useState, useMemo } from 'react';
import {
    Box, Typography, Paper, Button, Chip, Select, MenuItem, TextField, Alert, Snackbar,
    Table, TableHead, TableBody, TableRow, TableCell, Dialog, DialogTitle, DialogContent, DialogActions,
    ToggleButton, ToggleButtonGroup, IconButton, Menu, Divider, Checkbox, FormControlLabel, RadioGroup, Radio,
    ListItemIcon, useMediaQuery,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import PersonAddAltOutlinedIcon from '@mui/icons-material/PersonAddAltOutlined';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import ReplayIcon from '@mui/icons-material/Replay';
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined';
import { usePermisos } from '../../hooks/usePermisos';
import DashboardLayout from '../../layouts/DashboardLayout';
import { useAuth } from '../../hooks/useAuth';
import { ROLES } from '../../constants/permisos';
import { deptoDeUsuario } from '../../constants/usuariosMock';
import { numerosDepto } from '../../constants/edificioMock';
import {
    INCIDENTES, incidentesDe, reportarIncidente, actualizarIncidente, CATEGORIAS_INCIDENTE,
    PRIORIDADES_INCIDENTE, empleadosActivos, nombreEmpleado, OPCIONES_AVISO, PISOS, textoAviso,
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

const ESTADOS_AYUDA = [
    { estado: 'Reportado', texto: 'nuevo: todavía nadie lo atiende.' },
    { estado: 'En proceso', texto: 'la administración lo asignó a alguien del personal que lo está atendiendo.' },
    { estado: 'Resuelto', texto: 'ya se solucionó; la nota explica qué se hizo.' },
];

// 12.5 Reporte de incidentes.
//   Residente: reporta (con foto y a quien avisar) y ve los suyos y los que le avisaron.
//   Administrador: también reporta; asigna a un empleado de Personal (pasa a En proceso)
//   y lo marca como Resuelto con una nota. Directorio y Consulta: solo ven.
export default function Incidentes() {
    const { user } = useAuth();
    const esResidente = user?.rol === ROLES.RESIDENTE;
    // Quien tiene el nivel Gestionar de esta pantalla (por defecto, solo el Administrador)
    const { puedeGestionar } = usePermisos();
    const esAdmin = puedeGestionar('incidentes');
    const movil = useMediaQuery((t) => t.breakpoints.down('sm'));
    const miDepto = esResidente ? (user?.depto ?? deptoDeUsuario(user)) : null;

    const [tick, setTick] = useState(0);
    const [filtro, setFiltro] = useState('Abiertos');
    const [form, setForm] = useState(null);
    const [sel, setSel] = useState(null);          // incidente del detalle
    const [menu, setMenu] = useState(null);        // { anchor, inc }
    const [accion, setAccion] = useState(null);    // { tipo: 'asignar' | 'resolver' | 'reabrir', inc, asignadoA, nota }
    const [error, setError] = useState('');
    const [snack, setSnack] = useState(null);

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const todos = useMemo(() => [...(esResidente ? incidentesDe(miDepto) : INCIDENTES)], [tick, esResidente, miDepto]);
    const lista = todos.filter((i) => filtro === 'Todos' || (filtro === 'Abiertos' ? i.estado !== 'Resuelto' : i.estado === filtro));
    const cuenta = (f) => todos.filter((i) => (f === 'Abiertos' ? i.estado !== 'Resuelto' : f === 'Todos' || i.estado === f)).length;

    const aviso = (msg, sev = 'success') => { setSnack({ msg, sev }); setTick((t) => t + 1); };

    // --- Reportar ---
    const nuevo = () => {
        setForm({
            categoria: CATEGORIAS_INCIDENTE[0], ubicacion: miDepto ? `Depto ${miDepto}` : '', descripcion: '', prioridad: 'Media', foto: null,
            avisar: { tipo: esResidente ? 'admin' : 'todos', piso: PISOS()[0] ?? '', deptos: [] },
        });
        setError('');
    };
    const upd = (c) => { setForm((f) => ({ ...f, ...c })); setError(''); };
    const updAviso = (c) => upd({ avisar: { ...form.avisar, ...c } });
    const guardar = () => {
        try {
            const inc = reportarIncidente({ ...form, depto: miDepto, reportadoPor: user?.nombre });
            setForm(null);
            aviso(`Incidente ${inc.id} enviado a la administración${inc.deptosAvisados === null || inc.deptosAvisados.length ? ` y avisado a: ${textoAviso(inc)}` : ''}.`);
        } catch (e) { setError(e.message); }
    };

    // --- Atender (administrador) ---
    const abrirMenu = (e, inc) => setMenu({ anchor: e.currentTarget, inc });
    const elegir = (tipo) => {
        const inc = menu.inc;
        setMenu(null);
        if (tipo === 'ver') { setSel(inc); return; }
        setAccion({ tipo, inc, asignadoA: inc.asignadoA || '', nota: '' });
        setError('');
    };
    const confirmarAccion = () => {
        const { tipo, inc, asignadoA, nota } = accion;
        try {
            if (tipo === 'asignar') {
                if (!asignadoA) throw new Error('Elige a quién del personal se asigna.');
                actualizarIncidente(inc.id, { estado: 'En proceso', asignadoA, nota, por: user?.nombre || 'Administrador' });
            } else if (tipo === 'resolver') {
                actualizarIncidente(inc.id, { estado: 'Resuelto', nota, por: user?.nombre || 'Administrador' });
            } else {
                if (!nota.trim()) throw new Error('Explica por qué se reabre.');
                actualizarIncidente(inc.id, { estado: inc.asignadoA ? 'En proceso' : 'Reportado', nota, por: user?.nombre || 'Administrador' });
            }
            setAccion(null);
            aviso(`Incidente ${inc.id} actualizado. Se avisó a quien lo reportó${inc.deptosAvisados === null || inc.deptosAvisados?.length ? ' y a los deptos avisados' : ''}.`);
        } catch (e) { setError(e.message); }
    };

    const TITULO_ACCION = { asignar: 'Asignar al personal', resolver: 'Marcar como resuelto', reabrir: 'Reabrir incidente' };

    return (
        <DashboardLayout>
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>{esResidente ? 'Mis incidentes' : 'Incidentes'}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {esResidente
                    ? 'Reporta problemas del edificio (fugas, luz, ascensor, seguridad...) y sigue cómo se atienden.'
                    : 'Problemas del edificio reportados por los residentes o por la administración.'}
            </Typography>

            <Alert severity="info" icon={false} sx={{ bgcolor: '#E4EEF5', color: 'text.primary', mb: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>¿Qué significa cada estado?</Typography>
                {ESTADOS_AYUDA.map((e) => (
                    <Box key={e.estado} sx={{ display: 'grid', gridTemplateColumns: '92px 1fr', alignItems: 'start', gap: 1, mb: 0.5 }}>
                        <Chip size="small" label={e.estado} sx={{ height: 20, justifySelf: 'start', bgcolor: '#fff', color: chipEstado(e.estado).color, fontWeight: 600 }} />
                        <Typography variant="body2">{e.texto}</Typography>
                    </Box>
                ))}
                <Typography variant="body2" sx={{ mt: 0.75 }}>
                    {esAdmin
                        ? <>En <strong>⋮</strong> de cada fila: <strong>Asignar al personal</strong> (pasa a En proceso) y <strong>Marcar como resuelto</strong>. Cada cambio avisa a quien lo reportó y a los departamentos avisados.</>
                        : <>Un reporte es <strong>privado</strong> (solo lo ve la administración) salvo que elijas avisar a otros departamentos, por ejemplo si un corte de agua afecta a todo tu piso.</>}
                </Typography>
            </Alert>

            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                <ToggleButtonGroup exclusive size="small" value={filtro} onChange={(e, v) => v && setFiltro(v)} sx={{ maxWidth: '100%', overflowX: 'auto', '& .MuiToggleButton-root': { whiteSpace: 'nowrap' } }}>
                    {['Abiertos', 'Reportado', 'En proceso', 'Resuelto', 'Todos'].map((f) => (
                        <ToggleButton key={f} value={f} sx={{ textTransform: 'none', px: 2 }}>{f} ({cuenta(f)})</ToggleButton>
                    ))}
                </ToggleButtonGroup>
                {(esResidente || esAdmin) && (
                    <Button variant="contained" startIcon={<AddIcon />} onClick={nuevo}>Reportar incidente</Button>
                )}
            </Box>

            {movil ? (
                <Box sx={{ display: 'grid', gap: 1.5 }}>
                    {lista.length === 0 && (
                        <Paper sx={{ p: 3, borderRadius: 2, textAlign: 'center', color: 'text.secondary' }}>No hay incidentes con este filtro.</Paper>
                    )}
                    {lista.map((i) => (
                        <Paper key={i.id} sx={{ p: 2, borderRadius: 2, borderLeft: `4px solid ${chipEstado(i.estado).color}` }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                                <Typography variant="body1" sx={{ fontWeight: 700 }}>{i.categoria}</Typography>
                                <Chip size="small" label={i.estado} sx={chipEstado(i.estado)} />
                            </Box>
                            <Typography variant="body2">{i.ubicacion}</Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                {i.id} · {i.fecha} · {esResidente && i.depto === miDepto ? 'Reportado por mí' : `${i.depto ? `Depto ${i.depto} · ` : ''}${i.reportadoPor}`}
                            </Typography>
                            <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mt: 0.75 }}>
                                <Chip size="small" label={`Urgencia ${i.prioridad}`} sx={chipPrioridad(i.prioridad)} />
                                <Chip size="small" label={textoAviso(i)} />
                                {i.asignadoA && <Chip size="small" label={`Lo atiende ${nombreEmpleado(i.asignadoA)}`} />}
                            </Box>
                            <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
                                {esAdmin
                                    ? <Button size="small" endIcon={<MoreVertIcon />} onClick={(e) => abrirMenu(e, i)}>Acciones</Button>
                                    : <Button size="small" startIcon={<VisibilityOutlinedIcon />} onClick={() => setSel(i)}>Ver seguimiento</Button>}
                            </Box>
                        </Paper>
                    ))}
                </Box>
            ) : (
            <Paper sx={{ borderRadius: 2, overflowX: 'auto' }}>
                <Table size="small" sx={{ minWidth: 900, '& td': { whiteSpace: 'nowrap' } }}>
                    <TableHead>
                        <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                            <TableCell><strong>N.º</strong></TableCell>
                            <TableCell><strong>Fecha</strong></TableCell>
                            <TableCell><strong>Reportado por</strong></TableCell>
                            <TableCell><strong>Problema</strong></TableCell>
                            <TableCell><strong>Urgencia</strong></TableCell>
                            <TableCell><strong>Avisado a</strong></TableCell>
                            <TableCell><strong>Lo atiende</strong></TableCell>
                            <TableCell><strong>Estado</strong></TableCell>
                            <TableCell align="center"><strong>Acciones</strong></TableCell>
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
                                <TableCell>
                                    {esResidente && i.depto === miDepto ? 'Yo' : `${i.depto ? `Depto ${i.depto} · ` : ''}${i.reportadoPor}`}
                                </TableCell>
                                <TableCell sx={{ whiteSpace: 'normal !important', maxWidth: 240 }}>
                                    <strong>{i.categoria}</strong> · {i.ubicacion}
                                </TableCell>
                                <TableCell><Chip size="small" label={i.prioridad} sx={chipPrioridad(i.prioridad)} /></TableCell>
                                <TableCell>{textoAviso(i)}</TableCell>
                                <TableCell>{nombreEmpleado(i.asignadoA) || <Typography variant="caption" color="text.secondary">Sin asignar</Typography>}</TableCell>
                                <TableCell><Chip size="small" label={i.estado} sx={chipEstado(i.estado)} /></TableCell>
                                <TableCell align="center">
                                    {esAdmin ? (
                                        <IconButton size="small" onClick={(e) => abrirMenu(e, i)} aria-label={`Acciones de ${i.id}`}><MoreVertIcon fontSize="small" /></IconButton>
                                    ) : (
                                        <IconButton size="small" onClick={() => setSel(i)} aria-label={`Ver ${i.id}`}><VisibilityOutlinedIcon fontSize="small" /></IconButton>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Paper>
            )}

            {/* Menu de acciones (administrador) */}
            <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
                <MenuItem onClick={() => elegir('ver')}>
                    <ListItemIcon><VisibilityOutlinedIcon fontSize="small" /></ListItemIcon> Ver detalle y seguimiento
                </MenuItem>
                {menu?.inc.estado !== 'Resuelto' && (
                    <MenuItem onClick={() => elegir('asignar')}>
                        <ListItemIcon><PersonAddAltOutlinedIcon fontSize="small" /></ListItemIcon>
                        {menu?.inc.asignadoA ? 'Cambiar a quién lo atiende' : 'Asignar al personal'}
                    </MenuItem>
                )}
                {menu?.inc.estado !== 'Resuelto' && (
                    <MenuItem onClick={() => elegir('resolver')}>
                        <ListItemIcon><TaskAltIcon fontSize="small" sx={{ color: '#2E9D78' }} /></ListItemIcon> Marcar como resuelto
                    </MenuItem>
                )}
                {menu?.inc.estado === 'Resuelto' && (
                    <MenuItem onClick={() => elegir('reabrir')}>
                        <ListItemIcon><ReplayIcon fontSize="small" /></ListItemIcon> Reabrir
                    </MenuItem>
                )}
            </Menu>

            {/* Asignar / resolver / reabrir */}
            <Dialog open={!!accion} onClose={() => setAccion(null)} fullWidth maxWidth="xs">
                {accion && (
                    <>
                        <DialogTitle>{TITULO_ACCION[accion.tipo]} · {accion.inc.id}</DialogTitle>
                        <DialogContent dividers>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                                {accion.inc.categoria} · {accion.inc.ubicacion}
                            </Typography>
                            {accion.tipo === 'asignar' && (
                                <>
                                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>¿Quién del personal lo atiende?</Typography>
                                    <Select fullWidth size="small" displayEmpty value={accion.asignadoA} sx={{ mb: 2 }}
                                        onChange={(e) => { setAccion({ ...accion, asignadoA: e.target.value }); setError(''); }}>
                                        <MenuItem value="" disabled>Elegir empleado</MenuItem>
                                        {empleadosActivos().map((e) => <MenuItem key={e.id} value={e.id}>{e.nombre} · {e.cargo}</MenuItem>)}
                                    </Select>
                                </>
                            )}
                            <TextField fullWidth multiline minRows={2} size="small"
                                label={accion.tipo === 'resolver' ? '¿Cómo se resolvió?' : accion.tipo === 'reabrir' ? '¿Por qué se reabre?' : 'Nota para el residente (opcional)'}
                                placeholder={accion.tipo === 'asignar' ? 'Ej.: el plomero irá mañana a las 9:00' : accion.tipo === 'resolver' ? 'Ej.: se cambió la cañería del 202' : 'Ej.: volvió a filtrar agua'}
                                value={accion.nota} onChange={(e) => { setAccion({ ...accion, nota: e.target.value }); setError(''); }} />
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                                {accion.tipo === 'asignar' && 'El incidente pasa a En proceso. '}Se avisa a quien lo reportó ({accion.inc.depto ? `Depto ${accion.inc.depto}` : 'administración'}) y a: {textoAviso(accion.inc)}.
                            </Typography>
                            {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}
                        </DialogContent>
                        <DialogActions>
                            <Button onClick={() => setAccion(null)}>Cancelar</Button>
                            <Button variant="contained" color={accion.tipo === 'resolver' ? 'success' : 'primary'} onClick={confirmarAccion}>
                                {accion.tipo === 'asignar' ? 'Asignar' : accion.tipo === 'resolver' ? 'Marcar resuelto' : 'Reabrir'}
                            </Button>
                        </DialogActions>
                    </>
                )}
            </Dialog>

            {/* Reportar */}
            <Dialog open={!!form} onClose={() => setForm(null)} fullWidth maxWidth="sm">
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><ReportProblemOutlinedIcon color="warning" /> Reportar incidente</DialogTitle>
                <DialogContent dividers>
                    {form && (
                        <Box sx={{ display: 'grid', gap: 2 }}>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr' }, gap: 2 }}>
                                <Box>
                                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>¿Qué tipo de problema es?</Typography>
                                    <Select fullWidth size="small" value={form.categoria} onChange={(e) => upd({ categoria: e.target.value })}>
                                        {CATEGORIAS_INCIDENTE.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                                    </Select>
                                </Box>
                                <Box>
                                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Urgencia</Typography>
                                    <Select fullWidth size="small" value={form.prioridad} onChange={(e) => upd({ prioridad: e.target.value })}>
                                        {PRIORIDADES_INCIDENTE.map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
                                    </Select>
                                </Box>
                            </Box>
                            <TextField size="small" label="¿Dónde ocurre?" placeholder="Ej.: pasillo del 2.º piso" value={form.ubicacion}
                                onChange={(e) => upd({ ubicacion: e.target.value })} />
                            <TextField multiline minRows={3} label="Descripción" placeholder="Cuenta qué pasa y desde cuándo"
                                value={form.descripcion} onChange={(e) => upd({ descripcion: e.target.value })} />
                            <Box>
                                <Button component="label" variant="outlined" startIcon={<PhotoCameraOutlinedIcon />} size="small">
                                    {form.foto ? 'Cambiar foto' : 'Adjuntar foto (opcional)'}
                                    <input hidden type="file" accept="image/*" onChange={(e) => upd({ foto: e.target.files?.[0] || null })} />
                                </Button>
                                {form.foto && <Typography variant="caption" sx={{ ml: 1 }}>{form.foto.name}</Typography>}
                            </Box>

                            <Divider />
                            <Box>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>¿A quién avisar?</Typography>
                                <Typography variant="caption" color="text.secondary">
                                    La administración siempre lo recibe. Los departamentos avisados lo ven y reciben cada actualización.
                                </Typography>
                                <RadioGroup value={form.avisar.tipo} onChange={(e) => updAviso({ tipo: e.target.value })}>
                                    {OPCIONES_AVISO.map((o) => (
                                        <FormControlLabel key={o.id} value={o.id} control={<Radio size="small" />}
                                            label={<Typography variant="body2">{o.nombre} <Typography component="span" variant="caption" color="text.secondary">· {o.ayuda}</Typography></Typography>} />
                                    ))}
                                </RadioGroup>
                                {form.avisar.tipo === 'piso' && (
                                    <Select size="small" value={form.avisar.piso} onChange={(e) => updAviso({ piso: e.target.value })} sx={{ minWidth: 160, mt: 1 }}>
                                        {PISOS().map((p) => <MenuItem key={p} value={p}>Piso {p}</MenuItem>)}
                                    </Select>
                                )}
                                {form.avisar.tipo === 'deptos' && (
                                    <Box sx={{ display: 'flex', flexWrap: 'wrap', mt: 0.5 }}>
                                        {numerosDepto().filter((n) => n !== miDepto).map((n) => (
                                            <FormControlLabel key={n} sx={{ mr: 1.5 }}
                                                control={<Checkbox size="small" checked={form.avisar.deptos.includes(n)}
                                                    onChange={(e) => updAviso({ deptos: e.target.checked ? [...form.avisar.deptos, n] : form.avisar.deptos.filter((x) => x !== n) })} />}
                                                label={n} />
                                        ))}
                                    </Box>
                                )}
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

            {/* Detalle y seguimiento */}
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
                                <Chip size="small" label={`Avisado a: ${textoAviso(sel)}`} />
                                {sel.asignadoA && <Chip size="small" label={`Lo atiende ${nombreEmpleado(sel.asignadoA)}`} />}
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
                        </DialogContent>
                        <DialogActions><Button onClick={() => setSel(null)}>Cerrar</Button></DialogActions>
                    </>
                )}
            </Dialog>

            <Snackbar open={!!snack} autoHideDuration={4500} onClose={() => setSnack(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
                <Alert severity={snack?.sev || 'success'} onClose={() => setSnack(null)} sx={{ width: '100%' }}>{snack?.msg}</Alert>
            </Snackbar>
        </DashboardLayout>
    );
}
