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
import { cambiarPasswordPropia, puedeCambiarPasswordAqui } from '../../constants/usuariosMock';

const REQUISITOS = 'Minimo 8 caracteres, una mayuscula, un numero y un simbolo';

// La contrasena cumple: min 8, una mayuscula, un numero, un simbolo
const cumpleRequisitos = (p) =>
    p.length >= 8 && /[A-Z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p);

// Cambiar la propia contraseña. NO es obligatorio: el usuario puede seguir entrando
// con la contraseña inicial (1234) que le dio la administracion; aqui la cambia
// cuando el decida (se le recomienda en Inicio y esta siempre en el menu).
export default function CambiarContrasena() {
    const navigate = useNavigate();
    const { user, autenticado, actualizarUsuario } = useAuth();
    const [actual, setActual] = useState('');
    const [nueva, setNueva] = useState('');
    const [confirmar, setConfirmar] = useState('');
    const [ver, setVer] = useState(false);
    const [errores, setErrores] = useState({});

    if (!autenticado) return <Navigate to="/login" replace />;
    const disponible = puedeCambiarPasswordAqui(user?.id);

    const guardar = () => {
        const err = {};
        if (!actual) err.actual = 'Ingresa tu contraseña actual';
        if (!cumpleRequisitos(nueva)) err.nueva = 'La contraseña no cumple los requisitos';
        if (confirmar !== nueva || !confirmar) err.confirmar = 'La contraseña no coincide';
        if (!err.actual && !err.nueva && !err.confirmar) {
            const error = cambiarPasswordPropia(user.id, nueva, actual);
            if (error) err[error.includes('actual no') ? 'actual' : 'nueva'] = error;
        }
        setErrores(err);
        if (Object.keys(err).length > 0) return;
        actualizarUsuario({ debeCambiarPassword: false });
        navigate('/dashboard', { replace: true, state: { aviso: 'Tu contraseña se cambió correctamente.' } });
    };

    const campo = (etiqueta, valor, setValor, clave, extra = {}) => (
        <>
            <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>{etiqueta}</Typography>
            <TextField
                fullWidth
                type={ver ? 'text' : 'password'}
                value={valor}
                onChange={(e) => { setValor(e.target.value); setErrores((x) => ({ ...x, [clave]: '' })); }}
                error={!!errores[clave]}
                helperText={errores[clave] || extra.ayuda}
                onKeyDown={extra.enter ? (e) => { if (e.key === 'Enter') guardar(); } : undefined}
                slotProps={{
                    input: {
                        startAdornment: <InputAdornment position="start"><LockIcon /></InputAdornment>,
                        endAdornment: extra.ojo ? (
                            <InputAdornment position="end">
                                <IconButton type="button" onClick={() => setVer((s) => !s)} edge="end" aria-label="Mostrar contraseñas">
                                    {ver ? <VisibilityOff /> : <Visibility />}
                                </IconButton>
                            </InputAdornment>
                        ) : undefined,
                    },
                }}
                sx={{ mb: 2 }}
            />
        </>
    );

    return (
        <AuthLayout>
            <Typography variant="h1" sx={{ fontSize: '2rem', mb: 1 }}>Cambiar contraseña</Typography>
            {!disponible ? (
                <Alert severity="info" sx={{ mb: 2 }}>
                    Esta cuenta se administra en el servidor: el cambio de contraseña estará disponible al integrar el backend.
                </Alert>
            ) : (
                <>
                    {user?.debeCambiarPassword && (
                        <Alert severity="info" sx={{ mb: 3 }}>
                            Estás usando la contraseña que te dio la administración. Te recomendamos cambiarla por una tuya.
                        </Alert>
                    )}
                    {campo('Contraseña actual', actual, setActual, 'actual', { ojo: true, ayuda: user?.debeCambiarPassword ? 'La que te dio la administración' : '' })}
                    {campo('Nueva contraseña', nueva, setNueva, 'nueva', { ayuda: REQUISITOS })}
                    {campo('Confirmar nueva contraseña', confirmar, setConfirmar, 'confirmar', { enter: true })}
                    <Button fullWidth variant="contained" size="large" onClick={guardar} sx={{ mt: 1, py: 1.2 }}>
                        Guardar contraseña
                    </Button>
                </>
            )}
            <Button fullWidth onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/dashboard'))} sx={{ mt: 1 }}>
                {user?.debeCambiarPassword ? 'Ahora no' : 'Volver'}
            </Button>
        </AuthLayout>
    );
}
