import { useState, useEffect, useMemo } from 'react';
import {
    Box, Typography, Paper, Button, Select, MenuItem, TextField, Alert, Chip,
    Table, TableHead, TableBody, TableRow, TableCell, Checkbox, FormControlLabel,
} from '@mui/material';
import SavingsIcon from '@mui/icons-material/Savings';
import { useNavigate, useLocation } from 'react-router-dom';
import QrPago from '../../components/QrPago';
import DashboardLayout from '../../layouts/DashboardLayout';
import {
    MEDIOS_PAGO, PAGOS_MOCK, HISTORIAL_ANTICIPOS,
} from '../../constants/pagosMock';
import { EXPENSAS_MOCK } from '../../constants/expensasMock';
import { deudasPorDepto, registrarAbono, fechaDeTexto } from '../../constants/deudasMock';
import { planIncumplidoDe } from '../../constants/planesCuotasMock';
import { formatBs } from '../../constants/finanzasMock';
import { cuentaPrincipal, etiquetaCuenta, codigoCuenta } from '../../constants/cajaBancosMock';

function distribuir(deudas, monto) {
    let restante = Number(monto) || 0;
    return deudas.map((d) => {
        const aplicar = Math.min(d.pendiente, Math.max(0, restante));
        restante -= aplicar;
        return { periodo: d.periodo, aplicar, expensaId: d.expensaId };
    });
}

function siguienteCodigo() {
    const nums = PAGOS_MOCK.map((p) => Number(String(p.id).replace(/\D/g, '')) || 0);
    const next = (nums.length ? Math.max(...nums) : 42) + 1;
    return `PG-${String(next).padStart(4, '0')}`;
}

const fechaBonita = (iso) => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
};

// Genera una referencia QR mock: QR-YYMMDD-NNNNN
const generarRefQR = () => {
    const d = new Date();
    const stamp = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const rand = String(Math.floor(Math.random() * 100000)).padStart(5, '0');
    return `QR-${stamp}-${rand}`;
};

const PASOS = ['1. Selecciona el departamento', '2. Distribuye el monto', '3. Confirma el pago'];

const REF_CONFIG = {
    'Transferencia': {
        label: 'N.º de transferencia',
        placeholder: '1234567890',
        ayuda: 'Es el N.º de operacion que da el banco emisor en el comprobante de quien paga.',
    },
    'QR': {
        label: 'N.º de operacion QR',
        placeholder: '1234567890',
        ayuda: 'Es el N.º de operacion que da la app bancaria al escanear el QR del edificio.',
    },
    'Cheque': {
        label: 'N.º de cheque',
        placeholder: '000123',
        ayuda: 'Cheque entregado al administrador. Registre el N.º impreso en el cheque.',
    },
    'Efectivo': {
        label: 'N.º de recibo (opcional)',
        placeholder: 'REC-00000',
        ayuda: 'Pago en efectivo recibido por el administrador. El N.º de recibo interno es opcional.',
        opcional: true,
    },
};

const hoyIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function RegistrarPago() {
    const navigate = useNavigate();
    const location = useLocation();

    const [deptoId, setDeptoId] = useState('');
    const [fecha, setFecha] = useState(hoyIso());

    // Deptos con deuda (vencida o no): calculo unico de deudasMock,
    // el mismo que usan Mora, Dashboard, Estado de cuenta y Comunicados.
    // La deuda se calcula a la FECHA DE PAGO: si se registra un pago hecho
    // antes de que corra la mora, no se le cobra esa mora.
    // Solo expensas listas para cobrar: si falta registrar el agua, no se puede pagar
    const deptosDisponibles = useMemo(
        () => deudasPorDepto({ soloCobrables: true, hoy: fechaDeTexto(fechaBonita(fecha)) ?? new Date() }),
        [fecha],
    );
    const [monto, setMonto] = useState('');
    const [medio, setMedio] = useState('Transferencia');
    const [referencia, setReferencia] = useState('');
    const [pagadoPor, setPagadoPor] = useState('');
    const [aplicaciones, setAplicaciones] = useState([]);
    const [aplicarCredito, setAplicarCredito] = useState(false);

    const depto = deptosDisponibles.find((d) => d.id === deptoId);
    const saldoPendiente = depto ? depto.saldoPendiente : 0;
    // Con deuda vencida (mora) se paga el total: no hay pagos parciales. Para pagar en partes
    // esta el plan de cuotas (si no incumplio uno antes).
    const pagoTotalObligatorio = !!depto && depto.deudas.some((d) => d.vencida);
    const moraDepto = depto ? depto.deudas.reduce((s, d) => s + (d.mora || 0), 0) : 0;
    const multaDepto = depto ? depto.deudas.reduce((s, d) => s + (d.multa || 0), 0) : 0;
    const incumplido = depto ? planIncumplidoDe(depto.id) : null;
    const refCfg = REF_CONFIG[medio] || REF_CONFIG['Transferencia'];

    const creditoDe = (id) => HISTORIAL_ANTICIPOS
        .filter((a) => a.depto === id)
        .reduce((s, a) => s + (a.credito || 0), 0);

    const creditoDepto = useMemo(() => {
        if (!depto) return 0;
        return HISTORIAL_ANTICIPOS
            .filter((a) => a.depto === depto.id)
            .reduce((s, a) => s + (a.credito || 0), 0);
    }, [depto]);

    const efectivoNum = Number(monto) || 0;
    const creditoReal = aplicarCredito && depto
        ? Math.min(creditoDepto, Math.max(0, saldoPendiente - efectivoNum))
        : 0;
    const totalEfectivo = efectivoNum + creditoReal;

    const sumarAplicaciones = (arr) => arr.reduce((s, a) => s + (Number(a.aplicar) || 0), 0);
    const totalAplicado = sumarAplicaciones(aplicaciones);
    const excedeSaldo = totalEfectivo > saldoPendiente;
    const nuevoSaldo = saldoPendiente - totalAplicado;

    const soloCredito = depto && efectivoNum === 0 && creditoReal > 0;
    const refObligatoria = !REF_CONFIG[medio]?.opcional;
    const faltaReferencia = !soloCredito && efectivoNum > 0 && refObligatoria && !referencia.trim();

    const distribuidoOk = depto && totalEfectivo > 0 && totalAplicado === totalEfectivo
        && !excedeSaldo && !faltaReferencia
        && (!pagoTotalObligatorio || Math.abs(totalAplicado - saldoPendiente) < 0.01);

    // Auto-generar referencia QR cuando se elige QR y no hay referencia
    useEffect(() => {
        if (medio === 'QR' && !referencia) {
            setReferencia(generarRefQR());
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [medio]);

    const regenerarQR = () => setReferencia(generarRefQR());

    // Compartir el QR con el residente via Comunicados
    const compartirPorComunicados = () => {
        if (!depto) return;
        // Se saluda a quien esta pagando (si se escribio) o al responsable del depto
        const nombre = pagadoPor.trim() || (depto.responsable || '').split(' · ')[0];
        const montoDisplay = efectivoNum > 0 ? efectivoNum : saldoPendiente;
        navigate('/comunicados/elaborar', {
            state: {
                deptoPreseleccionado: depto.id,
                titulo: `QR de pago expensa - Depto ${depto.id}`,
                mensaje: `Estimado/a ${nombre},\n\nLe enviamos el codigo QR para el pago de las expensas del Depto ${depto.id}.\n\nMonto a pagar: ${formatBs(montoDisplay)}\nReferencia: ${referencia}\n\nPor favor escanee el QR desde su aplicacion bancaria para efectuar el pago.\n\nAdministracion Edificio XYZ`,
                prioridad: 'Importante',
                qrData: datosQR,
                qrTitulo: `Pago expensa Depto ${depto.id} - ${formatBs(montoDisplay)}`,
            },
        });
    };

    // Deuda vencida: el monto es el total de la deuda (menos el credito si se aplica)
    const fijarTotal = (d, conCredito) => {
        const total = d.deudas.reduce((s, x) => s + x.pendiente, 0);
        const credito = conCredito ? Math.min(creditoDe(d.id), total) : 0;
        setAplicaciones(d.deudas.map((x) => ({ periodo: x.periodo, aplicar: x.pendiente, expensaId: x.expensaId })));
        setMonto(String(Math.round((total - credito) * 100) / 100));
    };

    const cambiarDepto = (id) => {
        setDeptoId(id);
        const d = deptosDisponibles.find((x) => x.id === id);
        setMonto('');
        setAplicarCredito(false);
        if (d) {
            setAplicaciones(d.deudas.map((x) => ({ periodo: x.periodo, aplicar: 0, expensaId: x.expensaId })));
            setPagadoPor((d.responsable || '').split(' · ')[0]);
            if (d.deudas.some((x) => x.vencida)) fijarTotal(d, false);
        } else {
            setAplicaciones([]);
            setPagadoPor('');
        }
    };

    useEffect(() => {
        const s = location.state;
        if (s?.deptoPrecargado) {
            const d = deptosDisponibles.find((x) => x.id === s.deptoPrecargado);
            if (d) {
                setDeptoId(d.id);
                setAplicaciones(d.deudas.map((x) => ({ periodo: x.periodo, aplicar: 0, expensaId: x.expensaId })));
                setPagadoPor((d.responsable || '').split(' · ')[0]);
                if (d.deudas.some((x) => x.vencida)) {
                    // Con mora se paga el total de la deuda del depto
                    fijarTotal(d, false);
                } else {
                    const montoP = s.montoPendiente || d.saldoPendiente;
                    setMonto(String(montoP));
                    setAplicaciones(distribuir(d.deudas, montoP));
                }
            }
            window.history.replaceState({}, '');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Al cambiar la fecha de pago cambia la deuda (con o sin mora): se redistribuye el monto
    const cambiarFecha = (valor) => {
        setFecha(valor);
        if (!depto) return;
        const d = deudasPorDepto({ soloCobrables: true, hoy: fechaDeTexto(fechaBonita(valor)) ?? new Date() })
            .find((x) => x.id === depto.id);
        if (!d) { cambiarDepto(''); return; }
        if (d.deudas.some((x) => x.vencida)) { fijarTotal(d, aplicarCredito); return; }
        const efectivo = Number(monto) || 0;
        const credito = aplicarCredito ? Math.min(creditoDepto, Math.max(0, d.saldoPendiente - efectivo)) : 0;
        setAplicaciones(distribuir(d.deudas, efectivo + credito));
    };

    const cambiarMonto = (valor) => {
        setMonto(valor);
        const efectivo = Number(valor) || 0;
        const credito = aplicarCredito ? Math.min(creditoDepto, Math.max(0, saldoPendiente - efectivo)) : 0;
        const totalADistribuir = efectivo + credito;
        if (depto) setAplicaciones(distribuir(depto.deudas, totalADistribuir));
    };

    const toggleCredito = (checked) => {
        setAplicarCredito(checked);
        if (pagoTotalObligatorio) { fijarTotal(depto, checked); return; }
        const efectivo = Number(monto) || 0;
        const credito = checked ? Math.min(creditoDepto, Math.max(0, saldoPendiente - efectivo)) : 0;
        const totalADistribuir = efectivo + credito;
        if (depto) setAplicaciones(distribuir(depto.deudas, totalADistribuir));
    };

    const cambiarAplicar = (periodo, valor) => {
        const nuevas = aplicaciones.map((a) => (a.periodo === periodo ? { ...a, aplicar: valor } : a));
        setAplicaciones(nuevas);
        const total = sumarAplicaciones(nuevas);
        const credito = aplicarCredito ? Math.min(creditoDepto, total) : 0;
        setMonto(String(Math.max(0, total - credito)));
    };

    const aplicarPendiente = (periodo, pendiente) => {
        const nuevas = aplicaciones.map((a) => (a.periodo === periodo ? { ...a, aplicar: pendiente } : a));
        setAplicaciones(nuevas);
        const total = sumarAplicaciones(nuevas);
        const credito = aplicarCredito ? Math.min(creditoDepto, total) : 0;
        setMonto(String(Math.max(0, total - credito)));
    };

    const pagarSaldoCompleto = () => {
        if (!depto) return;
        const nuevas = depto.deudas.map((d) => ({ periodo: d.periodo, aplicar: d.pendiente, expensaId: d.expensaId }));
        setAplicaciones(nuevas);
        const total = sumarAplicaciones(nuevas);
        const credito = aplicarCredito ? Math.min(creditoDepto, total) : 0;
        setMonto(String(Math.max(0, total - credito)));
    };

    const confirmar = () => {
        if (!distribuidoOk) return;
        const codigo = siguienteCodigo();
        const estado = nuevoSaldo > 0 ? 'Parcial' : 'Completo';

        const distribucion = depto.deudas.map((d) => {
            const ap = Number((aplicaciones.find((a) => a.periodo === d.periodo) || {}).aplicar) || 0;
            return { periodo: d.periodo, aplicado: ap, saldoRestante: d.pendiente - ap };
        }).filter((x) => x.aplicado > 0 || x.saldoRestante > 0);

        const periodos = distribucion.filter((x) => x.aplicado > 0).map((x) => x.periodo).join(' / ');

        // Desglose de lo que cubre este pago (con la mora del momento), para el detalle en Pagos.
        // pagadoAntes = lo que ya se habia pagado de esa expensa en pagos anteriores.
        const composicion = depto.deudas
            .filter((d) => (Number((aplicaciones.find((a) => a.periodo === d.periodo) || {}).aplicar) || 0) > 0)
            .map((d) => ({
                periodo: d.periodo, tipo: d.tipo,
                base: d.base, agua: d.agua,
                m3Agua: EXPENSAS_MOCK.find((e) => e.id === d.expensaId)?.m3 ?? null,
                mora: d.interes, mesesMora: d.meses,
                total: d.deudaActual, pagadoAntes: d.pagado,
            }));

        const medioFinal = soloCredito ? 'Crédito a favor' : medio;
        const referenciaFinal = soloCredito ? '' : referencia;

        PAGOS_MOCK.unshift({
            id: codigo,
            fecha: fechaBonita(fecha),
            depto: depto.id,
            tipoDepto: depto.deudas[0]?.tipo,
            responsable: (depto.responsable || '').split(' · ')[0],
            pagadoPor: pagadoPor || (depto.responsable || '').split(' · ')[0],
            medio: medioFinal,
            referencia: referenciaFinal,
            periodoAplicado: periodos,
            monto: efectivoNum,
            creditoAplicado: creditoReal,
            total: totalEfectivo,
            saldoPosterior: nuevoSaldo,
            estado,
            composicion,
        });

        aplicaciones.forEach((a) => {
            if (!a.expensaId || !a.aplicar) return;
            const exp = EXPENSAS_MOCK.find((e) => e.id === a.expensaId);
            if (!exp) return;
            // Se guarda con la fecha de pago: la mora se calcula sobre lo que queda debiendo.
            // Queda pagada cuando cubre la deuda completa, incluida la mora.
            registrarAbono(exp, Number(a.aplicar), fechaBonita(fecha));
        });

        if (creditoReal > 0) {
            let restante = creditoReal;
            HISTORIAL_ANTICIPOS
                .filter((a) => a.depto === depto.id && (a.credito || 0) > 0)
                // Primero el anticipo mas antiguo (fecha 'DD/MM/YYYY' -> 'YYYYMMDD' para comparar)
                .sort((a, b) => (a.fecha || '').split('/').reverse().join('').localeCompare((b.fecha || '').split('/').reverse().join('')))
                .forEach((a) => {
                    if (restante <= 0) return;
                    const descontar = Math.min(a.credito, restante);
                    a.aplicado = (a.aplicado || 0) + descontar;
                    a.credito -= descontar;
                    restante -= descontar;
                    if (a.credito === 0) a.estado = 'Aplicado';
                    else if (a.aplicado > 0) a.estado = 'Parcial';
                    if (!a.aplicaciones) a.aplicaciones = [];
                    a.aplicaciones.push({
                        periodo: periodos || 'varios',
                        pagoRef: codigo,
                        tipo: a.tipoDepto,
                        base: 0, agua: 0, m3Agua: null, mora: 0, mesesMora: 0,
                        total: descontar, monto: descontar,
                    });
                });
        }

        navigate('/finanzas/pagos/registrado', {
            state: {
                detalle: {
                    codigo, departamento: depto.id, fecha: fechaBonita(fecha),
                    monto: efectivoNum, creditoAplicado: creditoReal, total: totalEfectivo,
                    estado, nuevoSaldo, distribucion, pagadoPor,
                    medio: medioFinal, referencia: referenciaFinal,
                },
            },
        });
    };

    // Cuenta principal del edificio: recibe los pagos por banco (se elige en Caja y bancos)
    const cuentaBanco = cuentaPrincipal();
    const codigoBanco = codigoCuenta(cuentaBanco);

    // Datos codificados en el QR mock (esto no realiza un pago real; en integracion con
    // backend se reemplaza por el QR dinamico que devuelva el banco)
    const datosQR = useMemo(() => {
        if (!depto) return '';
        const montoDisplay = efectivoNum > 0 ? efectivoNum : saldoPendiente;
        return `EDIFICIO-XYZ|DEPTO=${depto.id}|MONTO=${montoDisplay}|REF=${referencia}|BANCO=${codigoBanco}`;
    }, [depto, efectivoNum, saldoPendiente, referencia, codigoBanco]);

    return (
        <DashboardLayout>
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>Registrar pago</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Asocia el pago con un departamento y distribuyelo entre sus deudas pendientes
            </Typography>

            <Alert severity="info" icon={false} sx={{ bgcolor: '#E4EEF5', color: 'text.primary', mb: 2 }}>
                <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', mb: 0.5 }}>
                    {PASOS.map((p) => <Typography key={p} variant="body2" sx={{ fontWeight: 700, color: 'primary.main' }}>{p}</Typography>)}
                </Box>
                <Typography variant="body2">El saldo y el historial se actualizaran cuando confirmes el registro.</Typography>
            </Alert>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
                {/* Datos del pago */}
                <Paper sx={{ p: 3, borderRadius: 2, minWidth: 0 }}>
                    <Typography variant="h3" sx={{ fontSize: '1.1rem', fontWeight: 600, mb: 2 }}>Datos del pago</Typography>

                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Departamento</Typography>
                    <Select fullWidth displayEmpty value={deptoId} onChange={(e) => cambiarDepto(e.target.value)} sx={{ mb: 2 }}>
                        <MenuItem value=""><em>Seleccione un departamento</em></MenuItem>
                        {deptosDisponibles.map((d) => <MenuItem key={d.id} value={d.id}>{d.etiqueta}</MenuItem>)}
                    </Select>

                    {depto && (
                        <Box sx={{ border: '1px solid #CFDCEA', borderRadius: 2, p: 2, mb: 2 }}>
                            <Typography variant="body2" color="text.secondary">Responsable del departamento</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>{depto.responsable}</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700, color: '#D9534F', mt: 0.5 }}>
                                Saldo pendiente actual: {formatBs(saldoPendiente)}
                            </Typography>
                            {(moraDepto > 0 || multaDepto > 0) && (
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                    Incluye {moraDepto > 0 ? `mora ${formatBs(moraDepto)}` : ''}
                                    {moraDepto > 0 && multaDepto > 0 ? ' y ' : ''}
                                    {multaDepto > 0 ? `multa por incumplir el plan ${formatBs(multaDepto)}` : ''}
                                </Typography>
                            )}
                        </Box>
                    )}

                    {pagoTotalObligatorio && (
                        <Alert severity="warning" sx={{ mb: 2 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>Deuda vencida: se paga el total ({formatBs(saldoPendiente)})</Typography>
                            <Typography variant="body2" sx={{ mb: incumplido ? 0 : 1 }}>
                                Con mora no se aceptan pagos parciales.
                                {incumplido
                                    ? ` Incumplio el plan ${incumplido.id}: no puede sacar otro plan, debe pagar todo.`
                                    : ' Si no puede pagar todo, puede pagarlo con un plan de cuotas.'}
                            </Typography>
                            {!incumplido && (
                                <Button size="small" variant="outlined" color="warning"
                                    onClick={() => navigate('/finanzas/pagos/plan-cuotas', { state: { deptoPrecargado: depto.id } })}>
                                    Crear plan de cuotas
                                </Button>
                            )}
                        </Alert>
                    )}

                    {depto && creditoDepto > 0 && (
                        <Box sx={{ bgcolor: '#E4F4EE', border: '1px solid #C6E6D7', borderRadius: 2, p: 2, mb: 2 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                                <SavingsIcon sx={{ color: '#2E9D78' }} />
                                <Typography variant="body2" sx={{ fontWeight: 700, color: '#2E9D78' }}>
                                    Crédito disponible: {formatBs(creditoDepto)}
                                </Typography>
                            </Box>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                                Este departamento tiene saldo a favor de pagos anticipados.
                            </Typography>
                            <FormControlLabel
                                control={<Checkbox checked={aplicarCredito} onChange={(e) => toggleCredito(e.target.checked)} />}
                                label={<Typography variant="body2" sx={{ fontWeight: 600 }}>
                                    Aplicar hasta {formatBs(Math.min(creditoDepto, saldoPendiente))} del crédito al pago
                                </Typography>}
                            />
                            {aplicarCredito && creditoReal > 0 && (
                                <Typography variant="caption" sx={{ display: 'block', color: '#2E9D78', fontWeight: 600 }}>
                                    Se aplicarán {formatBs(creditoReal)} del crédito.
                                </Typography>
                            )}
                        </Box>
                    )}

                    {depto && (
                        <>
                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Pagado por</Typography>
                            <TextField fullWidth value={pagadoPor} onChange={(e) => setPagadoPor(e.target.value)}
                                placeholder="Nombre de quien realiza el pago" sx={{ mb: 2 }} />
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: -1.5, mb: 2 }}>
                                Por defecto el responsable; puede cambiarse si pagó un familiar o inquilino.
                            </Typography>
                        </>
                    )}

                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 2 }}>
                        <Box sx={{ flex: 1, minWidth: 150 }}>
                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Fecha de pago</Typography>
                            <TextField fullWidth type="date" value={fecha} onChange={(e) => cambiarFecha(e.target.value)}
                                slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoyIso() } }} />
                        </Box>
                        <Box sx={{ flex: 1, minWidth: 150 }}>
                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                                Monto en efectivo
                                {aplicarCredito && creditoReal > 0 && (
                                    <Typography variant="caption" sx={{ ml: 1, color: '#2E9D78' }}>
                                        (+ {formatBs(creditoReal)} crédito)
                                    </Typography>
                                )}
                            </Typography>
                            <TextField fullWidth type="number" placeholder="Bs 0,00" value={monto}
                                onChange={(e) => cambiarMonto(e.target.value)}
                                disabled={pagoTotalObligatorio}
                                helperText={pagoTotalObligatorio ? 'Total de la deuda (no se puede cambiar)' : ''} />
                        </Box>
                    </Box>

                    {soloCredito ? (
                        <Box sx={{ bgcolor: '#E4F4EE', border: '1px solid #C6E6D7', borderRadius: 2, p: 2, mt: 1 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                                <SavingsIcon sx={{ color: '#2E9D78' }} fontSize="small" />
                                <Typography variant="body2" sx={{ fontWeight: 700, color: '#2E9D78' }}>
                                    Pago cubierto 100% con crédito a favor
                                </Typography>
                            </Box>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                Este pago no requiere medio ni número de referencia porque se descuenta del
                                saldo a favor que el departamento ya tenía por un anticipo previo.
                                El registro quedará guardado con medio "Crédito a favor".
                            </Typography>
                        </Box>
                    ) : (
                        <>
                            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                                <Box sx={{ flex: 1, minWidth: 150 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Medio de pago</Typography>
                                    <Select fullWidth value={medio} onChange={(e) => { setMedio(e.target.value); setReferencia(''); }}>
                                        {MEDIOS_PAGO.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
                                    </Select>
                                </Box>
                                <Box sx={{ flex: 1, minWidth: 150 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>{refCfg.label}</Typography>
                                    <TextField fullWidth placeholder={refCfg.placeholder} value={referencia} onChange={(e) => setReferencia(e.target.value)} />
                                </Box>
                            </Box>

                            <Box sx={{ bgcolor: '#E4EEF5', borderRadius: 2, p: 1.5, mt: 1.5 }}>
                                <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 600 }} display="block">
                                    {medio}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">{refCfg.ayuda}</Typography>
                            </Box>

                            {/* Bloque QR mock cuando medio === 'QR' */}
                            {medio === 'QR' && (
                                <Box sx={{ mt: 2, bgcolor: '#F8FAFC', border: '1px solid #CFDCEA', borderRadius: 2, p: 2 }}>
                                    {!depto ? (
                                        <Alert severity="info" sx={{ bgcolor: '#E4EEF5', color: 'text.primary' }}>
                                            Seleccione un departamento para generar el QR.
                                        </Alert>
                                    ) : (
                                        <QrPago
                                            monto={efectivoNum > 0 ? efectivoNum : saldoPendiente}
                                            concepto={`Expensas · Depto. ${depto.id}`}
                                            referencia={referencia}
                                            banco={cuentaBanco ? etiquetaCuenta(cuentaBanco) : ''}
                                            onRegenerar={regenerarQR}
                                            onCompartir={compartirPorComunicados}
                                        />
                                    )}
                                    <Alert severity="info" icon={false} sx={{ bgcolor: '#E4EEF5', color: 'text.primary', mt: 1.5, fontSize: 12 }}>
                                        <Typography variant="caption">
                                            <strong>QR mock:</strong> no realiza el pago real. Cuando el backend integre la API bancaria, este QR
                                            se reemplaza por el dinamico del banco.
                                        </Typography>
                                    </Alert>
                                </Box>
                            )}
                        </>
                    )}

                    {excedeSaldo && (
                        <Alert severity="warning" icon={false} sx={{ bgcolor: '#FDF0D5', color: '#8A5A00', mt: 2 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>El pago supera el saldo pendiente.</Typography>
                            <Typography variant="body2">Ajusta el monto o aplica un anticipo.</Typography>
                        </Alert>
                    )}

                    {faltaReferencia && (
                        <Alert severity="warning" icon={false} sx={{ bgcolor: '#FDF0D5', color: '#8A5A00', mt: 2 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>Falta el {refCfg.label}.</Typography>
                            <Typography variant="body2">
                                Para registrar un pago en {medio} se requiere su número de referencia.
                            </Typography>
                        </Alert>
                    )}
                </Paper>

                {/* Aplicacion del pago */}
                <Paper sx={{ p: 3, borderRadius: 2, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1, flexWrap: 'wrap', gap: 1 }}>
                        <Typography variant="h3" sx={{ fontSize: '1.1rem', fontWeight: 600 }}>Aplicacion del pago</Typography>
                        {depto && (
                            <Button size="small" variant="outlined" onClick={pagarSaldoCompleto}
                                sx={{ color: '#1a2733', borderColor: '#cdd8e3', textTransform: 'none' }}>
                                Pagar saldo completo ({formatBs(saldoPendiente)})
                            </Button>
                        )}
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                        {depto ? 'Haz clic en el monto pendiente para auto-rellenar. O edita manualmente la columna Aplicar.' : 'Prioridad: deuda mas antigua'}
                    </Typography>

                    {!depto ? (
                        <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                            Seleccione un departamento para distribuir el pago.
                        </Typography>
                    ) : (
                        <>
                            <Box sx={{ overflowX: 'auto' }}>
                                <Table size="small" sx={{ minWidth: 460 }}>
                                    <TableHead>
                                        <TableRow sx={{ bgcolor: '#F1F5FA' }}>
                                            <TableCell><strong>Periodo</strong></TableCell>
                                            <TableCell><strong>Total deuda</strong></TableCell>
                                            <TableCell><strong>Pagado</strong></TableCell>
                                            <TableCell><strong>Pendiente</strong></TableCell>
                                            <TableCell><strong>Aplicar</strong></TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {depto.deudas.map((d) => {
                                            const ap = aplicaciones.find((a) => a.periodo === d.periodo);
                                            return (
                                                <TableRow key={d.periodo}>
                                                    <TableCell sx={{ fontWeight: 600 }}>
                                                        {d.periodo}
                                                        {d.mora > 0 && (
                                                            <Chip
                                                                size="small"
                                                                label={`+ ${formatBs(d.mora)} mora (${d.meses}m)`}
                                                                sx={{ ml: 1, bgcolor: '#FDE7E6', color: '#D9534F', fontWeight: 600, height: 22 }}
                                                            />
                                                        )}
                                                        {d.multa > 0 && (
                                                            <Chip
                                                                size="small"
                                                                label={`+ ${formatBs(d.multa)} multa`}
                                                                sx={{ ml: 0.5, bgcolor: '#FBEAE9', color: '#B23B37', fontWeight: 600, height: 22 }}
                                                            />
                                                        )}
                                                    </TableCell>
                                                    <TableCell>{formatBs(d.totalDeuda)}</TableCell>
                                                    <TableCell sx={{ color: '#2E9D78' }}>{formatBs(d.pagado)}</TableCell>
                                                    <TableCell>
                                                        <Chip
                                                            label={formatBs(d.pendiente)}
                                                            size="small"
                                                            onClick={() => aplicarPendiente(d.periodo, d.pendiente)}
                                                            sx={{
                                                                bgcolor: '#FBEAE9', color: '#D9534F', fontWeight: 700,
                                                                cursor: 'pointer', '&:hover': { bgcolor: '#F5CECB' },
                                                            }}
                                                        />
                                                    </TableCell>
                                                    <TableCell>
                                                        <TextField size="small" type="number" value={ap ? ap.aplicar : 0} disabled={pagoTotalObligatorio}
                                                            onChange={(e) => cambiarAplicar(d.periodo, e.target.value)} sx={{ width: 110 }} />
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </Box>

                            <Box sx={{ bgcolor: '#E4EEF5', borderRadius: 2, p: 2, mt: 2 }}>
                                <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>Resumen de actualizacion</Typography>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                    <Typography variant="body2" color="text.secondary">Saldo antes del pago</Typography>
                                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{formatBs(saldoPendiente)}</Typography>
                                </Box>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                    <Typography variant="body2" color="text.secondary">Pagado en efectivo</Typography>
                                    <Typography variant="body2" sx={{ fontWeight: 600, color: '#2E9D78' }}>− {formatBs(efectivoNum)}</Typography>
                                </Box>
                                {creditoReal > 0 && (
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
                                        <Typography variant="body2" color="text.secondary">Crédito aplicado</Typography>
                                        <Typography variant="body2" sx={{ fontWeight: 600, color: '#2E9D78' }}>− {formatBs(creditoReal)}</Typography>
                                    </Box>
                                )}
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5, borderTop: '1px solid #CFDCEA', mt: 0.5, pt: 1 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 700 }}>Nuevo saldo pendiente</Typography>
                                    <Typography variant="h3" sx={{ fontWeight: 700, color: nuevoSaldo > 0 ? '#D9534F' : '#2E9D78' }}>{formatBs(nuevoSaldo)}</Typography>
                                </Box>
                            </Box>

                            {distribuidoOk && (
                                <Alert severity="success" icon={false} sx={{ bgcolor: '#E4F4EE', color: '#2E7D5B', mt: 2 }}>
                                    <Typography variant="body2" sx={{ fontWeight: 700 }}>✓ El monto esta completamente distribuido.</Typography>
                                    <Typography variant="body2">Se generara un registro en el historial de pagos y se actualizaran las expensas.</Typography>
                                </Alert>
                            )}
                        </>
                    )}
                </Paper>
            </Box>

            <Box sx={{ display: 'flex', gap: 2, mt: 2, flexDirection: { xs: 'column-reverse', md: 'row' }, justifyContent: { md: 'flex-end' } }}>
                <Button variant="outlined" onClick={() => navigate('/finanzas/pagos')} sx={{ width: { xs: '100%', md: 'auto' } }}>
                    Cancelar
                </Button>
                <Button variant="contained" onClick={confirmar} disabled={!distribuidoOk} sx={{ width: { xs: '100%', md: 'auto' } }}>
                    Confirmar pago
                </Button>
            </Box>
        </DashboardLayout>
    );
}