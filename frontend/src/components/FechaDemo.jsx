import { useEffect, useState } from 'react';
import {
    Box, Button, Chip, Dialog, DialogTitle, DialogContent, DialogActions, TextField, Typography, Alert, Tooltip, IconButton,
} from '@mui/material';
import EventIcon from '@mui/icons-material/Event';
import { useAuth } from '../hooks/useAuth';
import { ROLES } from '../constants/permisos';
import {
    EVENTO_FECHA_DEMO, fechaComputadora, fechaSistema, demoActiva, hoySistemaIso, fijarFechaDemo, quitarFechaDemo,
} from '../utils/fechaDemo';

const texto = (d) => d.toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const corto = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

// Apartado de la cabecera para la fecha de demostracion.
// La cambian el Administrador y los residentes (copropietarios e inquilinos, para
// probar sus pantallas: mora, cuotas, reservas...); todos ven el aviso cuando esta activa.
// Es la misma fecha para todo el sistema en este navegador.
const ROLES_FECHA_DEMO = [ROLES.ADMINISTRADOR, ROLES.RESIDENTE];

export default function FechaDemo() {
    const { user } = useAuth();
    const esAdmin = ROLES_FECHA_DEMO.includes(user?.rol);
    const [, setVersion] = useState(0);
    const [abierto, setAbierto] = useState(false);
    const [fecha, setFecha] = useState('');
    const [error, setError] = useState('');
    const [confirmarVolver, setConfirmarVolver] = useState(false);

    useEffect(() => {
        const refrescar = () => setVersion((v) => v + 1);
        window.addEventListener(EVENTO_FECHA_DEMO, refrescar);
        return () => window.removeEventListener(EVENTO_FECHA_DEMO, refrescar);
    }, []);

    const activa = demoActiva();
    if (!activa && !esAdmin) return null;

    const abrir = () => {
        setFecha(hoySistemaIso());
        setError('');
        setConfirmarVolver(false);
        setAbierto(true);
    };
    const aplicar = () => {
        try {
            fijarFechaDemo(fecha);
            setAbierto(false);
        } catch (e) {
            setError(e.message);
        }
    };
    const volver = () => {
        quitarFechaDemo();
        setAbierto(false);
    };

    return (
        <>
            {activa ? (
                <Chip size="small" icon={<EventIcon />} label={`Fecha de demostracion: ${corto(fechaSistema())}`}
                    onClick={esAdmin ? abrir : undefined} clickable={esAdmin}
                    sx={{ bgcolor: '#FDF0D5', color: '#8A5A00', fontWeight: 700, '& .MuiChip-icon': { color: '#B6802A' } }} />
            ) : (
                <Tooltip title="Fecha de demostracion">
                    <IconButton size="small" onClick={abrir} aria-label="Fecha de demostracion">
                        <EventIcon fontSize="small" />
                    </IconButton>
                </Tooltip>
            )}

            <Dialog open={abierto} onClose={() => setAbierto(false)} maxWidth="xs" fullWidth>
                <DialogTitle sx={{ fontWeight: 700 }}>Fecha de demostracion</DialogTitle>
                <DialogContent dividers>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, py: 0.5 }}>
                        <Typography variant="body2" color="text.secondary">Fecha de la computadora</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right' }}>{texto(fechaComputadora())}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, py: 0.5, mb: 2 }}>
                        <Typography variant="body2" color="text.secondary">Fecha del sistema</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700, textAlign: 'right', color: activa ? '#8A5A00' : 'text.primary' }}>
                            {texto(fechaSistema())}
                        </Typography>
                    </Box>

                    <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Cambiar a</Typography>
                    <TextField fullWidth type="date" value={fecha} onChange={(e) => { setFecha(e.target.value); setError(''); }}
                        slotProps={{ htmlInput: { min: hoySistemaIso() } }} />
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
                        Cambia la fecha de todo el sistema para presentar (mora, vencimientos, periodos, cuotas).
                        Avanza junto con el reloj de la computadora y no puede ser anterior a la fecha actual del sistema.
                    </Typography>
                    {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}

                    {activa && (
                        <Box sx={{ mt: 2, pt: 1.5, borderTop: '1px dashed #CFDCEA' }}>
                            {!confirmarVolver ? (
                                <Button size="small" color="warning" onClick={() => setConfirmarVolver(true)}>
                                    Volver a la fecha de la computadora
                                </Button>
                            ) : (
                                <Alert severity="warning" action={<Button color="inherit" size="small" onClick={volver}>Volver</Button>}>
                                    Lo registrado en la demostracion conserva sus fechas, aunque queden despues de hoy.
                                </Alert>
                            )}
                        </Box>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setAbierto(false)}>Cancelar</Button>
                    <Button variant="contained" onClick={aplicar} disabled={!fecha}>Aplicar</Button>
                </DialogActions>
            </Dialog>
        </>
    );
}
