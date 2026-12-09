import { useState, useMemo } from 'react';
import {
    Box, Typography, Paper, Button, Chip, Select, MenuItem, TextField, Alert, Snackbar, Menu,
    Table, TableHead, TableBody, TableRow, TableCell, Dialog, DialogTitle, DialogContent, DialogActions,
    ToggleButton, ToggleButtonGroup, IconButton, ListItemIcon, Switch, FormControlLabel, InputAdornment,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import BuildCircleOutlinedIcon from '@mui/icons-material/BuildCircleOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import HistoryIcon from '@mui/icons-material/History';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import SearchIcon from '@mui/icons-material/Search';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutlineOutlined';
import RemoveCircleOutlineIcon from '@mui/icons-material/RemoveCircleOutlineOutlined';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { useNavigate } from 'react-router-dom';
import { usePermisos } from '../../hooks/usePermisos';
import DashboardLayout from '../../layouts/DashboardLayout';
import { useAuth } from '../../hooks/useAuth';
import { MEDIOS_MOVIMIENTO } from '../../constants/movimientosMock';
import { formatBs } from '../../constants/finanzasMock';
import { empleadosActivos } from '../../constants/serviciosMock';
import {
    INVENTARIO, CATEGORIAS_INVENTARIO, ESTADOS_BIEN, esInsumo, stockBajo, itemPorId, guardarItem, moverStock, eliminarItem,
    MANTENIMIENTOS, FRECUENCIAS_MANT, TIPOS_MANT, estadoMant, diasPara, responsableTexto, guardarMantenimiento,
    registrarRealizado, isoATexto,
} from '../../constants/mantenimientoMock';

const chipMant = (e) => ({
    Vencido: { bgcolor: '#FBEAE9', color: '#D9534F' },
    Próximo: { bgcolor: '#FDF0D5', color: '#B6802A' },
    Programado: { bgcolor: '#E4EEF5', color: '#1F5F8B' },
    Completado: { bgcolor: '#E4F4EE', color: '#2E9D78' },
}[e] || { bgcolor: '#EEF1F4', color: '#5B6B7A' });
const chipBien = (e) => ({
    Bueno: { bgcolor: '#E4F4EE', color: '#2E9D78' },
    Regular: { bgcolor: '#FDF0D5', color: '#B6802A' },
    Malo: { bgcolor: '#FBEAE9', color: '#D9534F' },
}[e] || { bgcolor: '#EEF1F4', color: '#5B6B7A' });
const hoyIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const textoDias = (n) => {
    if (n === null) return '';
    if (n < 0) return `hace ${-n} día${n === -1 ? '' : 's'}`;
    if (n === 0) return 'hoy';
    return `en ${n} día${n === 1 ? '' : 's'}`;
};

const MANT_NUEVO = {
    titulo: '', equipoId: '', tipo: 'Preventivo', frecuencia: 'Mensual', proximaFecha: hoyIso(),
    responsable: { tipo: 'personal', empleadoId: '', nombre: '' }, costoEstimado: 0, afectaResidentes: false, aviso: '', activo: true,
};
const ITEM_NUEVO = { nombre: '', categoria: 'Equipos', ubicacion: '', cantidad: 1, unidad: 'unidad', estado: 'Bueno', valor: 0, stockMinimo: 0, notas: '' };

// US4.3 Mantenimiento e inventario del edificio.
//   Mantenimientos: plan (preventivo con frecuencia) y trabajos correctivos. Al registrar
//   que se hizo, el costo se registra como gasto en Ingresos y gastos (categoria Mantenimiento).
//   Inventario: bienes e insumos con estado, cantidad, stock minimo y entradas/salidas.
//   Administrador: gestiona. Directorio y Consulta: solo ven.
export default function Mantenimiento() {
    const navigate = useNavigate();
    const { user } = useAuth();
    // Quien tiene el nivel Gestionar de esta pantalla (por defecto, solo el Administrador)
    const { puedeGestionar } = usePermisos();
    const esAdmin = puedeGestionar('mantenimiento');
    const por = user?.nombre || 'Administrador';

    const [tab, setTab] = useState('mantenimientos');
    const [tick, setTick] = useState(0);
    const [snack, setSnack] = useState(null);
    const [error, setError] = useState('');
    const [menu, setMenu] = useState(null);        // { anchor, tipo: 'mant' | 'item', obj }
    const [mantForm, setMantForm] = useState(null);
    const [realizado, setRealizado] = useState(null);
    const [historial, setHistorial] = useState(null);
    const [itemForm, setItemForm] = useState(null);
    const [stock, setStock] = useState(null);      // { item, tipo, cantidad, motivo }
    const [filtroMant, setFiltroMant] = useState('Pendientes');
    const [filtroCat, setFiltroCat] = useState('Todas');
    const [busqueda, setBusqueda] = useState('');

    const aviso = (msg, sev = 'success') => { setSnack({ msg, sev }); setTick((t) => t + 1); };

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const mants = useMemo(() => [...MANTENIMIENTOS].sort((a, b) => (a.proximaFecha || '9999').localeCompare(b.proximaFecha || '9999')), [tick]);
    const listaMant = mants.filter((m) => {
        const e = estadoMant(m);
        if (filtroMant === 'Pendientes') return ['Vencido', 'Próximo', 'Programado'].includes(e);
        if (filtroMant === 'Todos') return true;
        return e === filtroMant;
    });
    const vencidos = mants.filter((m) => estadoMant(m) === 'Vencido').length;
    const proximos = mants.filter((m) => estadoMant(m) === 'Próximo').length;
    const gastoAnio = MANTENIMIENTOS.flatMap((m) => m.historial)
        .filter((h) => h.fecha.endsWith(String(new Date().getFullYear()))).reduce((s, h) => s + (h.costo || 0), 0);

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const items = useMemo(() => [...INVENTARIO], [tick]);
    const listaItems = items.filter((i) => (filtroCat === 'Todas' || i.categoria === filtroCat)
        && `${i.nombre} ${i.ubicacion}`.toLowerCase().includes(busqueda.trim().toLowerCase()));
    const alertasStock = items.filter(stockBajo);
    const malos = items.filter((i) => ['Malo', 'Fuera de servicio'].includes(i.estado));
    const valorTotal = items.reduce((s, i) => s + (i.valor || 0), 0);

    // --- Acciones ---
    const abrirMenu = (e, tipo, obj) => setMenu({ anchor: e.currentTarget, tipo, obj });
    const elegir = (accion) => {
        const { obj } = menu;
        setMenu(null);
        setError('');
        if (accion === 'realizado') setRealizado({ m: obj, fecha: hoyIso(), descripcion: obj.tipo === 'Preventivo' ? `Mantenimiento ${obj.frecuencia.toLowerCase()}` : '', costo: obj.costoEstimado || 0, registrarGasto: true, medio: 'Efectivo', referencia: '', estadoEquipo: '' });
        if (accion === 'editarMant') setMantForm({ ...obj, responsable: { empleadoId: '', nombre: '', ...obj.responsable }, equipoId: obj.equipoId || '' });
        if (accion === 'historial') setHistorial(obj);
        if (accion === 'activar') { guardarMantenimiento({ ...obj, activo: !obj.activo }); aviso(obj.activo ? 'Mantenimiento desactivado.' : 'Mantenimiento activado.'); }
        if (accion === 'editarItem') setItemForm({ ...obj });
        if (accion === 'entrada' || accion === 'salida') setStock({ item: obj, tipo: accion === 'entrada' ? 'Entrada' : 'Salida', cantidad: 1, motivo: '' });
        if (accion === 'movItem') setHistorial({ item: obj });
        if (accion === 'eliminarItem') { const err = eliminarItem(obj.id); aviso(err || `${obj.nombre} se quitó del inventario.`, err ? 'warning' : 'success'); }
    };
    const guardarMant = () => {
        const err = guardarMantenimiento(mantForm);
        if (err) { setError(err); return; }
        setMantForm(null);
        aviso(mantForm.id ? 'Mantenimiento actualizado.' : 'Mantenimiento programado.');
    };
    const confirmarRealizado = () => {
        const { m, ...datos } = realizado;
        const r = registrarRealizado(m.id, { ...datos, por });
        if (r.error) { setError(r.error); return; }
        setRealizado(null);
        aviso(r.movimiento
            ? `Registrado. El gasto de ${formatBs(r.movimiento.monto)} quedó en Ingresos y gastos (${r.movimiento.codigo}).`
            : 'Mantenimiento registrado.');
    };
    const guardarBien = () => {
        const err = guardarItem(itemForm, por);
        if (err) { setError(err); return; }
        setItemForm(null);
        aviso(itemForm.id ? 'Bien actualizado.' : 'Bien agregado al inventario.');
    };
    const confirmarStock = () => {
        const err = moverStock(stock.item.id, { ...stock, por });
        if (err) { setError(err); return; }
        setStock(null);
        aviso(`${stock.tipo} registrada: ${stock.item.nombre}.`);
    };

    const Kpi = ({ etiqueta, valor, color, nota }) => (
        <Paper sx={{ p: 2, borderRadius: 2 }}>
            <Typography variant="body2" color="text.secondary">{etiqueta}</Typography>
            <Typography variant="h3" sx={{ fontWeight: 700, color }}>{valor}</Typography>
            {nota && <Typography variant="caption" color="text.secondary">{nota}</Typography>}
        </Paper>
    );

    return (
        <DashboardLayout>
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>Mantenimiento e inventario</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Plan de mantenimiento de los equipos del edificio y control de los bienes e insumos.
            </Typography>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2, mb: 2 }}>
                <Kpi etiqueta="Mantenimientos vencidos" valor={vencidos} color={vencidos ? '#D9534F' : '#2E9D78'} nota="pasó la fecha sin hacerse" />
                <Kpi etiqueta="Próximos 7 días" valor={proximos} color="#B6802A" nota="programados esta semana" />
                <Kpi etiqueta="Alertas de inventario" valor={alertasStock.length + malos.length} color={alertasStock.length + malos.length ? '#D9534F' : '#2E9D78'} nota="stock bajo o en mal estado" />
                <Kpi etiqueta={`Gastado en ${new Date().getFullYear()}`} valor={formatBs(gastoAnio)} color="#1F5F8B" nota="en mantenimientos" />
            </Box>

            <Paper sx={{ p: 1.5, borderRadius: 2, mb: 2 }}>
                <ToggleButtonGroup exclusive value={tab} onChange={(e, v) => v && setTab(v)} sx={{ maxWidth: '100%', overflowX: 'auto', '& .MuiToggleButton-root': { textTransform: 'none', fontWeight: 600, px: { xs: 1.5, md: 3 }, whiteSpace: 'nowrap' } }}>
                    <ToggleButton value="mantenimientos"><BuildCircleOutlinedIcon fontSize="small" sx={{ mr: 1 }} /> Mantenimientos</ToggleButton>
                    <ToggleButton value="inventario"><Inventory2OutlinedIcon fontSize="small" sx={{ mr: 1 }} /> Inventario</ToggleButton>
                </ToggleButtonGroup>
            </Paper>

            {tab === 'mantenimientos' && (
                <>
                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
                        <ToggleButtonGroup exclusive size="small" value={filtroMant} onChange={(e, v) => v && setFiltroMant(v)} sx={{ maxWidth: '100%', overflowX: 'auto', '& .MuiToggleButton-root': { whiteSpace: 'nowrap' } }}>
                            {['Pendientes', 'Vencido', 'Próximo', 'Completado', 'Todos'].map((f) => (
                                <ToggleButton key={f} value={f} sx={{ textTransform: 'none', px: 2 }}>{f}</ToggleButton>
                            ))}
                        </ToggleButtonGroup>
                        {esAdmin && (
                            <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setMantForm({ ...MANT_NUEVO, responsable: { ...MANT_NUEVO.responsable } }); setError(''); }}>
                                Programar mantenimiento
                            </Button>
                        )}
                    </Box>
                    <Paper sx={{ borderRadius: 2, overflowX: 'auto' }}>
                        <Table size="small" sx={{ minWidth: 900, '& td': { whiteSpace: 'nowrap' } }}>
                            <TableHead>
                                <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                    <TableCell><strong>Mantenimiento</strong></TableCell>
                                    <TableCell><strong>Equipo</strong></TableCell>
                                    <TableCell><strong>Frecuencia</strong></TableCell>
                                    <TableCell><strong>Próxima fecha</strong></TableCell>
                                    <TableCell><strong>Responsable</strong></TableCell>
                                    <TableCell align="right"><strong>Costo estimado</strong></TableCell>
                                    <TableCell><strong>Estado</strong></TableCell>
                                    <TableCell align="center"><strong>Acciones</strong></TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {listaMant.length === 0 ? (
                                    <TableRow><TableCell colSpan={8} align="center" sx={{ color: 'text.secondary', py: 3 }}>No hay mantenimientos con este filtro.</TableCell></TableRow>
                                ) : listaMant.map((m) => {
                                    const e = estadoMant(m);
                                    return (
                                        <TableRow key={m.id}>
                                            <TableCell sx={{ whiteSpace: 'normal !important', minWidth: 200 }}>
                                                <strong>{m.titulo}</strong>
                                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                                    {m.tipo}{m.afectaResidentes ? ' · se avisa a los residentes' : ''}
                                                </Typography>
                                            </TableCell>
                                            <TableCell>{itemPorId(m.equipoId)?.nombre || '—'}</TableCell>
                                            <TableCell>{m.frecuencia}</TableCell>
                                            <TableCell>
                                                {m.proximaFecha ? isoATexto(m.proximaFecha) : '—'}
                                                {m.proximaFecha && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{textoDias(diasPara(m))}</Typography>}
                                            </TableCell>
                                            <TableCell>{responsableTexto(m)}</TableCell>
                                            <TableCell align="right">{m.costoEstimado ? formatBs(m.costoEstimado) : '—'}</TableCell>
                                            <TableCell><Chip size="small" label={e} sx={chipMant(e)} /></TableCell>
                                            <TableCell align="center">
                                                <IconButton size="small" onClick={(ev) => abrirMenu(ev, 'mant', m)} aria-label={`Acciones de ${m.titulo}`}><MoreVertIcon fontSize="small" /></IconButton>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </Paper>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                        <strong>Registrar realizado</strong> guarda el trabajo en el historial, calcula la próxima fecha según la frecuencia y, si tuvo costo,
                        registra el gasto en Ingresos y gastos (categoría Mantenimiento). Los trabajos que afectan a los residentes aparecen en su Agenda.
                    </Typography>
                </>
            )}

            {tab === 'inventario' && (
                <>
                    {(alertasStock.length > 0 || malos.length > 0) && (
                        <Alert severity="warning" icon={<WarningAmberIcon />} sx={{ mb: 2 }}>
                            {alertasStock.length > 0 && <>Stock bajo: {alertasStock.map((i) => `${i.nombre} (${i.cantidad} ${i.unidad})`).join(', ')}. </>}
                            {malos.length > 0 && <>En mal estado: {malos.map((i) => i.nombre).join(', ')}.</>}
                        </Alert>
                    )}
                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', mb: 2 }}>
                        <TextField size="small" placeholder="Buscar bien o ubicación" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
                            sx={{ flex: 1, minWidth: 200 }} slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> } }} />
                        <Select size="small" value={filtroCat} onChange={(e) => setFiltroCat(e.target.value)} sx={{ minWidth: 190 }}>
                            <MenuItem value="Todas">Todas las categorías</MenuItem>
                            {CATEGORIAS_INVENTARIO.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                        </Select>
                        {esAdmin && (
                            <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setItemForm({ ...ITEM_NUEVO }); setError(''); }}>Agregar bien</Button>
                        )}
                    </Box>
                    <Paper sx={{ borderRadius: 2, overflowX: 'auto' }}>
                        <Table size="small" sx={{ minWidth: 860, '& td': { whiteSpace: 'nowrap' } }}>
                            <TableHead>
                                <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                    <TableCell><strong>Código</strong></TableCell>
                                    <TableCell><strong>Bien</strong></TableCell>
                                    <TableCell><strong>Categoría</strong></TableCell>
                                    <TableCell><strong>Ubicación</strong></TableCell>
                                    <TableCell align="right"><strong>Cantidad</strong></TableCell>
                                    <TableCell><strong>Estado</strong></TableCell>
                                    <TableCell align="right"><strong>Valor</strong></TableCell>
                                    <TableCell align="center"><strong>Acciones</strong></TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {listaItems.length === 0 ? (
                                    <TableRow><TableCell colSpan={8} align="center" sx={{ color: 'text.secondary', py: 3 }}>No hay bienes con este filtro.</TableCell></TableRow>
                                ) : listaItems.map((i) => (
                                    <TableRow key={i.id}>
                                        <TableCell sx={{ color: 'primary.main', fontWeight: 600 }}>{i.id}</TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>{i.nombre}</TableCell>
                                        <TableCell>{i.categoria}</TableCell>
                                        <TableCell sx={{ whiteSpace: 'normal !important', maxWidth: 220 }}>{i.ubicacion || '—'}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700, color: stockBajo(i) ? '#D9534F' : 'inherit' }}>
                                            {i.cantidad} {i.unidad}
                                            {esInsumo(i) && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>mínimo {i.stockMinimo}</Typography>}
                                        </TableCell>
                                        <TableCell><Chip size="small" label={i.estado} sx={chipBien(i.estado)} /></TableCell>
                                        <TableCell align="right">{formatBs(i.valor)}</TableCell>
                                        <TableCell align="center">
                                            <IconButton size="small" onClick={(ev) => abrirMenu(ev, 'item', i)} aria-label={`Acciones de ${i.nombre}`}><MoreVertIcon fontSize="small" /></IconButton>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Paper>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                        Valor total del inventario: <strong>{formatBs(valorTotal)}</strong>. Los insumos avisan cuando quedan en su cantidad mínima o menos.
                    </Typography>
                </>
            )}

            {/* Menu de acciones */}
            <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
                {menu?.tipo === 'mant' && [
                    esAdmin && menu.obj.activo && menu.obj.proximaFecha && (
                        <MenuItem key="r" onClick={() => elegir('realizado')}><ListItemIcon><TaskAltIcon fontSize="small" sx={{ color: '#2E9D78' }} /></ListItemIcon> Registrar realizado</MenuItem>
                    ),
                    <MenuItem key="h" onClick={() => elegir('historial')}><ListItemIcon><HistoryIcon fontSize="small" /></ListItemIcon> Ver historial ({menu.obj.historial.length})</MenuItem>,
                    esAdmin && <MenuItem key="e" onClick={() => elegir('editarMant')}><ListItemIcon><EditOutlinedIcon fontSize="small" /></ListItemIcon> Editar</MenuItem>,
                    esAdmin && <MenuItem key="a" onClick={() => elegir('activar')}><ListItemIcon><BuildCircleOutlinedIcon fontSize="small" /></ListItemIcon> {menu.obj.activo ? 'Desactivar' : 'Activar'}</MenuItem>,
                ]}
                {menu?.tipo === 'item' && [
                    esAdmin && <MenuItem key="in" onClick={() => elegir('entrada')}><ListItemIcon><AddCircleOutlineIcon fontSize="small" sx={{ color: '#2E9D78' }} /></ListItemIcon> Registrar entrada</MenuItem>,
                    esAdmin && <MenuItem key="out" onClick={() => elegir('salida')}><ListItemIcon><RemoveCircleOutlineIcon fontSize="small" sx={{ color: '#D9534F' }} /></ListItemIcon> Registrar salida</MenuItem>,
                    <MenuItem key="mv" onClick={() => elegir('movItem')}><ListItemIcon><HistoryIcon fontSize="small" /></ListItemIcon> Ver movimientos</MenuItem>,
                    esAdmin && <MenuItem key="ed" onClick={() => elegir('editarItem')}><ListItemIcon><EditOutlinedIcon fontSize="small" /></ListItemIcon> Editar</MenuItem>,
                    esAdmin && <MenuItem key="del" onClick={() => elegir('eliminarItem')}><ListItemIcon><DeleteOutlinedIcon fontSize="small" color="error" /></ListItemIcon> Quitar del inventario</MenuItem>,
                ]}
            </Menu>

            {/* Programar / editar mantenimiento */}
            <Dialog open={!!mantForm} onClose={() => setMantForm(null)} fullWidth maxWidth="sm">
                <DialogTitle>{mantForm?.id ? 'Editar mantenimiento' : 'Programar mantenimiento'}</DialogTitle>
                <DialogContent dividers>
                    {mantForm && (
                        <Box sx={{ display: 'grid', gap: 2 }}>
                            <TextField size="small" label="¿Qué mantenimiento es?" placeholder="Ej.: Limpieza del tanque de agua" value={mantForm.titulo}
                                onChange={(e) => { setMantForm({ ...mantForm, titulo: e.target.value }); setError(''); }} />
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr' }, gap: 2 }}>
                                <Select size="small" displayEmpty value={mantForm.equipoId} onChange={(e) => setMantForm({ ...mantForm, equipoId: e.target.value })}>
                                    <MenuItem value="">Sin equipo (área o servicio general)</MenuItem>
                                    {INVENTARIO.filter((i) => !esInsumo(i)).map((i) => <MenuItem key={i.id} value={i.id}>{i.nombre} · {i.ubicacion}</MenuItem>)}
                                </Select>
                                <Select size="small" value={mantForm.tipo} onChange={(e) => setMantForm({ ...mantForm, tipo: e.target.value, frecuencia: e.target.value === 'Correctivo' ? 'Única vez' : mantForm.frecuencia })}>
                                    {TIPOS_MANT.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
                                </Select>
                            </Box>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, gap: 2 }}>
                                <Select size="small" value={mantForm.frecuencia} onChange={(e) => setMantForm({ ...mantForm, frecuencia: e.target.value })}>
                                    {FRECUENCIAS_MANT.map((f) => <MenuItem key={f} value={f}>{f}</MenuItem>)}
                                </Select>
                                <TextField size="small" type="date" label="Fecha" value={mantForm.proximaFecha || ''} slotProps={{ inputLabel: { shrink: true } }}
                                    onChange={(e) => { setMantForm({ ...mantForm, proximaFecha: e.target.value }); setError(''); }} />
                                <TextField size="small" type="number" label="Costo estimado (Bs)" value={mantForm.costoEstimado}
                                    onChange={(e) => setMantForm({ ...mantForm, costoEstimado: e.target.value })} />
                            </Box>
                            <Box>
                                <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>¿Quién lo hace?</Typography>
                                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 2fr' }, gap: 2 }}>
                                    <Select size="small" value={mantForm.responsable.tipo} onChange={(e) => setMantForm({ ...mantForm, responsable: { ...mantForm.responsable, tipo: e.target.value } })}>
                                        <MenuItem value="personal">Personal del edificio</MenuItem>
                                        <MenuItem value="proveedor">Proveedor externo</MenuItem>
                                    </Select>
                                    {mantForm.responsable.tipo === 'personal' ? (
                                        <Select size="small" displayEmpty value={mantForm.responsable.empleadoId || ''}
                                            onChange={(e) => { setMantForm({ ...mantForm, responsable: { ...mantForm.responsable, empleadoId: e.target.value } }); setError(''); }}>
                                            <MenuItem value="" disabled>Elegir empleado</MenuItem>
                                            {empleadosActivos().map((e) => <MenuItem key={e.id} value={e.id}>{e.nombre} · {e.cargo}</MenuItem>)}
                                        </Select>
                                    ) : (
                                        <TextField size="small" placeholder="Nombre del proveedor" value={mantForm.responsable.nombre || ''}
                                            onChange={(e) => { setMantForm({ ...mantForm, responsable: { ...mantForm.responsable, nombre: e.target.value } }); setError(''); }} />
                                    )}
                                </Box>
                            </Box>
                            <FormControlLabel control={<Switch checked={!!mantForm.afectaResidentes} onChange={(e) => setMantForm({ ...mantForm, afectaResidentes: e.target.checked })} />}
                                label="Afecta a los residentes (aparece en su Agenda)" />
                            {mantForm.afectaResidentes && (
                                <TextField size="small" label="Aviso para los residentes" placeholder="Ej.: corte de agua de 08:00 a 14:00" value={mantForm.aviso}
                                    onChange={(e) => setMantForm({ ...mantForm, aviso: e.target.value })} />
                            )}
                            {error && <Alert severity="error">{error}</Alert>}
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setMantForm(null)}>Cancelar</Button>
                    <Button variant="contained" onClick={guardarMant}>Guardar</Button>
                </DialogActions>
            </Dialog>

            {/* Registrar realizado */}
            <Dialog open={!!realizado} onClose={() => setRealizado(null)} fullWidth maxWidth="sm">
                <DialogTitle>Registrar realizado · {realizado?.m.titulo}</DialogTitle>
                <DialogContent dividers>
                    {realizado && (
                        <Box sx={{ display: 'grid', gap: 2 }}>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
                                <TextField size="small" type="date" label="¿Cuándo se hizo?" value={realizado.fecha} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoyIso() } }}
                                    onChange={(e) => { setRealizado({ ...realizado, fecha: e.target.value }); setError(''); }} />
                                <TextField size="small" type="number" label="Costo (Bs)" value={realizado.costo}
                                    onChange={(e) => { setRealizado({ ...realizado, costo: e.target.value }); setError(''); }} />
                            </Box>
                            <TextField size="small" multiline minRows={2} label="¿Qué se hizo?" value={realizado.descripcion}
                                onChange={(e) => { setRealizado({ ...realizado, descripcion: e.target.value }); setError(''); }} />
                            {Number(realizado.costo) > 0 && (
                                <Box sx={{ p: 1.5, bgcolor: '#F1F5FA', borderRadius: 2 }}>
                                    <FormControlLabel control={<Switch checked={realizado.registrarGasto} onChange={(e) => setRealizado({ ...realizado, registrarGasto: e.target.checked })} />}
                                        label="Registrar el gasto en Ingresos y gastos (Mantenimiento)" />
                                    {realizado.registrarGasto && (
                                        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, mt: 1 }}>
                                            <Select size="small" value={realizado.medio} onChange={(e) => setRealizado({ ...realizado, medio: e.target.value })}>
                                                {MEDIOS_MOVIMIENTO.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
                                            </Select>
                                            {realizado.medio !== 'Efectivo' && (
                                                <TextField size="small" label="Referencia del pago" value={realizado.referencia}
                                                    onChange={(e) => { setRealizado({ ...realizado, referencia: e.target.value }); setError(''); }} />
                                            )}
                                        </Box>
                                    )}
                                    {!realizado.registrarGasto && (
                                        <Typography variant="caption" color="text.secondary">Desactívalo si el gasto ya está registrado en Ingresos y gastos.</Typography>
                                    )}
                                </Box>
                            )}
                            {realizado.m.equipoId && (
                                <Select size="small" displayEmpty value={realizado.estadoEquipo} onChange={(e) => setRealizado({ ...realizado, estadoEquipo: e.target.value })}>
                                    <MenuItem value="">Estado del equipo: sin cambios ({itemPorId(realizado.m.equipoId)?.estado})</MenuItem>
                                    {ESTADOS_BIEN.map((s) => <MenuItem key={s} value={s}>Estado del equipo: {s}</MenuItem>)}
                                </Select>
                            )}
                            <Typography variant="caption" color="text.secondary">
                                {realizado.m.frecuencia === 'Única vez' ? 'Queda como completado.' : `La próxima fecha se calcula sumando la frecuencia (${realizado.m.frecuencia.toLowerCase()}).`}
                            </Typography>
                            {error && <Alert severity="error">{error}</Alert>}
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setRealizado(null)}>Cancelar</Button>
                    <Button variant="contained" color="success" onClick={confirmarRealizado}>Registrar</Button>
                </DialogActions>
            </Dialog>

            {/* Historial (mantenimiento) o movimientos (bien) */}
            <Dialog open={!!historial} onClose={() => setHistorial(null)} fullWidth maxWidth="sm">
                <DialogTitle>{historial?.item ? `Movimientos · ${historial.item.nombre}` : `Historial · ${historial?.titulo}`}</DialogTitle>
                <DialogContent dividers>
                    {historial && !historial.item && (historial.historial.length === 0
                        ? <Typography variant="body2" color="text.secondary">Todavía no se registró ningún trabajo.</Typography>
                        : historial.historial.map((h, k) => (
                            <Box key={k} sx={{ py: 1, borderBottom: '1px dashed #E4E7EB' }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                                    <Typography variant="body2"><strong>{h.fecha}</strong> · {h.descripcion}</Typography>
                                    <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{h.costo ? formatBs(h.costo) : '—'}</Typography>
                                </Box>
                                <Typography variant="caption" color="text.secondary">
                                    {h.por}{h.movimiento ? ` · Gasto ${h.movimiento}` : ''}
                                </Typography>
                                {h.movimiento && (
                                    <Button size="small" sx={{ ml: 1 }} onClick={() => navigate('/finanzas/ingresos-gastos')}>Ver en Ingresos y gastos</Button>
                                )}
                            </Box>
                        )))}
                    {historial?.item && (
                        <Table size="small">
                            <TableHead>
                                <TableRow><TableCell>Fecha</TableCell><TableCell>Tipo</TableCell><TableCell align="right">Cantidad</TableCell><TableCell>Motivo</TableCell></TableRow>
                            </TableHead>
                            <TableBody>
                                {[...historial.item.movimientos].reverse().map((mv, k) => (
                                    <TableRow key={k}>
                                        <TableCell>{mv.fecha}</TableCell>
                                        <TableCell>{mv.tipo}</TableCell>
                                        <TableCell align="right" sx={{ color: mv.cantidad < 0 ? '#D9534F' : '#2E9D78', fontWeight: 600 }}>{mv.cantidad > 0 ? `+${mv.cantidad}` : mv.cantidad}</TableCell>
                                        <TableCell>{mv.motivo}<Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{mv.por}</Typography></TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </DialogContent>
                <DialogActions><Button onClick={() => setHistorial(null)}>Cerrar</Button></DialogActions>
            </Dialog>

            {/* Agregar / editar bien */}
            <Dialog open={!!itemForm} onClose={() => setItemForm(null)} fullWidth maxWidth="sm">
                <DialogTitle>{itemForm?.id ? `Editar ${itemForm.nombre}` : 'Agregar bien al inventario'}</DialogTitle>
                <DialogContent dividers>
                    {itemForm && (
                        <Box sx={{ display: 'grid', gap: 2 }}>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr' }, gap: 2 }}>
                                <TextField size="small" label="Nombre" value={itemForm.nombre} onChange={(e) => { setItemForm({ ...itemForm, nombre: e.target.value }); setError(''); }} />
                                <Select size="small" value={itemForm.categoria} onChange={(e) => setItemForm({ ...itemForm, categoria: e.target.value })}>
                                    {CATEGORIAS_INVENTARIO.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
                                </Select>
                            </Box>
                            <TextField size="small" label="Ubicación" placeholder="Ej.: Depósito del sótano" value={itemForm.ubicacion} onChange={(e) => setItemForm({ ...itemForm, ubicacion: e.target.value })} />
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' }, gap: 2 }}>
                                <TextField size="small" type="number" label="Cantidad" value={itemForm.cantidad} onChange={(e) => { setItemForm({ ...itemForm, cantidad: e.target.value }); setError(''); }} />
                                <TextField size="small" label="Unidad" value={itemForm.unidad} onChange={(e) => setItemForm({ ...itemForm, unidad: e.target.value })} />
                                <TextField size="small" type="number" label="Valor (Bs)" value={itemForm.valor} onChange={(e) => setItemForm({ ...itemForm, valor: e.target.value })} />
                                {esInsumo(itemForm)
                                    ? <TextField size="small" type="number" label="Stock mínimo" value={itemForm.stockMinimo} onChange={(e) => setItemForm({ ...itemForm, stockMinimo: e.target.value })} />
                                    : (
                                        <Select size="small" value={itemForm.estado} onChange={(e) => setItemForm({ ...itemForm, estado: e.target.value })}>
                                            {ESTADOS_BIEN.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                                        </Select>
                                    )}
                            </Box>
                            <TextField size="small" label="Notas (opcional)" value={itemForm.notas} onChange={(e) => setItemForm({ ...itemForm, notas: e.target.value })} />
                            {itemForm.id && <Typography variant="caption" color="text.secondary">Si cambias la cantidad, queda como ajuste en los movimientos. Para compras o consumos usa Registrar entrada / salida.</Typography>}
                            {error && <Alert severity="error">{error}</Alert>}
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setItemForm(null)}>Cancelar</Button>
                    <Button variant="contained" onClick={guardarBien}>Guardar</Button>
                </DialogActions>
            </Dialog>

            {/* Entrada / salida de stock */}
            <Dialog open={!!stock} onClose={() => setStock(null)} fullWidth maxWidth="xs">
                <DialogTitle>Registrar {stock?.tipo.toLowerCase()} · {stock?.item.nombre}</DialogTitle>
                <DialogContent dividers>
                    {stock && (
                        <Box sx={{ display: 'grid', gap: 2 }}>
                            <Typography variant="body2" color="text.secondary">Hay {stock.item.cantidad} {stock.item.unidad}.</Typography>
                            <TextField size="small" type="number" label="Cantidad" value={stock.cantidad} onChange={(e) => { setStock({ ...stock, cantidad: e.target.value }); setError(''); }} />
                            <TextField size="small" label="Motivo" placeholder={stock.tipo === 'Entrada' ? 'Ej.: compra del mes' : 'Ej.: limpieza de pasillos'}
                                value={stock.motivo} onChange={(e) => { setStock({ ...stock, motivo: e.target.value }); setError(''); }} />
                            {stock.tipo === 'Entrada' && <Typography variant="caption" color="text.secondary">Si la compra tuvo costo, regístrala también en Ingresos y gastos.</Typography>}
                            {error && <Alert severity="error">{error}</Alert>}
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setStock(null)}>Cancelar</Button>
                    <Button variant="contained" onClick={confirmarStock}>Registrar</Button>
                </DialogActions>
            </Dialog>

            <Snackbar open={!!snack} autoHideDuration={5000} onClose={() => setSnack(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
                <Alert severity={snack?.sev || 'success'} onClose={() => setSnack(null)} sx={{ width: '100%' }}>{snack?.msg}</Alert>
            </Snackbar>
        </DashboardLayout>
    );
}
