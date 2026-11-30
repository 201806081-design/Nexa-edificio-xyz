import { useMemo, useState } from 'react';
import {
    Box, Typography, Paper, Button, Select, MenuItem, TextField, Alert, Chip,
    ToggleButton, ToggleButtonGroup, Table, TableHead, TableBody, TableRow, TableCell, Divider,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import { useLocation, useNavigate } from 'react-router-dom';
import DashboardLayout from '../../layouts/DashboardLayout';
import { DEPARTAMENTOS_ACTIVOS } from '../../constants/expensasMock';
import { formatBs } from '../../constants/finanzasMock';
import {
    FRECUENCIAS, MODOS_INTERES, TEXTO_MODO_INTERES, AYUDA_MODO_INTERES, LIMITES_CUOTAS,
    deudasParaPlan, planActivoDe, primeraCuotaSugerida, calendarioCuotas, validarPlan, crearPlan,
} from '../../constants/planesCuotasMock';

const aIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const deIso = (iso) => {
    const [y, m, d] = String(iso || '').split('-').map(Number);
    return y && m && d ? new Date(y, m - 1, d) : null;
};

const toggleSx = {
    flexWrap: 'wrap',
    '& .MuiToggleButton-root': { textTransform: 'none', px: 3 },
    '& .MuiToggleButton-root.Mui-selected': { bgcolor: '#1F5F8B', color: '#fff', '&:hover': { bgcolor: '#1C4E70' } },
};

export default function CrearPlanCuotas() {
    const navigate = useNavigate();
    const volver = () => navigate('/finanzas/pagos', { state: { tab: 'cuotas' } });

    // Deptos con deudas cobrables y sin otro plan activo
    const deptos = useMemo(() => DEPARTAMENTOS_ACTIVOS
        .map((d) => {
            const deudas = deudasParaPlan(d.id);
            return { ...d, deudas, total: deudas.reduce((s, x) => s + x.pendiente, 0), conPlan: !!planActivoDe(d.id) };
        })
        .filter((d) => d.total > 0 && !d.conPlan), []);

    // Puede venir con el depto elegido (ej. desde Registrar anticipo cuando el depto debe)
    const location = useLocation();
    const [deptoId, setDeptoId] = useState(() => {
        const pre = location.state?.deptoPrecargado;
        return pre && deptos.some((d) => d.id === pre) ? pre : '';
    });
    const [modoInteres, setModoInteres] = useState(MODOS_INTERES.CONGELADO);
    const [frecuencia, setFrecuencia] = useState(FRECUENCIAS.MENSUAL);
    const [nCuotas, setNCuotas] = useState('3');
    const [primeraIso, setPrimeraIso] = useState(() => aIso(primeraCuotaSugerida(FRECUENCIAS.MENSUAL)));
    const [observacion, setObservacion] = useState('');
    const [error, setError] = useState('');

    const depto = deptos.find((d) => d.id === deptoId) ?? null;
    const total = depto ? Math.round(depto.total * 100) / 100 : 0;
    const primera = deIso(primeraIso);
    const n = Number(nCuotas);
    const errorForm = validarPlan({ depto: deptoId, nCuotas, primera, total });

    const calendario = useMemo(() => (
        depto && !errorForm ? calendarioCuotas({ total, nCuotas: n, primera, frecuencia }) : []
    ), [depto, errorForm, total, n, primera, frecuencia]);

    const cambiarFrecuencia = (f) => {
        setFrecuencia(f);
        setPrimeraIso(aIso(primeraCuotaSugerida(f)));
    };

    const confirmar = () => {
        if (errorForm) { setError(errorForm); return; }
        try {
            const plan = crearPlan({ depto: deptoId, frecuencia, nCuotas: n, primera, modoInteres, observacion });
            navigate('/finanzas/pagos', {
                state: {
                    tab: 'cuotas',
                    snack: { msg: `Plan ${plan.id} creado: Depto. ${plan.depto} paga ${formatBs(plan.montoInicial)} en ${plan.nCuotas} cuotas.`, sev: 'success' },
                },
            });
        } catch (e) {
            setError(e.message || 'No se pudo crear el plan.');
        }
    };

    return (
        <DashboardLayout>
            <Button startIcon={<ArrowBackIcon />} onClick={volver} sx={{ color: '#1a2733', mb: 1 }}>
                Volver a planes de cuotas
            </Button>
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>Crear plan de cuotas</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                La deuda acumulada del departamento se paga en cuotas. Las expensas de los proximos meses se siguen pagando normal.
            </Typography>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2, alignItems: 'start' }}>
                {/* Datos del plan */}
                <Paper sx={{ p: 3, borderRadius: 2, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>Departamento</Typography>
                    {deptos.length === 0 ? (
                        <Alert severity="info">Ningun departamento tiene deudas para pagar en cuotas (o ya tienen un plan activo).</Alert>
                    ) : (
                        <Select fullWidth displayEmpty value={deptoId} onChange={(e) => { setDeptoId(e.target.value); setError(''); }}>
                            <MenuItem value=""><em>Seleccione un departamento</em></MenuItem>
                            {deptos.map((d) => (
                                <MenuItem key={d.id} value={d.id}>Depto. {d.id} · {d.responsable} · debe {formatBs(d.total)}</MenuItem>
                            ))}
                        </Select>
                    )}

                    {depto && (
                        <Box sx={{ border: '1px solid #CFDCEA', borderRadius: 2, mt: 2, overflowX: 'auto' }}>
                            <Table size="small">
                                <TableHead>
                                    <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                        <TableCell><strong>Periodo</strong></TableCell>
                                        <TableCell align="right"><strong>Saldo capital</strong></TableCell>
                                        <TableCell align="right"><strong>Interes</strong></TableCell>
                                        <TableCell align="right"><strong>Deuda</strong></TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {depto.deudas.map((d) => {
                                        const capital = Math.max(0, d.deudaOriginal - d.pagado);
                                        return (
                                            <TableRow key={d.id}>
                                                <TableCell>{d.periodo}</TableCell>
                                                <TableCell align="right">{formatBs(capital)}</TableCell>
                                                <TableCell align="right" sx={{ color: '#D9534F' }}>+ {formatBs(d.pendiente - capital)}</TableCell>
                                                <TableCell align="right" sx={{ fontWeight: 700 }}>{formatBs(d.pendiente)}</TableCell>
                                            </TableRow>
                                        );
                                    })}
                                    <TableRow sx={{ bgcolor: '#FBEAE9' }}>
                                        <TableCell colSpan={3}><strong>Deuda a pagar en cuotas</strong></TableCell>
                                        <TableCell align="right" sx={{ fontWeight: 700, color: '#D9534F' }}>{formatBs(total)}</TableCell>
                                    </TableRow>
                                </TableBody>
                            </Table>
                        </Box>
                    )}

                    <Typography variant="body2" sx={{ fontWeight: 700, mt: 2.5, mb: 1 }}>Interes durante el plan</Typography>
                    <ToggleButtonGroup exclusive value={modoInteres} onChange={(e, v) => v && setModoInteres(v)} sx={toggleSx}>
                        <ToggleButton value={MODOS_INTERES.CONGELADO}>{TEXTO_MODO_INTERES[MODOS_INTERES.CONGELADO]}</ToggleButton>
                        <ToggleButton value={MODOS_INTERES.CONTINUA}>{TEXTO_MODO_INTERES[MODOS_INTERES.CONTINUA]}</ToggleButton>
                    </ToggleButtonGroup>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
                        {AYUDA_MODO_INTERES[modoInteres]}
                    </Typography>

                    <Typography variant="body2" sx={{ fontWeight: 700, mt: 2.5, mb: 1 }}>Frecuencia de las cuotas</Typography>
                    <ToggleButtonGroup exclusive value={frecuencia} onChange={(e, v) => v && cambiarFrecuencia(v)} sx={toggleSx}>
                        <ToggleButton value={FRECUENCIAS.MENSUAL}>Mensual</ToggleButton>
                        <ToggleButton value={FRECUENCIAS.SEMANAL}>Semanal</ToggleButton>
                    </ToggleButtonGroup>

                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mt: 2.5 }}>
                        <Box sx={{ flex: 1, minWidth: 150 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Numero de cuotas</Typography>
                            <TextField fullWidth type="number" value={nCuotas} onChange={(e) => setNCuotas(e.target.value)}
                                slotProps={{ htmlInput: { min: LIMITES_CUOTAS.min, max: LIMITES_CUOTAS.max, step: 1 } }}
                                helperText={`Entre ${LIMITES_CUOTAS.min} y ${LIMITES_CUOTAS.max}`} />
                        </Box>
                        <Box sx={{ flex: 1, minWidth: 150 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Primera cuota</Typography>
                            <TextField fullWidth type="date" value={primeraIso} onChange={(e) => setPrimeraIso(e.target.value)}
                                slotProps={{ htmlInput: { min: aIso(new Date()) } }} />
                        </Box>
                    </Box>

                    <Typography variant="body2" sx={{ fontWeight: 700, mt: 2.5, mb: 0.5 }}>Observacion (opcional)</Typography>
                    <TextField fullWidth value={observacion} onChange={(e) => setObservacion(e.target.value)}
                        placeholder="Ej: Acuerdo firmado con el propietario el 30/11" />
                </Paper>

                {/* Vista previa */}
                <Paper sx={{ p: 3, borderRadius: 2, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                        <EventRepeatIcon sx={{ color: '#1F5F8B' }} />
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>Calendario de cuotas</Typography>
                        {depto && !errorForm && (
                            <Chip size="small" label={`${n} cuotas ${frecuencia.toLowerCase()}es`} sx={{ bgcolor: '#E4EEF5', color: '#1F5F8B', fontWeight: 600 }} />
                        )}
                    </Box>
                    {!depto ? (
                        <Typography variant="body2" color="text.secondary">Elija un departamento para ver las cuotas.</Typography>
                    ) : errorForm ? (
                        <Alert severity="warning">{errorForm}</Alert>
                    ) : (
                        <>
                            <Box sx={{ overflowX: 'auto' }}>
                                <Table size="small">
                                    <TableHead>
                                        <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                            <TableCell><strong>Cuota</strong></TableCell>
                                            <TableCell><strong>Vence</strong></TableCell>
                                            <TableCell align="right"><strong>Monto</strong></TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {calendario.map((c) => (
                                            <TableRow key={c.numero}>
                                                <TableCell>{c.numero} de {n}</TableCell>
                                                <TableCell>{c.vence}</TableCell>
                                                <TableCell align="right" sx={{ fontWeight: 600 }}>{formatBs(c.monto)}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </Box>
                            <Divider sx={{ my: 1.5 }} />
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <Typography variant="body2" sx={{ fontWeight: 700 }}>Total del plan</Typography>
                                <Typography variant="h3" sx={{ fontWeight: 700, color: '#1F5F8B' }}>{formatBs(total)}</Typography>
                            </Box>
                            {modoInteres === MODOS_INTERES.CONTINUA && (
                                <Alert severity="warning" icon={false} sx={{ mt: 1.5, bgcolor: '#FDF0D5', color: '#8A5A00' }}>
                                    Con el interes corriendo, las cuotas que faltan pueden subir: se recalculan con la mora de cada dia.
                                </Alert>
                            )}
                        </>
                    )}
                </Paper>
            </Box>

            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}

            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', mt: 2, flexDirection: { xs: 'column-reverse', md: 'row' } }}>
                <Button variant="outlined" onClick={volver} sx={{ color: '#1a2733', borderColor: '#cdd8e3' }}>Cancelar</Button>
                <Button variant="contained" onClick={confirmar} disabled={!!errorForm}>Crear plan</Button>
            </Box>
        </DashboardLayout>
    );
}
