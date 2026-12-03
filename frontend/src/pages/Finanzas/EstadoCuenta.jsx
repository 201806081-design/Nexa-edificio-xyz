import { useState, useMemo, useEffect } from 'react';
import {
    Box, Typography, Select, MenuItem, Paper, Button, Chip, Alert,
    Table, TableHead, TableBody, TableRow, TableCell, Snackbar,
    Dialog, DialogTitle, DialogContent, DialogActions, IconButton, Tooltip,
} from '@mui/material';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import DetalleDeuda from '../../components/DetalleDeuda';
import { pagoQrPendienteDe } from '../../constants/pagosResidenteMock';
import SearchIcon from '@mui/icons-material/Search';
import PictureAsPdfOutlinedIcon from '@mui/icons-material/PictureAsPdfOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import ApartmentIcon from '@mui/icons-material/Apartment';
import PeopleAltIcon from '@mui/icons-material/PeopleAlt';
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import PercentIcon from '@mui/icons-material/Percent';
import ScheduleIcon from '@mui/icons-material/Schedule';
import SavingsIcon from '@mui/icons-material/Savings';
import PaidIcon from '@mui/icons-material/Paid';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import GavelIcon from '@mui/icons-material/Gavel';
import DashboardLayout from '../../layouts/DashboardLayout';
import { formatBs } from '../../constants/finanzasMock';
import { EXPENSAS_MOCK, DEPARTAMENTOS_ACTIVOS } from '../../constants/expensasMock';
import { periodosConMovimientos, periodoEnCurso } from '../../constants/periodos';
import { PAGOS_MOCK, HISTORIAL_ANTICIPOS, totalPago } from '../../constants/pagosMock';
import { textoMora } from '../../constants/moraMock';
import { historialDepto, round2, fechaDeTexto } from '../../constants/deudasMock';
import { PLANES_CUOTAS, estadoDe, resumenPlan, fechaTexto } from '../../constants/planesCuotasMock';
import { responsableDe } from '../../constants/edificioMock';
import { deptoDeUsuario } from '../../constants/usuariosMock';
import { ROLES } from '../../constants/permisos';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { datosHistorialDepto, reporteHistorialDepto } from '../../constants/reportesMock';
import { exportarPDF, exportarExcel } from '../../utils/exportarReporte';

const MES_IDX = {
    enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
    julio: 7, agosto: 8, septiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};
// Fecha "DD/MM/YYYY" -> boolean si cae dentro del periodo "Mes Anio".
const fechaEnPeriodo = (fecha, periodoSel) => {
    if (!fecha || !periodoSel || periodoSel === 'Todos los periodos') return true;
    const partes = fecha.split('/').map(Number);
    if (partes.length < 2) return true;
    const [, m, y] = partes.length === 3 ? partes : [partes[0], partes[1], null];
    const [mesSel, anioSel] = periodoSel.toLowerCase().split(' ');
    const mesIdx = MES_IDX[mesSel] || 0;
    if (m !== mesIdx) return false;
    if (y != null && anioSel) return y === Number(anioSel);
    return true;
};

// Lista de periodos para el selector: Todos + meses cerrados + mes en curso.
// Igual que Conciliacion: el mes actual aparece aunque no haya terminado (para
// ver anticipos y pagos del dia).
const periodosParaCuenta = () => ['Todos los periodos', ...periodosConMovimientos()];

const estadoChipSx = (estado) => {
    if (estado === 'Pagado') return { bgcolor: '#E4F4EE', color: '#2E9D78' };
    if (estado === 'Vencido') return { bgcolor: '#FBEAE9', color: '#D9534F' };
    return { bgcolor: '#FDF0D5', color: '#B6802A' };
};

// Lista de TODOS los deptos del edificio (incluye los recien registrados en Unidades,
// aunque todavia no tengan expensas). El responsable se lee del edificio.
function buildDeptosDelSistema() {
    return DEPARTAMENTOS_ACTIVOS.map((d) => ({
        id: d.id,
        etiqueta: `Depto. ${d.id}${d.tipo ? ` — Tipo ${d.tipo}` : ''}`,
        tipo: d.tipo || '',
        responsable: responsableDe(d.id, { conTipo: true }),
    })).sort((x, y) => x.id.localeCompare(y.id));
}

// Historial del depto: sale del calculo unico de deudas (deudasMock),
// el mismo que usan Mora, Dashboard y Registrar pago.
function computeHistorial(deptoId) {
    return historialDepto(deptoId).map((h) => ({
        periodo: h.periodo,
        expensaId: h.expensaId,
        base: h.base,
        agua: h.agua,
        extras: h.extras,
        mora: h.interes,
        pagado: h.pagado,
        total: round2(h.deudaOriginal + h.interes),
        // Con el agua pendiente la expensa aun no es deuda
        saldo: h.aguaPendiente ? 0 : h.pendiente,
        estado: h.estado,
    }));
}

// Lista de movimientos financieros del depto (pagos + anticipos) ordenados por fecha desc.
// Se filtran por el periodo seleccionado (si no es "Todos los periodos").
function computeMovimientos(deptoId, periodoFiltro) {
    const pagos = PAGOS_MOCK
        .filter((p) => p.depto === deptoId)
        .map((p) => ({
            tipo: 'Pago',
            // Que se pago: una expensa, una cuota de un plan o con el saldo a favor de un anticipo
            concepto: p.planId ? 'Cuota de plan' : (p.medio === 'Crédito a favor' ? 'Pago con saldo a favor' : 'Pago de expensa'),
            esCuota: !!p.planId,
            id: p.id,
            fecha: p.fecha,
            periodoAsociado: p.periodoAplicado,
            medio: p.medio,
            referencia: p.referencia,
            monto: totalPago(p),
            estado: p.estado,
        }));
    const anticipos = HISTORIAL_ANTICIPOS
        .filter((a) => a.depto === deptoId)
        .map((a) => ({
            tipo: 'Anticipo',
            concepto: 'Anticipo',
            id: a.id,
            fecha: a.fecha,
            periodoAsociado: null,
            medio: a.medio,
            referencia: a.referencia,
            monto: a.recibido,
            aplicado: a.aplicado,
            credito: a.credito,
            estado: a.estado,
        }));
    // Un pago se muestra en el periodo de la expensa que cubre (ej. el pago del 05/11
    // de la expensa de octubre aparece en "Octubre 2026") y tambien en el mes en que se hizo.
    // Un anticipo se muestra en el mes en que se recibio.
    // Plan de cuotas incumplido: movimientos internos (no entra dinero nuevo)
    //   - las cuotas pagadas pasan a Pagos y anticipos como pagos de la deuda
    //   - la multa por incumplimiento (si el plan la tenia) se suma a la deuda
    const internos = [];
    PLANES_CUOTAS.filter((p) => p.depto === deptoId && ['Cancelado', 'Anulado'].includes(estadoDe(p))).forEach((p) => {
        const r = resumenPlan(p);
        // Transferencia de cuotas a Pagos y anticipos: la registra el administrador (quien, cuando, por que)
        if (p.traspaso) {
            internos.push({
                tipo: 'Plan', concepto: 'Traspaso de cuotas', id: p.id, fecha: p.traspaso.fecha,
                periodoAsociado: `${p.traspaso.motivo} · por ${p.traspaso.por}`, medio: 'Interno',
                monto: p.traspaso.monto, estado: 'Traspaso',
            });
        }
        if (r.estado !== 'Cancelado') return;
        const vence = fechaDeTexto(r.limite);
        const fecha = vence ? fechaTexto(new Date(vence.getFullYear(), vence.getMonth(), vence.getDate() + 1)) : r.limite;
        if (p.multa > 0) {
            internos.push({
                tipo: 'Plan', concepto: 'Multa por incumplir', esMulta: true, id: p.id, fecha,
                periodoAsociado: `Cuota ${r.incumplida?.numero} sin pagar al ${r.limite}`, medio: '—',
                monto: p.multa, estado: 'Cargo',
            });
        }
    });
    const todos = [...pagos, ...anticipos, ...internos]
        .filter((m) => periodoFiltro === 'Todos los periodos'
            || fechaEnPeriodo(m.fecha, periodoFiltro)
            || (m.tipo === 'Pago' && (m.periodoAsociado || '').includes(periodoFiltro)))
        .sort((a, b) => {
            // Orden descendente por fecha (DD/MM/YYYY)
            const fa = (a.fecha || '').split('/').reverse().join('');
            const fb = (b.fecha || '').split('/').reverse().join('');
            return fb.localeCompare(fa);
        });
    return todos;
}

function computeEstadoCuenta(deptoId, deptos, periodoFiltro) {
    const depto = deptos.find((d) => d.id === deptoId);
    if (!depto) return null;

    let historial = computeHistorial(deptoId);
    if (periodoFiltro && periodoFiltro !== 'Todos los periodos') {
        historial = historial.filter((h) => h.periodo === periodoFiltro);
    }

    const movimientos = computeMovimientos(deptoId, periodoFiltro);

    const totalGenerado = historial.reduce((s, h) => s + h.base + h.agua + (h.extras || 0), 0);
    const totalPagado = historial.reduce((s, h) => s + h.pagado, 0);
    const interesAcumulado = historial.reduce((s, h) => s + h.mora, 0);
    const saldoPendiente = historial.reduce((s, h) => s + h.saldo, 0);

    // Credito a favor: suma de credito de los anticipos del depto
    const credito = HISTORIAL_ANTICIPOS
        .filter((a) => a.depto === deptoId)
        .reduce((s, a) => s + (a.credito || 0), 0);

    const vencidos = historial.filter((h) => h.mora > 0);
    const detalleMora = vencidos.length === 0
        ? 'Sin mora: el departamento no tiene periodos vencidos.'
        : vencidos
            .map((h) => `${h.periodo}: Bs ${(h.base + h.agua).toFixed(0)} vencido con mora de ${textoMora()} = Bs ${h.mora.toFixed(2)} de mora acumulada.`)
            .join(' ');

    // Si el periodo seleccionado es el mes en curso y aun no hay expensa generada,
    // avisamos para que el admin entienda por que los numeros estan en 0.
    const periodoActual = periodoEnCurso();
    const sinExpensaDelMes = periodoFiltro === periodoActual
        && !EXPENSAS_MOCK.some((e) => e.departamento === `Depto. ${deptoId}` && e.periodo === periodoActual);

    return {
        departamento: `Depto. ${deptoId}`,
        responsable: depto.responsable || 'Sin responsable registrado',
        tipo: depto.tipo,
        periodoConsultado: periodoFiltro || 'Todo el historial',
        resumen: { totalGenerado, totalPagado, interesAcumulado, saldoPendiente, credito },
        historial,
        movimientos,
        detalleMora,
        sinExpensaDelMes,
    };
}

// Colores por concepto (paleta del sistema): expensa verde, cuota morado, anticipo azul, saldo a favor ambar
const COLORES_CONCEPTO = {
    'Pago de expensa': { bgcolor: '#E4F4EE', color: '#2E9D78' },
    'Cuota de plan': { bgcolor: '#EFEAF8', color: '#8E6DD1' },
    'Pago con saldo a favor': { bgcolor: '#FDF0D5', color: '#B6802A' },
    Anticipo: { bgcolor: '#E4EEF5', color: '#1F5F8B' },
    'Traspaso de cuotas': { bgcolor: '#EEF1F4', color: '#5B6B7A' },
    'Multa por incumplir': { bgcolor: '#FBEAE9', color: '#B23B37' },
};
const movimientoChipSx = (concepto) => ({ ...(COLORES_CONCEPTO[concepto] || COLORES_CONCEPTO.Anticipo), fontWeight: 700, '& .MuiChip-icon': { color: 'inherit' } });

const movimientoIcon = (m) => {
    if (m.tipo === 'Anticipo') return <AccountBalanceWalletIcon fontSize="small" />;
    if (m.tipo === 'Plan') return m.esMulta ? <GavelIcon fontSize="small" /> : <SwapHorizIcon fontSize="small" />;
    if (m.esCuota) return <EventRepeatIcon fontSize="small" />;
    return <PaidIcon fontSize="small" />;
};

// Label de estado segun el tipo de movimiento.
// Pagos: 'Completo' / 'Parcial' (lo que ya usa el sistema).
// Anticipos: 'Disponible' / 'Con saldo a favor' / 'Aplicado' (sin la palabra "Parcial"
// que confunde con pagos parciales — un anticipo nunca es un "pago parcial" porque es
// un adelanto, no una cuota insuficiente).
const labelEstadoMovimiento = (m) => {
    if (m.tipo === 'Plan') return m.estado;
    // Cuota de un plan: el pago de la cuota esta completo; "Completo" en el ultimo = plan terminado
    if (m.esCuota) return m.estado === 'Completo' ? 'Plan completado' : 'Cuota pagada';
    if (m.tipo === 'Pago') return m.estado;
    if (m.estado === 'Parcial') return 'Con saldo a favor';
    return m.estado;
};
const chipEstadoMovimientoSx = (m) => {
    if (m.tipo === 'Plan') return m.esMulta ? { bgcolor: '#FBEAE9', color: '#B23B37' } : { bgcolor: '#EEF1F4', color: '#5B6B7A' };
    if (m.esCuota) return { bgcolor: '#E4F4EE', color: '#2E9D78' };
    if (m.tipo === 'Pago') {
        return m.estado === 'Completo'
            ? { bgcolor: '#E4F4EE', color: '#2E9D78' }
            : { bgcolor: '#FDF0D5', color: '#B6802A' };
    }
    // Anticipo
    if (m.estado === 'Disponible') return { bgcolor: '#E4F4EE', color: '#2E9D78' };
    if (m.estado === 'Aplicado') return { bgcolor: '#E4EEF5', color: '#1F5F8B' };
    return { bgcolor: '#FDF0D5', color: '#B6802A' }; // Con saldo a favor
};

export default function EstadoCuenta() {
    // El Residente solo ve el estado de cuenta de su departamento
    const { user } = useAuth();
    const esResidente = user?.rol === ROLES.RESIDENTE;
    const miDepto = esResidente ? deptoDeUsuario(user) : null;

    // Periodos dinamicos (igual que Conciliacion): meses cerrados + mes en curso + "Todos"
    const [tick, setTick] = useState(0);
    const periodosOptions = useMemo(() => periodosParaCuenta(), [tick]);
    // Desde la Lista de morosos llega con el departamento ya elegido
    const location = useLocation();
    const navigate = useNavigate();
    const [seleccion, setSeleccion] = useState(() => miDepto ?? location.state?.depto ?? '');
    const [periodo, setPeriodo] = useState('Todos los periodos');
    const [aviso, setAviso] = useState(null);
    // Detalle de la deuda de un periodo: composicion (Expensas) + mora mes a mes (Mora)
    const [detalle, setDetalle] = useState(null); // { expensaId, periodo, saldo }

    // Descarga el estado de cuenta completo del departamento: es el mismo
    // documento que el reporte "Historial por departamento".
    const descargar = (formato) => {
        try {
            const reporte = reporteHistorialDepto(datosHistorialDepto(seleccion), {
                titulo: `Estado de cuenta — Depto. ${seleccion}`, archivo: 'estado-de-cuenta',
            });
            const nombre = (formato === 'pdf' ? exportarPDF : exportarExcel)(reporte);
            setAviso({ sev: 'success', msg: `Archivo descargado: ${nombre}` });
        } catch {
            setAviso({ sev: 'error', msg: 'No se pudo generar el archivo. Intenta de nuevo.' });
        }
    };

    useEffect(() => {
        const id = setInterval(() => setTick((t) => t + 1), 5000);
        return () => clearInterval(id);
    }, []);
    useEffect(() => {
        if (!periodosOptions.includes(periodo)) {
            setPeriodo('Todos los periodos');
        }
    }, [periodosOptions, periodo]);

    const deptosDisponibles = useMemo(
        () => buildDeptosDelSistema().filter((d) => !esResidente || d.id === miDepto),
        [esResidente, miDepto],
    );

    const consultado = useMemo(() => {
        if (!seleccion) return null;
        return computeEstadoCuenta(seleccion, deptosDisponibles, periodo);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [seleccion, periodo, deptosDisponibles, tick]);

    const consultar = () => {
        if (seleccion) setTick((t) => t + 1);
    };

    const RESUMEN = consultado ? [
        { label: 'Expensas generadas', valor: consultado.resumen.totalGenerado, icon: <DescriptionOutlinedIcon />, color: 'primary.main', bg: '#E4EEF5' },
        { label: 'Pagos realizados', valor: consultado.resumen.totalPagado, icon: <CheckCircleIcon />, color: '#2E9D78', bg: '#E4F4EE' },
        { label: 'Interes acumulado', valor: consultado.resumen.interesAcumulado, icon: <PercentIcon />, color: '#D9534F', bg: '#FBEAE9' },
        { label: 'Saldo pendiente', valor: consultado.resumen.saldoPendiente, icon: <ScheduleIcon />, color: '#B6802A', bg: '#FDF0D5' },
    ] : [];

    return (
        <DashboardLayout>
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>
                {esResidente ? 'Mi estado de cuenta' : 'Estado de cuenta por departamento'}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {esResidente
                    ? 'Consulta tus expensas, pagos, anticipos y deudas pendientes.'
                    : 'Consulta las expensas, pagos, anticipos y saldos de una unidad, y descarga su historial en PDF o Excel.'}
            </Typography>

            <Paper sx={{ p: 3, borderRadius: 2, mb: 3 }}>
                <Box sx={{ display: 'flex', gap: 2, flexDirection: { xs: 'column', md: 'row' }, alignItems: { md: 'flex-end' } }}>
                    {!esResidente && (
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Departamento</Typography>
                            <Select fullWidth displayEmpty value={seleccion} onChange={(e) => setSeleccion(e.target.value)}>
                                <MenuItem value=""><em>Seleccionar departamento</em></MenuItem>
                                {deptosDisponibles.map((d) => <MenuItem key={d.id} value={d.id}>{d.etiqueta}</MenuItem>)}
                            </Select>
                        </Box>
                    )}
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Periodo</Typography>
                        <Select fullWidth value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
                            {periodosOptions.map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
                        </Select>
                    </Box>
                    <Button variant="contained" startIcon={<SearchIcon />} onClick={consultar}
                        disabled={!seleccion}
                        sx={{ width: { xs: '100%', md: 'auto' }, height: { md: 56 } }}>
                        Consultar estado
                    </Button>
                </Box>
            </Paper>

            {!consultado && (
                <Paper sx={{ p: 8, borderRadius: 2, textAlign: 'center', color: 'text.secondary' }}>
                    <ApartmentIcon sx={{ fontSize: 72, color: '#9aa8b6', mb: 1 }} />
                    {esResidente ? (
                        <>
                            <Typography variant="h6" sx={{ fontWeight: 600 }}>No tienes un departamento asignado</Typography>
                            <Typography variant="body2">Comunicate con la administracion del edificio.</Typography>
                        </>
                    ) : (
                        <>
                            <Typography variant="h6" sx={{ fontWeight: 600 }}>Seleccione un departamento</Typography>
                            <Typography variant="body2">Elige una unidad para consultar su informacion financiera</Typography>
                        </>
                    )}
                </Paper>
            )}

            {consultado && (
                <Box>
                    {/* Encabezado del depto (datos personales del copropietario se agregaran
                        cuando se implemente el modulo Copropietarios ampliado) */}
                    <Paper sx={{ p: 2.5, borderRadius: 2, mb: 2, display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                        <Box sx={{ flexShrink: 0, width: 48, height: 48, borderRadius: '50%', bgcolor: '#FDF0D5', color: '#B6802A', display: 'grid', placeItems: 'center' }}>
                            <PeopleAltIcon />
                        </Box>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography sx={{ fontWeight: 700 }}>
                                {consultado.departamento}
                                {consultado.tipo && (
                                    <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 1 }}>
                                        Tipo {consultado.tipo}
                                    </Typography>
                                )}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">Responsable: {consultado.responsable}</Typography>
                            <Typography variant="body2" color="text.secondary">Periodo consultado: {consultado.periodoConsultado}</Typography>
                        </Box>
                        {consultado.resumen.credito > 0 && (
                            <Chip
                                icon={<SavingsIcon />}
                                label={`Credito a favor: ${formatBs(consultado.resumen.credito)}`}
                                sx={{ bgcolor: '#E4F4EE', color: '#2E9D78', fontWeight: 700, px: 1 }}
                            />
                        )}
                    </Paper>

                    {/* Pago con QR enviado por el residente que la administracion aun no confirmo:
                        todavia no cuenta como pagado (no se vio el deposito en el banco) */}
                    {pagoQrPendienteDe(seleccion) && (() => {
                        const qr = pagoQrPendienteDe(seleccion);
                        return (
                            <Alert severity="info" sx={{ mb: 2 }}
                                action={!esResidente && <Button color="inherit" size="small" onClick={() => navigate('/finanzas/pagos', { state: { tab: 'porConfirmar' } })}>Revisar</Button>}>
                                Pago con QR <strong>{qr.id}</strong> de <strong>{formatBs(qr.monto)}</strong> ({qr.fecha}) <strong>por confirmar</strong>.
                                {esResidente
                                    ? ' Se verá en "Pagado" cuando la administración confirme el depósito en el banco.'
                                    : ' Confírmalo en Pagos › Por confirmar cuando veas el depósito: recién ahí se descuenta de la deuda.'}
                            </Alert>
                        );
                    })()}

                    {/* Aviso: si el periodo seleccionado es el mes en curso y aun no hay expensa */}
                    {consultado.sinExpensaDelMes && (
                        <Alert severity="info" sx={{ mb: 2 }}>
                            La expensa de <strong>{consultado.periodoConsultado}</strong> aun no se genero. Los montos de base,
                            agua y mora apareceran cuando el admin la genere desde "Expensas".
                        </Alert>
                    )}

                    {/* Tarjetas de resumen */}
                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' }, gap: 2, mb: 3 }}>
                        {RESUMEN.map((r) => (
                            <Paper key={r.label} sx={{ p: 2.5, borderRadius: 2, bgcolor: r.bg, display: 'flex', alignItems: 'center', gap: 2 }}>
                                <Box sx={{ flexShrink: 0, width: 48, height: 48, color: r.color, display: 'grid', placeItems: 'center' }}>
                                    {r.icon}
                                </Box>
                                <Box sx={{ minWidth: 0 }}>
                                    <Typography variant="body2" color="text.secondary">{r.label}</Typography>
                                    <Typography variant="h3" sx={{ fontWeight: 700, color: r.color }}>{formatBs(r.valor)}</Typography>
                                </Box>
                            </Paper>
                        ))}
                    </Box>

                    {/* Historial por periodo (base + agua + mora) — arriba */}
                    <Paper sx={{ p: 3, borderRadius: 2, mb: 2 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>Historial por periodo</Typography>
                            <Typography variant="body2" color="text.secondary">
                                {consultado.historial.length} {consultado.historial.length === 1 ? 'periodo' : 'periodos'}
                            </Typography>
                        </Box>
                        <Box sx={{ overflowX: 'auto' }}>
                            <Table size="small" sx={{ minWidth: 720 }}>
                                <TableHead>
                                    <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                        <TableCell><strong>Periodo</strong></TableCell>
                                        <TableCell><strong>Base</strong></TableCell>
                                        <TableCell><strong>Agua</strong></TableCell>
                                        <TableCell><strong>Mora</strong></TableCell>
                                        <TableCell><strong>Total</strong></TableCell>
                                        <TableCell><strong>Pagado</strong></TableCell>
                                        <TableCell><strong>Saldo</strong></TableCell>
                                        <TableCell><strong>Estado</strong></TableCell>
                                        <TableCell align="center"><strong>Detalle</strong></TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {consultado.historial.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={9} align="center" sx={{ color: 'text.secondary', py: 3 }}>
                                                Sin movimientos para {consultado.departamento} en {consultado.periodoConsultado}.
                                            </TableCell>
                                        </TableRow>
                                    ) : consultado.historial.map((h) => (
                                        <TableRow key={h.periodo}>
                                            <TableCell>{h.periodo}</TableCell>
                                            <TableCell>{formatBs(h.base)}</TableCell>
                                            <TableCell>{formatBs(h.agua)}</TableCell>
                                            <TableCell sx={{ color: h.mora > 0 ? '#D9534F' : 'text.primary', fontWeight: h.mora > 0 ? 600 : 400 }}>
                                                {formatBs(h.mora)}
                                            </TableCell>
                                            <TableCell sx={{ fontWeight: 700 }}>{formatBs(h.total)}</TableCell>
                                            <TableCell sx={{ color: h.pagado > 0 ? '#2E9D78' : 'text.primary' }}>{formatBs(h.pagado)}</TableCell>
                                            <TableCell sx={{ fontWeight: 600, color: h.saldo > 0 ? '#D9534F' : '#2E9D78' }}>{formatBs(h.saldo)}</TableCell>
                                            <TableCell><Chip label={h.estado} size="small" sx={estadoChipSx(h.estado)} /></TableCell>
                                            <TableCell align="center">
                                                <Tooltip title="Ver detalle de la deuda">
                                                    <IconButton size="small" onClick={() => setDetalle(h)} aria-label={`Ver detalle de ${h.periodo}`}>
                                                        <VisibilityOutlinedIcon fontSize="small" />
                                                    </IconButton>
                                                </Tooltip>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </Box>
                    </Paper>

                    {/* Movimientos del depto (pagos + anticipos) — abajo */}
                    <Paper sx={{ p: 3, borderRadius: 2, mb: 2 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1, flexWrap: 'wrap', gap: 1 }}>
                            <Box>
                                <Typography variant="body2" sx={{ fontWeight: 600 }}>Movimientos del depto</Typography>
                                <Typography variant="caption" color="text.secondary">
                                    Pagos de expensas + anticipos recibidos. Los anticipos quedan como credito a favor hasta aplicarse.
                                </Typography>
                            </Box>
                            <Typography variant="body2" color="text.secondary">
                                {consultado.movimientos.length} {consultado.movimientos.length === 1 ? 'movimiento' : 'movimientos'}
                            </Typography>
                        </Box>
                        <Box sx={{ overflowX: 'auto' }}>
                            <Table size="small" sx={{ minWidth: 820 }}>
                                <TableHead>
                                    <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                        <TableCell><strong>Fecha</strong></TableCell>
                                        <TableCell><strong>Tipo</strong></TableCell>
                                        <TableCell><strong>N.º</strong></TableCell>
                                        <TableCell><strong>Medio</strong></TableCell>
                                        <TableCell><strong>Periodo</strong></TableCell>
                                        <TableCell align="right"><strong>Monto</strong></TableCell>
                                        <TableCell align="right"><strong>Saldo a favor</strong></TableCell>
                                        <TableCell><strong>Estado</strong></TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {consultado.movimientos.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={8} align="center" sx={{ color: 'text.secondary', py: 3 }}>
                                                Sin pagos ni anticipos para {consultado.departamento} en {consultado.periodoConsultado}.
                                            </TableCell>
                                        </TableRow>
                                    ) : consultado.movimientos.map((m) => (
                                        <TableRow key={`${m.tipo}-${m.concepto}-${m.id}`}>
                                            <TableCell>{m.fecha}</TableCell>
                                            <TableCell>
                                                <Chip size="small" icon={movimientoIcon(m)} label={m.concepto}
                                                    sx={movimientoChipSx(m.concepto)} />
                                            </TableCell>
                                            <TableCell sx={{ color: 'primary.main', fontWeight: 600 }}>{m.id}</TableCell>
                                            <TableCell>{m.medio}</TableCell>
                                            <TableCell>{m.periodoAsociado || '—'}</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 700, color: m.esMulta ? '#B23B37' : m.tipo === 'Plan' ? '#5B6B7A' : m.tipo === 'Pago' ? '#2E9D78' : '#1F5F8B' }}>
                                                {m.esMulta ? '+ ' : ''}{formatBs(m.monto)}
                                            </TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 600, color: (m.credito || 0) > 0 ? '#2E9D78' : 'text.secondary' }}>
                                                {m.tipo === 'Anticipo' ? formatBs(m.credito || 0) : '—'}
                                            </TableCell>
                                            <TableCell><Chip label={labelEstadoMovimiento(m)} size="small" sx={chipEstadoMovimientoSx(m)} /></TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </Box>
                    </Paper>

                    {/* Detalle de mora */}
                    <Alert severity={consultado.resumen.interesAcumulado > 0 ? 'warning' : 'success'} icon={false}
                        sx={{
                            bgcolor: consultado.resumen.interesAcumulado > 0 ? '#FDF0D5' : '#E4F4EE',
                            color: consultado.resumen.interesAcumulado > 0 ? '#8A5A00' : '#2E7D5B',
                            mb: 2,
                        }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Detalle de mora</Typography>
                        <Typography variant="body2">{consultado.detalleMora}</Typography>
                    </Alert>

                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: { xs: 'stretch', md: 'flex-end' } }}>
                        <Button variant="outlined" startIcon={<PictureAsPdfOutlinedIcon />} onClick={() => descargar('pdf')}
                            sx={{ flex: { xs: 1, md: 'none' }, color: '#1a2733', borderColor: '#cdd8e3' }}>
                            Descargar PDF
                        </Button>
                        <Button variant="contained" startIcon={<FileDownloadOutlinedIcon />} onClick={() => descargar('excel')}
                            sx={{ flex: { xs: 1, md: 'none' } }}>
                            Descargar Excel
                        </Button>
                    </Box>
                </Box>
            )}

            <Snackbar open={!!aviso} autoHideDuration={3000} onClose={() => setAviso(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
                {aviso ? (
                    <Alert severity={aviso.sev} onClose={() => setAviso(null)} sx={{ width: '100%' }}>{aviso.msg}</Alert>
                ) : <span />}
            </Snackbar>
            <Dialog open={!!detalle} onClose={() => setDetalle(null)} fullWidth maxWidth="sm">
                <DialogTitle>Detalle · {detalle?.periodo}</DialogTitle>
                <DialogContent>{detalle && <DetalleDeuda expensaId={detalle.expensaId} />}</DialogContent>
                <DialogActions>
                    {detalle?.saldo > 0 && (esResidente
                        ? <Button variant="contained" onClick={() => navigate('/finanzas/mis-pagos')}>Pagar con QR</Button>
                        : detalle.estado === 'Vencido' && <Button variant="outlined" onClick={() => navigate('/finanzas/mora', { state: { verExpensa: detalle.expensaId } })}>Ver en Mora</Button>)}
                    <Button onClick={() => setDetalle(null)}>Cerrar</Button>
                </DialogActions>
            </Dialog>
        </DashboardLayout>
    );
}