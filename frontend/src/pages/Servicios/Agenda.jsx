import { useState, useMemo } from 'react';
import {
    Box, Typography, Paper, Button, Chip, IconButton, Tooltip, Dialog, DialogTitle, DialogContent, DialogActions,
    TextField, Select, MenuItem, Alert, Snackbar, Switch, FormControlLabel,
} from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { useNavigate } from 'react-router-dom';
import { usePermisos } from '../../hooks/usePermisos';
import DashboardLayout from '../../layouts/DashboardLayout';
import { useAuth } from '../../hooks/useAuth';
import { ROLES } from '../../constants/permisos';
import { deptoDeUsuario } from '../../constants/usuariosMock';
import {
    eventosDelMes, eventosEnRango, TIPOS_EVENTO, CATEGORIAS_EVENTO, guardarEvento, eliminarEvento, isoATexto,
} from '../../constants/agendaMock';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const dos = (n) => String(n).padStart(2, '0');
const isoDe = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
const diaLargo = (iso) => {
    const [a, m, d] = iso.split('-').map(Number);
    return new Date(a, m - 1, d).toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long' });
};

// Calendarizacion / Agenda del edificio: vencimientos, cuotas, reservas, mantenimientos,
// comunicados programados y eventos (asambleas, reuniones). Cada rol ve lo suyo;
// solo el Administrador crea, edita y borra eventos.
export default function Agenda() {
    const navigate = useNavigate();
    const { user } = useAuth();
    // Quien tiene el nivel Gestionar de esta pantalla (por defecto, solo el Administrador)
    const { puedeGestionar } = usePermisos();
    const esAdmin = puedeGestionar('agenda');
    const esResidente = user?.rol === ROLES.RESIDENTE;
    const opts = { rol: user?.rol, depto: esResidente ? (user?.depto ?? deptoDeUsuario(user)) : null };

    const hoy = new Date();
    const hoyIso = isoDe(hoy);
    const [mes, setMes] = useState({ anio: hoy.getFullYear(), mes: hoy.getMonth() });
    const [diaSel, setDiaSel] = useState(hoyIso);
    const [ocultos, setOcultos] = useState([]);
    const [tick, setTick] = useState(0);
    const [form, setForm] = useState(null);
    const [error, setError] = useState('');
    const [snack, setSnack] = useState('');

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const eventos = useMemo(() => eventosDelMes(mes.anio, mes.mes, opts).filter((e) => !ocultos.includes(e.tipo)), [mes, ocultos, tick, user]);
    const porDia = useMemo(() => eventos.reduce((m, e) => ({ ...m, [e.fecha]: [...(m[e.fecha] || []), e] }), {}), [eventos]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const proximos = useMemo(() => eventosEnRango(hoyIso, isoDe(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 14)), opts), [tick, user]);
    const tiposVisibles = Object.entries(TIPOS_EVENTO).filter(([k]) => !esResidente || !['expensas', 'comunicado'].includes(k));

    // Celdas del mes: empieza el lunes
    const primero = new Date(mes.anio, mes.mes, 1);
    const offset = (primero.getDay() + 6) % 7;
    const diasMes = new Date(mes.anio, mes.mes + 1, 0).getDate();
    const celdas = [...Array(offset).fill(null), ...Array.from({ length: diasMes }, (_, i) => new Date(mes.anio, mes.mes, i + 1))];
    while (celdas.length % 7) celdas.push(null);

    const mover = (n) => setMes((m) => { const d = new Date(m.anio, m.mes + n, 1); return { anio: d.getFullYear(), mes: d.getMonth() }; });
    const irHoy = () => { setMes({ anio: hoy.getFullYear(), mes: hoy.getMonth() }); setDiaSel(hoyIso); };
    const alternar = (t) => setOcultos((o) => (o.includes(t) ? o.filter((x) => x !== t) : [...o, t]));

    const nuevo = (fecha = diaSel) => { setForm({ titulo: '', categoria: CATEGORIAS_EVENTO[0], fecha, hora: '19:00', lugar: '', descripcion: '', visibilidad: 'Todos', avisar: true }); setError(''); };
    const guardar = () => {
        const err = guardarEvento(form, { avisar: form.avisar });
        if (err) { setError(err); return; }
        setForm(null);
        setTick((t) => t + 1);
        setSnack(form.avisar ? 'Evento guardado y avisado.' : 'Evento guardado.');
    };

    const Evento = ({ e, compacto }) => (
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', py: compacto ? 0.25 : 1, borderBottom: compacto ? 0 : '1px dashed #E4E7EB' }}>
            <Box sx={{ width: 4, alignSelf: 'stretch', borderRadius: 2, bgcolor: TIPOS_EVENTO[e.tipo].color, flexShrink: 0 }} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>{e.hora ? `${e.hora} · ` : ''}{e.titulo}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                    {TIPOS_EVENTO[e.tipo].nombre}{e.visibilidad === 'Administración' ? ' · solo administración' : ''}{e.detalle ? ` · ${e.detalle}` : ''}
                </Typography>
            </Box>
            {e.editable && (
                <>
                    <Tooltip title="Editar"><IconButton size="small" onClick={() => { setForm({ ...e.original, avisar: false }); setError(''); }}><EditOutlinedIcon fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title="Borrar"><IconButton size="small" onClick={() => { eliminarEvento(e.id); setTick((t) => t + 1); setSnack('Evento borrado.'); }}><DeleteOutlinedIcon fontSize="small" /></IconButton></Tooltip>
                </>
            )}
            {!e.editable && e.ruta && (
                <Tooltip title="Ir"><IconButton size="small" onClick={() => navigate(e.ruta)}><ArrowForwardIcon fontSize="small" /></IconButton></Tooltip>
            )}
        </Box>
    );

    const delDia = porDia[diaSel] || [];

    return (
        <DashboardLayout>
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>Agenda</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {esResidente
                    ? 'Fechas importantes para tu departamento: vencimientos, tus cuotas y reservas, asambleas y trabajos en el edificio.'
                    : 'Calendario del edificio: vencimientos, cuotas, reservas, mantenimientos, comunicados programados y eventos.'}
            </Typography>

            {/* Tipos (clic para mostrar u ocultar) */}
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
                {tiposVisibles.map(([k, t]) => (
                    <Chip key={k} size="small" label={t.nombre} onClick={() => alternar(k)}
                        sx={{ fontWeight: 600, bgcolor: ocultos.includes(k) ? '#EEF1F4' : `${t.color}22`, color: ocultos.includes(k) ? '#9AA5B1' : t.color, textDecoration: ocultos.includes(k) ? 'line-through' : 'none' }} />
                ))}
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' }, gap: 2 }}>
                <Paper sx={{ p: { xs: 1.5, md: 2 }, borderRadius: 2, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
                        <IconButton onClick={() => mover(-1)} aria-label="Mes anterior"><ChevronLeftIcon /></IconButton>
                        <Typography variant="h3" sx={{ fontWeight: 700, minWidth: 170, textAlign: 'center' }}>{MESES[mes.mes]} {mes.anio}</Typography>
                        <IconButton onClick={() => mover(1)} aria-label="Mes siguiente"><ChevronRightIcon /></IconButton>
                        <Button size="small" onClick={irHoy}>Hoy</Button>
                        <Box sx={{ flex: 1 }} />
                        {esAdmin && <Button variant="contained" size="small" startIcon={<AddIcon />} onClick={() => nuevo()}>Nuevo evento</Button>}
                    </Box>
                    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 0.5 }}>
                        {DIAS.map((d) => <Typography key={d} variant="caption" sx={{ textAlign: 'center', fontWeight: 700, color: 'text.secondary' }}>{d}</Typography>)}
                        {celdas.map((c, i) => {
                            if (!c) return <Box key={`v${i}`} />;
                            const iso = isoDe(c);
                            const evs = porDia[iso] || [];
                            const sel = iso === diaSel;
                            return (
                                <Box key={iso} role="button" tabIndex={0} onClick={() => setDiaSel(iso)} onKeyDown={(e) => { if (e.key === 'Enter') setDiaSel(iso); }}
                                    sx={{
                                        minHeight: { xs: 52, md: 84 }, p: 0.5, borderRadius: 1.5, cursor: 'pointer', overflow: 'hidden',
                                        border: sel ? '2px solid #1F5F8B' : '1px solid #E4E7EB', bgcolor: iso === hoyIso ? '#E4EEF5' : '#fff',
                                        '&:hover': { borderColor: '#1F5F8B' },
                                    }}>
                                    <Typography variant="caption" sx={{ fontWeight: iso === hoyIso ? 800 : 600, color: iso < hoyIso ? 'text.secondary' : 'text.primary' }}>{c.getDate()}</Typography>
                                    {/* En el celular: puntos; en pantallas grandes: titulos */}
                                    <Box sx={{ display: { xs: 'flex', md: 'none' }, gap: 0.25, flexWrap: 'wrap' }}>
                                        {evs.slice(0, 4).map((e) => <Box key={e.id} sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: TIPOS_EVENTO[e.tipo].color }} />)}
                                    </Box>
                                    <Box sx={{ display: { xs: 'none', md: 'block' } }}>
                                        {evs.slice(0, 3).map((e) => (
                                            <Typography key={e.id} variant="caption" noWrap
                                                sx={{ display: 'block', fontSize: '0.68rem', lineHeight: 1.4, px: 0.5, borderRadius: 0.5, mb: 0.25, color: '#fff', bgcolor: TIPOS_EVENTO[e.tipo].color }}>
                                                {e.titulo}
                                            </Typography>
                                        ))}
                                        {evs.length > 3 && <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.68rem' }}>+{evs.length - 3} más</Typography>}
                                    </Box>
                                </Box>
                            );
                        })}
                    </Box>
                </Paper>

                <Box sx={{ display: 'grid', gap: 2, alignContent: 'start' }}>
                    <Paper sx={{ p: 2, borderRadius: 2 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                            <Typography variant="body1" sx={{ fontWeight: 700, textTransform: 'capitalize' }}>{diaLargo(diaSel)}</Typography>
                            {esAdmin && <Button size="small" startIcon={<AddIcon />} onClick={() => nuevo(diaSel)}>Evento</Button>}
                        </Box>
                        {delDia.length === 0
                            ? <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Nada programado.</Typography>
                            : delDia.map((e) => <Evento key={e.id} e={e} />)}
                    </Paper>
                    <Paper sx={{ p: 2, borderRadius: 2 }}>
                        <Typography variant="body1" sx={{ fontWeight: 700, mb: 0.5 }}>Próximos 14 días</Typography>
                        {proximos.length === 0
                            ? <Typography variant="body2" color="text.secondary">Nada programado.</Typography>
                            : proximos.map((e) => (
                                <Box key={`${e.id}-p`} sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start', py: 0.75, borderBottom: '1px dashed #E4E7EB', cursor: 'pointer' }}
                                    onClick={() => { const [a, m] = e.fecha.split('-').map(Number); setMes({ anio: a, mes: m - 1 }); setDiaSel(e.fecha); }}>
                                    <Box sx={{ minWidth: 44, textAlign: 'center' }}>
                                        <Typography variant="body2" sx={{ fontWeight: 800, lineHeight: 1 }}>{e.fecha.slice(8)}</Typography>
                                        <Typography variant="caption" color="text.secondary">{MESES[Number(e.fecha.slice(5, 7)) - 1].slice(0, 3)}</Typography>
                                    </Box>
                                    <Box sx={{ flex: 1, minWidth: 0 }}><Evento e={{ ...e, editable: false, ruta: null }} compacto /></Box>
                                </Box>
                            ))}
                    </Paper>
                </Box>
            </Box>

            {/* Nuevo / editar evento (administrador) */}
            <Dialog open={!!form} onClose={() => setForm(null)} fullWidth maxWidth="sm">
                <DialogTitle>{form?.id ? 'Editar evento' : 'Nuevo evento'}</DialogTitle>
                <DialogContent dividers>
                    {form && (
                        <Box sx={{ display: 'grid', gap: 2 }}>
                            <TextField size="small" label="Título" placeholder="Ej.: Asamblea extraordinaria" value={form.titulo}
                                onChange={(e) => { setForm({ ...form, titulo: e.target.value }); setError(''); }} />
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr 1fr' }, gap: 2 }}>
                                <Select size="small" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
                                    {CATEGORIAS_EVENTO.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                                </Select>
                                <TextField size="small" type="date" label="Fecha" value={form.fecha} slotProps={{ inputLabel: { shrink: true } }}
                                    onChange={(e) => { setForm({ ...form, fecha: e.target.value }); setError(''); }} />
                                <TextField size="small" type="time" label="Hora" value={form.hora} slotProps={{ inputLabel: { shrink: true } }}
                                    onChange={(e) => setForm({ ...form, hora: e.target.value })} />
                            </Box>
                            <TextField size="small" label="Lugar (opcional)" value={form.lugar} onChange={(e) => setForm({ ...form, lugar: e.target.value })} />
                            <TextField size="small" multiline minRows={2} label="Descripción (opcional)" value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} />
                            <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                                <Select size="small" value={form.visibilidad} onChange={(e) => setForm({ ...form, visibilidad: e.target.value })}>
                                    <MenuItem value="Todos">Lo ven todos (residentes incluidos)</MenuItem>
                                    <MenuItem value="Administración">Solo administración y directorio</MenuItem>
                                </Select>
                                <FormControlLabel control={<Switch checked={!!form.avisar} onChange={(e) => setForm({ ...form, avisar: e.target.checked })} />} label="Enviar aviso" />
                            </Box>
                            {isoATexto(form.fecha) && form.fecha < hoyIso && <Alert severity="info">La fecha ya pasó: quedará como registro.</Alert>}
                            {error && <Alert severity="error">{error}</Alert>}
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setForm(null)}>Cancelar</Button>
                    <Button variant="contained" onClick={guardar}>Guardar</Button>
                </DialogActions>
            </Dialog>

            <Snackbar open={!!snack} autoHideDuration={3500} onClose={() => setSnack('')} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
                <Alert severity="success" onClose={() => setSnack('')}>{snack}</Alert>
            </Snackbar>
        </DashboardLayout>
    );
}
