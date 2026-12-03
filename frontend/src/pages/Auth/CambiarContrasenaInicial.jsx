import { useState } from 'react';
import {
    Typography, TextField, Button, InputAdornment, IconButton, Alert,
} from '@mui/material';
import LockIcon from '@mui/icons-material/Lock';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import { Navigate, useNavigate } from 'react-router-dom';
import AuthLayout from '../../layouts/AuthLayout';
import { useAuth } from '../../hooks/useAuth';
import { cambiarPasswordPropia } from '../../constants/usuariosMock';

const REQUISITOS = 'Minimo 8 caracteres, una mayuscula, un numero y un simbolo';

// La contrasena cumple: min 8, una mayuscula, un numero, un simbolo
const cumpleRequisitos = (p) =>
    p.length >= 8 && /[A-Z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p);

// Primer ingreso: la cuenta se creo con la contraseña inicial (1234) que se envio
// a su correo. Antes de usar el sistema la cambia por una suya.
export default function CambiarContrasenaInicial() {
    const navigate = useNavigate();
    const { user, autenticado, actualizarUsuario, logout } = useAuth();
    const [nueva, setNueva] = useState('');
    const [confirmar, setConfirmar] = useState('');
    const [ver, setVer] = useState(false);
    const [errores, setErrores] = useState({});

    if (!autenticado) return <Navigate to="/login" replace />;
    if (!user?.debeCambiarPassword) return <Navigate to="/dashboard" replace />;

    const guardar = () => {
        const err = {};
        if (!cumpleRequisitos(nueva)) err.nueva = 'La contraseña no cumple los requisitos';
        if (confirmar !== nueva || !confirmar) err.confirmar = 'La contraseña no coincide';
        if (!err.nueva) {
            const error = cambiarPasswordPropia(user.id, nueva);
            if (error) err.nueva = error;
        }
        setErrores(err);
        if (Object.keys(err).length > 0) return;
        actualizarUsuario({ debeCambiarPassword: false });
        navigate('/dashboard', { replace: true });
    };

    const ojo = (
        <InputAdornment position="end">
            <IconButton type="button" onClick={() => setVer((s) => !s)} edge="end" aria-label="Mostrar contraseña">
                {ver ? <VisibilityOff /> : <Visibility />}
            </IconButton>
        </InputAdornment>
    );

    return (
        <AuthLayout>
            <Typography variant="h1" sx={{ fontSize: '2rem', mb: 1 }}>Cambia tu contraseña</Typography>
            <Alert severity="info" sx={{ mb: 3 }}>
                Hola {user?.nombre}. Entraste con la contraseña inicial que te enviamos al correo.
                Por seguridad, elige una contraseña tuya para continuar.
            </Alert>

            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Nueva contraseña</Typography>
            <TextField
                fullWidth
                type={ver ? 'text' : 'password'}
                placeholder="Ingrese su nueva contraseña"
                value={nueva}
                onChange={(e) => { setNueva(e.target.value); setErrores((x) => ({ ...x, nueva: '' })); }}
                error={!!errores.nueva}
                helperText={errores.nueva || REQUISITOS}
                slotProps={{
                    input: {
                        startAdornment: <InputAdornment position="start"><LockIcon /></InputAdornment>,
                        endAdornment: ojo,
                    },
                }}
                sx={{ mb: 2 }}
            />

            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>Confirmar contraseña</Typography>
            <TextField
                fullWidth
                type={ver ? 'text' : 'password'}
                placeholder="Confirme su contraseña"
                value={confirmar}
                onChange={(e) => { setConfirmar(e.target.value); setErrores((x) => ({ ...x, confirmar: '' })); }}
                onKeyDown={(e) => { if (e.key === 'Enter') guardar(); }}
                error={!!errores.confirmar}
                helperText={errores.confirmar}
                slotProps={{
                    input: { startAdornment: <InputAdornment position="start"><LockIcon /></InputAdornment> },
                }}
            />

            <Button fullWidth variant="contained" size="large" onClick={guardar} sx={{ mt: 3, py: 1.2 }}>
                Guardar y continuar
            </Button>
            <Button fullWidth onClick={() => { logout(); navigate('/login', { replace: true }); }} sx={{ mt: 1 }}>
                Cerrar sesión
            </Button>
        </AuthLayout>
    );
}
