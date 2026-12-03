import { useState, useMemo } from 'react';
import { Box, Typography, Paper, Select, MenuItem, Chip, Button, LinearProgress } from '@mui/material';
import {
    ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, PieChart, Pie, Cell, ComposedChart, Line,
} from 'recharts';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '../../layouts/DashboardLayout';
import { resumenMes } from '../../constants/reportesMock';
import { periodosConMovimientos } from '../../constants/periodos';
import { libroDiario, enPeriodo } from '../../constants/movimientosMock';
import { deudasVencidas, morosos, round2 } from '../../constants/deudasMock';
import { numerosDepto } from '../../constants/edificioMock';
import { INCIDENTES, RESERVAS } from '../../constants/serviciosMock';
import { MANTENIMIENTOS, estadoMant, itemsConAlerta } from '../../constants/mantenimientoMock';
import { pagosPorConfirmar, solicitudesPendientes } from '../../constants/pagosResidenteMock';
import { formatBs } from '../../constants/finanzasMock';

const C = { ingreso: '#2E9D78', gasto: '#E5A33B', emitido: '#1F5F8B', cobrado: '#2E9D78', deuda: '#D9534F', linea: '#132B3E' };
const PALETA = ['#D9534F', '#E5A33B', '#5B8DEF', '#8E6DD1', '#A05A2C', '#C13584', '#2E9D78', '#5B6B7A'];
const corto = (p) => { const [m, a] = p.split(' '); return `${m.slice(0, 3)} ${String(a).slice(2)}`; };
const miles = (v) => (Math.abs(v) >= 1000 ? `${Math.round(v / 100) / 10}k` : v);

function Kpi({ etiqueta, valor, nota, color, progreso }) {
    return (
        <Paper sx={{ p: 2.5, borderRadius: 2, minWidth: 0 }}>
            <Typography variant="body2" color="text.secondary">{etiqueta}</Typography>
            <Typography variant="h2" sx={{ fontWeight: 700, color }}>{valor}</Typography>
            {progreso !== undefined && progreso !== null && (
                <LinearProgress variant="determinate" value={Math.min(100, progreso)} sx={{ my: 0.75, height: 6, borderRadius: 3, bgcolor: '#EEF1F4', '& .MuiLinearProgress-bar': { bgcolor: color } }} />
            )}
            <Typography variant="caption" color="text.secondary">{nota}</Typography>
        </Paper>
    );
}

function Tarjeta({ titulo, subtitulo, children, accion }) {
    return (
        <Paper sx={{ p: { xs: 2, md: 2.5 }, borderRadius: 2, minWidth: 0 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
                <Box>
                    <Typography variant="body1" sx={{ fontWeight: 700 }}>{titulo}</Typography>
                    {subtitulo && <Typography variant="caption" color="text.secondary">{subtitulo}</Typography>}
                </Box>
                {accion}
            </Box>
            {children}
        </Paper>
    );
}

// US4.4 Panel de indicadores y graficos. Todo se calcula en vivo con las mismas
// funciones que usan Finanzas y Reportes (resumenMes, libroDiario, deudasMock):
// los numeros coinciden con Balance mensual, Flujo de caja, Mora, etc.
export default function PanelIndicadores() {
    const navigate = useNavigate();
    const periodos = useMemo(() => periodosConMovimientos(), []);
    // Por defecto el ultimo mes que ya tiene expensas generadas (el mes en curso y el
    // recien cerrado pueden no tenerlas todavia)
    const [periodo, setPeriodo] = useState(() => periodos.find((p) => resumenMes(p).expensas.generadas) || periodos[0] || '');

    const serie = useMemo(() => [...periodos].reverse().map((p) => {
        const r = resumenMes(p);
        return {
            periodo: p, mes: corto(p),
            emitido: r.expensas.generadas ? r.expensas.emitido : null,
            cobrado: r.expensas.generadas ? r.expensas.cobrado : null,
            ingresos: r.caja.ingresos, gastos: r.caja.gastos, resultado: r.caja.resultado, saldo: r.caja.saldoFinal,
        };
    }), [periodos]);
    const actual = useMemo(() => resumenMes(periodo), [periodo]);

    const gastosCategoria = useMemo(() => {
        const mapa = {};
        libroDiario().filter((m) => m.tipo !== 'Ingreso' && enPeriodo(m.fecha, periodo))
            .forEach((m) => { mapa[m.categoria] = (mapa[m.categoria] || 0) + (m.monto || 0); });
        return Object.entries(mapa).map(([categoria, monto]) => ({ categoria, monto: round2(monto) })).sort((a, b) => b.monto - a.monto);
    }, [periodo]);
    const totalGastos = gastosCategoria.reduce((s, g) => s + g.monto, 0);

    // Morosidad a hoy (igual que Mora)
    const vencidas = deudasVencidas();
    const deudaPorDepto = Object.values(vencidas.reduce((m, d) => {
        m[d.depto] = m[d.depto] || { depto: `Depto ${d.depto}`, deuda: 0 };
        m[d.depto].deuda = round2(m[d.depto].deuda + d.pendiente);
        return m;
    }, {})).sort((a, b) => b.deuda - a.deuda);
    const totalVencido = round2(vencidas.reduce((s, d) => s + d.pendiente, 0));
    const nMorosos = morosos().length;
    const nDeptos = numerosDepto().length;

    // Operacion del edificio
    const incAbiertos = INCIDENTES.filter((i) => i.estado !== 'Resuelto').length;
    const incSinAsignar = INCIDENTES.filter((i) => i.estado === 'Reportado').length;
    const resPendientes = RESERVAS.filter((r) => r.estado === 'Pendiente').length;
    const mantVencidos = MANTENIMIENTOS.filter((m) => estadoMant(m) === 'Vencido').length;
    const mantProximos = MANTENIMIENTOS.filter((m) => estadoMant(m) === 'Próximo').length;
    const alertasInv = itemsConAlerta().length;
    const porConfirmar = pagosPorConfirmar().length + solicitudesPendientes().length;

    const pct = actual.expensas.generadas ? actual.expensas.porcentajeCobrado : null;
    const OPERACION = [
        { etiqueta: 'Pagos QR y solicitudes por revisar', valor: porConfirmar, ruta: '/finanzas/pagos', estado: { tab: 'porConfirmar' } },
        { etiqueta: 'Incidentes abiertos', valor: incAbiertos, nota: `${incSinAsignar} sin asignar`, ruta: '/incidentes' },
        { etiqueta: 'Reservas por aprobar', valor: resPendientes, ruta: '/reservas' },
        { etiqueta: 'Mantenimientos vencidos', valor: mantVencidos, nota: `${mantProximos} esta semana`, ruta: '/mantenimiento' },
        { etiqueta: 'Alertas de inventario', valor: alertasInv, nota: 'stock bajo o mal estado', ruta: '/mantenimiento' },
    ];

    return (
        <DashboardLayout>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 2, flexWrap: 'wrap', mb: 2 }}>
                <Box>
                    <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>Panel de indicadores</Typography>
                    <Typography variant="body2" color="text.secondary">
                        Cómo está el edificio: cobranza, morosidad, dinero y operación. Las cifras son las mismas de Finanzas y Reportes.
                    </Typography>
                </Box>
                <Box sx={{ minWidth: 200 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Periodo</Typography>
                    <Select fullWidth size="small" value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
                        {periodos.map((p, i) => <MenuItem key={p} value={p}>{p}{i === 0 ? ' (en curso)' : ''}</MenuItem>)}
                    </Select>
                </Box>
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: 2, mb: 2 }}>
                <Kpi etiqueta={`Cobranza de ${periodo}`} color={pct === null ? '#5B6B7A' : pct >= 80 ? '#2E9D78' : pct >= 50 ? '#E5A33B' : '#D9534F'}
                    valor={pct === null ? '—' : `${pct} %`} progreso={pct}
                    nota={actual.expensas.generadas
                        ? `${formatBs(actual.expensas.cobrado)} de ${formatBs(actual.expensas.emitido)} emitidos`
                        : periodo === periodos[0] ? 'El mes en curso se cobra cuando termine' : `Las expensas de ${periodo} todavía no se generaron`} />
                <Kpi etiqueta="Morosidad (hoy)" color={nMorosos ? '#D9534F' : '#2E9D78'}
                    valor={`${nMorosos} de ${nDeptos}`} progreso={nDeptos ? (nMorosos / nDeptos) * 100 : 0}
                    nota={`Deuda vencida: ${formatBs(totalVencido)}`} />
                <Kpi etiqueta={`Resultado de ${periodo}`} color={actual.caja.resultado >= 0 ? '#2E9D78' : '#D9534F'}
                    valor={formatBs(actual.caja.resultado)} nota={`Ingresos ${formatBs(actual.caja.ingresos)} · Gastos ${formatBs(actual.caja.gastos)}`} />
                <Kpi etiqueta="Saldo disponible al cierre" color="#1F5F8B" valor={formatBs(actual.caja.saldoFinal)} nota="Caja + bancos" />
            </Box>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2, mb: 2 }}>
                <Tarjeta titulo="Cobranza de expensas por mes" subtitulo="Emitido frente a lo cobrado de esas expensas"
                    accion={<Button size="small" endIcon={<ArrowForwardIcon />} onClick={() => navigate('/reportes/balance-mensual')}>Balance mensual</Button>}>
                    <Box sx={{ height: 260 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={serie.filter((s) => s.emitido !== null)} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                <XAxis dataKey="mes" />
                                <YAxis width={48} tickFormatter={miles} />
                                <Tooltip formatter={(v) => formatBs(v)} />
                                <Legend />
                                <Bar dataKey="emitido" name="Emitido" fill={C.emitido} radius={[4, 4, 0, 0]} />
                                <Bar dataKey="cobrado" name="Cobrado" fill={C.cobrado} radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </Box>
                </Tarjeta>

                <Tarjeta titulo="Ingresos, gastos y resultado" subtitulo="Dinero que entró y salió cada mes"
                    accion={<Button size="small" endIcon={<ArrowForwardIcon />} onClick={() => navigate('/reportes/flujo-caja')}>Flujo de caja</Button>}>
                    <Box sx={{ height: 260 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={serie} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                <XAxis dataKey="mes" />
                                <YAxis width={48} tickFormatter={miles} />
                                <Tooltip formatter={(v) => formatBs(v)} />
                                <Legend />
                                <Bar dataKey="ingresos" name="Ingresos" fill={C.ingreso} radius={[4, 4, 0, 0]} />
                                <Bar dataKey="gastos" name="Gastos" fill={C.gasto} radius={[4, 4, 0, 0]} />
                                <Line type="monotone" dataKey="resultado" name="Resultado" stroke={C.linea} strokeWidth={2} dot />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </Box>
                </Tarjeta>

                <Tarjeta titulo={`Gastos por categoría · ${periodo}`} subtitulo={`Total ${formatBs(totalGastos)}`}
                    accion={<Button size="small" endIcon={<ArrowForwardIcon />} onClick={() => navigate('/finanzas/ingresos-gastos')}>Ingresos y gastos</Button>}>
                    {gastosCategoria.length === 0 ? (
                        <Typography variant="body2" color="text.secondary">Sin gastos en este periodo.</Typography>
                    ) : (
                        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '180px 1fr' }, gap: 2, alignItems: 'center' }}>
                            <Box sx={{ height: 180 }}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie data={gastosCategoria} dataKey="monto" nameKey="categoria" innerRadius={45} outerRadius={80} paddingAngle={2}>
                                            {gastosCategoria.map((g, i) => <Cell key={g.categoria} fill={PALETA[i % PALETA.length]} />)}
                                        </Pie>
                                        <Tooltip formatter={(v) => formatBs(v)} />
                                    </PieChart>
                                </ResponsiveContainer>
                            </Box>
                            <Box>
                                {gastosCategoria.map((g, i) => (
                                    <Box key={g.categoria} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.4 }}>
                                        <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: PALETA[i % PALETA.length], flexShrink: 0 }} />
                                        <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>{g.categoria}</Typography>
                                        <Typography variant="body2" sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{formatBs(g.monto)}</Typography>
                                        <Typography variant="caption" color="text.secondary" sx={{ width: 44, textAlign: 'right' }}>
                                            {totalGastos ? Math.round((g.monto / totalGastos) * 1000) / 10 : 0} %
                                        </Typography>
                                    </Box>
                                ))}
                            </Box>
                        </Box>
                    )}
                </Tarjeta>

                <Tarjeta titulo="Deuda vencida por departamento (hoy)" subtitulo={`${nMorosos} departamento${nMorosos !== 1 ? 's' : ''} con mora · ${formatBs(totalVencido)}`}
                    accion={<Button size="small" endIcon={<ArrowForwardIcon />} onClick={() => navigate('/finanzas/mora')}>Mora</Button>}>
                    {deudaPorDepto.length === 0 ? (
                        <Chip label="Sin deudas vencidas" sx={{ bgcolor: '#E4F4EE', color: '#2E9D78', fontWeight: 600 }} />
                    ) : (
                        <Box sx={{ height: Math.max(160, deudaPorDepto.length * 42) }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={deudaPorDepto} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                                    <XAxis type="number" tickFormatter={miles} />
                                    <YAxis type="category" dataKey="depto" width={72} />
                                    <Tooltip formatter={(v) => formatBs(v)} />
                                    <Bar dataKey="deuda" name="Deuda vencida" fill={C.deuda} radius={[0, 4, 4, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </Box>
                    )}
                </Tarjeta>
            </Box>

            <Tarjeta titulo="Operación del edificio" subtitulo="Lo que está pendiente de atender hoy">
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(5, 1fr)' }, gap: 1.5 }}>
                    {OPERACION.map((o) => (
                        <Box key={o.etiqueta} role="button" tabIndex={0} onClick={() => navigate(o.ruta, o.estado ? { state: o.estado } : undefined)}
                            onKeyDown={(e) => { if (e.key === 'Enter') navigate(o.ruta, o.estado ? { state: o.estado } : undefined); }}
                            sx={{ p: 1.5, borderRadius: 2, border: '1px solid #E4E7EB', cursor: 'pointer', '&:hover': { borderColor: '#1F5F8B', bgcolor: '#F8FAFC' } }}>
                            <Typography variant="h2" sx={{ fontWeight: 700, color: o.valor ? '#D9534F' : '#2E9D78' }}>{o.valor}</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>{o.etiqueta}</Typography>
                            {o.nota && <Typography variant="caption" color="text.secondary">{o.nota}</Typography>}
                        </Box>
                    ))}
                </Box>
            </Tarjeta>
        </DashboardLayout>
    );
}
