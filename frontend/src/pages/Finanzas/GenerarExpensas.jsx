import { useState, useMemo, useEffect } from 'react';
import {
    Box, Typography, Paper, Button, Select, MenuItem, Chip, Snackbar, Alert, Divider, Table, TableHead, TableBody, TableRow, TableCell,
    ToggleButton, ToggleButtonGroup,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import OpacityIcon from '@mui/icons-material/Opacity';
import { useNavigate } from 'react-router-dom';
import { vincularResponsable } from '../../constants/edificioMock';
import DashboardLayout from '../../layouts/DashboardLayout';
import {
    ALICUOTAS, DEPARTAMENTOS_ACTIVOS, EXPENSAS_MOCK,
    totalCargosPendientes, aplicarCargosPendientes, recalcularTotalExpensa,
    periodosDisponibles, periodoEnCurso,
} from '../../constants/expensasMock';
import { formatBs } from '../../constants/finanzasMock';

// Un depto ya tiene su expensa de ese periodo?
const tieneExpensa = (periodo, depto) => EXPENSAS_MOCK.some((e) => e.periodo === periodo && e.depto === depto);

// Deptos que todavia no tienen la expensa del periodo
const pendientesDe = (periodo) => (periodo ? DEPARTAMENTOS_ACTIVOS.filter((d) => !tieneExpensa(periodo, d.id)) : []);

// Periodos que se pueden generar: meses YA CERRADOS (segun fecha del sistema)
// en los que al menos un depto no tiene su expensa. El mes en curso nunca aparece.
const periodosConPendientes = () => periodosDisponibles().filter((p) => pendientesDe(p).length > 0);

// Ultimo numero usado en los codigos EX-0000 (el siguiente es este + 1)
const ultimaSerie = () => EXPENSAS_MOCK.reduce((max, e) => {
    const n = Number(String(e.id).replace(/\D/g, ''));
    return Number.isFinite(n) && n > max ? n : max;
}, 0);

const MODOS = { MASIVO: 'masivo', DEPTO: 'depto' };

export default function GenerarExpensas() {
    const navigate = useNavigate();

    // Tick cada 5s: si cambia la fecha del sistema, los periodos disponibles se actualizan.
    const [tick, setTick] = useState(0);
    useEffect(() => {
        const h = setInterval(() => setTick((t) => t + 1), 5000);
        return () => clearInterval(h);
    }, []);

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const periodosGenerables = useMemo(() => periodosConPendientes(), [tick]);

    const [periodo, setPeriodo] = useState(() => periodosConPendientes()[0] || '');

    // Masivo (por defecto): todos los deptos pendientes. Por departamento: solo el elegido.
    const [modo, setModo] = useState(MODOS.MASIVO);
    const [deptoElegido, setDeptoElegido] = useState('');
    const periodoActualEnCurso = periodoEnCurso();

    const [snack, setSnack] = useState({ open: false, msg: '', sev: 'success' });

    // Si el periodo seleccionado deja de estar disponible (ej. se genero desde otra pestaña),
    // caer al primero disponible.
    useEffect(() => {
        if (periodosGenerables.length > 0 && !periodosGenerables.includes(periodo)) {
            setPeriodo(periodosGenerables[0]);
        }
    }, [periodosGenerables, periodo]);

    // Deptos del periodo que aun no tienen expensa
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const pendientes = useMemo(() => pendientesDe(periodo), [periodo, tick]);
    const yaGenerados = DEPARTAMENTOS_ACTIVOS.length - pendientes.length;

    // En modo por departamento, si el elegido ya no esta pendiente se usa el primero que falte
    const deptoSel = pendientes.some((d) => d.id === deptoElegido) ? deptoElegido : (pendientes[0]?.id ?? '');
    const aGenerar = useMemo(
        () => (modo === MODOS.DEPTO ? pendientes.filter((d) => d.id === deptoSel) : pendientes),
        [modo, pendientes, deptoSel],
    );

    // Agrupa por tipo para el preview (solo los deptos que se van a generar)
    const bloques = useMemo(() => ['A', 'B', 'C']
        .map((tipo) => ({ tipo, alicuota: ALICUOTAS[tipo], deptos: aGenerar.filter((d) => d.tipo === tipo) }))
        .filter((b) => b.deptos.length > 0), [aGenerar]);

    // Cargos extra registrados durante el mes (se suman a cada depto al generar)
    const extrasDe = (d) => (periodo ? totalCargosPendientes(periodo, d.id) : 0);
    const totalExtrasGen = bloques.reduce((s, b) => s + b.deptos.reduce((t, d) => t + extrasDe(d), 0), 0);
    const totalGeneracion = bloques.reduce((s, b) => s + b.alicuota * b.deptos.length, 0) + totalExtrasGen;

    const yaGenerado = periodo !== '' && pendientes.length === 0;

    const confirmarGeneracion = () => {
        if (!periodo) {
            setSnack({ open: true, msg: 'No hay periodos disponibles para generar.', sev: 'warning' });
            return;
        }
        if (aGenerar.length === 0) {
            setSnack({ open: true, msg: `Las expensas de ${periodo} ya fueron generadas.`, sev: 'warning' });
            return;
        }
        const fecha = new Date().toLocaleDateString('es-BO');
        let serie = ultimaSerie();
        let conExtras = 0;
        bloques.forEach((b) => {
            b.deptos.forEach((d) => {
                serie += 1;
                // Mismos campos que las semillas de expensasMock; el responsable se lee del edificio
                EXPENSAS_MOCK.push(vincularResponsable({
                    id: `EX-${String(serie).padStart(4, '0')}`,
                    depto: d.id, departamento: `Depto. ${d.id}`, tipo: d.tipo,
                    periodo,
                    base: b.alicuota,
                    agua: 0, m3: null, lecturaAnt: null, lecturaAct: null,
                    lecturaAnterior: null, lecturaActual: null, aguaNota: '',
                    extras: [],
                    monto: b.alicuota, total: b.alicuota,
                    estado: 'Agua pendiente', pagado: 0,
                    fechaGen: fecha, fechaAgua: null,
                }));
                // Los cargos extra registrados durante el mes pasan a esta expensa
                const nueva = EXPENSAS_MOCK[EXPENSAS_MOCK.length - 1];
                if (aplicarCargosPendientes(nueva) > 0) { recalcularTotalExpensa(nueva); conExtras += 1; }
            });
        });
        const extrasTxt = conExtras ? `, ${conExtras} con cargos extra` : '';

        // Por departamento: se queda en la pantalla para seguir con el siguiente depto
        if (modo === MODOS.DEPTO) {
            setSnack({ open: true, msg: `Expensa de ${periodo} generada para el Depto. ${deptoSel}${extrasTxt}. Falta registrar el agua.`, sev: 'success' });
            setTick((t) => t + 1);
            return;
        }
        navigate('/finanzas/expensas', {
            state: {
                snack: { open: true, msg: `Expensas de ${periodo} generadas (${aGenerar.length} deptos${extrasTxt}). Falta registrar el agua.`, sev: 'success' },
            },
        });
    };

    return (
        <DashboardLayout>
            <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/finanzas/expensas')}
                sx={{ color: '#1a2733', mb: 1 }}>
                Volver a expensas
            </Button>

            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>Generar expensa</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Paso 1 de 2 — Este paso asigna el <strong>monto base por tipo</strong>.
                El agua se registra despues, uno por uno, desde la lista de expensas.
            </Typography>

            {/* Aviso: el mes en curso todavia no se puede generar */}
            <Alert severity="info" icon={false} sx={{ bgcolor: '#E4EEF5', color: 'text.primary', mb: 2 }}>
                <Typography variant="body2">
                    El mes en curso (<strong>{periodoActualEnCurso}</strong>) aun no se puede generar.
                    Aparecera como periodo disponible cuando termine.
                </Typography>
            </Alert>

            {/* Nota del flujo */}
            <Paper sx={{ p: 2, borderRadius: 2, mb: 2, bgcolor: '#F1F5FA', display: 'flex', gap: 2, alignItems: 'center' }}>
                <ReceiptLongIcon sx={{ color: '#1F5F8B' }} />
                <Box>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>¿Como funciona?</Typography>
                    <Typography variant="caption" color="text.secondary">
                        1) Confirmas el periodo y se genera una expensa por cada depto con el <strong>monto base de su tipo</strong>.
                        Todas quedan en estado <strong>"Agua pendiente"</strong>. &nbsp;·&nbsp;
                        2) Despues, en la lista de expensas, usas el boton <strong>"Agua"</strong> de cada fila para cargar el consumo
                        del medidor. Hasta cargarla, el pago queda bloqueado.
                    </Typography>
                </Box>
            </Paper>

            {/* Selector de periodo */}
            <Paper sx={{ p: 3, borderRadius: 2, mb: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>Periodo a generar</Typography>
                {periodosGenerables.length === 0 ? (
                    <Alert severity="info" sx={{ mb: 1 }}>
                        Todos los periodos ya cerrados tienen expensas generadas. Esperar a que termine el mes en curso para habilitar el siguiente.
                    </Alert>
                ) : (
                    <>
                        <Select fullWidth value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
                            {periodosGenerables.map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
                        </Select>

                        <Typography variant="body2" sx={{ fontWeight: 700, mt: 2.5, mb: 1 }}>Forma de generar</Typography>
                        <ToggleButtonGroup
                            exclusive
                            value={modo}
                            onChange={(e, v) => v && setModo(v)}
                            sx={{
                                flexWrap: 'wrap',
                                '& .MuiToggleButton-root': { textTransform: 'none', px: 3 },
                                '& .MuiToggleButton-root.Mui-selected': {
                                    bgcolor: '#1F5F8B', color: '#fff',
                                    '&:hover': { bgcolor: '#1C4E70' },
                                },
                            }}
                        >
                            <ToggleButton value={MODOS.MASIVO}>Todos los departamentos</ToggleButton>
                            <ToggleButton value={MODOS.DEPTO}>Por departamento</ToggleButton>
                        </ToggleButtonGroup>

                        {modo === MODOS.DEPTO && pendientes.length > 0 && (
                            <Box sx={{ mt: 2 }}>
                                <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>Departamento</Typography>
                                <Select fullWidth value={deptoSel} onChange={(e) => setDeptoElegido(e.target.value)}>
                                    {pendientes.map((d) => (
                                        <MenuItem key={d.id} value={d.id}>Depto. {d.id} · Tipo {d.tipo} · {d.responsable}</MenuItem>
                                    ))}
                                </Select>
                            </Box>
                        )}

                        {yaGenerados > 0 && pendientes.length > 0 && (
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                                {yaGenerados} de {DEPARTAMENTOS_ACTIVOS.length} deptos ya tienen la expensa de {periodo}.
                                Solo se muestran los que faltan.
                            </Typography>
                        )}
                    </>
                )}
                {yaGenerado && (
                    <Typography variant="caption" sx={{ color: '#D9534F', display: 'block', mt: 1 }}>
                        ⚠ Este periodo ya fue generado anteriormente.
                    </Typography>
                )}
            </Paper>

            {/* Preview por bloque (A → B → C) */}
            <Paper sx={{ p: 3, borderRadius: 2, mb: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 700, mb: 2 }}>Vista previa de la generacion (por tipo)</Typography>
                {bloques.map((b) => (
                    <Box key={b.tipo} sx={{ mb: 2.5 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                            <Chip label={`Tipo ${b.tipo}`} size="small"
                                sx={{ bgcolor: '#E4EEF5', color: '#1F5F8B', fontWeight: 700 }} />
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                Alicuota {formatBs(b.alicuota)} · {b.deptos.length} depto{b.deptos.length !== 1 ? 's' : ''}
                            </Typography>
                            <Box sx={{ flex: 1 }} />
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>
                                Subtotal {formatBs(b.alicuota * b.deptos.length)}
                            </Typography>
                        </Box>
                        <Box sx={{ overflowX: 'auto' }}>
                            <Table size="small" sx={{ minWidth: 420 }}>
                                <TableHead>
                                    <TableRow sx={{ bgcolor: '#F8FAFC' }}>
                                        <TableCell><strong>Depto.</strong></TableCell>
                                        <TableCell><strong>Responsable</strong></TableCell>
                                        <TableCell align="right"><strong>Monto base</strong></TableCell>
                                        <TableCell align="right"><strong>Extras del mes</strong></TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {b.deptos.map((d) => (
                                        <TableRow key={d.id}>
                                            <TableCell>{d.id}</TableCell>
                                            <TableCell>{d.responsable}</TableCell>
                                            <TableCell align="right" sx={{ fontWeight: 600 }}>{formatBs(b.alicuota)}</TableCell>
                                            <TableCell align="right" sx={{ color: extrasDe(d) > 0 ? '#1F5F8B' : 'text.secondary' }}>
                                                {extrasDe(d) > 0 ? formatBs(extrasDe(d)) : '—'}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </Box>
                    </Box>
                ))}

                <Divider sx={{ my: 2 }} />

                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        Total a generar ({aGenerar.length} depto{aGenerar.length !== 1 ? 's' : ''})
                    </Typography>
                    <Typography variant="h4" sx={{ fontWeight: 700, color: '#1F5F8B' }}>{formatBs(totalGeneracion)}</Typography>
                </Box>

                <Box sx={{ bgcolor: '#FDF0D5', borderRadius: 2, p: 1.5, mt: 2, display: 'flex', gap: 1, alignItems: 'center' }}>
                    <OpacityIcon sx={{ color: '#B6802A' }} />
                    <Typography variant="caption" color="text.secondary">
                        El <strong>agua no se incluye</strong> en este paso. Se registra despues desde la lista, uno por uno con el medidor.
                    </Typography>
                </Box>
            </Paper>

            {/* Confirmar */}
            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                <Button variant="outlined" onClick={() => navigate('/finanzas/expensas')}
                    sx={{ color: '#1a2733', borderColor: '#cdd8e3' }}>
                    Cancelar
                </Button>
                <Button variant="contained" startIcon={<TaskAltIcon />} onClick={confirmarGeneracion}
                    disabled={aGenerar.length === 0 || periodosGenerables.length === 0}>
                    {modo === MODOS.DEPTO && deptoSel ? `Generar Depto. ${deptoSel}` : 'Confirmar generacion'}
                </Button>
            </Box>

            <Snackbar open={snack.open} autoHideDuration={3500} onClose={() => setSnack({ ...snack, open: false })}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
                <Alert severity={snack.sev} onClose={() => setSnack({ ...snack, open: false })} sx={{ width: '100%' }}>
                    {snack.msg}
                </Alert>
            </Snackbar>
        </DashboardLayout>
    );
}