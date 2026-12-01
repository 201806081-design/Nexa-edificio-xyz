import { useState, useMemo, useEffect } from 'react';
import {
    Box, Typography, Paper, Button, TextField, Select, MenuItem, Alert,
    IconButton, Table, TableHead, TableBody, TableRow, TableCell,
    Dialog, DialogTitle, DialogContent, DialogActions, Divider, CircularProgress, Snackbar,
    Menu, Chip,
} from '@mui/material';
import SettingsIcon from '@mui/icons-material/Settings';
import PercentIcon from '@mui/icons-material/Percent';
import CloseIcon from '@mui/icons-material/Close';
import VisibilityIcon from '@mui/icons-material/Visibility';
import EventIcon from '@mui/icons-material/Event';
import CalculateIcon from '@mui/icons-material/Calculate';
import PaymentsIcon from '@mui/icons-material/Payments';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import PaidIcon from '@mui/icons-material/Paid';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../../layouts/DashboardLayout';
import CampoInteresMora from '../../components/CampoInteresMora';
import {
    CONFIG_MORA, METODOS_MORA, APLICAR_MORA_DESDE, TIPOS_CALCULO, OPCIONES_BASE_MORA, AYUDA_BASE_MORA,
    esMontoFijo, valorMora, etiquetaMora, formaCalculoMora, textoMora,
    describirReglaMora, validarConfigMora, guardarConfigMora, moraSobreSaldo,
} from '../../constants/moraMock';
import { REGLAS_PERIODO, DIAS_VENCIMIENTO, textoDiaVencimiento } from '../../constants/configuracionMock';
import { deudasVencidas, diaVencimiento as diaVencimientoNum, round2 } from '../../constants/deudasMock';
import { periodoEnCurso } from '../../constants/periodos';
import { PLANES_CUOTAS, resumenPlan } from '../../constants/planesCuotasMock';
import { formatBs } from '../../constants/finanzasMock';

// Helpers de conversion mes "YYYY-MM" <-> "Octubre 2026"
const MESES_ES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const textoToYyyyMm = (texto) => {
    if (!texto) return '';
    const [mes, y] = String(texto).split(' ');
    const idx = MESES_ES.indexOf(mes);
    if (idx < 0 || !y) return '';
    return `${y}-${String(idx + 1).padStart(2, '0')}`;
};
const yyyyMmToTexto = (yyyyMm) => {
    if (!yyyyMm) return '';
    const [y, m] = yyyyMm.split('-');
    return `${MESES_ES[Number(m) - 1]} ${y}`;
};


// Dato de la regla vigente (solo lectura, en recuadro con icono y color semantico)
function DatoRegla({ etiqueta, valor, icon, color, bg }) {
    return (
        <Box sx={{
            minWidth: 0,
            border: '1px solid #B8CDE0',
            boxShadow: '0 1px 3px rgba(19, 43, 62, 0.1), 0 4px 10px rgba(19, 43, 62, 0.08)',
            borderRadius: 2, p: 1.5, bgcolor: '#fff',
            display: 'flex', alignItems: 'center', gap: 1.5,
        }}>
            <Box sx={{ flexShrink: 0, width: 40, height: 40, borderRadius: '50%', bgcolor: bg, color, display: 'grid', placeItems: 'center' }}>
                {icon}
            </Box>
            <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" color="text.secondary">{etiqueta}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 700, color }}>{valor}</Typography>
            </Box>
        </Box>
    );
}

// Columna sobre la que se calcula la mora (se resalta en la tabla y en el detalle)
const COLOR_BASE = { bg: '#FFF4DB', texto: '#8A5A00' };
const estiloBase = { bgcolor: COLOR_BASE.bg };
function EtiquetaBase({ enLinea = false }) {
    return (
        <Typography component="span" variant="caption"
            sx={{ display: enLinea ? 'inline' : 'block', color: COLOR_BASE.texto, fontWeight: 700, fontSize: '0.68rem', ml: enLinea ? 0.5 : 0 }}>
            {enLinea ? '(base de la mora)' : 'Base de la mora'}
        </Typography>
    );
}

export default function Mora() {
    const navigate = useNavigate();
    const [config, setConfig] = useState({ ...CONFIG_MORA });
    // El dia de vencimiento es compartido con Configuracion financiera de Expensas.
    const [diaVencimiento, setDiaVencimiento] = useState(REGLAS_PERIODO.diaVencimiento);

    const [detalle, setDetalle] = useState(null);
    const [openConfig, setOpenConfig] = useState(false);
    const [cfgDraft, setCfgDraft] = useState({
        ...CONFIG_MORA,
        diaVencimiento: REGLAS_PERIODO.diaVencimiento,
        vigenciaMes: textoToYyyyMm(CONFIG_MORA.vigenteDesde),
    });
    const [openActualizar, setOpenActualizar] = useState(false);
    const [actualizando, setActualizando] = useState(false);
    const [exitoMsg, setExitoMsg] = useState('');

    // La fecha de referencia la toma SIEMPRE del reloj del sistema operativo
    // (new Date()). Si el admin cambia la fecha de la computadora, el tick de
    // abajo fuerza un re-render cada 5 segundos y los calculos se actualizan solos:
    // las moras de las deudas vencidas escalan, y cualquier expensa nueva que ya
    // haya pasado el dia de vencimiento aparece aqui con su mora acumulada.
    const [tick, setTick] = useState(0);
    useEffect(() => {
        const id = setInterval(() => setTick((t) => t + 1), 5000);
        return () => clearInterval(id);
    }, []);

    // Menu de acciones por fila (ver detalle / registrar pago)
    const [menuAnchor, setMenuAnchor] = useState(null);
    const [filaSel, setFilaSel] = useState(null);
    const abrirMenu = (e, f) => { setMenuAnchor(e.currentTarget); setFilaSel(f); };
    const cerrarMenu = () => setMenuAnchor(null);
    const verDetalle = () => { setDetalle(filaSel); cerrarMenu(); };
    const irARegistrarPago = () => {
        const f = filaSel;
        cerrarMenu();
        // Una deuda en plan de cuotas se paga con sus cuotas
        if (f.planId) {
            verPlan(f.planId);
            return;
        }
        // Redondeo a 2 decimales antes de pasarlo para evitar que RegistrarPago
        // precargue algo tipo "395.9999999999996" en el campo de monto.
        const montoRedondo = Math.round(((f.pendiente ?? f.deudaActual) || 0) * 100) / 100;
        navigate('/finanzas/pagos/registrar', {
            state: {
                deptoPrecargado: f.depto,
                periodoPrecargado: f.periodo,
                montoPendiente: montoRedondo,
            },
        });
    };

    // Deudas vencidas: salen del calculo unico (deudasMock), el mismo que usan
    // Dashboard, Gestion financiera, Estado de cuenta, Registrar pago y Comunicados.
    // Se recalculan con la fecha del sistema; el tick (cada 5s) refresca la vista
    // si cambia la fecha de la computadora.
    // config se reemplaza al guardar: cualquier cambio de la regla recalcula las deudas
    // Cada fila se lee como una cuenta:
    //   Deuda original - Pagos y anticipos = Saldo capital
    //   Saldo capital + Interes = Deuda total (lo que se debe hoy)
    const filas = useMemo(
        () => deudasVencidas({ config, dia: diaVencimientoNum(diaVencimiento) }).map((f) => {
            const saldoCapital = round2(Math.max(0, f.deudaOriginal - f.pagado));
            // Interes que todavia se debe (si los pagos ya cubrieron parte de la mora, es menor al generado)
            const interesPendiente = round2(f.pendiente - saldoCapital);
            // Pagos y anticipos van en una columna y las cuotas de un plan en otra
            const pagosNormales = round2(f.pagado - f.pagadoCuotas);
            return { ...f, saldoCapital, interesPendiente, pagosNormales };
        }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [config, diaVencimiento, tick],
    );
    // Avance de cada plan de cuotas que aparece en la tabla
    const planes = useMemo(() => {
        const ids = new Set(filas.map((f) => f.planId).filter(Boolean));
        return Object.fromEntries(PLANES_CUOTAS.filter((p) => ids.has(p.id)).map((p) => [p.id, { plan: p, ...resumenPlan(p) }]));
    }, [filas]);
    const verPlan = (planId) => navigate('/finanzas/pagos', { state: { tab: 'cuotas', verPlan: planId } });
    const regla = describirReglaMora(config);
    const errorConfig = validarConfigMora(cfgDraft);
    const draftFijo = cfgDraft.metodo === METODOS_MORA.MONTO_FIJO;
    // Deudas en un plan de cuotas: lo que "toca" pagar es la cuota actual, no toda la deuda.
    // La cuota se muestra una vez por plan (en la primera fila del plan).
    const primeraFilaDePlan = {};
    filas.forEach((f) => { if (f.planId && !primeraFilaDePlan[f.planId]) primeraFilaDePlan[f.planId] = f.id; });
    const cuotaDe = (f) => (f.planId && planes[f.planId] ? planes[f.planId] : null);
    const sinPlan = filas.filter((f) => !cuotaDe(f));
    const planesEnTabla = Object.values(planes);
    // Total vencido = deudas sin plan + la cuota que toca de cada plan
    const totalSinPlan = sinPlan.reduce((acc, f) => acc + f.pendiente, 0);
    const totalCuotas = planesEnTabla.reduce((acc, p) => acc + (p.proxima?.aPagar || 0), 0);
    const totalEnPlanes = planesEnTabla.reduce((acc, p) => acc + (p.saldo || 0), 0);
    const totalVencido = totalSinPlan + totalCuotas;
    const totalCapital = sinPlan.reduce((acc, f) => acc + f.saldoCapital, 0);
    const totalInteres = sinPlan.reduce((acc, f) => acc + f.interesPendiente, 0);
    // Sobre que columna se calcula la mora (Configurar mora > Mora con pagos parciales)
    const baseEsSaldo = moraSobreSaldo(config);
    // La columna "Cuotas del plan" solo aparece si alguna deuda esta o estuvo en un plan
    const hayCuotas = filas.some((f) => f.planId || f.pagadoCuotas > 0);

    const abrirConfig = () => {
        // Siempre leer el ultimo valor compartido (por si lo cambiaron en Configuracion financiera)
        setCfgDraft({
            ...CONFIG_MORA,
            diaVencimiento: REGLAS_PERIODO.diaVencimiento,
            vigenciaMes: textoToYyyyMm(CONFIG_MORA.vigenteDesde),
        });
        setConfig({ ...CONFIG_MORA });
        setDiaVencimiento(REGLAS_PERIODO.diaVencimiento);
        setOpenConfig(true);
    };
    const guardarConfig = () => {
        if (errorConfig) return;
        const { vigenciaMes, ...resto } = cfgDraft;
        // Guarda en la configuracion compartida con "Configuracion financiera" de Expensas
        const guardada = guardarConfigMora({ ...resto, vigenteDesde: yyyyMmToTexto(vigenciaMes) || resto.vigenteDesde });
        setConfig(guardada);
        setDiaVencimiento(REGLAS_PERIODO.diaVencimiento);
        setOpenConfig(false);
        setExitoMsg('Configuracion de mora guardada y sincronizada');
    };
    const cambiarDraft = (campo, valor) => setCfgDraft((c) => ({ ...c, [campo]: valor }));

    const confirmarActualizacion = () => {
        setActualizando(true);
        setTimeout(() => {
            setActualizando(false);
            setOpenActualizar(false);
            setExitoMsg('Intereses actualizados correctamente');
        }, 1200);
    };

    return (
        <DashboardLayout>
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>Mora e intereses</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Configura el porcentaje mensual y actualiza las deudas vencidas
            </Typography>

            {/* Regla de mora vigente (solo lectura) */}
            <Paper sx={{ p: 3, borderRadius: 2, mb: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 600, mb: 1.5 }}>Regla de mora vigente</Typography>
                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 2, flex: 1, minWidth: 0 }}>
                        <DatoRegla etiqueta={etiquetaMora(config)} valor={valorMora(config)}
                            icon={esMontoFijo(config) ? <PaymentsIcon /> : <PercentIcon />} color="#E5A33B" bg="#FDF0D5" />
                        <DatoRegla etiqueta="Aplicar desde" valor={config.aplicarMoraDesde}
                            icon={<EventIcon />} color="#1F5F8B" bg="#E4EEF5" />
                        <DatoRegla etiqueta="Tipo de calculo" valor={formaCalculoMora(config)}
                            icon={<CalculateIcon />} color="#8E6DD1" bg="#EFEAF8" />
                        <DatoRegla etiqueta="Dia de vencimiento" valor={textoDiaVencimiento(diaVencimiento)}
                            icon={<CalendarMonthIcon />} color="#2E9D78" bg="#E4F4EE" />
                    </Box>
                    <Button variant="outlined" startIcon={<SettingsIcon />} onClick={abrirConfig}
                        sx={{ color: '#1a2733', borderColor: '#cdd8e3', width: { xs: '100%', md: 'auto' }, flexShrink: 0 }}>
                        Configurar mora
                    </Button>
                </Box>
            </Paper>

            {/* Regla aplicada */}
            <Alert severity="warning" icon={false} sx={{ bgcolor: '#FDF0D5', color: '#8A5A00', mb: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Regla aplicada</Typography>
                <Typography variant="body2">{regla.texto}</Typography>
                {regla.ejemplo && <Typography variant="body2">{regla.ejemplo}</Typography>}
                <Typography variant="body2" sx={{ mt: 0.5 }}>
                    En la tabla, la columna marcada como <strong>Base de la mora</strong> es sobre la que se calcula
                    ({baseEsSaldo ? 'saldo capital: lo que faltaba pagar en cada fecha de cobro' : 'deuda original: aunque se haya pagado una parte'}).
                </Typography>
            </Alert>

            {/* Deudas vencidas */}
            <Paper sx={{ p: 3, borderRadius: 2, mb: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 600, mb: { xs: 0.5, md: 1.5 } }}>Deudas vencidas</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'block', md: 'none' }, mb: 1 }}>
                    Desliza la tabla hacia los lados para ver todas las columnas →
                </Typography>
                <Box sx={{ overflowX: 'auto' }}>
                    <Table size="small" sx={{ minWidth: 1000, '& td': { whiteSpace: 'nowrap' } }}>
                        <TableHead>
                            {/* Grupos: la deuda | la mora | lo que se debe hoy */}
                            <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                <TableCell colSpan={2} />
                                <TableCell colSpan={hayCuotas ? 4 : 3} align="center" sx={{ fontWeight: 700, color: '#1F5F8B', bgcolor: '#E4EEF5', borderLeft: '2px solid #fff' }}>
                                    Deuda
                                </TableCell>
                                <TableCell colSpan={3} align="center" sx={{ fontWeight: 700, color: '#8A5A00', bgcolor: '#FDF0D5', borderLeft: '2px solid #fff' }}>
                                    Mora
                                </TableCell>
                                <TableCell colSpan={2} />
                            </TableRow>
                            <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                <TableCell><strong>Dpto.</strong></TableCell>
                                <TableCell><strong>Periodo</strong></TableCell>
                                <TableCell align="right" sx={!baseEsSaldo ? estiloBase : undefined}>
                                    <strong>Deuda original</strong>
                                    {!baseEsSaldo && <EtiquetaBase />}
                                </TableCell>
                                <TableCell align="right"><strong>Pagos y anticipos</strong></TableCell>
                                {hayCuotas && <TableCell align="right"><strong>Cuotas del plan</strong></TableCell>}
                                <TableCell align="right" sx={baseEsSaldo ? estiloBase : undefined}>
                                    <strong>Saldo capital</strong>
                                    {baseEsSaldo && <EtiquetaBase />}
                                </TableCell>
                                <TableCell align="center"><strong>Meses de atraso</strong></TableCell>
                                <TableCell align="center"><strong>Tasa</strong></TableCell>
                                <TableCell align="right"><strong>Interes</strong></TableCell>
                                <TableCell align="right" sx={{ bgcolor: '#FBEAE9' }}><strong>Deuda total</strong></TableCell>
                                <TableCell align="center"><strong>Accion</strong></TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {filas.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={hayCuotas ? 11 : 10} align="center" sx={{ color: '#2E9D78', fontWeight: 600, py: 3 }}>
                                        ✓ Sin deudas vencidas pendientes. Todas las moras fueron cubiertas.
                                    </TableCell>
                                </TableRow>
                            ) : filas.map((f) => (
                                <TableRow key={f.id}>
                                    <TableCell>{f.depto}</TableCell>
                                    <TableCell sx={{ whiteSpace: 'normal !important', minWidth: 150, maxWidth: 200 }}>
                                        {f.periodo}
                                        {f.planId && planes[f.planId] && (
                                            <Box sx={{ mt: 0.5 }}>
                                                <Chip size="small" clickable onClick={() => verPlan(f.planId)}
                                                    label={`Plan ${f.planId} · ${planes[f.planId].pagadas} de ${planes[f.planId].plan.nCuotas} cuotas`}
                                                    sx={{
                                                        height: 22, fontSize: '0.7rem', fontWeight: 600,
                                                        bgcolor: planes[f.planId].vencidas > 0 ? '#FBEAE9' : '#E4EEF5',
                                                        color: planes[f.planId].vencidas > 0 ? '#D9534F' : '#1F5F8B',
                                                    }} />
                                                <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', fontSize: '0.68rem' }}>
                                                    {planes[f.planId].vencidas > 0 ? `${planes[f.planId].vencidas} cuota(s) atrasada(s)` : 'Al dia'}
                                                    {f.interesCongelado ? ' · interes congelado' : ' · interes corre'}
                                                </Typography>
                                            </Box>
                                        )}
                                        {!f.planId && f.planTerminado && (
                                            <Box sx={{ mt: 0.5 }}>
                                                <Chip size="small" clickable onClick={() => verPlan(f.planTerminado.id)}
                                                    label={`Plan ${f.planTerminado.id} ${f.planTerminado.motivo === 'anulado' ? 'anulado' : 'cancelado'}`}
                                                    sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600, bgcolor: '#FBEAE9', color: '#B23B37' }} />
                                                <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', fontSize: '0.68rem' }}>
                                                    {f.planTerminado.motivo === 'anulado' ? `Anulado el ${f.planTerminado.hasta}` : `Vencio el ${f.planTerminado.hasta}`}
                                                    {f.planTerminado.congelado ? ' · la mora sigue desde donde estaba' : ''}
                                                </Typography>
                                            </Box>
                                        )}
                                    </TableCell>
                                    <TableCell align="right" sx={!baseEsSaldo ? { ...estiloBase, fontWeight: 600 } : undefined}>{formatBs(f.deudaOriginal)}</TableCell>
                                    <TableCell align="right" sx={{ color: f.pagosNormales > 0 ? '#2E9D78' : 'text.secondary', fontWeight: 600 }}>
                                        {f.pagosNormales > 0 ? `− ${formatBs(f.pagosNormales)}` : '—'}
                                    </TableCell>
                                    {hayCuotas && (
                                        <TableCell align="right" sx={{ color: f.pagadoCuotas > 0 ? '#2E9D78' : 'text.secondary', fontWeight: 600 }}>
                                            {f.pagadoCuotas > 0 ? `− ${formatBs(f.pagadoCuotas)}` : '—'}
                                        </TableCell>
                                    )}
                                    <TableCell align="right" sx={baseEsSaldo ? { ...estiloBase, fontWeight: 600 } : { fontWeight: 600 }}>{formatBs(f.saldoCapital)}</TableCell>
                                    <TableCell align="center">{f.meses}</TableCell>
                                    <TableCell align="center">{valorMora(config)}</TableCell>
                                    <TableCell align="right" sx={{ color: '#D9534F', fontWeight: 600 }}>
                                        + {formatBs(f.interesPendiente)}
                                        {f.interesPendiente < f.interes - 0.005 && (
                                            <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
                                                de {formatBs(f.interes)} generado
                                            </Typography>
                                        )}
                                    </TableCell>
                                    <TableCell align="right" sx={{ color: '#D9534F', fontWeight: 700, bgcolor: '#FDF5F4', whiteSpace: 'normal !important', minWidth: 120, maxWidth: 150 }}>
                                        {!cuotaDe(f) ? formatBs(f.pendiente) : primeraFilaDePlan[f.planId] === f.id && cuotaDe(f).proxima ? (
                                            <>
                                                {formatBs(cuotaDe(f).proxima.aPagar)}
                                                <Typography variant="caption" sx={{ display: 'block', color: '#1F5F8B', fontWeight: 600, whiteSpace: 'nowrap' }}>
                                                    Cuota {cuotaDe(f).proxima.numero} de {cuotaDe(f).plan.nCuotas}
                                                </Typography>
                                                <Typography variant="caption" sx={{ display: 'block', color: '#1F5F8B', whiteSpace: 'nowrap' }}>
                                                    vence {cuotaDe(f).proxima.vence}
                                                </Typography>
                                                <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', whiteSpace: 'nowrap' }}>
                                                    En el plan: {formatBs(cuotaDe(f).saldo)}
                                                </Typography>
                                            </>
                                        ) : (
                                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>En la cuota del plan {f.planId}</Typography>
                                        )}
                                    </TableCell>
                                    <TableCell align="center">
                                        <IconButton onClick={(e) => abrirMenu(e, f)}>
                                            <MoreVertIcon />
                                        </IconButton>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                    Deuda original − Pagos y anticipos{hayCuotas ? ' − Cuotas del plan' : ''} = <strong>Saldo capital</strong> · Saldo capital + Interes = <strong>Deuda total</strong>
                    {planesEnTabla.length > 0 && <> · En un plan de cuotas, la <strong>Deuda total</strong> es la cuota que toca pagar</>}
                </Typography>
            </Paper>

            {/* Total de la deuda vencida */}
            <Paper sx={{ p: 2.5, borderRadius: 2, mb: 2, bgcolor: '#FBEAE9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                <Box>
                    <Typography sx={{ fontWeight: 700, color: '#D9534F' }}>Total de deuda vencida</Typography>
                    {filas.length > 0 && planesEnTabla.length === 0 && (
                        <Typography variant="caption" color="text.secondary">
                            Saldo capital {formatBs(totalCapital)} + interes {formatBs(totalInteres)}
                        </Typography>
                    )}
                    {planesEnTabla.length > 0 && (
                        <>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                Deudas sin plan {formatBs(totalSinPlan)} + cuotas que tocan pagar {formatBs(totalCuotas)}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                Deuda completa en planes de cuotas: {formatBs(totalEnPlanes)} (se paga por cuotas)
                            </Typography>
                        </>
                    )}
                </Box>
                <Typography variant="h3" sx={{ fontWeight: 700, color: '#D9534F' }}>{formatBs(totalVencido)}</Typography>
            </Paper>

            {/* Actualizar intereses */}
            <Box sx={{ display: 'flex', justifyContent: { xs: 'stretch', md: 'flex-end' } }}>
                <Button variant="contained" onClick={() => setOpenActualizar(true)} sx={{ width: { xs: '100%', md: 'auto' } }}>
                    Actualizar intereses
                </Button>
            </Box>

            {/* ===================== MODAL: CONFIGURAR MORA ===================== */}
            <Dialog open={openConfig} onClose={() => setOpenConfig(false)} fullWidth maxWidth="sm">
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, fontWeight: 700 }}>
                    <Box sx={{ width: 36, height: 36, borderRadius: '50%', bgcolor: '#E4EEF5', color: 'primary.main', display: 'grid', placeItems: 'center' }}>
                        <SettingsIcon fontSize="small" />
                    </Box>
                    Configurar mora
                </DialogTitle>
                <DialogContent dividers>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Define la regla que se aplicara a las deudas vencidas. Los valores se sincronizan
                        con la <strong>Configuracion financiera</strong> de Expensas.
                    </Typography>

                    {/* Interes mensual (%) o (fijo): solo uno activo */}
                    <CampoInteresMora
                        metodo={METODOS_MORA.PORCENTAJE} seleccion={cfgDraft.metodo} valor={cfgDraft.interesMensual}
                        onMetodo={(m) => cambiarDraft('metodo', m)} onValor={(v) => cambiarDraft('interesMensual', v)}
                        sx={{ mb: 2 }}
                    />
                    <CampoInteresMora
                        metodo={METODOS_MORA.MONTO_FIJO} seleccion={cfgDraft.metodo} valor={cfgDraft.montoFijo}
                        onMetodo={(m) => cambiarDraft('metodo', m)} onValor={(v) => cambiarDraft('montoFijo', v)}
                        sx={{ mb: 2 }}
                    />
                    {errorConfig && <Alert severity="error" sx={{ mb: 2 }}>{errorConfig}</Alert>}

                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Aplicar mora desde</Typography>
                    <Select fullWidth value={cfgDraft.aplicarMoraDesde} onChange={(e) => cambiarDraft('aplicarMoraDesde', e.target.value)} sx={{ mb: 2 }}>
                        {APLICAR_MORA_DESDE.map((a) => <MenuItem key={a} value={a}>{a}</MenuItem>)}
                    </Select>

                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Dia de vencimiento</Typography>
                    <Select fullWidth value={cfgDraft.diaVencimiento} onChange={(e) => cambiarDraft('diaVencimiento', e.target.value)} sx={{ mb: 0.5 }}>
                        {DIAS_VENCIMIENTO.map((d) => <MenuItem key={d} value={d}>{textoDiaVencimiento(d)}</MenuItem>)}
                    </Select>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
                        Compartido con Configuracion financiera. Al cambiarlo aqui, tambien cambia alla.
                    </Typography>

                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5, color: draftFijo ? 'text.secondary' : 'text.primary' }}>Tipo de calculo</Typography>
                    <Select fullWidth value={cfgDraft.tipoCalculo} disabled={draftFijo} onChange={(e) => cambiarDraft('tipoCalculo', e.target.value)} sx={{ mb: 2 }}>
                        {TIPOS_CALCULO.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
                    </Select>

                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Mora con pagos parciales</Typography>
                    <Select fullWidth value={cfgDraft.baseMora} onChange={(e) => cambiarDraft('baseMora', e.target.value)} sx={{ mb: 0.5 }}>
                        {OPCIONES_BASE_MORA.map((b) => <MenuItem key={b} value={b}>{b}</MenuItem>)}
                    </Select>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
                        {AYUDA_BASE_MORA[cfgDraft.baseMora]}
                    </Typography>

                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Vigente desde</Typography>
                    <TextField fullWidth type="month" value={cfgDraft.vigenciaMes || ''}
                        onChange={(e) => cambiarDraft('vigenciaMes', e.target.value)} sx={{ mb: 1 }} />
                    <Typography variant="caption" color="text.secondary">Al guardar, las deudas vencidas se recalculan con la nueva regla.</Typography>
                </DialogContent>
                <DialogActions sx={{ p: 2 }}>
                    <Button variant="outlined" onClick={() => setOpenConfig(false)}>Cancelar</Button>
                    <Button variant="contained" onClick={guardarConfig} disabled={!!errorConfig}>Guardar configuracion</Button>
                </DialogActions>
            </Dialog>

            {/* ===================== MODAL: ACTUALIZAR INTERESES ===================== */}
            <Dialog open={openActualizar} onClose={() => !actualizando && setOpenActualizar(false)} fullWidth maxWidth="sm">
                <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, fontWeight: 700 }}>
                    <Box sx={{ width: 36, height: 36, borderRadius: '50%', bgcolor: '#FBEAE9', color: '#D9534F', display: 'grid', placeItems: 'center' }}>
                        <PercentIcon fontSize="small" />
                    </Box>
                    Confirmar actualizacion de intereses
                </DialogTitle>
                <DialogContent dividers>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Se calculara la mora pendiente del periodo actual.
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>Resumen de la actualizacion</Typography>
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 1.5, mb: 2 }}>
                        <Box sx={{ bgcolor: '#E4EEF5', borderRadius: 2, p: 1.5 }}>
                            <Typography variant="body2" color="text.secondary">Periodo</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700, color: 'primary.main' }}>{periodoEnCurso()}</Typography>
                        </Box>
                        <Box sx={{ bgcolor: '#E4EEF5', borderRadius: 2, p: 1.5 }}>
                            <Typography variant="body2" color="text.secondary">Deudas por actualizar</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700, color: 'primary.main' }}>{filas.length}</Typography>
                        </Box>
                        <Box sx={{ bgcolor: '#E4EEF5', borderRadius: 2, p: 1.5 }}>
                            <Typography variant="body2" color="text.secondary">{etiquetaMora(config)}</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700, color: 'primary.main' }}>{valorMora(config)}</Typography>
                        </Box>
                    </Box>
                    <Alert severity="warning" icon={false} sx={{ bgcolor: '#FDF0D5', color: '#8A5A00' }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Mora: {textoMora(config)}</Typography>
                        <Typography variant="body2">Solo se aplicara el interes que aun no fue registrado. Presionar nuevamente no duplicara el cobro del mismo mes.</Typography>
                    </Alert>
                </DialogContent>
                <DialogActions sx={{ p: 2 }}>
                    <Button variant="outlined" onClick={() => setOpenActualizar(false)} disabled={actualizando}>Cancelar</Button>
                    <Button variant="contained" onClick={confirmarActualizacion} disabled={actualizando}
                        startIcon={actualizando ? <CircularProgress size={16} color="inherit" /> : null}>
                        {actualizando ? 'Actualizando...' : 'Confirmar actualizacion'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* ===================== MODAL: VER DETALLE DE DEUDA ===================== */}
            <Dialog open={!!detalle} onClose={() => setDetalle(null)} fullWidth maxWidth="sm">
                {detalle && (
                    <>
                        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 700 }}>
                            Detalle de la deuda
                            <Button onClick={() => setDetalle(null)} sx={{ minWidth: 0, p: 0.5, color: 'text.secondary' }}><CloseIcon /></Button>
                        </DialogTitle>
                        <DialogContent dividers>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">Departamento</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>{detalle.depto}{detalle.tipo ? ` — Tipo ${detalle.tipo}` : ''}</Typography>
                            </Box>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">Periodo</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>{detalle.periodo}</Typography>
                            </Box>

                            {/* Desglose: expensa base + agua = deuda original */}
                            <Divider sx={{ my: 1 }} />
                            <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Composicion de la deuda</Typography>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">Expensa base {detalle.tipo ? `(Tipo ${detalle.tipo})` : ''}</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatBs(detalle.expensaBase ?? 0)}</Typography>
                            </Box>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">Agua</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 600, color: '#2E9D78' }}>{formatBs(detalle.agua ?? 0)}</Typography>
                            </Box>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5, borderTop: '1px dashed #CFDCEA', mt: 0.5, pt: 0.75 }}>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                    Deuda original {!moraSobreSaldo(config) && <EtiquetaBase enLinea />}
                                </Typography>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatBs(detalle.deudaOriginal)}</Typography>
                            </Box>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">Pagos y anticipos</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 700, color: detalle.pagosNormales > 0 ? '#2E9D78' : 'text.secondary' }}>
                                    {detalle.pagosNormales > 0 ? `− ${formatBs(detalle.pagosNormales)}` : '—'}
                                </Typography>
                            </Box>
                            {(detalle.planId || detalle.pagadoCuotas > 0) && (
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                    <Typography variant="body2" color="text.secondary">Cuotas del plan{detalle.planId ? ` ${detalle.planId}` : ''}</Typography>
                                    <Typography variant="body2" sx={{ fontWeight: 700, color: detalle.pagadoCuotas > 0 ? '#2E9D78' : 'text.secondary' }}>
                                        {detalle.pagadoCuotas > 0 ? `− ${formatBs(detalle.pagadoCuotas)}` : '—'}
                                    </Typography>
                                </Box>
                            )}
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5, borderTop: '1px dashed #CFDCEA', mt: 0.5, pt: 0.75 }}>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                    Saldo capital {moraSobreSaldo(config) && <EtiquetaBase enLinea />}
                                </Typography>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatBs(detalle.saldoCapital)}</Typography>
                            </Box>

                            <Divider sx={{ my: 1.5 }} />
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">Meses de atraso</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>{detalle.meses}</Typography>
                            </Box>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">{etiquetaMora(config)}</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>{textoMora(config)}</Typography>
                            </Box>

                            <Divider sx={{ my: 1.5 }} />
                            <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Interes mes a mes</Typography>
                            {/* Mora de cada mes segun la opcion configurada para pagos parciales */}
                            {(detalle.tramosMora || []).map((t, i) => (
                                <Box key={t.fecha.getTime()} sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, py: 0.5 }}>
                                    <Typography variant="body2" color="text.secondary">
                                        Mes {i + 1} ({t.fecha.toLocaleDateString('es-BO')})
                                    </Typography>
                                    <Typography variant="body2" sx={{ textAlign: 'right' }}>
                                        {formatBs(t.base)} + {formatBs(t.recargo)} → <strong>{formatBs(t.saldo)}</strong>
                                    </Typography>
                                </Box>
                            ))}

                            <Divider sx={{ my: 1.5 }} />
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">Saldo capital</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatBs(detalle.saldoCapital)}</Typography>
                            </Box>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">
                                    Interes{detalle.interesPendiente < detalle.interes - 0.005 ? ` (de ${formatBs(detalle.interes)} generado)` : ' acumulado'}
                                </Typography>
                                <Typography variant="body2" sx={{ fontWeight: 700, color: '#D9534F' }}>+ {formatBs(detalle.interesPendiente)}</Typography>
                            </Box>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.5, borderTop: '1px dashed #CFDCEA', mt: 0.5, pt: 0.75 }}>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>{cuotaDe(detalle) ? 'Deuda de este periodo' : 'Deuda total'}</Typography>
                                <Typography variant="h3" sx={{ fontWeight: 700, color: '#D9534F' }}>{formatBs(detalle.pendiente)}</Typography>
                            </Box>
                            {cuotaDe(detalle) && cuotaDe(detalle).proxima && (
                                <Box sx={{ bgcolor: '#E4EEF5', borderRadius: 2, p: 1.5, mt: 1.5 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#1F5F8B' }}>
                                        En el plan de cuotas {detalle.planId}
                                    </Typography>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.5 }}>
                                        <Typography variant="body2" color="text.secondary">
                                            Cuota que toca: {cuotaDe(detalle).proxima.numero} de {cuotaDe(detalle).plan.nCuotas} (vence {cuotaDe(detalle).proxima.vence})
                                        </Typography>
                                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatBs(cuotaDe(detalle).proxima.aPagar)}</Typography>
                                    </Box>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                        <Typography variant="body2" color="text.secondary">Deuda en el plan</Typography>
                                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatBs(cuotaDe(detalle).saldo)}</Typography>
                                    </Box>
                                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                                        Si la cuota no se paga hasta su fecha, el plan se cancela.
                                    </Typography>
                                </Box>
                            )}
                        </DialogContent>
                    </>
                )}
            </Dialog>

            {/* Menu de acciones por fila (ver detalle / registrar pago) */}
            <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={cerrarMenu}>
                <MenuItem onClick={verDetalle}>
                    <VisibilityIcon fontSize="small" sx={{ mr: 1, color: '#1F5F8B' }} />
                    Ver detalle
                </MenuItem>
                <MenuItem onClick={irARegistrarPago}>
                    <PaidIcon fontSize="small" sx={{ mr: 1, color: '#2E9D78' }} />
                    {filaSel?.planId ? 'Ver plan de cuotas' : 'Registrar pago'}
                </MenuItem>
            </Menu>

            <Snackbar open={!!exitoMsg} autoHideDuration={3000} onClose={() => setExitoMsg('')}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
                <Alert severity="success" onClose={() => setExitoMsg('')} sx={{ width: '100%' }}>{exitoMsg}</Alert>
            </Snackbar>
        </DashboardLayout>
    );
}