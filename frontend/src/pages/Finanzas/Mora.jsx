import { useState, useMemo, useEffect } from 'react';
import {
    Box, Typography, Paper, Button, TextField, Select, MenuItem, Alert,
    IconButton, Table, TableHead, TableBody, TableRow, TableCell,
    Dialog, DialogTitle, DialogContent, DialogActions, Divider, CircularProgress, Snackbar,
    Menu, Chip, LinearProgress,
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
import { useNavigate, useLocation } from 'react-router-dom';
import { usePermisos } from '../../hooks/usePermisos';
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
import { useAuth } from '../../hooks/useAuth';
import { ROLES } from '../../constants/permisos';
import { deptoDeUsuario } from '../../constants/usuariosMock';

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
function EtiquetaBase({ enLinea = false, sobreSaldo = false }) {
    const texto = sobreSaldo ? 'base: lo que falta pagar' : 'base de la mora';
    return (
        <Typography component="span" variant="caption"
            sx={{ display: enLinea ? 'inline' : 'block', color: COLOR_BASE.texto, fontWeight: 700, fontSize: '0.68rem', ml: enLinea ? 0.5 : 0 }}>
            {enLinea ? `(${texto})` : texto.charAt(0).toUpperCase() + texto.slice(1)}
        </Typography>
    );
}

const DatoPlan = ({ etiqueta, valor, color, bg }) => (
    <Box sx={{ flex: 1, minWidth: 110, bgcolor: bg, borderRadius: 2, px: 1.5, py: 1 }}>
        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>{etiqueta}</Typography>
        <Typography variant="body1" sx={{ fontWeight: 700, color }}>{valor}</Typography>
    </Box>
);

// Seccion "Plan de cuotas" del detalle de la deuda: avance, lo pagado, lo que falta y el calendario.
// Pagadas en verde, la que toca resaltada en azul y las siguientes en tono suave (paleta del sistema).
function DetallePlan({ p, onVer }) {
    const total = p.plan.nCuotas;
    const pagadoCuotas = p.cuotas.filter((c) => c.estado === 'Pagada').reduce((s, c) => s + (c.pagado || 0), 0);
    return (
        <Box sx={{ border: '1px solid #CFDCEA', borderRadius: 2, p: 2, mt: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
                <Typography variant="body2" sx={{ fontWeight: 700, color: '#1F5F8B' }}>Plan de cuotas {p.plan.id}</Typography>
                <Chip size="small" label={p.plan.modoInteres === 'congelado' ? 'Interes congelado' : 'Interes corre'}
                    sx={{ height: 20, fontSize: '0.68rem', bgcolor: '#E4EEF5', color: '#1F5F8B', fontWeight: 600 }} />
                <Box sx={{ flex: 1 }} />
                <Button size="small" onClick={onVer}>Ver plan</Button>
            </Box>

            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
                <DatoPlan etiqueta="Pagado" valor={formatBs(pagadoCuotas)} color="#2E9D78" bg="#E4F4EE" />
                <DatoPlan etiqueta="Falta pagar" valor={formatBs(p.saldo)} color="#D9534F" bg="#FBEAE9" />
                <DatoPlan etiqueta="Cuotas pagadas" valor={`${p.pagadas} de ${total}`} color="#1F5F8B" bg="#E4EEF5" />
            </Box>
            <LinearProgress variant="determinate" value={(p.pagadas / total) * 100}
                sx={{ height: 6, borderRadius: 3, mb: 1.5, bgcolor: '#E4EEF5', '& .MuiLinearProgress-bar': { bgcolor: '#2E9D78' } }} />

            {p.cuotas.map((c) => {
                const pagada = c.estado === 'Pagada';
                const toca = p.proxima?.numero === c.numero;
                const estilo = pagada
                    ? { bgcolor: '#E4F4EE', borderColor: '#E4F4EE', color: '#2E7D5B' }
                    : toca
                        ? { bgcolor: '#E4EEF5', borderColor: '#1F5F8B', color: '#1F5F8B' }
                        : { bgcolor: '#F5F8FC', borderColor: '#F5F8FC', color: '#64748B' };
                return (
                    <Box key={c.numero} sx={{
                        display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 0.75, mb: 0.5,
                        borderRadius: 1.5, border: '1px solid', ...estilo,
                    }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 64, color: 'inherit' }}>Cuota {c.numero}</Typography>
                        <Typography variant="body2" sx={{ flex: 1, color: 'inherit' }}>
                            {pagada ? `Pagada el ${c.fechaPago}` : `Vence el ${c.vence}`}
                        </Typography>
                        {toca && <Chip size="small" label="Toca pagar" sx={{ height: 20, fontSize: '0.68rem', bgcolor: '#1F5F8B', color: '#fff', fontWeight: 600 }} />}
                        <Typography variant="body2" sx={{ fontWeight: 700, color: 'inherit', minWidth: 80, textAlign: 'right' }}>
                            {formatBs(pagada ? c.pagado : c.monto)}
                        </Typography>
                    </Box>
                );
            })}
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                Si una cuota no se paga hasta su fecha, el plan se cancela y los intereses vuelven a correr.
            </Typography>
        </Box>
    );
}

export default function Mora() {
    const navigate = useNavigate();
    // Residente (copropietario o inquilino): solo ve sus deudas, en modo lectura.
    // Paga o solicita un plan de cuotas desde Mis pagos.
    const { user } = useAuth();
    const esResidente = user?.rol === ROLES.RESIDENTE;
    const miDepto = esResidente ? (user?.depto ?? deptoDeUsuario(user)) : null;
    // Nivel Gestionar de la pantalla: sin el, solo se consulta
    const { puedeGestionar } = usePermisos();
    const gestiona = puedeGestionar('finanzas.mora');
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
        // El residente paga con QR (o solicita un plan) desde Mis pagos
        if (esResidente) { navigate('/finanzas/mis-pagos'); return; }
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
    //   Deuda original (+ multa) + Interes = Deuda con intereses
    //   Deuda con intereses - Pagos y anticipos - Cuotas del plan = Deuda total (lo que se debe hoy)
    const filas = useMemo(
        () => deudasVencidas({ config, dia: diaVencimientoNum(diaVencimiento) }).filter((f) => !esResidente || f.depto === miDepto).map((f) => {
            // Deuda con intereses = deuda original (+ multa) + interes. Despues se descuenta lo pagado:
            // Deuda total = Deuda con intereses - Pagos y anticipos - Cuotas del plan
            // La multa no genera intereses: va aparte, al final
            //   Deuda con intereses - pagos = Deuda sin multa ; + Multa = Deuda total
            const deudaConInteres = round2(f.deudaOriginal + f.interes);
            const deudaSinMulta = round2(Math.max(0, deudaConInteres - f.pagado));
            const multaPendiente = round2(f.pendiente - deudaSinMulta);
            // Pagos y anticipos van en una columna y las cuotas de un plan en otra
            const pagosNormales = round2(f.pagado - f.pagadoCuotas);
            return { ...f, deudaConInteres, deudaSinMulta, multaPendiente, pagosNormales };
        }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [config, diaVencimiento, tick, esResidente, miDepto],
    );
    // Avance de cada plan de cuotas que aparece en la tabla
    const planes = useMemo(() => {
        const ids = new Set(filas.map((f) => f.planId).filter(Boolean));
        return Object.fromEntries(PLANES_CUOTAS.filter((p) => ids.has(p.id)).map((p) => [p.id, { plan: p, ...resumenPlan(p) }]));
    }, [filas]);
    // Desde Expensas > Ver detalle > "Ver deuda completa": abre el detalle de esa deuda
    const location = useLocation();
    const verExpensa = location.state?.verExpensa;
    useEffect(() => {
        if (!verExpensa) return;
        const fila = filas.find((f) => f.expensaId === verExpensa);
        if (fila) setDetalle(fila);
        navigate(location.pathname, { replace: true, state: null });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [verExpensa]);
    const verPlan = (planId) => (esResidente
        ? navigate('/finanzas/mis-pagos')
        : navigate('/finanzas/pagos', { state: { tab: 'cuotas', verPlan: planId } }));
    const regla = describirReglaMora(config);
    const errorConfig = validarConfigMora(cfgDraft);
    const draftFijo = cfgDraft.metodo === METODOS_MORA.MONTO_FIJO;
    // Plan de cuotas de una fila (para el detalle de la deuda)
    const cuotaDe = (f) => (f?.planId && planes[f.planId] ? planes[f.planId] : null);
    // Total vencido = suma de las deudas totales (saldo capital + interes)
    const totalVencido = filas.reduce((acc, f) => acc + f.pendiente, 0);
    const totalConInteres = filas.reduce((acc, f) => acc + f.deudaConInteres, 0);
    const totalPagado = filas.reduce((acc, f) => acc + f.pagado, 0);
    // Sobre que columna se calcula la mora (Configurar mora > Mora con pagos parciales)
    const baseEsSaldo = moraSobreSaldo(config);
    // La columna "Cuotas del plan" solo aparece si alguna deuda esta o estuvo en un plan
    const hayCuotas = filas.some((f) => f.planId || f.pagadoCuotas > 0);
    // Las columnas de multa solo aparecen si alguna deuda tiene multa por incumplir un plan
    const hayMultas = filas.some((f) => f.multa > 0);
    const totalMultas = filas.reduce((acc, f) => acc + f.multa, 0);
    const columnas = 10 + (hayCuotas ? 1 : 0) + (hayMultas ? 2 : 0);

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
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>{esResidente ? 'Mis deudas vencidas' : 'Mora e intereses'}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {esResidente
                    ? `Depto. ${miDepto ?? '—'}: cómo se calcula la mora de tus expensas vencidas. Paga o solicita un plan de cuotas desde Mis pagos.`
                    : 'Configura el porcentaje mensual y actualiza las deudas vencidas'}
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
                    {gestiona && <Button variant="outlined" startIcon={<SettingsIcon />} onClick={abrirConfig}
                        sx={{ color: '#1a2733', borderColor: '#cdd8e3', width: { xs: '100%', md: 'auto' }, flexShrink: 0 }}>
                        Configurar mora
                    </Button>}
                </Box>
            </Paper>

            {/* Regla aplicada */}
            <Alert severity="warning" icon={false} sx={{ bgcolor: '#FDF0D5', color: '#8A5A00', mb: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Regla aplicada</Typography>
                <Typography variant="body2">{regla.texto}</Typography>
                {regla.ejemplo && <Typography variant="body2">{regla.ejemplo}</Typography>}
                <Typography variant="body2" sx={{ mt: 0.5 }}>
                    En la tabla, primero se suma la mora a la deuda (<strong>Deuda con intereses</strong>) y despues se descuenta lo pagado.
                    {baseEsSaldo
                        ? ' La mora se calcula sobre lo que faltaba pagar en cada fecha de cobro.'
                        : ' La mora se calcula sobre la deuda original, aunque se haya pagado una parte.'}
                </Typography>
            </Alert>

            {/* Deudas vencidas */}
            <Paper sx={{ p: 3, borderRadius: 2, mb: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 600, mb: { xs: 0.5, md: 1.5 } }}>Deudas vencidas</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'block', md: 'none' }, mb: 1 }}>
                    Desliza la tabla hacia los lados para ver todas las columnas →
                </Typography>
                <Box sx={{ overflowX: 'auto' }}>
                    <Table size="small" sx={{ minWidth: 1000, '& td': { whiteSpace: 'nowrap' }, '& td, & th': { px: hayMultas ? 1 : 2 } }}>
                        <TableHead>
                            {/* Grupos: la deuda y su mora | lo pagado | lo que se debe hoy */}
                            <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                <TableCell colSpan={2} />
                                <TableCell colSpan={5} align="center" sx={{ fontWeight: 700, color: '#8A5A00', bgcolor: '#FDF0D5', borderLeft: '2px solid #fff' }}>
                                    Deuda y mora
                                </TableCell>
                                <TableCell colSpan={hayCuotas ? 2 : 1} align="center" sx={{ fontWeight: 700, color: '#2E7D5B', bgcolor: '#E4F4EE', borderLeft: '2px solid #fff' }}>
                                    Pagado
                                </TableCell>
                                {hayMultas ? (
                                    <TableCell colSpan={3} align="center" sx={{ fontWeight: 700, color: '#B23B37', bgcolor: '#FBEAE9', borderLeft: '2px solid #fff' }}>
                                        Deuda total
                                    </TableCell>
                                ) : <TableCell />}
                                <TableCell />
                            </TableRow>
                            <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                <TableCell><strong>Dpto.</strong></TableCell>
                                <TableCell><strong>Periodo</strong></TableCell>
                                <TableCell align="right" sx={estiloBase}>
                                    <strong>Deuda original</strong>
                                    <EtiquetaBase sobreSaldo={baseEsSaldo} />
                                </TableCell>
                                <TableCell align="center"><strong>Meses de atraso</strong></TableCell>
                                <TableCell align="center"><strong>Tasa</strong></TableCell>
                                <TableCell align="right"><strong>Interes</strong></TableCell>
                                <TableCell align="right"><strong>Deuda con intereses</strong></TableCell>
                                <TableCell align="right"><strong>Pagos y anticipos</strong></TableCell>
                                {hayCuotas && <TableCell align="right"><strong>Cuotas del plan</strong></TableCell>}
                                {hayMultas && <TableCell align="right"><strong>Sin multa</strong></TableCell>}
                                {hayMultas && <TableCell align="right"><strong>Multa</strong></TableCell>}
                                <TableCell align="right" sx={{ bgcolor: '#FBEAE9' }}><strong>{hayMultas ? 'Con multa' : 'Deuda total'}</strong></TableCell>
                                <TableCell align="center"><strong>Accion</strong></TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {filas.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={columnas} align="center" sx={{ color: '#2E9D78', fontWeight: 600, py: 3 }}>
                                        {esResidente
                                            ? '✓ No tienes deudas vencidas: estás al día. Aquí aparecerá una expensa si pasa su fecha de vencimiento sin pagarse.'
                                            : '✓ Sin deudas vencidas pendientes. Todas las moras fueron cubiertas.'}
                                    </TableCell>
                                </TableRow>
                            ) : filas.map((f) => (
                                <TableRow key={f.id}>
                                    <TableCell>{f.depto}</TableCell>
                                    <TableCell sx={{ whiteSpace: 'normal !important', minWidth: 130, maxWidth: hayMultas ? 160 : 200 }}>
                                        {f.periodo}
                                        {f.planId && planes[f.planId] && (
                                            <Box sx={{ mt: 0.5 }}>
                                                <Chip size="small" clickable onClick={() => verPlan(f.planId)}
                                                    label={`Plan de cuotas ${f.planId}`}
                                                    sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600, bgcolor: '#E4EEF5', color: '#1F5F8B' }} />
                                                <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', fontSize: '0.68rem' }}>
                                                    Al dia{f.interesCongelado ? ' · interes congelado' : ' · interes corre'}
                                                </Typography>
                                            </Box>
                                        )}
                                        {!f.planId && f.planTerminado && (
                                            <Box sx={{ mt: 0.5 }}>
                                                <Chip size="small" clickable onClick={() => verPlan(f.planTerminado.id)}
                                                    label={`${f.planTerminado.id} ${f.planTerminado.motivo === 'anulado' ? 'anulado' : 'incumplido'}`}
                                                    sx={{ height: 22, fontSize: '0.7rem', fontWeight: 600, bgcolor: '#FBEAE9', color: '#B23B37' }} />
                                                <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', fontSize: '0.68rem' }}>
                                                    {f.planTerminado.motivo === 'anulado' ? `Anulado el ${f.planTerminado.hasta}` : `Cuota sin pagar al ${f.planTerminado.hasta}`}
                                                    {' · los intereses volvieron a correr'}
                                                    {f.pagadoCuotas > 0 ? ' · cuotas por transferir' : ''}
                                                </Typography>
                                            </Box>
                                        )}
                                    </TableCell>
                                    <TableCell align="right" sx={{ ...estiloBase, fontWeight: 600 }}>
                                        {formatBs(f.deudaOriginal)}
                                    </TableCell>
                                    <TableCell align="center">{f.meses}</TableCell>
                                    <TableCell align="center">{valorMora(config)}</TableCell>
                                    <TableCell align="right" sx={{ color: '#D9534F', fontWeight: 600 }}>+ {formatBs(f.interes)}</TableCell>
                                    <TableCell align="right" sx={{ fontWeight: 700 }}>{formatBs(f.deudaConInteres)}</TableCell>
                                    <TableCell align="right" sx={{ color: f.pagosNormales > 0 ? '#2E9D78' : 'text.secondary', fontWeight: 600 }}>
                                        {f.pagosNormales > 0 ? `− ${formatBs(f.pagosNormales)}` : '—'}
                                    </TableCell>
                                    {hayCuotas && (
                                        <TableCell align="right" sx={{ color: f.pagadoCuotas > 0 ? '#2E9D78' : 'text.secondary', fontWeight: 600 }}>
                                            {f.pagadoCuotas > 0 ? `− ${formatBs(f.pagadoCuotas)}` : '—'}
                                        </TableCell>
                                    )}
                                    {hayMultas && <TableCell align="right" sx={{ fontWeight: 700 }}>{formatBs(f.deudaSinMulta)}</TableCell>}
                                    {hayMultas && (
                                        <TableCell align="right" sx={{ color: f.multaPendiente > 0 ? '#B23B37' : 'text.secondary', fontWeight: 600 }}>
                                            {f.multaPendiente > 0 ? `+ ${formatBs(f.multaPendiente)}` : '—'}
                                        </TableCell>
                                    )}
                                    <TableCell align="right" sx={{ color: '#D9534F', fontWeight: 700, bgcolor: '#FDF5F4' }}>{formatBs(f.pendiente)}</TableCell>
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
                    Deuda original + Interes = <strong>Deuda con intereses</strong> · Deuda con intereses − Pagos y anticipos{hayCuotas ? ' − Cuotas del plan' : ''} = <strong>{hayMultas ? 'Deuda sin multa' : 'Deuda total'}</strong>
                    {hayMultas && <> · Deuda sin multa + Multa = <strong>Deuda total</strong> (la multa no genera intereses)</>}
                </Typography>
            </Paper>

            {/* Total de la deuda vencida */}
            <Paper sx={{ p: 2.5, borderRadius: 2, mb: 2, bgcolor: '#FBEAE9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                <Box>
                    <Typography sx={{ fontWeight: 700, color: '#D9534F' }}>Total de deuda vencida</Typography>
                    {filas.length > 0 && (
                        <Typography variant="caption" color="text.secondary">
                            Deuda con intereses {formatBs(totalConInteres)} − pagado {formatBs(totalPagado)}
                            {totalMultas > 0 ? ` + multas ${formatBs(totalMultas)}` : ''}
                        </Typography>
                    )}
                </Box>
                <Typography variant="h3" sx={{ fontWeight: 700, color: '#D9534F' }}>{formatBs(totalVencido)}</Typography>
            </Paper>

            {/* Actualizar intereses (administracion) / Pagar (residente) */}
            <Box sx={{ display: 'flex', justifyContent: { xs: 'stretch', md: 'flex-end' } }}>
                {esResidente ? (
                    <Button variant="contained" startIcon={<PaidIcon />} onClick={() => navigate('/finanzas/mis-pagos')} sx={{ width: { xs: '100%', md: 'auto' } }}>
                        Pagar o solicitar plan de cuotas
                    </Button>
                ) : gestiona && (
                    <Button variant="contained" onClick={() => setOpenActualizar(true)} sx={{ width: { xs: '100%', md: 'auto' } }}>
                        Actualizar intereses
                    </Button>
                )}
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

                            {/* Desglose en el mismo orden que la tabla: deuda -> mora -> pagos -> deuda total */}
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
                                    Deuda original <EtiquetaBase enLinea sobreSaldo={moraSobreSaldo(config)} />
                                </Typography>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatBs(detalle.deudaOriginal)}</Typography>
                            </Box>

                            <Divider sx={{ my: 1.5 }} />
                            <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Mora</Typography>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">Meses de atraso</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>{detalle.meses}</Typography>
                            </Box>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">{etiquetaMora(config)}</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>{textoMora(config)}</Typography>
                            </Box>
                            {/* Mora de cada mes: base x tasa = interes -> acumulado (para verificar a mano) */}
                            {(detalle.tramosMora || []).length > 0 && (
                                <Box sx={{ border: '1px solid #E4EEF5', borderRadius: 1.5, overflow: 'hidden', my: 1 }}>
                                    <Table size="small" sx={{ '& td, & th': { px: 1, whiteSpace: 'nowrap' } }}>
                                        <TableHead>
                                            <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                                <TableCell><strong>Mes</strong></TableCell>
                                                <TableCell><strong>Fecha</strong></TableCell>
                                                <TableCell align="right"><strong>Base</strong></TableCell>
                                                <TableCell align="center"><strong>Tasa</strong></TableCell>
                                                <TableCell align="right"><strong>Interes</strong></TableCell>
                                                <TableCell align="right"><strong>Acumulado</strong></TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {detalle.tramosMora.map((t, i) => (
                                                <TableRow key={t.fecha.getTime()}>
                                                    <TableCell>{i + 1}</TableCell>
                                                    <TableCell>{`${String(t.fecha.getDate()).padStart(2, '0')}/${String(t.fecha.getMonth() + 1).padStart(2, '0')}/${t.fecha.getFullYear()}`}</TableCell>
                                                    <TableCell align="right">{formatBs(t.base)}</TableCell>
                                                    <TableCell align="center">{esMontoFijo(config) ? 'fijo' : valorMora(config)}</TableCell>
                                                    <TableCell align="right" sx={{ color: '#D9534F' }}>+ {formatBs(t.recargo)}</TableCell>
                                                    <TableCell align="right" sx={{ fontWeight: 700 }}>{formatBs(t.saldo)}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </Box>
                            )}
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                <Typography variant="body2" color="text.secondary">Interes acumulado</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 700, color: '#D9534F' }}>+ {formatBs(detalle.interes)}</Typography>
                            </Box>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5, borderTop: '1px dashed #CFDCEA', mt: 0.5, pt: 0.75 }}>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>Deuda con intereses</Typography>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatBs(detalle.deudaConInteres)}</Typography>
                            </Box>

                            <Divider sx={{ my: 1.5 }} />
                            <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Pagado</Typography>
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
                            {detalle.multa > 0 && (
                                <>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5, borderTop: '1px dashed #CFDCEA', mt: 0.5, pt: 0.75 }}>
                                        <Typography variant="body2" sx={{ fontWeight: 700 }}>Deuda sin multa</Typography>
                                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatBs(detalle.deudaSinMulta)}</Typography>
                                    </Box>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                        <Typography variant="body2" sx={{ color: '#B23B37' }}>
                                            Multa por incumplir el plan {detalle.planTerminado?.id ?? ''} (no genera intereses)
                                        </Typography>
                                        <Typography variant="body2" sx={{ fontWeight: 700, color: '#B23B37' }}>+ {formatBs(detalle.multaPendiente)}</Typography>
                                    </Box>
                                </>
                            )}
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', py: 0.5, borderTop: '1px dashed #CFDCEA', mt: 0.5, pt: 0.75 }}>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>Deuda total</Typography>
                                <Typography variant="h3" sx={{ fontWeight: 700, color: '#D9534F' }}>{formatBs(detalle.pendiente)}</Typography>
                            </Box>
                            {cuotaDe(detalle) && (
                                <DetallePlan p={cuotaDe(detalle)} onVer={() => { setDetalle(null); verPlan(detalle.planId); }} />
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
                {(esResidente || gestiona || filaSel?.planId) && <MenuItem onClick={irARegistrarPago}>
                    <PaidIcon fontSize="small" sx={{ mr: 1, color: '#2E9D78' }} />
                    {esResidente
                        ? (filaSel?.planId ? 'Ver mi plan de cuotas' : 'Pagar o solicitar plan de cuotas')
                        : (filaSel?.planId ? 'Ver plan de cuotas' : 'Registrar pago')}
                </MenuItem>}
            </Menu>

            <Snackbar open={!!exitoMsg} autoHideDuration={3000} onClose={() => setExitoMsg('')}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
                <Alert severity="success" onClose={() => setExitoMsg('')} sx={{ width: '100%' }}>{exitoMsg}</Alert>
            </Snackbar>
        </DashboardLayout>
    );
}