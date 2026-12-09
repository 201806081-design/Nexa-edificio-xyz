import { useState, useMemo, useEffect } from 'react';
import {
    Box, Typography, Paper, Button, Chip, IconButton, Select, MenuItem, TextField, InputAdornment,
    Table, TableHead, TableBody, TableRow, TableCell, Menu, Dialog, DialogTitle, DialogContent,
    DialogActions, Snackbar, Alert, Divider, Tooltip, Checkbox, ListItemText,
    ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import OpacityIcon from '@mui/icons-material/Opacity';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import PendingActionsIcon from '@mui/icons-material/PendingActions';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import PaidIcon from '@mui/icons-material/Paid';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import LocalOfferIcon from '@mui/icons-material/LocalOffer';
import DeleteIcon from '@mui/icons-material/Delete';
import { useNavigate, useLocation } from 'react-router-dom';
import { usePermisos } from '../../hooks/usePermisos';
import DashboardLayout from '../../layouts/DashboardLayout';
import {
    ESTADOS_EXPENSA, DEPARTAMENTOS_FILTRO, EXPENSAS_MOCK, DEPARTAMENTOS_ACTIVOS,
    CONFIG_AGUA, calcularAgua, estadoChipSx,
    periodosDisponibles, periodoEnCurso, totalExtras,
    agregarExtra, eliminarExtra, recalcularTotalExpensa,
    registrarCargoExtra, cargosPendientesAgrupados, eliminarCargoExtra,
    explicacionAgua,
} from '../../constants/expensasMock';
import { formatBs } from '../../constants/finanzasMock';
import { estadoVisibleExpensa, situacionExpensa, edicionExpensa, periodoKey } from '../../constants/deudasMock';
import { useAuth } from '../../hooks/useAuth';
import { ROLES } from '../../constants/permisos';
import { deptoDeUsuario } from '../../constants/usuariosMock';
import { aplicarCreditoAutomatico } from '../../constants/creditosMock';

const PAGE_SIZE = 10;

export default function Expensas() {
    const navigate = useNavigate();
    const location = useLocation();
    // Residente (copropietario o inquilino): solo ve las expensas de su depto, en modo lectura
    const { user } = useAuth();
    const esResidente = user?.rol === ROLES.RESIDENTE;
    const miDepto = esResidente ? (user?.depto ?? deptoDeUsuario(user)) : null;
    // Nivel Gestionar de la pantalla: sin el, solo se consulta
    const { puedeGestionar } = usePermisos();
    const gestiona = puedeGestionar('finanzas.expensas');

    // Periodos dinamicos (igual que Personal): solo meses ya cerrados.
    const [tick, setTick] = useState(0);
    const periodos = useMemo(() => periodosDisponibles(), [tick]);
    const [periodo, setPeriodo] = useState(() => periodosDisponibles()[0] || 'Octubre 2026');
    const periodoActualEnCurso = periodoEnCurso();

    const [departamento, setDepartamento] = useState('Todos');
    const [estado, setEstado] = useState('Todos');
    const [busqueda, setBusqueda] = useState('');
    const [limite, setLimite] = useState(PAGE_SIZE);

    const [menuAnchor, setMenuAnchor] = useState(null);
    const [filaSel, setFilaSel] = useState(null);
    const [detalleAbierto, setDetalleAbierto] = useState(false);

    const [aguaAbierto, setAguaAbierto] = useState(false);
    const [lecturaAnt, setLecturaAnt] = useState('');
    const [lecturaAct, setLecturaAct] = useState('');
    const [anteriorDesbloqueada, setAnteriorDesbloqueada] = useState(false);
    const [aguaInput, setAguaInput] = useState('');
    const [aguaDirty, setAguaDirty] = useState(false);

    // --- Modal: Registrar/editar gastos extras ---
    const [extrasAbierto, setExtrasAbierto] = useState(false);
    const [extraDescr, setExtraDescr] = useState('');
    const [extraMonto, setExtraMonto] = useState('');

    const [snack, setSnack] = useState({ open: false, msg: '', sev: 'success' });

    // Tick cada 5s para refrescar periodos disponibles si cambia la fecha del sistema
    useEffect(() => {
        const h = setInterval(() => setTick((t) => t + 1), 5000);
        return () => clearInterval(h);
    }, []);

    // Si el periodo seleccionado deja de estar disponible, caer al mas reciente valido
    useEffect(() => {
        if (periodos.length > 0 && !periodos.includes(periodo)) {
            setPeriodo(periodos[0]);
        }
    }, [periodos, periodo]);

    // Snack desde navegacion (ej. al volver de GenerarExpensas)
    useEffect(() => {
        if (location.state?.snack) {
            setSnack(location.state.snack);
            window.history.replaceState({}, '');
        }
    }, [location.state]);

    const abrirMenu = (e, r) => { setMenuAnchor(e.currentTarget); setFilaSel(r); };
    const cerrarMenu = () => setMenuAnchor(null);
    const verDetalle = () => { setDetalleAbierto(true); cerrarMenu(); };
    // Si el agua y los extras de la fila del menu todavia se pueden modificar
    const edicionFila = edicionExpensa(filaSel);

    const abrirAgua = (r) => {
        setFilaSel(r);
        let lecAntInicial = r.lecturaAnt;
        if (lecAntInicial == null) {
            const d = DEPARTAMENTOS_ACTIVOS.find((x) => x.id === r.depto);
            lecAntInicial = d?.ultimaLectura ?? 0;
        }
        const lecActInicial = r.lecturaAct != null ? r.lecturaAct : lecAntInicial;
        setLecturaAnt(String(lecAntInicial));
        setLecturaAct(String(lecActInicial));
        setAnteriorDesbloqueada(false);
        if (r.agua && r.agua > 0) {
            setAguaInput(String(r.agua));
            setAguaDirty(true);
        } else {
            const consumoIni = Math.max(0, lecActInicial - lecAntInicial);
            setAguaInput(String(calcularAgua(consumoIni).agua));
            setAguaDirty(false);
        }
        setAguaAbierto(true);
        cerrarMenu();
    };

    const cerrarAgua = () => { setAguaAbierto(false); setFilaSel(null); };

    useEffect(() => {
        if (!aguaAbierto || aguaDirty) return;
        const consumo = Math.max(0, (Number(lecturaAct) || 0) - (Number(lecturaAnt) || 0));
        setAguaInput(String(calcularAgua(consumo).agua));
    }, [lecturaAct, lecturaAnt, aguaDirty, aguaAbierto]);

    const handleAguaChange = (e) => {
        setAguaInput(e.target.value);
        setAguaDirty(true);
    };

    const recalcularAguaDesdeMedidor = () => {
        setAguaDirty(false);
        const consumo = Math.max(0, (Number(lecturaAct) || 0) - (Number(lecturaAnt) || 0));
        setAguaInput(String(calcularAgua(consumo).agua));
    };

    const confirmarAgua = () => {
        const idx = EXPENSAS_MOCK.findIndex((e) => e.id === filaSel.id);
        if (idx < 0) return;
        const row = EXPENSAS_MOCK[idx];
        // Ya registrada: solo se edita sin pagos y hasta la fecha de vencimiento
        const edicion = edicionExpensa(row);
        if (!edicion.puede) {
            setSnack({ open: true, msg: `No se puede editar el agua: ${edicion.motivo}`, sev: 'warning' });
            return;
        }
        const aguaFinal = Math.max(0, Number(aguaInput) || 0);
        const m3 = Math.max(0, (Number(lecturaAct) || 0) - (Number(lecturaAnt) || 0));
        row.agua = aguaFinal;
        row.lecturaAnt = Number(lecturaAnt) || 0;
        row.lecturaAct = Number(lecturaAct) || 0;
        row.m3 = m3;
        row.lecturaAnterior = row.lecturaAnt; // alias que usan otras pantallas
        row.lecturaActual = row.lecturaAct;
        const quedaLista = row.estado === 'Agua pendiente';
        row.estado = quedaLista ? 'Lista' : row.estado;
        // La fecha de registro del agua marca desde cuando la expensa es deuda (y desde
        // que vencimiento corre la mora). Editar el agua despues NO la cambia.
        const hoyTxt = new Date().toLocaleDateString('es-BO');
        if (quedaLista || !row.fechaAgua) row.fechaAgua = hoyTxt;
        else row.fechaAguaEditada = hoyTxt;
        // Datos para explicar el monto en Ver detalle (minimo, medidor averiado, monto a mano)
        row.aguaCalculada = calcularAgua(m3).agua;
        row.aguaTarifa = CONFIG_AGUA.tarifaPorM3;
        row.aguaMinimoBs = CONFIG_AGUA.minimoBs;
        row.aguaMinimoM3 = CONFIG_AGUA.minimoM3;
        recalcularTotalExpensa(row); // actualiza total incluyendo extras
        const d = DEPARTAMENTOS_ACTIVOS.find((x) => x.id === row.depto);
        if (d) d.ultimaLectura = row.lecturaAct;
        const sufijo = aguaDirty ? ' (monto manual)' : '';
        // Si el depto tiene saldo a favor de anticipos, se descuenta solo (requisito 5.1)
        const credito = quedaLista ? aplicarCreditoAutomatico(row.id) : 0;
        const textoCredito = credito > 0
            ? ` Se aplicaron ${formatBs(credito)} de su saldo a favor${row.estado === 'Pagada' ? ': expensa pagada.' : '.'}`
            : ' Expensa lista para cobrar.';
        setSnack({ open: true, msg: `Agua registrada en depto ${row.depto}: ${formatBs(aguaFinal)}${sufijo}.${textoCredito}`, sev: 'success' });
        setTick((t) => t + 1);
        cerrarAgua();
    };

    // --- Extras ---
    const abrirExtras = () => {
        setExtraDescr('');
        setExtraMonto('');
        setExtrasAbierto(true);
        cerrarMenu();
    };
    const cerrarExtras = () => setExtrasAbierto(false);

    const confirmarAgregarExtra = () => {
        const descr = extraDescr.trim();
        const monto = Number(extraMonto) || 0;
        if (!descr) {
            setSnack({ open: true, msg: 'La descripcion del gasto extra es obligatoria', sev: 'warning' });
            return;
        }
        if (monto <= 0) {
            setSnack({ open: true, msg: 'Ingresa un monto valido para el gasto extra', sev: 'warning' });
            return;
        }
        const row = EXPENSAS_MOCK.find((e) => e.id === filaSel.id);
        if (!row) return;
        const edicion = edicionExpensa(row);
        if (!edicion.puede) {
            setSnack({ open: true, msg: `No se pueden agregar gastos extras: ${edicion.motivo}`, sev: 'warning' });
            return;
        }
        agregarExtra(row, { descripcion: descr, monto });
        setExtraDescr('');
        setExtraMonto('');
        setTick((t) => t + 1);
        setSnack({ open: true, msg: `Gasto extra "${descr}" (${formatBs(monto)}) agregado a depto ${row.depto}`, sev: 'success' });
    };

    const quitarExtra = (extraId) => {
        const row = EXPENSAS_MOCK.find((e) => e.id === filaSel.id);
        if (!row) return;
        const edicion = edicionExpensa(row);
        if (!edicion.puede) {
            setSnack({ open: true, msg: `No se pueden quitar gastos extras: ${edicion.motivo}`, sev: 'warning' });
            return;
        }
        eliminarExtra(row, extraId);
        setTick((t) => t + 1);
        setSnack({ open: true, msg: `Gasto extra eliminado`, sev: 'success' });
    };

    // --- Cargos extra del mes en curso (se suman al generar la expensa) ---
    const [cargosAbierto, setCargosAbierto] = useState(false);
    const [cargoForm, setCargoForm] = useState({ descripcion: '', monto: '', alcance: 'todos', deptos: [] });
    const [cargoError, setCargoError] = useState('');
    const abrirCargos = () => {
        setCargoForm({ descripcion: '', monto: '', alcance: 'todos', deptos: [] });
        setCargoError('');
        setCargosAbierto(true);
    };
    const guardarCargo = () => {
        const deptos = cargoForm.alcance === 'todos' ? DEPARTAMENTOS_ACTIVOS.map((d) => d.id) : cargoForm.deptos;
        const err = registrarCargoExtra({ periodo: periodoActualEnCurso, deptos, descripcion: cargoForm.descripcion, monto: cargoForm.monto });
        if (err) { setCargoError(err); return; }
        setCargoForm({ descripcion: '', monto: '', alcance: 'todos', deptos: [] });
        setCargoError('');
        setTick((t) => t + 1);
        setSnack({ open: true, msg: `Cargo registrado para ${deptos.length} depto${deptos.length !== 1 ? 's' : ''}`, sev: 'success' });
    };
    const quitarCargo = (grupo) => {
        eliminarCargoExtra(grupo);
        setTick((t) => t + 1);
    };
    const cargosDelMes = cargosPendientesAgrupados(periodoActualEnCurso);

    // Redirige a "Registrar pago"
    const irARegistrarPago = () => {
        const f = filaSel;
        cerrarMenu();
        navigate('/finanzas/pagos/registrar', {
            state: {
                deptoPrecargado: f.depto,
                periodoPrecargado: f.periodo,
                expensaId: f.id,
                montoPendiente: Math.max(0, (f.total || 0) - (f.pagado || 0)),
            },
        });
    };

    const nombreMes = (periodo || '').split(' ')[0] || 'periodo';

    // KPIs en Bs
    const kpis = useMemo(() => {
        const delMes = EXPENSAS_MOCK.filter((e) => e.periodo === periodo);
        const totalGenerado = delMes.reduce((s, e) => s + (e.total || 0), 0);
        const pendientesCount = delMes.filter((e) => e.estado === 'Agua pendiente').length;
        // Lo cobrado del periodo (incluye pagos parciales): coincide con "Cobrado" de Pagos
        const pagado = delMes.reduce((s, e) => s + (Number(e.pagado) || 0), 0);
        const totalDeptos = delMes.length;
        return { totalGenerado, pendientesCount, pagado, totalDeptos };
    }, [periodo, tick]);

    const KPI_CARDS = [
        { label: `Total generado ${nombreMes}`, valor: formatBs(kpis.totalGenerado), nota: `${kpis.totalDeptos} depto${kpis.totalDeptos !== 1 ? 's' : ''}`, icon: <ReceiptLongIcon />, color: '#1F5F8B', bg: '#E4EEF5' },
        { label: 'Agua pendiente', valor: `${kpis.pendientesCount} depto${kpis.pendientesCount !== 1 ? 's' : ''}`, nota: 'Falta registrar agua', icon: <PendingActionsIcon />, color: '#B6802A', bg: '#FDF0D5' },
        { label: 'Pagado', valor: formatBs(kpis.pagado), nota: 'Cobrado del periodo', icon: <TaskAltIcon />, color: '#2E9D78', bg: '#E4F4EE' },
    ];

    const filas = useMemo(() => (esResidente
        // Residente: todas las expensas de su depto, de la mas reciente a la mas antigua
        ? EXPENSAS_MOCK
            .filter((e) => e.depto === miDepto && (estado === 'Todos' || estadoVisibleExpensa(e) === estado))
            .sort((a, b) => periodoKey(b.periodo) - periodoKey(a.periodo))
        : EXPENSAS_MOCK.filter((e) =>
        e.periodo === periodo &&
        (departamento === 'Todos' || e.depto === departamento) &&
        (estado === 'Todos' || estadoVisibleExpensa(e) === estado) &&
        (e.depto + e.responsable).toLowerCase().includes(busqueda.toLowerCase())
    )), [periodo, departamento, estado, busqueda, tick, esResidente, miDepto]);

    const visibles = filas.slice(0, limite);
    const hayMas = filas.length > limite;

    const m3Consumo = Math.max(0, (Number(lecturaAct) || 0) - (Number(lecturaAnt) || 0));

    return (
        <DashboardLayout>
            {/* Header */}
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>{esResidente ? 'Mis expensas' : 'Expensas mensuales'}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {esResidente
                    ? `Expensas del Depto. ${miDepto ?? '—'}: qué incluye cada mes y cuánto debes hoy.`
                    : 'Consulta y gestiona las expensas de los departamentos.'}
            </Typography>
            {esResidente && (
                <Box sx={{ display: 'flex', justifyContent: { xs: 'stretch', md: 'flex-end' }, mb: 2 }}>
                    <Button variant="contained" startIcon={<PaidIcon />} onClick={() => navigate('/finanzas/mis-pagos')}
                        sx={{ width: { xs: '100%', md: 'auto' } }}>
                        Pagar con QR
                    </Button>
                </Box>
            )}
            {!esResidente && (<>

            {/* Aviso: el mes en curso todavia no esta disponible */}
            <Alert severity="info" icon={false} sx={{ bgcolor: '#E4EEF5', color: 'text.primary', mb: 2 }}>
                <Typography variant="body2">
                    El mes en curso (<strong>{periodoActualEnCurso}</strong>) aun no se puede generar.
                    Aparecera como periodo disponible cuando termine.
                </Typography>
            </Alert>

            {/* Botones top-right: Configuracion intereses + Generar expensa */}
            {gestiona && (<>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: { xs: 'stretch', md: 'flex-end' }, mb: 2 }}>
                <Button variant="outlined" startIcon={<SettingsOutlinedIcon />}
                    onClick={() => navigate('/finanzas/configuracion')}
                    sx={{ color: '#1a2733', borderColor: '#cdd8e3', width: { xs: '100%', md: 'auto' } }}>
                    Configuracion intereses
                </Button>
                <Button variant="outlined" startIcon={<PlaylistAddIcon />} onClick={abrirCargos}
                    sx={{ width: { xs: '100%', md: 'auto' } }}>
                    Cargos extra del mes
                </Button>
                <Button variant="contained" startIcon={<AddIcon />}
                    onClick={() => navigate('/finanzas/expensas/generar')}
                    sx={{ width: { xs: '100%', md: 'auto' } }}>
                    Generar expensa
                </Button>
            </Box>
            </>)}

            {/* KPIs */}
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 2, mb: 2 }}>
                {KPI_CARDS.map((r) => (
                    <Paper key={r.label} sx={{ p: 2.5, borderRadius: 2, display: 'flex', alignItems: 'center', gap: 2 }}>
                        <Box sx={{ flexShrink: 0, width: 44, height: 44, borderRadius: '50%', bgcolor: r.bg, color: r.color, display: 'grid', placeItems: 'center' }}>
                            {r.icon}
                        </Box>
                        <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" color="text.secondary">{r.label}</Typography>
                            <Typography variant="h3" sx={{ fontWeight: 700, color: r.color }}>{r.valor}</Typography>
                            <Typography variant="caption" sx={{ color: r.color }}>{r.nota}</Typography>
                        </Box>
                    </Paper>
                ))}
            </Box>

            </>)}

            {/* Filtros */}
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-end', mb: 3 }}>
                {!esResidente && (<>
                <Box sx={{ flex: 2, minWidth: 200 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Buscar</Typography>
                    <TextField fullWidth placeholder="Departamento o responsable" value={busqueda}
                        onChange={(e) => { setBusqueda(e.target.value); setLimite(PAGE_SIZE); }}
                        slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> } }} />
                </Box>
                <Box sx={{ flex: 1, minWidth: 150 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Periodo</Typography>
                    <Select fullWidth value={periodo} onChange={(e) => { setPeriodo(e.target.value); setLimite(PAGE_SIZE); }}>
                        {periodos.map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
                    </Select>
                </Box>
                <Box sx={{ flex: 1, minWidth: 150 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Departamento</Typography>
                    <Select fullWidth value={departamento} onChange={(e) => { setDepartamento(e.target.value); setLimite(PAGE_SIZE); }}>
                        {DEPARTAMENTOS_FILTRO.map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
                    </Select>
                </Box>
                </>)}
                <Box sx={{ flex: 1, minWidth: 150 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Estado</Typography>
                    <Select fullWidth value={estado} onChange={(e) => { setEstado(e.target.value); setLimite(PAGE_SIZE); }}>
                        {ESTADOS_EXPENSA.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                    </Select>
                </Box>
            </Box>

            {/* Tabla */}
            <Paper sx={{ p: 3, borderRadius: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>Expensas de {periodo}</Typography>
                    <Typography variant="body2" color="text.secondary">{filas.length} {filas.length === 1 ? 'registro' : 'registros'}</Typography>
                </Box>
                <Box sx={{ overflowX: 'auto' }}>
                    <Table size="small" sx={{ minWidth: 1080 }}>
                        <TableHead>
                            <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                <TableCell><strong>{esResidente ? 'Periodo' : 'Departamento'}</strong></TableCell>
                                <TableCell><strong>Tipo</strong></TableCell>
                                <TableCell><strong>Responsable</strong></TableCell>
                                <TableCell align="right"><strong>Expensa base</strong></TableCell>
                                <TableCell align="right"><strong>Agua</strong></TableCell>
                                <TableCell align="right"><strong>Extras</strong></TableCell>
                                <TableCell align="right"><strong>Total</strong></TableCell>
                                <TableCell align="right">
                                    <Tooltip title="Lo que debe hoy: expensa + mora + multas − pagos (el mismo cálculo de Mora)">
                                        <strong>Deuda total</strong>
                                    </Tooltip>
                                </TableCell>
                                <TableCell><strong>Estado</strong></TableCell>
                                <TableCell align="center"><strong>Acciones</strong></TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {visibles.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={10} align="center" sx={{ color: 'text.secondary', py: 3 }}>
                                        {esResidente ? "Todavía no hay expensas de tu departamento." : `No hay expensas para ${periodo}. Genera para empezar.`}
                                    </TableCell>
                                </TableRow>
                            ) : visibles.map((r) => {
                                const pendiente = r.estado === 'Agua pendiente';
                                const extrasSum = totalExtras(r);
                                const extrasCount = (r.extras || []).length;
                                const deuda = pendiente ? null : situacionExpensa(r);
                                const conRecargo = !!deuda && deuda.interes + deuda.multa > 0.005;
                                return (
                                    <TableRow key={r.id} sx={pendiente ? { bgcolor: '#FFF9EB' } : {}}>
                                        <TableCell sx={{ fontWeight: 600 }}>{esResidente ? r.periodo : `Depto. ${r.depto}`}</TableCell>
                                        <TableCell>
                                            <Chip label={`Tipo ${r.tipo}`} size="small"
                                                sx={{ bgcolor: '#E4EEF5', color: '#1F5F8B', fontWeight: 600, height: 20 }} />
                                        </TableCell>
                                        <TableCell>{r.responsable}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600 }}>{formatBs(r.base)}</TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600, color: pendiente ? '#B6802A' : '#2E9D78' }}>
                                            {pendiente ? '—' : formatBs(r.agua)}
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 600, color: extrasSum > 0 ? '#1F5F8B' : 'text.secondary' }}>
                                            {extrasSum > 0 ? (
                                                <Tooltip title={`${extrasCount} gasto${extrasCount !== 1 ? 's' : ''} extra`}>
                                                    <span>{formatBs(extrasSum)}</span>
                                                </Tooltip>
                                            ) : '—'}
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700, color: pendiente ? '#64748B' : '#1a2733' }}>
                                            {pendiente ? '—' : formatBs(r.total)}
                                        </TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700, color: !deuda ? '#64748B' : conRecargo ? '#D9534F' : deuda.pendiente > 0 ? '#1a2733' : '#2E9D78' }}>
                                            {!deuda ? '—' : formatBs(deuda.pendiente)}
                                        </TableCell>
                                        <TableCell><Chip label={estadoVisibleExpensa(r)} size="small" sx={estadoChipSx(estadoVisibleExpensa(r))} /></TableCell>
                                        <TableCell align="center">
                                            {pendiente && (esResidente || !gestiona) ? (
                                                <Tooltip title="La administración todavía no registró el agua">
                                                    <Typography variant="caption" color="text.secondary">Sin agua</Typography>
                                                </Tooltip>
                                            ) : pendiente ? (
                                                <Tooltip title="Registrar agua">
                                                    <Button size="small" variant="contained" startIcon={<OpacityIcon />}
                                                        onClick={() => abrirAgua(r)}
                                                        sx={{ bgcolor: '#1F5F8B', '&:hover': { bgcolor: '#1C4E70' }, py: 0.25, px: 1.25 }}>
                                                        Agua
                                                    </Button>
                                                </Tooltip>
                                            ) : (
                                                <IconButton size="small" onClick={(e) => abrirMenu(e, r)}>
                                                    <MoreVertIcon fontSize="small" />
                                                </IconButton>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 2 }}>
                    <Typography variant="body2" color="text.secondary">
                        Mostrando {visibles.length} de {filas.length}
                    </Typography>
                    {hayMas && (
                        <Button variant="outlined" onClick={() => setLimite((l) => l + PAGE_SIZE)}
                            sx={{ color: '#1a2733', borderColor: '#cdd8e3' }}>
                            Ver mas
                        </Button>
                    )}
                </Box>

                {/* Leyenda */}
                <Box sx={{ bgcolor: '#F1F5FA', borderRadius: 2, p: 1.5, mt: 2 }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mb: 0.75 }}>¿Que significa cada estado?</Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5, flexWrap: 'wrap' }}>
                        <Chip label="Agua pendiente" size="small" sx={estadoChipSx('Agua pendiente')} />
                        <Typography variant="caption" color="text.secondary">
                            falta registrar el agua del depto. <strong>El pago queda bloqueado</strong> hasta cargarla.
                        </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5, flexWrap: 'wrap' }}>
                        <Chip label="Lista" size="small" sx={estadoChipSx('Lista')} />
                        <Typography variant="caption" color="text.secondary">base + agua cargadas, lista para cobrar.</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Chip label="Pagada" size="small" sx={estadoChipSx('Pagada')} />
                        <Typography variant="caption" color="text.secondary">el depto ya pago el total del periodo.</Typography>
                    </Box>
                </Box>
            </Paper>

            {/* Menu de acciones (solo cuando ya hay agua) */}
            <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={cerrarMenu}>
                <MenuItem onClick={verDetalle}>
                    <VisibilityOutlinedIcon fontSize="small" sx={{ mr: 1, color: '#1F5F8B' }} />
                    Ver detalle
                </MenuItem>
                {gestiona && filaSel?.estado !== 'Pagada' && edicionFila.puede && (
                    <MenuItem onClick={() => abrirAgua(filaSel)}>
                        <OpacityIcon fontSize="small" sx={{ mr: 1, color: '#1F5F8B' }} />
                        Editar agua
                    </MenuItem>
                )}
                {gestiona && filaSel?.estado !== 'Pagada' && edicionFila.puede && (
                    <MenuItem onClick={abrirExtras}>
                        <LocalOfferIcon fontSize="small" sx={{ mr: 1, color: '#B6802A' }} />
                        Editar gastos extras
                    </MenuItem>
                )}
                {/* Agua y extras se editan solo sin pagos y hasta la fecha de vencimiento */}
                {gestiona && filaSel?.estado !== 'Pagada' && !edicionFila.puede && (
                    <MenuItem disabled sx={{ whiteSpace: 'normal', maxWidth: 280, '&.Mui-disabled': { opacity: 1 } }}>
                        <Typography variant="caption" color="text.secondary">
                            <strong>Agua y gastos extras bloqueados.</strong> {edicionFila.motivo}
                        </Typography>
                    </MenuItem>
                )}
                {esResidente && filaSel?.estado !== 'Pagada' && (
                    <MenuItem onClick={() => { cerrarMenu(); navigate('/finanzas/mis-pagos'); }}>
                        <PaidIcon fontSize="small" sx={{ mr: 1, color: '#2E9D78' }} />
                        Pagar con QR
                    </MenuItem>
                )}
                {gestiona && filaSel?.estado === 'Lista' && (
                    <MenuItem onClick={irARegistrarPago}>
                        <PaidIcon fontSize="small" sx={{ mr: 1, color: '#2E9D78' }} />
                        Registrar pago
                    </MenuItem>
                )}
            </Menu>

            {/* ============================================================ */}
            {/* Dialog: Registrar agua                                       */}
            {/* ============================================================ */}
            <Dialog open={aguaAbierto} onClose={cerrarAgua} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <OpacityIcon sx={{ color: '#1F5F8B' }} />
                    Registrar agua — Depto {filaSel?.depto}
                    {filaSel?.tipo && (
                        <Chip label={`Tipo ${filaSel.tipo}`} size="small"
                            sx={{ bgcolor: '#E4EEF5', color: '#1F5F8B', fontWeight: 600, height: 20 }} />
                    )}
                    <Box sx={{ flex: 1 }} />
                    <Button size="small" variant={anteriorDesbloqueada ? 'contained' : 'outlined'}
                        startIcon={<SettingsOutlinedIcon />}
                        onClick={() => setAnteriorDesbloqueada((v) => !v)}
                        sx={{
                            textTransform: 'none', fontSize: '0.75rem',
                            ...(anteriorDesbloqueada
                                ? { bgcolor: '#B6802A', '&:hover': { bgcolor: '#8E6318' } }
                                : { color: '#1a2733', borderColor: '#cdd8e3' }),
                        }}>
                        {anteriorDesbloqueada ? 'Bloquear anterior' : 'Ajustar anterior'}
                    </Button>
                </DialogTitle>
                <DialogContent dividers>
                    {filaSel && (
                        <Box>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                                {filaSel.responsable} · {filaSel.periodo} · Expensa base <strong>{formatBs(filaSel.base)}</strong>
                            </Typography>

                            {anteriorDesbloqueada && (
                                <Box sx={{ bgcolor: '#FDF0D5', borderRadius: 2, p: 1.25, mb: 1.5, border: '1px solid #F3DBAE' }}>
                                    <Typography variant="caption" sx={{ color: '#8E6318', display: 'block' }}>
                                        <strong>Modo excepcional:</strong> editar la lectura anterior solo si se cambio el medidor,
                                        se daño o la lectura previa quedo mal registrada.
                                    </Typography>
                                </Box>
                            )}

                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, gap: 2, mb: 1.5 }}>
                                <TextField label="Lectura anterior (m³)" type="number" fullWidth
                                    value={lecturaAnt}
                                    onChange={(e) => setLecturaAnt(e.target.value)}
                                    slotProps={{ input: { readOnly: !anteriorDesbloqueada } }}
                                    helperText={anteriorDesbloqueada ? 'Modificable (modo excepcional)' : 'No modificable (del ultimo registro)'}
                                    sx={{
                                        '& .MuiInputBase-root': { bgcolor: anteriorDesbloqueada ? '#FFF9EB' : '#F1F5FA' },
                                        '& .MuiInputBase-input': { color: '#1a2733', fontWeight: 700, WebkitTextFillColor: '#1a2733' },
                                        ...(anteriorDesbloqueada && { '& .MuiOutlinedInput-notchedOutline': { borderColor: '#B6802A' } }),
                                    }} />
                                <TextField label="Lectura actual (m³)" type="number" fullWidth autoFocus
                                    value={lecturaAct} onChange={(e) => setLecturaAct(e.target.value)}
                                    helperText="Subir hasta la lectura del medidor"
                                    sx={{ '& .MuiInputBase-input': { fontWeight: 700 } }} />
                                <TextField label="Agua (Bs)" type="number" fullWidth
                                    value={aguaInput} onChange={handleAguaChange}
                                    helperText={aguaDirty ? 'Monto manual' : 'Autocalculado del medidor'}
                                    sx={{
                                        '& .MuiInputBase-input': { fontWeight: 700, color: aguaDirty ? '#B6802A' : '#2E9D78' },
                                    }} />
                            </Box>

                            {aguaDirty && (
                                <Box sx={{ mb: 1.5 }}>
                                    <Button size="small" variant="text" onClick={recalcularAguaDesdeMedidor}
                                        sx={{ color: '#1F5F8B', textTransform: 'none' }}>
                                        ↺ Recalcular desde el medidor
                                    </Button>
                                </Box>
                            )}

                            <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                                <Chip label={`Agua / m³ : ${formatBs(CONFIG_AGUA.tarifaPorM3)}`} size="small"
                                    sx={{ bgcolor: '#E4EEF5', color: '#1F5F8B', fontWeight: 600 }} />
                                <Chip label={`Tarifa mínima agua : ${formatBs(CONFIG_AGUA.minimoBs)}`} size="small"
                                    sx={{ bgcolor: '#FDF0D5', color: '#B6802A', fontWeight: 600 }} />
                            </Box>

                            <Box sx={{ bgcolor: '#F8FAFC', borderRadius: 2, p: 2, border: '1px solid #CFDCEA' }}>
                                <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', mb: 1 }}>Vista previa</Typography>
                                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5 }}>
                                    <Box sx={{ textAlign: 'center' }}>
                                        <Typography variant="caption" color="text.secondary">Consumo</Typography>
                                        <Typography variant="h6" sx={{ fontWeight: 700 }}>
                                            {m3Consumo} m³
                                        </Typography>
                                    </Box>
                                    <Box sx={{ textAlign: 'center' }}>
                                        <Typography variant="caption" color="text.secondary">Agua</Typography>
                                        <Typography variant="h6" sx={{ fontWeight: 700, color: aguaDirty ? '#B6802A' : '#2E9D78' }}>{formatBs(Number(aguaInput) || 0)}</Typography>
                                    </Box>
                                    <Box sx={{ textAlign: 'center' }}>
                                        <Typography variant="caption" color="text.secondary">Total expensa</Typography>
                                        <Typography variant="h6" sx={{ fontWeight: 700 }}>
                                            {formatBs((filaSel.base || 0) + (Number(aguaInput) || 0) + totalExtras(filaSel))}
                                        </Typography>
                                    </Box>
                                </Box>
                            </Box>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={cerrarAgua}>Cancelar</Button>
                    <Button variant="contained" startIcon={<TaskAltIcon />} onClick={confirmarAgua}
                        disabled={!lecturaAct || (Number(lecturaAct) < Number(lecturaAnt))}>
                        Confirmar
                    </Button>
                </DialogActions>
            </Dialog>

            {/* ============================================================ */}
            {/* Dialog: Registrar/editar gastos extras                       */}
            {/* ============================================================ */}
            <Dialog open={extrasAbierto} onClose={cerrarExtras} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <LocalOfferIcon sx={{ color: '#B6802A' }} />
                    Gastos extras — Depto {filaSel?.depto}
                    {filaSel?.tipo && (
                        <Chip label={`Tipo ${filaSel.tipo}`} size="small"
                            sx={{ bgcolor: '#E4EEF5', color: '#1F5F8B', fontWeight: 600, height: 20 }} />
                    )}
                </DialogTitle>
                <DialogContent dividers>
                    {filaSel && (
                        <Box>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                                Agrega cargos adicionales a esta expensa (ej. "Pintura edificio", "Rotura vidrio"). El total se recalcula automaticamente.
                            </Typography>

                            {/* Formulario agregar */}
                            <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                                <Box sx={{ flex: 2, minWidth: 200 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Descripcion</Typography>
                                    <TextField fullWidth size="small" value={extraDescr}
                                        onChange={(e) => setExtraDescr(e.target.value)}
                                        placeholder="Ej. Pintura edificio" />
                                </Box>
                                <Box sx={{ flex: 1, minWidth: 120 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Monto</Typography>
                                    <TextField fullWidth size="small" type="number" value={extraMonto}
                                        onChange={(e) => setExtraMonto(e.target.value)}
                                        slotProps={{ input: { startAdornment: <InputAdornment position="start">Bs</InputAdornment> } }} />
                                </Box>
                                <Button variant="contained" startIcon={<AddIcon />} onClick={confirmarAgregarExtra}>
                                    Agregar
                                </Button>
                            </Box>

                            <Divider sx={{ my: 2 }} />

                            {/* Lista de extras actuales */}
                            <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>
                                Gastos registrados ({(filaSel.extras || []).length})
                            </Typography>
                            {(filaSel.extras || []).length === 0 ? (
                                <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                                    Aun no hay gastos extras para este depto en {filaSel.periodo}.
                                </Typography>
                            ) : (
                                <Table size="small">
                                    <TableHead>
                                        <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                            <TableCell><strong>Descripcion</strong></TableCell>
                                            <TableCell><strong>Fecha</strong></TableCell>
                                            <TableCell align="right"><strong>Monto</strong></TableCell>
                                            <TableCell align="center"><strong></strong></TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {(filaSel.extras || []).map((ex) => (
                                            <TableRow key={ex.id}>
                                                <TableCell>{ex.descripcion}</TableCell>
                                                <TableCell><Typography variant="caption" color="text.secondary">{ex.fecha}</Typography></TableCell>
                                                <TableCell align="right" sx={{ fontWeight: 700 }}>{formatBs(ex.monto)}</TableCell>
                                                <TableCell align="center">
                                                    <IconButton size="small" onClick={() => quitarExtra(ex.id)}
                                                        disabled={(filaSel.pagado || 0) > 0}
                                                        sx={{ color: '#D9534F' }}>
                                                        <DeleteIcon fontSize="small" />
                                                    </IconButton>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}

                            {/* Resumen */}
                            <Box sx={{ bgcolor: '#F8FAFC', borderRadius: 2, p: 2, mt: 2, border: '1px solid #CFDCEA' }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                    <Typography variant="body2" color="text.secondary">Expensa base</Typography>
                                    <Typography variant="body2">{formatBs(filaSel.base)}</Typography>
                                </Box>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                    <Typography variant="body2" color="text.secondary">Agua</Typography>
                                    <Typography variant="body2">{formatBs(filaSel.agua || 0)}</Typography>
                                </Box>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                    <Typography variant="body2" color="text.secondary">Gastos extras</Typography>
                                    <Typography variant="body2" sx={{ color: '#B6802A', fontWeight: 600 }}>
                                        {formatBs(totalExtras(filaSel))}
                                    </Typography>
                                </Box>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.75, borderTop: '1px dashed #CFDCEA', mt: 0.5 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 700 }}>Nuevo total</Typography>
                                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatBs(filaSel.total)}</Typography>
                                </Box>
                            </Box>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button variant="contained" onClick={cerrarExtras}>Cerrar</Button>
                </DialogActions>
            </Dialog>

            {/* ============================================================ */}
            {/* Dialog: Ver detalle                                          */}
            {/* ============================================================ */}
            <Dialog open={detalleAbierto} onClose={() => setDetalleAbierto(false)} maxWidth="sm" fullWidth>
                <DialogTitle sx={{ fontWeight: 700 }}>Detalle expensa — Depto {filaSel?.depto}</DialogTitle>
                <DialogContent dividers>
                    {filaSel && (
                        <Box>
                            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1.5, mb: 2 }}>
                                <Box>
                                    <Typography variant="caption" color="text.secondary">Departamento</Typography>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                        <Typography variant="body2" sx={{ fontWeight: 700 }}>Depto. {filaSel.depto}</Typography>
                                        <Chip label={`Tipo ${filaSel.tipo}`} size="small"
                                            sx={{ bgcolor: '#E4EEF5', color: '#1F5F8B', fontWeight: 600, height: 20 }} />
                                    </Box>
                                </Box>
                                <Box>
                                    <Typography variant="caption" color="text.secondary">Responsable</Typography>
                                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{filaSel.responsable}</Typography>
                                </Box>
                                <Box>
                                    <Typography variant="caption" color="text.secondary">Periodo</Typography>
                                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{filaSel.periodo}</Typography>
                                </Box>
                                <Box>
                                    <Typography variant="caption" color="text.secondary">Estado</Typography>
                                    <Chip label={estadoVisibleExpensa(filaSel)} size="small" sx={{ mt: 0.5, ...estadoChipSx(estadoVisibleExpensa(filaSel)) }} />
                                </Box>
                            </Box>

                            <Divider sx={{ my: 2 }} />

                            <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>Composicion</Typography>
                            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5, mb: 2 }}>
                                <Box sx={{ p: 1.5, bgcolor: '#E4EEF5', borderRadius: 2, textAlign: 'center' }}>
                                    <Typography variant="caption" color="text.secondary">Expensa base</Typography>
                                    <Typography variant="h5" sx={{ fontWeight: 700, color: '#1F5F8B' }}>{formatBs(filaSel.base)}</Typography>
                                </Box>
                                <Box sx={{ p: 1.5, bgcolor: '#E4F4EE', borderRadius: 2, textAlign: 'center' }}>
                                    <Typography variant="caption" color="text.secondary">Agua</Typography>
                                    <Typography variant="h5" sx={{ fontWeight: 700, color: '#2E9D78' }}>{formatBs(filaSel.agua)}</Typography>
                                </Box>
                                <Box sx={{ p: 1.5, bgcolor: '#F1F5FA', borderRadius: 2, textAlign: 'center' }}>
                                    <Typography variant="caption" color="text.secondary">Consumo</Typography>
                                    <Typography variant="h5" sx={{ fontWeight: 700, color: '#64748B' }}>
                                        {filaSel.m3 != null ? `${filaSel.m3} m³` : '—'}
                                    </Typography>
                                </Box>
                            </Box>

                            {/* Gastos extras (si hay) */}
                            {(filaSel.extras || []).length > 0 && (
                                <>
                                    <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>
                                        Gastos extras ({(filaSel.extras || []).length})
                                    </Typography>
                                    <Box sx={{ bgcolor: '#F8FAFC', border: '1px solid #CFDCEA', borderRadius: 2, p: 1.5, mb: 2 }}>
                                        {(filaSel.extras || []).map((ex) => (
                                            <Box key={ex.id} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.5, borderBottom: '1px dashed #E4E7EB', '&:last-child': { borderBottom: 0 } }}>
                                                <Box>
                                                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{ex.descripcion}</Typography>
                                                    <Typography variant="caption" color="text.secondary">{ex.fecha}</Typography>
                                                </Box>
                                                <Typography variant="body2" sx={{ fontWeight: 700, color: '#B6802A' }}>
                                                    + {formatBs(ex.monto)}
                                                </Typography>
                                            </Box>
                                        ))}
                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5, mt: 0.5, borderTop: '1px solid #CFDCEA' }}>
                                            <Typography variant="body2" sx={{ fontWeight: 700 }}>Subtotal extras</Typography>
                                            <Typography variant="body2" sx={{ fontWeight: 700, color: '#B6802A' }}>
                                                {formatBs(totalExtras(filaSel))}
                                            </Typography>
                                        </Box>
                                    </Box>
                                </>
                            )}

                            <Box sx={{ p: 2, bgcolor: '#F1F5FA', borderRadius: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>Total expensa</Typography>
                                <Typography variant="h4" sx={{ fontWeight: 700 }}>{formatBs(filaSel.total)}</Typography>
                            </Box>

                            {/* Deuda total hoy: el mismo calculo de Mora (expensa + mora + multas - pagos) */}
                            {filaSel.estado !== 'Agua pendiente' && (() => {
                                const d = situacionExpensa(filaSel);
                                const partes = [
                                    `Expensa ${formatBs(d.deudaOriginal)}`,
                                    d.interes > 0 && `Mora ${formatBs(d.interes)}`,
                                    d.multa > 0 && `Multa ${formatBs(d.multa)}`,
                                    d.pagado > 0 && `Pagado − ${formatBs(d.pagado)}`,
                                ].filter(Boolean);
                                const conRecargo = d.interes + d.multa > 0.005;
                                return (
                                    <Box sx={{ mt: 1.5, p: 2, borderRadius: 2, bgcolor: conRecargo ? '#FBEAE9' : '#E4F4EE', border: `1px solid ${conRecargo ? '#F1C7C5' : '#BFE3D5'}` }}>
                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                                            <Box>
                                                <Typography variant="body2" sx={{ fontWeight: 700 }}>Deuda total</Typography>
                                                <Typography variant="caption" color="text.secondary">{partes.join(' · ')}</Typography>
                                            </Box>
                                            <Typography variant="h4" sx={{ fontWeight: 700, color: conRecargo ? '#D9534F' : '#2E9D78' }}>
                                                {formatBs(d.pendiente)}
                                            </Typography>
                                        </Box>
                                        {d.vencida && (
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mt: 1, flexWrap: 'wrap' }}>
                                                <Typography variant="caption" color="text.secondary">
                                                    Vencida hace {d.meses} {d.meses === 1 ? 'mes' : 'meses'}: se paga el total o con un plan de cuotas.
                                                </Typography>
                                                <Button size="small" variant="outlined" color="error"
                                                    onClick={() => navigate('/finanzas/mora', { state: { verExpensa: filaSel.id } })}>
                                                    Ver deuda completa
                                                </Button>
                                            </Box>
                                        )}
                                    </Box>
                                );
                            })()}

                            {filaSel.lecturaAnt != null && (
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
                                    Lectura {filaSel.lecturaAnt} → {filaSel.lecturaAct} m³
                                    {filaSel.fechaAgua && <> · Registrado el {filaSel.fechaAgua}</>}
                                </Typography>
                            )}
                            {filaSel.aguaNota && (
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                                    <strong>Nota:</strong> {filaSel.aguaNota}
                                </Typography>
                            )}
                            {/* Por que el agua cobra ese monto: minimo, sin consumo, medidor averiado o a mano */}
                            {(() => {
                                const exp = explicacionAgua(filaSel);
                                if (!exp) return null;
                                const aviso = exp.tipo === 'averiado' || exp.tipo === 'manual';
                                return (
                                    <Alert severity={aviso ? 'warning' : 'info'} icon={<OpacityIcon fontSize="small" />}
                                        sx={{ mt: 1.5, py: 0.25, '& .MuiAlert-message': { fontSize: 13 } }}>
                                        <strong>Agua — {exp.titulo}:</strong> {exp.texto}
                                    </Alert>
                                );
                            })()}
                            {filaSel.estado === 'Agua pendiente' && (
                                <Alert severity="warning" sx={{ mt: 1.5, py: 0.25, '& .MuiAlert-message': { fontSize: 13 } }}>
                                    Falta registrar el agua: la expensa todavía no se puede cobrar y no genera mora.
                                </Alert>
                            )}
                            {filaSel.estado !== 'Pagada' && situacionExpensa(filaSel).aguaTardia && (
                                <Alert severity="info" sx={{ mt: 1.5, py: 0.25, '& .MuiAlert-message': { fontSize: 13 } }}>
                                    El agua se registró después de la fecha de vencimiento. Los meses anteriores al registro
                                    no cobran mora: la mora corre desde el siguiente vencimiento.
                                </Alert>
                            )}
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setDetalleAbierto(false)}>Cerrar</Button>
                </DialogActions>
            </Dialog>

            <Snackbar open={snack.open} autoHideDuration={3500} onClose={() => setSnack({ ...snack, open: false })}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
                <Alert severity={snack.sev} onClose={() => setSnack({ ...snack, open: false })} sx={{ width: '100%' }}>
                    {snack.msg}
                </Alert>
            </Snackbar>

            {/* ============================================================ */}
            {/* Dialog: Cargos extra del mes en curso                        */}
            {/* ============================================================ */}
            <Dialog open={cargosAbierto} onClose={() => setCargosAbierto(false)} maxWidth="md" fullWidth>
                <DialogTitle sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <PlaylistAddIcon sx={{ color: '#1F5F8B' }} />
                    Cargos extra de {periodoActualEnCurso}
                </DialogTitle>
                <DialogContent dividers>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Registra aqui los gastos extra que ocurren durante el mes (pintura, reparaciones, multas...).
                        Cuando el mes termine y generes la expensa de <strong>{periodoActualEnCurso}</strong>, se sumaran
                        solos a la columna Extras de cada departamento. Despues aun podras editarlos mientras la expensa no tenga pagos.
                    </Typography>

                    {/* Formulario */}
                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-end', mb: 2 }}>
                        <Box sx={{ flex: 2, minWidth: 220 }}>
                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Descripcion</Typography>
                            <TextField fullWidth size="small" placeholder="Ej. Pintura del edificio" value={cargoForm.descripcion}
                                slotProps={{ htmlInput: { maxLength: 100 } }}
                                onChange={(e) => { setCargoForm((f) => ({ ...f, descripcion: e.target.value })); setCargoError(''); }} />
                        </Box>
                        <Box sx={{ flex: 1, minWidth: 150 }}>
                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Monto por depto</Typography>
                            <TextField fullWidth size="small" type="number" placeholder="0" value={cargoForm.monto}
                                slotProps={{ input: { startAdornment: <InputAdornment position="start">Bs</InputAdornment> }, htmlInput: { min: 0, step: 0.01 } }}
                                onKeyDown={(e) => { if (['e', 'E', '+', '-'].includes(e.key)) e.preventDefault(); }}
                                onChange={(e) => { setCargoForm((f) => ({ ...f, monto: e.target.value })); setCargoError(''); }} />
                        </Box>
                    </Box>
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Aplicar a</Typography>
                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center', mb: 2 }}>
                        <ToggleButtonGroup exclusive size="small" value={cargoForm.alcance}
                            onChange={(_, v) => { if (v) setCargoForm((f) => ({ ...f, alcance: v })); }}>
                            <ToggleButton value="todos">Todos los deptos</ToggleButton>
                            <ToggleButton value="algunos">Elegir deptos</ToggleButton>
                        </ToggleButtonGroup>
                        {cargoForm.alcance === 'algunos' && (
                            <Select multiple size="small" displayEmpty value={cargoForm.deptos} sx={{ minWidth: 260, flex: 1 }}
                                onChange={(e) => { setCargoForm((f) => ({ ...f, deptos: e.target.value })); setCargoError(''); }}
                                renderValue={(sel) => (sel.length === 0 ? <em>Elige departamentos</em> : sel.map((d) => `Depto. ${d}`).join(', '))}>
                                {DEPARTAMENTOS_ACTIVOS.map((d) => (
                                    <MenuItem key={d.id} value={d.id}>
                                        <Checkbox size="small" checked={cargoForm.deptos.includes(d.id)} />
                                        <ListItemText primary={`Depto. ${d.id} — ${d.responsable}`} />
                                    </MenuItem>
                                ))}
                            </Select>
                        )}
                        <Button variant="contained" startIcon={<AddIcon />} onClick={guardarCargo}>Agregar cargo</Button>
                    </Box>
                    {cargoError && <Alert severity="error" sx={{ mb: 2 }}>{cargoError}</Alert>}

                    {/* Pendientes del mes */}
                    <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>
                        Pendientes de {periodoActualEnCurso}
                    </Typography>
                    {cargosDelMes.length === 0 ? (
                        <Typography variant="body2" color="text.secondary">Todavia no hay cargos extra registrados este mes.</Typography>
                    ) : (
                        <Box sx={{ overflowX: 'auto' }}>
                            <Table size="small" sx={{ minWidth: 560 }}>
                                <TableHead>
                                    <TableRow sx={{ bgcolor: '#F3F6FA' }}>
                                        <TableCell><strong>Descripcion</strong></TableCell>
                                        <TableCell><strong>Registrado</strong></TableCell>
                                        <TableCell><strong>Deptos</strong></TableCell>
                                        <TableCell align="right"><strong>Monto c/u</strong></TableCell>
                                        <TableCell align="right"><strong>Total</strong></TableCell>
                                        <TableCell align="center"><strong>Quitar</strong></TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {cargosDelMes.map((c) => (
                                        <TableRow key={c.grupo}>
                                            <TableCell sx={{ fontWeight: 600 }}>{c.descripcion}</TableCell>
                                            <TableCell>{c.fecha}</TableCell>
                                            <TableCell>
                                                {c.deptos.length === DEPARTAMENTOS_ACTIVOS.length ? 'Todos' : c.deptos.join(', ')}
                                            </TableCell>
                                            <TableCell align="right">{formatBs(c.monto)}</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 700 }}>{formatBs(c.monto * c.deptos.length)}</TableCell>
                                            <TableCell align="center">
                                                <IconButton size="small" onClick={() => quitarCargo(c.grupo)} sx={{ color: '#D9534F' }}>
                                                    <DeleteIcon fontSize="small" />
                                                </IconButton>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </Box>
                    )}
                </DialogContent>
                <DialogActions sx={{ p: 2 }}>
                    <Button variant="outlined" onClick={() => setCargosAbierto(false)}>Cerrar</Button>
                </DialogActions>
            </Dialog>
        </DashboardLayout>
    );
}