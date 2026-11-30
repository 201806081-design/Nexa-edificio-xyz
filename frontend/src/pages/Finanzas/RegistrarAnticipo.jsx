import { useState, useMemo, useEffect } from 'react';
import {
    Box, Typography, Paper, Button, Select, MenuItem, TextField, Alert, IconButton, Tooltip,
} from '@mui/material';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import ShareIcon from '@mui/icons-material/Share';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import DashboardLayout from '../../layouts/DashboardLayout';
import { MEDIOS_PAGO, HISTORIAL_ANTICIPOS } from '../../constants/pagosMock';
import { DEPARTAMENTOS_ACTIVOS } from '../../constants/expensasMock';
import { formatBs } from '../../constants/finanzasMock';
import { cuentaPrincipal, etiquetaCuenta, codigoCuenta } from '../../constants/cajaBancosMock';
import { aplicarCreditoADeudas, deudaCobrableDe } from '../../constants/creditosMock';
import { calcularDeudas } from '../../constants/deudasMock';

// Fecha de hoy para el campo de fecha: '2026-11-30'
const hoyIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const fechaBonita = (iso) => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
};

function siguienteCodigo() {
    const nums = HISTORIAL_ANTICIPOS.map((a) => Number(String(a.id).replace(/\D/g, '')) || 0);
    const next = (nums.length ? Math.max(...nums) : 12) + 1;
    return `PA-${String(next).padStart(4, '0')}`;
}

// Genera una referencia QR mock: QR-YYMMDD-NNNNN
const generarRefQR = () => {
    const d = new Date();
    const stamp = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const rand = String(Math.floor(Math.random() * 100000)).padStart(5, '0');
    return `QR-${stamp}-${rand}`;
};

const REF_CONFIG = {
    'Transferencia': {
        label: 'N.º de transferencia',
        placeholder: '1234567890',
        ayuda: 'Es el N.º de operacion que da el banco emisor en el comprobante de quien paga. (Ejemplo: "Operacion 20261019-0045721"). No es el numero de cuenta del edificio.',
    },
    'QR': {
        label: 'N.º de operacion QR',
        placeholder: '1234567890',
        ayuda: 'Es el N.º de operacion que da la app bancaria al escanear el QR del edificio. Aparece en el comprobante del residente.',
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

export default function RegistrarAnticipo() {
    const navigate = useNavigate();
    const [deptoId, setDeptoId] = useState('');
    const [fecha, setFecha] = useState(hoyIso);
    const [monto, setMonto] = useState('');
    const [medio, setMedio] = useState('Transferencia');
    const [referencia, setReferencia] = useState('');
    const [descripcion, setDescripcion] = useState('');
    const [pagadoPor, setPagadoPor] = useState('');
    const [error, setError] = useState('');

    const deptosDisponibles = useMemo(() => {
        return DEPARTAMENTOS_ACTIVOS.map((d) => {
            const creditoAnterior = HISTORIAL_ANTICIPOS
                .filter((a) => a.depto === d.id)
                .reduce((s, a) => s + (a.credito || 0), 0);
            // Deuda de hoy (con mora), igual que en Mora e intereses y Estado de cuenta
            const deudas = calcularDeudas().filter((x) => x.depto === d.id);
            const saldoPendiente = deudas.reduce((s, x) => s + x.pendiente, 0);
            return {
                id: d.id,
                etiqueta: `${d.id} — ${d.responsable}`,
                responsable: d.responsable,
                tipo: d.tipo,
                creditoAnterior,
                saldoPendiente,
                tieneVencida: deudas.some((x) => x.vencida),
                deudaCobrable: deudaCobrableDe(d.id),
            };
        });
    }, []);

    const depto = deptosDisponibles.find((d) => d.id === deptoId);
    const creditoAnterior = depto ? depto.creditoAnterior : 0;
    const montoNum = Number(monto) || 0;
    // El anticipo paga primero las deudas que ya se pueden cobrar; lo que sobra queda a favor
    const seAplica = depto ? Math.min(creditoAnterior + montoNum, depto.deudaCobrable) : 0;
    const nuevoCredito = Math.round((creditoAnterior + montoNum - seAplica) * 100) / 100;
    const refCfg = REF_CONFIG[medio] || REF_CONFIG['Transferencia'];
    const responsable = depto ? depto.responsable : '';

    const cambiarDepto = (id) => {
        setDeptoId(id);
        setError('');
        const d = deptosDisponibles.find((x) => x.id === id);
        setPagadoPor(d ? d.responsable : '');
    };

    // Auto-generar referencia QR cuando se elige QR y no hay referencia
    useEffect(() => {
        if (medio === 'QR' && !referencia) {
            setReferencia(generarRefQR());
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [medio]);

    const regenerarQR = () => setReferencia(generarRefQR());

    const compartirPorComunicados = () => {
        if (!depto) return;
        navigate('/comunicados/elaborar', {
            state: {
                deptoPreseleccionado: depto.id,
                titulo: `QR para anticipo - Depto ${depto.id}`,
                mensaje: `Estimado/a ${pagadoPor.trim() || responsable},\n\nLe enviamos el codigo QR para registrar un pago anticipado al Depto ${depto.id}.\n\nMonto a anticipar: ${formatBs(montoNum || 0)}\nReferencia: ${referencia}\n\nEl anticipo quedara como saldo a favor y se aplicara a las proximas expensas.\n\nAdministracion Edificio XYZ`,
                prioridad: 'Importante',
                qrData: datosQR,
                qrTitulo: `Anticipo Depto ${depto.id} - ${formatBs(montoNum || 0)}`,
            },
        });
    };

    const registrar = () => {
        if (!deptoId) { setError('Seleccione un departamento'); return; }
        if (!(montoNum > 0)) { setError('Ingrese un monto valido'); return; }
        const codigo = siguienteCodigo();
        HISTORIAL_ANTICIPOS.unshift({
            id: codigo, fecha: fechaBonita(fecha), depto: depto.id, tipoDepto: depto.tipo,
            responsable, pagadoPor: pagadoPor || responsable,
            medio, referencia,
            recibido: montoNum, aplicado: 0, credito: montoNum, estado: 'Disponible',
            aplicaciones: [],
        });
        // Si el depto debe, el saldo a favor paga esas deudas en este momento
        const { aplicado, periodos } = aplicarCreditoADeudas(depto.id, fechaBonita(fecha));
        const creditoFinal = HISTORIAL_ANTICIPOS
            .filter((a) => a.depto === depto.id)
            .reduce((s, a) => s + (a.credito || 0), 0);
        navigate('/finanzas/pagos/anticipo/registrado', {
            state: { detalle: { codigo, departamento: depto.id, fecha: fechaBonita(fecha), monto: montoNum, nuevoCredito: creditoFinal, aplicado, periodos, medio, referencia, pagadoPor: pagadoPor || responsable } },
        });
    };

    // Cuenta principal del edificio: recibe los pagos por banco (se elige en Caja y bancos)
    const cuentaBanco = cuentaPrincipal();
    const codigoBanco = codigoCuenta(cuentaBanco);

    // Datos codificados en el QR mock
    const datosQR = useMemo(() => {
        if (!depto) return '';
        return `EDIFICIO-XYZ|TIPO=ANTICIPO|DEPTO=${depto.id}|MONTO=${montoNum || 0}|REF=${referencia}|BANCO=${codigoBanco}`;
    }, [depto, montoNum, referencia, codigoBanco]);

    return (
        <DashboardLayout>
            <Typography variant="h1" color="primary.main" sx={{ mb: 0.5 }}>Registrar pago anticipado</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Crea un saldo a favor para un departamento
            </Typography>

            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
                {/* Datos del anticipo */}
                <Paper sx={{ p: 3, borderRadius: 2, minWidth: 0 }}>
                    <Typography variant="h3" sx={{ fontSize: '1.1rem', fontWeight: 600, mb: 2 }}>Datos del anticipo</Typography>

                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Departamento</Typography>
                    <Select fullWidth displayEmpty value={deptoId} onChange={(e) => cambiarDepto(e.target.value)} sx={{ mb: 2 }}>
                        <MenuItem value=""><em>Seleccione un departamento</em></MenuItem>
                        {deptosDisponibles.map((d) => <MenuItem key={d.id} value={d.id}>{d.etiqueta}</MenuItem>)}
                    </Select>

                    {depto && (
                        <Box sx={{ border: '1px solid #CFDCEA', borderRadius: 2, p: 2, mb: 2 }}>
                            <Typography variant="body2" color="text.secondary">Responsable del departamento</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700 }}>{responsable || '—'}</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700, color: depto.tieneVencida ? '#D9534F' : '#2E9D78', mt: 0.5 }}>
                                {depto.saldoPendiente > 0
                                    ? `Deuda pendiente: ${formatBs(depto.saldoPendiente)}${depto.tieneVencida ? ' — con deuda vencida' : ''}`
                                    : 'Sin deudas pendientes'}
                            </Typography>
                            {depto.deudaCobrable > 0 && (
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                                    El anticipo se aplica primero a esta deuda (de la mas antigua a la mas reciente).
                                    Lo que sobre queda como saldo a favor para las proximas expensas.
                                </Typography>
                            )}
                            {creditoAnterior > 0 && (
                                <Typography variant="body2" sx={{ fontWeight: 700, color: 'primary.main', mt: 0.5 }}>
                                    Credito a favor actual: {formatBs(creditoAnterior)}
                                </Typography>
                            )}
                        </Box>
                    )}

                    {depto && (
                        <>
                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Pagado por</Typography>
                            <TextField fullWidth value={pagadoPor} onChange={(e) => setPagadoPor(e.target.value)}
                                placeholder="Nombre de quien realiza el pago" sx={{ mb: 0.5 }} />
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
                                Por defecto el responsable; puede cambiarse si pagó un familiar o inquilino.
                            </Typography>
                        </>
                    )}

                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 2 }}>
                        <Box sx={{ flex: 1, minWidth: 150 }}>
                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Fecha de recepcion</Typography>
                            <TextField fullWidth type="date" value={fecha} onChange={(e) => setFecha(e.target.value)}
                                slotProps={{ inputLabel: { shrink: true } }} />
                        </Box>
                        <Box sx={{ flex: 1, minWidth: 150 }}>
                            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Monto anticipado</Typography>
                            <TextField fullWidth type="number" placeholder="Bs 0,00" value={monto}
                                onChange={(e) => { setMonto(e.target.value); setError(''); }} />
                        </Box>
                    </Box>

                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 1.5 }}>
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

                    <Box sx={{ bgcolor: '#E4EEF5', borderRadius: 2, p: 1.5, mb: 2 }}>
                        <Typography variant="caption" sx={{ color: 'primary.main', fontWeight: 600 }} display="block">
                            {medio}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">{refCfg.ayuda}</Typography>
                    </Box>

                    {/* Bloque QR mock cuando medio === 'QR' */}
                    {medio === 'QR' && (
                        <Box sx={{ mb: 2, bgcolor: '#F8FAFC', border: '1px solid #CFDCEA', borderRadius: 2, p: 2 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
                                <QrCode2Icon sx={{ color: 'primary.main' }} />
                                <Typography variant="body2" sx={{ fontWeight: 700, flex: 1 }}>
                                    QR para el residente (anticipo)
                                </Typography>
                                <Tooltip title="Regenerar referencia">
                                    <IconButton size="small" onClick={regenerarQR}>
                                        <RefreshIcon fontSize="small" />
                                    </IconButton>
                                </Tooltip>
                            </Box>
                            {!depto ? (
                                <Alert severity="info" sx={{ bgcolor: '#E4EEF5', color: 'text.primary' }}>
                                    Seleccione un departamento para generar el QR del anticipo.
                                </Alert>
                            ) : (
                                <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                                    <Box sx={{ bgcolor: '#fff', p: 1.5, borderRadius: 2, border: '1px solid #E4E7EB' }}>
                                        <QRCodeSVG value={datosQR || 'EDIFICIO-XYZ'} size={200} level="M" />
                                    </Box>
                                    <Box sx={{ flex: 1, minWidth: 180 }}>
                                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                            Referencia
                                        </Typography>
                                        <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>{referencia}</Typography>
                                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                            Banco destino
                                        </Typography>
                                        <Typography variant="body2" sx={{ fontWeight: 700, mb: 1.5 }} color={cuentaBanco ? 'text.primary' : 'error.main'}>
                                            {cuentaBanco ? etiquetaCuenta(cuentaBanco) : 'Sin cuenta bancaria registrada'}
                                        </Typography>
                                        <Button fullWidth variant="contained" startIcon={<ShareIcon />}
                                            onClick={compartirPorComunicados}
                                            sx={{ textTransform: 'none' }}>
                                            Compartir con el residente
                                        </Button>
                                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, fontStyle: 'italic' }}>
                                            Abre Comunicados con el QR listo para enviar.
                                        </Typography>
                                    </Box>
                                </Box>
                            )}
                            <Alert severity="info" icon={false} sx={{ bgcolor: '#E4EEF5', color: 'text.primary', mt: 1.5, fontSize: 12 }}>
                                <Typography variant="caption">
                                    <strong>QR mock:</strong> no realiza el pago real. Cuando el backend integre la API bancaria, este QR
                                    se reemplaza por el dinamico del banco.
                                </Typography>
                            </Alert>
                        </Box>
                    )}

                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Descripcion</Typography>
                    <TextField fullWidth placeholder="Anticipo para proximas expensas" value={descripcion}
                        onChange={(e) => setDescripcion(e.target.value)} />

                    {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}

                    <Alert severity="success" icon={false} sx={{ bgcolor: '#E4F4EE', color: '#2E7D5B', mt: 2 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>✓ El anticipo generara credito a favor</Typography>
                        <Typography variant="body2">y un unico ingreso en el flujo de caja.</Typography>
                    </Alert>
                </Paper>

                {/* Vista previa */}
                <Paper sx={{ p: 3, borderRadius: 2, minWidth: 0 }}>
                    <Typography variant="h3" sx={{ fontSize: '1.1rem', fontWeight: 600, mb: 2 }}>Vista previa</Typography>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 1 }}>
                        <Typography variant="body2" color="text.secondary">Departamento</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{depto ? depto.id : '—'}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 1 }}>
                        <Typography variant="body2" color="text.secondary">Pagado por</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{pagadoPor || responsable || '—'}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 1 }}>
                        <Typography variant="body2" color="text.secondary">Medio</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{medio}{referencia ? ` — ${referencia}` : ''}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 1 }}>
                        <Typography variant="body2" color="text.secondary">Monto recibido</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: '#2E9D78' }}>{formatBs(montoNum)}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 1, borderTop: '1px solid #CFDCEA', mt: 0.5 }}>
                        <Typography variant="body2" color="text.secondary">Credito anterior</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatBs(creditoAnterior)}</Typography>
                    </Box>
                    {seAplica > 0 && (
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 1 }}>
                            <Typography variant="body2" color="text.secondary">Se aplica a deudas pendientes</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 700, color: '#B6802A' }}>− {formatBs(seAplica)}</Typography>
                        </Box>
                    )}
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', py: 1 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>Nuevo credito</Typography>
                        <Typography variant="h3" sx={{ fontWeight: 700, color: '#2E9D78' }}>{formatBs(nuevoCredito)}</Typography>
                    </Box>
                    <Box sx={{ bgcolor: '#E4EEF5', borderRadius: 2, p: 2, mt: 2 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>Integracion con flujo de caja</Typography>
                        <Typography variant="body2" color="text.secondary">
                            El flujo de caja registra + {formatBs(montoNum)} hoy. Al aplicarlo a una expensa no se genera un segundo ingreso.
                        </Typography>
                    </Box>
                </Paper>
            </Box>

            <Box sx={{ display: 'flex', gap: 2, mt: 2, flexDirection: { xs: 'column-reverse', md: 'row' }, justifyContent: { md: 'flex-end' } }}>
                <Button variant="outlined" onClick={() => navigate('/finanzas/pagos')} sx={{ width: { xs: '100%', md: 'auto' } }}>
                    Cancelar
                </Button>
                <Button variant="contained" onClick={registrar} sx={{ width: { xs: '100%', md: 'auto' } }}>
                    Registrar anticipo
                </Button>
            </Box>
        </DashboardLayout>
    );
}